import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { recordSecurityEvent } from '@/lib/mfa/security-events';
import { hashTrustedDeviceToken, isSecureCookie, TRUSTED_DEVICE_COOKIE } from '@/lib/mfa/session';

function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store, private' } });
}

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, { params }: RouteContext) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;
  const { id } = await params;

  let body: unknown;
  try { body = await request.json(); } catch { body = null; }
  const parsed = z.object({ name: z.string().trim().min(2).max(120) }).safeParse(body);
  if (!parsed.success) return json({ success: false, error: 'Enter a device name between 2 and 120 characters.' }, 400);

  try {
    const changed = await prisma.userTrustedDevice.updateMany({
      where: { id, userId: user.id, expiresAt: { gt: new Date() } },
      data: { name: parsed.data.name },
    });
    if (changed.count !== 1) return json({ success: false, error: 'That trusted device was not found.' }, 404);
    return json({ success: true, data: { updated: true } });
  } catch (error) {
    console.error('Trusted device rename failed:', error);
    return json({ success: false, error: 'The device name could not be saved. Try again.' }, 500);
  }
}

export async function DELETE(request: NextRequest, { params }: RouteContext) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;
  const { id } = await params;

  try {
    const currentToken = request.cookies.get(TRUSTED_DEVICE_COOKIE)?.value;
    const currentHash = currentToken ? hashTrustedDeviceToken(currentToken) : null;
    const device = await prisma.userTrustedDevice.findFirst({ where: { id, userId: user.id }, select: { id: true, tokenHash: true } });
    if (!device) return json({ success: false, error: 'That trusted device was not found.' }, 404);
    await prisma.userTrustedDevice.delete({ where: { id: device.id } });
    await recordSecurityEvent(user.id, request, 'trusted_device_removed', 'success', { scope: 'single' });

    const response = json({ success: true, data: { revoked: true, current: device.tokenHash === currentHash } });
    if (device.tokenHash === currentHash) {
      response.cookies.set(TRUSTED_DEVICE_COOKIE, '', { httpOnly: true, secure: isSecureCookie(), sameSite: 'strict', path: '/', maxAge: 0 });
    }
    return response;
  } catch (error) {
    console.error('Trusted device removal failed:', error);
    return json({ success: false, error: 'The trusted device could not be removed. Try again.' }, 500);
  }
}
