import { quotaError } from '@/lib/plans';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { loadAgentEstate } from '@/lib/agent-workspace';
import { prisma } from '@/lib/prisma';

const updateSchema = z.object({
  name: z.string().trim().min(2).max(160).optional(),
  description: z.string().trim().max(10000).nullable().optional(),
});

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await withAuth(request, ['agent']);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;

  const estate = await loadAgentEstate(auth.user.id, id);
  if (!estate) return NextResponse.json({ error: 'This property is not assigned to you' }, { status: 403 });
  if (!estate.permissions.can('edit_property')) {
    return NextResponse.json({ error: 'Your mandate does not include editing property information' }, { status: 403 });
  }

  try {
    const input = updateSchema.parse(await request.json());
    if (estate.kind === 'property' && estate.propertyId) {
      await prisma.property.update({
        where: { id: estate.propertyId },
        data: { name: input.name, description: input.description },
      });
    } else if (estate.listingId) {
      await prisma.listing.update({
        where: { id: estate.listingId },
        data: { title: input.name, description: input.description },
      });
    } else {
      return NextResponse.json({ error: 'This estate cannot be edited' }, { status: 400 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    const limitResponse = quotaError(error);
    if (limitResponse) return limitResponse;
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Validation failed', details: error.flatten() }, { status: 400 });
    }
    console.error('Agent estate update error:', error);
    return NextResponse.json({ error: 'Could not update property information' }, { status: 500 });
  }
}
