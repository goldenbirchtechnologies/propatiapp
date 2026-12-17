import { renderBrandedEmail } from './shared';

interface Enquiry {
  name: string;
  email: string;
  phone?: string;
  message: string;
}

export function renderContactEmail(data: Enquiry & { subject: string }) {
  return renderBrandedEmail({
    section: 'Contact form',
    subject: `[PropatiBox Contact] ${data.subject} — ${data.name}`,
    title: data.subject,
    facts: [
      ['From', data.name],
      ['Email', data.email],
      ['Phone', data.phone],
    ],
    quote: data.message,
    note: `Reply directly to ${data.email} to respond.`,
  });
}

export function renderAgentEnquiryEmail(
  data: Enquiry & { agentName: string; agentId: string; interest: string }
) {
  return renderBrandedEmail({
    section: 'Agent directory',
    subject: `New PropatiBox enquiry for ${data.agentName}`,
    title: `New enquiry for ${data.agentName}`,
    facts: [
      ['From', data.name],
      ['Email', data.email],
      ['Phone', data.phone],
      ['Interest', data.interest],
    ],
    quote: data.message,
    action: { label: 'View agent profile', url: `/agents/${encodeURIComponent(data.agentId)}` },
    note: `Reply directly to ${data.email} to respond.`,
  });
}
