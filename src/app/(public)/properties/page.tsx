import { getTranslations } from 'next-intl/server';
import MarketplacePage from '@/components/properties/MarketplacePage';

export async function generateMetadata() {
  const copyText = await getTranslations();
  return {
    title: copyText('discovery.propertiesInNigeriaPropatibox'),
    description: copyText('discovery.discoverVerifiedPropertiesForSaleRentAndShortLet'),
    alternates: { canonical: '/properties' },
  };
}
export default function PropertiesPage() { return <MarketplacePage initialCategory="all" />; }
