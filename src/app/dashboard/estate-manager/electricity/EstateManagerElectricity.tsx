'use client';

import Link from 'next/link';
import { useState } from 'react';
import {
  Activity, ArrowUpRight, Building2, ChevronRight, CircleAlert, Plus,
  Radio, RefreshCw, TriangleAlert, X, Zap,
} from 'lucide-react';
import { useActiveOrganization } from '@/contexts/ActiveOrganizationContext';
import type { Overview } from '@/components/electricity/client';
import { connection, connections, initialFilters, matchesStatus, type Filter } from './portfolio';
import { MeterRegister, RequestQueue } from './MeterRegister';
import { RegistrationSheet, type Registration } from './MeterForms';
import { Purchases, PurchaseSheet } from './Purchases';
import s from './power.module.css';

type Props = {
  overview: Overview | null;
  syncedAt: Date | null;
  loading: boolean;
  error: string;
  notice: string;
  notify: (message: string) => void;
  reload: () => Promise<void>;
  registration: Registration;
};

function Coverage({ data, inspect }: { data: Overview; inspect: (filter: Filter) => void }) {
  const { meters, summary: { meterCount, verifiedCount, monitoredCount, attentionCount } } = data;
  const counts = { online: 0, delayed: 0, offline: 0, unknown: 0 };
  for (const meter of meters) counts[connection(meter)]++;
  const statuses = Object.keys(connections) as Array<keyof typeof connections>;
  const missing = (filter: Filter) => meters.filter(m => matchesStatus(m, filter)).length;
  return (
    <section className={s.coverage} aria-label="Portfolio overview">
      <div className={s.charts}>
        <div>
          <h2>Meter coverage</h2>
          <div className={s.verification}>
            <button className={s.ring} onClick={() => inspect('all')} aria-label={meterCount + ' registered meters'}>
              <svg viewBox="0 0 100 100" aria-hidden>
                <circle cx="50" cy="50" r="44" stroke={meterCount ? 'var(--unverified)' : 'var(--muted)'} />
                {meterCount > 0 && <circle cx="50" cy="50" r="44" stroke="var(--online)" pathLength="100"
                  strokeDasharray={`${verifiedCount / meterCount * 100} 100`} />}
              </svg>
              <strong>{meterCount.toLocaleString('en-NG')}</strong>Registered
            </button>
            <div className={s.legend}>
              <button onClick={() => inspect('verified')}>
                <i data-state="online" />Verified <b>{verifiedCount}</b>
              </button>
              <button onClick={() => inspect('unverified')}>
                <i data-state="unverified" />Unverified <b>{meterCount - verifiedCount}</b>
              </button>
              <button onClick={() => inspect('active')}>
                <Activity size={15} aria-hidden />Monitoring active <b>{monitoredCount}</b>
              </button>
            </div>
          </div>
        </div>
        <div className={s.connectivity}>
          <h2>Connectivity</h2>
          <div className={s.bar} aria-hidden>
            {statuses.map(key => counts[key] > 0 && <i key={key} data-state={key} style={{ flexGrow: counts[key] }} />)}
          </div>
          <div className={s.legend}>
            {statuses.map(key => <button key={key} onClick={() => inspect(key)}>
              <i data-state={key} />{connections[key]} <b>{counts[key]}</b>
            </button>)}
          </div>
        </div>
      </div>
      <div className={s.risks}>
        <button onClick={() => inspect('attention')} data-warning={attentionCount > 0}>
          <TriangleAlert size={16} aria-hidden />Needs attention <b>{attentionCount}</b><ChevronRight size={14} aria-hidden />
        </button>
        <button onClick={() => inspect('disco')}>Missing DisCo <b>{missing('disco')}</b><ChevronRight size={14} aria-hidden /></button>
        <button onClick={() => inspect('provider')}>Missing provider <b>{missing('provider')}</b><ChevronRight size={14} aria-hidden /></button>
      </div>
    </section>
  );
}

function ServiceHealth({ data }: { data: Overview }) {
  const { vendingAvailable, monitoringAvailable } = data.services;
  const partial = vendingAvailable !== monitoringAvailable;
  return (
    <section className={s.services} aria-labelledby="service-title">
      <div className={s.split}>
        <h2 id="service-title">Service health</h2>
        {partial && <span className={s.badge} data-tone="warning">Partially available</span>}
      </div>
      <div className={s.service}>
        <Zap size={17} aria-hidden />
        <div>
          <h3>Prepaid vending</h3>
          <span data-tone={vendingAvailable ? 'good' : 'warning'}>{vendingAvailable ? 'Connected' : 'Unavailable'}</span>
          <p>{vendingAvailable ? 'Buy tokens for verified prepaid meters.' : 'New token purchases are on hold.'}</p>
        </div>
      </div>
      <div className={s.service}>
        <Radio size={17} aria-hidden />
        <div>
          <h3>Remote monitoring</h3>
          <span data-tone={monitoringAvailable ? 'good' : 'warning'}>{monitoringAvailable ? 'Connected' : 'Unavailable'}</span>
          <p>{monitoringAvailable ? 'Only linked meters can send readings.' : 'Record readings manually for now.'}</p>
        </div>
      </div>
      <Link href="/dashboard/estate-manager/utility-allocations" className={s.link}>Utility allocations <ArrowUpRight size={15} aria-hidden /></Link>
    </section>
  );
}

