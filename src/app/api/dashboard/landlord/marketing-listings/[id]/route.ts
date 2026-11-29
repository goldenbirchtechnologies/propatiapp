import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';

const decisionSchema = z.object({
  action: z.enum(['approve', 'reject']),
  reason: z.string().trim().max(2000).optional(),
});

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const authResult = await withAuth(request, ['landlord', 'admin']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const { id } = await params;
    const input = decisionSchema.parse(await request.json());
    const listing = await prisma.marketingListing.findUnique({ where: { id }, select: { id: true, ownerId: true, status: true } });
    if (!listing || (user.role !== 'admin' && listing.ownerId !== user.id)) return NextResponse.json({ error: 'Marketing listing not found' }, { status: 404 });
    if (input.action === 'reject' && !input.reason) return NextResponse.json({ error: 'A rejection reason is required' }, { status: 400 });

    const now = new Date();
    const updated = await prisma.marketingListing.update({
      where: { id },
      data: input.action === 'approve'
        ? { status: 'published', approvalStatus: 'approved', approvedAt: now, publishedAt: now, rejectionReason: null }
        : { status: 'draft', approvalStatus: 'rejected', rejectionReason: input.reason },
      include: {
        agent: { select: { fullName: true } },
        sourceListing: { select: { id: true, title: true, address: true } },
      },
    });
    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Invalid approval decision', details: error.flatten() }, { status: 400 });
    console.error('Landlord marketing listing decision error:', error);
    return NextResponse.json({ error: 'Unable to update marketing listing' }, { status: 500 });
  }
}
