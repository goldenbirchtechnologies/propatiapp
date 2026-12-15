'use client';

import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  CheckCheck,
  ClipboardList,
  KeyRound,
  Mail,
  Phone,
  UserRound,
} from 'lucide-react';
import Architecture from '../../_portfolio/Architecture';
import { PageHead, Panel, Status, s } from '../../_portfolio/Workspace';
import { date, label, root } from '../../_portfolio/model';
import { Export, Filter } from '../../_rental/Shared';
import r from '../../_rental/rental.module.css';

type Booking = {
  id: string;
  tenant: string;
  phone: string | null;
  email: string;
  property: string;
  address: string;
  checkIn: string;
  payment: string;
  status: string;
};
const checks = [
  ['Power and metering', 'Confirm the electricity supply and record the meter reading.'],
  ['Internet access', 'Check network connections and share access instructions.'],
  ['Cooling and ventilation', 'Test the air conditioning and ventilation.'],
  ['Keys and access cards', 'Count the keys and test all entry points.'],
  ['Fire safety', 'Review emergency exits and locate safety equipment.'],
];

function Checklist({ booking: b }: { booking: Booking }) {
  const copyText = useTranslations();

  const key = 'propati:commercial-handover:' + b.id;
  const [done, setDone] = useState<number[]>([]);
  const [saved, setSaved] = useState(true);
  useEffect(() => {
    try {
      const draft: unknown = JSON.parse(localStorage.getItem(key) || '[]');
      if (Array.isArray(draft)) setDone(checks.map((_, i) => i).filter((i) => draft.includes(i)));
    } catch {
      setSaved(false);
    }
  }, [key]);
  function toggle(i: number) {
    const draft = done.includes(i) ? done.filter((item) => item !== i) : [...done, i];
    setDone(draft);
    try {
      localStorage.setItem(key, JSON.stringify(draft));
      setSaved(true);
    } catch {
      setSaved(false);
    }
  }
  return (
    <div className={r.split}>
      <Panel
        title={copyText('operations.handoverChecklist')}
        icon={ClipboardList}
        action={
          <span
            className={s.status}
            data-tone={done.length === checks.length ? 'green' : 'gray'}
            aria-live="polite"
          >
            {done.length} of {checks.length} checked
          </span>
        }
      >
        <progress
          className={r.progress}
          value={done.length}
          max={checks.length}
          aria-label="Checks complete"
        />
        {checks.map(([title, detail], i) => (
          <label key={title} className={r.check}>
            <input type="checkbox" checked={done.includes(i)} onChange={() => toggle(i)} />
            <span>
              <strong>{title}</strong>
              <small>{detail}</small>
            </span>
          </label>
        ))}
        <div className={r.save}>
          <small>
            {saved ? 'Draft saved on this device only.' : 'This browser couldn’t save the draft.'}
          </small>
          <Export
            title="Export handover"
            name={'handover-' + b.id}
            rows={[
              ['Property', 'Tenant', 'Check-in', 'Booking status', 'Payment', 'Item', 'Checked'],
              ...checks.map(([title], i) => [
                b.property,
                b.tenant,
                b.checkIn,
                b.status,
                b.payment,
                title,
                done.includes(i) ? 'Yes' : 'No',
              ]),
            ]}
          />
        </div>
      </Panel>
      <div>
        <Panel title={copyText('sections.tenantDetails')} icon={UserRound}>
          <strong>{b.tenant}</strong>
          <small>{b.email}</small>
          <small>{b.phone}</small>
          <div className={r.contact}>
            {b.email && (
              <a className={s.btn} href={'mailto:' + b.email}>
                <Mail size={15} />
                {copyText('common.email')}
              </a>
            )}
            {b.phone && (
              <a className={s.btn} href={'tel:' + b.phone}>
                <Phone size={15} />
                {copyText('operations.call')}
              </a>
            )}
          </div>
          <div className={s.row}>
            <span className={s.grow}>{copyText('common.checkIn')}</span>
            <strong>{date(b.checkIn)}</strong>
          </div>
          <div className={s.row}>
            <span className={s.grow}>{copyText('support.booking')}</span>
            <Status value={b.status} />
          </div>
          <div className={s.row}>
            <span className={s.grow}>{copyText('common.payment')}</span>
            <strong>{label(b.payment)}</strong>
          </div>
        </Panel>
      </div>
    </div>
  );
}

export default function MoveIn({ bookings }: { bookings: Booking[] }) {
  const copyText = useTranslations();

  const [selected, setSelected] = useState('');
  const active = bookings.find((b) => b.id === selected) ?? bookings[0];
  return (
    <div className={`${s.workspace} ${r.workspace}`}>
      <PageHead
        title={copyText('sections.commercialMoveIn')}
        description="Prepare the property and coordinate the handover with your tenant."
        actions={
          <Link className={s.btn} href={root + '/inspections'}>
            <CalendarDays size={16} />
            {copyText('navigation.inspections')}
          </Link>
        }
      />
      {bookings.length > 1 && (
        <div className={r.queue}>
          <strong>Move-in queue ({bookings.length})</strong>
          <Filter label="Select move-in" value={active.id} onChange={setSelected}>
            {bookings.map((b) => (
              <option value={b.id} key={b.id}>
                {date(b.checkIn)} · {b.property} · {b.tenant}
              </option>
            ))}
          </Filter>
        </div>
      )}
      <section className={s.hero}>
        <div className={s.city}>
          <Architecture category="commercial" panorama />
        </div>
        <div className={`${s.welcome} ${r.welcome}`}>
          <p>
            <KeyRound size={16} />
            {active ? 'Check-in · ' + date(active.checkIn) : 'Move-in queue'}
          </p>
          <h2>{active ? active.property : 'No upcoming move-ins'}</h2>
          <p>
            {active
              ? active.address
              : 'Pending and confirmed commercial bookings will appear here.'}
          </p>
          {!active && (
            <Link href={root + '/leases'} className={s.primary}>
              View leases <ArrowRight size={15} />
            </Link>
          )}
        </div>
      </section>
      {active ? (
        <Checklist key={active.id} booking={active} />
      ) : (
        <Panel title="Before the handover" icon={CheckCheck}>
          <div className={r.prep}>
            {checks.map(([title, detail], i) => (
              <div key={title}>
                <span className={s.symbol}>{i + 1}</span>
                <div>
                  <strong>{title}</strong>
                  <small>{detail}</small>
                </div>
              </div>
            ))}
          </div>
        </Panel>
      )}
    </div>
  );
}
