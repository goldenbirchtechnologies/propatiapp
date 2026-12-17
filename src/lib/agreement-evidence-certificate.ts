import crypto from 'crypto';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { prisma } from '@/lib/prisma';
import { sha256Hex } from '@/lib/legal-hash';
import { verifyAgreementAuditChain } from '@/lib/agreement-audit';
import { SigningError } from '@/lib/agreements/signing';

const systemDescription =
  'PropatiBox agreement service: Next.js App Router server, Prisma ORM, PostgreSQL/Supabase persistence, immutable PDF content hashes, single-use signer verification and append-only audit hash chain.';

export async function getOrCreateEvidenceCertificate(agreementId: string, generatedById: string) {
  const agreement = await prisma.agreement.findUnique({
    where: { id: agreementId },
    select: {
      id: true,
      status: true,
      finalizedAt: true,
      pdfContentHash: true,
      integrityChainHash: true,
      signatures: {
        orderBy: { signedAt: 'asc' },
        select: {
          role: true,
          signedAt: true,
          ipAddress: true,
          userAgent: true,
          documentHash: true,
          bindingHash: true,
          verificationMethod: true,
          verificationChannel: true,
          verifiedAt: true,
          consentVersion: true,
          signer: { select: { fullName: true, email: true, phone: true } },
        },
      },
      evidenceCertificate: true,
    },
  });
  if (!agreement || agreement.status !== 'fully_signed' || !agreement.finalizedAt || !agreement.pdfContentHash)
    throw new SigningError('The agreement must be fully signed before exporting its evidence certificate.', 409);

  if (agreement.evidenceCertificate) {
    if (agreement.evidenceCertificate.pdfContentHash !== agreement.pdfContentHash)
      throw new SigningError('The stored evidence certificate does not match this agreement.', 409);
    return agreement.evidenceCertificate;
  }

  const auditVerified = await verifyAgreementAuditChain(agreementId);
  if (!auditVerified) throw new SigningError('The agreement audit chain failed integrity verification.', 409);
  const audits = await prisma.agreementAuditEvent.findMany({
    where: { agreementId },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: { eventHash: true },
  });
  const responsibleOfficer = process.env.EVIDENCE_CERTIFICATE_OFFICER_NAME || 'PropatiBox Compliance Officer';
  const certificateNumber = `PB-S84-${new Date().getUTCFullYear()}-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
  const document = await PDFDocument.create();
  document.addPage([595, 842]);
  const regular = await document.embedFont(StandardFonts.Helvetica);
  const bold = await document.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.08, 0.12, 0.18);
  let y = 780;
  const text = (value: string, size = 10, strong = false) => {
    const lines = value.match(/.{1,92}(?:\s|$)/g) || [value];
    for (const line of lines) {
      if (y < 52) {
        y = 780;
        document.addPage([595, 842]);
      }
      const target = document.getPages()[document.getPages().length - 1];
      target.drawText(line.trim(), { x: 48, y, size, font: strong ? bold : regular, color: ink });
      y -= size + 7;
    }
  };
  text('PROPATI BOX', 11, true);
  text('Section 84(4) Certificate of Compliance', 22, true);
  text('Computer-generated record and electronic-signature evidence pack', 11);
  y -= 12;
  text(`Certificate number: ${certificateNumber}`, 10, true);
  text(`Agreement ID: ${agreement.id}`);
  text(`Generated at: ${new Date().toISOString()}`);
  text(`Responsible officer: ${responsibleOfficer}`);
  text(`System specification: ${systemDescription}`);
  y -= 8;
  text('Record identity', 13, true);
  text(`Finalized at: ${agreement.finalizedAt.toISOString()}`);
  text(`Signed PDF SHA-256: ${agreement.pdfContentHash}`);
  text(`Integrity chain hash: ${agreement.integrityChainHash || 'not recorded'}`);
  text(`Audit events: ${audits.length}; chain verified: ${auditVerified ? 'yes' : 'no'}`);
  y -= 8;
  text('Signer verification records', 13, true);
  for (const signature of agreement.signatures) {
    text(`${signature.role}: ${signature.signer.fullName} <${signature.signer.email}>`, 10, true);
    text(`Signed: ${signature.signedAt.toISOString()} · verification: ${signature.verificationMethod || 'not recorded'} / ${signature.verificationChannel || 'n/a'}`);
    text(`Document hash: ${signature.documentHash || 'n/a'} · binding hash: ${signature.bindingHash || 'n/a'}`);
    text(`Consent version: ${signature.consentVersion || 'legacy'} · IP: ${signature.ipAddress || 'not recorded'} · user agent: ${signature.userAgent || 'not recorded'}`);
  }
  y -= 8;
  text('Certificate statement', 13, true);
  text('This certificate identifies the record, the system used to produce and preserve it, the responsible officer, the signer verification events and the integrity hashes available in PropatiBox. It is a platform-generated evidence record; the court and qualified Nigerian counsel determine its legal effect and admissibility in the circumstances of a proceeding.', 10);
  text(`Certificate SHA-256 is calculated over this PDF. Audit-chain head: ${audits.at(-1)?.eventHash || 'none'}`, 9);

  const bytes = Buffer.from(await document.save());
  const certificateHash = sha256Hex(bytes);
  return prisma.agreementEvidenceCertificate.create({
    data: {
      agreementId,
      certificateNumber,
      pdfContentHash: agreement.pdfContentHash,
      certificateHash,
      responsibleOfficer,
      systemDescription,
      certificate: bytes,
      generatedById,
    },
  });
}
