import { prisma } from './prisma';
import { addDays, addMonths, format } from 'date-fns';
import { sendBrandedEmailToUser } from './email/event-delivery';
import { renderRentReminderEmail } from './email/templates/rent-reminder';

export interface RentScheduleEntry {
  agreementId: string;
  dueDate: string; // 'YYYY-MM-DD'
  amount: number;
  status: 'upcoming' | 'paid' | 'overdue';
}

/**
 * Generate rent schedule for an agreement
 * Each entry represents one payment period in the signed agreement.
 */
export async function generateRentSchedule(agreementId: string): Promise<RentScheduleEntry[]> {
  const agreement = await prisma.agreement.findUnique({
    where: { id: agreementId },
    select: {
      id: true,
      startDate: true,
      endDate: true,
      rentAmount: true,
      serviceCharge: true,
      rentPeriod: true,
      cautionDeposit: true,
    },
  });

  if (!agreement) {
    throw new Error('Agreement not found');
  }

  if (!agreement.startDate || !agreement.endDate || !agreement.rentAmount) {
    throw new Error('Agreement must have start date, end date, and rent amount');
  }

  const entries: RentScheduleEntry[] = [];
  const startDate = new Date(agreement.startDate);
  const endDate = new Date(agreement.endDate);
  const rentAmount = Number(agreement.rentAmount);
  const serviceCharge = agreement.serviceCharge ? Number(agreement.serviceCharge) : 0;
  const period = agreement.rentPeriod ?? 'monthly';
  const months = ['annually', 'yearly'].includes(period) ? 12 : period === 'quarterly' ? 3 : 1;
  const days = period === 'weekly' ? 7 : period === 'nightly' ? 1 : 0;

  // Calculate from the original date so month-end payments do not drift.
  for (let i = 0; ; i++) {
    const dueDate = days ? addDays(startDate, i * days) : addMonths(startDate, i * months);
    if (!Number.isFinite(dueDate.getTime()) || dueDate >= endDate) break;
    const dueDateString = format(dueDate, 'yyyy-MM-dd');

    entries.push({
      agreementId: agreement.id,
      dueDate: dueDateString,
      amount: rentAmount + serviceCharge,
      status: 'upcoming',
    });
  }

  return entries;
}

/**
 * Create rent schedule entries in the database
 */
export async function createRentScheduleEntries(agreementId: string): Promise<void> {
  const entries = await generateRentSchedule(agreementId);

  // Create all entries in a transaction
  await prisma.$transaction(
    entries.map((entry) =>
      prisma.rentSchedule.create({
        data: {
          agreementId: entry.agreementId,
          dueDate: entry.dueDate,
          amount: entry.amount,
          status: entry.status,
          reminderSent: 0,
        },
      })
    )
  );
}

/**
 * Get rent schedule for an agreement
 */
export async function getRentSchedule(agreementId: string) {
  return prisma.rentSchedule.findMany({
    where: { agreementId },
    orderBy: { dueDate: 'asc' },
    include: {
      transaction: {
        select: {
          id: true,
          reference: true,
          amount: true,
          status: true,
          createdAt: true,
        },
      },
    },
  });
}

/**
 * Mark a rent schedule entry as paid
 */
export async function markRentScheduleAsPaid(
  rentScheduleId: string,
  transactionId: string
): Promise<void> {
  await prisma.rentSchedule.update({
    where: { id: rentScheduleId },
    data: {
      status: 'paid',
      paidAt: new Date(),
      transactionId,
    },
  });
}

/**
 * Update overdue rent entries
 * Should be called by a cron job daily
 */
export async function updateOverdueRentEntries(): Promise<number> {
  const today = format(new Date(), 'yyyy-MM-dd');

  const result = await prisma.rentSchedule.updateMany({
    where: {
      dueDate: { lt: today },
      status: 'upcoming',
    },
    data: {
      status: 'overdue',
    },
  });

  return result.count;
}

/**
 * Send the configured 7/3/1-day, due-today and overdue rent reminders.
 * The bitmask claim makes each reminder idempotent across cron retries.
 */
export async function sendRentDueReminders(): Promise<number> {
  const today = format(new Date(), 'yyyy-MM-dd');
  const horizon = format(addDays(new Date(), 7), 'yyyy-MM-dd');
  const rows = await prisma.rentSchedule.findMany({
    where: {
      dueDate: { lte: horizon },
      status: { in: ['upcoming', 'overdue'] },
    },
    include: {
      agreement: {
        select: {
          id: true,
          tenant: { select: { id: true, fullName: true } },
          listing: { select: { title: true } },
        },
      },
    },
  });

  let sentCount = 0;
  for (const row of rows) {
    const daysUntilDue = Math.round(
      (new Date(`${row.dueDate}T00:00:00Z`).getTime() -
        new Date(`${today}T00:00:00Z`).getTime()) /
        86_400_000,
    );
    const bit =
      daysUntilDue >= 7
        ? 1
        : daysUntilDue === 3
          ? 2
          : daysUntilDue === 1
            ? 4
            : daysUntilDue === 0
              ? 8
              : 16;
    const claimed = await prisma.$executeRaw`
      UPDATE rent_schedule
      SET reminder_sent = reminder_sent | ${bit}
      WHERE id = ${row.id} AND (reminder_sent & ${bit}) = 0
    `;
    if (claimed !== 1) continue;

    const delivered = await sendBrandedEmailToUser({
      userId: row.agreement.tenant.id,
      type: 'rent_due',
      email: renderRentReminderEmail({
        tenantName: row.agreement.tenant.fullName,
        propertyTitle: row.agreement.listing.title,
        amount: Number(row.amount).toLocaleString('en-NG'),
        dueDate: row.dueDate,
        daysUntilDue,
        agreementId: row.agreement.id,
      }),
    });

    // If delivery was disabled or unavailable, leave the reminder eligible for
    // a later retry after preferences or email configuration are corrected.
    if (!delivered) {
      await prisma.$executeRaw`
        UPDATE rent_schedule
        SET reminder_sent = reminder_sent & ~${bit}
        WHERE id = ${row.id}
      `;
    } else {
      sentCount += 1;
    }
  }

  return sentCount;
}

/**
 * Get upcoming rent payments for a user (landlord or tenant)
 */
export async function getUpcomingRentPayments(userId: string, role: 'landlord' | 'tenant') {
  const whereClause = role === 'landlord'
    ? { agreement: { landlordId: userId } }
    : { agreement: { tenantId: userId } };

  return prisma.rentSchedule.findMany({
    where: {
      ...whereClause,
      status: { in: ['upcoming', 'overdue'] },
    },
    orderBy: { dueDate: 'asc' },
    take: 10,
    include: {
      agreement: {
        select: {
          id: true,
          listing: {
            select: {
              id: true,
              title: true,
              area: true,
            },
          },
          landlord: {
            select: {
              id: true,
              fullName: true,
              email: true,
            },
          },
          tenant: {
            select: {
              id: true,
              fullName: true,
              email: true,
            },
          },
        },
      },
    },
  });
}
