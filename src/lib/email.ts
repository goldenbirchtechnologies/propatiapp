import { renderBrandedEmail } from './email/templates/shared';
import { prisma } from './prisma';
import { invitationEmail, resetEmail } from '@/i18n/communication';
import { Resend } from 'resend';

// ===========================================================================
// PropatiBox — Email Service (Resend)
// Resend provides API-based email delivery with better deliverability
// than SMTP. Falls back to console logging when RESEND_API_KEY is unset.
// ===========================================================================

const RESEND_API_KEY = process.env.RESEND_API_KEY || '';

// Mock mode: enabled if Resend API key is not configured
const MOCK_MODE = !RESEND_API_KEY;

let resend: Resend | null = null;

if (!MOCK_MODE) {
  resend = new Resend(RESEND_API_KEY);
}

// ===========================================================================
// EMAIL SERVICE
// ===========================================================================

export interface EmailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
  from?: string;
}

const DEFAULT_FROM = process.env.EMAIL_FROM || 'PropatiBox <noreply@resend.dev>';

export async function sendEmail(options: EmailOptions): Promise<boolean> {
  if (MOCK_MODE || !resend) {
    console.log('\n=== EMAIL (MOCK MODE) ===');
    console.log('To:', options.to);
    console.log('Subject:', options.subject);
    console.log('Text:', options.text || 'No plain text');
    console.log('HTML Length:', options.html.length, 'characters');
    console.log('=========================\n');
    return true;
  }

  try {
    const result = await resend.emails.send({
      from: options.from || DEFAULT_FROM,
      to: options.to,
      subject: options.subject,
      html: options.html,
      text: options.text,
    });

    if (result.error) {
      console.error('Resend error:', result.error);
      return false;
    }

    console.log(`Email sent successfully to ${options.to} (id: ${result.data?.id})`);
    return true;
  } catch (error) {
    console.error('Email send error:', error);
    return false;
  }
}

// ===========================================================================
// AGENT INVITE EMAIL
// ===========================================================================

export interface AgentInviteEmailOptions {
  to: string;
  landlordName: string;
  acceptUrl: string;
  listingTitle?: string;
  message?: string;
}

export async function sendAgentInviteEmail({
  to,
  landlordName,
  acceptUrl,
  listingTitle,
  message,
}: AgentInviteEmailOptions): Promise<boolean> {
  const recipient = await prisma.user.findFirst({
    where: {email: to.toLowerCase()}, select: {preferredLanguage: true},
  }).catch(() => {
    console.warn('[i18n] Invitation recipient preference unavailable');
    return null;
  });
  const template = await invitationEmail(recipient?.preferredLanguage, landlordName, acceptUrl, listingTitle, message);
  return sendEmail({to, ...template});
}

// ===========================================================================
// PASSWORD RESET EMAIL
// ===========================================================================

export interface SendPasswordResetEmailParams {
  to: string;
  userName: string;
  resetToken: string;
  preferredLanguage?: string;
}

export async function sendPasswordResetEmail(params: SendPasswordResetEmailParams): Promise<void> {
  const { to, userName, resetToken } = params;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://propati.ng';
  const resetUrl = `${appUrl}/reset-password?token=${resetToken}`;

  await sendEmail({to, ...await resetEmail(params.preferredLanguage, userName, resetUrl)});
}

// ===========================================================================
// EMAIL TEMPLATES
// ===========================================================================

const naira = new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', minimumFractionDigits: 0 });

