'use client';

import { useTranslations } from 'next-intl';
import { motion } from 'motion/react';
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Clock3,
  KeyRound,
  MapPin,
  UsersRound,
  Wrench,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import s from './home.module.css';

export const roles = ['landlord', 'agent', 'estate_manager', 'tenant'] as const;
export type Role = (typeof roles)[number];
const icons = [KeyRound, UsersRound, Building2, CalendarDays];
const indicators = [CheckCircle2, CalendarDays, Wrench, Clock3];
type Props = { role?: Role; onChoose: (role: Role) => void; signedIn: boolean };

export default function HeroSection({ role, onChoose, signedIn }: Props) {
  const t = useTranslations('front');
  const n = useTranslations('navigation');
  const current = role ?? 'landlord';
  const year = useTranslations('comparisonFields')('year');
  const records = {
    landlord: [
      [t('unit'), '₦2,400,000 / ' + year, t('paid')],
      [t('nextUnit'), '—', t('vacant')],
    ],
    agent: [
      [t('enquiry'), t('saturday'), t('viewing')],
      [t('follow'), t('monday'), t('planned')],
    ],
    estate_manager: [
      [t('tap'), t('plumber'), t('progress')],
      [t('building'), t('inspection'), t('planned')],
    ],
    tenant: [
      [t('lease'), '₦2,400,000', t('receipt')],
      [t('tap'), t('plumber'), t('progress')],
    ],
  };
  return (
    <section className={s.hero} aria-labelledby="home-title">
      <div className={s.lead}>
        <h1 id="home-title">
          {t('headline')} <span>{t('promise')}</span>
        </h1>
        <p>{t('intro')}</p>
        <div className={s.actions}>
          <Link
            className={s.primary}
            href={signedIn ? '/dashboard' : role ? '/sign-up?role=' + role : '/sign-up'}
          >
            {signedIn ? t('open') : role ? t(`${role}Action`) : n('getStarted')}{' '}
            <ArrowUpRight size={18} />
          </Link>
          <Link href="/properties" className={s.link}>
            {t('browse')} <ArrowRight size={17} />
          </Link>
        </div>
      </div>
      <div className={s.roles} role="group" aria-label={t('choose')}>
        {roles.map((id, index) => {
          const Icon = icons[index];
          return (
            <button
              type="button"
              key={id}
              aria-pressed={id === current}
              aria-controls="workspace-preview"
              onClick={() => onChoose(id)}
            >
              {id === current && (
                <motion.span
                  className={s.activeRole}
                  layoutId="home-role"
                  transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
                />
              )}
              <Icon size={20} strokeWidth={1.65} />
              <strong>{t(id)}</strong>
              <span>{t(`${id}Benefit`)}</span>
              <ChevronRight size={16} />
            </button>
          );
        })}
      </div>
      <div className={s.showcase} id="workspace-preview">
        <div className={s.building}>
          <Image
            src="/images/home/yaba.webp"
            alt={t('art')}
            width={1774}
            height={887}
            priority
            sizes="(max-width: 800px) 100vw, 700px"
          />
          <span className={s.pin}>
            <MapPin size={14} />
            {t('unit')}
          </span>
        </div>
        <div className={s.desk}>
          <div className={s.deskHead}>
            <strong>{t('address')}</strong>
            <small>{t('example')}</small>
          </div>
          <div className={s.pages} aria-live="polite" aria-atomic="true">
            {roles.map((id, index) => {
              const Indicator = indicators[index];
              return (
                <div key={id} aria-hidden={id !== current} className={s.page}>
                  <div className={s.sheet}>
                    {records[id].map(([label, detail, status], i) => (
                      <div className={s.record} key={label}>
                        <strong>{label}</strong>
                        <span>{detail}</span>
                        <span>
                          {i === 0 && <Indicator size={15} />}
                          {status}
                        </span>
                      </div>
                    ))}
                    <p>{t(`${id}Copy`)}</p>
                  </div>
                </div>
              );
            })}
          </div>
          <Link className={s.link} href={'/pricing?role=' + current}>
            {t('plans', { role: t(current) })} <ArrowUpRight size={15} />
          </Link>
        </div>
      </div>
    </section>
  );
}
