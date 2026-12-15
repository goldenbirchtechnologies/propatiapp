'use client';
import { useTranslations } from 'next-intl';
import { useState, useMemo } from 'react';
import Link from 'next/link';
import {
  CalendarDays,
  ClipboardList,
  Clock3,
  CheckCircle2,
  CircleX,
  ArrowUpRight,
  Plus,
} from 'lucide-react';
import { PageHead, Stats, Panel, SearchBox, Sections, s } from '../_portfolio/Workspace';
import { date, root, money } from '../_portfolio/model';
import { Export, downloadCsv, Blank, Picker, Identity, Sheet, d } from '../_people/Directory';
import {
  ApplicationStatusBadge,
  Background,
  Decision,
  Documents,
  Guarantor,
  statuses,
  type Application,
} from './Review';

const PAGE_SIZE = 10;
const WEEK_MS = 7 * 86400000;
const formatDate = (v: string | Date) => date(new Date(v).toISOString());

export default function LandlordApplicationsClient({
  applications: initial,
}: {
  applications: Application[];
}) {
  const copyText = useTranslations();

  const [applications, setApplications] = useState(initial);
  const [selected, setSelected] = useState<Application | null>(null);
  const [tab, setTab] = useState('Applicant');
  const [dates, setDates] = useState(false);
  const [statusFilter, setStatusFilter] = useState('all');
  const [listingFilter, setListingFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(0);
  const uniqueListings = useMemo(
    () =>
      Array.from(
        new Map(
          applications
            .filter((a) => a && a.listing && a.listing.id)
            .map((a) => [a.listing.id, a.listing] as const)
        ).values()
      ),
    [applications]
  );

  const stats = useMemo(() => {
    const now = Date.now();
    const total = applications.length;
    const pending = applications.filter((a) => a.status === 'pending');
    const approved = applications.filter(
      (a) => a.status === 'accepted' || (a.status as string) === 'approved'
    );
    const rejected = applications.filter((a) => a.status === 'rejected');

    const thisWeek = pending.filter((a) => {
      const t = new Date(a.createdAt).getTime();
      return !Number.isNaN(t) && now - t <= WEEK_MS;
    }).length;

    const annualized = approved.reduce((sum, a) => {
      const t = Number(a.listing?.price);
      const period = String(a.listing?.pricePeriod || '').toLowerCase();
      if (!Number.isFinite(t) || t <= 0) return sum;
      const annual = period.includes('month') ? t * 12 : period.includes('week') ? t * 52 : t;
      return sum + annual;
    }, 0);

    return {
      total,
      pending: pending.length,
      thisWeek,
      approved: approved.length,
      annualized,
      rejected: rejected.length,
    };
  }, [applications]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return applications.filter((a) => {
      if (!a) return false;
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (listingFilter !== 'all' && a.listing?.id !== listingFilter) return false;
      const applied = new Date(a.createdAt).getTime();
      if (
        dateFrom &&
        !Number.isNaN(applied) &&
        applied < new Date(dateFrom + 'T00:00:00+01:00').getTime()
      )
        return false;
      if (
        dateTo &&
        !Number.isNaN(applied) &&
        applied > new Date(dateTo + 'T23:59:59.999+01:00').getTime()
      )
        return false;
      if (q) {
        const haystack = [
          a.tenant?.fullName,
          a.tenant?.email,
          a.tenant?.phone,
          a.tenant?.employerName,
          a.tenant?.jobTitle,
          a.listing?.title,
          a.listing?.area,
          a.listing?.state,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [applications, statusFilter, listingFilter, search, dateFrom, dateTo]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const pageItems = filtered.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);
  const rangeStart = filtered.length === 0 ? 0 : safePage * PAGE_SIZE + 1;
  const rangeEnd = Math.min(filtered.length, safePage * PAGE_SIZE + PAGE_SIZE);

  function resetFilters() {
    setStatusFilter('all');
    setListingFilter('all');
    setSearch('');
    setDateFrom('');
    setDateTo('');
    setPage(0);
  }

  function exportCsv() {
    const rows: string[][] = [
      [
        'Applicant',
        'Email',
        'Phone',
        'Property',
        'Unit/Area',
        'Date Applied',
        'Annual Income',
        'Employer',
        'Employment Status',
        'Status',
      ],
    ];
    filtered.forEach((a) => {
      rows.push([
        a.tenant?.fullName || '',
        a.tenant?.email || '',
        a.tenant?.phone || '',
        a.listing?.title || '',
        [a.listing?.area, a.listing?.state].filter(Boolean).join(', '),
        formatDate(a.createdAt),
        a.tenant?.yearlyIncome ? `NGN ${a.tenant.yearlyIncome}` : '',
        a.tenant?.employerName || '',
        a.tenant?.employmentStatus || '',
        statuses[a.status],
      ]);
    });

    downloadCsv('applications', rows);
  }
  const changed = !!(
    search ||
    dateFrom ||
    dateTo ||
    listingFilter !== 'all' ||
    statusFilter !== 'all'
  );
  return (
    <div className={s.workspace}>
      <PageHead
        title={copyText('navigation.applications')}
        description="Review applicants and decide who moves forward."
        actions={<Export onClick={exportCsv} disabled={!filtered.length} />}
      />
      <Stats
        items={[
          { title: 'All applications', value: stats.total, icon: ClipboardList },
          {
            title: 'Pending review',
            value: stats.pending,
            icon: Clock3,
            note: stats.thisWeek ? stats.thisWeek + ' new this week' : undefined,
          },
          {
            title: 'Approved',
            value: stats.approved,
            icon: CheckCircle2,
            note: stats.annualized ? money(stats.annualized) + ' annual rent' : undefined,
          },
          { title: 'Rejected', value: stats.rejected, icon: CircleX },
        ]}
      />
      <section className={d.directory} aria-label={copyText('navigation.applications')}>
        <div className={d.toolbar}>
          <SearchBox
            query={search}
            setQuery={(v) => {
              setSearch(v);
              setPage(0);
            }}
            placeholder="Search applicants or properties"
          />
          <Picker
            label={copyText('common.status')}
            value={statusFilter}
            onChange={(v) => {
              setPage(0);
              setStatusFilter(v);
            }}
          >
            <option value="all">{copyText('common.allStatuses')}</option>
            {Object.entries(statuses).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </Picker>
          <Picker
            label={copyText('common.property')}
            value={listingFilter}
            onChange={(v) => {
              setPage(0);
              setListingFilter(v);
            }}
          >
            <option value="all">{copyText('navigation.allProperties')}</option>
            {uniqueListings.map((l) => (
              <option key={l.id} value={l.id}>
                {l.title}
              </option>
            ))}
          </Picker>
          <button className={s.btn} aria-expanded={dates} onClick={() => setDates(!dates)}>
            <CalendarDays size={15} />
            {dateFrom || dateTo ? 'Dates set' : 'Date range'}
          </button>
          {changed && (
            <button className={s.link} onClick={resetFilters}>
              {copyText('common.reset')}
            </button>
          )}
        </div>
        {dates && (
          <div className={d.dates}>
            <label className={d.field}>
              Applied from
              <input
                type="date"
                max={dateTo}
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  setPage(0);
                }}
              />
            </label>
            <label className={d.field}>
              Applied through
              <input
                type="date"
                min={dateFrom}
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  setPage(0);
                }}
              />
            </label>
          </div>
        )}
        {!filtered.length ? (
          <Blank
            reset={changed ? resetFilters : undefined}
            icon={ClipboardList}
            title={copyText('workflow.emptyApplications')}
            detail="Share a property listing to start receiving applications from prospective tenants."
          >
            <div className={s.actions}>
              <Link href={root + '/properties'} className={s.btn}>
                {copyText('workspace.viewProperties')}
              </Link>
              <Link className={s.primary} href={root + '/properties/new'}>
                <Plus size={15} />
                {copyText('common.addProperty')}
              </Link>
            </div>
          </Blank>
        ) : (
          <>
            <table className={d.records}>
              <thead>
                <tr>
                  <th>{copyText('common.applicant')}</th>
                  <th>{copyText('common.property')}</th>
                  <th>{copyText('operations.annualIncome')}</th>
                  <th>{copyText('operations.applied')}</th>
                  <th>{copyText('common.status')}</th>
                  <th>{copyText('common.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <Link className={d.identityLink} href={root + '/applications/' + a.id}>
                        <Identity
                          name={a.tenant.fullName}
                          email={a.tenant.email}
                          src={a.tenant.avatarUrl}
                        />
                      </Link>
                      <small>
                        {[
                          a.tenant.verifiedTenant && 'Verified Tenant',
                          a.tenant.idVerified && 'ID verified',
                          a.tenant.ninVerified && 'NIN verified',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </small>
                    </td>
                    <td data-label="Property">
                      <strong>{a.listing.title}</strong>
                      <small>{[a.listing.area, a.listing.state].filter(Boolean).join(', ')}</small>
                    </td>
                    <td data-label="Annual income">
                      {money(a.tenant.yearlyIncome ? Number(a.tenant.yearlyIncome) : null)}
                      <small>{a.tenant.jobTitle || a.tenant.employerName}</small>
                    </td>
                    <td data-label="Applied">{formatDate(a.createdAt)}</td>
                    <td data-label="Status">
                      <ApplicationStatusBadge status={a.status} />
                    </td>
                    <td>
                      <button
                        className={s.btn}
                        onClick={() => {
                          setTab('Applicant');
                          setSelected(a);
                        }}
                      >
                        {['pending', 'under_review'].includes(a.status) ? copyText('common.review') : copyText('common.view')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {pageCount > 1 && (
              <div className={d.footer}>
                {rangeStart}–{rangeEnd} of {filtered.length}
                <div className={s.actions}>
                  <button
                    className={s.btn}
                    disabled={!safePage}
                    onClick={() => setPage(safePage - 1)}
                  >
                    {copyText('common.previous')}
                  </button>
                  <button
                    className={s.btn}
                    disabled={safePage + 1 >= pageCount}
                    onClick={() => setPage(safePage + 1)}
                  >
                    {copyText('common.next')}
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>
      {selected && (
        <Sheet
          wide
          title={selected.tenant.fullName}
          description={selected.listing.title + ' · ' + formatDate(selected.createdAt)}
          onClose={() => setSelected(null)}
        >
          <div className={s.inline}>
            <ApplicationStatusBadge status={selected.status} />
            <Link className={s.link} href={root + '/applications/' + selected.id}>
              Full application <ArrowUpRight size={15} />
            </Link>
          </div>
          <Sections
            tab={tab}
            onChange={setTab}
            items={{
              Applicant: (
                <>
                  <Background app={selected} />
                  {selected.message && <p className={d.note}>{selected.message}</p>}
                </>
              ),
              Verification: <Documents app={selected} />,
              Guarantor: <Guarantor app={selected} />,
            }}
          />
          <Panel title={copyText('operations.decision')}>
            <Decision
              app={selected}
              onDone={(updated) => {
                setApplications((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
                setSelected(updated);
              }}
            />
          </Panel>
        </Sheet>
      )}
    </div>
  );
}
