import { renderBrandedEmail } from './shared';

export interface RentReminderEmailData {
  tenantName: string;
  propertyTitle: string;
  amount: string;
  dueDate: string;
  daysUntilDue: number;
  agreementId: string;
}

export function renderRentReminderEmail(data: RentReminderEmailData) {
  let title = `Rent is due in ${data.daysUntilDue} days.`;
  if (data.daysUntilDue === 1) title = 'Rent is due tomorrow.';
  if (data.daysUntilDue === 0) title = 'Rent is due today.';
  if (data.daysUntilDue < 0) title = 'Your rent is overdue.';
  return renderBrandedEmail({
    section: 'Rent reminder',
    subject: `${title} — ${data.propertyTitle}`,
    title,
    greeting: `Hello ${data.tenantName},`,
    paragraphs: ['Check the amount and due date for your tenancy below.'],
    facts: [
      ['Property', data.propertyTitle],
      ['Amount due', `₦${data.amount}`],
      ['Due date', data.dueDate],
    ],
    action: { label: 'Open rent payments', url: '/dashboard/tenant/payments' },
  });
}
