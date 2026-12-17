import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { EscrowReleaseError, releaseEscrow } from '@/lib/escrow-release';

const releaseSchema = z.object({
  releaseTo: z.enum(['payee', 'split']),
}).strict();

export async function handleCanonicalEscrowRelease(
  request: NextRequest,
  transactionId: string,
  bodyOverride?: unknown,
) {
  const authResult = await withAuth(request, ['admin', 'agent', 'landlord']);
  if (authResult instanceof NextResponse) return authResult;

  try {
    const body = bodyOverride ?? await request.json();
    const { releaseTo } = releaseSchema.parse(body);
    const result = await releaseEscrow(transactionId, authResult.user, releaseTo);
    return NextResponse.json({ success: true, data: result }, { status: 202 });
  } catch (error) {
    if (error instanceof EscrowReleaseError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Only releaseTo=payee or releaseTo=split is accepted. The amount is determined by the escrow ledger.' }, { status: 400 });
    }
    console.error('[payments/release] escrow release failed:', error);
    return NextResponse.json({ error: 'The escrow release could not be started.' }, { status: 500 });
  }
}
