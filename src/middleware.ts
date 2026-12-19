import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server';
import { NextResponse, type NextRequest, type NextFetchEvent } from 'next/server';
import {
  isAuthBypassEnabled,
  isValidBypassRole,
} from '@/lib/auth-bypass-config';
import { prisma } from '@/lib/prisma';
import { PORTALS } from '@/lib/portal-registry';
import { isTenantMfaRequired } from '@/lib/mfa/policy';
import { hashTrustedDeviceToken, MFA_SESSION_COOKIE, TRUSTED_DEVICE_COOKIE, verifyMfaSessionToken } from '@/lib/mfa/session';

const isPublic = createRouteMatcher([
  '/',
  PORTALS.homes.entryPath,
  PORTALS.rentals.entryPath,
  PORTALS.partners.entryPath,
  '/partners/(.*)',
  '/pricing',
  '/properties(.*)',
  '/listing(.*)',
  '/listings(.*)',
  '/api/listings(.*)',
  '/api/webhook(.*)',
  '/api/cron/subscriptions',
  '/sign-in(.*)',
  '/sign-up(.*)',
  '/login(.*)',
  '/onboarding(.*)',
  '/api/health',
  '/about-us(.*)',
  '/contact-us(.*)',
  '/careers(.*)',
  '/press(.*)',
  '/compare(.*)',
  '/verification(.*)',
  '/agreements(.*)',
  '/how-it-works(.*)',
  '/mortgage-calculator(.*)',
  '/api/contact(.*)',
  '/api/public(.*)',
  '/api/stamp-duty/verify/(.*)',
]);

const isClerkConfigured =
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY &&
  !['pk_test_your_key_here', 'pk_test_placeholder'].includes(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) &&
  process.env.CLERK_SECRET_KEY;

function isMfaSetupPath(pathname: string) {
  return pathname === '/dashboard/tenant/settings/mfa' || pathname.startsWith('/dashboard/tenant/settings/mfa/');
}

function isMfaChallengePath(pathname: string) {
  return pathname === '/dashboard/tenant/security-check';
}

function isMfaStatusApi(request: NextRequest) {
  return request.nextUrl.pathname === '/api/users/mfa' && request.method === 'GET';
}

function isMfaChallengeApi(pathname: string) {
  return pathname === '/api/users/mfa/challenge';
}

function isMfaInitialSetupApi(request: NextRequest) {
  return request.method === 'POST'
    && (request.nextUrl.pathname === '/api/users/mfa/setup' || request.nextUrl.pathname === '/api/users/mfa/verify');
}

