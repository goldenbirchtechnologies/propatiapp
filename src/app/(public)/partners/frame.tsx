import type { ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { type Industry, type PartnerReceipt, programmes } from '@/lib/partners';
import { usePublicSession } from '@/hooks/usePublicSession';
import e from '../_components/editorial.module.css';
import s from './partners.module.css';

export function Frame({ industry, children }: { industry?: Industry; children: ReactNode }) {
  const t = useTranslations();
  const { isSignedIn } = usePublicSession();
  const role = industry && programmes[industry].role;
  return (
    <div className={`${e.page} ${s.frame}`}>
      <div className={`${e.wrap} ${s.split}`}>
        <aside className={s.aside}>
          <Link className={e.link} href="/partners"><ArrowLeft size={16} aria-hidden />{t('partners.allIndustries')}</Link>
          <h1>{industry ? t(`partners.${industry}`) : t('partners.track')}</h1>
          {industry ? <Image src={`/images/partners/${industry}.webp`} width={516} height={342} alt="" priority />
            : <p className={e.intro}>{t('partners.lookup')}</p>}
          {role && isSignedIn !== undefined && (
            <div className={s.shortcut}>
              {!isSignedIn && <p>{t('partners.selfServe')}</p>}
              <Link className={e.link} href={isSignedIn ? '/dashboard' : '/sign-up?role=' + role}>
                {t(isSignedIn ? 'navigation.dashboard' : 'partners.create')}<ArrowRight size={16} aria-hidden />
              </Link>
            </div>
          )}
        </aside>
        <div className={s.form}>{children}</div>
      </div>
    </div>
  );
}

export function Receipt({ receipt }: { receipt: PartnerReceipt }) {
  const t = useTranslations();
  const format = useFormatter();
  return (
    <div className={s.receipt} role="status">
      <h2>{t(`partners.${receipt.status}`)}</h2>
      <p>{t('common.reference')}</p>
      <strong>{receipt.reference}</strong>
      <p>{t('common.lastUpdated')} · {format.dateTime(new Date(receipt.updatedAt), { dateStyle: 'medium', timeStyle: 'short' })}</p>
    </div>
  );
}
