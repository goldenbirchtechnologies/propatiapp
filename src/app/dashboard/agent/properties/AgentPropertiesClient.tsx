'use client';

import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  Building2,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  DoorOpen,
  Download,
  House,
  LayoutGrid,
  List,
  Search,
  Users,
} from 'lucide-react';
import { FilterSelect, FilterTools } from '@/components/agent/workspace/filter-tools';
import { PropertyArt } from '@/components/agent/workspace/property-art';
import { SectionMenu } from '@/components/agent/workspace/workspace-nav';
import { MetricBand, StatusPill, statusTone } from '@/components/agent/workspace/workspace-ui';
import styles from '@/components/agent/workspace/agent.module.css';
import type { PortfolioEstate } from '@/lib/agent-workspace';
import { formatDate } from '../agent-stitch';

type View = 'list' | 'grid';

const MANDATE_LABELS: Record<string, string> = {
  exclusive: 'Exclusive mandate',
  cobrokered: 'Co-brokered',
  direct: 'Direct listing',
};

const ALL = 'all';

function EstateCard({ estate }: { estate: PortfolioEstate }) {
  const copyText = useTranslations();

  const base = `/dashboard/agent/properties/${estate.id}`;
  const location = Array.from(new Set([estate.address, estate.area, estate.state].filter(Boolean))).join(
    ', '
  );
  const links = [
    { label: 'Property overview', href: `${base}/overview` },
    { label: 'View units', href: `${base}/units` },
    { label: 'Mandate & permissions', href: `${base}/mandate` },
    ...(estate.capabilities.includes('manage_inspections')
      ? [{ label: 'Inspections', href: `${base}/inspections` }]
      : []),
    ...(estate.capabilities.includes('contact_owner')
      ? [{ label: 'Contact owner', href: `${base}/owner` }]
      : []),
  ];

  return (
    <article className={styles.estate}>
      <div className={styles.estateInfo}>
        <Link href={links[0].href} className={styles.identity}>
          <PropertyArt
            src={estate.coverImage}
            name={estate.name}
            category={estate.category}
            className={styles.estatePhoto}
          />
          <span>
            <strong>{estate.name}</strong>
            <small className="capitalize">
              {estate.category.replaceAll('_', ' ')} · {location || copyText('discovery.locationNotProvided')}
            </small>
          </span>
        </Link>
        <div className={styles.estateMeta}>
          <span>
            <Users size={14} />
            {estate.owner?.fullName || estate.owner?.email || 'Owner not provided'}
          </span>
          <StatusPill tone={statusTone(estate.verificationStatus)}>
            {estate.verificationStatus === 'not_started'
              ? 'Verification not started'
              : estate.verificationStatus.replaceAll('_', ' ')}
          </StatusPill>
        </div>
      </div>
      <Link className={styles.mandate} href={`${base}/mandate`}>
        <StatusPill tone={statusTone(estate.mandateStatus)}>
          {MANDATE_LABELS[estate.mandateType] ?? estate.mandateType}
        </StatusPill>
        <small>
          {estate.permissionCount} permissions ·{' '}
          {estate.mandateEffectiveUntil
            ? 'Ends ' + formatDate(estate.mandateEffectiveUntil)
            : 'No expiry'}
        </small>
        {estate.restrictedUnitCount > 0 && <small>{estate.restrictedUnitCount} restricted</small>}
      </Link>
      <Link
        href={`${base}/units`}
        className={styles.unitMetrics}
        aria-label={`View units for ${estate.name}`}
      >
        <dl>
          <div>
            <dt>{copyText('common.units')}</dt>
            <dd>{estate.unitCount}</dd>
          </div>
          <div>
            <dt>{copyText('common.occupied')}</dt>
            <dd>{estate.occupiedUnitCount}</dd>
          </div>
          <div>
            <dt>{copyText('common.vacant')}</dt>
            <dd>{estate.vacantUnitCount}</dd>
          </div>
          <div>
            <dt>{copyText('common.listed')}</dt>
            <dd>{estate.listedUnitCount}</dd>
          </div>
        </dl>
      </Link>
      <div className={styles.rowButtons}>
        <Link className={styles.jump} href={links[0].href}>
          {copyText('common.open')} <ArrowUpRight size={16} />
        </Link>
        <SectionMenu iconOnly items={links} label={copyText('workflow.actions', { value: estate.name })} />
      </div>
    </article>
  );
}

