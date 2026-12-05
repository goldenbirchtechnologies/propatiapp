'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { FileText, Clock, CheckCircle2, PenLine } from 'lucide-react';
import { format } from 'date-fns';
import {
  AgentCard,
  AgentEmptyState,
  AgentPageHeader,
  AgentStatCard,
  PrimaryAction,
} from '../_lib/agent-ui';

interface Agreement {
  id: string;
  type: 'rental' | 'sale' | 'short_let' | 'share';
  status: string;
  createdAt: string;
  listing: {
    id: string;
    title: string;
    address: string;
  };
  landlord: {
    id: string;
    fullName: string;
    email: string;
  } | null;
  tenant: {
    id: string;
    fullName: string;
    email: string;
  } | null;
  rentAmount: number;
  cautionDeposit: number;
  startDate: string | null;
  endDate: string | null;
}

interface AgentAgreementsClientProps {
  agreements: Agreement[];
}

export default function AgentAgreementsClient({ agreements }: AgentAgreementsClientProps) {
  const [filter, setFilter] = useState<'all' | 'active' | 'signed' | 'draft'>('all');

  const filteredAgreements = agreements.filter((agr) => {
    if (filter === 'all') return true;
    if (filter === 'active')
      return ['pending_landlord', 'pending_tenant', 'tenant_signed', 'landlord_signed'].includes(
        agr.status
      );
    if (filter === 'signed') return ['fully_signed', 'active'].includes(agr.status);
    if (filter === 'draft') return agr.status === 'draft';
    return true;
  });

  const statusConfig: Record<string, { label: string; color: string }> = {
    draft: { label: 'Draft', color: 'gray' },
    pending_landlord: { label: 'Pending Landlord', color: 'blue' },
    pending_tenant: { label: 'Pending Tenant', color: 'blue' },
    tenant_signed: { label: 'Tenant Signed', color: 'blue' },
    landlord_signed: { label: 'Landlord Signed', color: 'blue' },
    fully_signed: { label: 'Fully Signed', color: 'green' },
    active: { label: 'Active', color: 'green' },
    expired: { label: 'Expired', color: 'gray' },
    terminated: { label: 'Terminated', color: 'red' },
  };

  const getTypeLabel = (type: string) => {
    const labels: Record<string, string> = {
      rental: 'Rental',
      sale: 'Sale',
      short_let: 'Short Let',
      share: 'Room Share',
    };
    return labels[type] || type;
  };

  return (
    <div className="space-y-6">
      <AgentPageHeader
        title="Agreements"
        description="Create, manage and track property and transaction agreements."
        breadcrumb={[
          { label: 'Clients & deals', href: '/dashboard/agent' },
          { label: 'Agreements', current: true },
        ]}
        actions={
          <PrimaryAction
            onClick={() => {
              window.location.href = '/dashboard/agent/agreements/new';
            }}
            icon={<FileText className="h-4 w-4" />}
          >
            New agreement
          </PrimaryAction>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <AgentStatCard
          label="All agreements"
          value={String(agreements.length)}
          icon={<FileText className="h-5 w-5" />}
        />
        <AgentStatCard
          label="In progress"
          value={String(
            agreements.filter((a) =>
              ['pending_landlord', 'pending_tenant', 'tenant_signed', 'landlord_signed'].includes(
                a.status
              )
            ).length
          )}
          icon={<PenLine className="h-5 w-5" />}
          accent="amber"
        />
        <AgentStatCard
          label="Signed"
          value={String(
            agreements.filter((a) => ['fully_signed', 'active'].includes(a.status)).length
          )}
          icon={<CheckCircle2 className="h-5 w-5" />}
        />
        <AgentStatCard
          label="Drafts"
          value={String(agreements.filter((a) => a.status === 'draft').length)}
          icon={<Clock className="h-5 w-5" />}
          accent="neutral"
        />
      </div>

      {/* Filter Buttons */}
      <div className="flex flex-wrap gap-2">
        <Button
          variant={filter === 'all' ? 'default' : 'outline'}
          size="sm"
          onClick={() => setFilter('all')}
        >
          All ({agreements.length})
        </Button>
        <Button
          variant={filter === 'active' ? 'default' : 'outline'}
          size="sm"
          onClick={() => setFilter('active')}
        >
          Active
        </Button>
        <Button
          variant={filter === 'signed' ? 'default' : 'outline'}
          size="sm"
          onClick={() => setFilter('signed')}
        >
          Signed
        </Button>
        <Button
          variant={filter === 'draft' ? 'default' : 'outline'}
          size="sm"
          onClick={() => setFilter('draft')}
        >
          Drafts
        </Button>
      </div>

      {/* Agreements Table */}
      {filteredAgreements.length === 0 ? (
        <AgentCard>
          <AgentEmptyState
            icon={<FileText className="h-8 w-8" />}
            title={
              agreements.length === 0 ? 'No agreements yet' : 'No agreements match these filters'
            }
            description={
              agreements.length === 0
                ? 'Create an agreement when a transaction is ready for documentation.'
                : 'Try another status filter to see more records.'
            }
            action={
              agreements.length === 0 ? (
                <PrimaryAction
                  onClick={() => {
                    window.location.href = '/dashboard/agent/agreements/new';
                  }}
                >
                  Create agreement
                </PrimaryAction>
              ) : undefined
            }
          />
        </AgentCard>
      ) : (
        <div className="overflow-hidden rounded-xl border border-zinc-200 dark:border-white/[0.08]">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] table-auto">
              <thead className="bg-zinc-50 dark:bg-zinc-800/50">
                <tr className="border-b border-zinc-200 dark:border-white/[0.08]">
                  <th className="px-4 py-3 text-left text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    Property
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    Tenant
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    Type
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    Status
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    Start date
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    End date
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredAgreements.map((agr) => (
                  <tr
                    key={agr.id}
                    className="border-t border-zinc-100 transition-colors hover:bg-zinc-50 dark:border-white/[0.06] dark:hover:bg-zinc-800/40"
                  >
                    <td className="px-4 py-2">
                      <div>
                        <div className="font-medium">{agr.listing.title}</div>
                        <div className="text-sm text-muted-foreground">{agr.listing.address}</div>
                      </div>
                    </td>
                    <td className="px-4 py-2">{agr.tenant ? agr.tenant.fullName : 'N/A'}</td>
                    <td className="px-4 py-2">
                      <Badge variant="outline">{getTypeLabel(agr.type)}</Badge>
                    </td>
                    <td className="px-4 py-2">
                      <Badge variant={statusConfig[agr.status]?.color as any}>
                        {statusConfig[agr.status]?.label || agr.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-2">
                      {agr.startDate ? format(new Date(agr.startDate), 'PPP') : 'N/A'}
                    </td>
                    <td className="px-4 py-2">
                      {agr.endDate ? format(new Date(agr.endDate), 'PPP') : 'N/A'}
                    </td>
                    <td className="px-4 py-2">
                      <Button size="sm" asChild>
                        <a href={`/dashboard/agent/deals/${agr.id}`}>View</a>
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
