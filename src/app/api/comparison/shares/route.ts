import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { loadComparisonListings } from '@/lib/comparison-server';
import { hashComparisonToken, resolveComparisonShare } from '@/lib/comparison-share';

const createSchema = z.object({ ids: z.array(z.string().min(1).max(100)).min(1).max(4), expiresAt: z.string().nullable().optional() });
export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get('token');
  try {
    if (token) {
      const share = await resolveComparisonShare(token);
      if (!share) return NextResponse.json({ error: 'This comparison link has expired or been revoked.' }, { status: 404 });
      return NextResponse.json({ ids: share.listingIds }, { headers: { 'Cache-Control': 'no-store' } });
    }
    const auth = await withAuth(request);
    if (auth instanceof NextResponse) return auth;
    const shares = await prisma.comparisonShare.findMany({ where: { creatorId: auth.user.id }, select: { id: true, listingIds: true, createdAt: true, expiresAt: true, revokedAt: true }, orderBy: { createdAt: 'desc' }, take: 50 });
    return NextResponse.json({ shares }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) { console.error('Comparison share GET error', error); return NextResponse.json({ error: 'Could not open shared comparison.' }, { status: 500 }); }
}
export async function POST(request: NextRequest) {
  const auth = await withAuth(request);
  if (auth instanceof NextResponse) return auth;
  try {
    const input = createSchema.parse(await request.json());
    const ids = Array.from(new Set(input.ids));
    const listings = await loadComparisonListings(ids);
    if (listings.length !== ids.length) return NextResponse.json({ error: 'Only available public listings may be shared.' }, { status: 400 });
    const expiresAt = input.expiresAt ? new Date(`${input.expiresAt}T23:59:59.999Z`) : null;
    if (expiresAt && (!Number.isFinite(expiresAt.getTime()) || expiresAt <= new Date())) return NextResponse.json({ error: 'Choose a future expiry date.' }, { status: 400 });
    const token = randomBytes(32).toString('hex');
    const share = await prisma.comparisonShare.create({ data: { tokenHash: hashComparisonToken(token), creatorId: auth.user.id, listingIds: ids, expiresAt } });
    const origin = process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin;
    return NextResponse.json({ share: { id: share.id, url: `${origin.replace(/\/$/, '')}/compare?share=${token}`, expiresAt: share.expiresAt } }, { status: 201 });
  } catch (error) { if (error instanceof z.ZodError) return NextResponse.json({ error: 'Select one to four properties and a valid expiry date.' }, { status: 400 }); console.error('Comparison share POST error', error); return NextResponse.json({ error: 'Could not create comparison link.' }, { status: 500 }); }
}
export async function DELETE(request: NextRequest) {
  const auth = await withAuth(request);
  if (auth instanceof NextResponse) return auth;
  const id = request.nextUrl.searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'Share ID is required.' }, { status: 400 });
  const result = await prisma.comparisonShare.updateMany({ where: { id, creatorId: auth.user.id, revokedAt: null }, data: { revokedAt: new Date() } });
  return result.count ? NextResponse.json({ success: true }) : NextResponse.json({ error: 'Share not found.' }, { status: 404 });
}
