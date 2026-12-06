import PDFDocument from 'pdfkit';
import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';

export const runtime = 'nodejs';

function money(value: unknown, currency = 'NGN') {
  const amount = Number(value);
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0);
}

async function renderReceipt(params: {
  reference: string;
  amount: unknown;
  fee: unknown;
  netAmount: unknown;
  currency: string;
  status: string;
  bankName: string;
  accountLast4: string;
  createdAt: Date;
  settledAt: Date | null;
  failureReason: string | null;
  transferCode: string | null;
}) {
  const document = new PDFDocument({ size: 'A4', margin: 54 });
  const chunks: Buffer[] = [];
  document.on('data', (chunk: Buffer) => chunks.push(chunk));

  const done = new Promise<Buffer>((resolve, reject) => {
    document.on('end', () => resolve(Buffer.concat(chunks)));
    document.on('error', reject);
  });

  document.rect(0, 0, document.page.width, 112).fill('#0f172a');
  document
    .fillColor('#ffffff')
    .font('Helvetica-Bold')
    .fontSize(24)
    .text('PROPATIBOX', 54, 42);
  document
    .font('Helvetica')
    .fontSize(10)
    .fillColor('#a7f3d0')
    .text('AGENT WITHDRAWAL RECEIPT', 54, 74);

  document.fillColor('#111827').font('Helvetica-Bold').fontSize(18).text('Withdrawal record', 54, 148);
  document
    .font('Helvetica')
    .fontSize(10)
    .fillColor('#4b5563')
    .text(`Generated ${new Date().toLocaleString('en-NG')}`, 54, 174);

  const rows: Array<[string, string]> = [
    ['Reference', params.reference],
    ['Status', params.status.toUpperCase()],
    ['Withdrawal date', params.createdAt.toLocaleString('en-NG')],
    ['Settlement date', params.settledAt?.toLocaleString('en-NG') || 'Not settled'],
    ['Destination bank', params.bankName],
    ['Account', `•••• ${params.accountLast4}`],
    ['Withdrawal amount', money(params.amount, params.currency)],
    ['Withdrawal fee', money(params.fee, params.currency)],
    ['Net transferred', money(params.netAmount, params.currency)],
    ['Paystack transfer code', params.transferCode || 'Not issued'],
  ];

  let y = 212;
  for (const [label, value] of rows) {
    document
      .font('Helvetica')
      .fontSize(10)
      .fillColor('#6b7280')
      .text(label, 54, y, { width: 180 });
    document
      .font('Helvetica-Bold')
      .fillColor('#111827')
      .text(value, 246, y, { width: 292 });
    y += 28;
  }

  if (params.status === 'success') {
    document.roundedRect(54, y + 12, 488, 58, 8).fill('#ecfdf5');
    document
      .fillColor('#047857')
      .font('Helvetica-Bold')
      .fontSize(11)
      .text('Paystack confirmed this transfer as successful.', 72, y + 31);
  } else if (params.failureReason) {
    document.roundedRect(54, y + 12, 488, 72, 8).fill('#fef2f2');
    document
      .fillColor('#b91c1c')
      .font('Helvetica-Bold')
      .fontSize(10)
      .text('Withdrawal note', 72, y + 28, { width: 448 });
    document
      .font('Helvetica')
      .fillColor('#7f1d1d')
      .text(params.failureReason, 72, y + 44, { width: 448 });
  }

  document
    .font('Helvetica')
    .fontSize(8)
    .fillColor('#6b7280')
    .text(
      'This receipt is generated from PropatiBox financial records. Bank account details are masked for security.',
      54,
      760,
      { width: 488, align: 'center' },
    );

  document.end();
  return done;
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const authResult = await withAuth(request, ['agent']);
  if (authResult instanceof NextResponse) return authResult;

  const { id } = await params;
  const withdrawal = await prisma.agentWithdrawal.findFirst({
    where: { id, userId: authResult.user.id },
  });
  if (!withdrawal) {
    return NextResponse.json(
      { success: false, error: 'Withdrawal not found.' },
      { status: 404 },
    );
  }

  const pdf = await renderReceipt({
    reference: withdrawal.reference,
    amount: withdrawal.amount,
    fee: withdrawal.fee,
    netAmount: withdrawal.netAmount,
    currency: withdrawal.currency,
    status: withdrawal.status,
    bankName: withdrawal.bankName,
    accountLast4: withdrawal.accountLast4,
    createdAt: withdrawal.createdAt,
    settledAt: withdrawal.settledAt,
    failureReason: withdrawal.failureReason,
    transferCode: withdrawal.paystackTransferCode,
  });

  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="withdrawal-${withdrawal.reference}.pdf"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
