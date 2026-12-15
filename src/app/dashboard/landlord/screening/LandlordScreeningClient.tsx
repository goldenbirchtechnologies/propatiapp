'use client';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  Clock3,
  PhoneCall,
  PhoneMissed,
  ExternalLink,
} from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { PageHead, SearchBox, Stats, Status, s } from '../_portfolio/Workspace';
import { root, date, label } from '../_portfolio/model';
import {
  Blank,
  Export,
  downloadCsv,
  Filters,
  Picker,
  Identity,
  Sheet,
  d,
} from '../_people/Directory';

type Screening = {
  id: string;
  tenant: string;
  property: string;
  date: string;
  status: string;
  notes: string;
  method: string;
  link: string;
};
type Candidate = {
  id: string;
  tenant: { id: string; fullName: string };
  listing: { id: string; title: string };
};
const states = [
  'scheduled',
  'awaiting_confirmation',
  'rescheduled',
  'in_progress',
  'awaiting_results',
  'completed',
  'cancelled',
  'no_show',
];
const scheduled = states.slice(0, 3);
const time = (value: string) =>
  new Date(value).toLocaleTimeString('en-GB', {
    timeZone: 'Africa/Lagos',
    hour: '2-digit',
    minute: '2-digit',
  });
const local = (value: string) =>
  new Date(new Date(value).getTime() + 3600000).toISOString().slice(0, 16);
const month = (value: string) =>
  new Date(value).toLocaleDateString('en-GB', {
    month: 'long',
    year: 'numeric',
    timeZone: 'Africa/Lagos',
  });

