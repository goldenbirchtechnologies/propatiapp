'use client';

import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, DoorOpen, Download, Plus, RefreshCw, Wrench } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogCancel,
  AlertDialogFooter,
  AlertDialogAction,
} from '@/components/ui/alert-dialog';
import { Empty, PageHead, Panel, SearchBox, Status, s } from '../_portfolio/Workspace';
import { css, Filters, Overview, SelectFilter } from '../_portfolio/Insights';
import { count, label, money, newListing, period, root, unitPath } from '../_portfolio/model';
import { Thumbnail } from '../_portfolio/Insights';

export type Vacancy = {
  id: string;
  propertyId: string | null;
  title: string;
  identifier?: string;
  category: string;
  type: string;
  cover?: string;
  status: 'active' | 'draft' | 'unlisted';
  address: string;
  area: string;
  state: string;
  days: number;
  price: number | null;
  period: string;
  service?: number;
  beds?: number | null;
  baths?: number | null;
  size?: number;
  tier?: string;
};

const bands = [
  { name: '0–7 days', min: 0, max: 7, color: 'var(--active)' },
  { name: '8–30 days', min: 8, max: 30, color: '#70bca3' },
  { name: '31–90 days', min: 31, max: 90, color: '#edb066' },
  { name: '91+ days', min: 91, max: Infinity, color: '#df7a60' },
];
const inBand = (row: Vacancy, index: number) =>
  row.days >= bands[index].min && row.days <= bands[index].max;
