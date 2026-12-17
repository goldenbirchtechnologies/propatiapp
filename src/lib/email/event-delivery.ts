import { notificationService } from '@/lib/notification-service';
import { prisma } from '@/lib/prisma';
import { sendEmail } from './email-service';

export interface BrandedEmailPayload {
  subject: string;
  html: string;
  text?: string;
}

/**
 * Deliver a branded transactional email to a platform user.
 *
 * Event producers should call this after their database write has succeeded.
 * The shared preference check keeps email opt-outs consistent across every
 * template while the mock Resend fallback remains available in development.
 */
export async function sendBrandedEmailToUser(params: {
  userId: string;
  type: string;
  email: BrandedEmailPayload;
}): Promise<boolean> {
  try {
    if (!(await notificationService.shouldNotifyUser(params.userId, params.type, 'email'))) {
      return false;
    }

    const user = await prisma.user.findUnique({
      where: { id: params.userId },
      select: { email: true, isActive: true },
    });
    if (!user?.isActive || !user.email) return false;

    return sendEmail({ to: user.email, ...params.email });
  } catch (error) {
    console.error(`[email] Could not deliver ${params.type} email:`, error);
    return false;
  }
}

export async function sendBrandedEmailsToUsers(
  userIds: string[],
  type: string,
  emailForUser: (userId: string) => BrandedEmailPayload,
) {
  return Promise.allSettled(
    Array.from(new Set(userIds)).map((userId) =>
      sendBrandedEmailToUser({ userId, type, email: emailForUser(userId) }),
    ),
  );
}
