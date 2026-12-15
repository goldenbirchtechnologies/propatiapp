'use client';

import { useTranslations } from 'next-intl';
import { useStaticLabel } from '@/i18n/labels';
import biz from '@/components/agent/workspace/business.module.css';
import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import {
  Building2,
  Store,
  ChartNoAxesCombined,
  Users,
  MessagesSquare,
  ClipboardList,
  Columns3,
  Handshake,
  Files,
  Zap,
  Wrench,
  KeyRound,
  ClipboardCheck,
  FolderOpen,
  Wallet,
  LayoutDashboard,
  BookOpen,
  ArrowUpFromLine,
  Receipt,
  FileText,
  CreditCard,
  UserRound,
  BadgeCheck,
  Star,
} from 'lucide-react';
import { cn } from '@/lib/utils';

type Tab = { label: string; href: string };

const groups: Array<{ match: (path: string) => boolean; eyebrow: string; title: string; tabs: Tab[] }> = [
  {
    match: (path) => /^\/dashboard\/agent\/(profile|verifications|reputation)\/?$/.test(path),
    eyebrow: 'Account',
    title: 'Agent account',
    tabs: [
      { label: 'Profile', href: '/dashboard/agent/profile' },
      { label: 'Verifications', href: '/dashboard/agent/verifications' },
      { label: 'Reputation', href: '/dashboard/agent/reputation' },
    ],
  },
  {
    match: (path) =>
      path.startsWith('/dashboard/agent/listings') ||
      path.startsWith('/dashboard/agent/market') ||
      path.startsWith('/dashboard/agent/analytics'),
    eyebrow: 'Business management',
    title: 'Marketing',
    tabs: [
      { label: 'My listings', href: '/dashboard/agent/listings' },
      { label: 'Marketplace', href: '/dashboard/agent/market' },
      { label: 'Listing analytics', href: '/dashboard/agent/analytics' },
    ],
  },
  {
    match: (path) =>
      [
        '/clients',
        '/leads',
        '/applications',
        '/pipeline',
        '/deals',
        '/agreements',
        '/buy',
        '/sell',
        '/rents',
      ].some((part) => path.startsWith(`/dashboard/agent${part}`)),
    eyebrow: 'Business management',
    title: 'Clients & deals',
    tabs: [
      { label: 'Clients', href: '/dashboard/agent/clients' },
      { label: 'Leads & enquiries', href: '/dashboard/agent/leads' },
      { label: 'Applications', href: '/dashboard/agent/applications' },
      { label: 'Pipelines', href: '/dashboard/agent/pipeline' },
      { label: 'All deals', href: '/dashboard/agent/deals' },
      { label: 'Agreements', href: '/dashboard/agent/agreements' },
    ],
  },
  {
    match: (path) =>
      ['/maintenance', '/turnover', '/inspections', '/documents', '/collections', '/electricity'].some(
        (part) => path.startsWith(`/dashboard/agent${part}`)
      ),
    eyebrow: 'Business management',
    title: 'Property operations',
    tabs: [
      { label: 'Electricity', href: '/dashboard/agent/electricity' },
      { label: 'Maintenance', href: '/dashboard/agent/maintenance' },
      { label: 'Turnover tasks', href: '/dashboard/agent/turnover' },
      { label: 'Inspections', href: '/dashboard/agent/inspections' },
      { label: 'Documents', href: '/dashboard/agent/documents' },
      { label: 'Rent collection', href: '/dashboard/agent/collections' },
    ],
  },
  {
    match: (path) =>
      path.startsWith('/dashboard/agent/short-let') ||
      path.startsWith('/dashboard/agent/earnings/short-let'),
    eyebrow: 'Business management',
    title: 'Shortlet management',
    tabs: [
      { label: 'Overview', href: '/dashboard/agent/short-let' },
      { label: 'Reservations', href: '/dashboard/agent/short-let/reservations' },
      { label: 'Availability', href: '/dashboard/agent/short-let/calendar' },
      { label: 'Guests', href: '/dashboard/agent/short-let/guests' },
      { label: 'Payments & earnings', href: '/dashboard/agent/earnings/short-let' },
    ],
  },
  {
    match: (path) =>
      [
        '/commissions',
        '/commission-ledger',
        '/withdrawals',
        '/invoices',
        '/statements',
        '/payments',
        '/receipts',
      ].some((part) => path.startsWith(`/dashboard/agent${part}`)),
    eyebrow: 'Financials',
    title: 'Finance',
    tabs: [
      { label: 'Overview', href: '/dashboard/agent/commissions' },
      { label: 'Commission ledger', href: '/dashboard/agent/commission-ledger' },
      { label: 'Withdrawals', href: '/dashboard/agent/withdrawals' },
      { label: 'Invoices', href: '/dashboard/agent/invoices' },
      { label: 'Statements', href: '/dashboard/agent/statements' },
      { label: 'Payment records', href: '/dashboard/agent/payments' },
    ],
  },
];

