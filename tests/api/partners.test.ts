import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as submit } from '@/app/api/public/partners/route';
import { POST as track } from '@/app/api/public/partners/track/route';
import { PATCH as changeStatus } from '@/app/api/admin/partners/route';
import { industries, programmes } from '@/lib/partners';

const db = vi.hoisted(() => ({
  partnerRequest: { findUnique: vi.fn(), createMany: vi.fn(), findFirst: vi.fn(), updateMany: vi.fn() },
  adminAuditLog: { create: vi.fn() }, user: { findUnique: vi.fn() },
  partnerEmail: { create: vi.fn() }, schedule: vi.fn(), limit: vi.fn(), identity: vi.fn(),
}));
vi.mock('@/lib/prisma', () => ({ prisma: { ...db, $transaction: (callback: (tx: typeof db) => unknown) => callback(db) } }));
vi.mock('@/lib/auth-bypass', () => ({ resolveAuthUserId: db.identity }));
vi.mock('@/lib/rate-limit', () => ({ withRateLimit: db.limit, authRateLimiter: {} }));
vi.mock('@/lib/partner-email', () => ({ schedulePartnerEmails: db.schedule }));

const request = (data: unknown) => new NextRequest('http://localhost/api/public/partners', {
  method: 'POST', body: JSON.stringify(data),
});
const details = {
  submissionId: '506e1770-6817-459d-b82c-07027c00aefa', industry: 'builder', goal: 'sellUnits',
  name: 'Ada Okafor', email: 'Ada@EXAMPLE.COM', message: '', company: '', location: ' Lagos ',
};
const reference = 'PB-0123456789ABCDEF';
const receipt = { reference, status: 'received', updatedAt: '2026-12-19T14:42:00.000Z' };
const admin = { id: 'staff', role: 'admin', isActive: true, isBanned: false };
const change = { reference, current: 'received', status: 'reviewing' };

describe('partnership requests', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    db.limit.mockResolvedValue({ success: true });
    db.partnerRequest.createMany.mockResolvedValue({ count: 1 });
    db.partnerRequest.findFirst.mockResolvedValue(receipt);
    db.partnerEmail.create.mockResolvedValue({ id: 'notice' });
    db.identity.mockResolvedValue('clerk-id');
    db.user.findUnique.mockResolvedValue(admin);
  });

  it.each(industries)('accepts the %s path without granting an account role', async industry => {
    const goal = programmes[industry].goals[0];
    const result = await submit(request({ ...details, industry, goal }));
    expect(result.status).toBe(201);
    expect(await result.json()).toEqual(receipt);
    expect(db.partnerRequest.createMany).toHaveBeenCalledWith({
      data: [{ ...details, industry, goal, language: 'en', email: 'ada@example.com', location: 'Lagos', reference: expect.stringMatching(/^PB-[A-F0-9]{16}$/) }],
      skipDuplicates: true,
    });
    expect(db.identity).not.toHaveBeenCalled();
    expect(db.partnerEmail.create).toHaveBeenCalledExactlyOnceWith({
      data: { reference: db.partnerRequest.createMany.mock.calls[0][0].data[0].reference, status: 'received', confirmation: true },
      select: { id: true },
    });
    expect(db.schedule).toHaveBeenCalledExactlyOnceWith('notice');
  });

  it.each([{ industry: 'admin' }, { language: 'es' }, { status: 'closed' }, { goal: 'collectRent' }, { email: 'invalid' },
    { location: '  ' }, { submissionId: '' }, { message: 'a'.repeat(1001) }])('rejects invalid fields %j', async override => {
    expect((await submit(request({ ...details, ...override }))).status).toBe(400);
    expect(db.partnerRequest.createMany).not.toHaveBeenCalled();
  });

  it('returns a previous receipt only for the same payload', async () => {
    db.partnerRequest.createMany.mockResolvedValue({ count: 0 });
    expect((await submit(request(details))).status).toBe(200);
    expect(db.partnerRequest.findFirst.mock.calls[0][0].where).toEqual({ ...details, language: 'en', email: 'ada@example.com', location: 'Lagos' });
    db.partnerRequest.findFirst.mockResolvedValue(null);
    expect((await submit(request({ ...details, email: 'other@example.com' }))).status).toBe(409);
    expect(db.partnerEmail.create).not.toHaveBeenCalled();
    expect(db.schedule).not.toHaveBeenCalled();
  });

  it('does not schedule work if the outbox write fails', async () => {
    db.partnerEmail.create.mockRejectedValueOnce(new Error('outbox unavailable'));
    expect((await submit(request({ ...details, language: 'ha' }))).status).toBe(503);
    expect(db.partnerRequest.createMany.mock.calls[0][0].data[0].language).toBe('ha');
    expect(db.schedule).not.toHaveBeenCalled();
  });

  it('requires both values and excludes personal information from the status lookup', async () => {
    expect((await track(request({ reference }))).status).toBe(400);
    db.partnerRequest.findUnique.mockResolvedValueOnce(receipt);
    const response = await track(request({ reference: reference.toLowerCase(), email: details.email }));
    expect(db.partnerRequest.findUnique).toHaveBeenCalledWith({
      where: { email: 'ada@example.com', reference }, select: { reference: true, status: true, updatedAt: true },
    });
    expect(response.headers.get('cache-control')).toContain('no-store');
    expect(await response.json()).toEqual(receipt);
    expect((await track(request({ reference, email: 'other@example.com' }))).status).toBe(404);
  });

  it('honours throttling before touching any requests', async () => {
    db.limit.mockResolvedValue({ success: false });
    expect((await submit(request(details))).status).toBe(429);
    expect((await track(request({ reference, email: details.email }))).status).toBe(429);
    expect(db.partnerRequest.findUnique).not.toHaveBeenCalled();
    expect(db.partnerRequest.createMany).not.toHaveBeenCalled();
  });

  it('blocks anonymous users, non-admins and invalid status changes', async () => {
    db.identity.mockResolvedValueOnce(null);
    expect((await changeStatus(request(change))).status).toBe(401);
    db.user.findUnique.mockResolvedValueOnce({ ...admin, role: 'tenant' });
    expect((await changeStatus(request(change))).status).toBe(403);
    expect((await changeStatus(request({ ...change, status: 'approved' }))).status).toBe(400);
    expect(db.partnerRequest.updateMany).not.toHaveBeenCalled();
    expect(db.schedule).not.toHaveBeenCalled();
  });

  it('audits only successful changes and rejects stale edits', async () => {
    db.partnerRequest.updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
    expect((await changeStatus(request(change))).status).toBe(200);
    expect(db.partnerRequest.updateMany).toHaveBeenCalledWith({
      where: { reference, status: 'received' }, data: { status: 'reviewing' },
    });
    expect((await changeStatus(request(change))).status).toBe(409);
    expect(db.partnerEmail.create).toHaveBeenCalledExactlyOnceWith({
      data: { reference, status: 'reviewing' }, select: { id: true },
    });
    expect(db.schedule).toHaveBeenCalledExactlyOnceWith('notice');
    expect(db.adminAuditLog.create).toHaveBeenCalledExactlyOnceWith({
      data: expect.objectContaining({ adminId: 'staff', targetId: reference, details: { from: 'received', to: 'reviewing' } }),
    });
  });
});
