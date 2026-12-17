import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { handleCanonicalEscrowRelease } from '@/lib/escrow-release-handler';

/**
 * Compatibility alias for the old endpoint. It intentionally accepts no
 * amount or caller-supplied bank details; the canonical route uses the
 * verified payout account and the immutable escrow amount.
 */
const aliasSchema = z.object({
  transferType: z.enum(['payee_only', 'split']).default('payee_only'),
}).strict();

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  try {
    const body = await request.json();
    const parsed = aliasSchema.parse(body);
    return await handleCanonicalEscrowRelease(request, id, { releaseTo: parsed.transferType === 'split' ? 'split' : 'payee' });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'This endpoint no longer accepts release amounts or caller-supplied bank details. Use the verified payout account and escrow ledger amount.' }, { status: 400 });
    }
    return NextResponse.json({ error: 'Invalid release request.' }, { status: 400 });
  }
}
