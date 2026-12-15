import { NextRequest, NextResponse } from 'next/server';
import { withAuth, errorResponse, successResponse } from '@/lib/api-auth';
import { sealEvidencePack, EvidencePackIntegrityError } from '@/lib/evidence-pack-integrity';

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await withAuth(request, ['admin']);
  if (auth instanceof NextResponse) return auth;
  try {
    const pack = await sealEvidencePack({
      packId: (await params).id,
      actorId: auth.user.id,
      ipAddress: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null,
    });
    return successResponse(pack, 'Evidence pack sealed');
  } catch (error) {
    if (error instanceof EvidencePackIntegrityError) return errorResponse(error.message, error.status);
    return errorResponse('Failed to seal evidence pack', 500);
  }
}
