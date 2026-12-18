import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Activity, Cable, Inbox, Zap } from 'lucide-react';
import { formattedDate, readableStatus, reviewRequest, type Overview } from '@/components/electricity/client';
import { hierarchy } from '@/components/electricity/portfolio';
import { s } from '../_portfolio/Workspace';
import c from './electricity.module.css';

export function Services({ services }: { services: Overview['services'] }) {
  const { vendingAvailable, monitoringAvailable } = services;
  const servicesList = [
    {
      label: 'Prepaid vending', icon: Zap, available: vendingAvailable,
      detail: vendingAvailable ? 'Eligible prepaid meters can receive tokens.' : 'New purchases are paused. Delivered tokens are still available.',
    },
    {
      label: 'Remote monitoring', icon: Activity, available: monitoringAvailable,
      detail: monitoringAvailable ? 'Connected meters can report readings automatically.' : 'Record readings manually until monitoring resumes.',
    },
  ];
  return <section className={c.panel} aria-labelledby="provider-title">
    <header className={c.head}><h2 id="provider-title"><Cable size={18} />Provider connections</h2></header>
    {vendingAvailable !== monitoringAvailable && <p className={c.hint} data-tone="warn">Partially available</p>}
    {servicesList.map(({ label, icon: Icon, available, detail }) => <div key={label} className={c.service}>
      <div><h3><Icon size={15} />{label}</h3>
        <span data-tone={available ? 'good' : 'warn'}><i />{available ? 'Connected' : 'Unavailable'}</span>
      </div>
      <p>{detail}</p>
    </div>)}
  </section>;
}

type Request = Overview['requests'][number];
type Decision = 'approved' | 'rejected';

function unitLabel(data: Overview, id: string | null) {
  if (!id) return 'No active unit linked';
  const location = data.locations.find(place => place.kind === 'unit' && place.id === id);
  if (location) return location.label;
  const linked = data.meters.find(meter => meter.unit?.id === id);
  return linked ? hierarchy(linked).join(' · ') : 'Unit details unavailable';
}

export function MeterRequests({ data, pending, reload }: { data: Overview; pending: number; reload: () => Promise<void> }) {
  const t = useTranslations();
  const [limit, setLimit] = useState(2);
  const [busy, setBusy] = useState<{ id: string; status: Decision } | null>(null);
  const [error, setError] = useState<{ id: string; message: string } | null>(null);
  const [message, setMessage] = useState('');
  const queue = [...data.requests].sort((a, b) => Number(b.status === 'pending') - Number(a.status === 'pending'));

  async function decide(request: Request, status: Decision) {
    if (busy || !request.unitId) return;
    setBusy({ id: request.id, status });
    setError(null);
    setMessage('');
    try {
      await reviewRequest(request.id, status);
      setMessage(status === 'approved' ? request.meterNumber + ' added as an unverified meter.' : 'Request for ' + request.meterNumber + ' rejected.');
      document.getElementById('electricity-requests')?.focus({ preventScroll: true });
      await reload();
    } catch (cause) {
      setError({ id: request.id, message: cause instanceof Error ? cause.message : 'Unable to review this request.' });
    } finally {
      setBusy(null);
    }
  }

  return <section id="electricity-requests" tabIndex={-1} className={c.panel} aria-labelledby="requests-title">
    <header className={c.head}>
      <h2 id="requests-title"><Inbox size={18} />{t('operations.meterRequests')}</h2>
      {pending > 0 && <span className={c.badge} data-tone="warn">{pending} pending</span>}
    </header>
    {message && <p role="status" className={c.success}>{message}</p>}
    {!queue.length && <div className={c.empty}>
      <Inbox size={21} /><h3>{message ? 'All requests reviewed' : 'No pending requests'}</h3>
      <p>Tenant and agent requests will appear here.</p>
    </div>}
    {queue.slice(0, limit).map(item => {
      const open = item.status === 'pending';
      const deciding = busy?.id === item.id;
      return <article className={c.request} key={item.id} aria-busy={deciding}>
        <div>
          <h3>{item.meterNumber}</h3>
          <span className={c.badge} data-tone={open ? 'warn' : item.status === 'rejected' ? undefined : 'good'}>{readableStatus(item.status)}</span>
        </div>
        <p>{item.disco || 'DisCo unavailable'} · {unitLabel(data, item.unitId)}</p>
        <small>{item.requestedBy?.fullName || 'Requester unavailable'} · <time dateTime={item.createdAt}>{formattedDate(item.createdAt)}</time></small>
        <p className={c.reason}>{item.reason || 'No reason provided.'}</p>
        {open && <>
          {!item.unitId && <p data-tone="warn">An administrator must review requests without a linked unit.</p>}
          <div className={c.decisions}>
            <button className={s.btn} disabled={!!busy || !item.unitId} onClick={() => decide(item, 'approved')}>
              {deciding && busy.status === 'approved' ? 'Adding…' : 'Add as unverified meter'}
            </button>
            <button className={s.link} disabled={!!busy || !item.unitId} onClick={() => decide(item, 'rejected')}>
              {deciding && busy.status === 'rejected' ? 'Rejecting…' : 'Reject'}
            </button>
          </div>
        </>}
        {error?.id === item.id && <p role="alert" className={c.error}>{error.message}</p>}
      </article>;
    })}
    {queue.length > limit && <button className={c.more} onClick={() => setLimit(limit + 3)}>Show more requests ({queue.length - limit})</button>}
  </section>;
}
