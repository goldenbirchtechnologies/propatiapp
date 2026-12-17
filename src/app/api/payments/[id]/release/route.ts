import { NextRequest } from 'next/server';
import { handleCanonicalEscrowRelease } from '@/lib/escrow-release-handler';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  return handleCanonicalEscrowRelease(request, id);
}
