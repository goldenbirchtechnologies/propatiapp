import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';

// Only modify the selected registry gallery. Media may also be referenced by marketplace listings.
export async function managePhoto(
  request: NextRequest,
  { id, spaceId }: { id: string; spaceId?: string }
) {
  const auth = await withAuth(request, ['landlord']);
  if (auth instanceof NextResponse) return auth;
  const body = await request.json().catch(() => null);
  if (typeof body?.photoId !== 'string' || !body.photoId)
    return NextResponse.json({ error: 'Choose a photo.' }, { status: 400 });
  const ownerId = auth.user.id;
  const remove = request.method === 'DELETE';
  try {
    const changed = await prisma.$transaction(async (tx) => {
      if (spaceId) {
        const scope = { spaceId, space: { propertyId: id, property: { ownerId } } };
        const where = { ...scope, id: body.photoId };
        if (remove) return tx.spacePhoto.deleteMany({ where });
        const updated = await tx.spacePhoto.updateMany({ where, data: { isCover: true } });
        if (updated.count)
          await tx.spacePhoto.updateMany({
            where: { ...scope, id: { not: body.photoId }, isCover: true },
            data: { isCover: false },
          });
        return updated;
      }
      const scope = { propertyId: id, property: { ownerId } };
      const where = { ...scope, id: body.photoId };
      if (remove) return tx.propertyPhoto.deleteMany({ where });
      const updated = await tx.propertyPhoto.updateMany({ where, data: { isCover: true } });
      if (updated.count)
        await tx.propertyPhoto.updateMany({
          where: { ...scope, id: { not: body.photoId }, isCover: true },
          data: { isCover: false },
        });
      return updated;
    });
    if (!changed.count) return NextResponse.json({ error: 'Photo not found.' }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'Could not update this gallery. Try again.' }, { status: 500 });
  }
}
