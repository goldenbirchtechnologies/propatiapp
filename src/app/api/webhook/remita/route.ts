import { createHash, timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { paymentMode } from '@/lib/stamp-duty';
import { settleDuty } from '@/lib/stamp-duty-service';
import { signingFailure } from '@/lib/agreements/signing-service';

export async function POST(request: NextRequest) {
  const mode = paymentMode();
  if (mode !== 'demo' && mode !== 'live')
    return NextResponse.json({ error: 'Webhook disabled' }, { status: 503 });
  const raw = await request.text();
  const signature = request.headers.get('x-remita-signature') || '';
  const digest = createHash('sha512')
    .update(raw + process.env.REMITA_API_KEY)
    .digest();
  if (
    !/^[a-f0-9]{128}$/i.test(signature) ||
    !timingSafeEqual(digest, Buffer.from(signature, 'hex'))
  )
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
  let event;
  try {
    event = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });
  }
  const rrr = String(event?.data?.rrr ?? event?.data?.RRR ?? event?.rrr ?? event?.RRR ?? '');
  if (!/^\d{12}$/.test(rrr)) return NextResponse.json({ error: 'Missing RRR' }, { status: 400 });
  try {
    await settleDuty(rrr);
    return NextResponse.json({ received: true });
  } catch (error) {
    return signingFailure(error);
  }
}
