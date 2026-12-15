import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';

export async function POST(request: NextRequest) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const body = await request.json();
    const subscription = body?.subscription;
    if (![subscription?.endpoint, subscription?.keys?.p256dh, subscription?.keys?.auth].every(value => typeof value === 'string' && value.length > 0)) {
      return NextResponse.json({ error: 'Invalid push subscription' }, { status: 400 });
    }

    await prisma.user.update({
      where: { id: user.id },
      data: {
        pushSubscription: {
          endpoint: subscription.endpoint,
          expirationTime: subscription.expirationTime ?? null,
          keys: { p256dh: subscription.keys.p256dh, auth: subscription.keys.auth },
        },
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Push subscription error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
