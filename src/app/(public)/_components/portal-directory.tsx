import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { ArrowUpRight, House, KeyRound, BriefcaseBusiness, BedDouble } from 'lucide-react';
import { PORTALS } from '@/lib/portal-registry';
import styles from './home.module.css';

export default function PortalDirectory() {
  const t = useTranslations('portals');
  const entries = [
    { href: PORTALS.homes.entryPath, Icon: House, name: t('homes'), detail: t('buy') },
    { href: PORTALS.rentals.entryPath, Icon: KeyRound, name: t('rentals'), detail: t('rent') },
    { href: PORTALS.shortlets.entryPath, Icon: BedDouble, name: t('stays'), detail: t('book') },
    { href: '/dashboard', Icon: BriefcaseBusiness, name: t('workspace'), detail: t('manage') },
  ];
  return (
    <nav className={styles.directory} aria-label={t('explore')}>
      {entries.map(({ href, Icon, name, detail }) => (
        <Link key={href} href={href} prefetch={false}>
          <Icon size={24} strokeWidth={1.65} aria-hidden />
          <span><strong>{name}</strong><small>{detail}</small></span>
          <ArrowUpRight size={17} aria-hidden />
        </Link>
      ))}
    </nav>
  );
}
