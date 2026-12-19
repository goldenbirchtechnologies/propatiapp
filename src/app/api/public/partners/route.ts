import { randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requestSchema } from '@/lib/partners';
import { schedulePartnerEmails } from '@/lib/partner-email';
import { authRateLimiter, withRateLimit } from '@/lib/rate-limit';

const select = { reference: true, status: true, updatedAt: true };
const headers = { 'Cache-Control': 'private, no-store' };

export async function POST(request: Request) {
  const rate = await withRateLimit(request, authRateLimiter);
  if (!rate.success) return NextResponse.json({ error: 'RATE_LIMIT' }, { status: 429 });

  const result = requestSchema.safeParse(await request.json().catch(() => null));
  if (!result.success) return NextResponse.json({ error: 'INVALID_REQUEST' }, { status: 400 });

  const data = result.data;
  const reference = 'PB-' + randomBytes(8).toString('hex').toUpperCase();
  try {
    // A retry after a lost response must not insert a second request or overwrite the first.
    const { receipt, email } = await prisma.$transaction(async tx => {
      const inserted = await tx.partnerRequest.createMany({
        data: [{ ...data, reference }], skipDuplicates: true,
      });
      const receipt = await tx.partnerRequest.findFirst({ where: data, select });
      const email = inserted.count ? await tx.partnerEmail.create({
        data: { reference, status: 'received', confirmation: true }, select: { id: true },
      }) : null;
      return { receipt, email };
    });
    if (!receipt) return NextResponse.json({ error: 'CONFLICT' }, { status: 409 });
    if (email) schedulePartnerEmails(email.id);
    return NextResponse.json(receipt, { status: email ? 201 : 200, headers });
  } catch {
    return NextResponse.json({ error: 'UNAVAILABLE' }, { status: 503 });
  }
}
