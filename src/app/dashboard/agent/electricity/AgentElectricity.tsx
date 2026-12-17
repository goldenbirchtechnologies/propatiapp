'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { Activity, AlertTriangle, BadgeCheck, Gauge, Plus, Zap } from 'lucide-react';
import type { Overview } from '@/components/electricity/ElectricityWorkspace';
import {
  AgentPageHeader,
  AgentStatCard,
  AgentSummary,
  AssignmentsLink,
  Blank,
  ClearResults,
  LoadError,
  LoadingRows,
  ops,
  Refresh,
  ToolbarSearch,
} from '../_lib/operations';

type Props = {
  overview: Overview | null;
  loading: boolean;
  error: string;
  notice: string;
  reload: () => void;
  open: () => void;
  saving: boolean;
  registration: ReactNode;
  query: string;
  search: (value: string) => void;
  status: string;
  filter: (value: string) => void;
  meters: ReactNode[];
  requests: ReactNode;
  purchases: ReactNode;
  options: ReactNode;
  buy?: () => void;
};

export default function AgentElectricity({
  overview,
  loading,
  error,
  notice,
  reload,
  open,
  saving,
  registration,
  query,
  search,
  status,
  filter,
  meters,
  requests,
  purchases,
  options,
  buy = () => undefined,
}: Props) {
  const copyText = useTranslations();

  const canRequest = !!overview?.locations.length;
  const summary = overview?.summary;
  const services = [
    {
      name: 'Prepaid vending',
      connected: overview?.services.vendingAvailable,
      detail: 'A vending provider is required for electricity purchases.',
    },
    {
      name: 'Remote monitoring',
      connected: overview?.services.monitoringAvailable,
      detail: 'Live readings require a monitoring provider.',
    },
  ];
  return (
    <div className={ops.page}>
      <AgentPageHeader
        title={copyText('navigation.electricity')}
        description="Manage meter requests and check connections for assigned properties."
        actions={
          <>
            <Refresh busy={saving || loading} onClick={reload} />
            <button className={ops.secondary} disabled={loading} onClick={buy}>
              <Zap />
              Buy electricity
            </button>
            {canRequest && !registration && (
              <button className={ops.primary} disabled={loading} onClick={open}>
                <Plus />
                Request meter
              </button>
            )}
          </>
        }
      />
      {error && (
        <div className={ops.panel}>
          <LoadError message={error} retry={reload} />
        </div>
      )}
      {notice && (
        <p role="status" className={ops.badge}>
          {notice}
        </p>
      )}
      <AgentSummary label="Meter overview">
        <AgentStatCard
          label="Registered meters"
          value={summary?.meterCount ?? '—'}
          icon={<Gauge />}
        />
        <AgentStatCard
          label={copyText('common.verified')}
          value={summary?.verifiedCount ?? '—'}
          icon={<BadgeCheck />}
        />
        <AgentStatCard
          label="Monitored"
          value={summary?.monitoredCount ?? '—'}
          icon={<Activity />}
        />
        <AgentStatCard
          label={copyText('common.needsAttention')}
          value={summary?.attentionCount ?? '—'}
          icon={<AlertTriangle />}
          accent="amber"
        />
      </AgentSummary>
      {registration && (
        <section className={ops.panel}>
          <div className={ops.top}>
            <h2>Request meter registration</h2>
          </div>
          <div className="p-5">{registration}</div>
        </section>
      )}
      {loading ? (
        <div className={ops.panel}>
          <LoadingRows />
        </div>
      ) : (
        overview && (
          <>
            <div className={ops.split}>
              <section id="electricity-meters" className={ops.panel}>
                <div className={ops.top}>
                  <h2>{copyText('operations.meterRegister')}</h2>
                  {overview.limited && <span className={ops.muted}>Latest 200 records</span>}
                </div>
                {!overview.meters.length ? (
                  <Blank
                    title="No meters registered"
                    icon={Zap}
                    action={!canRequest && <AssignmentsLink />}
                  >
                    {canRequest
                      ? 'Request registration for a property or unit to start tracking its meter here.'
                      : 'You need electricity access on an assigned property or unit to request a meter.'}
                  </Blank>
                ) : (
                  <>
                    <div className={ops.tools}>
                      <ToolbarSearch
                        value={query}
                        onChange={search}
                        placeholder="Search meters or properties"
                      />
                      <select
                        className={ops.field}
                        value={status}
                        aria-label="Meter status"
                        onChange={(e) => filter(e.target.value)}
                      >
                        {options}
                      </select>
                    </div>
                    {meters.length ? (
                      <div className="divide-y divide-[var(--divider)]">{meters}</div>
                    ) : (
                      <ClearResults
                        reset={() => {
                          search('');
                          filter('all');
                        }}
                      />
                    )}
                  </>
                )}
              </section>
              <aside className={ops.panel}>
                <div className={ops.top}>
                  <h2>Service status</h2>
                </div>
                {services.map((service) => (
                  <div className={ops.row} key={service.name}>
                    <div>
                      <h3>{service.name}</h3>
                      <p className="flex items-center gap-2">
                        <span
                          className={
                            service.connected
                              ? 'h-2 w-2 rounded-full bg-emerald-500'
                              : 'h-2 w-2 rounded-full bg-amber-500'
                          }
                        />
                        {service.connected ? copyText('operations.connected') : copyText('workflow.disconnected')}
                      </p>
                      {!service.connected && <p>{service.detail}</p>}
                    </div>
                  </div>
                ))}
              </aside>
            </div>
            <section className={ops.panel}>
              <div className="px-5 py-4">
                <h2 className="font-semibold">{copyText('operations.meterRequests')}</h2>
                {requests}
              </div>
            </section>
            <section className={ops.panel}>
              <div className={ops.top}>
                <h2>{copyText('operations.electricityPurchases')}</h2>
              </div>
              {purchases}
            </section>
          </>
        )
      )}
    </div>
  );
}
