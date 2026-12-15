'use client';

import { useTranslations } from 'next-intl';
import { useStaticLabel } from '@/i18n/labels';
import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { ArrowLeft, ChevronRight, House } from 'lucide-react';
import type { NavItem } from '@/lib/navigation';
import styles from './tenant-workspace.module.css';

const home = '/dashboard/tenant';

export function TenantBreadcrumb({
  parent,
  current,
  detail,
  pathname,
}: {
  parent?: NavItem;
  current?: NavItem;
  detail?: string;
  pathname: string;
}) {
  const copyText = useTranslations();
  const localLabel = useStaticLabel();

  const back = pathname.endsWith('/sign')
    ? pathname.slice(0, -5)
    : detail
      ? current?.href
      : current !== parent
        ? parent?.href
        : home;
  const label = pathname.endsWith('/sign')
    ? 'Agreement'
    : detail
      ? current?.label
      : current !== parent
        ? parent?.label
        : 'Tenant';
  return (
    <nav aria-label={copyText('workspace.breadcrumb')} className={styles.trail}>
      <Link
        data-back={back !== home}
        href={back || home}
        aria-label={back === home ? copyText('navigation.tenantDashboard') : localLabel(label)}
      >
        {back === home ? <House size={15} aria-hidden /> : <ArrowLeft size={16} aria-hidden />}
        <span>{localLabel(label)}</span>
      </Link>
      <ChevronRight size={14} aria-hidden />
      <strong aria-current="page">{localLabel(detail || current?.label) || copyText('navigation.dashboard')}</strong>
    </nav>
  );
}

// Resolve sibling links against the same items used by the drawer and command palette.
const related = [
  ['search', 'saved', 'applications', 'reservations'],
  ['profile', 'settings'],
  ['maintenance', 'electricity'],
  ['payments', 'wallet'],
];

const shortLabels: Record<string, string> = {
  payments: 'Payments',
  overdue: 'Overdue',
  methods: 'Methods',
  maintenance: 'Requests',
  emergency: 'Emergency',
  protocol: 'Protocol',
  profile: 'Profile',
  mfa: 'Security',
  verification: 'Verification',
  documents: 'Documents',
  search: 'Search',
  saved: 'Saved',
};

export function TenantSections({
  items,
  parent,
  current,
}: {
  items: NavItem[];
  parent?: NavItem;
  current?: NavItem;
}) {
  const copyText = useTranslations();
  const localLabel = useStaticLabel();

  const active = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    const link = active.current;
    const strip = link?.parentElement;
    if (!strip || !link) return;
    const updateEdges = () => {
      strip.dataset.left = String(strip.scrollLeft > 1);
      strip.dataset.right = String(strip.scrollWidth - strip.clientWidth - strip.scrollLeft > 1);
    };
    const observer = new ResizeObserver(() => {
      strip.scrollLeft = link.offsetLeft - (strip.clientWidth - link.offsetWidth) / 2;
      updateEdges();
    });
    observer.observe(strip);
    strip.addEventListener('scroll', updateEdges);
    return () => {
      observer.disconnect();
      strip.removeEventListener('scroll', updateEdges);
    };
  }, [current?.href]);
  const group = related.find((paths) => paths.some((path) => parent?.href === home + '/' + path));
  if (!group) return null;
  const links = group.flatMap((path) => {
    const item = items.find((entry) => entry.href === home + '/' + path);
    return item ? [item, ...(item.children ?? [])] : [];
  });
  return (
    <nav className={styles.sections} aria-label={copyText('navigation.relatedPages')}>
      {links.map((item) => {
        const selected = current?.href === item.href;
        return (
          <Link
            key={item.href}
            href={item.href!}
            ref={selected ? active : undefined}
            aria-current={selected ? 'page' : undefined}
          >
            {item.icon}
            {localLabel(shortLabels[item.href!.split('/').pop()!] || item.label)}
          </Link>
        );
      })}
    </nav>
  );
}
