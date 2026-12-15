'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  ArrowRight,
  ArrowUpDown,
  Building2,
  ChartPie,
  Check,
  ChevronDown,
  DoorOpen,
  Ellipsis,
  Grid2X2,
  ImageOff,
  Layers,
  List,
  MapPin,
  Megaphone,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Cover, Empty, PageHead, SearchBox, Stats, Status, s } from '../_portfolio/Workspace';
import { DeleteProperties } from '../_portfolio/RecordActions';
import {
  count,
  label,
  newListing,
  percent,
  propertiesPath,
  propertyPath,
  reference,
  root,
  summary,
  verified,
  type Asset,
} from '../_portfolio/model';

function Select({
  title,
  options,
  value,
  onChange,
  sort = false,
}: {
  title: string;
  options: [string, string][];
  value: string;
  onChange: (v: string) => void;
  sort?: boolean;
}) {
  return (
    <label className={s.select}>
      {sort && <ArrowUpDown size={15} />}
      <select aria-label={title} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([id, name]) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
      <ChevronDown size={14} />
    </label>
  );
}

function PropertyCard({
  item,
  selected,
  toggle,
  remove,
}: {
  item: Asset;
  selected: boolean;
  toggle: () => void;
  remove: () => void;
}) {
  const copyText = useTranslations();

  const href = propertyPath(item.id);
  return (
    <article className={s.asset} data-selected={selected}>
      <Link className={s.photo} href={href} aria-label={copyText('workflow.view', { value: item.name })}>
        <Cover src={item.cover} category={item.category} name={item.name} />
        {!item.cover && (
          <span>
            <ImageOff size={12} />
            No photo
          </span>
        )}
      </Link>
      <button
        className={s.checkbox}
        role="checkbox"
        aria-checked={selected}
        aria-label={'Select ' + item.name}
        onClick={toggle}
      >
        {selected && <Check size={14} />}
      </button>
      <div className={s.more}>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button aria-label={'Actions for ' + item.name} className={s.iconBtn}>
              <Ellipsis size={18} />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem asChild>
              <Link href={href}>Manage property</Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href={href + '/units/new'}>{copyText('common.addUnit')}</Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={remove}>
              <Trash2 />
              Delete property
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className={s.identity}>
        <div className={s.category}>
          {label(item.category)}
          <span title={'Verification · ' + label(item.verificationStatus)}>
            <ShieldCheck size={13} />{' '}
            {verified(item.verificationStatus) ? copyText('common.verified') : label(item.verificationStatus)}
          </span>
        </div>
        <h2>
          <Link href={href}>{item.name}</Link>
        </h2>
        <p>
          <MapPin size={14} />
          {item.city}, {item.state}
        </p>
      </div>
      <dl className={s.numbers}>
        <div>
          <dt>{copyText('common.units')}</dt>
          <dd>{item.units}</dd>
        </div>
        <div>
          <dt>{copyText('common.liveListings')}</dt>
          <dd>{item.live}</dd>
        </div>
        <div>
          <dt>{copyText('common.occupied')}</dt>
          <dd>{percent(item.occupied, item.units)}</dd>
        </div>
      </dl>
      <footer className={s.cardFoot}>
        <Status value={item.live ? 'active' : 'not_listed'} text={item.live ? 'Live' : copyText('common.notListed')} />
        <Link className={s.link} href={href} title={'Ref ' + reference(item.id)}>
          {copyText('common.manage')} <ArrowRight size={14} />
        </Link>
      </footer>
    </article>
  );
}