function monthly(row: Vacancy) {
  const price = row.price ?? 0;
  if (['year', 'yearly', 'annual'].includes(row.period)) return price / 12;
  if (['night', 'nightly', 'daily'].includes(row.period)) return price * 30;
  return row.period === 'total' ? 0 : price;
}
function download(rows: Vacancy[]) {
  const data = [
    [
      'Property',
      'Unit',
      'Address',
      'Area',
      'State',
      'Price',
      'Period',
      'Record age (days)',
      'Status',
    ],
    ...rows.map((v) => [
      v.title,
      v.identifier ?? '',
      v.address,
      v.area,
      v.state,
      String(v.price ?? ''),
      v.period,
      String(v.days),
      v.status,
    ]),
  ];
  const csv = data
    .map((row) =>
      row
        .map((value) => '"' + value.replace(/^[=+@-]/, "'$&").replaceAll('"', '""') + '"')
        .join(',')
    )
    .join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = 'vacancies-' + new Date().toISOString().slice(0, 10) + '.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export default function VacanciesClient({
  rows,
  publishBlocked,
}: {
  rows: Vacancy[];
  publishBlocked: boolean;
}) {
  const copyText = useTranslations();

  const router = useRouter();
  const [refreshing, startTransition] = useTransition();
  const [pending, setPending] = useState<Vacancy[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [location, setLocation] = useState('');
  const [sort, setSort] = useState('old');
  const [scope, setScope] = useState<'all' | 'listed' | 'off' | 'older'>('all');
  const [band, setBand] = useState(-1);
  const refresh = () => startTransition(() => router.refresh());
  const listed = rows.filter((row) => row.status === 'active');
  const potential = listed.reduce((sum, v) => sum + monthly(v), 0);
  const average = rows.length
    ? Math.round(rows.reduce((sum, row) => sum + row.days, 0) / rows.length)
    : 0;
  const filtered = rows
    .filter(
      (v) =>
        (scope === 'all' ||
          (scope === 'older' ? v.days > 30 : (scope === 'listed') === (v.status === 'active'))) &&
        (!location || location === (v.state || v.area)) &&
        (band < 0 || inBand(v, band)) &&
        [v.title, v.identifier, v.area, v.state, v.address, v.type, v.id, v.tier]
          .join(' ')
          .toLowerCase()
          .includes(query.trim().toLowerCase())
    )
    .sort((a, b) => {
      if (sort === 'name') return a.title.localeCompare(b.title);
      if (sort === 'low' || sort === 'high')
        return (monthly(a) - monthly(b)) * (sort === 'low' ? 1 : -1);
      return (a.days - b.days) * (sort === 'old' ? -1 : 1);
    });
  const drafts = filtered.filter((v) => v.status === 'draft');
  const busy = saving || refreshing;
  const unpublish = pending[0]?.status === 'active';
  async function changeStatus() {
    setSaving(true);
    setError('');
    const failures: string[] = [];
    const status = unpublish ? 'draft' : 'active';
    for (const item of pending) {
      try {
        const res = await fetch('/api/listings/' + item.id, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status }),
        });
        const json = await res.json();
        if (!res.ok || json.data?.status !== status)
          throw new Error(
            json.issues?.join(' ') || json.message || json.error || copyText('operations.couldNotUpdateListing')
          );
      } catch (err) {
        failures.push(
          item.title + ' — ' + (err instanceof Error ? err.message : 'Could not update listing.')
        );
      }
    }
    setError(failures.join(' '));
    setSaving(false);
    refresh();
  }
  const reset = () => {
    setScope('all');
    setBand(-1);
    setLocation('');
    setQuery('');
  };
  return (
    <div className={s.workspace}>
      <PageHead
        title={copyText('sections.vacancies')}
        description="Manage available spaces and marketplace listings."
        actions={
          <>
            <button
              className={s.btn}
              disabled={!filtered.length || busy}
              onClick={() => download(filtered)}
            >
              <Download size={16} />
              {copyText('common.exportCsv')}
            </button>
            <Link className={s.primary} href={newListing}>
              <Plus size={16} />
              {copyText('common.createListing')}
            </Link>
          </>
        }
      />
      {rows.length > 0 && (
        <Overview
          title="Monthly rent potential"
          value={money(Math.round(potential))}
          hint="Based on live rental rates, excluding sales"
          details={[
            ['Per day', money(Math.round(potential / 30))],
            ['Per year', money(Math.round(potential * 12))],
            ['Live listings', listed.length],
          ]}
        >
          <Panel
            title="Time in inventory"
            action={<small>Average · {count(average, 'day')}</small>}
          >
            <div className={css.bands}>
              {bands.map(({ name, color }, index) => {
                const n = rows.filter((v) => inBand(v, index)).length;
                return (
                  <button
                    key={name}
                    aria-pressed={band === index}
                    onClick={() => {
                      setBand(band === index ? -1 : index);
                      setScope('all');
                    }}
                  >
                    {name}
                    <span className={css.track}>
                      <i style={{ background: color, width: (n / rows.length) * 100 + '%' }} />
                    </span>
                    <b>{n}</b>
                  </button>
                );
              })}
            </div>
            <small className="pt-3">
              Measured from the date each listing or unlisted space was created.
            </small>
          </Panel>
        </Overview>
      )}
      {publishBlocked && (
        <Link className={s.link} href={root + '?onboarding=1'}>
          Complete onboarding to publish drafts <ArrowRight size={15} />
        </Link>
      )}
      {error && (
        <p role="alert" className={css.alert}>
          {error}
        </p>
      )}
      <div className={s.bar}>
        <SearchBox
          query={query}
          setQuery={setQuery}
          placeholder="Find a property, unit or address"
        />
        <SelectFilter label={copyText('common.location')} value={location} onChange={setLocation}>
          <option value="">{copyText('discovery.allLocations')}</option>
          {Array.from(new Set(rows.map((v) => v.state || v.area)))
            .filter(Boolean)
            .map((v) => (
              <option key={v}>{v}</option>
            ))}
        </SelectFilter>
        <SelectFilter label="Sort vacancies" value={sort} onChange={setSort}>
          <option value="old">{copyText('workspace.oldestFirst')}</option>
          <option value="new">{copyText('common.newestFirst')}</option>
          <option value="high">Highest monthly rent</option>
          <option value="low">Lowest monthly rent</option>
          <option value="name">{copyText('operations.propertyName')}</option>
        </SelectFilter>
        <button
          className={s.iconBtn}
          disabled={busy}
          aria-label="Refresh vacancies"
          onClick={refresh}
        >
          <RefreshCw size={16} className={busy ? 'animate-spin' : ''} />
        </button>
      </div>
      <section aria-label="Vacancy records" className={s.list + ' ' + css.table} aria-busy={busy}>
        <div className={css.toolbar}>
          <Filters
            value={scope}
            onChange={(key) => {
              setScope(key);
              setBand(-1);
            }}
            items={[
              ['all', 'All', rows.length],
              ['listed', 'Listed', listed.length],
              ['off', 'Unlisted', rows.length - listed.length],
              ['older', 'Over 30 days', rows.filter((v) => v.days > 30).length],
            ]}
          />
          {drafts.length > 1 && !publishBlocked && (
            <button className={s.link} disabled={busy} onClick={() => setPending(drafts)}>
              {copyText('workspace.publish')} {count(drafts.length, 'draft')} <ArrowRight size={14} />
            </button>
          )}
        </div>
        {band >= 0 && (
          <div className={css.reset}>
            {bands[band].name}
            <button className={s.link} onClick={() => setBand(-1)}>
              Clear range
            </button>
          </div>
        )}
        {filtered.map((v) => {
          const fresh = v.status === 'unlisted';
          const live = v.status === 'active';
          const href =
            fresh && v.propertyId ? unitPath(v.propertyId, v.id) : root + '/listing/' + v.id;
          return (
            <article key={v.id} className={css.vacancy}>
              <Link href={href} className={css.identity}>
                <Thumbnail category={v.category} cover={v.cover} name={v.title} />
                <span>
                  <strong>{[v.title, v.identifier].filter(Boolean).join(' · ')}</strong>
                  <small>{[v.address || v.area, v.state].filter(Boolean).join(', ')}</small>
                  <small>
                    {[
                      label(v.type),
                      v.beds ? v.beds + ' bed' : '',
                      v.baths ? v.baths + ' bath' : '',
                      v.size ? v.size + ' m²' : '',
                      v.tier,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </small>
                </span>
              </Link>
              <div>
                {fresh ? (
                  'No price set'
                ) : (
                  <>
                    <strong>{money(v.price)}</strong>
                    {period(v.period)}
                    <small>Service charge · {money(v.service)}</small>
                  </>
                )}
              </div>
              <div>
                <Status value={v.status} text={live ? copyText('common.listed') : label(v.status)} />
                <small>{count(v.days, 'day')}</small>
              </div>
              <div>
                {fresh ? (
                  <Link className={s.btn} href={newListing + '?spaceId=' + v.id}>
                    List space
                  </Link>
                ) : (
                  <button
                    className={s.btn}
                    disabled={busy || (!live && publishBlocked)}
                    onClick={() => setPending([v])}
                  >
                    {live ? 'Unpublish' : copyText('workspace.publish')}
                  </button>
                )}
                <Link
                  className={s.iconBtn}
                  aria-label={'Maintenance for ' + v.title}
                  href={root + '/maintenance?propertyId=' + (v.propertyId || v.id)}
                >
                  <Wrench size={16} />
                </Link>
              </div>
            </article>
          );
        })}
        {!filtered.length && (
          <Empty
            icon={DoorOpen}
            title={rows.length ? 'No matching vacancies' : 'No vacancies yet'}
            action={
              rows.length ? (
                <button className={s.link} onClick={reset}>
                  {copyText('common.resetFilters')}
                </button>
              ) : (
                <Link href={root + '/properties'} className={s.link}>
                  {copyText('workspace.viewProperties')}
                </Link>
              )
            }
          />
        )}
      </section>
      <AlertDialog
        open={!!pending.length}
        onOpenChange={(open) => {
          if (!open) setPending([]);
        }}
      >
        <AlertDialogContent className={s.popup}>
          <AlertDialogTitle>
            {unpublish
              ? 'Move listing to drafts?'
              : 'Publish ' + count(pending.length, 'listing') + '?'}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {unpublish
              ? 'This listing will leave the public marketplace.'
              : 'These listings will be visible on the public marketplace.'}
          </AlertDialogDescription>
          <ul className="py-3">
            {pending.map((item) => (
              <li key={item.id}>
                {item.title} {item.identifier} · {money(item.price)}
                {period(item.period)}
              </li>
            ))}
          </ul>
          <AlertDialogFooter>
            <AlertDialogCancel>{copyText('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction className={s.primary} onClick={changeStatus}>
              {unpublish ? 'Unpublish' : copyText('workspace.publish')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
