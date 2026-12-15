import { createHmac } from 'node:crypto';
import { NextRequest } from 'next/server';
import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest';
import { POST as webhook } from '@/app/api/webhook/paystack/route';
import { GET as sweep } from '@/app/api/cron/subscriptions/route';
import { GET as receipt } from '@/app/api/subscriptions/[reference]/receipt/route';

const mocks = vi.hoisted(() => ({
  verifyBill: vi.fn(),
  billingSweep: vi.fn(),
  withAuth: vi.fn(),
  findFirst: vi.fn(),
}));
vi.mock('@/lib/api-auth', () => ({ withAuth: mocks.withAuth }));
vi.mock('@/lib/prisma', () => ({ prisma: { billingInvoice: { findFirst: mocks.findFirst } } }));
vi.mock('@/lib/billing', () => ({
  verifyBill: mocks.verifyBill,
  billingSweep: mocks.billingSweep,
}));

const reference = 'PBILL-' + 'a'.repeat(36);
const secret = 'local-test-signature';
function event(type: string, key = secret) {
  const body = JSON.stringify({ event: type, data: { reference, amount: 1 } });
  return new NextRequest('https://example.test/api/webhook/paystack', {
    method: 'POST',
    body,
    headers: {
      'x-paystack-signature': createHmac('sha512', key).update(body).digest('hex'),
    },
  });
}
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('PAYSTACK_SECRET_KEY', secret);
  vi.stubEnv('PAYSTACK_WEBHOOK_SECRET', '');
  vi.stubEnv('CRON_SECRET', 'test-cron');
});
afterEach(() => {
  vi.unstubAllEnvs();
});

describe('Subscription entry points', () => {
  it('rejects invalid webhook signatures before payment verification', async () => {
    expect((await webhook(event('charge.success', 'invalid'))).status).toBe(400);
    expect(mocks.verifyBill).not.toHaveBeenCalled();
  });

  it.each(['charge.success', 'charge.failed'])(
    'checks %s with the provider before acknowledging',
    async (type) => {
      mocks.verifyBill.mockResolvedValueOnce('pending').mockResolvedValueOnce('paid');
      expect((await webhook(event(type))).status).toBe(503);
      expect((await webhook(event(type))).status).toBe(200);
      expect(mocks.verifyBill).toHaveBeenCalledWith(reference);
    },
  );

  it('only accepts the renewal worker secret and reports failed runs', async () => {
    const url = 'https://example.test/api/cron/subscriptions';
    expect((await sweep(new Request(url))).status).toBe(401);
    expect(mocks.billingSweep).not.toHaveBeenCalled();
    mocks.billingSweep.mockResolvedValue({ attempts: 1, errors: 1 });
    expect(
      (await sweep(new Request(url, { headers: { authorization: 'Bearer test-cron' } }))).status,
    ).toBe(503);
  });

  it('keeps receipts private, scoped to the payer and limited to settled invoices', async () => {
    mocks.withAuth.mockResolvedValue({ user: { id: 'payer', role: 'landlord' } });
    const request = new NextRequest(
      'https://example.test/api/subscriptions/' + reference + '/receipt',
    );
    const context = { params: Promise.resolve({ reference }) };
    mocks.findFirst.mockResolvedValueOnce(null);
    expect((await receipt(request, context)).status).toBe(404);
    expect(mocks.findFirst).toHaveBeenCalledWith({
      where: { reference, userId: 'payer', status: 'paid' },
    });
    const now = new Date();
    mocks.findFirst.mockResolvedValueOnce({
      paidAt: now,
      start: now,
      end: now,
      email: 'test<name>@example.test',
      plan: 'LANDLORD_PRO',
      amount: 500000,
      vat: 37500,
      cadence: 'monthly',
    });
    const response = await receipt(request, context);
    expect(response.headers.get('cache-control')).toContain('no-store');
    const html = await response.text();
    expect(html).toContain('₦5,375');
    expect(html).not.toContain('<name>');
  });
});
