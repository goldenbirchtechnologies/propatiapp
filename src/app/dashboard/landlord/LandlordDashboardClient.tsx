'use client';

import { useTranslations, useLocale } from 'next-intl';
import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Building2,
  CalendarDays,
  ChartNoAxesColumn,
  ChevronRight,
  CircleCheck,
  CircleDollarSign,
  ClipboardList,
  Clock3,
  DoorOpen,
  Download,
  FileSearch,
  KeyRound,
  Layers,
  ListChecks,
  Mail,
  Megaphone,
  Plus,
  Search,
  Users,
  Wallet,
  Wrench,
} from 'lucide-react';
import { Activity, Cover, Empty, Panel, SearchBox, Stats, Status, s } from './_portfolio/Workspace';
import Architecture from './_portfolio/Architecture';
import AnimatedContent from '@/components/react-bits/AnimatedContent';
import BlurText from '@/components/react-bits/BlurText';
import {
  count,
  money,
  newListing,
  percent,
  propertiesPath,
  propertyPath,
  root,
  summary,
  type Asset,
} from './_portfolio/model';

type RecordRow = { id: string; title: string; detail: string; status: string; at: string };
type Props = {
  name: string;
  today: string;
  assets: Asset[];
  applications: number;
  maintenance: number;
  pending: number;
  months: { label: string; value: number }[];
  tickets: RecordRow[];
  tenancies: RecordRow[];
};

function Occupancy({ totals }: { totals: ReturnType<typeof summary> }) {
  const copyText = useTranslations();

  const { units, occupied, available } = totals;
  const other = units - occupied - available;
  const segments = [
    { label: copyText('common.occupied'), value: occupied, color: 'var(--active)' },
    { label: copyText('common.available'), value: available, color: 'var(--aqua)' },
    { label: copyText('common.other'), value: other, color: 'var(--faint)' },
  ];
  return (
    <Panel
      title={copyText('overview.unitOccupancy')}
      action={
        <Link className={s.link} href={root + '/vacancies'}>
          {copyText('sections.vacancies')} <ArrowUpRight size={15} />
        </Link>
      }
    >
      <div className={s.occupancy}>
        <div className={s.donut}>
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle cx="60" cy="60" r="51" stroke="var(--line)" />
            {segments.map(({ value, color, label }, i) => {
              const share = units ? (value / units) * 100 : 0;
              const offset = segments.slice(0, i).reduce((n, v) => n + v.value, 0);
              return (
                !!share && (
                  <circle
                    key={label}
                    cx="60"
                    cy="60"
                    r="51"
                    pathLength="100"
                    stroke={color}
                    strokeDasharray={`${share === 100 ? 100 : Math.max(0.1, share - 0.75)} 100`}
                    strokeDashoffset={(-offset / units) * 100}
                  />
                )
              );
            })}
          </svg>
          <strong>{percent(occupied, units)}</strong>
          <small>{copyText('common.occupied')}</small>
        </div>
        <div className={s.legend}>
          {segments.map(({ label, value, color }) => (
            <div key={label}>
              <i style={{ backgroundColor: color }} />
              {label}
              <b>{value}</b>
            </div>
          ))}
          <div>
            {copyText('overview.totalUnits')}<b>{units}</b>
          </div>
        </div>
      </div>
    </Panel>
  );
}

function Revenue({ months, today }: { months: Props['months']; today: string }) {
  const copyText = useTranslations();

  const [active, setActive] = useState(months.length - 1);
  const max = Math.max(1, ...months.map((m) => m.value));
  const csv = ['Month,Released payments (NGN)', ...months.map((m) => `${m.label},${m.value}`)].join(
    '\r\n'
  );
  return (
    <Panel
      title={copyText('overview.monthlyCollections')}
      icon={ChartNoAxesColumn}
      action={
        <a
          className={s.link}
          download={`collections-${today.slice(0, 10)}.csv`}
          href={'data:text/csv;charset=utf-8,' + encodeURIComponent(csv)}
        >
          <Download size={15} />
          {copyText('common.exportCsv')}
        </a>
      }
    >
      <div className={s.amount} aria-live="polite">
        {money(months[active].value)} <small>{months[active].label} {copyText('overview.releasedPayments')}</small>
      </div>
      <div className={s.chart}>
        {months.map((m, i) => (
          <button
            key={m.label}
            aria-label={m.label + ' ' + money(m.value)}
            aria-pressed={active === i}
            onClick={() => setActive(i)}
            onFocus={() => setActive(i)}
          >
            <span style={{ height: `${(m.value / max) * 78}%` }} />
            {m.label}
          </button>
        ))}
      </div>
    </Panel>
  );
}