export default function PropertiesClient({ assets }: { assets: Asset[] }) {
  const copyText = useTranslations();

  const params = useSearchParams();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState(params.get('status') === 'live' ? 'live' : 'all');
  const [category, setCategory] = useState('all');
  const [city, setCity] = useState('all');
  const [sort, setSort] = useState('recent');
  const [expanded, setExpanded] = useState(false);
  const [list, setList] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [remove, setRemove] = useState<string[]>([]);
  const totals = summary(assets);
  const categories = [...new Set(assets.map((p) => p.category))].sort();
  const cities = [...new Set(assets.map((p) => p.city))].sort();
  const needle = query.trim().toLowerCase();
  const filtered = assets
    .filter((p) => {
      if (
        needle &&
        ![p.name, p.id, p.address, p.state, p.city, p.category].join(' ').toLowerCase().includes(needle)
      )
        return false;
      if (category !== 'all' && p.category !== category) return false;
      if (city !== 'all' && p.city !== city) return false;
      if (status === 'live') return p.live > 0;
      if (status === 'unlisted') return !p.live;
      if (status === 'verified') return verified(p.verificationStatus);
      if (status === 'needs_action') return !p.live || !verified(p.verificationStatus);
      return true;
    })
    .sort((a, b) =>
      sort === 'occupancy'
        ? b.occupied / Math.max(b.units, 1) - a.occupied / Math.max(a.units, 1)
        : sort === 'live'
          ? b.live - a.live
          : sort === 'name'
            ? a.name.localeCompare(b.name)
            : 0
    );
  const filters = [category, city, status].filter((v) => v !== 'all').length;
  const clear = () => {
    setQuery('');
    setCategory('all');
    setStatus('all');
    setCity('all');
  };
  const checked = filtered.filter((p) => selected.includes(p.id)).map((p) => p.id);
  const all = filtered.length > 0 && checked.length === filtered.length;
  return (
    <div className={s.workspace}>
      <PageHead
        title={copyText('navigation.myProperties')}
        description="Manage units, availability and marketplace listings."
        actions={
          <>
            <Link className={s.btn} href={newListing}>
              <Megaphone size={16} />
              {copyText('common.createListing')}
            </Link>
            <Link className={s.primary} href={propertiesPath + '/new'}>
              <Plus size={17} />
              {copyText('common.addProperty')}
            </Link>
          </>
        }
      />
      <Stats
        items={[
          { title: 'Properties', value: assets.length, icon: Building2 },
          { title: 'Total units', value: totals.units, icon: Layers },
          { title: 'Live listings', value: totals.live, icon: DoorOpen },
          {
            title: 'Occupancy',
            value: percent(totals.occupied, totals.units),
            icon: ChartPie,
            href: root + '/portfolio',
          },
        ]}
      />
      <section aria-label="Property filters" className={s.tools}>
        <div className={s.bar}>
          <SearchBox placeholder="Search name, address or reference" query={query} setQuery={setQuery} />
          <button className={s.btn} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            <SlidersHorizontal size={15} />
            {copyText('common.filters')}{filters ? ` (${filters})` : ''}
          </button>
          <Select
            sort
            title={copyText('discovery.sortProperties')}
            value={sort}
            onChange={setSort}
            options={[
              ['recent', 'Last updated'],
              ['name', 'Name A–Z'],
              ['live', 'Most listings'],
              ['occupancy', 'Highest occupancy'],
            ]}
          />
          <div className={s.switcher}>
            <button aria-label={copyText('workspace.gridView')} aria-pressed={!list} onClick={() => setList(false)}>
              <Grid2X2 size={17} />
            </button>
            <button aria-label={copyText('workspace.listView')} aria-pressed={list} onClick={() => setList(true)}>
              <List size={18} />
            </button>
          </div>
        </div>
        {expanded && (
          <div className={s.bar}>
            <Select
              title={copyText('workspace.filterByStatus')}
              options={[
                ['all', 'All statuses'],
                ['live', 'Live listings'],
                ['unlisted', 'Not listed'],
                ['verified', 'Verified'],
                ['needs_action', 'Needs action'],
              ]}
              value={status}
              onChange={setStatus}
            />
            <Select
              title={copyText('operations.filterByType')}
              options={[['all', 'All types'], ...categories.map((v): [string, string] => [v, label(v)])]}
              value={category}
              onChange={setCategory}
            />
            <Select
              title="Filter by city"
              options={[['all', 'All cities'], ...cities.map((v): [string, string] => [v, v])]}
              value={city}
              onChange={setCity}
            />
          </div>
        )}
        <div className={s.resultLine}>
          <span aria-live="polite">
            {count(filtered.length, 'property', 'properties')}
            {status !== 'all' && ` · ${label(status)}`}
          </span>
          {filtered.length > 0 && !!(query || filters) && (
            <button className={s.link} onClick={clear}>
              <X size={14} />
              {copyText('common.clearFilters')}
            </button>
          )}
          {!!filtered.length && (
            <button className={s.link} onClick={() => setSelected(all ? [] : filtered.map((p) => p.id))}>
              {all ? copyText('account.clearSelection') : 'Select all'}
            </button>
          )}
          {!!checked.length && (
            <button className={s.danger} onClick={() => setRemove(checked)}>
              <Trash2 size={14} />
              Delete ({checked.length})
            </button>
          )}
        </div>
      </section>
      {filtered.length ? (
        <div className={list ? s.list : s.grid}>
          {filtered.map((p) => (
            <PropertyCard
              key={p.id}
              item={p}
              selected={selected.includes(p.id)}
              toggle={() =>
                setSelected((current) =>
                  current.includes(p.id) ? current.filter((id) => id !== p.id) : [...current, p.id]
                )
              }
              remove={() => setRemove([p.id])}
            />
          ))}
        </div>
      ) : assets.length ? (
        <Empty
          title={copyText('workspace.noMatchingProperties')}
          icon={Building2}
          action={
            <button className={s.btn} onClick={clear}>
              {copyText('common.clearFilters')}
            </button>
          }
        />
      ) : (
        <Empty
          title="Add your first property"
          icon={Building2}
          detail="Register a building or site, then add the units you manage."
          action={
            <Link className={s.primary} href={propertiesPath + '/new'}>
              {copyText('common.addProperty')}
            </Link>
          }
        />
      )}
      {remove.length > 0 && (
        <DeleteProperties
          records={assets.filter((p) => remove.includes(p.id))}
          onClose={() => setRemove([])}
        />
      )}
    </div>
  );
}
