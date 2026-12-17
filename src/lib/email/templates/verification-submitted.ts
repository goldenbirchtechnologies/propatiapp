import { renderBrandedEmail } from './shared';

export interface VerificationSubmittedEmailData {
  name: string;
  listingTitle: string;
  listingId: string;
  verificationId?: string;
}

export function renderVerificationSubmittedEmail(data: VerificationSubmittedEmailData) {
  return renderBrandedEmail({
    section: 'Property verification',
    subject: 'Verification Submitted — Under Review',
    title: 'Your listing is in review.',
    greeting: `Hello ${data.name},`,
    paragraphs: [
      'We received your documents. The team will check ownership and identity, and arrange an inspection if one is needed.',
    ],
    facts: [['Property', data.listingTitle]],
    action: {
      label: 'Track verification',
      url: data.verificationId
        ? `/verification/${encodeURIComponent(data.verificationId)}`
        : '/dashboard/verification',
    },
  });
}
