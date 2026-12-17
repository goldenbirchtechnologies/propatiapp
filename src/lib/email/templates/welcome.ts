import { renderBrandedEmail } from './shared';

export interface WelcomeEmailData {
  name: string;
  role: string;
}

export function renderWelcomeEmail(data: WelcomeEmailData) {
  const steps: Record<string, string> = {
    landlord: 'Add your first listing and submit its ownership documents for verification.',
    tenant: 'Complete your tenant profile, browse verified listings and arrange a viewing.',
    agent: 'Complete your agent profile and check your approval status before managing listings.',
    estate_manager: 'Set up your organisation and invite the people who manage your properties.',
  };
  return renderBrandedEmail({
    section: 'Your account',
    subject: 'Welcome to PropatiBox!',
    title: 'Welcome to PropatiBox.',
    greeting: `Hello ${data.name},`,
    paragraphs: [
      steps[data.role] ??
        'Open your dashboard to complete your profile and explore your workspace.',
    ],
    action: { label: 'Open your dashboard', url: '/dashboard' },
  });
}
