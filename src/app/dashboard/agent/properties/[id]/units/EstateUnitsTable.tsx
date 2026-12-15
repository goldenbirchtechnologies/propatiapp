'use client';

import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Search } from 'lucide-react';
import { FilterSelect, FilterTools } from '@/components/agent/workspace/filter-tools';
import { StatusPill } from '@/components/agent/workspace/workspace-ui';
import { PropertyArt } from '@/components/agent/workspace/property-art';
import styles from '@/components/agent/workspace/agent.module.css';
import type { WorkspaceUnit } from '@/lib/agent-workspace';
import { naira } from '../../../agent-stitch';

type UnitRow = Pick<
  WorkspaceUnit,
  | 'id'
  | 'ref'
  | 'name'
  | 'type'
  | 'floor'
  | 'occupancy'
  | 'managed'
  | 'isListed'
  | 'listingStatus'
  | 'rent'
  | 'pricePeriod'
  | 'photo'
>;

const ALL = 'all';

export default function EstateUnitsTable({
  estateId,
  units,
  canManage,
}: {
  estateId: string;
  units: UnitRow[];
  canManage: boolean;
}) {
  const copyText = useTranslations();

  const [query, setQuery] = useState('');
  const [availability, setAvailability] = useState(ALL);
  const [listing, setListing] = useState(ALL);
  const [access, setAccess] = useState(ALL);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return units.filter((unit) => {
      if (
        needle &&
        ![unit.ref, unit.name, unit.type].filter(Boolean).join(' ').toLowerCase().includes(needle)
      )
        return false;
      if (availability !== ALL && unit.occupancy.toLowerCase() !== availability) return false;
      if (listing === 'listed' && !unit.isListed) return false;
      if (listing === 'unlisted' && unit.isListed) return false;
      if (access === 'managed' && !unit.managed) return false;
      if (access === 'restricted' && unit.managed) return false;
      return true;
    });
  }, [units, query, availability, listing, access]);

  const clear = () => {
    setQuery('');
    setAvailability(ALL);
    setListing(ALL);
    setAccess(ALL);
  };

  return (
    <section className={styles.panel}>
      <header className={styles.sectionTitle}>
        <h2>{copyText('workflow.inventory')}</h2>
        <span className={styles.muted} aria-live="polite">
          {filtered.length} of {units.length} units
        </span>
      </header>
      <FilterTools
        query={query}
        onSearch={setQuery}
        onClear={clear}
        placeholder="Search by reference, name or type"
        count={[availability, listing, access].filter((value) => value !== ALL).length}
      >
        <FilterSelect
          label={copyText('common.occupancy')}
          value={availability}
          onChange={setAvailability}
          options={[
            { value: ALL, label: 'All units' },
            { value: 'vacant', label: 'Vacant' },
            { value: 'occupied', label: 'Occupied' },
          ]}
        />
        <FilterSelect
          label={copyText('common.listing')}
          value={listing}
          onChange={setListing}
          options={[
            { value: ALL, label: 'All listings' },
            { value: 'listed', label: 'Listed' },
            { value: 'unlisted', label: 'Unlisted' },
          ]}
        />
        <FilterSelect
          label="Access"
          value={access}
          onChange={setAccess}
          options={[
            { value: ALL, label: 'Any access' },
            { value: 'managed', label: 'In scope' },
            { value: 'restricted', label: 'Restricted' },
          ]}
        />
      </FilterTools>
      {filtered.length === 0 ? (
        <div className={styles.empty}>
          <Search />
          <strong>No matching units</strong>
          <button className={styles.jump} onClick={clear}>
            {copyText('common.clearFilters')}
          </button>
        </div>
      ) : (
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">{copyText('common.unit')}</th>
              <th scope="col">{copyText('common.floor')}</th>
              <th scope="col">{copyText('navigation.rent')}</th>
              <th scope="col">{copyText('common.occupancy')}</th>
              <th scope="col">{copyText('common.listing')}</th>
              <th scope="col">Access</th>
              <th scope="col">
                <span className="sr-only">{copyText('common.open')}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((unit) => (
              <tr key={unit.id}>
                <th scope="row">
                  <Link
                    className={styles.identity}
                    href={`/dashboard/agent/properties/${estateId}/units/${unit.id}/overview`}
                  >
                    <PropertyArt
                      name={unit.ref}
                      src={unit.photo}
                      category="unit"
                      className={styles.thumb}
                    />
                    <span>
                      <strong>{unit.ref}</strong>
                      <small>
                        {[unit.name !== unit.ref && unit.name, unit.type.replaceAll('_', ' ')]
                          .filter(Boolean)
                          .join(' · ')}
                      </small>
                    </span>
                  </Link>
                </th>
                <td data-label="Floor">{unit.floor || '—'}</td>
                <td data-label="Rent">
                  {unit.rent > 0
                    ? naira(unit.rent) + (unit.pricePeriod ? ' / ' + unit.pricePeriod : '')
                    : copyText('common.notSet')}
                </td>
                <td data-label="Occupancy">
                  <StatusPill tone={unit.occupancy === 'OCCUPIED' ? 'success' : 'info'}>
                    {unit.occupancy.toLowerCase()}
                  </StatusPill>
                </td>
                <td data-label="Listing">
                  <StatusPill
                    tone={unit.isListed ? 'success' : unit.listingStatus ? 'warning' : 'neutral'}
                  >
                    {unit.isListed
                      ? copyText('common.listed')
                      : (unit.listingStatus?.replaceAll('_', ' ') ?? copyText('common.notListed'))}
                  </StatusPill>
                </td>
                <td data-label="Access">
                  {!unit.managed ? copyText('common.restricted') : canManage ? copyText('common.manage') : 'View only'}
                </td>
                <td aria-hidden="true">
                  <ArrowUpRight size={17} className="text-[var(--action)]" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
