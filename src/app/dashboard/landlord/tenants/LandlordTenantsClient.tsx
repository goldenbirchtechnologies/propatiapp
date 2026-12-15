'use client';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Users,
  CalendarClock,
  CircleDollarSign,
  Clock3,
  Plus,
  ArrowUpDown,
  FileText,
  ChevronRight,
  BadgeCheck,
  Contact,
} from 'lucide-react';
import { PageHead, Stats, SearchBox, Status, s } from '../_portfolio/Workspace';
import { root, date, money, percent } from '../_portfolio/model';
import {
  Blank,
  downloadCsv,
  Export,
  Filters,
  Identity,
  Message,
  Picker,
  d,
} from '../_people/Directory';

export interface Tenant {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  avatarUrl: string | null;
  idVerified: boolean;
  ninVerified: boolean;
  phoneVerified: boolean;
  agreementId: string;
  agreementStatus: string;
  startDate: Date | null;
  endDate: Date | null;
  rentAmount: number | null;
  property: { id: string; title: string; area: string; state: string } | null;
  unit: {
    id: string;
    buildingName: string | null;
    unitNumber: string;
    leaseStartDate: Date | null;
    leaseEndDate: Date | null;
  } | null;
  latestInvoice: { status: string } | null;
}

function active(t: Tenant) {
  return (
    t.agreementStatus === 'fully_signed' &&
    (!t.endDate || new Date(t.endDate).getTime() >= Date.now())
  );
}
function isExpiringSoon(tenant: Tenant) {
  if (!tenant.endDate) return false;
  const end = new Date(tenant.endDate).getTime();
  const now = Date.now();
  const thirtyDays = 30 * 24 * 60 * 60 * 1000;
  return end >= now && end - now <= thirtyDays;
}

type SortKey = 'expiry' | 'status' | 'rent-high' | 'name';

