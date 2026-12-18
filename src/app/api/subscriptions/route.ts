import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { change, checkout, effectivePlan, usage, verifyBill } from '@/lib/billing';
import { requireFeature } from '@/lib/entitlements';
import { plans, quotaError, BillingError, quote } from '@/lib/plans';

const roles = ['landlord', 'estate_manager', 'tenant', 'agent'] as const;
const invoiceSelect = {
  reference: true,
  plan: true,
  cadence: true,
  amount: true,
  vat: true,
  status: true,
  createdAt: true,
  paidAt: true,
  start: true,
  end: true,
};

export async function GET(request: NextRequest) {
  const auth = await withAuth(request, [...roles, 'admin']);
  if (auth instanceof NextResponse) return auth;
  const { id: userId, role } = auth.user;
  if (role === 'admin') {
    const invoices = await prisma.billingInvoice.findMany({
      select: invoiceSelect,
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    const totals = await prisma.billingInvoice.groupBy({
      by: ['plan'],
      where: { status: 'paid' },
      _sum: { amount: true, vat: true },
      _count: true,
    });
    return NextResponse.json({ role, invoices, totals });
  }
  const [account, current, counts, invoices, pending, searches, targets] = await Promise.all([
    prisma.billingAccount.findUnique({
      where: { userId },
      select: {
        plan: true,
        cadence: true,
        start: true,
        end: true,
        autoRenew: true,
        authorization: true,
        nextPlan: true,
        nextCadence: true,
        revision: true,
      },
    }),
    effectivePlan(userId),
    usage(userId),
    prisma.billingInvoice.findMany({
      where: { userId },
      select: invoiceSelect,
      orderBy: { createdAt: 'desc' },
      take: 50,
    }),
    prisma.billingInvoice.findFirst({
      where: { userId, status: 'pending' },
      select: { reference: true, checkout: true, recurring: true, createdAt: true },
    }),
    role === 'tenant' ? prisma.savedSearch.findMany({ where: { userId } }) : [],
    role === 'agent'
      ? prisma.agentAssignment.findMany({
          where: {
            agentId: userId,
            status: 'active',
            listing: { status: 'active' },
            AND: [
              { OR: [{ effectiveFrom: null }, { effectiveFrom: { lte: new Date() } }] },
              { OR: [{ effectiveUntil: null }, { effectiveUntil: { gt: new Date() } }] },
            ],
          },
          select: { listing: { select: { id: true, title: true } } },
        })
      : [],
  ]);
  return NextResponse.json({
    role,
    account: account && {
      plan: account.plan,
      cadence: account.cadence,
      start: account.start,
      end: account.end,
      autoRenew: account.autoRenew,
      canSchedule: !!account.authorization,
      nextPlan: account.nextPlan,
      nextCadence: account.nextCadence,
    },
    current,
    counts,
    invoices,
    pending,
    searches,
    targets: targets.map((t) => t.listing),
  });
}
const schema = z.object({
  action: z.enum([
    'trial',
    'cancel',
    'schedule',
    'quote',
    'checkout',
    'verify',
    'close',
    'boost',
    'save',
    'remove',
  ]),
  plan: z.string().default(''),
  cadence: z.string().default('monthly'),
  maximum: z.number().int().nonnegative().default(0),
  auto: z.boolean().default(false),
  reference: z.string().max(150).default(''),
  revision: z.number().int().default(0),
  name: z.string().trim().max(80).default(''),
  url: z.string().max(1000).default(''),
});
export async function POST(request: NextRequest) {
  const auth = await withAuth(request, [...roles]);
  if (auth instanceof NextResponse) return auth;
  const user = auth.user,
    userId = user.id;
  try {
    const { action, plan, cadence, auto, reference, revision, name, url, maximum } = schema.parse(
      await request.json().catch(() => null),
    );
    switch (action) {
      case 'verify':
        return NextResponse.json({ status: await verifyBill(reference, userId) });
      case 'close': {
        const closed = await prisma.billingInvoice.updateMany({
          where: { reference, userId, status: 'pending', checkout: { not: null } },
          data: { status: 'closed', checkout: null },
        });
        if (!closed.count) throw new BillingError('This payment is already being processed.');
        break;
      }
      case 'quote': {
        const account = await prisma.billingAccount.findUnique({ where: { userId } });
        const result = quote(user.role, account, plan, cadence, new Date());
        return NextResponse.json({ ...result, revision: account?.revision ?? 0 });
      }
      case 'checkout':
        return NextResponse.json(await checkout(user, plan, cadence, auto, revision, maximum));
      case 'save': {
        if (
          user.role !== 'tenant' ||
          !name ||
          !/^\/(properties|listings|search|dashboard\/tenant\/search)(\?[^\\#]*)?$/.test(url)
        )
          throw new BillingError('Use a Propati search link and a name.');
        await prisma.$transaction(async (tx) => {
          const existing = await tx.savedSearch.findUnique({
            where: { userId_url: { userId, url } },
            select: { id: true },
          });
          if (!existing) {
            const current = await effectivePlan(userId, tx);
            const maximum = current ? plans[current]?.limits.searches : undefined;
            if (maximum !== undefined) {
              const count = await tx.savedSearch.count({ where: { userId } });
              if (count >= maximum) throw new Error(`PLAN_LIMIT:searches:${maximum}`);
            }
          }
          await tx.savedSearch.upsert({
            where: { userId_url: { userId, url } },
            create: { userId, url, name },
            update: { name },
          });
        });
        break;
      }
      case 'remove':
        await prisma.savedSearch.deleteMany({ where: { userId, id: reference } });
        break;
      case 'boost': {
        if (user.role !== 'agent') throw new BillingError('Agents only.');
        const denied = await requireFeature(userId, 'agent.boosts');
        if (denied) return denied;
        await prisma.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT id FROM listings WHERE id=${reference} FOR UPDATE`;
          const now = new Date();
          const assigned = await tx.agentAssignment.findFirst({
            where: {
              listingId: reference,
              agentId: userId,
              status: 'active',
              listing: { status: 'active' },
            },
          });
          if (
            !assigned ||
            (assigned.effectiveFrom && assigned.effectiveFrom > now) ||
            (assigned.effectiveUntil && assigned.effectiveUntil <= now)
          )
            throw new BillingError('An active assignment is required.');
          if (
            await tx.listingBoost.findFirst({
              where: { listingId: reference, expiresAt: { gt: now } },
            })
          )
            throw new BillingError('Already featured.');
          await tx.listingBoost.create({
            data: {
              agentId: userId,
              listingId: reference,
              expiresAt: new Date(+now + 7 * 86400000),
            },
          });
        });
        break;
      }
      default:
        await change(user, action, plan, cadence);
    }
    return NextResponse.json({ success: true });
  } catch (e) {
    return (
      quotaError(e) ??
      NextResponse.json(
        {
          error:
            e instanceof BillingError
              ? e.message
              : e instanceof z.ZodError
                ? 'Invalid request.'
                : 'Unable to confirm your request. Check your payment status before retrying.',
        },
        { status: e instanceof BillingError || e instanceof z.ZodError ? 400 : 503 },
      )
    );
  }
}
