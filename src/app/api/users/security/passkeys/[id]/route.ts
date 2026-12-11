import { NextRequest, NextResponse } from 'next/server';
import { clerkClient } from '@clerk/nextjs/server';
import { withAuth } from '@/lib/api-auth';
import { recordSecurityEvent } from '@/lib/mfa/security-events';

function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store, private' } });
}

type RouteContext = { params: Promise<{ id: string }> };

export async function DELETE(request: NextRequest, { params }: RouteContext) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;
  const { id } = await params;

  try {
    const client = await clerkClient();
    const clerkUser = await client.users.getUser(user.clerkId);
    const rawPasskeys = (clerkUser.raw as unknown as { passkeys?: Array<{ id: string }> } | null)?.passkeys ?? [];
    if (!rawPasskeys.some((passkey) => passkey.id === id)) {
      return json({ success: false, error: 'That passkey is not registered to this account.' }, 404);
    }

    await client.users.deleteUserPasskey({ userId: user.clerkId, passkeyIdentificationId: id });
    await recordSecurityEvent(user.id, request, 'passkey_removed');
    return json({ success: true, data: { removed: true } });
  } catch (error) {
    console.error('Passkey removal failed:', error);
    return json({ success: false, error: 'The passkey could not be removed. Try again.' }, 502);
  }
}
