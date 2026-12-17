import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { signingContext, signingFile } from '@/lib/agreements/signing-service';
import { signingFailure } from '@/lib/agreements/signing-service';
import { SigningError } from '@/lib/agreements/signing';
import {
  startAgreementSignatureVerification,
  verifyAgreementSignatureCode,
} from '@/lib/agreement-signature-verification';

type Params = { params: Promise<{ id: string }> };

const startSchema = z.object({ hash: z.string().regex(/^sha256:[a-f0-9]{64}$/) });
const verifySchema = startSchema.extend({
  challengeId: z.string().cuid(),
  code: z.string().regex(/^\d{6}$/),
});

export async function POST(request: NextRequest, { params }: Params) {
  const auth = await withAuth(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    const body = await request.json().catch(() => null);
    const isCodeVerification = typeof body?.code === 'string';
    const parsed = (isCodeVerification ? verifySchema : startSchema).safeParse(body);
    if (!parsed.success) throw new SigningError('Enter a valid signing verification request.');
    const ctx = await signingContext(id, auth.user);
    if (!ctx.canSign || ctx.index < 0) throw new SigningError('This agreement is not awaiting your signature.', 409);
    const file = await signingFile(ctx);
    if (parsed.data.hash !== file.currentHash) throw new SigningError('This version changed. Refresh and review the updated PDF.', 409);
    const requestMeta = {
      ipAddress: request.headers.get('x-real-ip')?.slice(0, 80) ?? null,
      userAgent: request.headers.get('user-agent')?.slice(0, 500) ?? null,
    };
    if (isCodeVerification) {
      const data = verifySchema.parse(body);
      return NextResponse.json({
        success: true,
        data: await verifyAgreementSignatureCode({
          agreementId: id,
          signerId: auth.user.id,
          challengeId: data.challengeId,
          documentHash: file.currentHash,
          code: data.code,
          ...requestMeta,
        }),
      });
    }
    return NextResponse.json({
      success: true,
      data: await startAgreementSignatureVerification({
        agreementId: id,
        signerId: auth.user.id,
        documentHash: file.currentHash,
        ...requestMeta,
      }),
    });
  } catch (error) {
    return signingFailure(error);
  }
}
