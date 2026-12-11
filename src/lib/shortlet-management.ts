import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';

export interface ShortletListingRecord {
  id: string;
  title: string;
  address: string;
  area: string;
  state: string;
  price: number;
  pricePeriod: string | null;
  bedrooms: number | null;
  bathrooms: number | null;
  guestsCount: number | null;
  bedsCount: number | null;
  minimumStay: number | null;
  status: string;
  bookingModel: string | null;
  imageUrl: string | null;
}

export interface ShortletUnitRecord {
  id: string;
  unitNumber: string;
  unitCategory: string;
  bedrooms: number;
  bathrooms: number;
  rent: number;
  status: string;
  occupancy: string;
  listingId: string | null;
  buildingName: string | null;
}

export interface ShortletBookingRecord {
  id: string;
  listingId: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  totalPrice: number;
  basePrice: number;
  status: string;
  paymentStatus: string;
  guestName: string;
  guestEmail: string | null;
  guestPhone: string | null;
  adults: number;
  children: number;
  checkedInAt: string | null;
  checkedOutAt: string | null;
  listingTitle: string;
  listingAddress: string;
  guestId: string;
}

export interface ShortletCalendarSlotRecord {
  id: string;
  listingId: string;
  date: string;
  status: string;
  price: number | null;
  reason: string | null;
}

export interface ShortletTurnoverRecord {
  id: string;
  listingId: string | null;
  bookingId: string | null;
  status: string;
  priority: string;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  listingTitle: string;
  guestName: string;
}

export interface ShortletMaintenanceRecord {
  id: string;
  listingId: string | null;
  title: string;
  priority: string;
  status: string;
  createdAt: string;
  listingTitle: string;
}

export interface ShortletTransactionRecord {
  id: string;
  reference: string | null;
  amount: number;
  status: string;
  createdAt: string;
  paidAt: string | null;
  listingId: string | null;
  listingTitle: string;
}

export interface ShortletPricingRuleRecord {
  id: string;
  listingId: string;
  name: string;
  ruleType: string;
  priority: number;
  multiplier: number | null;
  fixedPrice: number | null;
  startDate: string | null;
  endDate: string | null;
  isActive: boolean;
  listingTitle: string;
}

export interface ShortletExpenseRecord {
  id: string;
  listingId: string;
  propertyId: string | null;
  unitId: string | null;
  bookingId: string | null;
  category: string;
  description: string;
  amount: number;
  currency: string;
  incurredAt: string;
  status: string;
  approvalStatus: string;
  reconciliationStatus: string;
  evidenceCount: number;
  listingTitle: string;
  unitLabel: string | null;
  submittedByName: string;
}

export interface ShortletDepositRecord {
  id: string;
  bookingId: string;
  listingId: string;
  amount: number;
  releasedAmount: number;
  deductionAmount: number;
  currency: string;
  status: string;
  reconciliationStatus: string;
  guestName: string;
  listingTitle: string;
}

export interface ShortletCommissionRuleRecord {
  id: string;
  listingId: string | null;
  listingTitle: string;
  name: string;
  basis: string;
  commissionType: string;
  rate: number;
  currency: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  isActive: boolean;
}

export interface ShortletSettlementRecord {
  id: string;
  listingId: string;
  listingTitle: string;
  periodStart: string;
  periodEnd: string;
  grossRevenue: number;
  approvedExpenses: number;
  commissionAmount: number;
  depositDeductions: number;
  netOwnerPayable: number;
  currency: string;
  status: string;
  reconciliationStatus: string;
}

export interface ShortletWorkspaceData {
  organizationNames: string[];
  listings: ShortletListingRecord[];
  units: ShortletUnitRecord[];
  bookings: ShortletBookingRecord[];
  calendarSlots: ShortletCalendarSlotRecord[];
  turnoverTasks: ShortletTurnoverRecord[];
  maintenanceTickets: ShortletMaintenanceRecord[];
  transactions: ShortletTransactionRecord[];
  pricingRules: ShortletPricingRuleRecord[];
  expenses: ShortletExpenseRecord[];
  deposits: ShortletDepositRecord[];
  commissionRules: ShortletCommissionRuleRecord[];
  settlements: ShortletSettlementRecord[];
}

export const emptyShortletWorkspaceData: ShortletWorkspaceData = {
  organizationNames: [],
  listings: [],
  units: [],
  bookings: [],
  calendarSlots: [],
  turnoverTasks: [],
  maintenanceTickets: [],
  transactions: [],
  pricingRules: [],
  expenses: [],
  deposits: [],
  commissionRules: [],
  settlements: [],
};

