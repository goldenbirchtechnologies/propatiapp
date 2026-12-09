import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { DisbursementError, toKobo } from '@/lib/landlord-disbursements';
import { invoiceTaxBase, lagosTaxDate, resolveWhtRate, WhtRuleError, whtKobo } from '@/lib/nigeria-wht';

export const dynamic = 'force-dynamic';

const reviewSchema = z.object({
  sourceId: z.string().min(1),
  vatMode: z.enum(['none', 'stated', 'inclusive']),
  vatAmount: z.string().optional(),
  reimbursementAmount: z.string(),
  recipientKind: z.enum(['corporate', 'non_corporate']),
  recipientResidency: z.enum(['resident', 'non_resident']),
  recipientTinValid: z.boolean(),
  payerRequiredToWithhold: z.boolean(),
  payerSmallCompany: z.boolean(),
  monthlyTransactionValue: z.string().optional(),
  evidenceReference: z.string().trim().min(8).max(240),
});

const isManaged = (value: Prisma.JsonValue | null) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const root = value as Record<string, unknown>;
  const metadata = root.metadata && typeof root.metadata === 'object' && !Array.isArray(root.metadata)
    ? root.metadata as Record<string, unknown> : root;
  return metadata.collectionType === 'managed' && typeof metadata.managedById === 'string';
};

const publicAssessment = (row: {
  sourceId: string; invoiceTotalKobo: bigint; vatKobo: bigint; reimbursementKobo: bigint;
  taxableBaseKobo: bigint; monthlyTransactionValueKobo: bigint | null; recipientKind: string;
  recipientResidency: string; recipientTinValid: boolean; payerRequiredToWithhold: boolean;
  payerSmallCompany: boolean; taxDate: Date; ruleVersion: string; standardRate: Prisma.Decimal;
  appliedRate: Prisma.Decimal; exemption: string | null; evidenceReference: string;
  reviewedById: string; reviewedAt: Date;
}) => ({ ...row,
  invoiceTotalKobo: row.invoiceTotalKobo.toString(), vatKobo: row.vatKobo.toString(),
  reimbursementKobo: row.reimbursementKobo.toString(), taxableBaseKobo: row.taxableBaseKobo.toString(),
  monthlyTransactionValueKobo: row.monthlyTransactionValueKobo?.toString() ?? null,
  standardRate: row.standardRate.toString(), appliedRate: row.appliedRate.toString(),
});

