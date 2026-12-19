import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from './render-localized';
import PartnersPage from '@/app/(public)/partners/page';
import { PartnerFlow } from '@/app/(public)/partners/partner-flow';
import { industries, programmes } from '@/lib/partners';
import en from '../../messages/en.json';

vi.mock('next-intl/server', () => ({ getTranslations: vi.fn() }));
vi.mock('@/hooks/usePublicSession', () => ({ usePublicSession: () => ({ isSignedIn: false }) }));

describe('partners portal', () => {
  it.each(['en', 'ha', 'ig', 'yo'] as const)('links every industry and tracking in %s', locale => {
    const html = renderToStaticMarkup(<PartnersPage />, locale);
    for (const industry of industries) {
      expect(html).toContain(`href="/partners/${industry}"`);
      expect(html).toContain(`/images/partners/${industry}.webp`);
    }
    expect(html).toContain('href="/partners/track"');
    expect(html).not.toContain('partners.');
  });

  it.each(industries)('offers relevant goals to %s visitors and only supports real signup roles', industry => {
    const html = renderToStaticMarkup(<PartnerFlow industry={industry} />);
    for (const goal of programmes[industry].goals) expect(html).toContain(en.partners[goal]);
    if (industry === 'manager') expect(html).toContain('href="/sign-up?role=estate_manager"');
    else if (industry === 'landlord' || industry === 'agent') expect(html).toContain('href="/sign-up?role=' + industry + '"');
    else expect(html).not.toContain('/sign-up?role=');
  });
});
