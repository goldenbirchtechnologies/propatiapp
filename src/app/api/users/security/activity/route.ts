import { NextRequest, NextResponse } from 'next/server';
import type { Prisma } from '@prisma/client';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { SECURITY_EVENT_TYPES } from '@/lib/mfa/security-events';

function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store, private' } });
}

export async function GET(request: NextRequest) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;
  const params = request.nextUrl.searchParams;
  const page = Math.max(1, Math.min(1000, Number(params.get('page')) || 1));
  const limit = Math.max(1, Math.min(50, Number(params.get('limit')) || 20));
  const eventType = params.get('type');
  const status = params.get('status');
  const fromParam = params.get('from');
  const toParam = params.get('to');

  if (eventType && !(SECURITY_EVENT_TYPES as readonly string[]).includes(eventType)) {
    return json({ success: false, error: 'Choose a supported event filter.' }, 400);
  }
  if (status && !['success', 'failed'].includes(status)) return json({ success: false, error: 'Choose a supported status filter.' }, 400);

  const from = fromParam ? new Date(fromParam) : null;
  const to = toParam ? new Date(toParam) : null;
  if ((from && Number.isNaN(from.getTime())) || (to && Number.isNaN(to.getTime())) || (from && to && from > to)) {
    return json({ success: false, error: 'Choose a valid date range.' }, 400);
  }
  if (to && toParam && /^\d{4}-\d{2}-\d{2}$/.test(toParam)) to.setUTCHours(23, 59, 59, 999);

  const where: Prisma.UserSecurityEventWhereInput = { userId: user.id };
  if (eventType) where.eventType = eventType;
  if (status) where.status = status;
  if (from || to) where.createdAt = { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) };

  try {
    const [events, total] = await Promise.all([
      prisma.userSecurityEvent.findMany({
        where,
        select: { id: true, eventType: true, status: true, userAgent: true, metadata: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.userSecurityEvent.count({ where }),
    ]);
    return json({ success: true, data: events, pagination: { page, limit, total, hasNext: page * limit < total } });
  } catch (error) {
    console.error('Security activity lookup failed:', error);
    return json({ success: false, error: 'Security activity is unavailable right now.' }, 503);
  }
}