export default function LandlordScreeningClient({
  initialScreenings: calls,
  applications,
  selectedId,
}: {
  initialScreenings: Screening[];
  applications: Candidate[];
  selectedId?: string;
}) {
  const copyText = useTranslations();

  const router = useRouter();
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [period, setPeriod] = useState('all');
  const [editing, setEditing] = useState<Screening | 'new' | null>(selectedId ? 'new' : null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const current = editing === 'new' ? null : editing;
  const counts = (key: string) => calls.filter((c) => c.status === key).length;
  const filtered = calls.filter(
    (c) =>
      (filter === 'all' || filter === c.status) &&
      (period === 'all' || period === month(c.date)) &&
      [c.tenant, c.property, c.notes, c.method]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase())
  );
  const reset = () => {
    setQuery('');
    setPeriod('all');
    setFilter('all');
  };
  function close() {
    setEditing(null);
    setError('');
    if (selectedId) router.replace(root + '/screening', { scroll: false });
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const applicant = applications.find((a) => a.id === data.get('candidate'));
    const dateValue = String(data.get('date'));
    const scheduledAt =
      current && local(current.date) === dateValue
        ? current.date
        : new Date(dateValue + ':00+01:00').toISOString();
    if (
      (!current || scheduledAt !== current.date) &&
      new Date(scheduledAt).getTime() <= Date.now()
    ) {
      setError('Choose a time in the future.');
      return;
    }
    const meetingLink = String(data.get('link')).trim();
    if (meetingLink && !/^https?:\/\//i.test(meetingLink)) {
      setError('Enter a meeting link starting with https:// or http://.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/screening-calls' + (current ? '/' + current.id : ''), {
        method: current ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(current
            ? { status: data.get('status') }
            : { listingId: applicant?.listing.id, tenantId: applicant?.tenant.id }),
          scheduledAt,
          meetingMethod: data.get('method'),
          meetingLink: meetingLink || (current ? null : undefined),
          notes: data.get('notes'),
          timeZone: 'Africa/Lagos',
        }),
      });
      const json = await response.json();
      if (!response.ok)
        throw new Error(
          typeof json.error === 'string' ? json.error : 'Check the call details and try again.'
        );
      toast({ title: current ? 'Call updated.' : 'Screening call scheduled.' });
      reset();
      close();
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save call. Please retry.');
    } finally {
      setBusy(false);
    }
  }
  const exportCalls = () =>
    downloadCsv('screening-calls', [
      ['Applicant', 'Property', 'Date', 'Time (WAT)', 'Status', 'Method', 'Notes'],
      ...filtered.map((c) => [
        c.tenant,
        c.property,
        date(c.date),
        time(c.date),
        label(c.status),
        c.method,
        c.notes,
      ]),
    ]);
  return (
    <div className={s.workspace}>
      <PageHead
        title={copyText('sections.screeningCalls')}
        description="Schedule interviews and record the outcome of each call."
        actions={
          <>
            <Export onClick={exportCalls} disabled={!filtered.length} />
            <button className={s.primary} onClick={() => setEditing('new')}>
              <CalendarPlus size={16} />
              {copyText('operations.scheduleCall')}
            </button>
          </>
        }
      />
      <Stats
        items={[
          {
            title: 'Upcoming',
            value: calls.filter(
              (c) => scheduled.includes(c.status) && +new Date(c.date) >= Date.now()
            ).length,
            icon: CalendarDays,
          },
          { title: 'Awaiting results', value: counts('awaiting_results'), icon: Clock3 },
          { title: 'Completed', value: counts('completed'), icon: CheckCircle2 },
          { title: 'Missed calls', value: counts('no_show'), icon: PhoneMissed },
        ]}
      />
      <section className={d.directory} aria-label={copyText('sections.screeningCalls')}>
        <Filters
          value={filter}
          onChange={setFilter}
          items={[
            ['all', 'All calls', calls.length],
            ...states
              .filter(
                (k) =>
                  ['scheduled', 'completed', 'cancelled', 'no_show'].includes(k) || counts(k) > 0
              )
              .map((k): [string, string, number] => [k, label(k), counts(k)]),
          ]}
        />
        <div className={d.toolbar}>
          <SearchBox query={query} setQuery={setQuery} placeholder="Search calls or notes" />
          <Picker label="Call month" icon={CalendarDays} value={period} onChange={setPeriod}>
            <option value="all">{copyText('operations.allMonths')}</option>
            {[...new Set(calls.map((c) => month(c.date)))].map((m) => (
              <option key={m}>{m}</option>
            ))}
          </Picker>
        </div>
        {!filtered.length ? (
          <Blank
            title="No screening calls yet"
            icon={PhoneCall}
            reset={query || filter !== 'all' || period !== 'all' ? reset : undefined}
            detail={
              applications.length
                ? 'Choose an applicant and a time for your first interview.'
                : 'You can schedule a call once you have an application to review.'
            }
          >
            {applications.length ? (
              <button className={s.primary} onClick={() => setEditing('new')}>
                Schedule first call
              </button>
            ) : (
              <Link className={s.btn} href={root + '/applications'}>
                View applications
              </Link>
            )}
          </Blank>
        ) : (
          <table className={d.records}>
            <thead>
              <tr>
                <th>{copyText('common.applicant')}</th>
                <th>{copyText('common.property')}</th>
                <th>Time (WAT)</th>
                <th>{copyText('common.status')}</th>
                <th>{copyText('common.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((c) => (
                <tr key={c.id}>
                  <td>
                    <Identity name={c.tenant} email={c.method} />
                  </td>
                  <td data-label="Property">{c.property}</td>
                  <td data-label="Time (WAT)">
                    <strong>{date(c.date)}</strong>
                    <small>{time(c.date)}</small>
                  </td>
                  <td data-label="Status">
                    <Status
                      value={
                        c.status === 'completed'
                          ? 'active'
                          : scheduled.includes(c.status)
                            ? 'pending'
                            : c.status
                      }
                      text={label(c.status)}
                    />
                  </td>
                  <td>
                    <button className={s.btn} onClick={() => setEditing(c)}>
                      {copyText('common.view')}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      {editing && (
        <Sheet
          title={current ? 'Call details' : 'Schedule a call'}
          description={
            current
              ? current.tenant + ' · ' + current.property
              : 'Choose an applicant and a time in West Africa Time (WAT).'
          }
          onClose={close}
          busy={busy}
        >
          {!current && !applications.length ? (
            <>
              <p className={d.note}>
                There are no pending applications or applications under review.
              </p>
              <Link className={s.primary} href={root + '/applications'}>
                View applications
              </Link>
            </>
          ) : (
            <form className={d.form} onSubmit={save}>
              {current ? (
                <label>
                  {copyText('common.status')}
                  <select name="status" defaultValue={current.status}>
                    {states.map((k) => (
                      <option key={k} value={k}>
                        {label(k)}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <label>
                  Applicant and property
                  <select name="candidate" defaultValue={selectedId || ''} required>
                    <option value="">Select application</option>
                    {applications.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.tenant.fullName} · {a.listing.title}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label>
                Date and time (WAT)
                <input
                  type="datetime-local"
                  name="date"
                  required
                  defaultValue={current ? local(current.date) : ''}
                />
              </label>
              <label>
                Meeting method
                <input
                  name="method"
                  maxLength={80}
                  required
                  defaultValue={current?.method || 'Phone call'}
                />
              </label>
              <label>
                Meeting link (optional)
                <input type="url" name="link" placeholder="https://" defaultValue={current?.link} />
              </label>
              {current && /^https?:\/\//i.test(current.link) && (
                <a href={current.link} target="_blank" rel="noreferrer" className={s.link}>
                  Open meeting <ExternalLink size={14} />
                </a>
              )}
              <label>
                Notes shared with the applicant
                <textarea name="notes" maxLength={5000} defaultValue={current?.notes} />
              </label>
              {error && (
                <p role="alert" className={d.error}>
                  {error}
                </p>
              )}
              <div className={d.end}>
                <button type="button" className={s.btn} onClick={close} disabled={busy}>
                  {copyText('common.cancel')}
                </button>
                <button className={s.primary} disabled={busy}>
                  {busy ? copyText('common.saving') : current ? copyText('common.saveChanges') : copyText('operations.scheduleCall')}
                </button>
              </div>
            </form>
          )}
        </Sheet>
      )}
    </div>
  );
}
