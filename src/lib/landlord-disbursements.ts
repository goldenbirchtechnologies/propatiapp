import { Prisma, type LandlordDisbursement } from '@prisma/client';
import { prisma } from '@/lib/prisma';

export class DisbursementError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

type Db = Prisma.TransactionClient | typeof prisma;
const activeStatuses = ['awaiting_approval', 'approved', 'processing', 'successful'] as const;

export function toKobo(value: string | number): bigint {
  const text = String(value).replace(/,/g, '').trim();
  if (!/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/.test(text)) throw new DisbursementError('Enter a valid NGN amount with at most two decimal places.');
  const [whole, cents = ''] = text.split('.');
  return BigInt(whole) * BigInt(100) + BigInt(cents.padEnd(2, '0'));
}

export function naira(kobo: bigint): Prisma.Decimal {
  const negative = kobo < BigInt(0);
  const absolute = negative ? -kobo : kobo;
  return new Prisma.Decimal(`${negative ? '-' : ''}${absolute / BigInt(100)}.${String(absolute % BigInt(100)).padStart(2, '0')}`);
}

function fromNaira(value: Prisma.Decimal): bigint {
  return BigInt(value.mul(100).toFixed(0));
}

function percentSetting(name: string): Prisma.Decimal | null {
  const raw = process.env[name];
  if (raw === undefined || !/^(?:\d{1,2}(?:\.\d{1,4})?|100(?:\.0{1,4})?)$/.test(raw)) return null;
  return new Prisma.Decimal(raw);
}

export function approvalLimitKobo(): bigint {
  const raw = process.env.DISBURSEMENT_AUTO_APPROVAL_LIMIT_NGN;
  try { return raw ? toKobo(raw) : BigInt(0); } catch { return BigInt(0); }
}

export function requiresApproval(role: string, grossKobo: bigint): boolean {
  const limit = approvalLimitKobo();
  return role !== 'admin' && (limit === BigInt(0) || grossKobo > limit);
}

export function ensureCustodyCapacity(wallet: { balance: Prisma.Decimal; reservedBalance: Prisma.Decimal; isLocked: boolean; currency: string }, grossKobo: bigint) {
  if (wallet.isLocked || wallet.currency !== 'NGN') throw new DisbursementError('The custody wallet is unavailable.');
  if (wallet.balance.minus(wallet.reservedBalance).lt(naira(grossKobo))) throw new DisbursementError('Custody balance is insufficient after reserved funds.');
}

export function matchesExistingRequest(existing: { initiatedById: string; sourceId: string; grossKobo: bigint; narrative: string; purpose?: string | null; internalNotes?: string | null }, requested: { initiatedById: string; sourceId: string; grossKobo: bigint; narrative: string; purpose?: string | null; internalNotes?: string | null }) {
  return existing.initiatedById === requested.initiatedById && existing.sourceId === requested.sourceId
    && existing.grossKobo === requested.grossKobo && existing.narrative === requested.narrative
    && (existing.purpose ?? '') === (requested.purpose ?? '')
    && (existing.internalNotes ?? '') === (requested.internalNotes ?? '');
}

const sourceSelect = {
  id: true, reference: true, paystackRef: true, type: true, status: true,
  amount: true, payeeAmount: true, currency: true, paystackData: true, createdAt: true, paidAt: true,
  payeeId: true, listingId: true,
  listing: { select: { id: true, title: true, ownerId: true, unit: { select: { unitNumber: true, building: { select: { name: true } } } } } },
  property: { select: { name: true, ownerId: true } },
  space: { select: { name: true, identifier: true, property: { select: { ownerId: true } } } },
  payee: { select: { id: true, fullName: true, role: true, idVerified: true, isActive: true, isBanned: true,
    wallet: { select: { id: true, currency: true, isLocked: true } },
    landlordProfile: { select: { managementFeeType: true, managementFeeValue: true } } } },
  agreements: { select: { startDate: true, endDate: true, rentPeriod: true }, orderBy: { createdAt: 'desc' as const }, take: 1 },
} satisfies Prisma.TransactionSelect;

