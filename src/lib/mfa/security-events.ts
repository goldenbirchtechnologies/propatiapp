import type { NextRequest } from 'next/server';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';

export const SECURITY_EVENT_TYPES = [
  'mfa_enabled',
  'mfa_disabled',
  'authenticator_replaced',
  'mfa_challenge_passed',
  'mfa_challenge_failed',
  'recovery_codes_regenerated',
  'recovery_code_used',
  'trusted_device_added',
  'trusted_device_removed',
  'session_revoked',
  'passkey_added',
  'passkey_removed',
  'phone_backup_added',
  'phone_backup_removed',
  'phone_backup_code_sent',
  'phone_backup_verification_failed',
  'phone_verified',
  'password_changed',
  'sign_in',
] as const;

export type SecurityEventType = (typeof SECURITY_EVENT_TYPES)[number];
export type SecurityEventStatus = 'success' | 'failed';

export async function recordSecurityEvent(
  userId: string,
  request: Request | NextRequest,
  eventType: SecurityEventType,
  status: SecurityEventStatus = 'success',
  metadata?: Record<string, string | number | boolean | null>
) {
  const userAgent = request.headers.get('user-agent')?.slice(0, 500) ?? null;
  await prisma.userSecurityEvent.create({
    data: {
      userId,
      eventType,
      status,
      userAgent,
      metadata: metadata as Prisma.InputJsonValue | undefined,
    },
  });
}
