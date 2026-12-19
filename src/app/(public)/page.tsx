import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { PORTAL_ORIGIN } from '@/lib/portal-registry';
import Homepage from './_components/homepage';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('front');
  const title = t('meta');
  const description = t('intro');
  return {
    title,
    description,
    alternates: { canonical: PORTAL_ORIGIN },
    openGraph: {
      title,
      description,
      url: PORTAL_ORIGIN,
      images: [PORTAL_ORIGIN + '/images/home/yaba.webp'],
    },
  };
}

export default function HomePage() {
  return <Homepage />;
}
