import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
const mocks = vi.hoisted(() => ({ auth: vi.fn(), access: vi.fn(), unit: { findFirst: vi.fn() }, agreement: { findMany: vi.fn(), count: vi.fn() }, booking: { findMany: vi.fn() } }));
vi.mock('@/lib/api-auth', () => ({ withAuth: mocks.auth }));
vi.mock('@/lib/org-property-access', () => ({ getOrgPropertyAccess: mocks.access }));
vi.mock('@/lib/prisma', () => ({ prisma: mocks }));
import { GET } from '@/app/api/orgs/[id]/units/[unitId]/tenancies/route';
const context = { params: Promise.resolve({ id: 'org', unitId: 'unit' }) };
const get = (query = '') => GET(new NextRequest(`http://localhost?${query}`), context);
beforeEach(() => { vi.clearAllMocks(); mocks.auth.mockResolvedValue({ user: { id: 'manager', role: 'estate_manager' } }); mocks.access.mockResolvedValue({ allowed: true, canManage: true }); mocks.unit.findFirst.mockResolvedValue({ id: 'unit', listingId: 'legacy' }); mocks.agreement.count.mockResolvedValue(0); mocks.agreement.findMany.mockResolvedValue([]); mocks.booking.findMany.mockResolvedValue([]); });
describe('unit tenant history', () => {
  it('rejects cross-organisation access', async () => { mocks.access.mockResolvedValue({ allowed: false, status: 403, error: 'FORBIDDEN' }); expect((await get()).status).toBe(403); expect(mocks.agreement.findMany).not.toHaveBeenCalled(); });
  it('does not read history for a unit outside the organisation', async () => { mocks.unit.findFirst.mockResolvedValue(null); expect((await get()).status).toBe(404); expect(mocks.unit.findFirst).toHaveBeenCalledWith({ where: { id: 'unit', organizationId: 'org' }, select: { id: true, listingId: true } }); expect(mocks.agreement.findMany).not.toHaveBeenCalled(); });
  it('rejects invalid periods', async () => { expect((await get('from=2026-02-01&to=2026-01-01')).status).toBe(400); expect(mocks.agreement.findMany).not.toHaveBeenCalled(); });
  it('scopes history to unit listings and excludes shared estate anchors', async () => { await get(); const query = mocks.agreement.findMany.mock.calls[0][0]; expect(query.where.AND[0].listing.OR).toEqual([{ unitId: 'unit' }, { id: 'legacy', unitId: null, units: { none: { id: { not: 'unit' } } }, estateBuildings: { none: {} } }]); });
  it('paginates the entire filtered set', async () => { mocks.agreement.count.mockResolvedValue(26); const response = await get('page=2&status=active&search=ada'); expect((await response.json()).pagination).toMatchObject({ page: 2, pages: 3, total: 26 }); expect(mocks.agreement.findMany.mock.calls[0][0]).toMatchObject({ skip: 10, take: 10 }); });
  it('hides contact and payment details from read-only members and blocks exports', async () => { mocks.access.mockResolvedValue({ allowed: true, canManage: false }); await get(); expect(mocks.agreement.findMany.mock.calls[0][0].select).toMatchObject({ pdfUrl: false, transactions: false, tenant: { select: { email: false, phone: false } } }); expect((await get('export=csv')).status).toBe(403); });
  it('exports all matches, preserves zero deposits and neutralises formulas', async () => { mocks.agreement.count.mockResolvedValue(12); mocks.agreement.findMany.mockResolvedValue([{ id: 'a', tenant: { fullName: '=HYPERLINK("evil")', email: 'test@example.test', phone: '+234123' }, status: 'draft', rentAmount: 1200, cautionDeposit: 0, startDate: null, endDate: null }]); const response = await get('page=2&export=csv'); const text = await response.text(); expect(text).toContain("'=HYPERLINK"); expect(text).toContain('"0"'); expect(mocks.agreement.findMany.mock.calls[0][0]).toMatchObject({ skip: 0, take: 12 }); });
  it('serialises bigint payments and associates recorded moves with the exact tenant and lease period', async () => {
    mocks.agreement.findMany.mockResolvedValue([{ id: 'a', listingId: 'listing', tenant: { id: 'tenant', fullName: 'Resident' }, status: 'fully_signed', startDate: new Date('2026-01-01'), endDate: new Date('2026-12-31'), transactions: [{ id: 'payment', amount: BigInt(350000000), currency: 'NGN' }] }]);
    mocks.booking.findMany.mockResolvedValue([{ id: 'own', listingId: 'listing', guestId: 'tenant', checkIn: '2026-03-01', checkedInAt: new Date('2026-03-01'), checkedOutAt: null }, { id: 'different-tenant', listingId: 'listing', guestId: 'other', checkIn: '2026-03-01' }, { id: 'previous-lease', listingId: 'listing', guestId: 'tenant', checkIn: '2025-03-01' }]);
    const result = await get(); expect(result.status).toBe(200); const body = await result.json(); expect(body.data[0].transactions[0].amount).toBe('350000000'); expect(body.data[0].moveRecords.map((record: { id: string }) => record.id)).toEqual(['own']);
  });
});
