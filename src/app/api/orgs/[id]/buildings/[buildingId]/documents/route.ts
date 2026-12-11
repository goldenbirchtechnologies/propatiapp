import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { getOrgPropertyAccess } from '@/lib/org-property-access';
import { prisma } from '@/lib/prisma';
import { cloudinary } from '@/lib/cloudinary';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const documentSchema = z.object({
  unitId: z.string().min(1).optional(),
  name: z.string().trim().min(1).max(180),
  type: z.string().trim().min(1).max(80).default('other'),
  url: z.string().refine((value) => value === 'private:cloudinary' || /^private:local:[0-9a-f-]+\.(pdf|jpg|png|webp)$/i.test(value), 'Invalid private document reference'),
  publicId: z.string().max(240).optional(),
  mimeType: z.string().max(120).optional(),
  sizeBytes: z.number().int().nonnegative().optional(),
});

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string; buildingId: string }> }) {
  const auth = await withAuth(request, ['estate_manager', 'admin']); if (auth instanceof NextResponse) return auth;
  const { id, buildingId } = await params; const access = await getOrgPropertyAccess(auth.user, id, 'view');
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  const documentId = request.nextUrl.searchParams.get('documentId');
  const document = documentId && await prisma.buildingDocument.findFirst({ where: { id: documentId, buildingId, building: { organizationId: id } } });
  if (!document) return NextResponse.json({ error: 'Document not found.' }, { status: 404 });
  if (document.accessLevel === 'managers' && !access.canManage) return NextResponse.json({ error: 'This document is restricted to organisation managers.' }, { status: 403 });
  if (document.url === 'private:cloudinary' && document.publicId?.startsWith(`propati/estate-manager/${id}/private-documents/`)) {
    const signed = cloudinary.utils.private_download_url(document.publicId, '', { resource_type: 'raw', type: 'authenticated', expires_at: Math.floor(Date.now() / 1000) + 60 });
    return NextResponse.redirect(signed, { status: 302, headers: { 'Cache-Control': 'private, no-store' } });
  }
  const match = /^private:local:([0-9a-f-]+\.(?:pdf|jpg|png|webp))$/i.exec(document.url);
  if (match) {
    try { const bytes = await readFile(path.join(tmpdir(), 'propati-private-buildings', id, match[1])); return new NextResponse(bytes, { headers: { 'Content-Type': document.mimeType || 'application/octet-stream', 'Content-Disposition': 'attachment', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } }); }
    catch { return NextResponse.json({ error: 'Document is unavailable.' }, { status: 404 }); }
  }
  if (document.url.startsWith(`/uploads/estate-manager/${id}/buildings/`)) return NextResponse.redirect(new URL(document.url, request.url), { status: 302, headers: { 'Cache-Control': 'private, no-store' } });
  if (/^https?:\/\//i.test(document.url)) return NextResponse.redirect(document.url, { status: 302, headers: { 'Cache-Control': 'private, no-store' } });
  return NextResponse.json({ error: 'Document is unavailable.' }, { status: 404 });
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; buildingId: string }> },
) {
  const auth = await withAuth(request, ['estate_manager', 'admin']);
  if (auth instanceof NextResponse) return auth;
  const { id, buildingId } = await params;
  const access = await getOrgPropertyAccess(auth.user, id, 'manage');
  if (!access.allowed) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const building = await prisma.building.findFirst({
    where: { id: buildingId, organizationId: id },
    select: { id: true, name: true },
  });
  if (!building) {
    return NextResponse.json({ error: 'Building not found' }, { status: 404 });
  }

  try {
    const parsed = documentSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Please provide valid document metadata.', details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    if (parsed.data.url === 'private:cloudinary' && !parsed.data.publicId?.startsWith(`propati/estate-manager/${id}/private-documents/`)) return NextResponse.json({ error: 'Invalid document reference.' }, { status: 400 });
    if (parsed.data.unitId && !await prisma.unit.findFirst({ where: { id: parsed.data.unitId, buildingId, organizationId: id }, select: { id: true } })) return NextResponse.json({ error: 'Unit not found in this building.' }, { status: 400 });

    const document = await prisma.$transaction(async (tx) => {
      const created = await tx.buildingDocument.create({
        data: {
          buildingId,
          unitId: parsed.data.unitId,
          uploadedById: auth.user.id,
          name: parsed.data.name,
          type: parsed.data.type,
          accessLevel: parsed.data.unitId ? 'managers' : 'org_view',
          url: parsed.data.url,
          publicId: parsed.data.publicId,
          mimeType: parsed.data.mimeType,
          sizeBytes: parsed.data.sizeBytes,
        },
      });
      await tx.buildingActivity.create({
        data: {
          buildingId,
          actorId: auth.user.id,
          action: 'document.uploaded',
          summary: `${created.name} was added to ${building.name}.`,
          metadata: { documentId: created.id, documentType: created.type, ...(created.unitId ? { unitId: created.unitId } : {}) },
        },
      });
      return created;
    });

    return NextResponse.json({ success: true, data: { ...document, sizeBytes: document.sizeBytes?.toString() ?? null } }, { status: 201 });
  } catch (error) {
    console.error('Building document POST error:', error);
    return NextResponse.json({ error: 'Could not save this document.' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; buildingId: string }> },
) {
  const auth = await withAuth(request, ['estate_manager', 'admin']);
  if (auth instanceof NextResponse) return auth;
  const { id, buildingId } = await params;
  const access = await getOrgPropertyAccess(auth.user, id, 'manage');
  if (!access.allowed) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }
  const documentId = request.nextUrl.searchParams.get('documentId');
  if (!documentId) {
    return NextResponse.json({ error: 'documentId is required' }, { status: 400 });
  }

  const document = await prisma.buildingDocument.findFirst({
    where: { id: documentId, buildingId, building: { organizationId: id } },
    select: { id: true, name: true, unitId: true },
  });
  if (!document) {
    return NextResponse.json({ error: 'Document not found' }, { status: 404 });
  }

  await prisma.$transaction([
    prisma.buildingDocument.delete({ where: { id: documentId } }),
    prisma.buildingActivity.create({
      data: {
        buildingId,
        actorId: auth.user.id,
        action: 'document.removed',
        summary: `${document.name} was removed from the building record.`,
        metadata: { documentId, ...(document.unitId ? { unitId: document.unitId } : {}) },
      },
    }),
  ]);
  return NextResponse.json({ success: true });
}
