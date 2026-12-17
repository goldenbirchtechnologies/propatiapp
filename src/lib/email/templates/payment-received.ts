import { renderBrandedEmail } from './shared';

export interface PaymentReceivedEmailData {
  recipientName: string;
  amount: string;
  payerName: string;
  propertyTitle: string;
  transactionId: string;
  paymentType: string;
  actionUrl?: string;
}

export function renderPaymentReceivedEmail(data: PaymentReceivedEmailData) {
  return renderBrandedEmail({
    section: 'Payments',
    subject: 'Payment Received — Transaction Confirmed',
    title: 'Payment received.',
    greeting: `Hello ${data.recipientName},`,
    paragraphs: ['We recorded the following payment for your property.'],
    facts: [
      ['Amount', `₦${data.amount}`],
      ['From', data.payerName],
      ['Property', data.propertyTitle],
      ['Payment type', data.paymentType],
      ['Reference', data.transactionId],
    ],
    note: 'You can check the release status in your payment records.',
    action: {
      label: data.actionUrl ? 'View transaction' : 'Open dashboard',
      url: data.actionUrl ?? '/dashboard',
    },
  });
}
