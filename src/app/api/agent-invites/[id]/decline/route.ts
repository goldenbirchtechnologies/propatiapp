import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const authResult = await withAuth(request, ['agent']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;
  const { id } = await params;
  const invite = await prisma.agentInvite.findUnique({ where: { id }, select: { id: true, email: true, agentId: true, status: true } });
  if (!invite || (invite.agentId && invite.agentId !== user.id) || invite.email.toLowerCase() !== user.email.toLowerCase()) return NextResponse.json({ error: 'Invitation not found' }, { status: 404 });
  if (invite.status !== 'pending') return NextResponse.json({ error: 'This invitation is no longer pending' }, { status: 409 });
  const updated = await prisma.agentInvite.update({ where: { id }, data: { status: 'declined', agentId: user.id }, select: { id: true, status: true } });
  return NextResponse.json({ success: true, data: updated });
}
