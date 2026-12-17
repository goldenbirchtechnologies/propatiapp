import { renderBrandedEmail } from './shared';

export interface VerificationApprovedEmailData {
  name: string;
  listingTitle: string;
  listingId: string;
  tier: string;
}

export function renderVerificationApprovedEmail(data: VerificationApprovedEmailData) {
  return renderBrandedEmail({
    section: 'Property verification',
    subject: 'Verification Approved — Your Property is Certified',
    title: 'Your property is verified.',
    greeting: `Hello ${data.name},`,
    paragraphs: ['The review is complete. You can see your verification badge on the listing.'],
    facts: [
      ['Property', data.listingTitle],
      ['Verification tier', data.tier],
    ],
    action: { label: 'View listing', url: `/listings/${encodeURIComponent(data.listingId)}` },
  });
}
