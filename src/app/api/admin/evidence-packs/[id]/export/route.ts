import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { appendEvidenceCustody, getEvidencePackChain, verifyEvidencePack, EvidencePackIntegrityError } from '@/lib/evidence-pack-integrity';

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await withAuth(request, ['admin']);
  if (auth instanceof NextResponse) return auth;
  try {
    const id = (await params).id;
    await appendEvidenceCustody({
      packId: id,
      actorId: auth.user.id,
      action: 'exported',
      ipAddress: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null,
    });
    const pack = await getEvidencePackChain(id);
    const verification = verifyEvidencePack(pack);
    if (!verification.verified) {
      return NextResponse.json({ error: 'Evidence pack integrity verification failed', verification }, { status: 409 });
    }
    const manifest = {
      format: 'propati-evidence-pack-v1',
      exportedAt: new Date().toISOString(),
      pack: { id: pack.id, disputeId: pack.disputeId, status: pack.status, sealHash: pack.sealHash, chainHash: pack.chainHash },
      exhibits: pack.exhibits,
      custodyEntries: [...pack.custodyEntries].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()),
      verification,
    };
    return new NextResponse(JSON.stringify(manifest, null, 2), {
      headers: {
        'Content-Type': 'application/json',
        'Content-Disposition': `attachment; filename="evidence-pack-${pack.id}.json"`,
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    if (error instanceof EvidencePackIntegrityError) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: 'Failed to export evidence pack' }, { status: 500 });
  }
}