export async function GET(request: NextRequest) {
  const auth = await withAuth(request, ['admin']);
  if (auth instanceof NextResponse) return auth;
  const params = new URL(request.url).searchParams;
  const page = Math.max(1, Math.min(100000, Math.floor(Number(params.get('page')) || 1)));
  const q = (params.get('q') || '').trim().slice(0, 100);
  const where: Prisma.TransactionWhereInput = {
    type: 'rent', status: 'in_escrow', currency: 'NGN',
    AND: [{ listing: { OR: [{ countryId: null }, { countryId: 'NG' }] } }, { OR: [
      { paystackData: { path: ['metadata', 'collectionType'], equals: 'managed' } },
      { paystackData: { path: ['collectionType'], equals: 'managed' } },
    ] }, ...(q ? [{ OR: [
      { id: { contains: q, mode: 'insensitive' as const } },
      { reference: { contains: q, mode: 'insensitive' as const } },
      { listing: { title: { contains: q, mode: 'insensitive' as const } } },
      { payee: { fullName: { contains: q, mode: 'insensitive' as const } } },
    ] }] : [])],
  };
  try {
    const [rows, total] = await prisma.$transaction([
      prisma.transaction.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * 20, take: 20,
        select: { id: true, reference: true, amount: true, currency: true, status: true, createdAt: true,
          payee: { select: { fullName: true } }, listing: { select: { title: true } }, taxAssessment: true } }),
      prisma.transaction.count({ where }),
    ]);
    return NextResponse.json({ items: rows.map(row => ({ ...row, amount: row.amount.toString(),
      taxAssessment: row.taxAssessment ? publicAssessment(row.taxAssessment) : null })), total, page, pages: Math.ceil(total / 20) });
  } catch (error) {
    console.error('Tax assessment list failed', error);
    return NextResponse.json({ error: 'Could not load managed collections for tax review.' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const auth = await withAuth(request, ['admin']);
  if (auth instanceof NextResponse) return auth;
  try {
    const input = reviewSchema.parse(await request.json());
    const reimbursementsKobo = toKobo(input.reimbursementAmount);
    const vat = input.vatMode === 'stated' ? { mode: 'stated' as const, vatKobo: toKobo(input.vatAmount ?? '') }
      : input.vatMode === 'inclusive' ? { mode: 'inclusive' as const, rateBasisPoints: 750 }
        : { mode: 'none' as const };
    const monthlyTransactionValueKobo = input.payerSmallCompany ? toKobo(input.monthlyTransactionValue ?? '') : null;
    const result = await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM transactions WHERE id = ${input.sourceId} FOR UPDATE`;
      const source = await tx.transaction.findUnique({ where: { id: input.sourceId }, select: {
        id: true, type: true, status: true, amount: true, payeeAmount: true, currency: true, paystackData: true,
        listing: { select: { countryId: true } },
      } });
      if (!source || source.type !== 'rent' || source.status !== 'in_escrow' || source.currency !== 'NGN' ||
        !source.listing || (source.listing.countryId && source.listing.countryId !== 'NG') || !isManaged(source.paystackData))
        throw new WhtRuleError('Select a cleared NGN managed rent collection.');
      if (await tx.landlordDisbursement.count({ where: { sourceId: source.id,
        status: { in: ['awaiting_approval', 'approved', 'processing', 'successful'] } } }))
        throw new WhtRuleError('Tax facts cannot be changed while a disbursement is pending or settled.');
      if (monthlyTransactionValueKobo !== null && monthlyTransactionValueKobo < source.amount)
        throw new WhtRuleError('The verified monthly transaction value cannot be below this collection.');
      const amounts = invoiceTaxBase({ totalKobo: source.amount, reimbursementsKobo, vat });
      const taxDate = lagosTaxDate();
      const rule = resolveWhtRate({ date: taxDate, category: 'rent_hire_lease', recipientKind: input.recipientKind,
        residency: input.recipientResidency, recipientTinValid: input.recipientTinValid,
        payerRequiredToWithhold: input.payerRequiredToWithhold, payerSmallCompany: input.payerSmallCompany,
        monthlyTransactionValueKobo });
      const totalWhtKobo = whtKobo(amounts.baseKobo, rule.ratePercent);
      if (!source.payeeAmount || totalWhtKobo >= source.payeeAmount)
        throw new WhtRuleError('The assessed WHT leaves no landlord entitlement in custody.');
      return tx.collectionTaxAssessment.upsert({ where: { sourceId: source.id }, create: {
        sourceId: source.id, invoiceTotalKobo: source.amount, vatKobo: amounts.vatKobo,
        reimbursementKobo: amounts.reimbursementsKobo, taxableBaseKobo: amounts.baseKobo,
        payerRequiredToWithhold: input.payerRequiredToWithhold, payerSmallCompany: input.payerSmallCompany,
        monthlyTransactionValueKobo, recipientKind: input.recipientKind, recipientResidency: input.recipientResidency,
        recipientTinValid: input.recipientTinValid, taxDate: new Date(`${taxDate}T00:00:00Z`),
        ruleVersion: rule.version, standardRate: rule.standardRate, appliedRate: rule.ratePercent,
        exemption: rule.exemption, evidenceReference: input.evidenceReference, reviewedById: auth.user.id,
      }, update: {
        vatKobo: amounts.vatKobo, reimbursementKobo: amounts.reimbursementsKobo,
        taxableBaseKobo: amounts.baseKobo, payerRequiredToWithhold: input.payerRequiredToWithhold,
        payerSmallCompany: input.payerSmallCompany, monthlyTransactionValueKobo,
        recipientKind: input.recipientKind, recipientResidency: input.recipientResidency,
        recipientTinValid: input.recipientTinValid, taxDate: new Date(`${taxDate}T00:00:00Z`),
        ruleVersion: rule.version, standardRate: rule.standardRate, appliedRate: rule.ratePercent,
        exemption: rule.exemption, evidenceReference: input.evidenceReference, reviewedById: auth.user.id,
        reviewedAt: new Date(),
      } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 15000 });
    return NextResponse.json({ assessment: publicAssessment(result) });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Complete all reviewed tax facts and evidence.' }, { status: 400 });
    if (error instanceof DisbursementError) return NextResponse.json({ error: error.message }, { status: error.status });
    if (error instanceof WhtRuleError) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error('Tax assessment failed', error);
    return NextResponse.json({ error: 'The tax review could not be saved.' }, { status: 500 });
  }
}
