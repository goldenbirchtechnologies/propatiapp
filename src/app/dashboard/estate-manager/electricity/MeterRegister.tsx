import { useState } from 'react';
import {
  BadgeCheck, ChevronLeft, ChevronRight, CircleAlert, Clock3, Gauge, Inbox, Plus, Search,
} from 'lucide-react';
import { Empty } from '@/components/estate-tenancy/Workspace';
import {
  formattedDate, readableStatus, reviewRequest, type ElectricityMeter as Meter, type Overview,
} from '@/components/electricity/client';
import { connection, connections, filters, hierarchy, initialFilters, matchesSearch, matchesStatus, type Filter } from './portfolio';
import { MeterSheet } from './MeterForms';
import s from './power.module.css';

type Operations = { data: Overview; reload: () => Promise<void> };
type Selection = typeof initialFilters;
type Action = { meter: Meter; validate: boolean };
const pageSize = 6;

function MeterRow({ meter, open }: { meter: Meter; open: (action: Action) => void }) {
  const [place, ...rest] = hierarchy(meter);
  const verified = meter.verificationStatus === 'verified';
  const failed = meter.verificationStatus === 'failed';
  const Icon = verified ? BadgeCheck : failed ? CircleAlert : Clock3;
  const state = connection(meter);
  const latest = meter.latestReading;
  const missingDisco = matchesStatus(meter, 'disco');
  const canValidate = meter.meterType !== 'postpaid' && meter.registrationStatus === 'active' &&
    (!verified || missingDisco || !meter.vendingProvider);

  return (
    <article className={s.meter} aria-label={'Meter ' + meter.meterNumber}>
      <div className={s.identity}>
        <h3>{meter.meterNumber}</h3>
        <p>{readableStatus(meter.meterType)} · {missingDisco ? <span data-tone="warning">No DisCo</span> : meter.disco}</p>
        <span className={s.badge} data-tone={verified ? 'good' : failed ? 'error' : 'warning'}>
          <Icon size={13} aria-hidden /><span className="sr-only">Verification </span>{readableStatus(meter.verificationStatus)}
        </span>
      </div>
      <div className={s.place}>
        <strong>{place || 'Location unavailable'}</strong>
        {rest.length > 0 && <p>{rest.join(' · ')}</p>}
        {(meter.isShared || meter.purpose) && <p>{[meter.isShared && 'Shared', meter.purpose].filter(Boolean).join(' · ')}</p>}
        {(meter.brand || meter.model) && <p>{[meter.brand, meter.model].filter(Boolean).join(' ')}</p>}
      </div>
      <div>
        <span className={s.mobileLabel}>Monitoring </span>
        <strong data-tone={meter.monitoringStatus === 'failed' ? 'error' : undefined}>{readableStatus(meter.monitoringStatus)}</strong>
        <p className={s.connection} data-tone={state === 'offline' || state === 'delayed' ? 'warning' : undefined}>
          <i data-state={state} /><span className="sr-only">Connectivity </span>{connections[state]}
        </p>
        {matchesStatus(meter, 'provider') && <p data-tone="warning">
          {meter.meterType === 'prepaid' && !meter.vendingProvider ? 'No vending provider' : 'No monitoring provider'}
        </p>}
      </div>
      <div className={s.reading}>
        <span className={s.mobileLabel}>Latest reading </span>
        {latest ? <><strong>{latest.value.toLocaleString('en-NG')} {latest.unit}</strong>
          <p>{readableStatus(latest.readingType)} · {formattedDate(latest.readingAt)}</p></> : <p>Unavailable</p>}
        <button className={s.link} onClick={() => open({ meter, validate: false })}>Record reading</button>
        {canValidate && <button className={s.link} onClick={() => open({ meter, validate: true })}>
          {missingDisco ? 'Resolve missing DisCo' : 'Validate meter'}
        </button>}
      </div>
    </article>
  );
}

