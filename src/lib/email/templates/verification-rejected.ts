import { renderBrandedEmail } from './shared';

export interface VerificationRejectedEmailData {
  name: string;
  listingTitle: string;
  listingId: string;
  reason: string;
  verificationId?: string;
}

export function renderVerificationRejectedEmail(data: VerificationRejectedEmailData) {
  return renderBrandedEmail({
    section: 'Property verification',
    subject: 'Verification Update — Additional Information Required',
    title: 'Your verification needs an update.',
    greeting: `Hello ${data.name},`,
    paragraphs: [
      'Review the feedback below, update the requested information and resubmit your listing.',
    ],
    facts: [['Property', data.listingTitle]],
    quote: data.reason,
    action: {
      label: 'Open verification',
      url: data.verificationId
        ? `/verification/${encodeURIComponent(data.verificationId)}`
        : '/dashboard/verification',
    },
  });
}
