import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth, errorResponse, successResponse } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';

const schema = z.object({
  exhibitNumber: z.string().trim().min(1).max(40),
  category: z.enum(['agreement', 'signature', 'stamp_certificate', 'payment', 'message', 'audit_log', 'other']),
  title: z.string().trim().min(1).max(240),
  description: z.string().trim().max(2000).nullable().optional(),
  url: z.string().url().nullable().optional(),
  sourceRecordId: z.string().trim().max(120).nullable().optional(),
  sourceTable: z.string().trim().max(120).nullable().optional(),
  contentHash: z.string().regex(/^sha256:[a-f0-9]{64}$/i).nullable().optional(),
  sortOrder: z.number().int().min(0).max(100000).optional(),
});

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await withAuth(request, ['admin']);
  if (auth instanceof NextResponse) return auth;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return errorResponse('Invalid evidence exhibit.', 400, parsed.error.flatten());
  const packId = (await params).id;
  try {
    const pack = await prisma.evidencePack.findUnique({ where: { id: packId }, select: { status: true } });
    if (!pack) return errorResponse('Evidence pack not found', 404);
    if (pack.status === 'sealed' || pack.status === 'revoked') return errorResponse('Sealed evidence packs are immutable.', 409);
    const exhibit = await prisma.evidenceExhibit.create({
      data: {
        packId,
        exhibitNumber: parsed.data.exhibitNumber,
        category: parsed.data.category,
        title: parsed.data.title,
        description: parsed.data.description ?? null,
        url: parsed.data.url ?? null,
        sourceRecordId: parsed.data.sourceRecordId ?? null,
        sourceTable: parsed.data.sourceTable ?? null,
        contentHash: parsed.data.contentHash ?? null,
        sortOrder: parsed.data.sortOrder ?? 0,
        createdBy: auth.user.id,
      },
    });
    await prisma.evidencePack.update({ where: { id: packId }, data: { exhibitCount: { increment: 1 } } });
    return successResponse(exhibit, 'Evidence exhibit added');
  } catch (error) {
    if (error instanceof Error && 'code' in error && (error as { code?: string }).code === 'P2002') return errorResponse('Exhibit number already exists in this pack.', 409);
    return errorResponse('Failed to add evidence exhibit', 500);
  }
}