export function MeterRegister({ data, selection, setSelection, register, reload }: Operations & {
  selection: Selection; setSelection: (selection: Selection) => void; register: () => void;
}) {
  const [action, setAction] = useState<Action | null>(null);
  const [message, setMessage] = useState('');
  const { status, query, assignment } = selection;
  const change = (next: Partial<Selection>) => {
    setMessage('');
    setSelection({ ...selection, page: 0, ...next });
  };
  const rows = data.meters.filter(meter => matchesSearch(meter, query) && matchesStatus(meter, status) &&
    (assignment === 'all' || (assignment === 'shared' ? meter.isShared || meter.assignmentKind === 'shared' : meter.assignmentKind === assignment)));
  const page = Math.min(selection.page, Math.max(0, Math.ceil(rows.length / pageSize) - 1));
  const start = page * pageSize;
  const hasFilter = status !== 'all' || query || assignment !== 'all';
  const clear = () => change(initialFilters);
  const move = (step: number) => {
    change({ page: page + step });
    document.getElementById('electricity-meters')?.focus();
    document.getElementById('electricity-meters')?.scrollIntoView({ block: 'start' });
  };
  return (
    <section className={s.register} id="electricity-meters" aria-labelledby="register-title" tabIndex={-1}>
      <header className={s.split}>
        <h2 id="register-title">Meter register <span className={s.count} aria-live="polite">{rows.length}</span></h2>
        {hasFilter && <button className={s.link} onClick={clear}>Clear filters</button>}
        {data.requests.some(item => item.status === 'pending') && <a href="#meter-requests" className={s.jump}>Review requests</a>}
      </header>
      {data.meters.length > 0 && <div className={s.tools}>
        <label>
          <Search size={16} aria-hidden />
          <input aria-label="Search meters" type="search" placeholder="Search meter, location or DisCo" value={query}
            onChange={event => change({ query: event.target.value })} />
        </label>
        <select aria-label="Filter location type" value={assignment} onChange={event => change({ assignment: event.target.value })}>
          <option value="all">All locations</option><option value="property">Properties</option><option value="unit">Units</option>
          <option value="common_area">Common areas</option><option value="shared">Shared meters</option>
        </select>
        <select aria-label="Filter meter status" value={status} onChange={event => change({ status: event.target.value as Filter })}>
          {Object.entries(filters).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </div>}
      {data.limited && <p className={s.hint}>Searching the latest {data.meters.length} of {data.summary.meterCount} meters.</p>}
      {status === 'attention' && <p className={s.hint}>Meters that failed verification or are offline.</p>}
      {status === 'provider' && <p className={s.hint}>Prepaid meters without a vending provider or actively monitored meters without a monitoring provider.</p>}
      {message && <p className={s.feedback} role="status">{message}</p>}
      {!data.meters.length ? <Empty icon={Gauge} title="No meters registered" description="Link your first meter to a property, a shared area or a unit to start recording readings.">
        <button className={s.outline} onClick={register}><Plus size={16} aria-hidden />Register meter</button>
      </Empty> : !rows.length ? <Empty icon={Search} title="No meters match these filters" description="Try a different meter number, location or status.">
        <button className={s.outline} onClick={clear}>Clear filters</button>
      </Empty> : <>
        <div className={s.columns} aria-hidden><span>Meter</span><span>Location</span><span>Monitoring</span><span>Latest reading</span></div>
        {rows.slice(start, start + pageSize).map(meter => <MeterRow key={meter.id} meter={meter} open={setAction} />)}
        {rows.length > pageSize && <footer className={s.pager}>
          <span>{start + 1}–{Math.min(start + pageSize, rows.length)} of {rows.length} meters</span>
          <button aria-label="Previous meters" disabled={!page} onClick={() => move(-1)}><ChevronLeft size={16} aria-hidden /></button>
          <button aria-label="Next meters" disabled={start + pageSize >= rows.length} onClick={() => move(1)}><ChevronRight size={16} aria-hidden /></button>
        </footer>}
      </>}
      {action && <MeterSheet {...action} close={() => setAction(null)} saved={text => {
        setAction(null);
        setMessage(text);
        void reload();
      }} />}
    </section>
  );
}

export function RequestQueue({ data, reload }: Operations) {
  const [count, setCount] = useState(2);
  const [busy, setBusy] = useState<{ id: string; status: string } | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const pending = data.requests.filter(item => item.status === 'pending');
  const queue = pending.concat(data.requests.filter(item => item.status !== 'pending'));

  async function decide(id: string, status: 'approved' | 'rejected') {
    setError('');
    setMessage('');
    setBusy({ id, status });
    try {
      await reviewRequest(id, status);
      setMessage(status === 'approved' ? 'Meter added as unverified.' : 'Meter request rejected.');
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to review request.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className={s.requests} id="meter-requests" aria-labelledby="requests-title" tabIndex={-1}>
      <header className={s.split}>
        <h2 id="requests-title">Meter requests</h2>
        {pending.length > 0 && <span className={s.badge} data-tone="warning">{pending.length} pending</span>}
      </header>
      {message && <p className={s.feedback} role="status">{message}</p>}
      {error && <p className={s.problem} role="alert">{error}</p>}
      {!queue.length && <div className={s.empty}>
        <Inbox size={24} aria-hidden />
        <h3>No pending requests</h3><p>Resident meter requests will appear here for review.</p>
      </div>}
      {queue.slice(0, count).map(item => {
        const location = item.unitId && data.locations.find(loc => loc.kind === 'unit' && loc.id === item.unitId);
        const saving = busy?.id === item.id;
        return (
          <article key={item.id} className={s.request}>
            <div className={s.split}>
              <h3>{item.meterNumber}</h3>
              <span>{item.disco || 'No DisCo'}</span>
            </div>
            <strong>{item.requestedBy?.fullName || 'Requester unavailable'}</strong>
            <p>{location ? location.label : item.unitId ? 'Unit details unavailable' : 'No active unit linked'}</p>
            <p>{readableStatus(item.status)} · <time dateTime={item.createdAt}>{formattedDate(item.createdAt)}</time></p>
            {item.reason && <blockquote>{item.reason}</blockquote>}
            {item.status === 'pending' && <>
              {!item.unitId && <p data-tone="warning">An administrator must link an active unit before you can review this request.</p>}
              <div className={s.actions}>
                <button className={s.outline} disabled={!!busy || !item.unitId} onClick={() => decide(item.id, 'approved')}>
                  {saving && busy.status === 'approved' ? 'Adding…' : 'Add as unverified meter'}
                </button>
                <button className={s.reject} disabled={!!busy || !item.unitId} onClick={() => decide(item.id, 'rejected')}>
                  {saving && busy.status === 'rejected' ? 'Rejecting…' : 'Reject'}
                </button>
              </div>
            </>}
          </article>
        );
      })}
      {queue.length > count && <button className={s.more} onClick={() => setCount(count + 4)}>Show more requests</button>}
    </section>
  );
}
