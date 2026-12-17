import { renderBrandedEmail } from './shared';

export interface InspectionScheduledEmailData {
  recipientName: string;
  propertyTitle: string;
  inspectionDate: string;
  inspectionTime: string;
  propertyAddress: string;
  agentName?: string;
  agentPhone?: string;
}

export function renderInspectionScheduledEmail(data: InspectionScheduledEmailData) {
  return renderBrandedEmail({
    section: 'Property inspection',
    subject: 'Property Inspection Scheduled — Please Confirm',
    title: 'Your inspection is scheduled.',
    greeting: `Hello ${data.recipientName},`,
    paragraphs: [
      'Please make the property accessible and have the relevant documents ready for the visit.',
    ],
    facts: [
      ['Property', data.propertyTitle],
      ['Address', data.propertyAddress],
      ['Date', data.inspectionDate],
      ['Time', data.inspectionTime],
      ['Inspector', data.agentName],
      ['Contact number', data.agentPhone],
    ],
    note: 'If you need to reschedule, contact the property team at least 24 hours before the visit.',
    action: { label: 'Open dashboard', url: '/dashboard' },
  });
}
