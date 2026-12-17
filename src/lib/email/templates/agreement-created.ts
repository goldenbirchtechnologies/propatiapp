import { renderBrandedEmail } from './shared';

export interface AgreementCreatedEmailData {
  recipientName: string;
  recipientRole: 'landlord' | 'tenant';
  otherPartyName: string;
  propertyTitle: string;
  agreementId: string;
  startDate: string;
  endDate: string;
  rentAmount: string;
}

export function renderAgreementCreatedEmail(data: AgreementCreatedEmailData) {
  return renderBrandedEmail({
    section: 'Rental agreement',
    subject: 'New Rental Agreement Created — Action Required',
    title: 'Your agreement is ready for review.',
    greeting: `Hello ${data.recipientName},`,
    paragraphs: ['Read the terms and check the details below before signing.'],
    facts: [
      ['Property', data.propertyTitle],
      [data.recipientRole === 'landlord' ? 'Tenant' : 'Landlord', data.otherPartyName],
      ['Lease period', `${data.startDate} – ${data.endDate}`],
      ['Rent', `₦${data.rentAmount}`],
    ],
    action: {
      label: 'Review agreement',
      url: `/dashboard/${data.recipientRole}/agreements/${encodeURIComponent(data.agreementId)}`,
    },
  });
}
