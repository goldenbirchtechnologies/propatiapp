import { renderBrandedEmail } from './shared';

export interface AgreementSignedEmailData {
  recipientName: string;
  signerName: string;
  propertyTitle: string;
  agreementId: string;
  fullySignedNow: boolean;
  actionUrl?: string;
}

export function renderAgreementSignedEmail(data: AgreementSignedEmailData) {
  return renderBrandedEmail({
    section: 'Rental agreement',
    subject: data.fullySignedNow
      ? 'Agreement fully signed'
      : 'Agreement signed — awaiting your signature',
    title: data.fullySignedNow ? 'All signatures are in.' : 'Your signature is next.',
    greeting: `Hello ${data.recipientName},`,
    paragraphs: [
      `${data.signerName} signed the agreement for ${data.propertyTitle}.`,
      data.fullySignedNow
        ? 'Open your agreements to view the signed copy.'
        : 'Open the agreement to review the terms and add your signature.',
    ],
    action: { label: 'Open agreements', url: data.actionUrl ?? '/agreements/mine' },
  });
}
