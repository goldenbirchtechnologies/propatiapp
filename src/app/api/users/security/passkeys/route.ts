import { NextRequest, NextResponse } from 'next/server';
import { clerkClient } from '@clerk/nextjs/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { recordSecurityEvent } from '@/lib/mfa/security-events';

function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store, private' } });
}

export async function POST(request: NextRequest) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  let body: unknown;
  try { body = await request.json(); } catch { body = null; }
  const parsed = z.object({ passkeyId: z.string().min(1).max(128) }).safeParse(body);
  if (!parsed.success) return json({ success: false, error: 'Passkey registration could not be confirmed.' }, 400);

  try {
    const client = await clerkClient();
    const clerkUser = await client.users.getUser(user.clerkId);
    const rawPasskeys = (clerkUser.raw as unknown as { passkeys?: Array<{ id: string }> } | null)?.passkeys ?? [];
    if (!rawPasskeys.some((passkey) => passkey.id === parsed.data.passkeyId)) {
      return json({ success: false, error: 'That passkey is not registered to this account.' }, 404);
    }
    await recordSecurityEvent(user.id, request, 'passkey_added');
    return json({ success: true, data: { recorded: true } });
  } catch (error) {
    console.error('Passkey registration event could not be recorded:', error);
    return json({ success: false, error: 'The passkey is registered, but its activity could not be recorded.' }, 503);
  }
}
