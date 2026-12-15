import { requirePlan } from '@/lib/entitlements';
import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { errorResponse, withAuth } from '@/lib/api-auth';
import { decimalToNumber, endExclusiveUtcDay, getScopedShortletListing, money, startOfUtcDay } from '@/lib/shortlet-finance';

const settlementSchema = z.object({
  listingId: z.string().cuid(),
  periodStart: z.coerce.date(),
  periodEnd: z.coerce.date(),
}).superRefine((value, context) => {
  if (startOfUtcDay(value.periodEnd) < startOfUtcDay(value.periodStart)) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: 'The settlement end date must be on or after the start date.', path: ['periodEnd'] });
  }
});

export async function POST(request: NextRequest) {
  const authResult = await withAuth(request, ['estate_manager', 'admin']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const input = settlementSchema.parse(await request.json());
    const periodStart = startOfUtcDay(input.periodStart);
    const periodEnd = startOfUtcDay(input.periodEnd);
    const periodEndExclusive = endExclusiveUtcDay(periodEnd);
    const startDate = periodStart.toISOString().slice(0, 10);
    const endDateExclusive = periodEndExclusive.toISOString().slice(0, 10);
    const listing = await getScopedShortletListing(user.id, user.role, input.listingId);
    if (!listing) return errorResponse('You do not have access to this shortlet property.', 403);
    if (user.role !== 'admin') {
      const denied = await requirePlan(listing.orgListings[0]?.org.ownerId ?? user.id, 'ESTATE_GROWTH');
      if (denied) return denied;
    }

    const existing = await prisma.shortletOwnerSettlement.findUnique({
      where: { listingId_periodStart_periodEnd: { listingId: listing.id, periodStart, periodEnd } },
      select: { id: true, status: true },
    });
    if (existing && ['paid', 'reconciled'].includes(existing.status)) {
      return errorResponse('A paid or reconciled settlement cannot be recalculated.', 409);
    }

    const [transactions, expenses, deposits, listingRule, organisationRule] = await Promise.all([
      prisma.transaction.findMany({
        where: { listingId: listing.id, type: 'short_let', createdAt: { gte: periodStart, lt: periodEndExclusive }, status: { in: ['released'] } },
        select: { id: true, amount: true },
      }),
      prisma.shortletExpense.findMany({
        where: {
          listingId: listing.id,
          incurredAt: { gte: periodStart, lt: periodEndExclusive },
          approvalStatus: 'approved',
          status: { notIn: ['rejected', 'void'] },
          OR: [{ settlementId: null }, ...(existing ? [{ settlementId: existing.id }] : [])],
        },
        select: { id: true, amount: true },
      }),
      prisma.shortletSecurityDeposit.findMany({
        where: {
          listingId: listing.id,
          deductionAmount: { gt: 0 },
          booking: { checkIn: { gte: startDate, lt: endDateExclusive } },
          OR: [{ settlementId: null }, ...(existing ? [{ settlementId: existing.id }] : [])],
        },
        select: { id: true, deductionAmount: true },
      }),
      prisma.shortletCommissionRule.findFirst({
        where: {
          listingId: listing.id,
          isActive: true,
          effectiveFrom: { lte: periodEndExclusive },
          OR: [{ effectiveTo: null }, { effectiveTo: { gte: periodStart } }],
        },
        orderBy: { effectiveFrom: 'desc' },
      }),
      listing.orgListings[0]?.orgId
        ? prisma.shortletCommissionRule.findFirst({
            where: {
              organisationId: listing.orgListings[0].orgId,
              listingId: null,
              isActive: true,
              effectiveFrom: { lte: periodEndExclusive },
              OR: [{ effectiveTo: null }, { effectiveTo: { gte: periodStart } }],
            },
            orderBy: { effectiveFrom: 'desc' },
          })
        : Promise.resolve(null),
    ]);

    const rule = listingRule ?? organisationRule;
    if (!rule) return errorResponse('Add an active commission rule before calculating an owner settlement.', 422);

    const grossRevenue = transactions.reduce((sum, transaction) => sum.add(money(transaction.amount.toString()).div(100)), money(0));
    const approvedExpenses = expenses.reduce((sum, expense) => sum.add(money(expense.amount)), money(0));
    const depositDeductions = deposits.reduce((sum, deposit) => sum.add(money(deposit.deductionAmount)), money(0));
    const commissionBase = rule.basis === 'net_revenue' ? Prisma.Decimal.max(grossRevenue.sub(approvedExpenses), money(0)) : grossRevenue;
    const commissionAmount = rule.commissionType === 'percentage'
      ? commissionBase.mul(money(rule.rate)).div(100)
      : money(rule.rate);
    const netOwnerPayable = grossRevenue.sub(approvedExpenses).sub(commissionAmount).add(depositDeductions);
    const snapshot = {
      transactionIds: transactions.map((transaction) => transaction.id),
      expenseIds: expenses.map((expense) => expense.id),
      depositIds: deposits.map((deposit) => deposit.id),
      commissionRuleId: rule.id,
      commissionBasis: rule.basis,
      calculatedAt: new Date().toISOString(),
    };

    const settlement = await prisma.$transaction(async (database) => {
      if (existing) {
        await database.shortletExpense.updateMany({ where: { settlementId: existing.id }, data: { settlementId: null, reconciliationStatus: 'unreconciled' } });
        await database.shortletSecurityDeposit.updateMany({ where: { settlementId: existing.id }, data: { settlementId: null, reconciliationStatus: 'unreconciled' } });
      }
      const saved = existing
        ? await database.shortletOwnerSettlement.update({
            where: { id: existing.id },
            data: { grossRevenue, approvedExpenses, commissionAmount, depositDeductions, netOwnerPayable, calculationSnapshot: snapshot, status: 'draft', reconciliationStatus: 'calculated' },
          })
        : await database.shortletOwnerSettlement.create({
            data: {
              organisationId: listing.orgListings[0]?.orgId,
              listingId: listing.id,
              ownerId: listing.ownerId,
              createdById: user.id,
              periodStart,
              periodEnd,
              grossRevenue,
              approvedExpenses,
              commissionAmount,
              depositDeductions,
              netOwnerPayable,
              calculationSnapshot: snapshot,
              status: 'draft',
              reconciliationStatus: 'calculated',
            },
          });
      await database.shortletExpense.updateMany({ where: { id: { in: expenses.map((expense) => expense.id) } }, data: { settlementId: saved.id, reconciliationStatus: 'included' } });
      await database.shortletSecurityDeposit.updateMany({ where: { id: { in: deposits.map((deposit) => deposit.id) } }, data: { settlementId: saved.id, reconciliationStatus: 'included' } });
      return saved;
    });

    return NextResponse.json({ settlement: {
      id: settlement.id,
      grossRevenue: decimalToNumber(settlement.grossRevenue),
      approvedExpenses: decimalToNumber(settlement.approvedExpenses),
      commissionAmount: decimalToNumber(settlement.commissionAmount),
      depositDeductions: decimalToNumber(settlement.depositDeductions),
      netOwnerPayable: decimalToNumber(settlement.netOwnerPayable),
      status: settlement.status,
      reconciliationStatus: settlement.reconciliationStatus,
    } });
  } catch (error) {
    if (error instanceof z.ZodError) return errorResponse(error.issues[0]?.message || 'Invalid settlement period.', 400);
    console.error('[shortlet-settlements] calculate failed:', error);
    return errorResponse('The owner settlement could not be calculated.', 500);
  }
}