export async function sourceDetails(db: Db, managerId: string, sourceId: string) {
  const source = await db.transaction.findUnique({ where: { id: sourceId }, select: sourceSelect });
  const paymentData = source?.paystackData as Record<string, unknown> | null;
  const metadata = paymentData?.metadata as Record<string, unknown> | undefined;
  if (!source || (metadata?.managedById ?? paymentData?.managedById) !== managerId)
    throw new DisbursementError('This collection is unavailable to your custody wallet.', 404);
  const credit = await db.walletTransaction.findFirst({ where: {
    userId: managerId, type: 'escrow_credit', status: 'success',
    meta: { path: ['transactionId'], equals: source.id },
  }, select: { amount: true } });
  const original = source.payeeAmount ?? BigInt(0);
  const debits = await db.landlordDisbursement.findMany({
    where: { sourceId, status: { in: [...activeStatuses] } },
    select: { grossKobo: true, retainerKobo: true, retainerType: true, retainerValue: true, whtRate: true, taxBase: true },
  });
  const used = debits.reduce((sum, item) => sum + item.grossKobo, BigInt(0));
  const remaining = original > used ? original - used : BigInt(0);
  const profile = source.payee.landlordProfile;
  const retainerType = debits[0]?.retainerType ?? profile?.managementFeeType ?? null;
  const retainerValue = debits[0]?.retainerValue ?? (profile?.managementFeeValue != null ? new Prisma.Decimal(profile.managementFeeValue) : null);
  const configuredWht = percentSetting('DISBURSEMENT_WHT_RATE_PERCENT');
  const whtRate = debits[0]?.whtRate ?? configuredWht;
  const taxBase = debits[0]?.taxBase ?? process.env.DISBURSEMENT_WHT_BASE;
  const reasons: string[] = [];
  if (source.type !== 'rent' || source.status !== 'in_escrow') reasons.push('The collection is not a cleared managed rent payment.');
  if (source.currency !== 'NGN') reasons.push('Only NGN collections can be disbursed here.');
  if (!credit || fromNaira(credit.amount) !== original) reasons.push('The collection credit has not reconciled with the custody wallet.');
  if (!source.listing || source.listing.ownerId !== source.payeeId || (source.property && source.property.ownerId !== source.payeeId) || (source.space && source.space.property.ownerId !== source.payeeId))
    reasons.push('The collection beneficiary does not match the property owner.');
  if (source.payee.role !== 'landlord' || !source.payee.isActive || source.payee.isBanned || !source.payee.idVerified)
    reasons.push('The landlord account is inactive or identity verification is incomplete.');
  if (!source.payee.wallet || source.payee.wallet.isLocked || source.payee.wallet.currency !== 'NGN') reasons.push('The landlord NGN wallet is unavailable.');
  if (!retainerValue || !['percentage', 'percent', 'fixed', 'flat'].includes(retainerType ?? '') || retainerValue.lt(0) || (['percentage', 'percent'].includes(retainerType ?? '') && retainerValue.gt(100)))
    reasons.push('The landlord management fee mandate is missing or invalid.');
  if (!whtRate || !['gross', 'retainer'].includes(taxBase ?? '')) reasons.push('Approved WHT rate and calculation base are not configured.');
  if (remaining <= BigInt(0)) reasons.push('No eligible collection balance remains.');
  return { source, original, used, remaining, debits, retainerType, retainerValue, whtRate, taxBase, reasons };
}

function rounded(value: Prisma.Decimal): bigint { return BigInt(value.toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP).toFixed(0)); }

export function calculateSettlement(details: Awaited<ReturnType<typeof sourceDetails>>, grossKobo: bigint) {
  if (details.reasons.length) throw new DisbursementError(details.reasons[0]);
  if (grossKobo <= BigInt(0) || grossKobo > details.remaining) throw new DisbursementError('Amount must be above zero and no greater than this collection’s eligible balance.');
  const rate = details.retainerValue!;
  const type = details.retainerType!;
  let retainerKobo: bigint;
  if (type === 'fixed' || type === 'flat') {
    const totalFee = rounded(rate.mul(100));
    const already = details.debits.reduce((sum, row) => sum + row.retainerKobo, BigInt(0));
    const cumulative = rounded(new Prisma.Decimal(String(details.used + grossKobo)).mul(totalFee.toString()).div(String(details.original)));
    retainerKobo = cumulative - already;
  } else retainerKobo = rounded(new Prisma.Decimal(String(grossKobo)).mul(rate).div(100));
  const taxBaseKobo = details.taxBase === 'retainer' ? retainerKobo : grossKobo;
  const whtKobo = rounded(new Prisma.Decimal(String(taxBaseKobo)).mul(details.whtRate!).div(100));
  const netKobo = grossKobo - retainerKobo - whtKobo;
  if (netKobo <= BigInt(0)) throw new DisbursementError('Deductions exceed the gross settlement amount.');
  return { grossKobo, retainerKobo, whtKobo, taxBaseKobo, netKobo };
}

export function publicSource(details: Awaited<ReturnType<typeof sourceDetails>>) {
  const { source, original, used, remaining, retainerType, retainerValue, whtRate, taxBase, reasons } = details;
  const agreement = source.agreements[0];
  return {
    id: source.id, reference: source.reference ?? source.id, transactionId: source.id,
    property: source.property?.name ?? source.listing?.title ?? 'Property',
    building: source.listing?.unit?.building?.name ?? null,
    unit: source.space?.identifier ?? source.listing?.unit?.unitNumber ?? null,
    period: agreement?.startDate && agreement.endDate ? `${agreement.startDate.toISOString().slice(0, 10)} – ${agreement.endDate.toISOString().slice(0, 10)}` : agreement?.rentPeriod ?? null,
    collectionGrossKobo: source.amount.toString(), originalKobo: original.toString(), disbursedKobo: used.toString(), remainingKobo: remaining.toString(),
    landlord: { id: source.payee.id, name: source.payee.fullName, reference: source.payee.id,
      verified: source.payee.idVerified, walletId: source.payee.wallet?.id ?? null,
      walletAvailable: !!source.payee.wallet && !source.payee.wallet.isLocked },
    terms: { retainerType, retainerValue: retainerValue?.toString() ?? null, whtRate: whtRate?.toString() ?? null, taxBase },
    eligible: reasons.length === 0, reason: reasons[0] ?? null,
  };
}

export function publicDisbursement(row: LandlordDisbursement) {
  return { ...row, grossKobo: row.grossKobo.toString(), retainerKobo: row.retainerKobo.toString(),
    whtKobo: row.whtKobo.toString(), netKobo: row.netKobo.toString(),
    retainerValue: row.retainerValue.toString(), whtRate: row.whtRate.toString() };
}
