import { alertData } from '@/i18n/alert-data';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';

const schema = z.object({ status: z.enum(['awaiting_review', 'quoted', 'in_progress', 'completed', 'rejected']), quoteAmount: z.number().finite().nonnegative().nullable(), estimatedDays: z.number().int().positive().nullable(), requiredDocuments: z.array(z.string().min(1).max(120)).max(20), responseNote: z.string().max(2000).nullable() }).refine(input => input.status !== 'quoted' || input.quoteAmount !== null && input.estimatedDays !== null, { message: 'A quote requires an amount and estimated timeline.' });
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await withAuth(request, ['admin']);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    const input = schema.parse(await request.json());
    const existing = await prisma.dueDiligenceRequest.findUnique({ where: { id } });
    if (!existing) return NextResponse.json({ error: 'Request not found.' }, { status: 404 });
    const updated = await prisma.$transaction(async tx => {
      const record = await tx.dueDiligenceRequest.update({ where: { id }, data: { status: input.status, quoteAmount: input.quoteAmount, estimatedDays: input.estimatedDays, requiredDocuments: input.requiredDocuments, responseNote: input.responseNote } });
      await tx.notification.create({ data: { userId: existing.requesterId, type: 'system', title: 'Due diligence request updated', body: `Your ${existing.service.replace(/_/g, ' ')} request is ${input.status.replace(/_/g, ' ')}.`, data: { alert: alertData('diligence', { service: existing.service, status: input.status }), dueDiligenceRequestId: id } } });
      return record;
    });
    return NextResponse.json({ request: { ...updated, quoteAmount: updated.quoteAmount == null ? null : Number(updated.quoteAmount) } });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Invalid request update.' }, { status: 400 });
    console.error('Due diligence update error', error); return NextResponse.json({ error: 'Could not update request.' }, { status: 500 });
  }
}
