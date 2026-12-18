import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Activity, BadgeCheck, CircleAlert, Clock3, Gauge, ListFilter, Plus, Search } from 'lucide-react';
import {
  formattedDate, readableStatus, readingQualityLabel, type ElectricityMeter as Meter, type Overview,
} from '@/components/electricity/client';
import { hierarchy, matchesSearch } from '@/components/electricity/portfolio';
import { s, SearchBox } from '../_portfolio/Workspace';
import { Picker } from '../_people/Directory';
import { MeterSheet, type MeterAction } from './MeterForms';
import c from './electricity.module.css';

type Reading = NonNullable<Meter['latestReading']>;
export type Readings = Record<string, Reading | undefined>;

export const meterFilters = {
  all: { label: 'All statuses', test: () => true },
  verified: { label: 'Verified', test: (m: Meter) => m.verificationStatus === 'verified' },
  pending: { label: 'Pending verification', test: (m: Meter) => m.verificationStatus === 'pending' },
  unverified: { label: 'Verification unavailable', test: (m: Meter) => m.verificationStatus === 'unavailable' },
  failed: { label: 'Failed', test: (m: Meter) => m.verificationStatus === 'failed' || m.monitoringStatus === 'failed' },
  verificationFailed: { label: 'Failed verification', test: (m: Meter) => m.verificationStatus === 'failed' },
  active: { label: 'Monitoring active', test: (m: Meter) => m.monitoringStatus === 'active' },
  monitoringFailed: { label: 'Monitoring failed', test: (m: Meter) => m.monitoringStatus === 'failed' },
  offline: { label: 'Offline', test: (m: Meter) => m.connectivityStatus === 'offline' },
  delayed: { label: 'Delayed', test: (m: Meter) => m.connectivityStatus === 'delayed' },
  disco: { label: 'Missing DisCo', test: (m: Meter) => !m.disco?.trim() },
  missing: { label: 'No reading', test: (m: Meter, entry?: Reading) => !m.latestReading && !m.lastSuccessfulReading && !entry },
};
export type Filter = keyof typeof meterFilters;
export const reviewFilters = ['verificationFailed', 'pending', 'unverified', 'offline', 'delayed', 'monitoringFailed', 'disco', 'missing'] as const;

function LatestReading({ meter, entry }: { meter: Meter; entry?: Reading }) {
  const latest = meter.latestReading;
  const timestamp = latest?.readingAt || meter.lastSuccessfulReading;
  // Landlord overviews can include a timestamp without the underlying reading.
  const showEntry = entry && (!timestamp || Date.parse(entry.readingAt) >= Date.parse(timestamp));
  const reading = showEntry ? entry : latest;
  return <div className={c.reading}>
    <span className={c.mobileLabel}>Latest reading</span>
    {reading ? <>
      <strong>{reading.value.toLocaleString('en-NG')} {reading.unit}</strong>
      <small>{showEntry ? 'Your entry this session' : readingQualityLabel[reading.quality] || readableStatus(reading.quality)}</small>
      <time dateTime={reading.readingAt}>{formattedDate(reading.readingAt)}</time>
    </> : timestamp ? <>
      <span>Value unavailable</span>
      <time dateTime={timestamp}>{formattedDate(timestamp)}</time>
    </> : <span data-tone="warn">No reading</span>}
  </div>;
}

