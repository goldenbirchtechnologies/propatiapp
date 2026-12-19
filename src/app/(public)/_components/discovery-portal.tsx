import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import MarketplacePage from '@/components/properties/MarketplacePage';
import { PORTALS, PORTAL_ORIGIN } from '@/lib/portal-registry';

type DiscoveryId = 'homes' | 'rentals';

export async function discoveryMetadata(id: DiscoveryId): Promise<Metadata> {
  const portal = PORTALS[id];
  const t = await getTranslations('discovery');
  const title = `${id === 'homes' ? t('homesForSale') : t('homesForRent')} ${t('inNigeria')}`;
  const canonical = new URL(portal.entryPath, PORTAL_ORIGIN).href;
  return {
    title,
    description: portal.description,
    alternates: { canonical },
    openGraph: {
      title, description: portal.description, url: canonical, siteName: 'PropatiBox',
      images: [new URL(id === 'homes' ? '/images/home/architecture.webp' : '/images/home/interior.webp', PORTAL_ORIGIN).href],
    },
  };
}

export function DiscoveryPortal({ id }: { id: DiscoveryId }) {
  return <MarketplacePage initialCategory={PORTALS[id].category} />;
}
