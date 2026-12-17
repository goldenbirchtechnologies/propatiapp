import { describe, expect, it } from 'vitest';
import {
  renderApplicationStatusEmail,
  type ApplicationStatusEmailData,
} from '@/lib/email/templates';

const fixture = {
  propertyTitle: 'House <7>',
  applicantName: 'Ada & Co',
  recipientName: 'Ada',
  applicationUrl: 'https://example.test/applications/abc?view=detail&from=email',
  reason: 'The unit <7> is already occupied.',
};

describe('application status email', () => {
  it.each<[ApplicationStatusEmailData['applicationStatus'], string]>([
    ['pending', 'ready to review'],
    ['under_review', 'under review'],
    ['accepted', 'accepted'],
    ['rejected', 'declined'],
    ['withdrawn', 'withdrawn'],
  ])('renders the %s decision in HTML and plain text', (applicationStatus, heading) => {
    const { html, text, subject } = renderApplicationStatusEmail({ ...fixture, applicationStatus });
    expect(subject).toContain(heading);
    expect(html).toContain('/brand/propatibox-logo-light.png');
    expect(html).toContain('House &lt;7&gt;');
    expect(html).toContain('Ada &amp; Co');
    expect(html).toContain('?view=detail&amp;from=email');
    expect(text).toContain(fixture.applicationUrl);
    expect(text).toContain('House <7>');
    expect(text.includes(fixture.reason)).toBe(applicationStatus === 'rejected');
  });
});
