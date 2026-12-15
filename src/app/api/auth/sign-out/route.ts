import { auth, clerkClient } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';

export async function GET(request: Request) {
  try {
    const { sessionId } = await auth();
    if (sessionId) {
      const client = await clerkClient();
      await client.sessions.revokeSession(sessionId);
    }
  } catch {
    // Always clear browser cookies, even when Clerk cannot revoke the session.
    console.error('Unable to revoke the current Clerk session during sign-out.');
  }
  const url = new URL('/', request.url);
  const res = NextResponse.redirect(url, 303);
  res.cookies.delete('bypass_role');
  res.cookies.set('bypass_role', '', { path: '/', maxAge: 0 });
  // Let Clerk's Set-Cookie clear __session as well; also proactively expire known cookies
  res.cookies.delete('__session');
  res.cookies.delete('__client_uat');
  res.cookies.set('__session', '', { path: '/', maxAge: 0 });
  res.cookies.set('__client_uat', '', { path: '/', maxAge: 0 });
  return res;
}

export async function POST(request: Request) {
  return GET(request);
}
