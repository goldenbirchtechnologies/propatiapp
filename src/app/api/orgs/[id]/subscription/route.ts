import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import * as billing from '@/app/api/subscriptions/route';

async function handle(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const auth = await withAuth(req, ['estate_manager']);
  if (auth instanceof NextResponse) return auth;
  const { id } = await ctx.params;
  const org = await prisma.organisation.findFirst({ where: { id, ownerId: auth.user.id } });
  if (!org)
    return NextResponse.json(
      { error: 'Only the portfolio owner can manage billing.' },
      { status: 403 },
    );
  return req.method === 'GET' ? billing.GET(req) : billing.POST(req);
}
export { handle as GET, handle as POST };
