import { NextRequest, NextResponse } from 'next/server';
import { quoteShortletStay } from '@/lib/shortlet-availability';

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const query = request.nextUrl.searchParams;
  const quote = await quoteShortletStay(id, query.get('checkIn') || '', query.get('checkOut') || '', Number(query.get('guests') || 1), undefined, query.get('unitId') || undefined);
  return quote.ok ? NextResponse.json(quote) : NextResponse.json(quote, { status: 409 });
}
