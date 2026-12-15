import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { verifyDocumentIntegrity } from '@/lib/agreement-integrity';

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await withAuth(request);
  if (auth instanceof NextResponse) return auth;
  const id = (await params).id;
  const document = await prisma.document.findUnique({ where: { id }, select: { uploadedById: true } });
  if (!document) return NextResponse.json({ verified: false, reason: 'Document not found', documentId: id }, { status: 404 });
  if (document.uploadedById !== auth.user.id && auth.user.role !== 'admin') return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
  const result = await verifyDocumentIntegrity(id);
  return NextResponse.json(result, { status: result.verified ? 200 : 409, headers: { 'Cache-Control': 'private, no-store' } });
}
