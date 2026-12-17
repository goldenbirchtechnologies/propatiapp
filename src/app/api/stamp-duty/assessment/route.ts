import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { signingFailure } from '@/lib/agreements/signing-service';
import { dutyQuote, recordAssessment } from '@/lib/stamp-duty-service';

const schema = z.object({
  agreementId: z.string().min(1),
  assessmentReference: z.string().trim().min(3).max(80),
  rrr: z.string().trim().optional(),
});

export async function POST(request: NextRequest) {
  const auth = await withAuth(request);
  if (auth instanceof NextResponse) return auth;
  try {
    const body = schema.parse(await request.json());
    await recordAssessment(body.agreementId, auth.user, body.assessmentReference, body.rrr || null);
    return NextResponse.json({ success: true, data: await dutyQuote(body.agreementId, auth.user) }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    return signingFailure(error);
  }
}
