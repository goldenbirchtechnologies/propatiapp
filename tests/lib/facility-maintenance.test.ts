import { beforeEach, describe, expect, it, vi } from 'vitest';

const database = vi.hoisted(() => ({ findFirst: vi.fn() }));
vi.mock('@/lib/prisma', () => ({
  prisma: { facilityServiceLevel: { findFirst: database.findFirst } },
}));

import {
  addServiceMinutes,
  calculateServiceDeadlines,
  getApprovedServiceLevel,
  getTicketSlaState,
  STATUS_TRANSITIONS,
} from '@/lib/facility/maintenance';

const coverage = {
  days: [1, 2, 3, 4, 5],
  start: '09:00',
  end: '17:00',
  timezone: 'Africa/Lagos',
};

function level(overrides: Record<string, unknown> = {}) {
  return {
    approvedAt: new Date('2026-12-01T12:00:00.000Z'),
    coverage,
    acknowledgementMinutes: 30,
    assessmentMinutes: 60,
    dispatchMinutes: 120,
    arrivalMinutes: 180,
    resolutionMinutes: 240,
    ...overrides,
  } as unknown as NonNullable<Parameters<typeof calculateServiceDeadlines>[0]>;
}

describe('facility service deadlines', () => {
  it('carries remaining working minutes past closing and the weekend', () => {
    const fridayAt1630Lagos = new Date('2026-12-11T15:30:00.000Z');
    expect(addServiceMinutes(fridayAt1630Lagos, 120, coverage)?.toISOString())
      .toBe('2026-12-14T09:30:00.000Z');
  });

  it('starts at the next opening when submitted after hours or on a weekend', () => {
    expect(addServiceMinutes(new Date('2026-12-14T16:30:00.000Z'), 30, coverage)?.toISOString())
      .toBe('2026-12-15T08:30:00.000Z');
    expect(addServiceMinutes(new Date('2026-12-12T09:00:00.000Z'), 60, coverage)?.toISOString())
      .toBe('2026-12-14T09:00:00.000Z');
  });

  it('skips a configured local holiday', () => {
    const withHoliday = { ...coverage, holidays: ['2026-12-14'] };
    expect(addServiceMinutes(new Date('2026-12-11T15:30:00.000Z'), 120, withHoliday)?.toISOString())
      .toBe('2026-12-15T09:30:00.000Z');
  });

  it('does not invent deadlines without an approved level or valid coverage', () => {
    const empty = {
      acknowledgementDueAt: null,
      assessmentDueAt: null,
      dispatchDueAt: null,
      arrivalDueAt: null,
      resolutionDueAt: null,
    };
    const createdAt = new Date('2026-12-10T08:00:00.000Z');
    expect(calculateServiceDeadlines(null, createdAt)).toEqual(empty);
    expect(calculateServiceDeadlines(level({ approvedAt: null }), createdAt)).toEqual(empty);
    expect(calculateServiceDeadlines(level({ coverage: null }), createdAt)).toEqual(empty);
    expect(addServiceMinutes(createdAt, 30, { ...coverage, timezone: 'UTC' })).toBeNull();
  });

  it('calculates each approved milestone separately', () => {
    const createdAt = new Date('2026-12-10T08:00:00.000Z');
    const deadlines = calculateServiceDeadlines(level(), createdAt);
    expect(deadlines.acknowledgementDueAt?.toISOString()).toBe('2026-12-10T08:30:00.000Z');
    expect(deadlines.assessmentDueAt?.toISOString()).toBe('2026-12-10T09:00:00.000Z');
    expect(deadlines.dispatchDueAt?.toISOString()).toBe('2026-12-10T10:00:00.000Z');
    expect(deadlines.arrivalDueAt?.toISOString()).toBe('2026-12-10T11:00:00.000Z');
    expect(deadlines.resolutionDueAt?.toISOString()).toBe('2026-12-10T12:00:00.000Z');
  });
});

describe('approved property configuration', () => {
  beforeEach(() => database.findFirst.mockReset());

  it('does not query without a property and selects only approved priority configuration', async () => {
    await expect(getApprovedServiceLevel(null, 'high')).resolves.toBeNull();
    expect(database.findFirst).not.toHaveBeenCalled();

    database.findFirst.mockResolvedValue(null);
    await expect(getApprovedServiceLevel('property-1', 'high')).resolves.toBeNull();
    expect(database.findFirst).toHaveBeenCalledWith({
      where: { propertyId: 'property-1', priority: 'high', approvedAt: { not: null, lte: expect.any(Date) } },
    });
  });
});

describe('ticket SLA state', () => {
  const due = '2026-12-10T12:00:00.000Z';
  const before = new Date('2026-12-10T11:59:59.000Z');
  const after = new Date('2026-12-10T12:00:01.000Z');

  it('distinguishes unrecorded, on-track and overdue deadlines', () => {
    expect(getTicketSlaState({ status: 'open', resolutionDueAt: null, resolvedAt: null }, after)).toBe('not_recorded');
    expect(getTicketSlaState({ status: 'open', resolutionDueAt: 'invalid', resolvedAt: null }, after)).toBe('not_recorded');
    expect(getTicketSlaState({ status: 'open', resolutionDueAt: due, resolvedAt: null }, before)).toBe('on_track');
    expect(getTicketSlaState({ status: 'open', resolutionDueAt: due, resolvedAt: null }, after)).toBe('overdue');
  });

  it('marks recorded completion at or before the deadline as met, later as missed', () => {
    expect(getTicketSlaState({ status: 'resolved', resolutionDueAt: due, resolvedAt: due }, after)).toBe('met');
    expect(getTicketSlaState({ status: 'closed', resolutionDueAt: due, resolvedAt: after }, after)).toBe('missed');
  });
});

describe('maintenance status transitions', () => {
  it('allows only the configured forward and review transitions', () => {
    expect(STATUS_TRANSITIONS.open).toContain('assigned');
    expect(STATUS_TRANSITIONS.assigned).toContain('in_progress');
    expect(STATUS_TRANSITIONS.in_progress).toContain('resolved');
    expect(STATUS_TRANSITIONS.resolved).toContain('in_progress');
    expect(STATUS_TRANSITIONS.resolved).toContain('closed');
    for (const [from, destinations] of Object.entries(STATUS_TRANSITIONS)) {
      expect(destinations).not.toContain(from);
    }
    expect(STATUS_TRANSITIONS.closed).toHaveLength(0);
    expect(STATUS_TRANSITIONS.open).not.toContain('closed');
    expect(STATUS_TRANSITIONS.assigned).not.toContain('closed');
  });
});
