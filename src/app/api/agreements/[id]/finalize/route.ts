import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { finalizeAgreement } from '@/lib/agreement-integrity';
import { signingContext } from '@/lib/agreements/signing-service';

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await withAuth(request, ['admin', 'landlord', 'agent', 'estate_manager']);
  if (auth instanceof NextResponse) return auth;
  try {
    const id = (await params).id;
    if (auth.user.role !== 'admin') {
      const context = await signingContext(id, auth.user);
      if (![context.a.landlordId, context.a.tenantId, context.a.agentId].includes(auth.user.id)) {
        return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
      }
    }
    const result = await finalizeAgreement(id, auth.user.id);
    return NextResponse.json({ success: true, data: result });
  } catch (error) {
    const code = error instanceof Error ? error.message : '';
    const status = code === 'AGREEMENT_NOT_FOUND' ? 404 : code === 'AGREEMENT_ALREADY_LOCKED' || code === 'AGREEMENT_LOCK_CONFLICT' ? 409 : 422;
    return NextResponse.json({ error: code === 'AGREEMENT_NOT_READY' ? 'Agreement must be fully signed before finalization.' : code === 'SIGNING_FILE_TAMPERED' ? 'Signing file integrity check failed.' : 'Agreement could not be finalized.' }, { status });
  }
}
