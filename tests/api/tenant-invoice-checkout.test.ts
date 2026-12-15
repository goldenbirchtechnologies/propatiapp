import { NextRequest } from 'next/server';
import { collectionFees } from '@/lib/collection-fees';
import { beforeEach, describe, expect, it, vi } from 'vitest';
const mock = vi.hoisted(() => ({
  auth: vi.fn(),
  invoice: vi.fn(),
  existing: vi.fn(),
  create: vi.fn(),
  initialize: vi.fn(),
  lock: vi.fn(),
}));
vi.mock('@/lib/api-auth', () => ({ withAuth: mock.auth }));
vi.mock('@/lib/billing', () => ({ effectivePlan: async () => 'ESTATE_GROWTH' }));
vi.mock('@/lib/prisma', () => ({
  prisma: {
    $transaction: (fn: (tx: unknown) => unknown) =>
      fn({
        $queryRaw: mock.lock,
        invoice: { findFirst: mock.invoice },
        transaction: { findFirst: mock.existing, create: mock.create },
      }),
  },
}));
vi.mock('@/lib/paystack', () => ({ paystack: { initializePayment: mock.initialize } }));
vi.mock('@/lib/urls', () => ({ getAppUrl: () => 'https://propati.ng' }));
import { POST } from '@/app/api/invoices/[id]/pay/route';
const request = () =>
  new NextRequest('http://localhost/api/invoices/inv/pay', {
    method: 'POST',
    body: JSON.stringify({ amount: 1, payeeId: 'attacker' }),
    headers: { 'Content-Type': 'application/json' },
  });
const params = { params: Promise.resolve({ id: 'inv' }) };
beforeEach(() => {
  vi.resetAllMocks();
  mock.auth.mockResolvedValue({
    user: { id: 'tenant', role: 'tenant', email: 'tenant@example.com' },
  });
  mock.invoice.mockResolvedValue({
    id: 'inv',
    tenantId: 'tenant',
    landlordId: 'owner',
    listingId: 'home',
    invoiceNumber: 'INV-1',
    amount: 210000,
    currency: 'NGN',
    status: 'sent',
    type: 'rent',
    listing: null,
  });
  mock.existing.mockResolvedValue(null);
  mock.initialize.mockResolvedValue({
    status: true,
    data: { authorization_url: 'https://checkout.paystack.com/qa' },
  });
});
describe('invoice checkout', () => {
  it('preserves the capped public estimate when a resident resumes checkout', async () => {
    mock.invoice.mockResolvedValue({
      id: 'inv', landlordId: 'owner', invoiceNumber: 'INV-1', amount: 1000000,
      currency: 'NGN', status: 'sent', type: 'service',
    });
    const fees = collectionFees('service_charge', 100000000, {
      plan: 'ESTATE_GROWTH',
      vat: process.env.BILLING_VAT_ENABLED === 'true',
    });
    expect(fees.platformFee).toBe(100000);
    expect((await (await POST(request(), params)).json()).fees).toEqual(fees);
    expect(mock.initialize).toHaveBeenCalledWith(expect.objectContaining({ amount: fees.amount }));
    const payment = mock.create.mock.calls[0][0].data;
    expect(payment.paystackData.fees).toEqual(fees);
    mock.existing.mockResolvedValue(payment);
    expect((await (await POST(request(), params)).json()).fees).toEqual(fees);
    expect(mock.initialize).toHaveBeenCalledTimes(1);
  });
  it('uses the issued invoice amount and recipient, ignoring browser overrides', async () => {
    expect((await POST(request(), params)).status).toBe(200);
    expect(mock.auth).toHaveBeenCalledWith(expect.anything(), ['tenant']);
    expect(mock.invoice).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'inv', tenantId: 'tenant' } }),
    );
    expect(mock.initialize).toHaveBeenCalledWith(expect.objectContaining({ amount: 21000000 }));
    expect(mock.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          amount: BigInt(21000000),
          payeeId: 'owner',
          payerId: 'tenant',
        }),
      }),
    );
  });
  it('does not initialize checkout for another tenant’s invoice', async () => {
    mock.invoice.mockResolvedValue(null);
    expect((await POST(request(), params)).status).toBe(404);
    expect(mock.initialize).not.toHaveBeenCalled();
  });
  it.each(['paid', 'draft', 'cancelled'])('blocks %s invoices', async (status) => {
    mock.invoice.mockResolvedValue({ status });
    expect((await POST(request(), params)).status).toBe(409);
    expect(mock.initialize).not.toHaveBeenCalled();
  });
  it('reuses an existing checkout under the invoice lock', async () => {
    mock.existing.mockResolvedValue({
      status: 'pending',
      reference: 'REF',
      paystackData: { authorizationUrl: 'https://checkout.paystack.com/existing' },
    });
    const body = await (await POST(request(), params)).json();
    expect(body.authorizationUrl).toBe('https://checkout.paystack.com/existing');
    expect(mock.lock).toHaveBeenCalled();
    expect(mock.create).not.toHaveBeenCalled();
    expect(mock.initialize).not.toHaveBeenCalled();
  });
  it('does not create a transaction after a provider outage', async () => {
    mock.initialize.mockRejectedValue(new Error('offline'));
    expect((await POST(request(), params)).status).toBe(503);
    expect(mock.create).not.toHaveBeenCalled();
  });
});
