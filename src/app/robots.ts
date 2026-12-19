import type { MetadataRoute } from 'next';
import { PORTAL_ORIGIN } from '@/lib/portal-registry';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{
      userAgent: '*',
      allow: ['/'],
      disallow: ['/api/', '/dashboard', '/sign-in', '/sign-up', '/onboarding', '/admin', '/orgs/', '/account/', '/payment/'],
      crawlDelay: 1,
    }],
    sitemap: new URL('/sitemap.xml', PORTAL_ORIGIN).href,
  };
}
