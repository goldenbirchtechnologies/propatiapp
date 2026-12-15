import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { getRoleRedirectPath } from '@/lib/auth';
import { getAgreementWorkflow } from '@/lib/agreements/workflow';

export async function GET(request: NextRequest) {
  const auth = await withAuth(request);
  if (auth instanceof NextResponse) return auth;
  const { user } = auth;
  const agreements = await prisma.agreement.findMany({
    where: {
      templateVars: { path: ['workflow', 'signatories'], array_contains: [{ id: user.id }] },
      status: {
        in: [
          'pending_landlord',
          'pending_tenant',
          'landlord_signed',
          'tenant_signed',
          'fully_signed',
        ],
      },
    },
    orderBy: { updatedAt: 'desc' },
    select: { id: true, status: true, listing: { select: { title: true } }, templateVars: true },
  });
  const data = agreements.flatMap((a) => {
    const signers = getAgreementWorkflow(a.templateVars).signatories;
    const index = signers.findIndex((s) => s.id === user.id);
    if (
      index < 0 ||
      signers[index].status === 'not_invited' ||
      (index < 2 && signers[index].status === 'signed')
    )
      return [];
    return [
      {
        id: a.id,
        title: a.listing.title,
        role: signers[index].role,
        status:
          a.status === 'fully_signed'
            ? 'Download signed PDF'
            : signers[index].status === 'signed'
              ? 'View signatures'
              : 'Review and sign',
        href: getRoleRedirectPath(user.role) + '/agreements/' + a.id + '/sign',
      },
    ];
  });
  return NextResponse.json(data, { headers: { 'Cache-Control': 'private, no-store' } });
}
