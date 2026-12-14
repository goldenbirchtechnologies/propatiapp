import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';

const roles = ['landlord', 'agent', 'tenant', 'estate_manager'] as const;
function invitations(user: { id: string; email: string }) {
  return {
    role: 'owner',
    userId: null,
    status: 'invited',
    email: { equals: user.email, mode: 'insensitive' as const },
    ownershipPercent: { gt: 0 },
    subject: {
      type: 'joint',
      primaryUserId: { not: user.id },
      primaryUser: { landlordProfile: { legalEntityType: 'joint' } },
    },
  };
}
export async function GET(request: NextRequest) {
  const auth = await withAuth(request, [...roles]);
  if (auth instanceof NextResponse) return auth;
  const rows = await prisma.legalSubjectMember.findMany({
    where: invitations(auth.user),
    select: { id: true, subject: { select: { name: true } }, ownershipPercent: true },
  });
  return NextResponse.json({
    data: rows.map((row) => ({
      id: row.id,
      name: row.subject.name,
      share: String(row.ownershipPercent),
    })),
  });
}
export async function POST(request: NextRequest) {
  const auth = await withAuth(request, [...roles]);
  if (auth instanceof NextResponse) return auth;
  const input = z
    .object({ id: z.string().min(1), accept: z.boolean() })
    .safeParse(await request.json().catch(() => null));
  if (!input.success)
    return NextResponse.json({ error: 'Choose an invitation and a response.' }, { status: 400 });
  const { user } = auth;
  const { id, accept } = input.data;
  const account = await prisma.user.findUnique({
    where: { id: user.id },
    select: { idVerified: true, userKyc: { select: { status: true } } },
  });
  const verified = account?.idVerified && account.userKyc?.status === 'approved';
  const result = await prisma.$transaction(async (tx) => {
    const saved = await tx.legalSubjectMember.updateMany({
      where: { ...invitations(user), id },
      data: {
        inviteToken: null,
        userId: accept ? user.id : null,
        status: !accept ? 'rejected' : verified ? 'verified' : 'pending_verification',
        verifiedAt: accept && verified ? new Date() : null,
      },
    });
    if (!saved.count) return false;
    await tx.userSecurityEvent.create({
      data: { userId: user.id, eventType: 'co_owner_response', metadata: { memberId: id, accept } },
    });
    return true;
  });
  return result
    ? NextResponse.json({ success: true, pending: accept && !verified })
    : NextResponse.json({ error: 'This invitation is no longer available.' }, { status: 409 });
}