export default function AgentPropertiesClient({ estates }: { estates: PortfolioEstate[] }) {
  const copyText = useTranslations();

  const [query, setQuery] = useState('');
  const [mandateType, setMandateType] = useState(ALL);
  const [mandateStatus, setMandateStatus] = useState(ALL);
  const [verification, setVerification] = useState(ALL);
  const [occupancy, setOccupancy] = useState(ALL);
  const [listingStatus, setListingStatus] = useState(ALL);
  const [jurisdiction, setJurisdiction] = useState(ALL);
  const [view, setView] = useState<View>('list');
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);

  const totals = useMemo(
    () => ({
      properties: estates.length,
      units: estates.reduce((total, estate) => total + estate.unitCount, 0),
      vacant: estates.reduce((total, estate) => total + estate.vacantUnitCount, 0),
      occupied: estates.reduce((total, estate) => total + estate.occupiedUnitCount, 0),
      listings: estates.reduce((total, estate) => total + estate.activeListingCount, 0),
      inspections: estates.reduce((total, estate) => total + estate.pendingInspectionCount, 0),
    }),
    [estates]
  );

  const jurisdictions = useMemo(
    () => Array.from(new Set(estates.map((estate) => estate.state).filter(Boolean))).sort(),
    [estates]
  );

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return estates.filter((estate) => {
      if (needle) {
        const haystack = [
          estate.name,
          estate.address,
          estate.area,
          estate.state,
          estate.id,
          estate.owner?.fullName,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(needle)) return false;
      }
      if (mandateType !== ALL && estate.mandateType !== mandateType) return false;
      if (mandateStatus !== ALL && estate.mandateStatus !== mandateStatus) return false;
      if (verification !== ALL && estate.verificationStatus !== verification) return false;
      if (jurisdiction !== ALL && estate.state !== jurisdiction) return false;
      if (occupancy === 'vacant' && estate.vacantUnitCount === 0) return false;
      if (occupancy === 'occupied' && estate.occupiedUnitCount === 0) return false;
      if (
        occupancy === 'fully_occupied' &&
        (estate.unitCount === 0 || estate.occupiedUnitCount !== estate.unitCount)
      )
        return false;
      if (listingStatus === 'listed' && estate.activeListingCount === 0) return false;
      if (listingStatus === 'unlisted' && estate.activeListingCount > 0) return false;
      return true;
    });
  }, [estates, query, mandateType, mandateStatus, verification, occupancy, listingStatus, jurisdiction]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / perPage));
  const currentPage = Math.min(page, pageCount);
  const visible = filtered.slice((currentPage - 1) * perPage, currentPage * perPage);
  const filterCount = [
    mandateType,
    mandateStatus,
    verification,
    occupancy,
    listingStatus,
    jurisdiction,
  ].filter((value) => value !== ALL).length;

  const clearFilters = () => {
    setQuery('');
    setMandateType(ALL);
    setMandateStatus(ALL);
    setVerification(ALL);
    setOccupancy(ALL);
    setListingStatus(ALL);
    setJurisdiction(ALL);
    setPage(1);
  };

  const exportPortfolio = () => {
    const rows = [
      [
        'Property',
        'Category',
        'Location',
        'Owner',
        'Mandate',
        'Mandate status',
        'Units',
        'Occupied',
        'Vacant',
        'Listed',
        'Permissions',
        'Workspace',
      ],
      ...estates.map((estate) => [
        estate.name,
        estate.category,
        [estate.area, estate.state].filter(Boolean).join(', '),
        estate.owner?.fullName || estate.owner?.email || '',
        estate.mandateType,
        estate.mandateStatus,
        String(estate.unitCount),
        String(estate.occupiedUnitCount),
        String(estate.vacantUnitCount),
        String(estate.listedUnitCount),
        String(estate.permissionCount),
        `/dashboard/agent/properties/${estate.id}/overview`,
      ]),
    ];
    const csv = rows
      .map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(','))
      .join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `agent-portfolio-${new Date().toISOString().slice(0, 10)}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <h1>{copyText('navigation.assignedProperties')}</h1>
          <p className={styles.meta}>Review your mandates, unit availability and listings.</p>
        </div>
        <button className={styles.primary} onClick={exportPortfolio} disabled={!estates.length}>
          <Download size={16} /> Export portfolio
        </button>
      </header>
      <MetricBand
        items={[
          { label: 'Properties', value: totals.properties, icon: Building2 },
          { label: 'Total units', value: totals.units, icon: House },
          { label: 'Vacant', value: totals.vacant, icon: DoorOpen },
          { label: 'Occupied', value: totals.occupied, icon: Users },
          { label: 'Active listings', value: totals.listings, icon: LayoutGrid },
          { label: 'Pending visits', value: totals.inspections, icon: CalendarClock },
        ]}
      />
      <section className={styles.panel}>
        <FilterTools
          query={query}
          onSearch={(value) => {
            setQuery(value);
            setPage(1);
          }}
          placeholder="Search properties, locations or owners"
          count={filterCount}
          onClear={clearFilters}
          actions={
            <div role="group" aria-label="Property view" className={styles.switch}>
              {(['list', 'grid'] as const).map((mode) => (
                <button
                  key={mode}
                  className={styles.option}
                  aria-label={mode === 'list' ? copyText('workspace.listView') : copyText('workspace.gridView')}
                  title={mode === 'list' ? copyText('workspace.listView') : copyText('workspace.gridView')}
                  aria-pressed={mode === view}
                  onClick={() => setView(mode)}
                >
                  {mode === 'list' ? <List size={17} /> : <LayoutGrid size={16} />}
                </button>
              ))}
            </div>
          }
        >
          <FilterSelect
            label="Mandate type"
            value={mandateType}
            onChange={(value) => {
              setMandateType(value);
              setPage(1);
            }}
            options={[
              { value: ALL, label: 'All types' },
              { value: 'exclusive', label: 'Exclusive' },
              { value: 'cobrokered', label: 'Co-brokered' },
              { value: 'direct', label: 'Direct' },
            ]}
          />
          <FilterSelect
            label="Mandate status"
            value={mandateStatus}
            onChange={(value) => {
              setMandateStatus(value);
              setPage(1);
            }}
            options={[
              { value: ALL, label: 'All' },
              { value: 'active', label: 'Active' },
              { value: 'pending', label: 'Pending' },
              { value: 'expired', label: 'Expired' },
              { value: 'revoked', label: 'Revoked' },
            ]}
          />
          <FilterSelect
            label={copyText('navigation.verification')}
            value={verification}
            onChange={(value) => {
              setVerification(value);
              setPage(1);
            }}
            options={[
              { value: ALL, label: 'All' },
              { value: 'verified', label: 'Verified' },
              { value: 'submitted', label: 'Submitted' },
              { value: 'draft', label: 'Draft' },
              { value: 'not_started', label: 'Not started' },
              { value: 'basic', label: 'Basic tier' },
            ]}
          />
          <FilterSelect
            label={copyText('common.occupancy')}
            value={occupancy}
            onChange={(value) => {
              setOccupancy(value);
              setPage(1);
            }}
            options={[
              { value: ALL, label: 'All' },
              { value: 'vacant', label: 'Has vacant units' },
              { value: 'occupied', label: 'Has occupied units' },
              { value: 'fully_occupied', label: 'Fully occupied' },
            ]}
          />
          <FilterSelect
            label={copyText('common.listingStatus')}
            value={listingStatus}
            onChange={(value) => {
              setListingStatus(value);
              setPage(1);
            }}
            options={[
              { value: ALL, label: 'All' },
              { value: 'listed', label: 'Listed on marketplace' },
              { value: 'unlisted', label: 'No active listing' },
            ]}
          />
          <FilterSelect
            label={copyText('workflow.jurisdiction')}
            value={jurisdiction}
            onChange={(value) => {
              setJurisdiction(value);
              setPage(1);
            }}
            options={[
              { value: ALL, label: 'All' },
              ...jurisdictions.map((state) => ({ value: state, label: state })),
            ]}
          />
        </FilterTools>
        {!estates.length ? (
          <div className={styles.empty}>
            <Building2 size={28} />
            <strong>No properties assigned yet</strong>
            <p>Accepted assignments appear here with the permissions granted by each owner.</p>
            <Link className={styles.jump} href="/dashboard/agent/invites">
              Review invitations <ArrowUpRight size={15} />
            </Link>
          </div>
        ) : !visible.length ? (
          <div className={styles.empty}>
            <Search />
            <strong>{copyText('workspace.noMatchingProperties')}</strong>
            <button className={styles.jump} onClick={clearFilters}>
              {copyText('common.clearFilters')}
            </button>
          </div>
        ) : (
          <>
            <div className={view === 'grid' ? styles.grid : styles.list}>
              {visible.map((estate) => (
                <EstateCard key={estate.id} estate={estate} />
              ))}
            </div>
            <footer className={styles.panelFoot}>
              <span aria-live="polite">
                {(currentPage - 1) * perPage + 1}–{Math.min(currentPage * perPage, filtered.length)} of{' '}
                {filtered.length} {filtered.length === 1 ? 'property' : 'properties'}
              </span>
              <div className={styles.actions}>
                <label>
                  Per page{' '}
                  <select
                    className={styles.select}
                    value={perPage}
                    onChange={(event) => {
                      setPerPage(Number(event.target.value));
                      setPage(1);
                    }}
                  >
                    {[5, 10, 20, 50].map((size) => (
                      <option key={size} value={size}>
                        {size}
                      </option>
                    ))}
                  </select>
                </label>
                {pageCount > 1 && (
                  <>
                    <button
                      className={styles.icon}
                      disabled={currentPage <= 1}
                      onClick={() => setPage(currentPage - 1)}
                      aria-label={copyText('common.previousPage')}
                    >
                      <ChevronLeft size={16} />
                    </button>
                    <span>
                      {currentPage} / {pageCount}
                    </span>
                    <button
                      className={styles.icon}
                      disabled={currentPage >= pageCount}
                      onClick={() => setPage(currentPage + 1)}
                      aria-label={copyText('common.nextPage')}
                    >
                      <ChevronRight size={16} />
                    </button>
                  </>
                )}
              </div>
            </footer>
          </>
        )}
      </section>
    </div>
  );
}