export const emailTemplates = {
  welcome: (name: string, loginUrl: string) => renderBrandedEmail({
    subject: 'Welcome to PropatiBox!',
    section: 'Your account', title: 'Welcome to PropatiBox.', greeting: `Hello ${name},`,
    paragraphs: ['Your account is ready. Sign in to explore your property dashboard.'],
    action: { label: 'Get started', url: loginUrl },
  }),

  rentDue: (name: string, propertyTitle: string, amount: number, dueDate: string, payUrl: string) => renderBrandedEmail({
    subject: `Rent Due: ${propertyTitle} - ${naira.format(amount)}`,
    section: 'Rent and payments', title: 'Your rent is due.', greeting: `Hello ${name},`,
    facts: [['Property', propertyTitle], ['Amount due', naira.format(amount)], ['Due date', dueDate]],
    action: { label: 'Pay rent', url: payUrl },
  }),

  paymentConfirmed: (name: string, amount: number, propertyTitle: string, receiptUrl: string) => renderBrandedEmail({
    subject: `Payment Confirmed - ${propertyTitle}`,
    section: 'Payments', title: 'Your payment is confirmed.', greeting: `Hello ${name},`,
    facts: [['Property', propertyTitle], ['Amount paid', naira.format(amount)]],
    action: { label: 'View receipt', url: receiptUrl },
  }),

  agreementReady: (name: string, agreementTitle: string, signUrl: string) => renderBrandedEmail({
    subject: `Agreement Ready for Signature: ${agreementTitle}`,
    section: 'Agreements', title: 'Your agreement is ready to sign.', greeting: `Hello ${name},`,
    paragraphs: [`Review the terms of ${agreementTitle} before adding your signature.`],
    action: { label: 'Review and sign', url: signUrl },
  }),

  verificationUpdate: (name: string, listingTitle: string, layer: number, status: string, nextSteps?: string) => renderBrandedEmail({
    subject: `Verification Update: ${listingTitle} - Layer ${layer} ${status}`,
    section: 'Property verification', title: 'Your verification status has changed.', greeting: `Hello ${name},`,
    facts: [['Property', listingTitle], ['Layer', String(layer)], ['Status', status]],
    note: nextSteps,
  }),

  orgInvite: (inviterName: string, orgName: string, acceptUrl: string) => renderBrandedEmail({
    subject: `Invitation to join ${orgName} on PropatiBox`,
    section: 'Organisation invitation', title: `Join ${orgName} on PropatiBox.`,
    paragraphs: [`${inviterName} invited you to join the organisation. Open the invitation to review your access.`],
    action: { label: 'Review invitation', url: acceptUrl },
  }),

  maintenanceUpdate: (name: string, ticketTitle: string, status: string, details?: string) => renderBrandedEmail({
    subject: `Maintenance Update: ${ticketTitle}`,
    section: 'Maintenance', title: 'Your maintenance ticket has an update.', greeting: `Hello ${name},`,
    facts: [['Ticket', ticketTitle], ['Status', status]], quote: details,
  }),

  agentInvite: (agentName: string, landlordName: string, acceptUrl: string, listingTitle?: string, message?: string) => renderBrandedEmail({
    subject: `You've been invited to join PropatiBox as an agent`,
    section: 'Agent invitation', title: 'You’re invited to act as an agent.', greeting: `Hello ${agentName || 'there'},`,
    paragraphs: [`${landlordName} invited you to act as an agent on PropatiBox.`],
    facts: [['Property', listingTitle]], quote: message, action: { label: 'Review invitation', url: acceptUrl },
  }),

  listingApproved: (name: string, listingTitle: string, viewUrl: string) => renderBrandedEmail({
    subject: `Listing Approved: ${listingTitle}`,
    section: 'Your listing', title: 'Your listing is live.', greeting: `Hello ${name},`,
    paragraphs: [`${listingTitle} has been approved. Open the public listing to see what visitors will see.`],
    action: { label: 'View listing', url: viewUrl },
  }),

  listingRejected: (name: string, listingTitle: string, reason: string, editUrl: string) => renderBrandedEmail({
    subject: `Listing Needs Attention: ${listingTitle}`,
    section: 'Listing review', title: 'Your listing needs an update.', greeting: `Hello ${name},`,
    paragraphs: [`Please review the feedback for ${listingTitle} and update your listing.`],
    quote: reason, action: { label: 'Edit listing', url: editUrl },
  }),

  offerReceived: (name: string, propertyTitle: string, offerAmount: number, offerUrl: string, message?: string) => renderBrandedEmail({
    subject: `New Offer Received: ${propertyTitle}`,
    section: 'Property offers', title: 'You have a new offer.', greeting: `Hello ${name},`,
    facts: [['Property', propertyTitle], ['Offer amount', naira.format(offerAmount)]],
    quote: message, action: { label: 'View offer', url: offerUrl },
  }),

  documentExpiring: (name: string, documentTitle: string, expiresAt: string, renewUrl?: string) => renderBrandedEmail({
    subject: `Document Expiring Soon: ${documentTitle}`,
    section: 'Your documents', title: 'Your document expires soon.', greeting: `Hello ${name},`,
    facts: [['Document', documentTitle], ['Expiry date', expiresAt]],
    action: renewUrl ? { label: 'Renew document', url: renewUrl } : undefined,
  }),

  reviewRequested: (name: string, propertyTitle: string, ratingUrl: string) => renderBrandedEmail({
    subject: `Share Your Experience: ${propertyTitle}`,
    section: 'Property reviews', title: 'How was your experience?', greeting: `Hello ${name},`,
    paragraphs: [`Share your experience with ${propertyTitle} to help others make an informed decision.`],
    action: { label: 'Leave a review', url: ratingUrl },
  }),

  messageNotification: (recipientName: string, senderName: string, messagePreview: string, messageUrl: string) => renderBrandedEmail({
    subject: `New Message from ${senderName}`,
    section: 'Messages', title: `${senderName} sent you a message.`, greeting: `Hello ${recipientName},`,
    quote: messagePreview, action: { label: 'Read message', url: messageUrl },
  }),

  inspectionScheduled: (name: string, propertyTitle: string, scheduledAt: string, address?: string, inspectorName?: string) => renderBrandedEmail({
    subject: `Inspection Scheduled: ${propertyTitle}`,
    section: 'Property inspection', title: 'Your inspection is scheduled.', greeting: `Hello ${name},`,
    facts: [['Property', propertyTitle], ['Date and time', scheduledAt], ['Address', address], ['Inspector', inspectorName]],
  }),
};
