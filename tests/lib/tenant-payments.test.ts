import { describe, expect, it } from 'vitest';
import {
  buildTenantStatement,
  csvCell,
  financeSummary,
  isConfirmedPayment,
  isOverdueInvoice,
  type InvoiceRecord,
  type PaymentRecord,
  type TenantFinanceData,
} from '@/lib/tenant-payments';

const invoice = (overrides: Partial<InvoiceRecord> = {}): InvoiceRecord => ({
  id: 'inv1',
  reference: 'INV-1',
  amountKobo: 100000,
  currency: 'NGN',
  status: 'sent',
  type: 'rent',
  propertyId: 'home',
  property: 'Home',
  address: '',
  recipient: 'Owner',
  createdAt: '2026-11-01T12:00:00Z',
  dueDate: '2026-12-09T00:00:00Z',
  paidAt: null,
  pendingPaymentId: null,
  ...overrides,
});
const payment = (overrides: Partial<PaymentRecord> = {}): PaymentRecord => ({
  id: 'p1',
  reference: 'REF-1',
  amountKobo: 100000,
  currency: 'NGN',
  status: 'pending',
  type: 'rent',
  propertyId: 'home',
  property: 'Home',
  address: '',
  payer: 'Tenant',
  recipient: 'Owner',
  description: '',
  method: 'Card',
  createdAt: '2026-11-01T12:00:00Z',
  paidAt: null,
  updatedAt: '2026-12-09T12:00:00Z',
  invoiceId: null,
  hasGatewayReference: true,
  ...overrides,
});
const data = (
  invoices: InvoiceRecord[] = [],
  payments: PaymentRecord[] = [],
): TenantFinanceData => ({
  invoices,
  payments,
  generatedAt: '2026-12-09T12:00:00Z',
  tenantName: 'Tenant',
});

describe('tenant finance accounting', () => {
  it('totals all four processing payments in minor units', () => {
    const records = [210000, 30000, 70000, 175000].map((amount) =>
      payment({ amountKobo: amount * 100 }),
    );
    expect(financeSummary(data([], records), 'NGN').processing).toBe(48500000);
  });
  it('counts escrow and held commission as confirmed, excludes refunds and failures', () => {
    expect(isConfirmedPayment('in_escrow')).toBe(true);
    expect(isConfirmedPayment('commission_held')).toBe(true);
    const records = ['in_escrow', 'commission_held', 'released', 'failed', 'refunded'].map(
      (status) => payment({ status, paidAt: '2026-11-01T12:00:00Z' }),
    );
    expect(financeSummary(data([], records), 'NGN', new Date('2026-12-09')).paidThisYear).toBe(
      300000,
    );
  });
  it('does not mix currencies or drafts into an outstanding balance', () => {
    expect(
      financeSummary(
        data([
          invoice(),
          invoice({ currency: 'USD' }),
          invoice({ status: 'draft' }),
          invoice({ status: 'cancelled' }),
        ]),
        'NGN',
      ).due,
    ).toBe(100000);
  });
  it('considers the entire Lagos due date payable without an overdue warning', () => {
    expect(isOverdueInvoice(invoice(), new Date('2026-12-09T22:59:00Z'))).toBe(false);
    expect(isOverdueInvoice(invoice(), new Date('2026-12-09T23:01:00Z'))).toBe(true);
    expect(isOverdueInvoice(invoice({ status: 'paid' }), new Date('2026-12-10'))).toBe(false);
  });
  it('carries November charges into December, then applies a recorded December payment once', () => {
    const record = invoice({ status: 'paid', paidAt: '2026-12-03T12:00:00Z' });
    const report = buildTenantStatement(
      data(
        [record],
        [payment({ status: 'released', invoiceId: record.id, paidAt: record.paidAt })],
      ),
      '2026-12',
      '',
      'NGN',
    );
    expect(report.opening).toBe(100000);
    expect(report.charges).toBe(0);
    expect(report.payments).toBe(100000);
    expect(report.closing).toBe(0);
    expect(report.otherPayments).toHaveLength(0);
  });
  it('keeps unallocated direct payments out of the invoice balance', () => {
    const report = buildTenantStatement(
      data([invoice()], [payment({ status: 'in_escrow', paidAt: '2026-12-04T12:00:00Z' })]),
      '2026-12',
      '',
      'NGN',
    );
    expect(report.closing).toBe(100000);
    expect(report.otherPayments).toHaveLength(1);
  });
  it('carries forward an empty period and respects property filters', () => {
    expect(buildTenantStatement(data([invoice()]), '2026-12', '', 'NGN').closing).toBe(100000);
    expect(buildTenantStatement(data([invoice()]), '2026-12', 'another-home', 'NGN').closing).toBe(
      0,
    );
  });
  it('flags missing payment dates rather than inventing a statement date', () => {
    expect(
      buildTenantStatement(data([invoice({ status: 'paid' })]), '2026-12', '', 'NGN').missingDates,
    ).toBe(true);
  });
  it('rejects invalid periods and escapes CSV formula cells', () => {
    expect(() => buildTenantStatement(data(), '2026-99', '', 'NGN')).toThrow();
    expect(csvCell('=HYPERLINK("bad")')).toBe('"\'=HYPERLINK(""bad"")"');
    expect(csvCell('Home, apartment')).toBe('"Home, apartment"');
  });
});
