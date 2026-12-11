import { NextRequest, NextResponse } from 'next/server';
import { auth, clerkClient } from '@clerk/nextjs/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { recordSecurityEvent } from '@/lib/mfa/security-events';
import { MFA_SESSION_COOKIE, isSecureCookie } from '@/lib/mfa/session';

function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store, private' } });
}

function maskIp(ip?: string | null) {
  if (!ip) return null;
  if (ip.includes(':')) return `${ip.split(':').slice(0, 3).join(':')}:…`;
  const parts = ip.split('.');
  return parts.length === 4 ? `${parts[0]}.${parts[1]}.*.*` : null;
}

type ClerkSessionSnapshot = {
  id: string;
  status: string;
  latestActivity?: {
    deviceType?: string | null;
    isMobile?: boolean | null;
    browserName?: string | null;
    browserVersion?: string | null;
    city?: string | null;
    country?: string | null;
    ipAddress?: string | null;
  } | null;
  createdAt?: Date | string | number | null;
  lastActiveAt?: Date | string | number | null;
};

function isoDate(value: Date | string | number | null | undefined) {
  if (value == null) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function serializeSession(session: ClerkSessionSnapshot, currentSessionId: string | null) {
  const activity = session.latestActivity;
  return {
    id: session.id,
    current: session.id === currentSessionId,
    deviceType: activity?.deviceType || (activity?.isMobile ? 'Mobile device' : null),
    browser: activity?.browserName ? `${activity.browserName}${activity.browserVersion ? ` ${activity.browserVersion}` : ''}` : null,
    location: [activity?.city, activity?.country].filter(Boolean).join(', ') || null,
    ipAddress: maskIp(activity?.ipAddress),
    createdAt: isoDate(session.createdAt),
    lastActiveAt: isoDate(session.lastActiveAt),
    status: session.status,
  };
}

export async function GET(request: NextRequest) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const [{ sessionId }, client] = await Promise.all([auth(), clerkClient()]);
    const result = await client.sessions.getSessionList({ userId: user.clerkId, status: 'active', limit: 500 });
    return json({
      success: true,
      data: result.data.map((session) => serializeSession(session, sessionId ?? null)),
    });
  } catch (error) {
    console.error('Session list lookup failed:', error);
    return json({ success: false, error: 'Active sessions are unavailable right now.' }, 503);
  }
}

const revokeSchema = z.union([
  z.object({ sessionId: z.string().min(1).max(128) }),
  z.object({ allOtherSessions: z.literal(true) }),
]);

export async function DELETE(request: NextRequest) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  let body: unknown;
  try { body = await request.json(); } catch { body = null; }
  const parsed = revokeSchema.safeParse(body);
  if (!parsed.success) return json({ success: false, error: 'Choose a session to revoke.' }, 400);

  try {
    const [{ sessionId: currentSessionId }, client] = await Promise.all([auth(), clerkClient()]);

    if ('allOtherSessions' in parsed.data) {
      const list = await client.sessions.getSessionList({ userId: user.clerkId, status: 'active', limit: 500 });
      const others = list.data.filter((session) => session.id !== currentSessionId);
      const results = await Promise.allSettled(others.map((session) => client.sessions.revokeSession(session.id)));
      const revoked = results.filter((result) => result.status === 'fulfilled').length;
      const failed = results.length - revoked;
      if (revoked > 0) await recordSecurityEvent(user.id, request, 'session_revoked', 'success', { count: revoked, scope: 'other_sessions' });
      return json({ success: failed === 0, data: { revoked, failed }, ...(failed ? { error: 'Some sessions could not be revoked. Refresh and try again.' } : {}) }, failed ? 502 : 200);
    }

    const session = await client.sessions.getSession(parsed.data.sessionId);
    if (session.userId !== user.clerkId) return json({ success: false, error: 'That session does not belong to this account.' }, 404);
    if (session.status !== 'active') return json({ success: false, error: 'That session is no longer active.' }, 409);

    const revoked = await client.sessions.revokeSession(session.id);
    if (revoked.status !== 'revoked' && revoked.status !== 'ended') {
      return json({ success: false, error: 'The identity provider did not confirm session revocation.' }, 502);
    }
    await recordSecurityEvent(user.id, request, 'session_revoked', 'success', { scope: session.id === currentSessionId ? 'current_session' : 'single_session' });

    const response = json({ success: true, data: { revoked: true, current: session.id === currentSessionId } });
    if (session.id === currentSessionId) {
      response.cookies.set(MFA_SESSION_COOKIE, '', { httpOnly: true, secure: isSecureCookie(), sameSite: 'strict', path: '/', maxAge: 0 });
    }
    return response;
  } catch (error) {
    console.error('Session revocation failed:', error);
    return json({ success: false, error: 'The session could not be revoked. Try again.' }, 502);
  }
}