async function applyTenantMfaGate(auth: () => Promise<{ userId: string | null; sessionId: string | null }>, req: NextRequest) {
  if (
    isPublic(req)
    || isMfaChallengePath(req.nextUrl.pathname)
    || isMfaChallengeApi(req.nextUrl.pathname)
    || isMfaStatusApi(req)
    || req.nextUrl.pathname === '/api/auth/sign-out'
  ) {
    return NextResponse.next();
  }

  const { userId, sessionId } = await auth();
  if (!userId) return NextResponse.next();

  try {
    const user = await prisma.user.findUnique({
      where: { clerkId: userId },
      select: { id: true, role: true, mfa: { select: { status: true, totpVerified: true } } },
    });
    if (!user || user.role !== 'tenant') return NextResponse.next();

    const required = isTenantMfaRequired();
    const enabled = Boolean(user.mfa?.status === 'active' && user.mfa.totpVerified);
    const setupPath = isMfaSetupPath(req.nextUrl.pathname);
    const initialSetupApi = isMfaInitialSetupApi(req);
    const isApiRequest = req.nextUrl.pathname.startsWith('/api/');

    if (!enabled && !required) return NextResponse.next();
    if (!enabled && required) {
      if (setupPath || initialSetupApi) return NextResponse.next();
      if (isApiRequest) {
        return NextResponse.json({ success: false, code: 'MFA_SETUP_REQUIRED', error: 'Set up multi-factor authentication to continue.' }, { status: 403, headers: { 'Cache-Control': 'no-store' } });
      }
      const target = new URL('/dashboard/tenant/settings/mfa', req.url);
      target.searchParams.set('required', '1');
      return NextResponse.redirect(target);
    }

    const sessionProof = verifyMfaSessionToken(req.cookies.get(MFA_SESSION_COOKIE)?.value, userId, sessionId);
    if (sessionProof) return NextResponse.next();

    const trustedToken = req.cookies.get(TRUSTED_DEVICE_COOKIE)?.value;
    if (trustedToken) {
      const device = await prisma.userTrustedDevice.findFirst({
        where: { userId: user.id, tokenHash: hashTrustedDeviceToken(trustedToken), expiresAt: { gt: new Date() } },
        select: { id: true, lastUsedAt: true },
      });
      if (device) {
        if (Date.now() - device.lastUsedAt.getTime() > 30 * 60 * 1000) {
          await prisma.userTrustedDevice.updateMany({ where: { id: device.id, userId: user.id }, data: { lastUsedAt: new Date() } });
        }
        return NextResponse.next();
      }
    }

    if (isApiRequest) {
      return NextResponse.json({ success: false, code: 'MFA_REQUIRED', error: 'Verify your identity to continue.' }, { status: 401, headers: { 'Cache-Control': 'no-store' } });
    }
    const target = new URL('/dashboard/tenant/security-check', req.url);
    target.searchParams.set('next', `${req.nextUrl.pathname}${req.nextUrl.search}`);
    return NextResponse.redirect(target);
  } catch (error) {
    console.error('Tenant MFA gate failed:', error);
    return new NextResponse('Security checks are temporarily unavailable. Please try again.', {
      status: 503,
      headers: { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
}

export async function middleware(req: NextRequest, event: NextFetchEvent) {
  const reqUrl = req.nextUrl;

  // Redirect legacy /login to the actual sign-in route.
  if (reqUrl.pathname === '/login' || reqUrl.pathname.startsWith('/login/')) {
    const signIn = new URL('/sign-in', req.url);
    signIn.search = reqUrl.search;
    return NextResponse.redirect(signIn);
  }

  // Dev bypass (AUTH_BYPASS=*** /?as=<role> pins the bypass role via
  // cookie so role-gated dashboards (/dashboard/<role>) render on the
  // very first request. Note: clerkMiddleware still runs below in bypass
  // mode — pages that fall through to auth() need its context.
  if (isAuthBypassEnabled()) {
    const asRole = reqUrl.searchParams.get('as');
    const normalizedRole = asRole?.replace(/-/g, '_');
    if (isValidBypassRole(normalizedRole)) {
      const cleanUrl = reqUrl.clone();
      cleanUrl.searchParams.delete('as');
      const resp = NextResponse.redirect(cleanUrl);
      resp.cookies.set('bypass_role', normalizedRole, {
        path: '/',
        httpOnly: false,
        sameSite: 'lax',
        maxAge: 60 * 60 * 24 * 30,
      });
      return resp;
    }
    // Clerk may be configured (real test keys) while the dev bypass is on —
    // clerkMiddleware would still redirect signed-out users to /sign-in
    // ("dev-browser-missing"), which pre-empts the page-level bypass entirely.
    // Skip it: pages resolve the dev user via getCurrentUser /
    // resolveAuthUserId, both of which are bypass-aware.
    const resp = NextResponse.next();
    if (
      reqUrl.pathname.startsWith('/dashboard') ||
      reqUrl.pathname.startsWith('/admin') ||
      reqUrl.pathname.startsWith('/verification')
    ) {
      resp.headers.set('Cache-Control', 'no-store');
    }
    return resp;
  }

  if (!isClerkConfigured) {
    if (isPublic(req)) return NextResponse.next();
    // Only the public directory and listing comparison reads work without Clerk.
    // Saving, sharing, enquiries and account actions retain their own guards.
    if (req.method === 'GET' && (
      reqUrl.pathname === '/find-agent' ||
      /^\/agents\/[\w-]+$/.test(reqUrl.pathname) ||
      reqUrl.pathname === '/api/comparison'
    )) return NextResponse.next();
    if (isAuthBypassEnabled()) return NextResponse.next();
    return NextResponse.redirect(new URL('/sign-in', req.url));
  }

  try {
    const clerkHandler = clerkMiddleware(async (auth, request) => applyTenantMfaGate(async () => {
      const session = await auth();
      return { userId: session.userId, sessionId: session.sessionId };
    }, request));
    const maybeResponse = await clerkHandler(req, event);
    const response = (maybeResponse ?? new Response(null, { status: 200 })) as Response;

    if (
      (reqUrl.pathname.startsWith('/dashboard') || reqUrl.pathname.startsWith('/admin') || reqUrl.pathname.startsWith('/verification')) &&
      response.status === 200
    ) {
      response.headers.set('Cache-Control', 'no-store');
    }

    return response;
  } catch (error) {
    console.error('Clerk middleware failed:', error);
    if (isPublic(req)) {
      return NextResponse.next();
    }
    if (isAuthBypassEnabled()) {
      return NextResponse.next();
    }
    return NextResponse.redirect(new URL('/sign-in', req.url));
  }
}

export const config = {
  runtime: 'nodejs',
  matcher: [
    '/((?!.+\\.[\\w]+$|_next).*)',
    '/',
    '/(api|trpc)(.*)',
  ],
};
