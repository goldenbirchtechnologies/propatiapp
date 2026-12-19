import type { MetadataRoute } from 'next';
import { getPublicPortals, PORTAL_ORIGIN } from '@/lib/portal-registry';

/** Stable, canonical pages owned by the public site. Keep pilots and search variants out. */
export default function sitemap(): MetadataRoute.Sitemap {
  const paths = new Set<string>();
  for (const portal of getPublicPortals()) {
    if (portal.status === 'active' && portal.entryPath) paths.add(portal.entryPath);
  }
  for (const path of [
    '/properties', '/mortgage-calculator', '/pricing', '/how-it-works',
    '/about-us', '/contact-us', '/careers', '/press',
  ]) paths.add(path);
  return [...paths].map(path => ({ url: new URL(path, PORTAL_ORIGIN).href }));
}