const icons = {
  commissions: LayoutDashboard,
  'commission-ledger': BookOpen,
  withdrawals: ArrowUpFromLine,
  invoices: Receipt,
  statements: FileText,
  payments: CreditCard,
  profile: UserRound,
  verifications: BadgeCheck,
  reputation: Star,
  listings: Building2,
  market: Store,
  analytics: ChartNoAxesCombined,
  clients: Users,
  leads: MessagesSquare,
  applications: ClipboardList,
  pipeline: Columns3,
  deals: Handshake,
  agreements: Files,
  electricity: Zap,
  maintenance: Wrench,
  turnover: KeyRound,
  inspections: ClipboardCheck,
  documents: FolderOpen,
  collections: Wallet,
};

function TabRow({
  tabs,
  label,
  active,
  sub = false,
}: {
  tabs: Tab[];
  label: string;
  active: string;
  sub?: boolean;
}) {
  const localLabel = useStaticLabel();

  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const row = ref.current;
    const item = row?.querySelector<HTMLElement>('[aria-current]');
    if (!row || !item) return;
    const centerActive = () => {
      row.scrollLeft = item.offsetLeft - (row.clientWidth - item.offsetWidth) / 2;
    };
    centerActive();
    const observer = new ResizeObserver(centerActive);
    observer.observe(row);
    observer.observe(item);
    return () => observer.disconnect();
  }, [active]);
  return (
    <nav ref={ref} aria-label={localLabel(label)} className={sub ? biz.subnav : biz.tabs}>
      {tabs.map(({ href, label }) => {
        const Icon = icons[href.split('/').pop() as keyof typeof icons];
        return (
          <Link key={href} href={href} aria-current={active === href ? 'page' : undefined}>
            {!sub && Icon && <Icon size={16} aria-hidden />}
            {localLabel(label)}
          </Link>
        );
      })}
    </nav>
  );
}

export default function AgentWorkspaceNavigation({ userRole }: { userRole?: string }) {
  const copyText = useTranslations();

  const localLabel = useStaticLabel();

  const pathname = usePathname();
  const params = useSearchParams();
  if (userRole !== 'agent') return null;
  const group = groups.find((entry) => entry.match(pathname));
  if (!group) return null;
  const isPipeline =
    pathname.startsWith('/dashboard/agent/pipeline') ||
    pathname.startsWith('/dashboard/agent/buy') ||
    pathname.startsWith('/dashboard/agent/sell') ||
    pathname.startsWith('/dashboard/agent/rents');
  const pipelineTabs: Tab[] = [
    { label: 'Overview', href: '/dashboard/agent/pipeline' },
    { label: 'Sales', href: '/dashboard/agent/pipeline?type=sale' },
    { label: 'Rent', href: '/dashboard/agent/rents' },
    { label: 'Share', href: '/dashboard/agent/pipeline?type=share' },
    { label: 'Short-let', href: '/dashboard/agent/pipeline?type=short_let' },
    { label: 'Buy', href: '/dashboard/agent/buy' },
    { label: 'Sell', href: '/dashboard/agent/sell' },
  ];
  const active = group.tabs.find(
    (tab) => pathname === tab.href || pathname.startsWith(tab.href + '/')
  )?.href;
  if (
    ['Marketing', 'Clients & deals', 'Property operations', 'Agent account'].includes(group.title) ||
    (group.title === 'Finance' && active)
  ) {
    const pipeline = '/dashboard/agent/pipeline';
    const type = params.get('type');
    return (
      <div className={biz.navigation}>
        <TabRow label={group.title} tabs={group.tabs} active={isPipeline ? pipeline : (active ?? '')} />
        {isPipeline && (
          <TabRow
            sub
            label="Pipeline type"
            tabs={pipelineTabs}
            active={pathname === pipeline && type ? pipeline + '?type=' + type : pathname}
          />
        )}
      </div>
    );
  }
  return (
    <div className="border-b border-border bg-background px-4 sm:px-6 lg:px-8">
      <div className="mx-auto flex max-w-7xl items-center gap-3">
        <nav
          className="flex min-w-0 flex-1 gap-1 overflow-x-auto py-2"
          aria-label={copyText('workflow.navigation', { value: group.title })}
        >
          {group.tabs.map((tab) => (
            <Link
              key={tab.href}
              href={tab.href}
              className={cn(
                'shrink-0 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors',
                pathname === tab.href || pathname.startsWith(tab.href + '/')
                  ? 'border-primary text-primary'
                  : 'border-transparent text-muted-foreground hover:border-border hover:text-foreground'
              )}
            >
              {localLabel(tab.label)}
            </Link>
          ))}
        </nav>
      </div>
    </div>
  );
}
