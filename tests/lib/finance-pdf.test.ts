import { expect, it } from 'vitest';
import { buildReceiptsPDF, buildStatementPDF } from '@/lib/finance-pdf';
import type { PaymentRecord } from '@/lib/tenant-payments';

it('waits for a complete receipt PDF stream before returning the buffer', async () => {
  const payment: PaymentRecord = {
    id: 'qa',
    reference: 'QA-REF',
    amountKobo: 21000000,
    currency: 'NGN',
    status: 'in_escrow',
    type: 'rent',
    propertyId: 'home',
    property: 'Example property',
    address: '',
    payer: 'Example tenant',
    recipient: 'Example owner',
    method: 'Card',
    description: '',
    createdAt: '2026-12-01T12:00:00Z',
    paidAt: '2026-12-01T12:30:00Z',
    updatedAt: '2026-12-01T12:30:00Z',
    invoiceId: null,
    hasGatewayReference: true,
  };
  const pdf = await buildReceiptsPDF([payment, { ...payment, id: 'qa2' }]);
  expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
  expect(pdf.subarray(-20).toString()).toContain('%%EOF');
  expect(pdf.toString('latin1')).toContain('/Count 2');
});
it('exports a valid statement for an empty period', async () => {
  const pdf = await buildStatementPDF(
    {
      payments: [],
      invoices: [],
      generatedAt: '2026-12-09T12:00:00Z',
      tenantName: 'Example tenant',
    },
    '2026-12',
    '',
    'NGN',
  );
  expect(pdf.subarray(-20).toString()).toContain('%%EOF');
  expect(pdf.toString('latin1')).toContain('/Count 1');
});