function Loading() {
  const lines = <div className={s.shimmer}><i /><i /><i /></div>;
  return (
    <div className={s.layout} aria-busy="true" aria-label="Loading electricity">
      <span className="sr-only" role="status">Loading electricity</span>
      <section className={s.coverage}>
        <div className={s.charts}>
          <div>
            <div className={s.skeletonTitle} />
            <div className={s.verification}><div className={s.ring} />{lines}</div>
          </div>
          <div className={s.connectivity}><div className={s.skeletonTitle} />{lines}</div>
        </div>
        <div className={s.risks}>{lines}{lines}{lines}</div>
      </section>
      <section className={s.services}><div className={s.skeletonTitle} />{lines}{lines}</section>
      <section className={s.register}>
        <header><div className={s.skeletonTitle} /></header>
        <div className={s.skeletonTools} />
        {[1, 2, 3, 4].map(row => <div key={row} className={s.meter}>{lines}{lines}{lines}{lines}</div>)}
      </section>
      <section className={s.requests}><header><div className={s.skeletonTitle} /></header>{lines}{lines}</section>
      <section className={s.purchases}>{lines}</section>
    </div>
  );
}

export default function EstateManagerElectricity({ overview, syncedAt, loading, error, notice, notify, reload, registration }: Props) {
  const { organization, organizations } = useActiveOrganization();
  const [buying, setBuying] = useState(false);
  const [selection, setSelection] = useState(initialFilters);
  const buy = () => { notify(''); setBuying(true); };
  function inspect(status: Filter) {
    setSelection({ ...initialFilters, status });
    const register = document.getElementById('electricity-meters');
    register?.focus({ preventScroll: true });
    register?.scrollIntoView({ block: 'start' });
  }

  return (
    <div className={s.page}>
      <header className={s.header}>
        <div className={s.headline}>
          <h1>Electricity</h1>
          {organization && <span><Building2 size={15} aria-hidden />
            {organizations.length > 1 && 'Active organisation · '}{organization.name}
          </span>}
        </div>
        <p>Manage meters, readings and electricity purchases across your estates.</p>
        <div className={s.sync}>
          {syncedAt && <time dateTime={syncedAt.toISOString()}>Last synced {syncedAt.toLocaleTimeString('en-NG', { hour: '2-digit', minute: '2-digit' })}</time>}
          <button className={s.link} onClick={reload} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'motion-safe:animate-spin' : ''} aria-hidden />
            {loading ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
        <div className={s.actions}>
          <button className={s.outline} onClick={buy} disabled={!overview}><Zap size={16} aria-hidden />Buy electricity</button>
          <button className={s.primary} onClick={registration.show} disabled={!overview}><Plus size={17} aria-hidden />Register meter</button>
        </div>
      </header>
      {notice && <div className={s.notice} role="status">
        <CircleAlert size={17} aria-hidden />{notice}
        <button onClick={() => notify('')} aria-label="Dismiss message"><X size={17} aria-hidden /></button>
      </div>}
      {error && <div className={s.problem} role="alert">
        <span>{error}{overview && ' Showing the last synced data.'}</span>
        <button className={s.outline} onClick={reload} disabled={loading}>Try again</button>
      </div>}
      {loading && !overview && <Loading />}
      {overview && <>
        {overview.limited && <p className={s.limit}>
          Coverage and attention totals span the portfolio. Connectivity, missing details and the register cover the latest {overview.meters.length} meters.
        </p>}
        <div className={s.layout}>
          <Coverage data={overview} inspect={inspect} />
          <ServiceHealth data={overview} />
          <MeterRegister data={overview} register={registration.show} reload={reload}
            selection={selection} setSelection={setSelection} />
          <RequestQueue data={overview} reload={reload} />
          <Purchases data={overview} reload={reload} buy={buy} />
        </div>
        {registration.open && <RegistrationSheet registration={registration} locations={overview.locations} />}
        {buying && <PurchaseSheet data={overview} close={() => setBuying(false)} notify={notify}
          setup={() => { setBuying(false); inspect('all'); }} />}
      </>}
    </div>
  );
}
