'use client';

import { useTranslations } from 'next-intl';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/components/ui/dropdown-menu';
import biz from '@/components/agent/workspace/business.module.css';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Download,
  UserPlus,
  Users,
  Handshake,
  MessageSquare,
  Eye,
  MoreVertical,
  Phone,
  Mail,
  Copy,
  BadgeCheck,
  Inbox,
  TrendingUp,
  ShieldCheck,
} from 'lucide-react';
import {
  AgentCard,
  AgentCardHeader,
  AgentEmptyState,
  AgentPageHeader,
  AgentStatCard,
  AgentSummary,
  AgentTableWrap,
  FilterPill,
  SecondaryAction,
  ToolbarSearch,
  ToolbarSelect,
} from '../_lib/agent-ui';
import {
  formatDate,
  formatNairaCompact,
  formatNairaValue,
  formatRelative,
  initials,
} from '../_lib/agent-deal-format';

export type ClientRecord = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  avatarUrl: string | null;
  role: string;
  type: string;
  bio: string | null;
  ninVerified: boolean;
  bvnVerified: boolean;
  dealsCount: number;
  activeDeals: number;
  closedDeals: number;
  managedValue: number;
  lastContact: string;
  clientSince: string;
  properties: { id: string; title: string; address: string; price: number }[];
  agreementIds: string[];
};

export type ClientStats = {
  total: number;
  corporate: number;
  private: number;
  activeDeals: number;
  managedValue: number;
};

