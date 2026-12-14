import { describe, expect, it } from 'vitest';
import {
  monthlyReceipts,
  revenueWindow,
  unitCounts,
  summary,
  percent,
  money,
  type Asset,
} from '@/app/dashboard/landlord/_portfolio/model';

describe('Landlord portfolio', () => {
  it('keeps occupation, availability and publication independent', () => {
    const counts = unitCounts(
      [
        { operationalStatus: 'available', listings: [{ status: 'active' }, { status: 'active' }] },
        { operationalStatus: 'available', listings: [{ status: 'draft' }] },
        { operationalStatus: 'reserved', listings: [] },
        { operationalStatus: 'maintenance', listings: [] },
        { operationalStatus: 'unavailable', listings: [] },
        { operationalStatus: 'occupied', listings: [] },
      ],
      1
    );
    expect(counts).toEqual({ units: 6, occupied: 1, available: 2, unlisted: 1, live: 3 });
  });
  it('counts the full register, including assets without any units', () => {
    const records = [1, 3, 4, 4, 0].map(
      (units, i) =>
        ({
          id: String(i),
          name: 'Estate',
          city: 'Lekki',
          state: 'Lagos',
          address: 'Street',
          verificationStatus: 'not_started',
          onboardingStatus: 'submitted',
          cover: null,
          category: 'residential',
          updatedAt: '2026-12-01',
          ...unitCounts(
            Array.from({ length: units }, () => ({
              operationalStatus: 'available',
              listings: i === 0 ? [{ status: 'active' }] : [],
            }))
          ),
        }) satisfies Asset
    );
    expect(summary(records)).toEqual({ units: 12, available: 12, unlisted: 11, occupied: 0, live: 1 });
    expect(percent(0, 12)).toBe('0%');
    expect(percent(0, 0)).toBe('—');
  });
  it('attributes receipts to the Lagos payment month and converts kobo once', () => {
    const months = revenueWindow(new Date('2026-12-31T23:30:00Z'));
    const createdAt = new Date('2026-12-29T18:30:00Z');
    const totals = monthlyReceipts(months, [
      { amount: BigInt(15500), paidAt: new Date('2026-12-31T23:00:00Z'), createdAt },
      { amount: BigInt(501), paidAt: new Date('2026-12-31T22:59:59Z'), createdAt },
      { amount: BigInt(200), paidAt: null, createdAt },
    ]);
    expect(totals.slice(-2)).toEqual([
      { label: 'Dec', value: 7.01 },
      { label: 'Jan', value: 155 },
    ]);
  });
  it('displays only the available currency precision without converting naira twice', () => {
    expect(money(5000000 / 12)).toBe('₦416,666.67');
    expect(money(0)).toBe('₦0');
    expect(money(null)).toBe('—');
  });
});
