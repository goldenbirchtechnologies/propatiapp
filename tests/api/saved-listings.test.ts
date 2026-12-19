import { describe, expect, it, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { publicListingWhere } from '@/lib/public-listing';

var mockWithAuth: ReturnType<typeof vi.fn>;
var mockListingFindUnique: ReturnType<typeof vi.fn>;
var mockSavedListingFindUnique: ReturnType<typeof vi.fn>;
var mockSavedListingCount: ReturnType<typeof vi.fn>;
var mockSavedListingCreate: ReturnType<typeof vi.fn>;
var mockSavedListingDelete: ReturnType<typeof vi.fn>;
var mockSavedSearchCount: ReturnType<typeof vi.fn>;
var mockTransaction: ReturnType<typeof vi.fn>;
var mockEffectivePlan: ReturnType<typeof vi.fn>;

vi.mock('@/lib/api-auth', () => {
  mockWithAuth = vi.fn();
  return { withAuth: mockWithAuth };
});

vi.mock('@/lib/billing', () => {
  mockEffectivePlan = vi.fn();
  return { effectivePlan: mockEffectivePlan };
});

vi.mock('@/lib/prisma', () => {
  mockListingFindUnique = vi.fn();
  mockSavedListingFindUnique = vi.fn();
  mockSavedListingCount = vi.fn();
  mockSavedListingCreate = vi.fn();
  mockSavedListingDelete = vi.fn();
  mockSavedSearchCount = vi.fn();
  mockTransaction = vi.fn();

  return {
    prisma: {
      listing: { findUnique: mockListingFindUnique },
      savedListing: {
        findUnique: mockSavedListingFindUnique,
        count: mockSavedListingCount,
        create: mockSavedListingCreate,
        deleteMany: mockSavedListingDelete,
      },
      savedSearch: { count: mockSavedSearchCount },
      $transaction: mockTransaction,
    },
  };
});

import { DELETE, POST } from '@/app/api/listings/[id]/save/route';

function request() {
  return new NextRequest('http://localhost/api/listings/listing-1/save', { method: 'POST' });
}

describe('Saved listing quota', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockWithAuth.mockResolvedValue({ user: { id: 'tenant-1', role: 'tenant' } });
    mockListingFindUnique.mockResolvedValue({ id: 'listing-1' });
    mockSavedListingFindUnique.mockResolvedValue(null);
    mockSavedListingCount.mockResolvedValue(5);
    mockSavedSearchCount.mockResolvedValue(0);
    mockSavedListingCreate.mockResolvedValue({ id: 'saved-1' });
    mockEffectivePlan.mockResolvedValue('TENANT_FREE');
    mockTransaction.mockImplementation(async (callback: (tx: unknown) => Promise<unknown>) =>
      callback({
        listing: { findUnique: mockListingFindUnique },
        savedListing: {
          findUnique: mockSavedListingFindUnique,
          count: mockSavedListingCount,
          create: mockSavedListingCreate,
          delete: mockSavedListingDelete,
        },
        savedSearch: { count: mockSavedSearchCount },
      }),
    );
  });

  it('declines a new save when the property has left the public catalogue', async () => {
    mockListingFindUnique.mockResolvedValue(null);
    const response = await POST(request(), { params: Promise.resolve({ id: 'listing-1' }) });
    expect(mockListingFindUnique).toHaveBeenCalledWith({
      where: { ...publicListingWhere, id: 'listing-1' },
      select: { id: true },
    });
    expect(response.status).toBe(404);
    expect(mockEffectivePlan).not.toHaveBeenCalled();
    expect(mockSavedListingCreate).not.toHaveBeenCalled();
  });

  it('saves an available property below the quota', async () => {
    mockSavedListingCount.mockResolvedValue(1);
    const response = await POST(request(), { params: Promise.resolve({ id: 'listing-1' }) });
    expect(await response.json()).toMatchObject({ saved: true });
    expect(mockSavedListingCreate).toHaveBeenCalledWith({ data: { userId: 'tenant-1', listingId: 'listing-1' } });
  });

  it('removes only this user’s bookmark even after the listing is withdrawn', async () => {
    const response = await DELETE(request(), { params: Promise.resolve({ id: 'listing-1' }) });
    expect(await response.json()).toMatchObject({ saved: false });
    expect(mockSavedListingDelete).toHaveBeenCalledWith({ where: { userId: 'tenant-1', listingId: 'listing-1' } });
    expect(mockListingFindUnique).not.toHaveBeenCalled();
  });

  it('rejects a sixth saved property on the free tenant plan', async () => {
    const response = await POST(request(), { params: Promise.resolve({ id: 'listing-1' }) });

    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ code: 'FEATURE_GATED' });
    expect(mockSavedListingCreate).not.toHaveBeenCalled();
  });

  it('allows a tenant to remove a saved property at the quota', async () => {
    mockSavedListingFindUnique.mockResolvedValue({ id: 'saved-1' });

    const response = await POST(request(), { params: Promise.resolve({ id: 'listing-1' }) });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ saved: false });
    expect(mockSavedListingDelete).toHaveBeenCalledWith({ where: { id: 'saved-1' } });
    expect(mockListingFindUnique).not.toHaveBeenCalled();
  });
});
