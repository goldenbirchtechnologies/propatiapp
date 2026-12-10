import type { FacilityServiceLevel, MaintenancePriority, MaintenanceStatus, Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';

export const MAINTENANCE_SUBCATEGORIES = [
  'plumbing', 'electrical', 'hvac', 'structural', 'roofing', 'doors_windows',
  'appliances', 'water_supply', 'drainage', 'pest_control', 'security',
  'common_area', 'other',
] as const;

export type MaintenanceSubcategory = typeof MAINTENANCE_SUBCATEGORIES[number];

export const PRIORITY_LABELS: Record<MaintenancePriority, string> = {
  urgent: 'P1 · Critical', high: 'P2 · High', medium: 'P3 · Routine', low: 'P4 · Low',
};

export const STATUS_LABELS: Record<MaintenanceStatus, string> = {
  open: 'Open', assigned: 'Assigned', in_progress: 'In progress',
  resolved: 'Awaiting confirmation', closed: 'Closed',
};

export const STATUS_TRANSITIONS: Record<MaintenanceStatus, MaintenanceStatus[]> = {
  open: ['assigned', 'in_progress'],
  assigned: ['in_progress', 'open'],
  in_progress: ['resolved', 'assigned'],
  resolved: ['closed', 'in_progress'],
  closed: [],
};

type Coverage = { days?: number[]; start?: string; end?: string; holidays?: string[]; timezone?: string };

function parseCoverage(value: Prisma.JsonValue | null): Coverage | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const object = value as Record<string, unknown>;
  if (!Array.isArray(object.days) || !object.days.every((day) => Number.isInteger(day) && day >= 0 && day <= 6)) return null;
  if (typeof object.start !== 'string' || !/^\d{2}:\d{2}$/.test(object.start)) return null;
  if (typeof object.end !== 'string' || !/^\d{2}:\d{2}$/.test(object.end)) return null;
  if (object.timezone !== undefined && object.timezone !== 'Africa/Lagos') return null;
  return {
    days: object.days as number[], start: object.start, end: object.end,
    holidays: Array.isArray(object.holidays) ? object.holidays.filter((day): day is string => typeof day === 'string') : [],
    timezone: 'Africa/Lagos',
  };
}

/** Computes elapsed working minutes only when a property approved a structured schedule. */
export function addServiceMinutes(start: Date, minutes: number | null, coverage: Prisma.JsonValue | null): Date | null {
  if (minutes === null || minutes < 0 || !Number.isFinite(minutes)) return null;
  const schedule = parseCoverage(coverage);
  if (!schedule) return null;
  const [startHour, startMinute] = schedule.start!.split(':').map(Number);
  const [endHour, endMinute] = schedule.end!.split(':').map(Number);
  const opening = startHour * 60 + startMinute;
  const closing = endHour * 60 + endMinute;
  if (opening >= closing || closing > 1440) return null;

  // Africa/Lagos does not observe daylight saving time; UTC+1 is stable for local scheduling.
  const cursor = new Date(start);
  let remaining = minutes;
  for (let day = 0; day < 366 && remaining >= 0; day += 1) {
    const local = new Date(cursor.getTime() + 60 * 60 * 1000);
    const date = local.toISOString().slice(0, 10);
    if (schedule.days!.includes(local.getUTCDay()) && !schedule.holidays!.includes(date)) {
      const currentMinute = local.getUTCHours() * 60 + local.getUTCMinutes();
      const from = Math.max(opening, currentMinute);
      if (from < closing) {
        const available = closing - from;
        if (remaining <= available) {
          const localMidnightUtc = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
          return new Date(localMidnightUtc + (from + remaining - 60) * 60_000);
        }
        remaining -= available;
      }
    }
    const nextLocalMidnightUtc = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + 1);
    cursor.setTime(nextLocalMidnightUtc - 60 * 60 * 1000);
  }
  return null;
}

export function calculateServiceDeadlines(level: FacilityServiceLevel | null, createdAt: Date) {
  if (!level || !level.approvedAt || level.approvedAt > createdAt) return {
    acknowledgementDueAt: null, assessmentDueAt: null, dispatchDueAt: null,
    arrivalDueAt: null, resolutionDueAt: null,
  };
  return {
    acknowledgementDueAt: addServiceMinutes(createdAt, level.acknowledgementMinutes, level.coverage),
    assessmentDueAt: addServiceMinutes(createdAt, level.assessmentMinutes, level.coverage),
    dispatchDueAt: addServiceMinutes(createdAt, level.dispatchMinutes, level.coverage),
    arrivalDueAt: addServiceMinutes(createdAt, level.arrivalMinutes, level.coverage),
    resolutionDueAt: addServiceMinutes(createdAt, level.resolutionMinutes, level.coverage),
  };
}

export async function getApprovedServiceLevel(propertyId: string | null, priority: MaintenancePriority) {
  if (!propertyId) return null;
  return prisma.facilityServiceLevel.findFirst({
    where: { propertyId, priority, approvedAt: { not: null, lte: new Date() } },
  });
}

export type TicketSlaState = 'not_recorded' | 'on_track' | 'overdue' | 'met' | 'missed';

export function getTicketSlaState(ticket: {
  resolutionDueAt: Date | string | null;
  resolvedAt: Date | string | null;
  status: MaintenanceStatus;
}, now = new Date()): TicketSlaState {
  if (!ticket.resolutionDueAt) return 'not_recorded';
  const due = new Date(ticket.resolutionDueAt);
  if (Number.isNaN(due.getTime())) return 'not_recorded';
  if (ticket.resolvedAt) return new Date(ticket.resolvedAt) <= due ? 'met' : 'missed';
  return now > due ? 'overdue' : 'on_track';
}
