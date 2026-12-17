import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { paystack } from '@/lib/paystack';
import { getVerifiedPayerIdentity, syncPaystackCustomerFromKyc } from '@/lib/verified-identity';
import { findCredentialInPayload, normalizeCredential, recordVerifiedCredential, resolveTransientCredential } from '@/lib/credential-broker';
import { getDojahService } from '@/lib/dojah';

export const runtime = 'nodejs';

const assignSchema = z.object({
  accountNumber: z.string().regex(/^\d{10,12}$/, 'Account number must be 10–12 digits'),
  bankCode: z.string().regex(/^\d{3,6}$/, 'Bank code is invalid'),
  preferredBank: z.string().min(2).max(80).optional(),
});

/**
 * POST /api/paystack/dedicated-account/assign
 *
 * Narrow, consented payout fallback for Paystack categories that require
 * customer validation. The raw BVN is resolved server-side from the approved
 * standalone Dojah attempt and forwarded to Paystack only for this request.
 */
export async function POST(request: NextRequest) {
  const authResult = await withAuth(request, ['landlord', 'agent', 'estate_manager']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const kyc = await prisma.userKyc.findUnique({ where: { userId: user.id }, select: { status: true } });
    if (kyc?.status !== 'approved') {
      return NextResponse.json({ error: 'Complete Dojah identity verification first.' }, { status: 403 });
    }

    const parsed = assignSchema.parse(await request.json());
    const payer = await getVerifiedPayerIdentity(user.id);
    if (!payer?.verified || !payer.email || !payer.fullName || !payer.phone) {
      return NextResponse.json({ error: 'A complete Dojah identity profile is required.' }, { status: 409 });
    }

    let bvn: string;
    try {
      bvn = (await resolveTransientCredential({ userId: user.id, type: 'bvn' })).value;
    } catch {
      // The widget webhook can be a few seconds behind the hosted success
      // callback. Resolve the newest approved standalone attempt directly once
      // before asking the user to retry.
      const attempt = await prisma.verificationAttempt.findFirst({
        where: { userId: user.id, purpose: 'paystack_bvn', status: 'approved' },
        orderBy: { createdAt: 'desc' },
        select: { referenceId: true, consentAt: true },
      });
      if (!attempt) {
        return NextResponse.json(
          { error: 'BVN_REQUIRED', message: 'Complete standalone Dojah BVN verification first.' },
          { status: 409 },
        );
      }
      const details = await getDojahService().getVerificationDetails(attempt.referenceId);
      const rawBvn = details.success ? findCredentialInPayload(details.data, 'bvn') : undefined;
      if (!rawBvn || !/^\d{11}$/.test(rawBvn)) {
        return NextResponse.json(
          { error: 'BVN_REQUIRED', message: 'Dojah has not returned a usable verified BVN yet. Try again shortly.' },
          { status: 409 },
        );
      }
      await recordVerifiedCredential({
        userId: user.id,
        type: 'bvn',
        rawValue: rawBvn,
        provider: 'dojah',
        providerReference: attempt.referenceId,
        consentAt: attempt.consentAt || new Date(),
        metadata: { source: 'dojah_widget', verificationProduct: 'bvn' },
      });
      bvn = normalizeCredential(rawBvn);
    }

    let existing = await prisma.userPaystackAccount.findUnique({ where: { userId: user.id } });
    if (!existing?.customerCode) {
      await syncPaystackCustomerFromKyc(user.id);
      existing = await prisma.userPaystackAccount.findUnique({ where: { userId: user.id } });
    }
    const nameParts = payer.fullName.trim().split(/\s+/);
    const result = await paystack.assignDedicatedAccount({
      email: payer.email,
      first_name: payer.firstName || nameParts[0] || payer.fullName,
      last_name: payer.lastName || nameParts.slice(1).join(' ') || nameParts[0] || payer.fullName,
      phone: payer.phone,
      preferred_bank: parsed.preferredBank,
      country: 'NG',
      account_number: parsed.accountNumber,
      bank_code: parsed.bankCode,
      bvn,
      subaccount: existing?.subaccountCode ?? undefined,
    });

    if (!result.status) {
      return NextResponse.json({ error: result.message || 'Paystack could not validate the payout account.' }, { status: 422 });
    }

    const account = await prisma.userPaystackAccount.upsert({
      where: { userId: user.id },
      update: {
        email: payer.email,
        firstName: payer.firstName,
        lastName: payer.lastName,
        phone: payer.phone,
        ...(result.data?.account_number
          ? {
              status: result.data.active ? 'active' : 'pending',
              bankName: result.data.bank?.name,
              accountNumber: result.data.account_number,
              accountName: result.data.account_name,
              dedicatedAccountId: String(result.data.id),
              currency: result.data.currency,
            }
          : { status: 'pending' }),
      },
      create: {
        userId: user.id,
        email: payer.email,
        firstName: payer.firstName,
        lastName: payer.lastName,
        phone: payer.phone,
        customerCode: existing?.customerCode ?? null,
        status: result.data?.account_number && result.data.active ? 'active' : 'pending',
        bankName: result.data?.bank?.name,
        accountNumber: result.data?.account_number,
        accountName: result.data?.account_name,
        dedicatedAccountId: result.data?.id ? String(result.data.id) : null,
        currency: result.data?.currency ?? 'NGN',
      },
    });

    return NextResponse.json({
      success: true,
      status: result.data?.account_number ? 'active' : 'pending',
      data: account,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Invalid payout verification details.', details: error.flatten().fieldErrors }, { status: 400 });
    }
    console.error('[Paystack] Dedicated account assignment failed:', error instanceof Error ? error.message : error);
    return NextResponse.json({ error: 'Unable to validate the payout account right now.' }, { status: 502 });
  }
}