export default function AgentClientsClient({
  initialClients,
  stats,
}: {
  initialClients: ClientRecord[];
  stats: ClientStats;
}) {
  const copyText = useTranslations();

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [dealFilter, setDealFilter] = useState('all');
  const [sort, setSort] = useState('value_desc');

  const typeCounts = useMemo(() => {
    const map = new Map<string, number>();
    initialClients.forEach((c) => map.set(c.type, (map.get(c.type) ?? 0) + 1));
    return map;
  }, [initialClients]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const rows = initialClients.filter((c) => {
      if (typeFilter !== 'all' && c.type !== typeFilter) return false;
      if (dealFilter === 'active' && c.activeDeals === 0) return false;
      if (dealFilter === 'closed' && c.closedDeals === 0) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        (c.phone ?? '').toLowerCase().includes(q)
      );
    });
    return [...rows].sort((a, b) => {
      if (sort === 'value_desc') return b.managedValue - a.managedValue;
      if (sort === 'activity_desc') {
        return new Date(b.lastContact).getTime() - new Date(a.lastContact).getTime();
      }
      if (sort === 'deals_desc') return b.dealsCount - a.dealsCount;
      return a.name.localeCompare(b.name);
    });
  }, [initialClients, search, typeFilter, dealFilter, sort]);

  const exportClientBook = () => {
    const header = [
      'Client',
      'Type',
      'Email',
      'Phone',
      'Active Deals',
      'Closed Deals',
      'Managed Value',
      'Last Touchpoint',
    ];
    const rows = filtered.map((c) => [
      c.name,
      c.type,
      c.email,
      c.phone ?? '',
      String(c.activeDeals),
      String(c.closedDeals),
      String(c.managedValue),
      formatDate(c.lastContact),
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `propati-agent-client-book-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* ── Header ──────────────────────────────────────────────────────── */}
      <AgentPageHeader
        title={copyText('navigation.clients')}
        description="Contacts from your assignments, conversations and agreements."

        actions={
          <>
            <SecondaryAction icon={<Download className="h-4 w-4" />} onClick={exportClientBook}>
              {copyText('common.export')}
            </SecondaryAction>
            <Link
              href="/dashboard/agent/leads?new=1"
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-4 text-[13px] font-semibold text-white shadow-sm transition-colors hover:bg-[var(--sovereign-hover)] dark:bg-primary dark:text-zinc-900 dark:hover:bg-[#4edea3]"
            >
              <UserPlus className="h-4 w-4" />
              <span>Add prospect</span>
            </Link>
          </>
        }
      />

      {/* ── Metric cards ───────────────────────────────────────────────── */}
      <AgentSummary>
        <AgentStatCard
          label="Total clients"
          value={String(stats.total)}
          icon={<Users className="h-5 w-5" />}
          sublabel={`${stats.corporate} landlord${stats.corporate === 1 ? '' : 's'} · ${stats.private} other`}
        />
        <AgentStatCard label="Active deals" value={stats.activeDeals} icon={<Handshake />} />
        <AgentStatCard
          label="Managed value"
          value={formatNairaCompact(stats.managedValue)}
          icon={<ShieldCheck />}
        />
        <AgentStatCard
          label="Clients with deals"
          value={initialClients.filter((client) => client.activeDeals > 0).length}
          icon={<TrendingUp />}
          sublabel="Active deals only"
        />
      </AgentSummary>

      {/* ── Filter bar ─────────────────────────────────────────────────── */}
      <AgentCard className="space-y-3 p-4">
        <div className={biz.toolbar}>
          <div className="lg:flex-1">
            <ToolbarSearch value={search} onChange={setSearch} placeholder="Search name, email or phone" />
          </div>
          <div className={biz.filterGroup}>
            <ToolbarSelect
              ariaLabel="Client type filter"
              value={typeFilter}
              onChange={setTypeFilter}
              options={[
                { value: 'all', label: 'All types' },
                { value: 'Seller', label: 'Vendor / Seller' },
                { value: 'Landlord', label: 'Landlord / Lessor' },
                { value: 'Buyer', label: 'Buyer / Acquirer' },
                { value: 'Renter', label: 'Tenant / Lessee' },
              ]}
            />
            <ToolbarSelect
              ariaLabel="Deal status filter"
              value={dealFilter}
              onChange={setDealFilter}
              options={[
                { value: 'all', label: 'All deals' },
                { value: 'active', label: 'Active deals' },
                { value: 'closed', label: 'Closed deals' },
              ]}
            />
            <ToolbarSelect
              ariaLabel="Sort order"
              value={sort}
              onChange={setSort}
              options={[
                { value: 'value_desc', label: 'Highest value' },
                { value: 'activity_desc', label: 'Most Recent Activity' },
                { value: 'deals_desc', label: 'Most Active Deals' },
                { value: 'alpha', label: 'Alphabetical (A-Z)' },
              ]}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="mr-1 text-xs font-medium text-zinc-500 dark:text-zinc-400">Filters:</span>
          <FilterPill
            active={typeFilter === 'all'}
            onClick={() => setTypeFilter('all')}
            count={initialClients.length}
          >
            {copyText('common.allTypes')}
          </FilterPill>
          {Array.from(typeCounts).map(([type, count]) => (
            <FilterPill
              key={type}
              active={typeFilter === type}
              onClick={() => setTypeFilter(typeFilter === type ? 'all' : type)}
              count={count}
            >
              {type}
            </FilterPill>
          ))}
          <FilterPill
            active={dealFilter === 'active'}
            onClick={() => setDealFilter(dealFilter === 'active' ? 'all' : 'active')}
            count={initialClients.filter((c) => c.activeDeals > 0).length}
          >
            Active deals
          </FilterPill>
          {(typeFilter !== 'all' || dealFilter !== 'all' || search) && (
            <button
              type="button"
              onClick={() => {
                setTypeFilter('all');
                setDealFilter('all');
                setSearch('');
              }}
              className="ml-auto text-[11px] font-semibold text-red-600 hover:underline dark:text-red-400"
            >
              {copyText('common.resetFilters')}
            </button>
          )}
        </div>
      </AgentCard>

      {/* ── Stakeholder table ───────────────────────────────────────────── */}
      <AgentTableWrap>
        <AgentCardHeader
          title="Client directory"
          subtitle={`${filtered.length} of ${initialClients.length} client${initialClients.length === 1 ? '' : 's'} in the directory`}
          icon={<Users className="h-5 w-5" />}
        />
        {initialClients.length === 0 ? (
          <AgentEmptyState
            icon={<Inbox className="h-12 w-12" />}
            title="No clients yet"
            description="Add a prospect to your leads. Clients appear here when you start a conversation, accept an assignment or create an agreement."
            action={
              <Link
                href="/dashboard/agent/leads?new=1"
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-4 text-[13px] font-semibold text-white shadow-sm transition-colors hover:bg-[var(--sovereign-hover)] dark:bg-primary dark:text-zinc-900"
              >
                <UserPlus className="h-4 w-4" />
                Add prospect
              </Link>
            }
          />
        ) : filtered.length === 0 ? (
          <AgentEmptyState
            icon={<Inbox className="h-12 w-12" />}
            title="No clients in this category"
            description="No client records match the current search and filters."
            action={
              <SecondaryAction
                onClick={() => {
                  setSearch('');
                  setTypeFilter('all');
                  setDealFilter('all');
                }}
              >
                {copyText('common.clearFilters')}
              </SecondaryAction>
            }
          />
        ) : (
          <ul className="divide-y divide-border">
            {filtered.map((client) => (
              <li key={client.id} className={biz.contact}>
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-xl bg-[var(--tint)] font-semibold text-[var(--action)]">
                    {client.avatarUrl ? (
                      <img src={client.avatarUrl} alt="" className="h-full w-full object-cover" />
                    ) : (
                      initials(client.name)
                    )}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <Link
                        href={`/dashboard/agent/clients/${client.id}`}
                        className="truncate text-sm font-semibold hover:text-primary"
                      >
                        {client.name}
                      </Link>
                      {(client.ninVerified || client.bvnVerified) && (
                        <BadgeCheck
                          size={15}
                          className="shrink-0 text-primary"
                          aria-label={copyText('common.identityVerified')}
                        />
                      )}
                    </div>
                    <p className="mt-1 truncate text-xs text-muted-foreground">
                      {client.type} · Since {formatDate(client.clientSince)}
                    </p>
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <a className="truncate hover:underline" href={`mailto:${client.email}`}>
                      {client.email}
                    </a>
                    <button
                      type="button"
                      aria-label={copyText('workflow.copyEmail')}
                      className="shrink-0 p-1 text-muted-foreground hover:text-primary"
                      onClick={() => navigator.clipboard?.writeText(client.email)}
                    >
                      <Copy size={14} />
                    </button>
                  </div>
                  {client.phone && (
                    <a
                      className="text-xs text-muted-foreground hover:underline"
                      href={`tel:${client.phone}`}
                    >
                      {client.phone}
                    </a>
                  )}
                </div>
                <div className="min-w-0">
                  <strong className="font-semibold">{client.activeDeals} active</strong> ·{' '}
                  {client.closedDeals} closed
                  <p className="mt-1 truncate text-xs text-muted-foreground">
                    {client.properties[0]?.title ?? 'No linked properties'}
                    {client.properties.length > 1 && ` +${client.properties.length - 1}`}
                  </p>
                </div>
                <div className="text-right">
                  <strong className="font-semibold">{formatNairaValue(client.managedValue)}</strong>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Last active {formatRelative(client.lastContact)}
                  </p>
                </div>
                <div className="flex justify-end">
                  <Link
                    className="rounded-lg p-2 hover:bg-muted"
                    aria-label={`Message ${client.name}`}
                    href={`/dashboard/agent/messages?recipientId=${client.id}`}
                  >
                    <MessageSquare size={17} />
                  </Link>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        aria-label={copyText('workflow.actions', { value: client.name })}
                        className="rounded-lg p-2 hover:bg-muted"
                      >
                        <MoreVertical size={17} />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem asChild>
                        <Link href={`/dashboard/agent/clients/${client.id}`}>
                          <Eye size={16} />
                          View client
                        </Link>
                      </DropdownMenuItem>
                      {client.phone && (
                        <DropdownMenuItem asChild>
                          <a href={`tel:${client.phone}`}>
                            <Phone size={16} />
                            {copyText('operations.call')}
                          </a>
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuItem asChild>
                        <a href={`mailto:${client.email}`}>
                          <Mail size={16} />
                          {copyText('common.email')}
                        </a>
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </li>
            ))}
          </ul>
        )}
      </AgentTableWrap>
    </div>
  );
}
