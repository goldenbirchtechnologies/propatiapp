import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { loadTenantFinance } from '@/lib/tenant-payments-server';
import { buildStatementPDF } from '@/lib/finance-pdf';
import { z } from 'zod';

export async function GET(request: NextRequest) {
  const auth = await withAuth(request, ['tenant']);
  if (auth instanceof NextResponse) return auth;
  const parsed = z
    .object({
      month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
      currency: z
        .string()
        .regex(/^[A-Z]{3}$/)
        .default('NGN'),
      property: z.string().max(100).default(''),
    })
    .safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success)
    return NextResponse.json({ error: 'Choose a valid statement period.' }, { status: 400 });
  try {
    const data = await loadTenantFinance(auth.user.id, auth.user.fullName);
    const pdf = await buildStatementPDF(
      data,
      parsed.data.month,
      parsed.data.property,
      parsed.data.currency,
    );
    return new NextResponse(new Uint8Array(pdf), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="propatibox-statement-${parsed.data.month}.pdf"`,
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    console.error('Statement export failed', error);
    return NextResponse.json(
      {
        error:
          'The statement could not be generated. Check that payment dates are complete, or contact support.',
      },
      { status: 503 },
    );
  }
}
