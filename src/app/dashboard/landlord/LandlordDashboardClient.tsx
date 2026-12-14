'use client';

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
  const { units, occupied, available } = totals;
  const other = units - occupied - available;
  const segments = [
    { label: 'Occupied', value: occupied, color: 'var(--active)' },
    { label: 'Available', value: available, color: 'var(--aqua)' },
    { label: 'Other', value: other, color: 'var(--faint)' },
  ];
  return (
    <Panel
      title="Unit occupancy"
      action={
        <Link className={s.link} href={root + '/vacancies'}>
          Vacancies <ArrowUpRight size={15} />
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
          <small>Occupied</small>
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
            Total units<b>{units}</b>
          </div>
        </div>
      </div>
    </Panel>
  );
}

function Revenue({ months, today }: { months: Props['months']; today: string }) {
  const [active, setActive] = useState(months.length - 1);
  const max = Math.max(1, ...months.map((m) => m.value));
  const csv = ['Month,Released payments (NGN)', ...months.map((m) => `${m.label},${m.value}`)].join(
    '\r\n'
  );
  return (
    <Panel
      title="Monthly collections"
      icon={ChartNoAxesColumn}
      action={
        <a
          className={s.link}
          download={`collections-${today.slice(0, 10)}.csv`}
          href={'data:text/csv;charset=utf-8,' + encodeURIComponent(csv)}
        >
          <Download size={15} />
          Export CSV
        </a>
      }
    >
      <div className={s.amount} aria-live="polite">
        {money(months[active].value)} <small>{months[active].label} · Released payments</small>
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
  return (
    <Panel
      icon={tenants ? Users : Wrench}
      title={tenants ? 'Recent tenancies' : 'Open maintenance'}
      action={
        <Link className={s.link} href={root + (tenants ? '/tenants' : '/maintenance')}>
          View all <ArrowRight size={14} />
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
        <Empty title={tenants ? 'No tenancies yet' : 'No open requests'} />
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
  const [query, setQuery] = useState('');
  const totals = summary(assets);
  const monthly = months[months.length - 1].value;
  const monthlyLabel = money(monthly);
  const compact =
    monthlyLabel.length > 10
      ? '₦' + monthly.toLocaleString('en-GB', { notation: 'compact', maximumFractionDigits: 2 })
      : monthlyLabel;
  const filtered = assets.filter((p) =>
    [p.name, p.city, p.state, p.address].join(' ').toLowerCase().includes(query.trim().toLowerCase())
  );
  const tasks = [
    { icon: ClipboardList, title: 'Pending applications', value: applications, to: '/applications' },
    { icon: Wrench, title: 'Open maintenance requests', value: maintenance, to: '/maintenance' },
    { icon: Clock3, title: 'Pending payments', value: pending, to: '/financials' },
    {
      icon: DoorOpen,
      title: 'Available units without a listing',
      value: totals.unlisted,
      to: '/listing/new',
    },
  ];
  const events = [
    ...assets.map((p) => ({
      title: p.name,
      at: p.updatedAt,
      detail: 'Property record updated',
      href: propertyPath(p.id),
    })),
    ...tickets.map((t) => ({
      ...t,
      detail: 'Maintenance requested · ' + t.detail,
      href: root + '/maintenance',
    })),
    ...tenancies.map((t) => ({
      ...t,
      detail: 'Agreement added · ' + t.detail,
      href: root + '/agreements',
    })),
  ];
  return (
    <div className={s.workspace}>
      <header className={s.hero}>
        <div className={s.city}>
          <Architecture panorama />
        </div>
        <div className={s.welcome}>
          <p>
            <CalendarDays size={15} />
            {new Date(today).toLocaleDateString('en-GB', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              year: 'numeric',
              timeZone: 'Africa/Lagos',
            })}
          </p>
          <h1>Welcome back, {name.split(' ')[0]}</h1>
          <div className={s.actions}>
            <Link className={s.primary} href={propertiesPath + '/new'}>
              <Plus size={17} />
              Add property
            </Link>
            <Link className={s.btn} href={newListing}>
              <Megaphone size={16} />
              Create listing
            </Link>
          </div>
        </div>
      </header>
      <Stats
        items={[
          {
            title: 'Properties',
            value: assets.length,
            icon: Building2,
            href: propertiesPath,
            note: count(totals.units, 'registered unit'),
          },
          {
            title: 'Live listings',
            value: totals.live,
            icon: Layers,
            href: propertiesPath + '?status=live',
            note: count(totals.available, 'available unit'),
          },
          {
            title: 'Collected this month',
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
            title: 'Pending payments',
            value: pending,
            icon: CircleDollarSign,
            href: root + '/financials',
            note: pending ? 'Awaiting payment' : 'All caught up',
          },
        ]}
      />
      {!assets.length && (
        <Panel title="Set up your portfolio">
          <Empty
            icon={Building2}
            title="Register your first property"
            detail="Add the property and its units, then choose which units to list."
            action={
              <Link className={s.primary} href={propertiesPath + '/new'}>
                Get started <ArrowRight size={15} />
              </Link>
            }
          />
        </Panel>
      )}
      <div className={s.pair}>
        <Occupancy totals={totals} />
        <Panel title="Needs attention" icon={ListChecks}>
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
              title="You’re all caught up"
              detail="New applications, payments and maintenance requests will appear here."
            />
          )}
        </Panel>
      </div>
      <nav aria-label="Quick actions" className={s.shortcuts}>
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
          title="My properties"
          action={
            <Link className={s.link} href={propertiesPath}>
              View all <ArrowRight size={14} />
            </Link>
          }
        >
          {assets.length > 0 && (
            <SearchBox placeholder="Search portfolio" query={query} setQuery={setQuery} />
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
                text={p.live ? `${p.live} live` : 'Not listed'}
              />
              <ChevronRight size={15} />
            </Link>
          ))}
          {!filtered.length && (
            <Empty icon={Search} title={query ? 'No matching properties' : 'No registered properties'} />
          )}
        </Panel>
        <div className={s.stack}>
          <Revenue months={months} today={today} />
          <Panel title="Recent activity" icon={Clock3}>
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