function Records({ items, tenants = false }: { items: RecordRow[]; tenants?: boolean }) {
  const copyText = useTranslations();

  return (
    <Panel
      icon={tenants ? Users : Wrench}
      title={tenants ? copyText('overview.recentTenancies') : copyText('operations.openMaintenance')}
      action={
        <Link className={s.link} href={root + (tenants ? '/tenants' : '/maintenance')}>
          {copyText('common.viewAll')} <ArrowRight size={14} />
        </Link>
      }
    >
      {items.length ? (
        items.map((row) => (
          <div className={s.row} key={row.id}>
            <div className={s.grow}>
              <strong>{row.title}</strong>
              <small>{row.detail}</small>
            </div>
            <Status value={row.status} />
          </div>
        ))
      ) : (
        <Empty title={tenants ? copyText('overview.noTenanciesYet') : copyText('dashboard.noOpenRequests')} />
      )}
    </Panel>
  );
}

export default function LandlordDashboardClient({
  name,
  today,
  assets,
  applications,
  maintenance,
  pending,
  months,
  tickets,
  tenancies,
}: Props) {
  const copyText = useTranslations();
  const regionTag = useLocale() + '-NG';

  const [query, setQuery] = useState('');
  const totals = summary(assets);
  const monthly = months[months.length - 1].value;
  const monthlyLabel = money(monthly);
  const compact =
    monthlyLabel.length > 10
      ? '₦' + monthly.toLocaleString(regionTag, { notation: 'compact', maximumFractionDigits: 2 })
      : monthlyLabel;
  const filtered = assets.filter((p) =>
    [p.name, p.city, p.state, p.address].join(' ').toLowerCase().includes(query.trim().toLowerCase())
  );
  const tasks = [
    { icon: ClipboardList, title: copyText('overview.pendingApplications'), value: applications, to: '/applications' },
    { icon: Wrench, title: copyText('overview.openMaintenanceRequests'), value: maintenance, to: '/maintenance' },
    { icon: Clock3, title: copyText('overview.pendingPayments'), value: pending, to: '/financials' },
    {
      icon: DoorOpen,
      title: copyText('overview.availableUnitsWithoutAListing'),
      value: totals.unlisted,
      to: '/listing/new',
    },
  ];
  const events = [
    ...assets.map((p) => ({
      title: p.name,
      at: p.updatedAt,
      detail: copyText('overview.propertyRecordUpdated'),
      href: propertyPath(p.id),
    })),
    ...tickets.map((t) => ({
      ...t,
      detail: copyText('overview.maintenanceRequestedValue', { value: t.detail }),
      href: root + '/maintenance',
    })),
    ...tenancies.map((t) => ({
      ...t,
      detail: copyText('overview.agreementAddedValue', { value: t.detail }),
      href: root + '/agreements',
    })),
  ];
  return (
    <div className={s.workspace}>
      <AnimatedContent className={s.hero} distance={24} duration={0.65} blur={6}>
        <div className={s.city}>
          <Architecture panorama />
        </div>
        <div className={s.welcome}>
          <p>
            <CalendarDays size={15} />
            {new Date(today).toLocaleDateString(regionTag, {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              year: 'numeric',
              timeZone: 'Africa/Lagos',
            })}
          </p>
          <h1>
            {copyText('dashboard.welcomeBack')}{' '}
            <BlurText text={name.split(' ')[0]} as="span" delay={60} duration={0.45} direction="top" blur={7} distance={14} />
          </h1>
          <div className={s.actions}>
            <Link className={s.primary} href={propertiesPath + '/new'}>
              <Plus size={17} />
              {copyText('common.addProperty')}
            </Link>
            <Link className={s.btn} href={newListing}>
              <Megaphone size={16} />
              {copyText('common.createListing')}
            </Link>
          </div>
        </div>
      </AnimatedContent>
      <Stats
        items={[
          {
            title: copyText('navigation.properties'),
            value: assets.length,
            icon: Building2,
            href: propertiesPath,
            note: count(totals.units, 'registered unit'),
          },
          {
            title: copyText('common.liveListings'),
            value: totals.live,
            icon: Layers,
            href: propertiesPath + '?status=live',
            note: count(totals.available, 'available unit'),
          },
          {
            title: copyText('overview.collectedThisMonth'),
            value: (
              <span className={s.statMoney} title={monthlyLabel}>
                {compact}
              </span>
            ),
            icon: Wallet,
            href: root + '/financials',
            note: 'Released payments',
          },
          {
            title: copyText('overview.pendingPayments'),
            value: pending,
            icon: CircleDollarSign,
            href: root + '/financials',
            note: pending ? 'Awaiting payment' : 'All caught up',
          },
        ]}
      />
      {!assets.length && (
        <Panel title={copyText('overview.setUpYourPortfolio')}>
          <Empty
            icon={Building2}
            title={copyText('overview.registerYourFirstProperty')}
            detail="Add the property and its units, then choose which units to list."
            action={
              <Link className={s.primary} href={propertiesPath + '/new'}>
                {copyText('navigation.getStarted')} <ArrowRight size={15} />
              </Link>
            }
          />
        </Panel>
      )}
      <div className={s.pair}>
        <Occupancy totals={totals} />
        <Panel title={copyText('common.needsAttention')} icon={ListChecks}>
          {tasks.some((t) => t.value) ? (
            tasks
              .filter((t) => t.value)
              .map(({ icon: Icon, title, value, to }) => (
                <Link key={title} href={root + to} className={s.task}>
                  <span className={s.symbol}>
                    <Icon size={17} />
                  </span>
                  <strong>{title}</strong>
                  <b>{value}</b>
                  <ChevronRight size={16} />
                </Link>
              ))
          ) : (
            <Empty
              icon={CircleCheck}
              title={copyText('dashboard.youReAllCaughtUp')}
              detail="New applications, payments and maintenance requests will appear here."
            />
          )}
        </Panel>
      </div>
      <nav aria-label={copyText('dashboard.quickActions')} className={s.shortcuts}>
        {[
          { icon: Building2, name: 'Properties', to: '/properties' },
          { icon: KeyRound, name: 'Collect rent', to: '/financials' },
          { icon: FileSearch, name: 'Screen tenants', to: '/screening' },
          { icon: BadgeCheck, name: 'Verification', to: '/verification' },
          { icon: Mail, name: 'Messages', to: '/messages' },
        ].map(({ icon: Icon, name, to }) => (
          <Link key={to} href={root + to}>
            <Icon size={17} />
            {name}
          </Link>
        ))}
      </nav>
      <div className={s.split}>
        <Panel
          title={copyText('navigation.myProperties')}
          action={
            <Link className={s.link} href={propertiesPath}>
              {copyText('common.viewAll')} <ArrowRight size={14} />
            </Link>
          }
        >
          {assets.length > 0 && (
            <SearchBox placeholder={copyText('overview.searchPortfolio')} query={query} setQuery={setQuery} />
          )}
          {filtered.slice(0, 5).map((p) => (
            <Link key={p.id} className={s.row} href={propertyPath(p.id)}>
              <div className={s.thumb}>
                <Cover src={p.cover} category={p.category} name={p.name} />
              </div>
              <div className={s.grow}>
                <strong>{p.name}</strong>
                <small>
                  {p.city}, {p.state}
                </small>
              </div>
              <div className={s.optional}>
                <strong>{count(p.units, 'unit')}</strong>
                <small>{p.occupied} occupied</small>
              </div>
              <Status
                value={p.live ? 'active' : 'not_listed'}
                text={p.live ? copyText('overview.valueLive', { value: p.live }) : copyText('common.notListed')}
              />
              <ChevronRight size={15} />
            </Link>
          ))}
          {!filtered.length && (
            <Empty icon={Search} title={query ? copyText('workspace.noMatchingProperties') : copyText('overview.noRegisteredProperties')} />
          )}
        </Panel>
        <div className={s.stack}>
          <Revenue months={months} today={today} />
          <Panel title={copyText('workspace.recentActivity')} icon={Clock3}>
            <Activity items={events} limit={3} />
          </Panel>
        </div>
      </div>
      <div className={s.pair}>
        <Records items={tickets} />
        <Records items={tenancies} tenants />
      </div>
    </div>
  );
}
