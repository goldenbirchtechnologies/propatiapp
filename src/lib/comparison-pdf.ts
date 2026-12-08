import 'server-only';
import PDFDocument from 'pdfkit';
import { COMPARISON_ROWS, SECTION_NAMES, rowDiffers, priceLabel, statusLabel, type ComparisonListing, type ComparisonSection } from '@/lib/comparison';

type Options = { listings: ComparisonListing[]; sections: ComparisonSection[]; differencesOnly: boolean; includePhotos: boolean };
const printable = (text: string) => text.replaceAll('₦', 'NGN ').replace(/[\u2011\u2013\u2014]/g, '-');
async function imageBytes(url: string | null): Promise<Buffer | null> {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' || parsed.hostname !== 'res.cloudinary.com') return null;
    const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!response.ok || !response.headers.get('content-type')?.startsWith('image/')) return null;
    const bytes = Buffer.from(await response.arrayBuffer());
    return bytes.length <= 2_000_000 ? bytes : null;
  } catch { return null; }
}

export async function createComparisonPdf({ listings, sections, differencesOnly, includePhotos }: Options): Promise<Buffer> {
  const photos = includePhotos ? await Promise.all(listings.map(l => imageBytes(l.coverImage))) : [];
  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 38, bufferPages: true, autoFirstPage: true });
  const chunks: Buffer[] = [];
  doc.on('data', (part: Buffer | Uint8Array) => chunks.push(Buffer.from(part)));
  const finished = new Promise<Buffer>((resolve, reject) => { doc.on('end', () => resolve(Buffer.concat(chunks))); doc.on('error', reject); });
  const pageWidth = doc.page.width - 76;
  const labelWidth = 155;
  const propertyWidth = (pageWidth - labelWidth) / listings.length;
  const line = '#E4E7EB';
  let y = 38;
  function topHeader() {
    doc.fillColor('#087A50').font('Helvetica-Bold').fontSize(11).text('PROPATIBOX', 38, 29);
    doc.fillColor('#6B7280').font('Helvetica').fontSize(8).text('Property comparison report', 38, 45);
    y = 67;
  }
  function newPage() { doc.addPage(); topHeader(); doc.rect(38, y, pageWidth, 30).fill('#F3F7F5'); listings.forEach((listing, i) => doc.fillColor('#293642').font('Helvetica-Bold').fontSize(8).text(printable(listing.title), 38 + labelWidth + i * propertyWidth + 7, y + 9, { width: propertyWidth - 14, height: 12, ellipsis: true })); y += 40; }
  function ensure(height: number) { if (y + height > doc.page.height - 80) newPage(); }
  topHeader();
  doc.fillColor('#17212B').font('Helvetica-Bold').fontSize(21).text('Compare Properties', 38, y);
  y += 31;
  doc.fillColor('#56616D').font('Helvetica').fontSize(9).text(`Generated ${new Date().toLocaleString('en-NG', { timeZone: 'Africa/Lagos' })} WAT  |  ${listings.length} properties  |  ${sections.length} categories`, 38, y);
  y += 24;
  doc.fillColor('#56616D').font('Helvetica').fontSize(8).text('Comparison aid only. Verify legal title, costs, condition and availability independently. Missing values do not prove absence; an upload does not prove legal verification.', 38, y, { width: pageWidth });
  y += 32;
  listings.forEach((l, i) => {
    const x = 38 + labelWidth + i * propertyWidth;
    if (photos[i]) { try { doc.image(photos[i], x + 5, y, { fit: [propertyWidth - 10, 70] }); } catch { /* Invalid image is omitted. */ } }
  });
  y += includePhotos && photos.some(Boolean) ? 80 : 4;
  doc.rect(38, y, pageWidth, 65).fill('#F3F7F5');
  listings.forEach((l, i) => {
    const x = 38 + labelWidth + i * propertyWidth + 7;
    doc.fillColor('#17212B').font('Helvetica-Bold').fontSize(10).text(printable(l.title), x, y + 7, { width: propertyWidth - 14, height: 29, ellipsis: true });
    doc.fillColor('#53616A').font('Helvetica').fontSize(8).text(printable(`${l.area}, ${l.state}  |  ${l.reference}`), x, y + 34, { width: propertyWidth - 14, height: 11, ellipsis: true });
    doc.fillColor('#087A50').font('Helvetica-Bold').fontSize(9).text(printable(priceLabel(l)), x, y + 48, { width: propertyWidth - 14, height: 13, ellipsis: true });
  });
  y += 76;
  for (const section of SECTION_NAMES) {
    if (!sections.includes(section) || section === 'Short-let Details' && !listings.some(l => l.listingType === 'short_let')) continue;
    const rows = COMPARISON_ROWS.filter(row => row.section === section).filter(row => !differencesOnly || rowDiffers(listings.map(l => row.value(l))));
    if (!rows.length) continue;
    ensure(35);
    doc.rect(38, y, pageWidth, 25).fill('#EAF4EF');
    doc.fillColor('#145D42').font('Helvetica-Bold').fontSize(10).text(section, 46, y + 7, { width: pageWidth - 16 });
    y += 25;
    for (const row of rows) {
      const values = listings.map(l => printable(row.value(l)));
      doc.font('Helvetica').fontSize(8.5);
      const heights = [row.label, ...values].map((v, i) => doc.heightOfString(v, { width: (i === 0 ? labelWidth : propertyWidth) - 14 }));
      const height = Math.max(29, Math.min(105, Math.max(...heights) + 13));
      ensure(height + 2);
      doc.moveTo(38, y + height).lineTo(38 + pageWidth, y + height).strokeColor(line).lineWidth(0.5).stroke();
      doc.fillColor('#293642').font('Helvetica-Bold').fontSize(8.5).text(printable(row.label), 45, y + 7, { width: labelWidth - 14, height: height - 12, ellipsis: true });
      values.forEach((v, i) => doc.fillColor('#293642').font('Helvetica').fontSize(8.5).text(v, 38 + labelWidth + i * propertyWidth + 7, y + 7, { width: propertyWidth - 14, height: height - 12, ellipsis: true }));
      y += height;
    }
    y += 12;
  }
  const pages = doc.bufferedPageRange().count;
  for (let i = 0; i < pages; i++) { doc.switchToPage(i); doc.moveTo(38, doc.page.height - 66).lineTo(doc.page.width - 38, doc.page.height - 66).strokeColor(line).stroke(); doc.fillColor('#66717A').font('Helvetica').fontSize(8).text(`PropatiBox  |  ${i + 1} / ${pages}`, 38, doc.page.height - 59, { width: pageWidth, align: 'right' }); }
  doc.end();
  return finished;
}
