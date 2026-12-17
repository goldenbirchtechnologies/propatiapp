import crypto from 'crypto';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { hashOtp, safeCompare } from '@/lib/encryption';
import { sendEmail } from '@/lib/email';
import { sendSMS } from '@/lib/sms/termii';
import { toSmsFormat } from '@/lib/phone';
import { appendAgreementAuditEvent } from '@/lib/agreement-audit';
import { SigningError } from '@/lib/agreements/signing';

const TTL_MS = 10 * 60_000;
const WINDOW_MS = 15 * 60_000;
const MAX_SENDS = 3;
const MAX_ATTEMPTS = 5;

function mask(value: string, channel: 'phone' | 'email') {
  if (channel === 'phone') return value.length > 4 ? value.slice(0, 4) + '••••' + value.slice(-2) : '••••';
  const [name, domain] = value.split('@');
  return `${(name?.slice(0, 2) || '••')}•••@${domain || '•••'}`;
}

export async function startAgreementSignatureVerification(input: {
  agreementId: string;
  signerId: string;
  documentHash: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  const account = await prisma.user.findUnique({
    where: { id: input.signerId },
    select: { phone: true, phoneVerified: true, email: true, emailVerified: true, fullName: true },
  });
  if (!account) throw new SigningError('Signer account not found.', 404);

  const recent = await prisma.agreementSignatureChallenge.count({
    where: { signerId: input.signerId, createdAt: { gte: new Date(Date.now() - WINDOW_MS) } },
  });
  if (recent >= MAX_SENDS) throw new SigningError('Too many verification codes requested. Try again later.', 429);

  const channel: 'phone' | 'email' | null = account.phone && account.phoneVerified
    ? 'phone'
    : account.emailVerified
      ? 'email'
      : null;
  const destination = channel === 'phone' ? account.phone! : channel === 'email' ? account.email : null;
  if (!channel || !destination)
    throw new SigningError('Verify a phone number or email address before signing.', 409);

  const code = crypto.randomInt(100000, 1000000).toString();
  const challenge = await prisma.$transaction(async (tx) => {
    await tx.agreementSignatureChallenge.deleteMany({
      where: { agreementId: input.agreementId, signerId: input.signerId, consumedAt: null },
    });
    const created = await tx.agreementSignatureChallenge.create({
      data: {
        agreementId: input.agreementId,
        signerId: input.signerId,
        documentHash: input.documentHash,
        codeHash: hashOtp(code, `${input.signerId}:${input.agreementId}:${input.documentHash}`),
        channel,
        destination: mask(destination, channel),
        expiresAt: new Date(Date.now() + TTL_MS),
      },
    });
    await appendAgreementAuditEvent(tx, {
      agreementId: input.agreementId,
      actorId: input.signerId,
      action: 'signature_verification_requested',
      payload: { challengeId: created.id, channel, destination: created.destination, documentHash: input.documentHash },
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
    });
    return created;
  });

  try {
    if (channel === 'phone') {
      await sendSMS({ to: toSmsFormat(destination), message: `PropatiBox signing code: ${code}. It expires in 10 minutes.` });
    } else {
      await sendEmail({
        to: destination,
        subject: 'Your PropatiBox signing verification code',
        text: `Your PropatiBox signing verification code is ${code}. It expires in 10 minutes.`,
        html: `<p>Your PropatiBox signing verification code is <strong>${code}</strong>.</p><p>It expires in 10 minutes. If you did not request this, ignore this email.</p>`,
      });
    }
  } catch {
    await prisma.agreementSignatureChallenge.delete({ where: { id: challenge.id } }).catch(() => undefined);
    throw new SigningError('The verification code could not be sent. Try again.', 502);
  }

  return {
    challengeId: challenge.id,
    channel,
    destination: challenge.destination,
    expiresInSeconds: TTL_MS / 1000,
    ...(process.env.NODE_ENV === 'production' ? {} : { devCode: code }),
  };
}

export async function verifyAgreementSignatureCode(input: {
  agreementId: string;
  signerId: string;
  challengeId: string;
  documentHash: string;
  code: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  const challenge = await prisma.agreementSignatureChallenge.findFirst({
    where: {
      id: input.challengeId,
      agreementId: input.agreementId,
      signerId: input.signerId,
      documentHash: input.documentHash,
      consumedAt: null,
    },
  });
  if (!challenge || challenge.expiresAt <= new Date() || challenge.attempts >= MAX_ATTEMPTS)
    throw new SigningError('That verification code has expired. Request a new code.', 409);

  const expected = hashOtp(input.code, `${input.signerId}:${input.agreementId}:${input.documentHash}`);
  if (!safeCompare(challenge.codeHash, expected)) {
    await prisma.agreementSignatureChallenge.update({ where: { id: challenge.id }, data: { attempts: { increment: 1 } } });
    throw new SigningError('That verification code is incorrect.', 400);
  }

  const verifiedAt = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.agreementSignatureChallenge.update({ where: { id: challenge.id }, data: { verifiedAt } });
    await appendAgreementAuditEvent(tx, {
      agreementId: input.agreementId,
      actorId: input.signerId,
      action: 'signature_verification_succeeded',
      payload: { challengeId: challenge.id, channel: challenge.channel, documentHash: input.documentHash },
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
    });
  });
  return { verificationId: challenge.id, channel: challenge.channel, verifiedAt };
}

export async function consumeAgreementSignatureVerification(
  tx: Prisma.TransactionClient,
  input: { agreementId: string; signerId: string; verificationId: string; documentHash: string }
) {
  const result = await tx.agreementSignatureChallenge.updateMany({
    where: {
      id: input.verificationId,
      agreementId: input.agreementId,
      signerId: input.signerId,
      documentHash: input.documentHash,
      verifiedAt: { not: null },
      consumedAt: null,
      expiresAt: { gt: new Date() },
    },
    data: { consumedAt: new Date() },
  });
  if (!result.count) throw new SigningError('Verify your identity before signing.', 409);
  return tx.agreementSignatureChallenge.findUniqueOrThrow({ where: { id: input.verificationId } });
}