export async function getEstateManagerOrganizationIds(userId: string) {
  const organizations = await prisma.organisation.findMany({
    where: {
      OR: [
        { ownerId: userId },
        { members: { some: { userId, status: 'active' } } },
      ],
    },
    select: { id: true, name: true },
  });

  return organizations;
}

function asNumber(value: unknown) {
  return value === null || value === undefined ? 0 : Number(value);
}

function asIso(value: Date | null | undefined) {
  return value ? value.toISOString() : null;
}

export async function getShortletWorkspaceData(userId: string): Promise<ShortletWorkspaceData> {
  try {
    const actor = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
    const organizations = await getEstateManagerOrganizationIds(userId);
    const organizationIds = organizations.map((organization) => organization.id);
    const listingWhere: Prisma.ListingWhereInput = {
      listingType: 'short_let',
      ...(actor?.role === 'admin' ? {} : {
        OR: [
          { ownerId: userId },
          { orgListings: { some: { orgId: { in: organizationIds } } } },
        ],
      }),
    };

    const listings = await prisma.listing.findMany({
      where: listingWhere,
      orderBy: { title: 'asc' },
      select: {
        id: true,
        title: true,
        address: true,
        area: true,
        state: true,
        price: true,
        pricePeriod: true,
        bedrooms: true,
        bathrooms: true,
        guestsCount: true,
        bedsCount: true,
        minimumStay: true,
        status: true,
        bookingModel: true,
        images: { where: { isCover: true }, take: 1, select: { url: true } },
      },
    });
    const listingIds = listings.map((listing) => listing.id);

    const [units, bookings, calendarSlots, turnoverTasks, maintenanceTickets, transactions, pricingRules, expenses, deposits, commissionRules, settlements] = await Promise.all([
      prisma.unit.findMany({
        where: {
          listingType: 'short_let',
          OR: [
            { organizationId: { in: organizationIds } },
            { listingId: { in: listingIds } },
          ],
        },
        orderBy: [{ buildingName: 'asc' }, { unitNumber: 'asc' }],
        select: {
          id: true,
          unitNumber: true,
          unitCategory: true,
          bedrooms: true,
          bathrooms: true,
          rent: true,
          status: true,
          occupancy: true,
          listingId: true,
          buildingName: true,
        },
      }),
      prisma.booking.findMany({
        where: { listingId: { in: listingIds }, status: { notIn: ['cancelled', 'declined', 'expired'] } },
        orderBy: [{ checkIn: 'asc' }, { createdAt: 'desc' }],
        take: 250,
        select: {
          id: true,
          listingId: true,
          checkIn: true,
          checkOut: true,
          nights: true,
          totalPrice: true,
          basePrice: true,
          status: true,
          paymentStatus: true,
          guestName: true,
          guestEmail: true,
          guestPhone: true,
          adults: true,
          children: true,
          checkedInAt: true,
          checkedOutAt: true,
          guestId: true,
          listing: { select: { title: true, address: true } },
          guest: { select: { fullName: true, email: true, phone: true } },
        },
      }),
      prisma.calendarSlot.findMany({
        where: { listingId: { in: listingIds } },
        orderBy: { date: 'asc' },
        take: 500,
        select: { id: true, listingId: true, date: true, status: true, price: true, reason: true },
      }),
      prisma.turnoverTask.findMany({
        where: { listingId: { in: listingIds }, status: { not: 'cancelled' } },
        orderBy: [{ scheduledStart: 'asc' }, { createdAt: 'desc' }],
        take: 200,
        select: {
          id: true,
          listingId: true,
          bookingId: true,
          status: true,
          priority: true,
          scheduledStart: true,
          scheduledEnd: true,
          listing: { select: { title: true } },
          booking: { select: { guestName: true, guest: { select: { fullName: true } } } },
        },
      }),
      prisma.maintenanceTicket.findMany({
        where: { listingId: { in: listingIds }, status: { not: 'closed' } },
        orderBy: { createdAt: 'desc' },
        take: 100,
        select: {
          id: true,
          listingId: true,
          title: true,
          priority: true,
          status: true,
          createdAt: true,
          listing: { select: { title: true } },
        },
      }),
      prisma.transaction.findMany({
        where: { listingId: { in: listingIds }, type: 'short_let' },
        orderBy: { createdAt: 'desc' },
        take: 250,
        select: { id: true, reference: true, amount: true, status: true, createdAt: true, paidAt: true, listingId: true, listing: { select: { title: true } } },
      }),
      prisma.pricingRule.findMany({
        where: { listingId: { in: listingIds } },
        orderBy: [{ listingId: 'asc' }, { priority: 'desc' }],
        select: { id: true, listingId: true, name: true, ruleType: true, priority: true, multiplier: true, fixedPrice: true, startDate: true, endDate: true, isActive: true, listing: { select: { title: true } } },
      }),
      prisma.shortletExpense.findMany({
        where: { listingId: { in: listingIds } },
        orderBy: [{ incurredAt: 'desc' }, { createdAt: 'desc' }],
        take: 250,
        select: {
          id: true,
          listingId: true,
          propertyId: true,
          unitId: true,
          bookingId: true,
          category: true,
          description: true,
          amount: true,
          currency: true,
          incurredAt: true,
          status: true,
          approvalStatus: true,
          reconciliationStatus: true,
          evidence: true,
          listing: { select: { title: true } },
          unit: { select: { unitNumber: true, buildingName: true } },
          submittedBy: { select: { fullName: true } },
        },
      }),
      prisma.shortletSecurityDeposit.findMany({
        where: { listingId: { in: listingIds } },
        orderBy: { createdAt: 'desc' },
        take: 250,
        select: {
          id: true,
          bookingId: true,
          listingId: true,
          amount: true,
          releasedAmount: true,
          deductionAmount: true,
          currency: true,
          status: true,
          reconciliationStatus: true,
          guest: { select: { fullName: true } },
          listing: { select: { title: true } },
        },
      }),
      prisma.shortletCommissionRule.findMany({
        where: {
          OR: [
            { listingId: { in: listingIds } },
            { organisationId: { in: organizationIds } },
          ],
        },
        orderBy: [{ isActive: 'desc' }, { effectiveFrom: 'desc' }],
        take: 250,
        select: {
          id: true,
          listingId: true,
          name: true,
          basis: true,
          commissionType: true,
          rate: true,
          currency: true,
          effectiveFrom: true,
          effectiveTo: true,
          isActive: true,
          listing: { select: { title: true } },
        },
      }),
      prisma.shortletOwnerSettlement.findMany({
        where: { listingId: { in: listingIds } },
        orderBy: [{ periodEnd: 'desc' }, { createdAt: 'desc' }],
        take: 100,
        select: {
          id: true,
          listingId: true,
          periodStart: true,
          periodEnd: true,
          grossRevenue: true,
          approvedExpenses: true,
          commissionAmount: true,
          depositDeductions: true,
          netOwnerPayable: true,
          currency: true,
          status: true,
          reconciliationStatus: true,
          listing: { select: { title: true } },
        },
      }),
    ]);

    return {
      organizationNames: organizations.map((organization) => organization.name),
      listings: listings.map((listing) => ({
        id: listing.id,
        title: listing.title,
        address: listing.address,
        area: listing.area,
        state: listing.state,
        price: asNumber(listing.price),
        pricePeriod: listing.pricePeriod,
        bedrooms: listing.bedrooms,
        bathrooms: listing.bathrooms,
        guestsCount: listing.guestsCount,
        bedsCount: listing.bedsCount,
        minimumStay: listing.minimumStay,
        status: String(listing.status),
        bookingModel: listing.bookingModel ? String(listing.bookingModel) : null,
        imageUrl: listing.images[0]?.url ?? null,
      })),
      units: units.map((unit) => ({
        id: unit.id,
        unitNumber: unit.unitNumber,
        unitCategory: unit.unitCategory,
        bedrooms: unit.bedrooms,
        bathrooms: unit.bathrooms,
        rent: asNumber(unit.rent),
        status: String(unit.status),
        occupancy: String(unit.occupancy),
        listingId: unit.listingId,
        buildingName: unit.buildingName,
      })),
      bookings: bookings.map((booking) => ({
        id: booking.id,
        listingId: booking.listingId,
        checkIn: booking.checkIn,
        checkOut: booking.checkOut,
        nights: booking.nights,
        totalPrice: asNumber(booking.totalPrice),
        basePrice: asNumber(booking.basePrice),
        status: booking.status,
        paymentStatus: booking.paymentStatus,
        guestName: booking.guestName || booking.guest.fullName || 'Guest',
        guestEmail: booking.guestEmail || booking.guest.email,
        guestPhone: booking.guestPhone || booking.guest.phone,
        adults: booking.adults,
        children: booking.children,
        checkedInAt: asIso(booking.checkedInAt),
        checkedOutAt: asIso(booking.checkedOutAt),
        listingTitle: booking.listing.title,
        listingAddress: booking.listing.address,
        guestId: booking.guestId,
      })),
      calendarSlots: calendarSlots.map((slot) => ({ ...slot, price: slot.price === null ? null : asNumber(slot.price) })),
      turnoverTasks: turnoverTasks.map((task) => ({
        id: task.id,
        listingId: task.listingId,
        bookingId: task.bookingId,
        status: String(task.status),
        priority: String(task.priority),
        scheduledStart: asIso(task.scheduledStart),
        scheduledEnd: asIso(task.scheduledEnd),
        listingTitle: task.listing?.title ?? 'Unit',
        guestName: task.booking?.guestName || task.booking?.guest.fullName || 'Guest',
      })),
      maintenanceTickets: maintenanceTickets.map((ticket) => ({
        id: ticket.id,
        listingId: ticket.listingId,
        title: ticket.title,
        priority: String(ticket.priority),
        status: String(ticket.status),
        createdAt: ticket.createdAt.toISOString(),
        listingTitle: ticket.listing?.title ?? 'Unit',
      })),
      transactions: transactions.map((transaction) => ({
        id: transaction.id,
        reference: transaction.reference,
        amount: asNumber(transaction.amount) / 100,
        status: String(transaction.status),
        createdAt: transaction.createdAt.toISOString(),
        paidAt: asIso(transaction.paidAt),
        listingId: transaction.listingId,
        listingTitle: transaction.listing?.title ?? 'Shortlet',
      })),
      pricingRules: pricingRules.map((rule) => ({
        id: rule.id,
        listingId: rule.listingId,
        name: rule.name || 'Untitled pricing rule',
        ruleType: rule.ruleType,
        priority: rule.priority,
        multiplier: rule.multiplier === null ? null : asNumber(rule.multiplier),
        fixedPrice: rule.fixedPrice === null ? null : asNumber(rule.fixedPrice),
        startDate: rule.startDate,
        endDate: rule.endDate,
        isActive: rule.isActive,
        listingTitle: rule.listing.title,
      })),
      expenses: expenses.map((expense) => ({
        id: expense.id,
        listingId: expense.listingId,
        propertyId: expense.propertyId,
        unitId: expense.unitId,
        bookingId: expense.bookingId,
        category: expense.category,
        description: expense.description,
        amount: asNumber(expense.amount),
        currency: expense.currency,
        incurredAt: expense.incurredAt.toISOString(),
        status: expense.status,
        approvalStatus: expense.approvalStatus,
        reconciliationStatus: expense.reconciliationStatus,
        evidenceCount: Array.isArray(expense.evidence) ? expense.evidence.length : expense.evidence ? 1 : 0,
        listingTitle: expense.listing.title,
        unitLabel: expense.unit ? `${expense.unit.buildingName ? `${expense.unit.buildingName} · ` : ''}${expense.unit.unitNumber}` : null,
        submittedByName: expense.submittedBy.fullName,
      })),
      deposits: deposits.map((deposit) => ({
        id: deposit.id,
        bookingId: deposit.bookingId,
        listingId: deposit.listingId,
        amount: asNumber(deposit.amount),
        releasedAmount: asNumber(deposit.releasedAmount),
        deductionAmount: asNumber(deposit.deductionAmount),
        currency: deposit.currency,
        status: deposit.status,
        reconciliationStatus: deposit.reconciliationStatus,
        guestName: deposit.guest.fullName,
        listingTitle: deposit.listing.title,
      })),
      commissionRules: commissionRules.map((rule) => ({
        id: rule.id,
        listingId: rule.listingId,
        listingTitle: rule.listing?.title ?? 'Organisation default',
        name: rule.name,
        basis: rule.basis,
        commissionType: rule.commissionType,
        rate: asNumber(rule.rate),
        currency: rule.currency,
        effectiveFrom: rule.effectiveFrom.toISOString(),
        effectiveTo: asIso(rule.effectiveTo),
        isActive: rule.isActive,
      })),
      settlements: settlements.map((settlement) => ({
        id: settlement.id,
        listingId: settlement.listingId,
        listingTitle: settlement.listing.title,
        periodStart: settlement.periodStart.toISOString(),
        periodEnd: settlement.periodEnd.toISOString(),
        grossRevenue: asNumber(settlement.grossRevenue),
        approvedExpenses: asNumber(settlement.approvedExpenses),
        commissionAmount: asNumber(settlement.commissionAmount),
        depositDeductions: asNumber(settlement.depositDeductions),
        netOwnerPayable: asNumber(settlement.netOwnerPayable),
        currency: settlement.currency,
        status: settlement.status,
        reconciliationStatus: settlement.reconciliationStatus,
      })),
    };
  } catch (error) {
    console.error('[shortlet-management] workspace query failed:', error);
    return emptyShortletWorkspaceData;
  }
}

