import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth, errorResponse, successResponse } from '@/lib/api-auth';
import { revokeEvidencePack, EvidencePackIntegrityError } from '@/lib/evidence-pack-integrity';

const schema = z.object({ reason: z.string().trim().min(10).max(2000) });

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await withAuth(request, ['admin']);
  if (auth instanceof NextResponse) return auth;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return errorResponse('A revocation reason of at least 10 characters is required.', 400);
  try {
    const pack = await revokeEvidencePack({
      packId: (await params).id,
      actorId: auth.user.id,
      reason: parsed.data.reason,
      ipAddress: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null,
    });
    return successResponse(pack, 'Evidence pack revoked');
  } catch (error) {
    if (error instanceof EvidencePackIntegrityError) return errorResponse(error.message, error.status);
    return errorResponse('Failed to revoke evidence pack', 500);
  }
}
