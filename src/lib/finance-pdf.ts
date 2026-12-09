import PDFDocument from 'pdfkit';
import {
  buildTenantStatement,
  humanizePaymentType,
  localDate,
  type PaymentRecord,
  type TenantFinanceData,
} from './tenant-payments';

const green = '#006c49';
const ink = '#192720';
const muted = '#54645b';
const pdfMoney = (amount: number, currency: string) =>
  `${currency} ${(amount / 100).toLocaleString('en-NG', { minimumFractionDigits: 2 })}`;

function createDocument(title: string) {
  const doc = new PDFDocument({
    size: 'A4',
    margin: 44,
    bufferPages: true,
    info: { Title: title, Author: 'PropatiBox' },
  });
  const chunks: Buffer[] = [];
  const finished = new Promise<Buffer>((resolve, reject) => {
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });
  return { doc, finished };
}
function header(doc: PDFKit.PDFDocument, title: string, subtitle: string) {
  doc.fillColor(green).font('Helvetica-Bold').fontSize(18).text('PropatiBox', 44, 42);
  doc.fillColor(ink).fontSize(25).text(title, 44, 91);
  doc.fillColor(muted).font('Helvetica').fontSize(10).text(subtitle, 44, 126, { width: 505 });
  doc.moveTo(44, 160).lineTo(551, 160).strokeColor('#dce5df').stroke();
  doc.y = 180;
}
function footer(doc: PDFKit.PDFDocument) {
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    // Footer sits inside the page margin to avoid triggering an extra page.
    doc
      .font('Helvetica')
      .fontSize(8)
      .fillColor(muted)
      .text('PropatiBox | support@propati.ng', 44, 773, { width: 390, lineBreak: false });
    doc.text(`${i + 1} / ${range.count}`, 490, 773, {
      width: 60,
      align: 'right',
      lineBreak: false,
    });
  }
  doc.end();
}
function field(doc: PDFKit.PDFDocument, label: string, value: string) {
  doc.font('Helvetica').fontSize(9).fillColor(muted).text(label);
  doc.font('Helvetica-Bold').fontSize(11).fillColor(ink).text(value, { width: 500 });
  doc.moveDown(0.7);
}
export async function buildReceiptsPDF(payments: PaymentRecord[]) {
  const { doc, finished } = createDocument('Payment receipts');
  payments.forEach((payment, index) => {
    if (index) doc.addPage();
    header(doc, 'Payment receipt', `Receipt reference: ${payment.reference}`);
    doc
      .font('Helvetica-Bold')
      .fontSize(28)
      .fillColor(green)
      .text(pdfMoney(payment.amountKobo, payment.currency));
    doc.font('Helvetica').fontSize(10).fillColor(muted).text('Payment confirmed');
    doc.moveDown(1.5);
    field(doc, 'PAID BY', payment.payer);
    field(doc, 'RECIPIENT', payment.recipient);
    field(doc, 'PROPERTY', payment.property + (payment.address ? `\n${payment.address}` : ''));
    field(doc, 'PAYMENT PURPOSE', humanizePaymentType(payment.type));
    field(doc, 'PAYMENT DATE', localDate(payment.paidAt));
    field(doc, 'PAYMENT METHOD', payment.method);
    field(
      doc,
      'FUNDS STATUS',
      payment.status === 'released'
        ? 'Released to recipient'
        : payment.status === 'commission_held'
          ? 'Payment confirmed; commission held'
          : 'Held in escrow',
    );
    if (payment.description) field(doc, 'DETAILS / COVERED PERIOD', payment.description);
    doc
      .font('Helvetica')
      .fontSize(9)
      .fillColor(muted)
      .text(
        'This receipt records a confirmed payment. It is not a stamp-duty certificate. Contact support with the receipt reference if you need help.',
        { width: 490 },
      );
  });
  footer(doc);
  return finished;
}
export async function buildStatementPDF(
  data: TenantFinanceData,
  month: string,
  propertyId: string,
  currency: string,
) {
  const statement = buildTenantStatement(data, month, propertyId, currency);
  if (statement.missingDates)
    throw new Error(
      'Some paid invoices are missing payment dates. Contact support before exporting.',
    );
  const { doc, finished } = createDocument('Account statement');
  header(
    doc,
    'Account statement',
    `${month} | ${currency} | Generated ${localDate(data.generatedAt)}`,
  );
  field(doc, 'PREPARED FOR', data.tenantName);
  field(
    doc,
    'PROPERTY',
    propertyId
      ? data.invoices.find((i) => i.propertyId === propertyId)?.property ||
          data.payments.find((p) => p.propertyId === propertyId)?.property ||
          'Selected property'
      : 'All properties',
  );
  doc
    .fontSize(10)
    .font('Helvetica')
    .fillColor(ink)
    .text(
      `Opening balance: ${pdfMoney(statement.opening, currency)}\nCharges: ${pdfMoney(statement.charges, currency)}\nPayments against invoices: ${pdfMoney(statement.payments, currency)}\nClosing balance: ${pdfMoney(statement.closing, currency)}`,
      { lineGap: 5 },
    );
  doc.moveDown(1.4);
  const tableHeader = () => {
    const y = doc.y;
    doc.rect(44, y - 6, 507, 27).fill('#edf4ef');
    doc.fillColor(ink).font('Helvetica-Bold').fontSize(9);
    ['Date / reference', 'Description', 'Charge', 'Payment', 'Balance'].forEach((value, i) =>
      doc.text(value, [50, 175, 328, 400, 475][i], y, {
        width: [120, 145, 65, 65, 70][i],
        align: i > 1 ? 'right' : 'left',
      }),
    );
    doc.y = y + 31;
  };
  tableHeader();
  for (const row of statement.entries) {
    const description = `${row.description}\n${row.property}`;
    doc.font('Helvetica').fontSize(8);
    const height = Math.max(
      48,
      doc.heightOfString(description, { width: 145 }) + 16,
      doc.heightOfString(row.reference, { width: 115 }) + 30,
    );
    if (doc.y + height > 730) {
      doc.addPage();
      doc.y = 54;
      tableHeader();
    }
    const y = doc.y;
    doc
      .fillColor(muted)
      .fontSize(8)
      .text(`${localDate(row.date)}\n${row.reference}`, 50, y, { width: 115 });
    doc.fillColor(ink).text(description, 175, y, { width: 145 });
    [row.charge, row.payment, row.balance].forEach((value, i) =>
      doc.text(
        (value / 100).toLocaleString('en-NG', { minimumFractionDigits: 2 }),
        [328, 400, 475][i],
        y,
        { width: i === 2 ? 70 : 65, align: 'right' },
      ),
    );
    doc
      .moveTo(44, y + height - 8)
      .lineTo(551, y + height - 8)
      .strokeColor('#e2e8e4')
      .stroke();
    doc.y = y + height;
  }
  if (!statement.entries.length)
    doc
      .fillColor(muted)
      .fontSize(10)
      .text('No invoice activity for this period.', 50, doc.y + 8);
  doc.x = 44;
  doc.moveDown(2);
  if (doc.y > 650) {
    doc.addPage();
    doc.y = 54;
  }
  doc
    .fillColor(muted)
    .fontSize(9)
    .font('Helvetica')
    .text(
      'The account balance includes issued invoices and recorded payments against them. Other confirmed property payments are listed separately and do not reduce this invoice balance.',
      { width: 500 },
    );
  if (statement.otherPayments.length) {
    doc.moveDown();
    doc.font('Helvetica-Bold').fillColor(ink).text('Other confirmed payments');
    doc.moveDown(0.5);
    for (const payment of statement.otherPayments) {
      if (doc.y > 685) {
        doc.addPage();
        doc.y = 54;
      }
      doc
        .font('Helvetica')
        .fontSize(9)
        .text(
          `${localDate(payment.paidAt)} | ${payment.property}\n${payment.reference} | ${pdfMoney(payment.amountKobo, currency)}`,
          { width: 500 },
        );
      doc.moveDown(0.7);
    }
  }
  footer(doc);
  return finished;
}
