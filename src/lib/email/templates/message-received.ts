import { renderBrandedEmail } from './shared';

export interface MessageReceivedEmailData {
  recipientName: string;
  senderName: string;
  messagePreview: string;
  propertyTitle?: string;
  conversationId: string;
  actionUrl?: string;
}

export function renderMessageReceivedEmail(data: MessageReceivedEmailData) {
  return renderBrandedEmail({
    section: 'Messages',
    subject: `New message from ${data.senderName}${data.propertyTitle ? ' — ' + data.propertyTitle : ''}`,
    title: `${data.senderName} sent you a message.`,
    greeting: `Hello ${data.recipientName},`,
    facts: [['Property', data.propertyTitle]],
    quote: data.messagePreview,
    action: {
      label: data.actionUrl ? 'Read and reply' : 'Open dashboard',
      url: data.actionUrl ?? '/dashboard',
    },
    note: 'You can change your message notifications in account settings.',
  });
}
