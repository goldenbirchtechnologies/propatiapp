import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { initiatePaymentSchema } from '@/lib/validators';
import { prisma } from '@/lib/prisma';
import { paystack, PaystackApiError } from '@/lib/paystack';
import { getAppUrl } from '@/lib/urls';
import { collectionFees } from '@/lib/collection-fees';
import { TransactionType } from '@prisma/client';
import { notificationService } from '@/lib/notification-service';
import { randomBytes } from 'crypto';
import { loadStampDutyContext } from '@/lib/stamp-duty-assessment';

export async function POST(request: NextRequest) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const body = await request.json();
    const validated = initiatePaymentSchema.parse(body);
    const payerEmail = validated.email || user.email;
    if (!payerEmail)
      return NextResponse.json({ error: 'A valid payment email is required' }, { status: 400 });

    const listing = await prisma.listing.findUnique({
      where: { id: validated.listingId },
      select: {
        id: true,
        ownerId: true,
        agentId: true,
        title: true,
        price: true,
        agencyFee: true,
        cautionDeposit: true,
        listingType: true,
        status: true,
        propertyId: true,
        spaceId: true,
      },
    });

    if (!listing) return NextResponse.json({ error: 'Listing not found' }, { status: 404 });
    if (listing.status !== 'active')
      return NextResponse.json({ error: 'Listing is not available for payment' }, { status: 400 });

    let agreement: {
      id: string;
      status: string;
      tenantId: string;
      landlordId: string;
      agentId: string | null;
      rentAmount: unknown;
      cautionDeposit: unknown;
      listingId: string;
    } | null = null;
    if (validated.agreementId) {
      agreement = await prisma.agreement.findUnique({
        where: { id: validated.agreementId },
        select: {
          id: true,
          status: true,
          tenantId: true,
          landlordId: true,
          agentId: true,
          rentAmount: true,
          cautionDeposit: true,
          listingId: true,
        },
      });
      if (!agreement) return NextResponse.json({ error: 'Agreement not found' }, { status: 404 });
      if (agreement.tenantId !== user.id)
        return NextResponse.json(
          { error: 'FORBIDDEN: Not the tenant on this agreement' },
          { status: 403 },
        );
      if (agreement.listingId !== listing.id)
        return NextResponse.json(
          { error: 'Agreement does not belong to this listing' },
          { status: 400 },
        );
      if (
        ![
          'pending_landlord',
          'pending_tenant',
          'tenant_signed',
          'landlord_signed',
          'fully_signed',
        ].includes(agreement.status)
      ) {
        return NextResponse.json({ error: 'Agreement not ready for payment' }, { status: 400 });
      }
      if (agreement.landlordId !== listing.ownerId) {
        return NextResponse.json({ error: 'Agreement landlord does not match the listing owner' }, { status: 400 });
      }
    }

    if (validated.type === 'caution') {
      if (!agreement) {
        return NextResponse.json(
          { error: 'A signed tenancy agreement is required before paying a caution deposit' },
          { status: 400 },
        );
      }
      if (agreement.status !== 'fully_signed') {
        return NextResponse.json(
          { error: 'The tenancy agreement must be fully signed before paying a caution deposit' },
          { status: 400 },
        );
      }
    }

    const amountKobo = Math.round(validated.amount * 100);
    const includeStampDuty = Boolean(agreement && validated.type === 'rent' && validated.metadata?.includeStampDuty !== 'false');
    let stampDutyKobo = 0;
    let stampDutyAssessmentReference: string | null = null;
    if (includeStampDuty && agreement && validated.type === 'rent') {
      const quote = await loadStampDutyContext(agreement.id);
      stampDutyKobo = Math.round(quote?.assessment.amount ? quote.assessment.amount * 100 : 0);
      if (stampDutyKobo > 0) {
        const duty = await prisma.stampDuty.findUnique({ where: { agreementId: agreement.id }, select: { assessmentReference: true, remitaRrr: true, status: true } });
        if (duty?.status === 'paid' || duty?.status === 'issued') {
          // The authority charge was already settled outside this checkout.
          // Do not collect it a second time as part of move-in escrow.
          stampDutyKobo = 0;
        } else if (duty?.status === 'payment_pending' && duty.remitaRrr) {
          return NextResponse.json({ error: 'This assessment is already awaiting settlement through its Remita RRR. Do not bundle it into a second checkout.' }, { status: 409 });
        } else if (!duty?.assessmentReference || duty.status !== 'assessment_ready')
          return NextResponse.json({ error: 'Record the official NRS Rev360 assessment before adding stamp duty to move-in escrow.' }, { status: 409 });
        else stampDutyAssessmentReference = duty.assessmentReference;
      }
    }
    const bookingId = validated.type === 'short_let' ? validated.metadata?.bookingId : undefined;
    if (validated.type === 'short_let' && !bookingId) {
      return NextResponse.json(
        { error: 'A shortlet booking is required before payment' },
        { status: 400 },
      );
    }
    if (bookingId) {
      const booking = await prisma.booking.findFirst({
        where: {
          id: bookingId,
          guestId: user.id,
          listingId: listing.id,
          status: 'pending',
          paymentStatus: 'pending',
        },
        select: { id: true, totalPrice: true },
      });
      if (!booking)
        return NextResponse.json(
          { error: 'Booking is no longer available for payment' },
          { status: 409 },
        );
      if (Math.round(Number(booking.totalPrice) * 100) !== amountKobo) {
        return NextResponse.json(
          { error: 'Payment amount does not match the booking total' },
          { status: 400 },
        );
      }
    }
    const expectedType =
      listing.listingType === 'sale'
        ? 'sale'
        : listing.listingType === 'short_let'
          ? 'short_let'
          : 'rent';
    if (validated.type !== 'caution' && validated.type !== expectedType)
      return NextResponse.json(
        { error: 'Use the matching listing payment type or the issued invoice.' },
        { status: 400 },
      );
    if (validated.type !== 'short_let') {
      const expected =
        validated.type === 'caution'
          ? (agreement?.cautionDeposit ?? listing.cautionDeposit)
          : (agreement?.rentAmount ?? listing.price);
      const expectedTotal = Math.round(Number(expected) * 100) + (validated.type === 'rent' ? stampDutyKobo : 0);
      if (amountKobo !== expectedTotal)
        return NextResponse.json(
          {
            error:
              'Payment amount differs from the listing or agreement. Use the issued invoice for installments.',
          },
          { status: 400 },
        );
    }
    const hasAgent = !!listing.agentId;
    const renewal =
      validated.type === 'rent' &&
      !!agreement &&
      !!(await prisma.transaction.findFirst({
        where: {
          type: 'rent',
          status: { in: ['released', 'in_escrow'] },
          agreements: { some: { id: agreement.id } },
        },
      }));
    const fees = collectionFees(validated.type, amountKobo, {
      renewal,
      agentFee: hasAgent
        ? Math.min(Math.round(Number(listing.agencyFee || 0) * 100), Math.round(amountKobo * 0.1))
        : 0,
      vat: process.env.BILLING_VAT_ENABLED === 'true',
    });

    // Collection routing
    const isManaged = validated.collectionType === 'managed';
    let managerId: string | null = null;
    let platformRecipientId: string | null = null;
    if (isManaged) {
      managerId = validated.managedById || null;
      if (!managerId)
        return NextResponse.json(
          { error: 'managedById is required for managed collection' },
          { status: 400 },
        );
      const manager = await prisma.user.findFirst({
        where: {
          id: managerId,
          ownedOrganisations: { some: { listings: { some: { listingId: listing.id } } } },
        },
        select: { id: true, role: true },
      });
      if (!manager || manager.role !== 'estate_manager')
        return NextResponse.json({ error: 'Invalid manager' }, { status: 400 });
      platformRecipientId = managerId;
    }

    const landlordId = listing.ownerId;
    const agentId = hasAgent ? listing.agentId : null;

    const timestamp = Date.now();
    const randomStr = randomBytes(4).toString('hex');
    const reference = `PROPATI_${validated.type}_${timestamp}_${randomStr}`.toUpperCase();

    // The callback page lives under the role segment — the un-segmented
    // /dashboard/payments/callback path has no route and 404s after checkout.
    const roleSlug = user.role === 'estate_manager' ? 'estate-manager' : user.role;
    const callbackUrl = `${getAppUrl()}/dashboard/${roleSlug}/payments/callback?reference=${reference}`;
    const payeeAmountKobo = Math.max(0, fees.payeeAmount - stampDutyKobo);
    const paystackResponse = await paystack.initializePayment({
      email: payerEmail,
      amount: amountKobo,
      reference,
      callback_url: callbackUrl,
      metadata: {
        listingId: listing.id,
        userId: user.id,
        type: validated.type,
        collectionType: validated.collectionType,
        managedById: managerId,
        custom_fields: [
          { display_name: 'Property', variable_name: 'property_title', value: listing.title },
          {
            display_name: 'Transaction Type',
            variable_name: 'transaction_type',
            value: validated.type,
          },
          {
            display_name: 'Collection',
            variable_name: 'collection_type',
            value: validated.collectionType,
          },
        ],

        ...(bookingId ? { bookingId } : {}),
        ...(stampDutyKobo ? { stampDutyEscrow: true, stampDutyAmount: stampDutyKobo / 100, stampDutyAssessmentReference } : {}),
      },
      channels: ['card', 'bank', 'ussd', 'qr', 'mobile_money', 'bank_transfer'],
    });

    if (!paystackResponse?.data?.authorization_url) {
      return NextResponse.json({ error: 'Failed to initialize payment' }, { status: 502 });
    }

    const transactionResult = await prisma.$transaction(
      async (tx) => {
        const newTransaction = await tx.transaction.create({
          data: {
            reference,
            listingId: listing.id,
            propertyId: listing.propertyId,
            spaceId: listing.spaceId,
            payerId: user.id,
            payeeId: landlordId,
            agentId: agentId,
            type: validated.type as TransactionType,
            status: 'pending',
            amount: BigInt(amountKobo),
            platformFee: BigInt(fees.platformFee),
            agentCommission: BigInt(fees.agentCommission),
            payeeAmount: BigInt(payeeAmountKobo),
            description: validated.metadata?.description || `Payment for ${listing.title}`,
            stampDutyAmount: BigInt(stampDutyKobo),
            lineItems: {
              rent: validated.type === 'rent' ? Number(agreement?.rentAmount ?? listing.price) : 0,
              stampDuty: stampDutyKobo / 100,
            },
            paystackData: { fees, ...(bookingId ? { bookingId } : {}), ...(stampDutyKobo ? { stampDutyEscrow: true, stampDutyAssessmentReference } : {}) },
          },
          include: {
            listing: { select: { id: true, title: true, area: true } },
            payer: { select: { id: true, fullName: true, email: true } },
            payee: { select: { id: true, fullName: true, email: true } },
            agent: { select: { id: true, fullName: true, email: true } },
          },
        });

        if (bookingId) {
          await tx.booking.update({
            where: { id: bookingId },
            data: { transactionId: newTransaction.id },
          });
        }

        if (validated.type !== 'short_let') {
          let agreementId = validated.agreementId;
          if (!agreementId) {
            const candidate = await tx.agreement.findFirst({
              where: { listingId: listing.id, tenantId: user.id },
              orderBy: { createdAt: 'desc' },
              select: { id: true, status: true },
            });
            if (
              candidate &&
              [
                'pending_landlord',
                'pending_tenant',
                'tenant_signed',
                'landlord_signed',
                'fully_signed',
              ].includes(candidate.status)
            ) {
              agreementId = candidate.id;
            }
          }

          if (agreementId) {
            const linkedAgreement = await tx.agreement.findUnique({
              where: { id: agreementId },
              select: { id: true, listingId: true },
            });
            if (!linkedAgreement || linkedAgreement.listingId !== listing.id) {
              return NextResponse.json(
                { error: 'Invalid agreement for this listing' },
                { status: 400 },
              );
            }

            await tx.agreement.update({
              where: { id: agreementId },
              data: { transactions: { connect: { id: newTransaction.id } } },
            });
            if (stampDutyKobo) {
              await tx.stampDuty.update({
                where: { agreementId },
                data: { escrowTransactionId: newTransaction.id },
              });
            }
          }
        }

        return newTransaction;
      },
      { maxWait: 10000, timeout: 15000 },
    );

    // The callback can bail out with a response (invalid agreement) instead of a
    // transaction, so pass that through rather than treating it as one.
    if (transactionResult instanceof NextResponse) return transactionResult;
    const transaction = transactionResult;

    const payeeName = transaction.payee?.fullName || 'Landlord';
    notificationService
      .notifyUsersForEvent({
        userIds: [transaction.payeeId, ...(agentId ? [agentId] : [])].filter(Boolean),
        type: 'payment',
        event: {
          name: 'paymentStarted',
          property: listing.title,
          kobo: amountKobo,
          manager: isManaged ? managerId : null,
          commissionKobo: agentId ? fees.agentCommission : 0,
        },
        actionUrl: `/dashboard/transactions?reference=${reference}`,
        metadata: {
          transactionId: transaction.id,
          reference,
          listingId: listing.id,
          collectionType: validated.collectionType,
        },
        channels: ['inapp'],
      })
      .catch(() => undefined);

    console.log(
      `Payment initiated: ${reference} for user ${user.id} - collection=${validated.collectionType}`,
    );

    return NextResponse.json({
      success: true,
      authorizationUrl: paystackResponse.data.authorization_url,
      accessCode: paystackResponse.data.access_code,
      reference: paystackResponse.data.reference,
      transaction: {
        id: transaction.id,
        reference: paystackResponse.data.reference,
        amount: amountKobo,
        amountFormatted: (amountKobo / 100).toLocaleString('en-NG', {
          style: 'currency',
          currency: 'NGN',
          minimumFractionDigits: 0,
        }),
        type: validated.type,
        status: 'pending',
        listing: transaction.listing,
        collectionType: validated.collectionType,
        managerId,
        fees,
      },
    });
  } catch (error) {
    console.error('Payment initiation error:', error);

    // A missing or invalid Paystack key is an operator problem, not a user
    // error — surface it as unavailable rather than a generic 400.
    if (error instanceof Error && error.message.startsWith('Paystack is not configured')) {
      return NextResponse.json(
        { error: 'PAYMENTS_UNAVAILABLE', message: error.message },
        { status: 503 },
      );
    }

    // Paystack itself rejected the call (bad key, disabled business, invalid
    // amount): that is a provider problem, so report it as a gateway failure
    // with the provider's own words instead of a generic 400.
    if (error instanceof PaystackApiError) {
      return NextResponse.json(
        {
          error: 'PAYSTACK_ERROR',
          message: error.paystackMessage || error.message,
          providerStatus: error.status ?? null,
        },
        { status: 502 },
      );
    }

    return NextResponse.json(
      {
        error: 'Payment initiation failed',
        message: error instanceof Error ? error.message : undefined,
      },
      { status: 400 },
    );
  }
}
