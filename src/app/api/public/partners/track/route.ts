import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { trackingSchema } from '@/lib/partners';
import { authRateLimiter, withRateLimit } from '@/lib/rate-limit';

export async function POST(request: Request) {
  const rate = await withRateLimit(request, authRateLimiter);
  if (!rate.success) return NextResponse.json({ error: 'RATE_LIMIT' }, { status: 429 });

  const result = trackingSchema.safeParse(await request.json().catch(() => null));
  if (!result.success) return NextResponse.json({ error: 'INVALID_REQUEST' }, { status: 400 });

  try {
    const receipt = await prisma.partnerRequest.findUnique({
      where: result.data, select: { reference: true, status: true, updatedAt: true },
    });
    if (!receipt) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
    return NextResponse.json(receipt, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch {
    return NextResponse.json({ error: 'UNAVAILABLE' }, { status: 503 });
  }
}
