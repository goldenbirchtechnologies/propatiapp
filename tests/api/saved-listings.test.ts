import { describe, expect, it, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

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
  return { withAuth: (...args: unknown[]) => mockWithAuth(...args) };
});

vi.mock('@/lib/billing', () => {
  mockEffectivePlan = vi.fn();
  return { effectivePlan: (...args: unknown[]) => mockEffectivePlan(...args) };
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
        delete: mockSavedListingDelete,
      },
      savedSearch: { count: mockSavedSearchCount },
      $transaction: (...args: unknown[]) => mockTransaction(...args),
    },
  };
});

import { POST } from '@/app/api/listings/[id]/save/route';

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
  });
});
