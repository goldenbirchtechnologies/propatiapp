'use server';

import { cookies } from 'next/headers';
import { getCurrentUserId } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { cookieOptions, isLanguage, languageCookie } from './config';

export async function saveLanguage(language: string) {
  if (!isLanguage(language)) return false;
  const clerkId = await getCurrentUserId();
  if (clerkId) {
    const saved = await prisma.user.updateMany({
      where: {clerkId, isActive: true, isBanned: false},
      data: {preferredLanguage: language},
    });
    if (saved.count !== 1) return false;
  }
  // Setting a cookie in a server action also refreshes the current RSC tree.
  (await cookies()).set(languageCookie, language, cookieOptions);
  return true;
}
