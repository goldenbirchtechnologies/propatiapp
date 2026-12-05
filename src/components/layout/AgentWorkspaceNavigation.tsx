'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Plus } from 'lucide-react';
import { cn } from '@/lib/utils';

type Tab = { label: string; href: string };

const groups: Array<{ match: (path: string) => boolean; eyebrow: string; title: string; tabs: Tab[]; action?: Tab }> = [
  {
    match: (path) => path.startsWith('/dashboard/agent/listings') || path.startsWith('/dashboard/agent/market') || path.startsWith('/dashboard/agent/analytics'),
    eyebrow: 'Business management', title: 'Marketing',
    tabs: [{ label: 'My listings', href: '/dashboard/agent/listings' }, { label: 'Marketplace', href: '/dashboard/agent/market' }, { label: 'Listing analytics', href: '/dashboard/agent/analytics' }],
    action: { label: 'Create listing', href: '/dashboard/agent/listings/new' },
  },
  {
    match: (path) => ['/clients', '/leads', '/applications', '/pipeline', '/deals', '/agreements'].some((part) => path.startsWith(`/dashboard/agent${part}`)),
    eyebrow: 'Business management', title: 'Clients & deals',
    tabs: [{ label: 'Overview', href: '/dashboard/agent/clients' }, { label: 'Clients', href: '/dashboard/agent/clients' }, { label: 'Leads & enquiries', href: '/dashboard/agent/leads' }, { label: 'Applications', href: '/dashboard/agent/applications' }, { label: 'Pipelines', href: '/dashboard/agent/pipeline' }, { label: 'All deals', href: '/dashboard/agent/deals' }, { label: 'Agreements', href: '/dashboard/agent/agreements' }],
  },
  {
    match: (path) => ['/maintenance', '/turnover', '/inspections', '/documents', '/collections'].some((part) => path.startsWith(`/dashboard/agent${part}`)),
    eyebrow: 'Business management', title: 'Property operations',
    tabs: [{ label: 'Maintenance', href: '/dashboard/agent/maintenance' }, { label: 'Turnover tasks', href: '/dashboard/agent/turnover' }, { label: 'Inspections', href: '/dashboard/agent/inspections' }, { label: 'Documents', href: '/dashboard/agent/documents' }, { label: 'Rent collection', href: '/dashboard/agent/collections' }],
  },
  {
    match: (path) => path.startsWith('/dashboard/agent/short-let') || path.startsWith('/dashboard/agent/earnings/short-let'),
    eyebrow: 'Business management', title: 'Shortlet management',
    tabs: [{ label: 'Overview', href: '/dashboard/agent/short-let' }, { label: 'Reservations', href: '/dashboard/agent/short-let/reservations' }, { label: 'Availability', href: '/dashboard/agent/short-let/calendar' }, { label: 'Guests', href: '/dashboard/agent/short-let/guests' }, { label: 'Payments & earnings', href: '/dashboard/agent/earnings/short-let' }],
  },
  {
    match: (path) => ['/commissions', '/commission-ledger', '/withdrawals', '/invoices', '/statements', '/payments', '/receipts', '/rents'].some((part) => path.startsWith(`/dashboard/agent${part}`)),
    eyebrow: 'Financials', title: 'Finance',
    tabs: [{ label: 'Overview', href: '/dashboard/agent/commissions' }, { label: 'Commission ledger', href: '/dashboard/agent/commission-ledger' }, { label: 'Withdrawals', href: '/dashboard/agent/withdrawals' }, { label: 'Invoices', href: '/dashboard/agent/invoices' }, { label: 'Statements', href: '/dashboard/agent/statements' }, { label: 'Payment records', href: '/dashboard/agent/payments' }],
  },
];

function isActive(pathname: string, search: string, href: string) {
  const [hrefPath, hrefQuery] = href.split('?');
  if (hrefQuery) return pathname === hrefPath && search === hrefQuery;
  return pathname === hrefPath || pathname.startsWith(`${hrefPath}/`);
}

export default function AgentWorkspaceNavigation({ userRole }: { userRole?: string }) {
  const pathname = usePathname();
  const search = typeof window !== 'undefined' ? window.location.search.replace(/^\?/, '') : '';
  if (userRole !== 'agent') return null;
  const group = groups.find((entry) => entry.match(pathname));
  if (!group) return null;
  const isPipeline = pathname.startsWith('/dashboard/agent/pipeline') || pathname.startsWith('/dashboard/agent/buy') || pathname.startsWith('/dashboard/agent/sell');
  const pipelineTabs: Tab[] = [{ label: 'Sales', href: '/dashboard/agent/pipeline?type=sale' }, { label: 'Rent', href: '/dashboard/agent/pipeline?type=rental' }, { label: 'Share', href: '/dashboard/agent/pipeline?type=share' }, { label: 'Short-let', href: '/dashboard/agent/pipeline?type=short_let' }, { label: 'Buy', href: '/dashboard/agent/buy' }, { label: 'Sell', href: '/dashboard/agent/sell' }];
  return (
    <div className="border-b border-border bg-background px-4 pt-5 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <div className="flex items-end justify-between gap-4">
          <div><p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">{group.eyebrow}</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground">{group.title}</h1></div>
          {group.action && <Link href={group.action.href} className="hidden shrink-0 items-center gap-2 rounded-lg bg-primary px-3.5 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 sm:inline-flex"><Plus className="h-4 w-4" />{group.action.label}</Link>}
        </div>
        <nav className="mt-5 flex max-w-full gap-1 overflow-x-auto" aria-label={`${group.title} navigation`}>
          {group.tabs.map((tab) => <Link key={tab.href} href={tab.href} className={cn('shrink-0 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors', isActive(pathname, search, tab.href) ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:border-border hover:text-foreground')}>{tab.label}</Link>)}
        </nav>
        {isPipeline && <nav className="flex max-w-full gap-1 overflow-x-auto border-t border-border/70 py-2" aria-label="Pipeline type"><span className="mr-2 self-center text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Pipeline</span>{pipelineTabs.map((tab) => <Link key={tab.href} href={tab.href} className={cn('shrink-0 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors', isActive(pathname, search, tab.href) ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}>{tab.label}</Link>)}</nav>}
      </div>
    </div>
  );
}
