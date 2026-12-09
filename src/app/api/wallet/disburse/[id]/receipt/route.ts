import { NextRequest, NextResponse } from 'next/server';
import PDFDocument from 'pdfkit';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await withAuth(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const row = await prisma.landlordDisbursement.findUnique({ where: { id }, include: {
    source: { select: { reference: true, listing: { select: { title: true } }, property: { select: { name: true } } } },
    landlord: { select: { fullName: true } }, manager: { select: { fullName: true } },
  } });
  if (!row || ![row.managerId, row.landlordId].includes(auth.user.id) && auth.user.role !== 'admin') return NextResponse.json({ error: 'Receipt not found.' }, { status: 404 });
  if (!['successful', 'reversed'].includes(row.status)) return NextResponse.json({ error: 'A receipt is available after settlement.' }, { status: 409 });
  const amount = (kobo: bigint) => `NGN ${(Number(kobo) / 100).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const doc = new PDFDocument({ size: 'A4', margin: 54 });
  const chunks: Buffer[] = [];
  doc.on('data', chunk => chunks.push(Buffer.from(chunk)));
  const complete = new Promise<Buffer>((resolve, reject) => { doc.on('end', () => resolve(Buffer.concat(chunks))); doc.on('error', reject); });
  doc.fontSize(22).fillColor('#171717').text('Landlord wallet transfer');
  doc.moveDown(0.3).fontSize(10).fillColor('#52525b').text('PropatiBox · Disbursement receipt');
  doc.moveDown(1.5).strokeColor('#d4d4d8').moveTo(54, doc.y).lineTo(541, doc.y).stroke();
  doc.moveDown(1).fillColor('#171717').fontSize(11);
  const line = (name: string, value: string) => { doc.font('Helvetica').fillColor('#52525b').text(name, { continued: true }).font('Helvetica-Bold').fillColor('#171717').text(`  ${value}`).moveDown(0.7); };
  line('Reference', row.reference);
  line('Status', row.status === 'reversed' ? 'Reversed' : 'Successful');
  line('Settled', (row.processedAt ?? row.createdAt).toISOString());
  line('Source collection', row.source.reference ?? row.sourceId);
  line('Property', row.source.property?.name ?? row.source.listing?.title ?? 'Property');
  line('Landlord', row.landlord.fullName);
  line('Destination wallet', row.destinationWalletId);
  line('Initiating manager', row.manager.fullName);
  doc.moveDown(0.5).strokeColor('#d4d4d8').moveTo(54, doc.y).lineTo(541, doc.y).stroke();
  doc.moveDown(1);
  line('Gross allocation', amount(row.grossKobo));
  line('Management retainer', amount(row.retainerKobo));
  if (row.taxBaseKobo !== null) line('VAT-exclusive WHT base for this allocation', amount(row.taxBaseKobo));
  if (row.taxRuleVersion) line('WHT rule version', row.taxRuleVersion);
  line('WHT rate', `${row.whtRate.toString()}%`);
  line('Withholding tax reserved', amount(row.whtKobo));
  line('Net credited to landlord', amount(row.netKobo));
  doc.moveDown(0.5).font('Helvetica').fillColor('#52525b').text(`Narrative: ${row.narrative}`);
  if (row.status === 'reversed') doc.moveDown().fillColor('#b91c1c').text('This transfer was reversed. See the wallet ledger for reversal entries.');
  doc.end();
  return new NextResponse(new Uint8Array(await complete), { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${row.reference}.pdf"`, 'Cache-Control': 'private, no-store' } });
}
