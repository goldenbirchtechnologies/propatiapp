'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Activity, AlertTriangle, ArrowDown, BadgeCheck, ChevronRight, Gauge, Plus, RefreshCw, X, Zap } from 'lucide-react';
import type { Overview } from '@/components/electricity/client';
import { PageHead, s } from '../_portfolio/Workspace';
import { Problem, o } from '../_operations/Overview';
import { RegistrationSheet, type Registration } from './MeterForms';
import { MeterRegister, meterFilters, reviewFilters, type Filter, type Readings } from './MeterRegister';
import { MeterRequests, Services } from './Support';
import { Purchases, PurchaseSheet } from './Purchases';
import c from './electricity.module.css';

type Props = {
  overview: Overview | null;
  loading: boolean;
  error: string;
  notice: string;
  syncedAt: Date | null;
  reload: () => Promise<void>;
  notify: (message: string) => void;
  registration: Registration;
};

function jump(id: string) {
  requestAnimationFrame(() => {
    const target = document.getElementById(id);
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  });
}

export default function LandlordElectricity({
  overview, loading, error, notice, syncedAt, reload, notify, registration,
}: Props) {
  const t = useTranslations();
  const [buying, setBuying] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [readings, setReadings] = useState<Readings>({});
  const [feedback, setFeedback] = useState('');

  function showMeters(status: Filter) {
    setBuying(false);
    setQuery('');
    setFilter(status);
    jump('electricity-meters');
  }

  const pending = overview?.requests.filter(request => request.status === 'pending').length ?? 0;
  const groups = reviewFilters.map(key => ({
    key, count: overview?.meters.filter(meter => meterFilters[key].test(meter, readings[meter.id])).length ?? 0,
  })).filter(group => group.count);

  return (
    <div className={`${s.workspace} ${o.page} ${c.page}`}>
      <PageHead
        title={t('navigation.electricity')}
        description="Monitor meters, readings and electricity purchases across your properties."
        actions={<div className={c.actions}>
          <div className={c.sync}>
            {syncedAt && <small>Last synced <time dateTime={syncedAt.toISOString()}>
              {syncedAt.toLocaleTimeString('en-NG', { timeStyle: 'short' })}
            </time></small>}
            <button className={s.btn} onClick={reload} disabled={loading}>
              <RefreshCw size={15} className={loading ? c.spin : undefined} />
              {loading && overview ? 'Refreshing…' : t('common.refresh')}
            </button>
          </div>
          <button id="electricity-buy" className={s.btn} onClick={() => setBuying(true)} disabled={!overview}>
            <Zap size={16} /> Buy electricity
          </button>
          <button id="electricity-register" className={s.primary} onClick={registration.show} disabled={!overview}>
            <Plus size={17} /> Register meter
          </button>
        </div>}
      />

      {notice && <div role="status" className={c.notice}>
        {notice}
        <button className={s.iconBtn} aria-label="Dismiss notice" onClick={() => notify('')}><X size={16} /></button>
      </div>}
      {error && <Problem retry={reload}>{error}</Problem>}
      {!overview && loading && <LoadingState />}
      {overview && <>
        <section className={c.panel} aria-label="Portfolio electricity health">
          <Health summary={overview.summary} />
          {(groups.length > 0 || pending > 0) && <section className={c.attention} aria-labelledby="electricity-review">
            <h2 id="electricity-review"><AlertTriangle size={16} /> Needs attention</h2>
            <div>
              {groups.map(({ key, count }) => (
                <button key={key} onClick={() => showMeters(key)} aria-controls="electricity-meters">
                  <b>{count}</b>{meterFilters[key].label}<ChevronRight size={13} />
                </button>
              ))}
              {pending > 0 && <button onClick={() => jump('electricity-requests')} aria-controls="electricity-requests">
                <b>{pending}</b>Pending requests<ArrowDown size={13} />
              </button>}
            </div>
            {overview.limited && <small>Meter groups cover the latest {overview.meters.length} records.</small>}
          </section>}
        </section>
        <div className={c.operations}>
          <MeterRegister
            data={overview} query={query} search={setQuery} filter={filter} select={setFilter}
            register={registration.show} readings={readings} feedback={feedback}
            saved={(message, id, reading) => {
              if (reading) setReadings(previous => ({ ...previous, [id]: reading }));
              setFeedback(message);
              void reload();
            }}
          />
          <div className={c.rail}>
            <Services services={overview.services} />
            <MeterRequests data={overview} pending={pending} reload={reload} />
          </div>
        </div>
        <Purchases data={overview} reload={reload} />
        {registration.open && <RegistrationSheet registration={registration} locations={overview.locations} />}
        {buying && <PurchaseSheet data={overview} notify={notify} close={() => setBuying(false)} setup={() => showMeters('all')} />}
      </>}
    </div>
  );
}

function Health({ summary }: { summary: Overview['summary'] }) {
  const { meterCount, verifiedCount, monitoredCount, attentionCount } = summary;
  const measures = [
    { label: 'Total meters', value: meterCount, icon: Gauge, note: 'Across your properties' },
    { label: 'Verified meters', value: verifiedCount, icon: BadgeCheck, note: 'Provider confirmed' },
    { label: 'Monitoring active', value: monitoredCount, icon: Activity, note: 'Remote monitoring enabled' },
    { label: 'Needs attention', value: attentionCount, icon: AlertTriangle, note: 'Offline or failed verification' },
  ];
  return (
    <dl className={c.health}>
      {measures.map(({ label, value, icon: Icon, note }, index) => {
        const percent = meterCount ? Math.round(value * 100 / meterCount) : null;
        return <div key={label} data-flagged={index === 3 && value > 0}>
          <dt><Icon size={16} />{label}</dt>
          <dd>
            <strong>{value.toLocaleString('en-NG')}</strong>
            {(index === 1 || index === 2) && percent !== null && <span>
              <svg width="16" height="16" viewBox="0 0 20 20" aria-hidden>
                <circle cx="10" cy="10" r="8" />
                <circle cx="10" cy="10" r="8" pathLength="100" strokeDasharray={percent + ' 100'} />
              </svg>
              {percent}%
            </span>}
          </dd>
          <dd>{note}</dd>
        </div>;
      })}
    </dl>
  );
}

function LoadingState() {
  return <div role="status" aria-busy="true" className={c.skeleton}>
    <span className="sr-only">Loading electricity workspace</span>
    <div className={`${c.health} ${c.panel}`}>{[1, 2, 3, 4].map(key => <div key={key}><i /><i /><i /></div>)}</div>
    <div className={c.operations}>
      <div className={c.panel}><i /><i />{[1, 2, 3, 4].map(key => <div key={key}><i /><i /></div>)}</div>
      <div className={c.rail}>{[1, 2].map(key => <div className={c.panel} key={key}><i /><i /><i /></div>)}</div>
    </div>
    <div className={c.panel}><i /><i /></div>
  </div>;
}
