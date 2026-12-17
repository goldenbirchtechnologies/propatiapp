import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getDojahService } from '@/lib/dojah';
import { KycStatus, Prisma } from '@prisma/client';
import { createHash } from 'crypto';
import { recordVerifiedIdentity, syncPaystackCustomerFromKyc } from '@/lib/verified-identity';
import { findCredentialInPayload, recordVerifiedCredential } from '@/lib/credential-broker';

export const runtime = 'nodejs';

/**
 * POST /api/verification/dojah/webhook
 *
 * Dojah calls this when a widget session finishes. Two signature headers are in
 * circulation — `x-dojah-signature` (HMAC of the body, per-subscription secret)
 * and `x-dojah-signature-v2` (SHA256 of the API secret key) — so both are
 * offered to the verifier and either is enough.
 */
export async function POST(request: NextRequest) {
  try {
    const rawBody = await request.text();
    const signature = request.headers.get('x-dojah-signature') || request.headers.get('x-signature');
    const signatureV2 = request.headers.get('x-dojah-signature-v2');

    const dojahService = getDojahService();
    const signatureValid = dojahService.verifyWebhookSignature(rawBody, { signature, signatureV2 });
    if (!signatureValid) {
      console.warn('[Dojah] Invalid webhook signature');
      return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
    }

    const payload = JSON.parse(rawBody) as {
      referenceId?: string;
      reference_id?: string;
      verification_status?: string;
      status?: boolean | string;
      event?: string;
      data?: Record<string, unknown>;
    };

    // Widget callbacks nest the result under `data`; older payloads are flat.
    const body = (payload.data && typeof payload.data === 'object' ? payload.data : payload) as Record<
      string,
      unknown
    >;

    const referenceId =
      readString(body, 'reference_id', 'referenceId') ||
      readString(payload as Record<string, unknown>, 'reference_id', 'referenceId');
    const eventStatus = readString(payload as Record<string, unknown>, 'status', 'event');

    if (!referenceId) {
      return NextResponse.json({ error: 'Missing reference ID' }, { status: 400 });
    }

    // Identity flows use UserKyc.dojahRef. Tax flows may run after identity is
    // already approved, so their reference is resolved through the immutable
    // attempt row instead of replacing the user's identity reference.
    const attempt = await prisma.verificationAttempt.findUnique({ where: { referenceId } });
    const kyc = attempt
      ? await prisma.userKyc.findUnique({ where: { userId: attempt.userId }, include: { user: true } })
      : await prisma.userKyc.findFirst({ where: { dojahRef: referenceId }, include: { user: true } });

    if (!kyc) {
      console.warn(`[Dojah] Webhook for unknown reference: ${referenceId}`);
      // Acknowledge so Dojah stops retrying an id we never issued.
      return NextResponse.json({ success: true, message: 'Reference not found' }, { status: 200 });
    }

    // `Completed` only means the session reached the end — whether the user
    // passed is the boolean `status`. The service owns that reading.
    const mappedStatus = dojahService.mapDojahStatus({
      ...(body as Record<string, unknown>),
      status: body.status ?? eventStatus,
    }) as KycStatus;
    const isFinalStatus = mappedStatus === KycStatus.approved || mappedStatus === KycStatus.rejected;

    const now = new Date();
    const rawIdType = readString(body, 'id_type', 'idType', 'document_type', 'documentType')?.toLowerCase();
    // Some Dojah BVN-enabled widgets return the verified BVN in the signed
    // callback. Use it only in memory for the Paystack hand-off; never persist
    // the raw webhook body or put the BVN into KYC metadata.
    const bvn = readString(body, 'bvn', 'bvn_number', 'bvnNumber');
    let verifiedBvn = bvn && /^\d{11}$/.test(bvn) ? bvn : undefined;
    const nin = readString(body, 'nin', 'nin_number', 'ninNumber');
    const verifiedNin = nin && /^\d{11}$/.test(nin) ? nin : undefined;
    const idType = rawIdType === 'nin' || rawIdType === 'bvn'
      ? rawIdType
      : (verifiedBvn ? 'bvn' : verifiedNin ? 'nin' : undefined);
    const purpose = attempt?.purpose || 'identity';
    if (mappedStatus === KycStatus.approved && purpose === 'paystack_bvn' && !verifiedBvn) {
      // Some standalone widget callbacks contain only a pass flag. Fetch the
      // signed provider result server-side and keep the raw number in memory
      // for the credential broker only.
      const details = await dojahService.getVerificationDetails(referenceId);
      const fetchedBvn = details.success ? findCredentialInPayload(details.data, 'bvn') : undefined;
      if (fetchedBvn && /^\d{11}$/.test(fetchedBvn)) verifiedBvn = fetchedBvn;
    }
    const kycStatus = purpose === 'identity' ? mappedStatus : kyc.status;
    const checksPassed = extractCheckSummary(body);
    const providerPayloadHash = createHash('sha256').update(rawBody).digest('hex');

    await prisma.$transaction([
      prisma.userKyc.update({
      where: { id: kyc.id },
      data: {
        // A TIN/business attempt must not overwrite an already-approved
        // personal KYC status. Its durable proof lives in VerifiedCredential.
        status: kycStatus,
        metadata: {
          ...((typeof kyc.metadata === 'object' && kyc.metadata) || {}),
          lastWebhook: {
            referenceId,
            purpose,
            status: mappedStatus,
            receivedAt: now.toISOString(),
          },
        } as unknown as Prisma.InputJsonValue,
        ...(purpose === 'identity' && isFinalStatus && mappedStatus === KycStatus.approved ? { verifiedAt: now } : {}),
        ...(purpose === 'identity' && isFinalStatus && mappedStatus === KycStatus.rejected ? { rejectedAt: now } : {}),
        ...(purpose === 'identity' && isFinalStatus && mappedStatus === KycStatus.approved
          ? { rejectionReason: null }
          : {}),
      },
      }),
      ...(attempt
        ? [prisma.verificationAttempt.update({
            where: { id: attempt.id },
            data: {
              status: mappedStatus,
              completedAt: isFinalStatus ? now : undefined,
              failureReason: mappedStatus === KycStatus.rejected ? 'Dojah verification was not approved.' : null,
              checksPassed: checksPassed ?? undefined,
              providerPayloadHash,
            },
          })]
        : []),
      ...(mappedStatus === KycStatus.approved && purpose === 'identity'
        ? [prisma.user.update({
            where: { id: kyc.userId },
            data: {
              idVerified: true,
              ...(idType === 'nin' || idType === 'bvn' ? { idType } : {}),
            },
          })]
        : []),
    ]);

    // The widget does not expose a trusted client-side identity result. Once
    // the signed webhook says approved, keep only the normalized identity
    // fields needed by downstream money rails, then sync Paystack. Raw ID
    // numbers are intentionally not copied from the provider payload here.
    let paystackSynced = false;
    if (mappedStatus === KycStatus.approved && purpose === 'tax') {
      const tin = readString(body, 'tin', 'tax_id', 'tax_identification_number', 'taxIdentificationNumber');
      if (tin) {
        await recordVerifiedCredential({
          userId: kyc.userId,
          type: 'tin',
          rawValue: tin,
          provider: 'dojah',
          providerReference: referenceId,
          consentAt: attempt?.consentAt || now,
          verifiedAt: now,
          metadata: { source: 'dojah_widget', verificationProduct: 'tin' },
        });
      }
    }
    if (mappedStatus === KycStatus.approved && purpose === 'paystack_bvn' && verifiedBvn) {
      await recordVerifiedCredential({
        userId: kyc.userId,
        type: 'bvn',
        rawValue: verifiedBvn,
        provider: 'dojah',
        providerReference: referenceId,
        consentAt: attempt?.consentAt || now,
        verifiedAt: now,
        metadata: { source: 'dojah_widget', verificationProduct: 'bvn' },
      });
    }
    if (mappedStatus === KycStatus.approved && purpose === 'identity' && (idType === 'nin' || idType === 'bvn')) {
      try {
        await recordVerifiedIdentity({
          userId: kyc.userId,
          role: kyc.user.role,
          identity: {
            type: idType,
            idNumber: idType === 'bvn' ? verifiedBvn : verifiedNin,
            firstName: readString(body, 'first_name', 'firstName', 'firstname'),
            middleName: readString(body, 'middle_name', 'middleName', 'middlename'),
            lastName: readString(body, 'last_name', 'lastName', 'surname', 'lastname'),
            dateOfBirth: readString(body, 'date_of_birth', 'dateOfBirth', 'dob', 'birthdate'),
            gender: readString(body, 'gender'),
            phone: readString(body, 'phone_number', 'phoneNumber', 'phone'),
            referenceId,
            verifiedAt: now.toISOString(),
            source: 'dojah_widget',
          },
        });
        const paystack = await syncPaystackCustomerFromKyc(kyc.userId, { bvn: verifiedBvn });
        paystackSynced = paystack.synced;
      } catch (syncError) {
        // KYC remains approved; money-rail provisioning can be retried by the
        // settlement flow without asking the user for their identity number.
        console.error('[Dojah] Downstream identity sync failed:', syncError);
      }
    }

    return NextResponse.json({ success: true, status: mappedStatus, paystackSynced });
  } catch (error) {
    console.error('Dojah webhook error:', error);
    return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500 });
  }
}

