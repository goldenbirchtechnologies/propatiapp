import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Prisma } from '@prisma/client';
import { calculateSettlement, ensureCustodyCapacity, matchesExistingRequest, requiresApproval, sourceDetails, toKobo } from '@/lib/landlord-disbursements';

const source = {
  id: 'collection-1', reference: 'PAY-1', type: 'rent', status: 'in_escrow', currency: 'NGN',
  payeeAmount: BigInt(100000), payeeId: 'landlord-1', paystackData: { metadata: { managedById: 'manager-1' } },
  listing: { ownerId: 'landlord-1', title: 'River Court', unit: null }, property: null, space: null,
  payee: { id: 'landlord-1', fullName: 'Ada Owner', role: 'landlord', idVerified: true, isActive: true, isBanned: false,
    wallet: { id: 'wallet-landlord', currency: 'NGN', isLocked: false }, landlordProfile: { managementFeeType: 'percentage', managementFeeValue: 5 } },
  agreements: [],
};

function db(overrides: { source?: Record<string, unknown>; debits?: Record<string, unknown>[]; credit?: Prisma.Decimal | null } = {}) {
  return {
    transaction: { findUnique: async () => ({ ...source, ...overrides.source }) },
    walletTransaction: { findFirst: async () => overrides.credit === null ? null : { amount: overrides.credit ?? new Prisma.Decimal(1000) } },
    landlordDisbursement: { findMany: async () => overrides.debits ?? [] },
  } as unknown as Parameters<typeof sourceDetails>[0];
}

describe('landlord disbursement integrity', () => {
  beforeEach(() => { process.env.DISBURSEMENT_WHT_RATE_PERCENT = '2.5'; process.env.DISBURSEMENT_WHT_BASE = 'gross'; });
  afterEach(() => { delete process.env.DISBURSEMENT_WHT_RATE_PERCENT; delete process.env.DISBURSEMENT_WHT_BASE; });

  it('calculates partial and full transfers in integer kobo', async () => {
    const details = await sourceDetails(db(), 'manager-1', 'collection-1');
    expect(details.reasons).toEqual([]);
    expect(calculateSettlement(details, toKobo('250.00'))).toMatchObject({ grossKobo: BigInt(25000), retainerKobo: BigInt(1250), whtKobo: BigInt(625), netKobo: BigInt(23125) });
    expect(calculateSettlement(details, toKobo('1000.00'))).toMatchObject({ grossKobo: BigInt(100000), retainerKobo: BigInt(5000), whtKobo: BigInt(2500), netKobo: BigInt(92500) });
    expect(() => calculateSettlement(details, toKobo('1000.01'))).toThrow(/eligible balance/);
    expect(() => calculateSettlement(details, toKobo('0'))).toThrow();
  });

  it('limits a later request by already reserved or settled gross allocations', async () => {
    const details = await sourceDetails(db({ debits: [{ grossKobo: BigInt(75000), retainerKobo: BigInt(3750), retainerType: 'percentage', retainerValue: new Prisma.Decimal(5), whtRate: new Prisma.Decimal(2.5), taxBase: 'gross' }] }), 'manager-1', 'collection-1');
    expect(details.remaining).toBe(BigInt(25000));
    expect(() => calculateSettlement(details, toKobo('250.01'))).toThrow(/eligible balance/);
    expect(calculateSettlement(details, toKobo('250')).netKobo).toBe(BigInt(23125));
  });

  it('prorates a fixed mandate across partial payments without overcharging the full source', async () => {
    const fixed = { ...source, payee: { ...source.payee, landlordProfile: { managementFeeType: 'fixed', managementFeeValue: 100 } } };
    const first = await sourceDetails(db({ source: fixed }), 'manager-1', 'collection-1');
    expect(calculateSettlement(first, toKobo('400')).retainerKobo).toBe(BigInt(4000));
    const second = await sourceDetails(db({ source: fixed, debits: [{ grossKobo: BigInt(40000), retainerKobo: BigInt(4000), retainerType: 'fixed', retainerValue: new Prisma.Decimal(100), whtRate: new Prisma.Decimal(2.5), taxBase: 'gross' }] }), 'manager-1', 'collection-1');
    expect(calculateSettlement(second, toKobo('600')).retainerKobo).toBe(BigInt(6000));
  });

  it('blocks a collection for another manager, a mismatched owner, unreconciled credit and missing tax settings', async () => {
    await expect(sourceDetails(db(), 'manager-2', 'collection-1')).rejects.toThrow(/unavailable/);
    const wrongOwner = await sourceDetails(db({ source: { listing: { ownerId: 'other-landlord' } } }), 'manager-1', 'collection-1');
    expect(wrongOwner.reasons.join(' ')).toMatch(/property owner/);
    const noCredit = await sourceDetails(db({ credit: null }), 'manager-1', 'collection-1');
    expect(noCredit.reasons.join(' ')).toMatch(/reconciled/);
    delete process.env.DISBURSEMENT_WHT_RATE_PERCENT;
    const noTax = await sourceDetails(db(), 'manager-1', 'collection-1');
    expect(noTax.reasons.join(' ')).toMatch(/WHT rate/);
  });

  it('rejects non-cent amounts and negative values', () => {
    expect(() => toKobo('10.001')).toThrow();
    expect(() => toKobo('-1')).toThrow();
  });

  it('checks custody capacity after pending reservations', () => {
    const wallet = { balance: new Prisma.Decimal(1000), reservedBalance: new Prisma.Decimal(800), isLocked: false, currency: 'NGN' };
    expect(() => ensureCustodyCapacity(wallet, toKobo('200'))).not.toThrow();
    expect(() => ensureCustodyCapacity(wallet, toKobo('200.01'))).toThrow(/insufficient/);
    expect(() => ensureCustodyCapacity({ ...wallet, isLocked: true }, toKobo('1'))).toThrow(/unavailable/);
  });

  it('requires administrator review above the configured limit and rejects altered repeats', () => {
    process.env.DISBURSEMENT_AUTO_APPROVAL_LIMIT_NGN = '100';
    expect(requiresApproval('estate_manager', toKobo('100'))).toBe(false);
    expect(requiresApproval('estate_manager', toKobo('100.01'))).toBe(true);
    expect(requiresApproval('admin', toKobo('1000'))).toBe(false);
    const first = { initiatedById: 'manager-1', sourceId: 'collection-1', grossKobo: toKobo('100'), narrative: 'Rent settlement', purpose: 'December rent', internalNotes: 'Approved mandate' };
    expect(matchesExistingRequest(first, { ...first })).toBe(true);
    expect(matchesExistingRequest(first, { ...first, grossKobo: toKobo('150') })).toBe(false);
    expect(matchesExistingRequest(first, { ...first, initiatedById: 'other-manager' })).toBe(false);
    expect(matchesExistingRequest(first, { ...first, purpose: 'January rent' })).toBe(false);
    expect(matchesExistingRequest(first, { ...first, internalNotes: 'Changed' })).toBe(false);
    delete process.env.DISBURSEMENT_AUTO_APPROVAL_LIMIT_NGN;
  });

  it('blocks failed collections before any transfer can be previewed', async () => {
    const details = await sourceDetails(db({ source: { status: 'failed' } }), 'manager-1', 'collection-1');
    expect(details.reasons.join(' ')).toMatch(/cleared/);
    expect(() => calculateSettlement(details, toKobo('100'))).toThrow(/cleared/);
  });
});
