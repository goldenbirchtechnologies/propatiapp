import { alertData } from '@/i18n/alert-data';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { loadComparisonListings } from '@/lib/comparison-server';

const schema = z.object({ listingId: z.string().min(1).max(100), service: z.enum(['title_search', 'survey', 'structural', 'deed_review']) });
export async function GET(request: NextRequest) {
  const auth = await withAuth(request);
  if (auth instanceof NextResponse) return auth;
  const requests = await prisma.dueDiligenceRequest.findMany({ where: auth.user.role === 'admin' ? undefined : { requesterId: auth.user.id }, orderBy: { createdAt: 'desc' }, take: 100 });
  return NextResponse.json({ requests }, { headers: { 'Cache-Control': 'private, no-store' } });
}
export async function POST(request: NextRequest) {
  const auth = await withAuth(request);
  if (auth instanceof NextResponse) return auth;
  try {
    const input = schema.parse(await request.json());
    const listings = await loadComparisonListings([input.listingId]);
    if (!listings.length) return NextResponse.json({ error: 'This listing is no longer available.' }, { status: 404 });
    const result = await prisma.$transaction(async tx => {
      const created = await tx.dueDiligenceRequest.create({ data: { requesterId: auth.user.id, listingId: input.listingId, service: input.service } });
      const admins = await tx.user.findMany({ where: { role: 'admin' }, select: { id: true }, take: 20 });
      if (admins.length) await tx.notification.createMany({ data: admins.map(admin => ({ userId: admin.id, type: 'system', title: 'Due diligence request', body: `${auth.user.fullName} requested ${input.service.replace(/_/g, ' ')} for ${listings[0].title}`, data: { alert: alertData('diligenceNew', { name: auth.user.fullName, service: input.service, property: listings[0].title }), dueDiligenceRequestId: created.id, listingId: input.listingId } })) });
      return created;
    });
    return NextResponse.json({ request: result }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Choose a property and service.' }, { status: 400 });
    console.error('Due diligence request error', error);
    return NextResponse.json({ error: 'Could not submit due diligence request.' }, { status: 500 });
  }
}
