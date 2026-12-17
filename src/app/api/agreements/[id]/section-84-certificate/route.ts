import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { signingFailure, signingContext } from '@/lib/agreements/signing-service';
import { getOrCreateEvidenceCertificate } from '@/lib/agreement-evidence-certificate';
import { appendAgreementAuditEvent } from '@/lib/agreement-audit';
import { prisma } from '@/lib/prisma';

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await withAuth(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    await signingContext(id, auth.user);
    const certificate = await getOrCreateEvidenceCertificate(id, auth.user.id);
    await appendAgreementAuditEvent(prisma, {
      agreementId: id,
      actorId: auth.user.id,
      action: 'section_84_certificate_exported',
      payload: { certificateNumber: certificate.certificateNumber, certificateHash: certificate.certificateHash },
      ipAddress: request.headers.get('x-real-ip')?.slice(0, 80) ?? null,
      userAgent: request.headers.get('user-agent')?.slice(0, 500) ?? null,
    });
    return new NextResponse(new Uint8Array(certificate.certificate), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${certificate.certificateNumber}.pdf"`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
        'X-Propati-Certificate-Number': certificate.certificateNumber,
        'X-Propati-Certificate-Hash': certificate.certificateHash,
      },
    });
  } catch (error) {
    return signingFailure(error);
  }
}
