import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { recordSecurityEvent } from '@/lib/mfa/security-events';
import { hashTrustedDeviceToken, isSecureCookie, TRUSTED_DEVICE_COOKIE } from '@/lib/mfa/session';

function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store, private' } });
}

export async function GET(request: NextRequest) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const token = request.cookies.get(TRUSTED_DEVICE_COOKIE)?.value;
    const currentHash = token ? hashTrustedDeviceToken(token) : null;
    const devices = await prisma.userTrustedDevice.findMany({
      where: { userId: user.id, expiresAt: { gt: new Date() } },
      select: { id: true, name: true, userAgent: true, createdAt: true, lastUsedAt: true, expiresAt: true, tokenHash: true },
      orderBy: { lastUsedAt: 'desc' },
    });
    return json({
      success: true,
      data: devices.map(({ tokenHash, ...device }) => ({ ...device, current: tokenHash === currentHash })),
    });
  } catch (error) {
    console.error('Trusted device lookup failed:', error);
    return json({ success: false, error: 'Trusted devices are unavailable right now.' }, 503);
  }
}

export async function DELETE(request: NextRequest) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const deleted = await prisma.userTrustedDevice.deleteMany({ where: { userId: user.id } });
    await recordSecurityEvent(user.id, request, 'trusted_device_removed', 'success', { count: deleted.count, scope: 'all' });
    const response = json({ success: true, data: { revoked: deleted.count } });
    response.cookies.set(TRUSTED_DEVICE_COOKIE, '', { httpOnly: true, secure: isSecureCookie(), sameSite: 'strict', path: '/', maxAge: 0 });
    return response;
  } catch (error) {
    console.error('Trusted device removal failed:', error);
    return json({ success: false, error: 'Trusted devices could not be revoked. Try again.' }, 500);
  }
}
