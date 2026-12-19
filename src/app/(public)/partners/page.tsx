import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import { ArrowRight, Search } from 'lucide-react';
import { industries } from '@/lib/partners';
import { PORTALS } from '@/lib/portal-registry';
import e from '../_components/editorial.module.css';
import s from './partners.module.css';
import { StartLabel } from './draft';

const url = PORTALS.partners.entryPath;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('partners');
  const title = t('title');
  const description = t('intro');
  return {
    title: { absolute: title }, description, alternates: { canonical: url },
    openGraph: { title, description, url, images: ['/images/partners/agent.webp'] },
  };
}

export default function PartnersPage() {
  const t = useTranslations('partners');
  return (
    <div className={`${e.page} ${s.portal}`} data-portal="partners">
      <header className={`${e.hero} ${s.hero}`}>
        <div className={e.wrap}>
          <h1>{t('title')}</h1>
          <p className={e.intro}>{t('intro')}</p>
        </div>
        <div aria-hidden className={`${e.scene} ${s.bridge}`} />
      </header>
      <section className={`${e.wrap} ${s.directory}`} aria-labelledby="industries">
        <div className={s.heading}>
          <h2 id="industries">{t('choose')}</h2>
          <Link className={e.link} href={url + '/track'}><Search size={16} aria-hidden />{t('track')}</Link>
        </div>
        <ul className={s.industries}>
          {industries.map((industry, index) => (
            <li key={industry}>
              <Link className={s.industry} href={url + '/' + industry} prefetch={false}>
                <span className={s.picture} data-industry={industry}>
                  <Image src={`/images/partners/${industry}.webp`} width={516} height={342} alt="" priority={index < 3} />
                </span>
                <span className={s.caption}>
                  <strong>{t(industry)}</strong>
                  <span><StartLabel industry={industry} /> <ArrowRight size={16} aria-hidden /></span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
