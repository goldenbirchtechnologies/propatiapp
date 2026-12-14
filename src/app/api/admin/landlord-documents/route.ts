import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';

export async function POST(request: NextRequest) {
  const auth = await withAuth(request, ['admin']);
  if (auth instanceof NextResponse) return auth;
  const input = z
    .object({
      id: z.string().min(1),
      status: z.enum(['under_review', 'verified', 'action_required']),
      note: z.string().trim().max(500),
    })
    .safeParse(await request.json().catch(() => null));
  if (!input.success || (input.data.status === 'action_required' && !input.data.note))
    return NextResponse.json(
      { error: 'Provide a note explaining what needs correcting.' },
      { status: 400 }
    );
  const { id, status, note } = input.data;
  const saved = await prisma.$transaction(async (tx) => {
    const result = await tx.landlordDocument.updateMany({
      where: {
        id,
        status: { in: ['submitted', 'under_review'] },
        ...(status === 'verified'
          ? { OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] }
          : {}),
      },
      data: { status, reviewNote: note || null },
    });
    if (!result.count) return false;
    await tx.userSecurityEvent.create({
      data: {
        userId: auth.user.id,
        eventType: 'landlord_document_decision',
        metadata: { documentId: id, status },
      },
    });
    return true;
  });
  return saved
    ? NextResponse.json({ success: true })
    : NextResponse.json(
        { error: 'This document has expired or has already been reviewed.' },
        { status: 409 }
      );
}
