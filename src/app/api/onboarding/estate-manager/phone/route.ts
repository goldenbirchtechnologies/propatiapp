import { phoneCode } from '@/i18n/communication';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { hashOtp, safeCompare } from '@/lib/encryption';
import { sendSMS } from '@/lib/sms/termii';
import { normalizePhone, toSmsFormat } from '@/lib/phone';
import { normalizeEstateManagerDetails } from '@/lib/estate-manager/onboarding';
import { Prisma } from '@prisma/client';

const sendSchema = z.object({ action: z.literal('send'), phone: z.string().regex(/^\+?[0-9\s-]{10,15}$/, 'Enter a valid phone number') });
const verifySchema = z.object({ action: z.literal('verify'), code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code') });

export async function POST(request: NextRequest) {
  const authResult = await withAuth(request, ['estate_manager']);
  if (authResult instanceof NextResponse) return authResult;
  const userId = authResult.user.id;

  try {
    const body = await request.json().catch(() => ({}));
    const action = body?.action;
    const profile = await prisma.estateManagerProfile.findUnique({ where: { userId }, select: { onboardingDetails: true } });
    const details = normalizeEstateManagerDetails(profile?.onboardingDetails) as Record<string, unknown>;

    if (action === 'send') {
      const parsed = sendSchema.parse(body);
      const phone = normalizePhone(parsed.phone);
      if (!phone) return NextResponse.json({ success: false, error: 'Enter a valid business phone number.' }, { status: 400 });
      const lastSent = typeof details.businessPhoneOtpSentAt === 'string' ? new Date(details.businessPhoneOtpSentAt) : null;
      if (lastSent && Date.now() - lastSent.valueOf() < 60_000) {
        return NextResponse.json({ success: false, error: 'Wait a minute before requesting another code.' }, { status: 429 });
      }
      const code = Math.floor(100000 + Math.random() * 900000).toString();
      const next = {
        ...details,
        businessPhone: phone,
        businessPhoneVerified: false,
        businessPhoneOtpHash: hashOtp(code, userId),
        businessPhoneOtpExpiresAt: new Date(Date.now() + 5 * 60_000).toISOString(),
        businessPhoneOtpSentAt: new Date().toISOString(),
      };
      await prisma.estateManagerProfile.upsert({
        where: { userId },
        create: { userId, onboardingDetails: next as Prisma.InputJsonValue },
        update: { onboardingDetails: next as Prisma.InputJsonValue },
      });
      try {
        await sendSMS({ to: toSmsFormat(phone), message: await phoneCode(userId, code, 5, true) });
      } catch (error) {
        console.error('[estate-manager-onboarding] business phone SMS failed:', error);
        return NextResponse.json({ success: false, error: 'We could not send the verification code.' }, { status: 502 });
      }
      return NextResponse.json({ success: true, data: { phone, expiresInSeconds: 300, ...(process.env.NODE_ENV === 'production' ? {} : { devCode: code }) } });
    }

    const parsed = verifySchema.parse(body);
    const expiresAt = typeof details.businessPhoneOtpExpiresAt === 'string' ? new Date(details.businessPhoneOtpExpiresAt) : null;
    if (!details.businessPhoneOtpHash || !expiresAt || expiresAt < new Date()) {
      return NextResponse.json({ success: false, error: 'That code has expired. Request a new one.' }, { status: 400 });
    }
    if (!safeCompare(String(details.businessPhoneOtpHash), hashOtp(parsed.code, userId))) {
      return NextResponse.json({ success: false, error: 'That code is not correct.' }, { status: 400 });
    }
    const { businessPhoneOtpHash: _hash, businessPhoneOtpExpiresAt: _expiry, businessPhoneOtpSentAt: _sent, ...verifiedDetails } = details;
    await prisma.estateManagerProfile.update({
      where: { userId },
      data: { onboardingDetails: { ...verifiedDetails, businessPhoneVerified: true } as Prisma.InputJsonValue },
    });
    return NextResponse.json({ success: true, data: { phoneVerified: true } });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ success: false, error: error.errors[0]?.message || 'Invalid phone verification request.' }, { status: 400 });
    console.error('[estate-manager-onboarding] business phone verification failed:', error);
    return NextResponse.json({ success: false, error: 'Business phone verification failed.' }, { status: 500 });
  }
}
