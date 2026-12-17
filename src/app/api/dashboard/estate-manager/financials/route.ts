import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { requirePlan } from '@/lib/entitlements';

const SUCCESSFUL_TRANSACTION_STATUSES = new Set(['released']);
const BILLING_STATUSES = new Set(['draft', 'sent', 'paid', 'overdue']);

type DateWindow = { from: Date; to: Date };
type BillRecord = {
  id: string;
  source: 'invoice' | 'service_charge' | 'utility';
  label: string;
  amount: number;
  status: string;
  createdAt: Date;
  paidAt: Date | null;
  dueDate: Date | null;
  transactionId: string | null;
  listingId: string | null;
  propertyId: string | null;
  propertyName: string;
  reference: string;
};

function parseDate(value: string | null, fallback: Date): Date {
  if (!value) return fallback;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? fallback : parsed;
}

function startOfDay(value: Date) {
  const result = new Date(value);
  result.setHours(0, 0, 0, 0);
  return result;
}

function endOfDay(value: Date) {
  const result = new Date(value);
  result.setHours(23, 59, 59, 999);
  return result;
}

function addDays(value: Date, days: number) {
  const result = new Date(value);
  result.setDate(result.getDate() + days);
  return result;
}

function inWindow(value: Date | null | undefined, window: DateWindow) {
  return Boolean(value && value >= window.from && value <= window.to);
}

function money(value: unknown) {
  return Math.round(Number(value || 0) * 100) / 100;
}

function kobo(value: unknown) {
  return Math.round((Number(value || 0) / 100) * 100) / 100;
}

