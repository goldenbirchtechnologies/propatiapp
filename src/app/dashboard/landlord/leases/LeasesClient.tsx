'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import Link from 'next/link';
import {
  BadgeCheck,
  CalendarClock,
  Clock3,
  FileCheck2,
  FileText,
  Landmark,
  Mail,
  Plus,
  Stamp,
} from 'lucide-react';
import { localDay } from '@/lib/tenant-payments';
import { PageHead, Panel, SearchBox, Stats, Status, s } from '../_portfolio/Workspace';
import { date, label, money, root } from '../_portfolio/model';
import { Blank, Export, Filter, Pager, Segments, pageSize } from '../_rental/Shared';
import r from '../_rental/rental.module.css';

export interface Lease {
  id: string;
  property: {
    id: string;
    title: string;
    address: string;
    area: string;
    state: string;
    city: string | null;
  };
  tenant: {
    id: string;
    fullName: string;
    email: string;
    phone: string | null;
    kycVerified: boolean;
  };
  unit: { buildingName: string | null; unitNumber: string } | null;
  status: string;
  startDate: Date | null;
  endDate: Date | null;
  rentAmount: number | null;
  rentPeriod: string | null;
  cautionDeposit: number | null;
  noticePeriodDays: number;
  createdAt: Date;
  latestInvoice: { status: string | null } | null;
  stampStatus: string | null;
}

export interface StampHealth {
  certified: number;
  inProgress: number;
}

export interface Occupancy {
  totalUnits: number;
  occupiedUnits: number;
  rate: number;
}

interface Props {
  leases: Lease[];
  stampHealth: StampHealth;
  escrowDeposits: number;
  occupancy: Occupancy;
  monthStart: string;
}

function formatDate(d: Date | null) {
  return d ? date(new Date(d).toISOString()) : '—';
}

