import { NextRequest, NextResponse } from 'next/server';
import { beforeEach, it, expect, vi } from 'vitest';
import { withAuth } from '@/lib/api-auth';
import { managePhoto } from '@/app/api/properties/[id]/photos/manage';

const mocks = vi.hoisted(() => ({
  propertyPhoto: { updateMany: vi.fn(), deleteMany: vi.fn() },
  spacePhoto: { updateMany: vi.fn(), deleteMany: vi.fn() },
}));
vi.mock('@/lib/api-auth', () => ({ withAuth: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: { $transaction: vi.fn((fn) => fn(mocks)) } }));
const request = (method: string) =>
  new NextRequest('http://localhost/api/properties/house/photos', {
    method,
    body: JSON.stringify({ photoId: 'photo1' }),
  });
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(withAuth).mockResolvedValue({ user: { id: 'owner', role: 'landlord' } } as Awaited<
    ReturnType<typeof withAuth>
  >);
});
it('does not change a cover if the submitted photo is outside the landlord’s unit', async () => {
  mocks.spacePhoto.updateMany.mockResolvedValue({ count: 0 });
  const response = await managePhoto(request('PATCH'), { id: 'house', spaceId: 'apartment' });
  expect(response.status).toBe(404);
  expect(mocks.spacePhoto.updateMany).toHaveBeenCalledExactlyOnceWith({
    where: {
      id: 'photo1',
      spaceId: 'apartment',
      space: { propertyId: 'house', property: { ownerId: 'owner' } },
    },
    data: { isCover: true },
  });
  expect(mocks.propertyPhoto.updateMany).not.toHaveBeenCalled();
});
it('scopes gallery removal to the property and the authenticated owner', async () => {
  mocks.propertyPhoto.deleteMany.mockResolvedValue({ count: 1 });
  const response = await managePhoto(request('DELETE'), { id: 'house' });
  expect(response.status).toBe(200);
  expect(mocks.propertyPhoto.deleteMany).toHaveBeenCalledWith({
    where: { id: 'photo1', propertyId: 'house', property: { ownerId: 'owner' } },
  });
  expect(mocks.spacePhoto.deleteMany).not.toHaveBeenCalled();
});
it('returns the auth response before changing photos', async () => {
  vi.mocked(withAuth).mockResolvedValue(new NextResponse(null, { status: 403 }));
  const req = request('DELETE');
  expect((await managePhoto(req, { id: 'house' })).status).toBe(403);
  expect(withAuth).toHaveBeenCalledWith(req, ['landlord']);
  expect(mocks.propertyPhoto.deleteMany).not.toHaveBeenCalled();
});
