import { cookies } from 'next/headers';
import { getCurrentUserId } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { languageCookie, resolveLanguage } from './config';

// next-intl memoizes its request config. Never share account preferences across requests.
export async function readPreferences() {
  const visitor = (await cookies()).get(languageCookie)?.value;
  try {
    const clerkId = await getCurrentUserId();
    if (clerkId) {
      const profile = await prisma.user.findUnique({where: {clerkId}, select: {preferredLanguage: true, timeZone: true}});
      return {locale: resolveLanguage(profile?.preferredLanguage, visitor), timeZone: profile?.timeZone || 'Africa/Lagos'};
    }
  } catch {
    console.warn('[i18n] Profile language temporarily unavailable');
  }
  return {locale: resolveLanguage(undefined, visitor), timeZone: 'Africa/Lagos'};
}
