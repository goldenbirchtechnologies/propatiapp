import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { uploadToCloudinary } from '@/lib/cloudinary';
import { computeDocumentVersionChainHash, sha256Hex } from '@/lib/legal-hash';

async function loadDocument(id: string, userId: string, isAdmin: boolean) {
  return prisma.document.findFirst({
    where: { id, ...(isAdmin ? {} : { uploadedById: userId }) },
    select: { id: true, uploadedById: true, url: true, version: true, currentVersion: true, chainHash: true, legalHold: true, lockedAt: true },
  });
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await withAuth(request);
  if (auth instanceof NextResponse) return auth;
  const document = await loadDocument((await params).id, auth.user.id, auth.user.role === 'admin');
  if (!document) return NextResponse.json({ error: 'Document not found' }, { status: 404 });
  const versions = await prisma.documentVersion.findMany({ where: { documentId: document.id }, orderBy: { version: 'asc' } });
  return NextResponse.json(versions.map((version) => ({ ...version, sizeBytes: version.sizeBytes ? Number(version.sizeBytes) : null })), { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await withAuth(request);
  if (auth instanceof NextResponse) return auth;
  const document = await loadDocument((await params).id, auth.user.id, auth.user.role === 'admin');
  if (!document) return NextResponse.json({ error: 'Document not found' }, { status: 404 });
  if (document.legalHold || document.lockedAt) return NextResponse.json({ error: 'Document is locked and cannot receive new versions.' }, { status: 409 });
  const file = (await request.formData()).get('file');
  if (!(file instanceof File) || file.size === 0) return NextResponse.json({ error: 'Choose a non-empty file.' }, { status: 400 });
  if (file.size > 20 * 1024 * 1024) return NextResponse.json({ error: 'Files must be 20 MB or smaller.' }, { status: 413 });
  const bytes = Buffer.from(await file.arrayBuffer());
  const uploaded = await uploadToCloudinary(file, `propati/documents/${document.uploadedById}`, 'raw', 'authenticated');
  const createdAt = new Date();
  const version = (document.currentVersion ?? document.version) + 1;
  const contentHash = sha256Hex(bytes);
  const chainHash = computeDocumentVersionChainHash(document.chainHash, contentHash, createdAt);
  const updated = await prisma.$transaction(async (tx) => {
    const changed = await tx.document.updateMany({
      where: { id: document.id, currentVersion: document.currentVersion, legalHold: false, lockedAt: null },
      data: { url: uploaded.url, version, currentVersion: version, chainHash, updatedAt: createdAt },
    });
    if (!changed.count) throw new Error('DOCUMENT_VERSION_CONFLICT');
    await tx.documentVersion.create({ data: { documentId: document.id, version, url: uploaded.url, sizeBytes: BigInt(bytes.length), mimeType: file.type || null, contentHash, chainHash, createdAt } });
    return tx.document.findUnique({ where: { id: document.id }, select: { id: true, version: true, currentVersion: true, url: true, chainHash: true } });
  }).catch((error) => {
    if (error instanceof Error && error.message === 'DOCUMENT_VERSION_CONFLICT') return null;
    throw error;
  });
  if (!updated) return NextResponse.json({ error: 'Document changed while uploading. Refresh and retry.' }, { status: 409 });
  return NextResponse.json({ document: updated, version: { version, url: uploaded.url, contentHash, chainHash, createdAt } }, { status: 201 });
}
