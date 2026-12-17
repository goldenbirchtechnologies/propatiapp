'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import {
  Activity,
  AlertTriangle,
  BadgeCheck,
  Gauge,
  Plus,
  RefreshCw,
  Zap,
  Receipt,
  Inbox,
} from 'lucide-react';
import type { Overview as MeterOverview } from '@/components/electricity/ElectricityWorkspace';
import { PageHead, Panel, SearchBox, Status, s } from '../_portfolio/Workspace';
import { count } from '../_portfolio/model';
import { Blank, Picker, Sheet, d } from '../_people/Directory';
import { Overview, LoadingRows, Problem, o } from '../_operations/Overview';

type Props = {
  summary?: MeterOverview['summary'];
  services?: MeterOverview['services'];
  limited?: boolean;
  loading: boolean;
  error: string;
  notice: string;
  reload: () => void;
  open: () => void;
  close: () => void;
  saving: boolean;
  registration: ReactNode;
  query: string;
  search: (q: string) => void;
  status: string;
  filter: (s: string) => void;
  options: ReactNode;
  meters: ReactNode[];
  requests: ReactNode;
  purchases: ReactNode;
  buy?: () => void;
};

export default function LandlordElectricity({
  summary,
  services,
  limited,
  loading,
  error,
  notice,
  reload,
  open,
  close,
  saving,
  registration,
  query,
  search,
  status,
  filter,
  options,
  meters,
  requests,
  purchases,
  buy = () => undefined,
}: Props) {
  const copyText = useTranslations();

  const register = (
    <button className={s.primary} onClick={open} disabled={loading || !summary}>
      <Plus size={16} />
      Register meter
    </button>
  );
  return (
    <div className={s.workspace + ' ' + o.page}>
      <PageHead
        title={copyText('navigation.electricity')}
        description="Manage meters, record readings and check provider access."
        actions={
          <>
            <button className={s.btn} onClick={reload} disabled={loading}>
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
              {copyText('common.refresh')}
            </button>
            <button className={s.btn} onClick={buy} disabled={loading}>
              <Zap size={16} />
              Buy electricity
            </button>
            {register}
          </>
        }
      />
      <Overview
        items={[
          ['Registered meters', summary?.meterCount, Gauge],
          ['Provider verified', summary?.verifiedCount, BadgeCheck],
          ['Monitoring active', summary?.monitoredCount, Activity],
          ['Needs attention', summary?.attentionCount, AlertTriangle],
        ]}
      />
      {notice && (
        <p role="status" className={o.notice}>
          {notice}
        </p>
      )}
      {error && <Problem retry={reload}>{error}</Problem>}
      {loading ? (
        <LoadingRows />
      ) : (
        services && (
          <>
            <section id="electricity-meters" className={d.directory + ' ' + o.meters}>
              <div className={o.title}>
                <h2>{copyText('operations.meterRegister')}</h2>
                <small>
                  {count(meters.length, 'meter')}
                  {limited ? ' · Latest 200 records' : ''}
                </small>
              </div>
              <div className={d.toolbar}>
                <SearchBox
                  query={query}
                  setQuery={search}
                  placeholder="Search meter, property or provider"
                />
                <Picker label="Meter status" value={status} onChange={filter}>
                  {options}
                </Picker>
              </div>
              {meters.length ? (
                meters
              ) : (
                <Blank
                  icon={Gauge}
                  title="No registered meters"
                  detail="Add a meter number and link it to a property or unit to start recording readings."
                  reset={
                    query || status !== 'all'
                      ? () => {
                          search('');
                          filter('all');
                        }
                      : undefined
                  }
                >
                  {register}
                </Blank>
              )}
            </section>
            <div className={o.services}>
              <Panel title="Provider connections" icon={Zap}>
                <div className={s.row}>
                  <div className={s.grow}>
                    <strong>Prepaid vending</strong>
                    <small>
                      {services.vendingAvailable
                        ? 'A vending provider is available.'
                        : 'Purchases require a connected provider.'}
                    </small>
                  </div>
                  <Connection connected={services.vendingAvailable} />
                </div>
                <div className={s.row}>
                  <div className={s.grow}>
                    <strong>Remote monitoring</strong>
                    <small>
                      {services.monitoringAvailable
                        ? 'Access depends on each meter.'
                        : 'You can still enter manual readings.'}
                    </small>
                  </div>
                  <Connection connected={services.monitoringAvailable} />
                </div>
              </Panel>
              <Panel title={copyText('operations.meterRequests')} icon={Inbox}>
                <p className={s.copy}>
                  Review registration requests and corrections from your properties.
                </p>
                {requests}
              </Panel>
            </div>
            <Panel title={copyText('operations.electricityPurchases')} icon={Receipt}>
              <p className={s.copy}>Payment, vending and token delivery are tracked separately.</p>
              {purchases}
            </Panel>
          </>
        )
      )}
      {registration && (
        <Sheet
          title="Register a meter"
          description="The meter stays unverified until the provider confirms it."
          onClose={close}
          busy={saving}
          wide
        >
          <div className={o.register}>{registration}</div>
        </Sheet>
      )}
    </div>
  );
}

function Connection({ connected }: { connected: boolean }) {
  const copyText = useTranslations();

  return (
    <Status
      value={connected ? 'active' : 'unavailable'}
      text={connected ? copyText('operations.connected') : copyText('workflow.disconnected')}
    />
  );
}
