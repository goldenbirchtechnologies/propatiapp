'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Building2, ChevronRight, Plus, Store, X } from 'lucide-react';
import { Empty, PageHead, Panel, SearchBox, Status, s } from '../_portfolio/Workspace';
import { css, Filters, Overview, Thumbnail } from '../_portfolio/Insights';
import { count, label, newListing, percent, propertiesPath } from '../_portfolio/model';

type Asset = {
  id: string;
  kind: 'registered' | 'legacy';
  name: string;
  category: string;
  subtype: string;
  city: string;
  state: string;
  status: string;
  spaces: number;
  occupied: number;
  listed: number;
  activeListings: number;
  href: string;
  cover: string | null;
};

type Props = {
  assets: Asset[];
  metrics: {
    assets: number;
    spaces: number;
    occupied: number;
    listed: number;
    activeListings: number;
    attention: number;
  };
};
const palette = ['#008267', '#79cdb2', '#ecae66', '#739db8', '#b5b593', '#be806a', '#586c82'];
const needsReview = (asset: Asset) => asset.status === 'draft' || asset.status === 'submitted';

export default function PortfolioDashboardClient({ assets, metrics }: Props) {
  const copyText = useTranslations();

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [scope, setScope] = useState<'all' | 'live' | 'review'>('all');
  const [bySpace, setBySpace] = useState(false);
  const filtered = assets.filter(
    (asset) =>
      (!category || category === asset.category) &&
      (scope === 'all' || (scope === 'live' ? asset.activeListings > 0 : needsReview(asset))) &&
      [asset.name, asset.city, asset.state, asset.category, asset.subtype]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase())
  );
  const total = bySpace ? metrics.spaces : metrics.assets;
  const amounts = new Map<string, number>();
  assets.forEach((asset) =>
    amounts.set(asset.category, (amounts.get(asset.category) ?? 0) + (bySpace ? asset.spaces : 1))
  );
  const segments = Array.from(amounts, ([key, value], i) => ({
    key,
    value,
    color: palette[i % palette.length],
  }));
  const reset = () => {
    setQuery('');
    setCategory('');
    setScope('all');
  };
  const add = (
    <Link href={propertiesPath + '/new'} className={s.primary}>
      <Plus size={16} />
      {copyText('common.addProperty')}
    </Link>
  );
  return (
    <div className={s.workspace}>
      <PageHead
        title={copyText('sections.portfolioPerformance')}
        description={
          count(metrics.assets, 'property', 'properties') +
          ' · ' +
          count(metrics.spaces, 'space') +
          ' · ' +
          count(metrics.activeListings, 'active listing')
        }
        actions={
          <>
            <Link className={s.btn} href={newListing}>
              <Store size={16} />
              {copyText('common.createListing')}
            </Link>
            {add}
          </>
        }
      />
      {!assets.length ? (
        <div className={s.list}>
          <Empty
            title="Start your portfolio"
            detail="Add a property to track occupancy and marketplace listings."
            icon={Building2}
            action={add}
          />
        </div>
      ) : (
        <>
          <Overview
            title="Portfolio occupancy"
            value={percent(metrics.occupied, metrics.spaces)}
            hint={metrics.occupied + ' of ' + count(metrics.spaces, 'space') + ' occupied'}
            details={[
              ['Listed spaces', metrics.listed],
              ['Unlisted spaces', metrics.spaces - metrics.listed],
              ['Listing coverage', percent(metrics.listed, metrics.spaces)],
            ]}
          >
            <Panel
              title="Property mix"
              action={
                <div className={css.filters}>
                  {['Properties', 'Spaces'].map((text, i) => (
                    <button
                      type="button"
                      key={text}
                      aria-pressed={bySpace === Boolean(i)}
                      onClick={() => setBySpace(Boolean(i))}
                    >
                      {text}
                    </button>
                  ))}
                </div>
              }
            >
              <div className={css.legend}>
                <div className={css.ring}>
                  <svg viewBox="0 0 100 100" aria-hidden="true">
                    <circle
                      cx="50"
                      cy="50"
                      r="42"
                      stroke="var(--line)"
                      strokeWidth="13"
                      fill="none"
                    />
                    {total > 0 &&
                      segments.map(({ key, value, color }, i) => {
                        const arc = (value / total) * 100;
                        const offset =
                          (segments.slice(0, i).reduce((acc, item) => acc + item.value, 0) /
                            total) *
                          100;
                        return (
                          value > 0 && (
                            <circle
                              key={key}
                              cx="50"
                              cy="50"
                              r="42"
                              pathLength="100"
                              fill="none"
                              stroke={color}
                              strokeWidth="13"
                              strokeDasharray={`${arc === 100 ? 100 : arc - Math.min(0.65, arc * 0.15)} 100`}
                              strokeDashoffset={-offset}
                              opacity={!category || key === category ? 1 : 0.25}
                            />
                          )
                        );
                      })}
                  </svg>
                  <div>
                    <strong>{total}</strong>
                    <small>{bySpace ? 'Spaces' : copyText('navigation.properties')}</small>
                  </div>
                </div>
                <div className={css.legendList}>
                  {segments.map(({ key, value, color }) => (
                    <button
                      key={key}
                      aria-pressed={key === category}
                      onClick={() => setCategory(key === category ? '' : key)}
                    >
                      <i style={{ background: color }} />
                      {label(key)}
                      <b>{value}</b>
                    </button>
                  ))}
                </div>
              </div>
            </Panel>
          </Overview>
          <section className={s.list + ' ' + css.table} aria-label="Property performance">
            <div className={css.toolbar}>
              <Filters
                value={scope}
                onChange={setScope}
                items={[
                  ['all', 'All properties', assets.length],
                  [
                    'live',
                    'Live listings',
                    assets.filter((asset) => asset.activeListings > 0).length,
                  ],
                  ['review', 'Draft or submitted', metrics.attention],
                ]}
              />
              <SearchBox
                query={query}
                setQuery={setQuery}
                placeholder="Search properties or locations"
              />
            </div>
            {category && (
              <div className={css.reset}>
                <button className={s.link} onClick={() => setCategory('')}>
                  {label(category)}
                  <X size={14} />
                </button>
              </div>
            )}
            <div className={css.head}>
              <span>{copyText('common.property')}</span>
              <span>{copyText('common.occupancy')}</span>
              <span>{copyText('navigation.marketplace')}</span>
              <span>{copyText('common.status')}</span>
            </div>
            {filtered.map((asset) => (
              <Link key={asset.kind + asset.id} className={css.asset} href={asset.href}>
                <span className={css.identity}>
                  <Thumbnail category={asset.category} cover={asset.cover} name={asset.name} />
                  <span>
                    <strong>{asset.name}</strong>
                    <small>
                      {[asset.kind === 'legacy' ? 'Legacy' : asset.subtype, asset.city, asset.state]
                        .filter(Boolean)
                        .join(' · ')}
                    </small>
                  </span>
                </span>
                <span>
                  {asset.spaces ? (
                    <>
                      <strong>
                        {asset.occupied}/{asset.spaces}
                      </strong>{' '}
                      occupied
                      <span className={css.meter} aria-hidden="true">
                        {Array.from({ length: Math.min(asset.spaces, 12) }, (_, i) => (
                          <i
                            key={i}
                            data-filled={
                              i <
                              Math.round(
                                (asset.occupied / asset.spaces) * Math.min(asset.spaces, 12)
                              )
                            }
                          />
                        ))}
                      </span>
                    </>
                  ) : (
                    <small>No spaces</small>
                  )}
                </span>
                <span>
                  <strong>{asset.activeListings} active</strong>
                  <small>{count(asset.listed, 'space')} listed</small>
                </span>
                <span>
                  <Status value={asset.status} />
                </span>
                <ChevronRight size={16} />
              </Link>
            ))}
            {!filtered.length && (
              <Empty
                icon={Building2}
                title={copyText('workspace.noMatchingProperties')}
                action={
                  <button className={s.link} onClick={reset}>
                    {copyText('common.resetFilters')} <ArrowRight size={14} />
                  </button>
                }
              />
            )}
          </section>
        </>
      )}
    </div>
  );
}
