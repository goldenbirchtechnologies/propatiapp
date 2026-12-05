'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Command, Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';

type CommandItem = { label: string; group: string; href: string; keywords?: string };

const AGENT_COMMANDS: CommandItem[] = [
  { label: 'Dashboard', group: 'Main', href: '/dashboard/agent' },
  { label: 'Assigned properties', group: 'Main', href: '/dashboard/agent/properties' },
  { label: 'Calendar & viewings', group: 'Main', href: '/dashboard/agent/schedule' },
  { label: 'Invitations', group: 'Main', href: '/dashboard/agent/invites' },
  { label: 'My listings', group: 'Marketing', href: '/dashboard/agent/listings' },
  { label: 'Marketplace', group: 'Marketing', href: '/dashboard/agent/market' },
  { label: 'Listing analytics', group: 'Marketing', href: '/dashboard/agent/analytics' },
  { label: 'Clients', group: 'Clients & deals', href: '/dashboard/agent/clients' },
  { label: 'Leads & enquiries', group: 'Clients & deals', href: '/dashboard/agent/leads' },
  { label: 'Applications', group: 'Clients & deals', href: '/dashboard/agent/applications' },
  { label: 'Pipelines', group: 'Clients & deals', href: '/dashboard/agent/pipeline', keywords: 'sales rent share short-let buy sell' },
  { label: 'All deals', group: 'Clients & deals', href: '/dashboard/agent/deals' },
  { label: 'Agreements', group: 'Clients & deals', href: '/dashboard/agent/agreements' },
  { label: 'Maintenance', group: 'Property operations', href: '/dashboard/agent/maintenance' },
  { label: 'Turnover tasks', group: 'Property operations', href: '/dashboard/agent/turnover' },
  { label: 'Inspections', group: 'Property operations', href: '/dashboard/agent/inspections' },
  { label: 'Documents', group: 'Property operations', href: '/dashboard/agent/documents' },
  { label: 'Rent collection', group: 'Property operations', href: '/dashboard/agent/collections' },
  { label: 'Shortlet overview', group: 'Shortlet management', href: '/dashboard/agent/short-let' },
  { label: 'Reservations', group: 'Shortlet management', href: '/dashboard/agent/short-let/reservations' },
  { label: 'Availability', group: 'Shortlet management', href: '/dashboard/agent/short-let/calendar' },
  { label: 'Guests', group: 'Shortlet management', href: '/dashboard/agent/short-let/guests' },
  { label: 'Payments & earnings', group: 'Shortlet management', href: '/dashboard/agent/earnings/short-let' },
  { label: 'Finance overview', group: 'Finance', href: '/dashboard/agent/commissions' },
  { label: 'Commission ledger', group: 'Finance', href: '/dashboard/agent/commission-ledger' },
  { label: 'Withdrawals', group: 'Finance', href: '/dashboard/agent/withdrawals' },
  { label: 'Invoices', group: 'Finance', href: '/dashboard/agent/invoices' },
  { label: 'Statements', group: 'Finance', href: '/dashboard/agent/statements' },
  { label: 'Payment records', group: 'Finance', href: '/dashboard/agent/payments' },
  { label: 'Messages', group: 'Communication', href: '/dashboard/agent/messages' },
  { label: 'Profile', group: 'Account', href: '/dashboard/agent/profile' },
  { label: 'Verification', group: 'Account', href: '/dashboard/agent/verifications' },
  { label: 'Reputation & reviews', group: 'Account', href: '/dashboard/agent/reputation' },
  { label: 'Onboarding', group: 'Account', href: '/dashboard/agent/onboarding' },
];

export default function CommandPalette({ userRole }: { userRole?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);
  const results = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    const commands = userRole === 'agent' ? AGENT_COMMANDS : [];
    return commands.filter((item) => !normalized || `${item.label} ${item.group} ${item.keywords || ''}`.toLowerCase().includes(normalized));
  }, [userRole, query]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setOpen(true);
      }
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => setSelected(0), [query]);

  const go = (href: string) => {
    setOpen(false);
    setQuery('');
    router.push(href);
  };

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="hidden h-9 items-center gap-2 rounded-md border border-border bg-muted/40 px-3 text-xs text-muted-foreground transition-colors hover:bg-muted sm:flex" aria-label="Open quick navigation">
        <Command className="h-3.5 w-3.5" />
        <span>Quick navigate</span>
        <kbd className="ml-2 rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px]">Ctrl K</kbd>
      </button>
      {open && (
        <div className="fixed inset-0 z-[120] flex items-start justify-center bg-black/35 px-4 pt-[12vh]" role="presentation" onMouseDown={() => setOpen(false)}>
          <div role="dialog" aria-modal="true" aria-label="Quick navigation" className="w-full max-w-xl overflow-hidden rounded-xl border border-border bg-background shadow-2xl" onMouseDown={(event) => event.stopPropagation()}>
            <div className="flex items-center gap-3 border-b border-border px-4">
              <Search className="h-4 w-4 text-muted-foreground" />
              <input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => { if (event.key === 'ArrowDown') { event.preventDefault(); setSelected((value) => Math.min(value + 1, results.length - 1)); } if (event.key === 'ArrowUp') { event.preventDefault(); setSelected((value) => Math.max(value - 1, 0)); } if (event.key === 'Enter' && results[selected]) go(results[selected].href); }} placeholder="Search pages and workspaces..." className="h-14 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
              <button type="button" onClick={() => setOpen(false)} aria-label="Close quick navigation" className="rounded p-1.5 text-muted-foreground hover:bg-muted"><X className="h-4 w-4" /></button>
            </div>
            <div className="max-h-[52vh] overflow-y-auto p-2">
              {results.length ? results.map((item, index) => (
                <button key={item.href} type="button" onClick={() => go(item.href)} className={cn('flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm', index === selected ? 'bg-primary/10 text-primary' : 'hover:bg-muted')}>
                  <span>{item.label}</span><span className="text-xs text-muted-foreground">{item.group}</span>
                </button>
              )) : <p className="px-3 py-8 text-center text-sm text-muted-foreground">No accessible pages match that search.</p>}
            </div>
            <div className="border-t border-border px-4 py-2 text-[11px] text-muted-foreground">Use ↑ ↓ to move · Enter to open · Esc to close</div>
          </div>
        </div>
      )}
    </>
  );
}
