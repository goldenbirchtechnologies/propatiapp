import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/invoices/route';

const mock = vi.hoisted(() => ({
  auth: vi.fn(),
  listing: vi.fn(),
  create: vi.fn(),
  agreement: vi.fn(),
  unit: vi.fn(),
}));
vi.mock('@/lib/api-auth', () => ({ withAuth: mock.auth }));
vi.mock('@/lib/prisma', () => ({
  prisma: {
    listing: { findFirst: mock.listing },
    invoice: { create: mock.create },
    agreement: { findFirst: mock.agreement },
    unit: { findFirst: mock.unit },
  },
}));

const listingId = 'cm9s924a600008qkbc42fp8a7';
const request = () =>
  new NextRequest('http://localhost/api/invoices', {
    method: 'POST',
    body: JSON.stringify({
      listingId,
      tenantId: 'cm9s924a600008qkbc42fp8a8',
      amount: 135000,
      type: 'rent',
      dueDate: '2027-01-15',
      items: [{ description: 'January rent', amount: 135000 }],
    }),
  });
beforeEach(() => {
  vi.resetAllMocks();
  mock.auth.mockResolvedValue({ user: { id: 'landlord', role: 'landlord' } });
  mock.agreement.mockResolvedValue({ id: 'agreement' });
});
describe('Landlord invoice drafts', () => {
  it('accepts an owned property CUID and creates a draft', async () => {
    mock.listing.mockResolvedValue({ id: listingId });
    mock.create.mockResolvedValue({ id: 'invoice' });
    expect((await POST(request())).status).toBe(201);
    expect(mock.listing).toHaveBeenCalledWith({
      where: { id: listingId, ownerId: 'landlord' },
      select: { id: true },
    });
    expect(mock.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ listingId, landlordId: 'landlord', status: 'draft' }),
      }),
    );
  });
  it('rejects a property outside the landlord portfolio', async () => {
    mock.listing.mockResolvedValue(null);
    expect((await POST(request())).status).toBe(404);
    expect(mock.create).not.toHaveBeenCalled();
  });
});
