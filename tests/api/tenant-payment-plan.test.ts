import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  invoice: vi.fn(),
  conversation: vi.fn(),
  create: vi.fn(),
  notify: vi.fn(),
  lock: vi.fn(),
}));
vi.mock('@/lib/api-auth', () => ({ withAuth: mocks.auth }));
vi.mock('@/lib/prisma', () => ({
  prisma: {
    $transaction: (fn: (tx: unknown) => unknown) =>
      fn({
        $queryRaw: mocks.lock,
        invoice: { findFirst: mocks.invoice },
        conversation: { findFirst: mocks.conversation, create: mocks.create },
        notification: { create: mocks.notify },
      }),
  },
}));
import { POST } from '@/app/api/invoices/[id]/payment-plan/route';
const params = { params: Promise.resolve({ id: 'invoice' }) };
const request = () =>
  new NextRequest('http://localhost/api/invoices/invoice/payment-plan', {
    method: 'POST',
    body: JSON.stringify({
      proposal: 'I can pay NGN 32,500 on 15 December and the rest on 30 December.',
    }),
  });
beforeEach(() => {
  vi.resetAllMocks();
  mocks.auth.mockResolvedValue({ user: { id: 'tenant', fullName: 'Example Tenant' } });
  mocks.invoice.mockResolvedValue({
    id: 'invoice',
    landlordId: 'owner',
    listingId: 'home',
    amount: 65000,
    currency: 'NGN',
    invoiceNumber: 'INV-1',
  });
  mocks.create.mockResolvedValue({ id: 'conversation' });
});
describe('payment plan requests', () => {
  it('persists the tenant’s proposal and notifies the invoice owner', async () => {
    const response = await POST(request(), params);
    expect(response.status).toBe(200);
    expect((await response.json()).conversationId).toBe('conversation');
    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          landlordId: 'owner',
          tenantId: 'tenant',
          messages: {
            create: expect.objectContaining({
              senderId: 'tenant',
              content: expect.stringContaining('15 December'),
            }),
          },
        }),
      }),
    );
    expect(mocks.notify).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ userId: 'owner' }) }),
    );
  });
  it('does not create duplicate request threads for repeated submissions', async () => {
    mocks.conversation.mockResolvedValue({ id: 'existing' });
    expect((await (await POST(request(), params)).json()).conversationId).toBe('existing');
    expect(mocks.create).not.toHaveBeenCalled();
    expect(mocks.notify).not.toHaveBeenCalled();
  });
  it('rejects requests for invoices the tenant cannot access', async () => {
    mocks.invoice.mockResolvedValue(null);
    expect((await POST(request(), params)).status).toBe(404);
    expect(mocks.create).not.toHaveBeenCalled();
  });
});
