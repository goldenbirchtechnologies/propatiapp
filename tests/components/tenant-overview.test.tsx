import { renderToStaticMarkup } from './render-localized';
import { describe, expect, it, vi } from 'vitest';
import TenantDashboard from '@/app/dashboard/tenant/TenantDashboard';
import { loadTenantOverview, type TenantOverview } from '@/app/dashboard/tenant/overview';
import { getActiveNavHref, TENANT_NAVIGATION } from '@/lib/navigation';
import { prisma } from '@/lib/prisma';
import { money } from '@/lib/tenant-payments';

vi.mock('@/lib/prisma', () => ({
  prisma: {
    savedListing: { count: async () => 1 },
    booking: { count: async () => 2 },
    application: { count: async () => 0 },
    maintenanceTicket: { count: vi.fn(async () => 0), findMany: async () => [] },
    agreement: { findFirst: vi.fn(async () => null) },
  },
}));

vi.mock('@/lib/tenant-payments-server', () => ({
  loadTenantFinance: async (tenantId: string) => ({
    invoices: [
      { status: 'paid', amountKobo: 3000000, currency: 'NGN' },
      ...(tenantId === 'overdue' ? [{
        status: 'sent', amountKobo: 45000000, currency: 'NGN', type: 'rent', dueDate: '2026-12-12',
      }] : []),
    ],
    payments: [{
      id: 'txn-1', type: 'short_let', status: 'in_escrow', amountKobo: 21000000,
      createdAt: '2026-11-23', property: 'Lagos', currency: 'NGN',
    }],
  }),
}));

function render(data: TenantOverview) {
  return renderToStaticMarkup(<TenantDashboard data={data} />);
}

describe('tenant overview', () => {
  it('limits the active lease to current signed rentals and counts assigned requests', async () => {
    const data = await loadTenantOverview('tenant-id', 'Nneka');
    expect(prisma.agreement.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        tenantId: 'tenant-id', status: 'fully_signed', type: { in: ['rental', 'share'] },
        startDate: { lte: data.now }, endDate: { gte: data.now },
      },
    }));
    expect(prisma.maintenanceTicket.count).toHaveBeenCalledWith({
      where: { tenantId: 'tenant-id', status: { in: ['open', 'assigned', 'in_progress'] } },
    });
    const html = render(data);
    expect(html).toContain('No active lease');
    expect(html).toContain('No outstanding invoices');
    expect(html).not.toContain('Active lease');
    expect(html).toContain(money(21000000));
    expect(html).toContain('In escrow');
    expect(html).toContain('Short let');
    expect(html).toContain('/dashboard/tenant/payments?transaction=txn-1');
  });

  it('keeps failures distinct from an empty account', async () => {
    const data = await loadTenantOverview('tenant-id', 'Nneka');
    const html = render({ ...data, finance: undefined, lease: undefined, tickets: undefined });
    expect(html).toContain('Payment history unavailable');
    expect(html).not.toMatch(/No active lease|No outstanding invoices|No open requests/);
  });

  it('shows outstanding invoices even when there is no current lease', async () => {
    const data = await loadTenantOverview('overdue', 'Nneka');
    const html = render({ ...data, now: new Date('2026-12-14') });
    expect(html).toContain('Overdue since 12 Dec 2026');
    expect(html).toContain(money(45000000));
    expect(html).toContain('Review invoice');
    expect(html).not.toContain('No outstanding invoices');
  });

  it('links to the repair request and displays a readable status', async () => {
    const data = await loadTenantOverview('tenant-id', 'Nneka');
    const html = render({
      ...data, requests: 1,
      tickets: [{ id: 'repair1', status: 'in_progress', title: 'Leaking sink', priority: 'high' }],
    });
    expect(html).toContain('/dashboard/tenant/maintenance/repair1');
    expect(html).toContain('In progress · high priority');
  });

  it('uses a scheduled instalment instead of treating lease expiry as a payment date', async () => {
    const data = await loadTenantOverview('tenant-id', 'Nneka');
    const html = render({
      ...data, now: new Date('2026-12-14'),
      lease: {
        id: 'a1', title: 'Lagos flat', address: 'Ikoyi', image: '/test/flat.jpg', pdfUrl: null,
        start: '2026-08-01', end: '2027-08-01', elapsed: 37, currency: 'NGN',
        rent: 30000000, period: 'monthly', instalment: { amount: 30000000, date: '2027-01-01' },
      },
    });
    expect(html).toContain('Scheduled rent');
    expect(html).toContain('01 Jan 2027');
    expect(html).toContain('/dashboard/tenant/agreements/a1');
    expect(html).not.toContain('Open PDF');
  });

  it.each(['receipts', 'verification', 'maintenance/emergency', 'payments/auto-pay'])(
    'keeps the active link when %s is nested in a menu', (path) => {
      const href = '/dashboard/tenant/' + path;
      expect(getActiveNavHref(TENANT_NAVIGATION, href)).toBe(href);
    },
  );
});
