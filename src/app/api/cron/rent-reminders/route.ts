import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { sendRentDueReminders, updateOverdueRentEntries } from '@/lib/rent-schedule';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function isAuthorized(request: NextRequest) {
  const configured = process.env.CRON_SECRET;
  if (!configured) return false;
  const bearer = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  const querySecret = request.nextUrl.searchParams.get('secret');
  return [bearer, querySecret].some((candidate) => {
    if (!candidate) return false;
    const left = Buffer.from(candidate);
    const right = Buffer.from(configured);
    return left.length === right.length && crypto.timingSafeEqual(left, right);
  });
}

export async function GET(request: NextRequest) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const overdue = await updateOverdueRentEntries();
    const reminders = await sendRentDueReminders();
    return NextResponse.json({ success: true, overdue, reminders });
  } catch (error) {
    console.error('[cron/rent-reminders] failed:', error);
    return NextResponse.json(
      { success: false, error: 'Rent reminders could not be processed.' },
      { status: 500 },
    );
  }
}