export default function LandlordTenantsClient({ tenants }: { tenants: Tenant[] }) {
  const copyText = useTranslations();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [propertyFilter, setPropertyFilter] = useState('all');
  const [sortKey, setSortKey] = useState<SortKey>('expiry');

  const properties = useMemo(() => {
    const map = new Map<string, { id: string; label: string }>();
    for (const t of tenants) {
      if (t.property && !map.has(t.property.id)) {
        map.set(t.property.id, {
          id: t.property.id,
          label: `${t.property.title}, ${t.property.area}`,
        });
      }
    }
    return Array.from(map.values());
  }, [tenants]);

  const filtered = useMemo(() => {
    let list = tenants.filter((t) => {
      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'active' && active(t)) ||
        (statusFilter === 'expiring' && active(t) && isExpiringSoon(t)) ||
        (statusFilter === 'delinquent' && t.latestInvoice?.status === 'overdue');

      const matchesProperty = propertyFilter === 'all' || t.property?.id === propertyFilter;

      const q = search.trim().toLowerCase();
      const matchesSearch =
        !q ||
        t.fullName.toLowerCase().includes(q) ||
        (t.email || '').toLowerCase().includes(q) ||
        (t.phone || '').toLowerCase().includes(q) ||
        (t.unit?.unitNumber || '').toLowerCase().includes(q) ||
        (t.unit?.buildingName || '').toLowerCase().includes(q) ||
        (t.property?.title || '').toLowerCase().includes(q);

      return matchesStatus && matchesProperty && matchesSearch;
    });

    list = [...list].sort((a, b) => {
      switch (sortKey) {
        case 'expiry': {
          const aTime = a.endDate ? new Date(a.endDate).getTime() : Infinity;
          const bTime = b.endDate ? new Date(b.endDate).getTime() : Infinity;
          return aTime - bTime;
        }
        case 'status': {
          const rank = (t: Tenant) =>
            t.latestInvoice?.status === 'overdue' ? 0 : t.latestInvoice?.status === 'sent' ? 1 : 2;
          return rank(a) - rank(b);
        }
        case 'rent-high':
          return (b.rentAmount || 0) - (a.rentAmount || 0);
        case 'name':
          return a.fullName.localeCompare(b.fullName);
        default:
          return 0;
      }
    });

    return list;
  }, [tenants, statusFilter, propertyFilter, search, sortKey]);

  const activeCount = tenants.filter(active).length;
  const expiring = tenants.filter((t) => active(t) && isExpiringSoon(t)).length;
  const overdue = tenants.filter((t) => t.latestInvoice?.status === 'overdue').length;
  const paid = tenants.filter((t) => t.latestInvoice?.status === 'paid').length;
  const billed = tenants.filter((t) => t.latestInvoice).length;
  function reset() {
    setSearch('');
    setPropertyFilter('all');
    setStatusFilter('all');
  }
  const handleExportCsv = () => {
    const rows = [
      [
        'Name',
        'Email',
        'Phone',
        'Property',
        'Area',
        'State',
        'Unit',
        'Lease Start',
        'Lease End',
        'Rent',
        'Agreement Status',
        'Rent Status',
        'ID Verified',
        'NIN Verified',
        'Phone Verified',
      ],
      ...filtered.map((t) => [
        t.fullName,
        t.email,
        t.phone || '',
        t.property?.title || '',
        t.property?.area || '',
        t.property?.state || '',
        t.unit ? `${t.unit.buildingName ? t.unit.buildingName + ' ' : ''}${t.unit.unitNumber}` : '',
        t.startDate ? new Date(t.startDate).toISOString().slice(0, 10) : '',
        t.endDate ? new Date(t.endDate).toISOString().slice(0, 10) : '',
        t.rentAmount != null ? String(t.rentAmount) : '',
        t.agreementStatus,
        t.latestInvoice?.status || '',
        String(t.idVerified),
        String(t.ninVerified),
        String(t.phoneVerified),
      ]),
    ];

    downloadCsv('tenants', rows);
  };
  const add = root + '/agreements/new';
  return (
    <div className={s.workspace}>
      <PageHead
        title={copyText('navigation.tenants')}
        description="Track leases, rent payments and tenant verification."
        actions={
          <>
            <Export onClick={handleExportCsv} disabled={!filtered.length} />
            <Link className={s.primary} href={add}>
              <Plus size={16} />
              Add tenant
            </Link>
          </>
        }
      />
      <Stats
        items={[
          { title: 'Active tenants', icon: Users, value: activeCount },
          { title: 'Expiring in 30 days', icon: CalendarClock, value: expiring },
          { title: 'Rent collected', icon: CircleDollarSign, value: percent(paid, billed) },
          { title: 'Overdue rent', icon: Clock3, value: overdue },
        ]}
      />
      <section className={d.directory} aria-label="Tenant directory">
        <Filters
          value={statusFilter}
          onChange={setStatusFilter}
          items={[
            ['all', 'All tenants', tenants.length],
            ['active', 'Active', activeCount],
            ['expiring', 'Expiring soon', expiring],
            ['delinquent', 'Overdue', overdue],
          ]}
        />
        <div className={d.toolbar}>
          <SearchBox
            query={search}
            setQuery={setSearch}
            placeholder="Search tenants or properties"
          />
          <Picker label="Filter by property" value={propertyFilter} onChange={setPropertyFilter}>
            <option value="all">{copyText('navigation.allProperties')}</option>
            {properties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </Picker>
          <Picker
            icon={ArrowUpDown}
            label="Sort tenants"
            value={sortKey}
            onChange={(v) => setSortKey(v as SortKey)}
          >
            <option value="expiry">Lease expiry</option>
            <option value="status">Rent status</option>
            <option value="rent-high">Highest rent</option>
            <option value="name">{copyText('operations.tenantName')}</option>
          </Picker>
        </div>
        {!filtered.length ? (
          <Blank
            reset={search || statusFilter !== 'all' || propertyFilter !== 'all' ? reset : undefined}
            icon={Contact}
            title="No tenants yet"
            detail="Create an agreement to add a tenant and start tracking their lease and rent."
          >
            <Link className={s.primary} href={add}>
              <FileText size={16} />
              {copyText('workspace.createAgreement')}
            </Link>
          </Blank>
        ) : (
          <table className={d.records}>
            <thead>
              <tr>
                <th>{copyText('navigation.tenant')}</th>
                <th>Property & unit</th>
                <th>Lease</th>
                <th>{copyText('navigation.rent')}</th>
                <th className={d.multiple}>{copyText('common.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((t) => {
                const profile = root + '/tenants/' + t.id;
                const checks = [
                  t.idVerified && 'ID',
                  t.ninVerified && 'NIN',
                  t.phoneVerified && 'Phone',
                ].filter(Boolean);
                const rent = t.latestInvoice?.status;
                return (
                  <tr key={t.id}>
                    <td>
                      <Link href={profile} className={d.identityLink}>
                        <Identity name={t.fullName} email={t.email} src={t.avatarUrl} />
                      </Link>
                      {t.phone && <small>{t.phone}</small>}
                      {!!checks.length && (
                        <small className={s.inline}>
                          <BadgeCheck size={14} />
                          {checks.join(', ')} verified
                        </small>
                      )}
                    </td>
                    <td data-label="Property & unit">
                      <strong>{t.property?.title || 'Unlinked'}</strong>
                      <small>
                        {[t.property?.area, t.property?.state].filter(Boolean).join(', ')}
                      </small>
                      <small>
                        {[t.unit?.buildingName, t.unit?.unitNumber].filter(Boolean).join(' · ')}
                      </small>
                    </td>
                    <td data-label="Lease">
                      <Status value={t.agreementStatus} />
                      <small>
                        {date(t.startDate?.toISOString())} – {date(t.endDate?.toISOString())}
                      </small>
                    </td>
                    <td data-label="Rent">
                      <strong>{money(t.rentAmount)}</strong>
                      <small>
                        <Status value={rent || 'no_invoice'} />
                      </small>
                    </td>
                    <td>
                      <div className={s.actions}>
                        <Message compact tenantId={t.id} listingId={t.property?.id} />
                        <Link
                          className={s.iconBtn}
                          href={root + '/agreements/' + t.agreementId}
                          aria-label={copyText('dashboard.viewAgreement')}
                          title={copyText('dashboard.viewAgreement')}
                        >
                          <FileText size={16} />
                        </Link>
                        <Link
                          className={s.iconBtn}
                          href={profile}
                          aria-label={'View ' + t.fullName}
                          title={copyText('navigation.viewProfile')}
                        >
                          <ChevronRight size={17} />
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
