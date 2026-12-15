import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { verifyAgreementIntegrity } from '@/lib/agreement-integrity';

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await withAuth(request);
  if (auth instanceof NextResponse) return auth;
  const result = await verifyAgreementIntegrity((await params).id);
  if (!result.verified && result.reason === 'Agreement not found') return NextResponse.json(result, { status: 404 });
  return NextResponse.json(result, { status: result.verified ? 200 : 409, headers: { 'Cache-Control': 'private, no-store' } });
}
