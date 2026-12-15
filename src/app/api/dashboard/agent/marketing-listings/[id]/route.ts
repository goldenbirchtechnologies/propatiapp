import { quotaError } from '@/lib/plans';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { getActiveAgentAssignment, hasAgentPermission } from '@/lib/agent-access';
import { publicationIssues } from '@/lib/public-listing';

const updateSchema = z.object({
  title: z.string().min(5).max(160).optional(),
  description: z.string().max(5000).optional().nullable(),
  media: z.array(z.string().url()).max(30).optional(),
  action: z.enum(['save', 'submit', 'publish', 'withdraw', 'pause', 'unpublish', 'close']).default('save'),
});

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const authResult = await withAuth(request, ['agent']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;
  const { id } = await params;
  try {
    const input = updateSchema.parse(await request.json());
    const listing = await prisma.marketingListing.findUnique({ where: { id }, select: { id: true, agentId: true, assignmentId: true, sourceListingId: true, status: true, approvalStatus: true } });
    if (!listing || listing.agentId !== user.id) return NextResponse.json({ error: 'Marketing listing not found' }, { status: 404 });
    const assignment = await getActiveAgentAssignment(user.id, listing.sourceListingId);
    if (!assignment || assignment.id !== listing.assignmentId) return NextResponse.json({ error: 'This assignment is no longer active' }, { status: 403 });
    if (input.title !== undefined || input.description !== undefined) {
      if (!hasAgentPermission(assignment.permissions, 'edit_marketing_content', 'create_marketing_listing')) return NextResponse.json({ error: 'Marketing content editing is not delegated for this assignment' }, { status: 403 });
    }
    if (input.media !== undefined && !hasAgentPermission(assignment.permissions, 'upload_marketing_media', 'edit_marketing_content')) return NextResponse.json({ error: 'Marketing media upload is not delegated for this assignment' }, { status: 403 });
    if (input.action === 'submit' && !hasAgentPermission(assignment.permissions, 'edit_marketing_content', 'create_marketing_listing', 'publish_listing', 'publish_listings')) return NextResponse.json({ error: 'Submitting this listing is not delegated for this assignment' }, { status: 403 });
    if (input.action === 'publish' && !hasAgentPermission(assignment.permissions, 'publish_listing', 'publish_listings')) return NextResponse.json({ error: 'Publication is not delegated for this assignment; submit it for owner approval instead' }, { status: 403 });
    if (input.action === 'withdraw' && !hasAgentPermission(assignment.permissions, 'publish_listing', 'publish_listings', 'edit_marketing_content')) return NextResponse.json({ error: 'Listing withdrawal is not delegated for this assignment' }, { status: 403 });
    if (['pause', 'unpublish', 'close'].includes(input.action) && !hasAgentPermission(assignment.permissions, 'publish_listing', 'publish_listings')) {
      return NextResponse.json({ error: 'Listing availability changes are not delegated for this assignment' }, { status: 403 });
    }
    if (input.action === 'publish') {
      const source = await prisma.listing.findUnique({ where: { id: listing.sourceListingId }, include: { owner: { select: { fullName: true, email: true, phone: true } }, agent: { select: { fullName: true, email: true, phone: true } } } });
      const current = await prisma.marketingListing.findUnique({ where: { id }, select: { title: true, description: true } });
      const issues = source && current ? publicationIssues({ ...source, title: input.title ?? current.title, description: input.description ?? current.description }) : ['Source listing is unavailable.'];
      if (issues.length) return NextResponse.json({ error: 'Complete the listing before publication', issues }, { status: 422 });
    }

    const now = new Date();
    const data: Record<string, unknown> = {};
    if (input.title !== undefined) data.title = input.title;
    if (input.description !== undefined) data.description = input.description;
    if (input.media !== undefined) data.media = input.media;
    if (input.action === 'submit') { data.status = 'draft'; data.approvalStatus = 'pending'; data.rejectionReason = null; }
    if (input.action === 'publish') { data.status = 'published'; data.approvalStatus = 'approved'; data.publishedAt = now; data.approvedAt = now; data.rejectionReason = null; }
    if (input.action === 'withdraw') { data.status = 'withdrawn'; }
    if (input.action === 'pause') { data.status = 'paused'; }
    if (input.action === 'unpublish') { data.status = 'withdrawn'; }
    if (input.action === 'close') { data.status = 'closed'; }
    const updated = await prisma.marketingListing.update({ where: { id }, data, include: { sourceListing: { select: { id: true, title: true, address: true } } } });
    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    const limitResponse = quotaError(error);
    if (limitResponse) return limitResponse;
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Invalid marketing listing update', details: error.flatten() }, { status: 400 });
    console.error('Agent marketing listing update error:', error);
    return NextResponse.json({ error: 'Unable to update marketing listing' }, { status: 500 });
  }
}
