import { renderBrandedEmail } from './shared';

const applicationCopy = {
  pending: {
    title: 'A new rental application is ready to review.',
    detail: 'Open the application to review the applicant’s details.',
    action: 'Review application',
  },
  under_review: {
    title: 'Your application is under review.',
    detail:
      'The property team is reviewing your application. You can follow its progress in your dashboard.',
    action: 'View application',
  },
  accepted: {
    title: 'Your rental application has been accepted.',
    detail: 'Open your application to see the decision and check the next steps for your tenancy.',
    action: 'View next steps',
  },
  rejected: {
    title: 'Your rental application was declined.',
    detail:
      'The property team has completed its review. You can view the decision in your application.',
    action: 'View decision',
  },
  withdrawn: {
    title: 'A rental application was withdrawn.',
    detail: 'This application has been withdrawn. No review is required.',
    action: 'View application',
  },
} as const;

export interface ApplicationStatusEmailData {
  recipientName: string;
  applicantName: string;
  propertyTitle: string;
  applicationStatus: keyof typeof applicationCopy;
  returnedToPending?: boolean;
  /** The application link for this recipient’s dashboard. */
  applicationUrl: string;
  /** Applicant-facing rejection reason only. */
  reason?: string;
}

export function renderApplicationStatusEmail(data: ApplicationStatusEmailData) {
  const copy =
    data.applicationStatus === 'pending' && data.returnedToPending
      ? { ...applicationCopy.pending, title: 'A rental application is back in the review queue.' }
      : applicationCopy[data.applicationStatus];
  return renderBrandedEmail({
    section: 'Rental applications',
    subject: `${copy.title} — ${data.propertyTitle}`,
    title: copy.title,
    greeting: `Hello ${data.recipientName},`,
    paragraphs: [copy.detail],
    facts: [
      ['Property', data.propertyTitle],
      ['Applicant', data.applicantName],
    ],
    quote: data.applicationStatus === 'rejected' ? data.reason : undefined,
    action: { label: copy.action, url: data.applicationUrl },
  });
}
