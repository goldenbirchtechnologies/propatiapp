'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  CalendarDays,
  FileSignature,
  ReceiptText,
  Zap,
  Wrench,
} from 'lucide-react';
import { PORTALS } from '@/lib/portal-registry';
import { roles, type Role } from './hero-section';
import PortalDirectory from './portal-directory';
import s from './home.module.css';

export function RepairStory() {
  const t = useTranslations();
  const [step, setStep] = useState(0);
  const stages = [
    [t('common.submitted'), t('account.new'), t('front.report')],
    [t('common.assigned'), t('common.assigned'), t('front.assign')],
    [t('common.inProgress'), t('common.inProgress'), t('front.work')],
    [t('front.confirm'), t('front.verify'), t('front.review')],
    [t('common.closed'), t('common.closed'), t('front.close')],
  ];
  const owner = [0, 1, 1, 0, 1][step];
  return (
    <section className={s.story} aria-labelledby="repair-heading">
      <div className={s.container}>
        <div className={s.storyGrid}>
          <div>
            <small className={s.eyebrow}>
              {t('navigation.maintenance')} · {t('front.example')}
            </small>
            <h2 id="repair-heading">{t('front.repair')}</h2>
            <p aria-live="polite">{stages[step][2]}</p>
            <div className={s.controls}>
              <button
                type="button"
                disabled={!step}
                onClick={() => setStep(step - 1)}
                aria-label={t('common.previous')}
              >
                <ArrowLeft size={20} />
              </button>
              <span>
                {step + 1} / {stages.length}
              </span>
              <button
                type="button"
                disabled={step === 4}
                onClick={() => setStep(step + 1)}
                aria-label={t('common.next')}
              >
                <ArrowRight size={20} />
              </button>
            </div>
          </div>
          <div className={s.ticket}>
            <div className={s.ticketHead}>
              <Wrench size={21} />
              <strong>{t('front.tap')}</strong>
              <span>Yaba, Lagos</span>
            </div>
            <div className={s.sides} aria-live="polite">
              {[t('front.tenant'), t('front.estate_manager')].map((role, i) => (
                <div key={role} data-active={i === owner}>
                  <div className={s.space}>
                    {i === owner && (
                      <motion.strong
                        layoutId="repair-unit"
                        transition={{ duration: 0.28, ease: [0.23, 1, 0.32, 1] }}
                      >
                        {t('front.unit')}
                      </motion.strong>
                    )}
                  </div>
                  <span>{role}</span>
                  <strong key={step}>{stages[step][i]}</strong>
                </div>
              ))}
            </div>
            <div className={s.track} role="group" aria-label={t('common.status')}>
              {stages.map(([name], i) => (
                <button
                  type="button"
                  key={name}
                  aria-label={name}
                  onClick={() => setStep(i)}
                  aria-pressed={step === i}
                  data-done={step > i}
                >
                  <span>{step > i ? <Check size={15} /> : i + 1}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function Services({ signedIn }: { signedIn: boolean }) {
  const t = useTranslations();
  const [active, setActive] = useState(0);
  const items = [
    {
      icon: FileSignature,
      title: t('front.signed'),
      text: t('front.signInfo'),
      name: t('navigation.digitalAgreements'),
      rows: [
        [t('front.landlord'), t('front.signature')],
        [t('front.tenant'), t('common.pending')],
      ],
      links: [
        ['/agreements#calculator-title', t('front.stamp')],
        ['/agreements', t('navigation.digitalAgreements')],
        ...(signedIn ? [['/agreements/mine', t('navigation.myAgreements')]] : []),
      ],
    },
    {
      icon: ReceiptText,
      title: t('front.income'),
      text: t('front.incomeInfo'),
      name: t('navigation.rentAndPayments'),
      rows: [
        [t('portals.annual'), '₦2,400,000'],
        [t('common.serviceCharge'), '₦180,000'],
        [t('workspace.receipt'), t('common.paid')],
      ],
      links: [['/pricing?role=estate_manager#fees', t('front.fees')]],
    },
    {
      icon: Zap,
      title: t('front.meter'),
      text: t('front.meterInfo'),
      name: t('navigation.electricity'),
      rows: [
        [t('front.unit'), '•••• 7823'],
        [t('front.purchase'), '₦15,000'],
        [t('workspace.receipt'), t('common.paid')],
      ],
      links: [['/pricing?role=landlord', t('front.plans', { role: t('front.landlord') })]],
    },
    {
      icon: CalendarDays,
      title: t('front.host'),
      text: t('front.hostInfo'),
      name: t('portals.stays'),
      rows: [
        [t('front.nextUnit'), t('front.stayDates')],
        [t('navigation.guests'), '2'],
        [t('front.clean'), t('common.scheduled')],
      ],
      links: [
        [PORTALS.shortlets.entryPath, t('portals.book')],
        ['/pricing?role=estate_manager', t('front.plans', { role: t('front.estate_manager') })],
      ],
    },
  ];
  return (
    <section className={s.services} aria-labelledby="services-title">
      <h2 id="services-title">{t('front.services')}</h2>
      <div className={s.serviceGrid}>
        {items.map(({ title, text, icon: Icon, links, name, rows }, i) => (
          <div className={s.serviceRow} key={name}>
            <button
              type="button"
              aria-expanded={active === i}
              aria-controls={'detail-' + i}
              onClick={() => setActive(i)}
            >
              <span>{title}</span>
              <ArrowRight size={19} />
            </button>
            <p>{text}</p>
            <div hidden={active !== i} className={s.detail} id={'detail-' + i}>
              <div className={s.between}>
                <Icon size={28} />
                <small>{t('front.example')}</small>
              </div>
              <h3>{name}</h3>
              <dl>
                {rows.map(([key, value]) => (
                  <div className={s.between} key={key}>
                    <dt>{key}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
              <div className={s.inlineLinks}>
                {links.map(([href, label]) => (
                  <Link href={href} key={href}>
                    {label}
                    <ArrowUpRight size={15} />
                  </Link>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export function Join({ role, signedIn }: { role?: Role; signedIn: boolean }) {
  const t = useTranslations();
  return (
    <section className={s.join} aria-labelledby="join-heading">
      <div className={s.joinGrid}>
        <div>
          <h2 id="join-heading">{t('front.manage')}</h2>
          <p>{t('front.team')}</p>
          <div className={s.inlineLinks}>
            {signedIn && (
              <Link className={s.primary} href="/dashboard">
                {t('front.open')} <ArrowRight size={16} />
              </Link>
            )}
            <Link className={s.link} href={role ? '/pricing?role=' + role : '/pricing'}>
              {t('front.comparePlans')} <ArrowUpRight size={16} />
            </Link>
          </div>
        </div>
        <div className={s.roleLinks}>
          {roles.map((r) => (
            <Link key={r} href={(signedIn ? '/pricing' : '/sign-up') + '?role=' + r}>
              <strong>{t(`front.${r}`)}</strong>
              <span>{signedIn ? t('front.comparePlans') : t(`front.${r}Action`)}</span>
              <ArrowUpRight size={18} />
            </Link>
          ))}
        </div>
      </div>
      <div className={s.partner}>
        <div>
          <h3>{t('navigation.partnerWithUs')}</h3>
          <p>{t('front.partners')}</p>
        </div>
        <div className={s.inlineLinks}>
          <Link className={s.link} href={PORTALS.partners.entryPath}>
            {t('navigation.partnerWithUs')} <ArrowUpRight size={15} />
          </Link>
          <Link href="/partners/track">{t('partners.track')}</Link>
        </div>
      </div>
      <PortalDirectory />
      <div className={s.inlineLinks}>
        <Link href="/how-it-works#steps">
          {t('navigation.howItWorks')} <ArrowUpRight size={15} />
        </Link>
        <Link href="/contact-us">
          {t('public.talkToOurTeam')} <ArrowUpRight size={15} />
        </Link>
      </div>
    </section>
  );
}