export default function LandlordLeasesClient({
  leases,
  stampHealth,
  escrowDeposits,
  occupancy,
  monthStart,
}: Props) {
  const copyText = useTranslations();

  const [tab, setTab] = useState('all');
  const [propertyId, setPropertyId] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const today = Date.parse(localDay(new Date().toISOString()));
  const records = leases.map((lease) => {
    const days = lease.endDate
      ? (Date.parse(localDay(new Date(lease.endDate).toISOString())) - today) / 86400000
      : null;
    const closed = ['expired', 'terminated'].includes(lease.status) || (days !== null && days < 0);
    const active = !closed && lease.status === 'fully_signed';
    return {
      lease,
      days,
      active,
      closed,
      pending: !closed && !active,
      expiring: active && days !== null && days <= 30,
    };
  });
  const groups = [
    { value: 'all', label: 'All leases', rows: records },
    { value: 'active', label: 'Active', rows: records.filter((row) => row.active) },
    { value: 'expiring', label: 'Expiring soon', rows: records.filter((row) => row.expiring) },
    { value: 'pending', label: 'Awaiting signature', rows: records.filter((row) => row.pending) },
    { value: 'expired', label: 'Ended', rows: records.filter((row) => row.closed) },
  ];
  const options = groups.map((group) => ({ ...group, count: group.rows.length }));
  const properties = new Map(leases.map((l) => [l.property.id, l.property.title]));
  const results = (groups.find((group) => group.value === tab)?.rows ?? []).filter(
    ({ lease: l }) =>
      (!propertyId || propertyId === l.property.id) &&
      [
        l.tenant.fullName,
        l.tenant.email,
        l.tenant.phone,
        l.property.title,
        l.property.area,
        l.property.state,
        l.unit?.buildingName,
        l.unit?.unitNumber,
      ]
        .join(' ')
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  const added = leases.filter((l) => new Date(l.createdAt) >= new Date(monthStart)).length;
  const reset = () => {
    setTab('all');
    setPropertyId('');
    setSearch('');
    setPage(1);
  };
  const create = root + '/agreements/new';
  const exportRows = [
    [
      'Property',
      'Unit',
      'Location',
      'Tenant',
      'Email',
      'Phone',
      'Status',
      'Commencement',
      'Expiry',
      'Days left',
      'Rent (NGN)',
      'Period',
      'Invoice status',
      'Stamp duty',
    ],
    ...results.map(({ lease: l, days }) => [
      l.property.title,
      [l.unit?.buildingName, l.unit?.unitNumber].join(' ').trim(),
      [l.property.area, l.property.state].join(', '),
      l.tenant.fullName,
      l.tenant.email,
      l.tenant.phone,
      l.status,
      formatDate(l.startDate),
      formatDate(l.endDate),
      days,
      l.rentAmount,
      l.rentPeriod,
      l.latestInvoice?.status,
      l.stampStatus,
    ]),
  ];
  return (
    <div className={`${s.workspace} ${r.workspace}`}>
      <PageHead
        title={copyText('sections.leasesAndAgreements')}
        description="Track signatures, renewal dates and deposits."
        actions={
          <>
            <Export name="leases-agreements" rows={exportRows} />
            <Link className={s.primary} href={create}>
              <Plus size={16} />
              {copyText('workspace.newAgreement')}
            </Link>
          </>
        }
      />
      <Stats
        items={[
          {
            title: 'Total leases',
            value: leases.length,
            icon: FileText,
            note: added + ' added this month',
          },
          {
            title: 'Active leases',
            value: options[1].count,
            icon: FileCheck2,
            note: occupancy.totalUnits ? occupancy.rate + '% occupancy' : 'No units recorded',
          },
          {
            title: 'Expiring soon',
            value: options[2].count,
            icon: CalendarClock,
            note: 'Within 30 days',
          },
          { title: 'Ended', value: options[4].count, icon: Clock3, note: 'Expired or terminated' },
        ]}
      />
      <section className={r.directory}>
        <Segments
          items={options}
          value={tab}
          onChange={(v) => {
            setTab(v);
            setPage(1);
          }}
        />
        {!!leases.length && (
          <div className={r.toolbar}>
            <SearchBox
              placeholder="Search tenant, property or unit"
              query={search}
              setQuery={(v) => {
                setSearch(v);
                setPage(1);
              }}
            />
            <Filter
              label={copyText('common.property')}
              value={propertyId}
              onChange={(v) => {
                setPropertyId(v);
                setPage(1);
              }}
            >
              <option value="">{copyText('navigation.allProperties')}</option>
              {Array.from(properties, ([id, title]) => (
                <option key={id} value={id}>
                  {title}
                </option>
              ))}
            </Filter>
          </div>
        )}
        {!leases.length ? (
          <Blank
            icon={FileText}
            title="No leases yet"
            detail="Create your first agreement to track signatures and upcoming renewals."
          >
            <Link className={s.btn} href={create}>
              <Plus size={15} />
              {copyText('workspace.createAgreement')}
            </Link>
          </Blank>
        ) : !results.length ? (
          <Blank
            icon={FileText}
            title="No matching leases"
            detail="Try a different property, tenant or lease status."
          >
            <button className={s.btn} onClick={reset}>
              {copyText('common.clearFilters')}
            </button>
          </Blank>
        ) : (
          <div className={r.scroll}>
            <table className={r.table}>
              <thead>
                <tr>
                  <th>{copyText('workspace.propertyUnit')}</th>
                  <th>{copyText('navigation.tenant')}</th>
                  <th>{copyText('common.status')}</th>
                  <th>Lease term</th>
                  <th>{copyText('navigation.rent')}</th>
                  <th>{copyText('common.contact')}</th>
                </tr>
              </thead>
              <tbody>
                {results
                  .slice((page - 1) * pageSize, page * pageSize)
                  .map(({ lease: l, days, closed, active }) => (
                    <tr key={l.id}>
                      <td data-label="Property / unit">
                        <Link className={s.link} href={root + '/agreements/' + l.id}>
                          {l.property.title} {l.unit?.unitNumber}
                        </Link>
                        <small>
                          {[l.unit?.buildingName, l.property.area, l.property.state]
                            .filter(Boolean)
                            .join(', ')}
                        </small>
                      </td>
                      <td data-label="Tenant">
                        {l.tenant.fullName}{' '}
                        {l.tenant.kycVerified && (
                          <BadgeCheck className="inline" size={15} aria-label={copyText('common.verified')} />
                        )}
                        <small>{l.tenant.email}</small>
                        <small>{l.tenant.phone}</small>
                      </td>
                      <td data-label="Status">
                        <Status
                          value={active ? 'active' : closed ? 'ended' : 'pending'}
                          text={
                            closed
                              ? l.status === 'terminated'
                                ? copyText('common.terminated')
                                : copyText('common.expired')
                              : active
                                ? copyText('common.active')
                                : label(l.status)
                          }
                        />
                      </td>
                      <td data-label="Lease term">
                        {formatDate(l.startDate)} – {formatDate(l.endDate)}
                        {days !== null && !closed && <small>{days} days left</small>}
                      </td>
                      <td data-label="Rent">
                        <strong>{money(l.rentAmount)}</strong>
                        <small>
                          {[l.rentPeriod, l.latestInvoice?.status].filter(Boolean).join(' · ')}
                        </small>
                      </td>
                      <td data-label="Contact">
                        <a
                          href={'mailto:' + l.tenant.email}
                          className={s.btn}
                          aria-label={'Email ' + l.tenant.fullName}
                        >
                          <Mail size={16} />
                        </a>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager total={results.length} page={page} setPage={setPage} />
      </section>
      <div className={s.pair}>
        <Panel title={copyText('common.stampDuty')} icon={Stamp}>
          <strong>
            {stampHealth.certified} of {leases.length} certificates issued
          </strong>
          <small>{stampHealth.inProgress} in progress</small>
        </Panel>
        <Panel title="Caution deposits" icon={Landmark}>
          <strong>{money(escrowDeposits)}</strong>
          <small>Held in escrow</small>
        </Panel>
      </div>
    </div>
  );
}
