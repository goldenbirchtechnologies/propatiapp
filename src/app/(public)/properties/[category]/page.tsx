import { notFound } from 'next/navigation';
import MarketplacePage from '@/components/properties/MarketplacePage';
import { categories, type Category } from '@/components/properties/marketplace';
import { DiscoveryPortal, discoveryMetadata } from '../../_components/discovery-portal';

type Props = { params: Promise<{ category: string }> };

function readCategory(value: string): Category {
  if (value === 'all' || !Object.hasOwn(categories, value)) notFound();
  return value as Category;
}

export async function generateMetadata({ params }: Props) {
  const category = readCategory((await params).category);
  if (category === 'buy') return discoveryMetadata('homes');
  if (category === 'rent') return discoveryMetadata('rentals');
  const label = category.replace('-', ' ');
  return {
    title: `${label.replace(/\b\w/g, c => c.toUpperCase())} properties | Propatibox`,
    description: `Browse ${label} properties across Nigeria.`,
    alternates: { canonical: categories[category].path },
  };
}

export default async function PropertyCategoryPage({ params }: Props) {
  const category = readCategory((await params).category);
  if (category === 'buy') return <DiscoveryPortal id="homes" />;
  if (category === 'rent') return <DiscoveryPortal id="rentals" />;
  return <MarketplacePage initialCategory={category} />;
}
