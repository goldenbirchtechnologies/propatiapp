import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import QRCode from 'qrcode';
import { getAppUrl } from '@/lib/urls';
import { sha256Hex } from '@/lib/legal-hash';
import { loadSource } from './signing-pdf';
import { SigningError } from './signing';

export async function sampleCertificate(number: string) {
  const doc = await PDFDocument.create();
  const p = doc.addPage([595, 842]);
  p.drawText('DEMONSTRATION ONLY', { x: 52, y: 740, size: 26, color: rgb(0.7, 0.16, 0.05) });
  p.drawText('Sample certificate   /   ' + number, { x: 52, y: 680, size: 14 });
  p.drawText('No tax was remitted. This document has no legal effect.', {
    x: 52,
    y: 642,
    size: 13,
  });
  return Buffer.from(await doc.save());
}

export function proofKey(
  duty: {
    agreementId: string;
    agreementPdfHash: string | null;
    certificateHash: string | null;
    certificateNumber: string | null;
    remitaRrr: string | null;
    amount: unknown;
    paidAt: Date | null;
    authority: string | null;
  },
  mode: string
) {
  return sha256Hex(
    JSON.stringify([
      mode,
      duty.agreementId,
      duty.agreementPdfHash,
      duty.certificateHash,
      duty.certificateNumber,
      duty.remitaRrr,
      Number(duty.amount),
      duty.paidAt?.toISOString(),
      duty.authority,
    ])
  ).slice(7);
}

export async function stampedPdf(
  signed: Buffer,
  certificate: Buffer,
  record: {
    proof: string;
    mode: string;
    number: string;
    amount: number;
    rrr: string;
    paidAt: Date;
    authority: string;
  }
) {
  const doc = await PDFDocument.load(signed, { updateMetadata: false });
  const cert = await loadSource(certificate, true);
  if (cert.getPageCount() > 15) throw new SigningError('Certificate exceeds 15 pages.');
  const page = doc.addPage([595, 842]);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.08, 0.15, 0.22),
    accent = rgb(0.01, 0.39, 0.31);
  const test = record.mode !== 'live';
  const text = (s: string, y: number, size = 12, strong = false, color = ink) =>
    page.drawText(s, { x: 48, y, size, color, font: strong ? bold : undefined });
  text('PROPATI BOX    /    AGREEMENTS', 775, 11, true, accent);
  text('Stamp duty record', 717, 32, true);
  text(
    test
      ? 'TEST ONLY   /   No tax paid or official stamp issued'
      : 'Authority certificate attached on the following pages',
    682,
    13,
    true,
    test ? rgb(0.7, 0.16, 0.05) : accent
  );
  const lines = [
    ['Remitting authority', record.authority],
    ['Certificate number', record.number],
    ['Assessment / payment reference', record.rrr],
    ['Amount', 'NGN ' + record.amount.toLocaleString('en-NG', { minimumFractionDigits: 2 })],
    ['Payment verified', record.paidAt.toISOString().slice(0, 10)],
  ];
  lines.forEach(([label, value], i) => {
    const y = 616 - i * 43;
    text(label, y, 11);
    page.drawText(value, {
      x: 200,
      y,
      size: Math.min(12, 345 / bold.widthOfTextAtSize(value, 1)),
      font: bold,
      color: ink,
    });
    page.drawLine({
      start: { x: 48, y: y - 13 },
      end: { x: 547, y: y - 13 },
      thickness: 0.6,
      color: rgb(0.85, 0.88, 0.9),
    });
  });
  text('Signed agreement   /   SHA-256', 374, 11, true);
  text(sha256Hex(signed).slice(7), 352, 10);
  text('Original certificate   /   SHA-256', 311, 11, true);
  text(sha256Hex(certificate).slice(7), 289, 10);
  const app = getAppUrl();
  const origin = new URL(app.includes('://') ? app : 'https://' + app).origin;
  const url = origin + '/api/stamp-duty/verify/' + record.proof;
  const qr = await doc.embedPng(await QRCode.toBuffer(url, { width: 440, margin: 2 }));
  page.drawImage(qr, { x: 407, y: 92, width: 140, height: 140 });
  text('Verify this copy', 199, 16, true, accent);
  text('Scan the code and compare the file digest', 166);
  text('with the stored copy. The original certificate', 145);
  text('is available separately in your dashboard.', 124);
  text(record.proof, 58, 9);
  const pages = await doc.copyPages(cert, cert.getPageIndices());
  for (const p of pages) doc.addPage(p);
  return Buffer.from(await doc.save());
}
