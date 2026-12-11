import { auth } from '@clerk/nextjs/server';
import type { NextResponse } from 'next/server';
import { MFA_SESSION_COOKIE, MFA_SESSION_TTL_SECONDS, createMfaSessionToken, isSecureCookie } from '@/lib/mfa/session';

export async function addMfaSessionProof(response: NextResponse, clerkId: string): Promise<boolean> {
  const session = await auth();
  if (!session.sessionId || session.userId === null) return false;
  if (session.userId !== clerkId) return false;

  response.cookies.set(
    MFA_SESSION_COOKIE,
    createMfaSessionToken(clerkId, session.sessionId),
    {
      httpOnly: true,
      secure: isSecureCookie(),
      sameSite: 'strict',
      path: '/',
      maxAge: MFA_SESSION_TTL_SECONDS,
    }
  );
  return true;
}
