import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await withAuth(request);
  if (auth instanceof NextResponse) return auth;
  const id = (await params).id;
  const document = await prisma.document.findFirst({ where: { id, ...(auth.user.role === 'admin' ? {} : { uploadedById: auth.user.id }) }, select: { id: true, legalHold: true } });
  if (!document) return NextResponse.json({ error: 'Document not found' }, { status: 404 });
  const lockedAt = new Date();
  const updated = await prisma.document.update({ where: { id }, data: { legalHold: true, lockedAt, lockedBy: auth.user.id } });
  return NextResponse.json({ id: updated.id, legalHold: updated.legalHold, lockedAt: updated.lockedAt, lockedBy: updated.lockedBy }, { headers: { 'Cache-Control': 'private, no-store' } });
}