function MeterRow({ meter, entry, open }: { meter: Meter; entry?: Reading; open: (action: MeterAction) => void }) {
  const { meterNumber, registrationStatus, verificationStatus, connectivityStatus, monitoringStatus } = meter;
  const verified = verificationStatus === 'verified';
  const failed = verificationStatus === 'failed';
  const canValidate = registrationStatus === 'active' && meter.meterType !== 'postpaid' &&
    (!verified || meterFilters.disco.test(meter) || !meter.vendingProvider);
  const Icon = verified ? BadgeCheck : failed ? CircleAlert : Clock3;
  const details = [meter.brand, meter.model].filter(Boolean).join(' ');
  return <article className={c.meter} aria-label={'Meter ' + meterNumber}>
    <div className={c.identity}>
      <h3>{meterNumber}</h3>
      <p>{hierarchy(meter).join(' · ') || 'Location unavailable'}</p>
      <small>{meter.disco?.trim() || <span data-tone="warn">Missing DisCo</span>} · {readableStatus(meter.meterType)}{meter.isShared && ' · Shared'}</small>
      {(details || meter.purpose) && <small>{[details, meter.purpose].filter(Boolean).join(' · ')}</small>}
      {registrationStatus !== 'active' && <small data-tone="warn">Registration {registrationStatus}</small>}
    </div>
    <div className={c.status}>
      <span className={c.badge} data-tone={verified ? 'good' : failed ? 'error' : 'warn'}>
        <Icon size={14} /><span className="sr-only">Verification </span>{readableStatus(verificationStatus)}
      </span>
      <small data-tone={monitoringStatus === 'failed' ? 'error' : undefined}><Activity size={13} />Monitoring {monitoringStatus}</small>
      <small data-tone={connectivityStatus === 'online' ? 'good' : connectivityStatus === 'unknown' ? undefined : 'warn'}>
        <i /><span className="sr-only">Connectivity </span>{connectivityStatus === 'unknown' ? 'Unreported' : readableStatus(connectivityStatus)}
      </small>
    </div>
    <LatestReading meter={meter} entry={entry} />
    <div className={c.rowActions}>
      {canValidate && <button className={s.btn} onClick={() => open({ meter, validate: true })}>Validate meter</button>}
      <button className={canValidate ? s.link : s.btn} onClick={() => open({ meter, validate: false })}>Record reading</button>
    </div>
  </article>;
}

const pageSize = 6;
type Props = {
  data: Overview;
  filter: Filter;
  select: (filter: Filter) => void;
  query: string;
  search: (value: string) => void;
  readings: Readings;
  feedback: string;
  saved: (message: string, id: string, reading?: Reading) => void;
  register: () => void;
};

export function MeterRegister({ data, filter, select, query, search, readings, feedback, saved, register }: Props) {
  const t = useTranslations();
  const [action, setAction] = useState<MeterAction | null>(null);
  const [limit, setLimit] = useState(pageSize);
  const meters = data.meters.filter(meter => meterFilters[filter].test(meter, readings[meter.id]) && matchesSearch(meter, query));
  const filtering = filter !== 'all' || Boolean(query);
  function reset() {
    select('all');
    search('');
    setLimit(pageSize);
  }
  return (
    <section id="electricity-meters" tabIndex={-1} aria-labelledby="register-title" className={`${c.panel} ${c.register}`}>
      <header className={c.head}>
        <h2 id="register-title"><Gauge size={18} />{t('operations.meterRegister')}</h2>
        <span role="status">{filtering && meters.length + ' of '}{data.meters.length} {data.meters.length === 1 ? 'meter' : 'meters'}</span>
      </header>
      {data.limited && <p className={c.hint}>Search and filters cover the latest {data.meters.length} meters.</p>}
      <div className={c.toolbar}>
        <SearchBox query={query} setQuery={q => { search(q); setLimit(pageSize); }} placeholder="Search meters or properties" />
        <Picker value={filter} onChange={value => { select(value as Filter); setLimit(pageSize); }} icon={ListFilter} label="Meter status">
          {Object.entries(meterFilters).map(([key, item]) => <option value={key} key={key}>{item.label}</option>)}
        </Picker>
      </div>
      {feedback && <p role="status" className={c.success}>{feedback}</p>}
      {meters.length ? <>
        <div className={c.columns} aria-hidden><span>Meter &amp; property</span><span>Status</span><span>Latest reading</span><span>Actions</span></div>
        {meters.slice(0, limit).map(meter => <MeterRow meter={meter} key={meter.id} open={setAction} entry={readings[meter.id]} />)}
        {meters.length > limit && <button className={c.more} onClick={() => setLimit(limit + pageSize)}>Show more meters ({meters.length - limit} remaining)</button>}
      </> : <div className={c.empty}>
        {filtering ? <>
          <Search size={22} /><h3>No matching meters</h3><p>Try a different name, number or status.</p>
          <button className={s.btn} onClick={reset}>Clear filters</button>
        </> : <>
          <Gauge size={24} /><h3>No registered meters</h3><p>Link your first meter to a property or unit to start recording readings.</p>
          <button className={s.primary} onClick={register}><Plus size={16} />Register meter</button>
        </>}
      </div>}
      {action && <MeterSheet {...action} close={() => setAction(null)}
        saved={(message, reading) => { setAction(null); saved(message, action.meter.id, reading); }} />}
    </section>
  );
}
