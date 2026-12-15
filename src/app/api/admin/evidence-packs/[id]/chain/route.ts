import { NextRequest, NextResponse } from 'next/server';
import { withAuth, errorResponse, successResponse } from '@/lib/api-auth';
import { getEvidencePackChain, verifyEvidencePack, EvidencePackIntegrityError } from '@/lib/evidence-pack-integrity';

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await withAuth(request, ['admin']);
  if (auth instanceof NextResponse) return auth;
  try {
    const pack = await getEvidencePackChain((await params).id);
    return successResponse({
      pack: { id: pack.id, status: pack.status, sealHash: pack.sealHash, chainHash: pack.chainHash },
      exhibits: pack.exhibits,
      custodyEntries: [...pack.custodyEntries].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()),
      verification: verifyEvidencePack(pack),
    });
  } catch (error) {
    if (error instanceof EvidencePackIntegrityError) return errorResponse(error.message, error.status);
    return errorResponse('Failed to read evidence chain', 500);
  }
}