function readString(node: Record<string, unknown> | undefined, ...keys: string[]): string | undefined {
  if (!node) return undefined;
  for (const key of keys) {
    const value = node[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return undefined;
}

/** Keep only check names and statuses from a signed payload for audit display. */
function extractCheckSummary(node: Record<string, unknown>): Prisma.InputJsonValue | undefined {
  const source = node.checks ?? node.verifications ?? node.results ?? node.verification_checks;
  const summary: Record<string, string> = {};

  const add = (key: unknown, value: unknown) => {
    if (typeof key !== 'string' || !key.trim()) return;
    if (typeof value === 'string' && value.trim()) {
      summary[key.trim().slice(0, 80)] = value.trim().slice(0, 40);
      return;
    }
    if (typeof value === 'boolean') {
      summary[key.trim().slice(0, 80)] = value ? 'approved' : 'rejected';
    }
  };

  if (Array.isArray(source)) {
    for (const item of source) {
      if (!item || typeof item !== 'object') continue;
      const record = item as Record<string, unknown>;
      add(
        record.id ?? record.name ?? record.check ?? record.type,
        record.status ?? record.verification_status ?? record.state ?? record.passed,
      );
    }
  } else if (source && typeof source === 'object') {
    for (const [key, value] of Object.entries(source as Record<string, unknown>)) {
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        const record = value as Record<string, unknown>;
        add(key, record.status ?? record.verification_status ?? record.state ?? record.passed);
      } else {
        add(key, value);
      }
    }
  }

  return Object.keys(summary).length ? (summary as Prisma.InputJsonValue) : undefined;
}