function monthKey(value: Date) {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}`;
}

function monthLabel(value: Date) {
  return value.toLocaleString('en-NG', { month: 'short', year: '2-digit' });
}

function monthWindows(window: DateWindow) {
  const months: Array<{ key: string; label: string; from: Date; to: Date }> = [];
  const cursor = new Date(window.from.getFullYear(), window.from.getMonth(), 1);
  const end = new Date(window.to.getFullYear(), window.to.getMonth(), 1);

  while (cursor <= end) {
    const from = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const to = endOfDay(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0));
    months.push({ key: monthKey(from), label: monthLabel(from), from, to });
    cursor.setMonth(cursor.getMonth() + 1);
  }

  return months;
}

export async function GET(request: NextRequest) {
  const authResult = await withAuth(request, ['estate_manager', 'admin']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;
  const searchParams = request.nextUrl.searchParams;

  try {
    const now = new Date();
    const to = endOfDay(parseDate(searchParams.get('to'), now));
    const from = startOfDay(parseDate(searchParams.get('from'), new Date(now.getFullYear(), now.getMonth() - 5, 1)));
    if (from > to) {
      return NextResponse.json({ error: 'from must be before to' }, { status: 400 });
    }

    const duration = Math.max(1, Math.ceil((to.getTime() - from.getTime()) / 86400000));
    const previous: DateWindow = { from: startOfDay(addDays(from, -duration)), to: endOfDay(addDays(from, -1)) };
    const requestedOrgId = searchParams.get('orgId');
    const requestedBuildingId = searchParams.get('propertyId');

    const ownedOrg = await prisma.organisation.findFirst({
      where: requestedOrgId ? { id: requestedOrgId, ownerId: user.id } : { ownerId: user.id },
      select: { id: true, name: true, ownerId: true },
    });
    const adminRequestedOrg = user.role === 'admin' && requestedOrgId
      ? await prisma.organisation.findUnique({ where: { id: requestedOrgId }, select: { id: true, name: true, ownerId: true } })
      : null;
    const membership = ownedOrg
      ? null
      : await prisma.orgMember.findFirst({
          where: { userId: user.id, status: 'active', ...(requestedOrgId ? { orgId: requestedOrgId } : {}) },
          select: {
            orgId: true,
            role: true,
            permissions: true,
            scope: true,
            propertyIds: true,
            includeFutureProperties: true,
            org: { select: { id: true, name: true, ownerId: true } },
          },
        });
    const org = ownedOrg ?? membership?.org ?? adminRequestedOrg ?? null;

    if (!org) {
      return NextResponse.json({ noOrg: true, data: null });
    }

    const isOrgOwner = ownedOrg?.id === org.id;
    const memberPermissions = Array.isArray(membership?.permissions)
      ? membership.permissions.filter((permission): permission is string => typeof permission === 'string')
      : [];
    const hasFinancePermission = memberPermissions.some((permission) => [
      'view_payments', 'view_financial_reports', 'view_financial_summaries',
      'view_rent_collection_summaries', 'view_payment_history', 'view_financial_statements',
      'view_expenditure_records',
    ].includes(permission));
    if (user.role === 'estate_manager' && !isOrgOwner && !hasFinancePermission) {
      return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    }
    const allowedListingIds = Array.isArray(membership?.propertyIds)
      ? membership.propertyIds.filter((propertyId): propertyId is string => typeof propertyId === 'string')
      : [];
    const hasAllPropertyAccess = user.role === 'admin' || isOrgOwner || membership?.scope === 'future' || Boolean(membership?.includeFutureProperties);
    const statement = searchParams.get('view') === 'statement';
    if (statement && user.role !== 'admin') {
      const denied = await requirePlan(org.ownerId, 'ESTATE_GROWTH');
      if (denied) return denied;
    }
    if (statement && !isOrgOwner && user.role !== 'admin' && !memberPermissions.includes('view_financial_statements')) {
      return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    }

    const [units, buildings, serviceCharges, utilityAllocations, orgListings] = await Promise.all([
      prisma.unit.findMany({
        where: {
          organizationId: org.id,
          ...(requestedBuildingId ? { buildingId: requestedBuildingId } : {}),
          ...(!hasAllPropertyAccess ? {
            OR: [
              { listingId: { in: allowedListingIds } },
              { building: { estateListingId: { in: allowedListingIds } } },
            ],
          } : {}),
        },
        select: {
          id: true,
          unitNumber: true,
          buildingId: true,
          building: { select: { id: true, name: true } },
          listingId: true,
          occupancy: true,
        },
      }),
      prisma.building.findMany({
        where: {
          organizationId: org.id,
          isArchived: false,
          ...(requestedBuildingId ? { id: requestedBuildingId } : {}),
          ...(!hasAllPropertyAccess ? { estateListingId: { in: allowedListingIds } } : {}),
        },
        select: { id: true, name: true },
        orderBy: { name: 'asc' },
      }),
      prisma.serviceCharge.findMany({
        where: {
          organizationId: org.id,
          ...(!hasAllPropertyAccess ? { listingId: { in: allowedListingIds } } : {}),
          ...(requestedBuildingId ? { listing: { units: { some: { buildingId: requestedBuildingId } } } } : {}),
        },
        select: {
          id: true,
          listingId: true,
          amount: true,
          status: true,
          dueDate: true,
          paidAt: true,
          transactionId: true,
          createdAt: true,
          period: true,
          listing: {
            select: {
              id: true,
              title: true,
              units: { select: { buildingId: true, building: { select: { id: true, name: true } } } },
            },
          },
        },
      }),
      prisma.utilityAllocation.findMany({
        where: {
          unit: {
            organizationId: org.id,
            ...(requestedBuildingId ? { buildingId: requestedBuildingId } : {}),
            ...(!hasAllPropertyAccess ? {
              OR: [
                { listingId: { in: allowedListingIds } },
                { building: { estateListingId: { in: allowedListingIds } } },
              ],
            } : {}),
          },
        },
        select: {
          id: true,
          amount: true,
          type: true,
          status: true,
          dueDate: true,
          paidAt: true,
          transactionId: true,
          createdAt: true,
          billingPeriod: true,
          unit: {
            select: {
              id: true,
              unitNumber: true,
              buildingId: true,
              building: { select: { id: true, name: true } },
              listingId: true,
            },
          },
        },
      }),
      prisma.orgListing.findMany({
        where: { orgId: org.id, ...(!hasAllPropertyAccess ? { listingId: { in: allowedListingIds } } : {}) },
        select: { listingId: true },
      }),
    ]);

    const scopedUnits = requestedBuildingId
      ? units.filter((unit) => unit.buildingId === requestedBuildingId)
      : units;
    const scopedUnitIds = new Set(scopedUnits.map((unit) => unit.id));
    const scopedBuildingIds = requestedBuildingId ? new Set([requestedBuildingId]) : new Set(buildings.map((building) => building.id));
    const scopedServiceCharges = serviceCharges.filter((charge) =>
      requestedBuildingId
        ? charge.listing.units.some((unit) => unit.buildingId === requestedBuildingId)
        : true
    );
    const scopedUtilities = utilityAllocations.filter((allocation) => scopedUnitIds.has(allocation.unit.id));
    const scopedListingIds = new Set<string>([
      ...(!requestedBuildingId ? orgListings.map((item) => item.listingId) : []),
      ...scopedUnits.flatMap((unit) => (unit.listingId ? [unit.listingId] : [])),
      ...scopedServiceCharges.map((charge) => charge.listingId),
    ]);
    const linkedTransactionIds = new Set<string>([
      ...scopedServiceCharges.flatMap((charge) => (charge.transactionId ? [charge.transactionId] : [])),
      ...scopedUtilities.flatMap((allocation) => (allocation.transactionId ? [allocation.transactionId] : [])),
    ]);

    const [invoices, transactions] = await Promise.all([
      scopedListingIds.size > 0
        ? prisma.invoice.findMany({
            where: { listingId: { in: Array.from(scopedListingIds) } },
            select: {
              id: true,
              invoiceNumber: true,
              tenant: statement ? { select: { fullName: true } } : false,
              listingId: true,
              type: true,
              amount: true,
              status: true,
              dueDate: true,
              paidAt: true,
              createdAt: true,
              listing: { select: { id: true, title: true } },
            },
          })
        : [],
      prisma.transaction.findMany({
        where: {
          OR: [
            ...(scopedListingIds.size > 0 ? [{ listingId: { in: Array.from(scopedListingIds) } }] : []),
            ...(linkedTransactionIds.size > 0 ? [{ id: { in: Array.from(linkedTransactionIds) } }] : []),
          ],
          createdAt: { gte: previous.from, lte: to },
        },
        select: {
          id: true,
          reference: true,
          listingId: true,
          type: true,
          status: true,
          amount: true,
          description: true,
          createdAt: true,
          paidAt: true,
          listing: { select: { title: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 500,
      }),
    ]);

    const propertyByListing = new Map<string, { id: string; name: string }>();
    for (const unit of scopedUnits) {
      if (unit.listingId && unit.buildingId && unit.building) {
        propertyByListing.set(unit.listingId, { id: unit.buildingId, name: unit.building.name });
      }
    }
    for (const charge of scopedServiceCharges) {
      const building = charge.listing.units.find((unit) => unit.buildingId && unit.building);
      if (building?.buildingId && building.building) {
        propertyByListing.set(charge.listingId, { id: building.buildingId, name: building.building.name });
      }
    }

    const propertyNameForListing = (listingId: string | null) => {
      if (!listingId) return requestedBuildingId ? 'Selected property' : 'Portfolio';
      return propertyByListing.get(listingId)?.name ?? 'Unassigned property';
    };
    const propertyIdForListing = (listingId: string | null) => (listingId ? propertyByListing.get(listingId)?.id ?? null : null);
    const invoiceKey = (listingId: string | null, type: string, amount: number, date: Date) =>
      `${listingId ?? 'none'}:${type}:${Math.round(amount)}:${monthKey(date)}`;

    const invoiceKeys = new Set(
      invoices.map((invoice) => invoiceKey(invoice.listingId, invoice.type, money(invoice.amount), invoice.createdAt))
    );
    const bills: BillRecord[] = invoices
      .filter((invoice) => BILLING_STATUSES.has(String(invoice.status)))
      .map((invoice) => ({
        id: invoice.id,
        source: 'invoice',
        label:
          invoice.type === 'rent'
            ? 'Rental income'
            : invoice.type === 'service'
              ? 'Service charges'
              : invoice.type === 'utility'
                ? 'Utility recoveries'
                : invoice.type === 'agreement'
                  ? 'Management fees'
                  : 'Other recorded income',
        amount: money(invoice.amount),
        status: String(invoice.status),
        createdAt: invoice.createdAt,
        paidAt: invoice.paidAt,
        dueDate: invoice.dueDate,
        transactionId: null,
        listingId: invoice.listingId,
        propertyId: propertyIdForListing(invoice.listingId),
        propertyName: propertyNameForListing(invoice.listingId),
        reference: invoice.invoiceNumber,
      }));

    for (const charge of scopedServiceCharges) {
      const amount = money(charge.amount);
      if (invoiceKeys.has(invoiceKey(charge.listingId, 'service', amount, charge.createdAt))) continue;
      bills.push({
        id: charge.id,
        source: 'service_charge',
        label: 'Service charges',
        amount,
        status: String(charge.status),
        createdAt: charge.createdAt,
        paidAt: charge.paidAt,
        dueDate: charge.dueDate,
        transactionId: charge.transactionId,
        listingId: charge.listingId,
        propertyId: propertyIdForListing(charge.listingId),
        propertyName: propertyNameForListing(charge.listingId),
        reference: charge.period,
      });
    }

    for (const allocation of scopedUtilities) {
      const amount = money(allocation.amount);
      const listingId = allocation.unit.listingId;
      if (invoiceKeys.has(invoiceKey(listingId, 'utility', amount, allocation.createdAt))) continue;
      bills.push({
        id: allocation.id,
        source: 'utility',
        label: 'Utility recoveries',
        amount,
        status: String(allocation.status),
        createdAt: allocation.createdAt,
        paidAt: allocation.paidAt,
        dueDate: allocation.dueDate,
        transactionId: allocation.transactionId,
        listingId,
        propertyId: allocation.unit.buildingId,
        propertyName: allocation.unit.building?.name ?? propertyNameForListing(listingId),
        reference: allocation.billingPeriod,
      });
    }

    const billTransactionIds = new Set(bills.flatMap((bill) => (bill.transactionId ? [bill.transactionId] : [])));
    const scopedTransactions = transactions.filter((transaction) =>
      !requestedBuildingId || propertyIdForListing(transaction.listingId) === requestedBuildingId || linkedTransactionIds.has(transaction.id)
    );
    const unlinkedIncoming = scopedTransactions.filter(
      (transaction) => SUCCESSFUL_TRANSACTION_STATUSES.has(String(transaction.status)) && !billTransactionIds.has(transaction.id)
    );

    function summarize(window: DateWindow) {
      const windowBills = bills.filter((bill) => inWindow(bill.createdAt, window) && bill.status !== 'cancelled');
      const billed = windowBills.reduce((sum, bill) => sum + bill.amount, 0);
      const paidBills = windowBills.filter((bill) => bill.status === 'paid' && inWindow(bill.paidAt ?? bill.createdAt, window));
      const paidBillsAmount = paidBills.reduce((sum, bill) => sum + bill.amount, 0);
      const incoming = unlinkedIncoming.filter((transaction) => inWindow(transaction.createdAt, window));
      const collected = paidBillsAmount + incoming.reduce((sum, transaction) => sum + kobo(transaction.amount), 0);
      const expenseTransactions = scopedTransactions.filter(
        (transaction) => transaction.type === 'subscription' && SUCCESSFUL_TRANSACTION_STATUSES.has(String(transaction.status)) && inWindow(transaction.createdAt, window)
      );
      const paidExpenses = expenseTransactions.reduce((sum, transaction) => sum + kobo(transaction.amount), 0);
      return {
        billed: Math.round(billed),
        collected: Math.round(collected),
        receivables: Math.max(0, Math.round(billed - collected)),
        expensesIncurred: Math.round(paidExpenses),
        expensesPaid: Math.round(paidExpenses),
        netOperatingIncome: Math.round(collected - paidExpenses),
        collectionRate: billed > 0 ? Math.round((collected / billed) * 1000) / 10 : null,
      };
    }

    const current = summarize({ from, to });
    const prior = summarize(previous);
    const change = (key: keyof typeof current) => {
      const value = current[key];
      const previousValue = prior[key];
      if (typeof value !== 'number' || typeof previousValue !== 'number' || previousValue === 0) return null;
      return Math.round(((value - previousValue) / Math.abs(previousValue)) * 1000) / 10;
    };

    const currentBills = bills.filter((bill) => inWindow(bill.createdAt, { from, to }) && bill.status !== 'cancelled');
    if (statement) {
      const tenants = new Map(invoices.map((invoice) => [invoice.id, invoice.tenant?.fullName] as const));
      return NextResponse.json({
        rows: currentBills
          .filter((bill) => bill.status !== 'draft')
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .map((bill) => ({
            id: bill.id,
            reference: bill.reference,
            property: bill.propertyName,
            tenant: tenants.get(bill.id) ?? null,
            category: bill.label,
            issued: bill.createdAt,
            due: bill.dueDate,
            status: bill.status,
            amount: bill.amount,
          })),
      });
    }
    const currentIncoming = unlinkedIncoming.filter((transaction) => inWindow(transaction.createdAt, { from, to }));
    const revenueMap = new Map<string, { label: string; billed: number; collected: number; transactions: number }>();
    const addRevenue = (label: string, billed: number, collected: number, transactionsCount: number) => {
      const existing = revenueMap.get(label) ?? { label, billed: 0, collected: 0, transactions: 0 };
      existing.billed += billed;
      existing.collected += collected;
      existing.transactions += transactionsCount;
      revenueMap.set(label, existing);
    };
    for (const bill of currentBills) {
      addRevenue(labelForBill(bill), bill.amount, bill.status === 'paid' && inWindow(bill.paidAt ?? bill.createdAt, { from, to }) ? bill.amount : 0, 1);
    }
    for (const transaction of currentIncoming) {
      const label = transaction.type === 'rent' ? 'Rental income' : transaction.type === 'short_let' ? 'Short-let income' : 'Other recorded income';
      addRevenue(label, 0, kobo(transaction.amount), 1);
    }
    const totalBilled = current.billed;
    const revenueBreakdown = Array.from(revenueMap.values()).map((row) => ({
      ...row,
      outstanding: Math.max(0, row.billed - row.collected),
      percentage: totalBilled > 0 ? Math.round((row.billed / totalBilled) * 1000) / 10 : 0,
    }));

    const expenseTransactions = scopedTransactions.filter(
      (transaction) => transaction.type === 'subscription' && SUCCESSFUL_TRANSACTION_STATUSES.has(String(transaction.status)) && inWindow(transaction.createdAt, { from, to })
    );
    const expenseAmount = expenseTransactions.reduce((sum, transaction) => sum + kobo(transaction.amount), 0);
    const expenseBreakdown = expenseAmount > 0
      ? [{ label: 'Estate administration', incurred: Math.round(expenseAmount), paid: Math.round(expenseAmount), outstanding: 0, percentage: 100, transactions: expenseTransactions.length }]
      : [];

    const trend = monthWindows({ from, to }).map((month) => {
      const summary = summarize({ from: month.from < from ? from : month.from, to: month.to > to ? to : month.to });
      const issued = currentBills.filter((bill) => inWindow(bill.createdAt, month));
      return {
        month: month.label,
        rent: issued.filter((bill) => bill.label === 'Rental income').reduce((sum, bill) => sum + bill.amount, 0),
        service: issued.filter((bill) => bill.label === 'Service charges').reduce((sum, bill) => sum + bill.amount, 0),
        billed: summary.billed,
        collected: summary.collected,
        expensesIncurred: summary.expensesIncurred,
        expensesPaid: summary.expensesPaid,
        netCashMovement: summary.netOperatingIncome,
      };
    });

    const attention: Array<{ id: string; label: string; count: number; amount: number | null; urgency: 'high' | 'medium' | 'low'; href: string }> = [];
    const overdueBills = bills.filter((bill) => bill.status === 'overdue' || (bill.dueDate && bill.dueDate < now && bill.status !== 'paid' && bill.status !== 'cancelled'));
    if (overdueBills.length > 0) {
      attention.push({ id: 'overdue', label: 'Overdue invoices', count: overdueBills.length, amount: Math.round(overdueBills.reduce((sum, bill) => sum + bill.amount, 0)), urgency: 'high', href: '/dashboard/estate-manager/billing' });
    }
    const failedTransactions = scopedTransactions.filter((transaction) => transaction.status === 'failed' && inWindow(transaction.createdAt, { from, to }));
    if (failedTransactions.length > 0) {
      attention.push({ id: 'failed', label: 'Failed payment transactions', count: failedTransactions.length, amount: Math.round(failedTransactions.reduce((sum, transaction) => sum + kobo(transaction.amount), 0)), urgency: 'high', href: '/dashboard/estate-manager/ledger' });
    }
    const unpaidUtilities = scopedUtilities.filter((allocation) => allocation.status !== 'paid' && allocation.status !== 'cancelled' && inWindow(allocation.createdAt, { from, to }));
    if (unpaidUtilities.length > 0) {
      attention.push({ id: 'utilities', label: 'Unpaid utility allocations', count: unpaidUtilities.length, amount: Math.round(unpaidUtilities.reduce((sum, allocation) => sum + money(allocation.amount), 0)), urgency: 'medium', href: '/dashboard/estate-manager/utility-allocations' });
    }
    if (current.receivables > 0 && overdueBills.length === 0) {
      attention.push({ id: 'receivables', label: 'Outstanding receivables', count: currentBills.filter((bill) => bill.status !== 'paid').length, amount: current.receivables, urgency: 'medium', href: '/dashboard/estate-manager/billing' });
    }

    const propertyPerformance = buildings
      .filter((building) => scopedBuildingIds.has(building.id))
      .map((building) => {
        const propertyBills = currentBills.filter((bill) => bill.propertyId === building.id);
        const propertyTransactions = currentIncoming.filter((transaction) => propertyIdForListing(transaction.listingId) === building.id);
        const billed = propertyBills.reduce((sum, bill) => sum + bill.amount, 0);
        const collected = propertyBills.filter((bill) => bill.status === 'paid' && inWindow(bill.paidAt ?? bill.createdAt, { from, to })).reduce((sum, bill) => sum + bill.amount, 0) + propertyTransactions.reduce((sum, transaction) => sum + kobo(transaction.amount), 0);
        const expenses = expenseTransactions.filter((transaction) => propertyIdForListing(transaction.listingId) === building.id).reduce((sum, transaction) => sum + kobo(transaction.amount), 0);
        return {
          id: building.id,
          name: building.name,
          billed: Math.round(billed),
          collected: Math.round(collected),
          expenses: Math.round(expenses),
          netOperatingIncome: Math.round(collected - expenses),
          collectionRate: billed > 0 ? Math.round((collected / billed) * 1000) / 10 : null,
        };
      });

    const recentTransactions = scopedTransactions
      .filter((transaction) => inWindow(transaction.createdAt, { from, to }))
      .slice(0, 100)
      .map((transaction) => ({
      id: transaction.id,
      reference: transaction.reference ?? transaction.id,
      description: transaction.description ?? `${String(transaction.type).replace(/_/g, ' ')} transaction`,
      property: propertyNameForListing(transaction.listingId),
      category: transaction.type === 'rent' ? 'Rental income' : transaction.type === 'service_charge' ? 'Service charges' : transaction.type === 'subscription' ? 'Estate administration' : 'Other recorded income',
      amount: kobo(transaction.amount),
      date: transaction.createdAt.toISOString(),
      status: String(transaction.status),
      href: '/dashboard/estate-manager/ledger',
      }));

    const hasActivity = bills.some((bill) => inWindow(bill.createdAt, { from, to })) || currentIncoming.length > 0 || expenseTransactions.length > 0;
    const activeBillingCycles = new Set(currentBills.map((bill) => bill.reference)).size;
    const occupiedUnits = scopedUnits.filter((unit) => unit.occupancy === 'OCCUPIED').length;
    const legacyTrend = trend.map((month) => ({
      month: month.month,
      revenue: month.billed,
      expenses: month.expensesIncurred,
      profit: month.netCashMovement,
    }));

    return NextResponse.json({
      noOrg: false,
      organization: org,
      period: { from: from.toISOString(), to: to.toISOString() },
      lastSyncedAt: new Date().toISOString(),
      // Keep the established response shape for the reports and utility pages
      // while the overview consumes the richer top-level finance model below.
      pl: {
        totalRevenue: current.billed,
        totalExpenses: current.expensesIncurred,
        netProfit: current.netOperatingIncome,
        margin: current.billed > 0 ? Math.round((current.netOperatingIncome / current.billed) * 1000) / 10 : 0,
        revenueBreakdown: revenueBreakdown.map((row) => ({ label: row.label, amount: row.billed })),
        expenseBreakdown: expenseBreakdown.map((row) => ({ label: row.label, amount: row.incurred })),
        monthlyTrend: legacyTrend,
        unitCount: scopedUnits.length,
        occupiedUnits,
        pendingPayments: currentBills.filter((bill) => bill.status !== 'paid').length,
        pendingPaymentsAmount: current.receivables,
        hasData: hasActivity,
        utilityAllocations: scopedUtilities.map((allocation) => ({
          id: allocation.id,
          unitId: allocation.unit.id,
          amount: money(allocation.amount),
          currency: 'NGN',
          type: allocation.type,
          billingPeriod: allocation.billingPeriod,
          dueDate: allocation.dueDate.toISOString(),
          status: String(allocation.status),
          paidAt: allocation.paidAt?.toISOString() ?? null,
          createdAt: allocation.createdAt.toISOString(),
        })),
        serviceChargeItems: scopedServiceCharges.map((charge) => ({
          id: charge.id,
          amount: money(charge.amount),
          status: String(charge.status),
          createdAt: charge.createdAt.toISOString(),
        })),
      },
      propertyOptions: buildings.map((building) => ({ id: building.id, name: building.name, unitCount: units.filter((unit) => unit.buildingId === building.id).length })),
      kpis: {
        ...current,
        change: {
          billed: change('billed'),
          collected: change('collected'),
          receivables: change('receivables'),
          expensesIncurred: change('expensesIncurred'),
          netOperatingIncome: change('netOperatingIncome'),
          collectionRate: change('collectionRate'),
        },
      },
      revenueBreakdown,
      expenseBreakdown,
      monthlyTrend: trend,
      attention,
      recentTransactions,
      propertyPerformance,
      operations: {
        totalProperties: requestedBuildingId ? 1 : buildings.length,
        totalUnits: scopedUnits.length,
        occupiedUnits,
        vacantUnits: Math.max(0, scopedUnits.length - occupiedUnits),
        activeBillingCycles,
        outstandingInvoices: currentBills.filter((bill) => bill.status !== 'paid').length,
        pendingCollections: current.receivables,
        pendingDisbursements: null,
      },
      hasActivity,
    });
  } catch (error) {
    console.error('Financials API error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

function labelForBill(bill: BillRecord) {
  return bill.label;
}
