import { NextRequest, NextResponse } from 'next/server';
import { activeSeatWhere } from '@/lib/domains/management';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { currentPlan, price } from '@/lib/plans';
import { getSubscriptionPlans } from '@/lib/subscription';

export async function GET(request: NextRequest) {
  const authResult = await withAuth(request, ['estate_manager', 'admin']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const ownedOrg = await prisma.organisation.findFirst({
      where: { ownerId: user.id },
      select: { id: true },
    });

    const membership = ownedOrg
      ? null
      : await prisma.orgMember.findFirst({
          where: { userId: user.id, ...activeSeatWhere },
          select: { orgId: true, org: { select: { id: true } } },
        });

    const orgId =
      request.nextUrl.searchParams.get('orgId') ||
      ownedOrg?.id ||
      membership?.orgId ||
      membership?.org?.id;

    if (!orgId) {
      return NextResponse.json({
        noOrg: true,
        org: null,
        subscription: null,
        planDetails: null,
        unitCount: 0,
        teamMemberCount: 0,
        billingHistory: [],
        availablePlans: [],
      });
    }

    // Estate managers can only view their own org data
    if (user.role === 'estate_manager') {
      const ownerOnly = await prisma.organisation.findFirst({
        where: { id: orgId, ownerId: user.id },
        select: { id: true },
      });
      const isMember = await prisma.orgMember.findFirst({
        where: { orgId, userId: user.id, ...activeSeatWhere },
      });
      if (!ownerOnly && !isMember) {
        return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
      }
    }

    const org = await prisma.organisation.findUnique({
      where: { id: orgId },
      select: { id: true, name: true, ownerId: true, billingEmail: true },
    });
    if (!org) {
      return NextResponse.json({
        noOrg: true,
        org: null,
        subscription: null,
        planDetails: null,
        unitCount: 0,
        teamMemberCount: 0,
        billingHistory: [],
        availablePlans: [],
      });
    }

    const userId = org.ownerId;
    const [account, unitCount, teamMemberCount, invoices] = await Promise.all([
      prisma.billingAccount.findUnique({ where: { userId } }),
      prisma.unit.count({ where: { organizationId: orgId } }),
      prisma.orgMember.count({ where: { orgId, status: 'active', userId: { not: null } } }),
      userId === user.id || user.role === 'admin'
        ? prisma.billingInvoice.findMany({
            where: { userId, status: 'paid' },
            orderBy: { createdAt: 'desc' },
            take: 12,
          })
        : [],
    ]);
    const key = currentPlan('estate_manager', account)!;
    const availablePlans = getSubscriptionPlans();
    const planDetails = availablePlans.find((p) => p.id === key.slice(7).toLowerCase())!;
    return NextResponse.json({
      noOrg: false,
      org: {
        ...org,
        planTier: planDetails.id,
        maxSeats: planDetails.maxTeamMembers,
        maxUnits: planDetails.maxUnits,
      },
      planDetails,
      unitCount,
      teamMemberCount,
      availablePlans,
      subscription:
        account && key === account.plan
          ? {
              plan: key,
              status:
                account.cadence === 'trial'
                  ? 'trialing'
                  : account.end < new Date()
                    ? 'past_due'
                    : 'active',
              amount: account.cadence === 'trial' ? 0 : price(key, account.cadence) / 100,
              currentPeriodStart: account.start,
              currentPeriodEnd: account.end,
              nextBillingDate: account.autoRenew ? account.end : null,
            }
          : null,
      billingHistory: invoices.map((b) => ({
        id: b.reference,
        reference: b.reference,
        date: b.paidAt,
        amount: (b.amount + b.vat) / 100,
        currency: 'NGN',
        status: 'paid',
        plan: b.plan,
      })),
    });
  } catch (error) {
    console.error('Estate Manager Subscription API error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
