import { describe, expect, it, vi } from 'vitest';
import { prisma } from '@/lib/prisma';
import { rentalPayments } from '@/app/dashboard/landlord/_rental/payments';
import { getWorkspaceTabs } from '@/lib/workspace-navigation';

describe('Landlord rental workspace', () => {
  it('scopes payments to the signed-in payee and converts kobo once on the Lagos payment date', async () => {
    const findMany = vi.mocked(prisma.transaction.findMany);
    findMany.mockResolvedValueOnce([
      {
        id: 'payment',
        reference: null,
        amount: BigInt(125045),
        status: 'released',
        type: 'rent',
        createdAt: new Date('2026-10-01T12:00:00Z'),
        paidAt: new Date('2026-10-31T23:10:00Z'),
        payer: { fullName: 'Ada' },
        listing: { title: 'Suite 1' },
      },
    ] as unknown as Awaited<ReturnType<typeof findMany>>);
    const rows = await rentalPayments('landlord-cuid');
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { payeeId: 'landlord-cuid', type: { in: ['rent', 'caution', 'service_charge'] } },
    }));
    expect(rows).toEqual([expect.objectContaining({
      property: 'Suite 1', tenant: 'Ada', amount: 1250.45, date: '2026-11-01', reference: 'payment',
    })]);
  });

  it('distinguishes an empty ledger from unavailable data', async () => {
    const findMany = vi.mocked(prisma.transaction.findMany);
    findMany.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error('unavailable'));
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      expect(await rentalPayments('landlord-cuid')).toEqual([]);
      expect(await rentalPayments('landlord-cuid')).toBeNull();
    } finally {
      log.mockRestore();
    }
  });

  it.each(['rents', 'rent', 'leases', 'financials/overdue', 'commercial/move-in'])(
    'keeps %s under rental management',
    (path) => {
      const { tabs } = getWorkspaceTabs('landlord', '/dashboard/landlord/' + path);
      expect(tabs[0].href).toBe('/dashboard/landlord/rents');
      expect(tabs.some(tab => tab.href === '/dashboard/landlord/' + path)).toBe(true);
    }
  );
});
