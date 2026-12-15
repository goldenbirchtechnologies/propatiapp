'use client';

import { SigningInvitations } from '@/components/agreements/SigningInvitations';
import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock3,
  FileCheck2,
  FileDown,
  Files,
  FileText,
  History,
  MessagesSquare,
  PenLine,
  Plus,
  RefreshCw,
  Archive,
  ArrowUpDown,
} from 'lucide-react';
import { PageHead, SearchBox, Status, Facts, s } from '../_portfolio/Workspace';
import { date, label, money, root, count } from '../_portfolio/model';
import { Blank, Export, Picker, Sheet, Message, downloadCsv, d } from '../_people/Directory';
import { Overview, o } from '../_operations/Overview';
import type { AgreementRow, View } from './AgreementPage';

const pages = {
  agreements: [
    'Agreements',
    'Manage rental documents, signatures and key dates.',
    'Agreement register',
    'No agreements yet',
    'Choose a property and tenant to prepare your first agreement.',
  ],
  leases: [
    'Commercial leases',
    'Track rent, service charges and upcoming renewals.',
    'Lease schedule',
    'No commercial leases yet',
    'Agreements for commercial properties will appear here.',
  ],
  negotiation: [
    'Lease negotiation',
    'Compare proposed terms and discuss changes with tenants.',
    'Lease proposals',
    'No proposals yet',
    'Create an agreement for a commercial property to start discussing terms.',
  ],
  review: [
    'Agreement review',
    'Check terms and signatures before you sign.',
    'Review queue',
    'Nothing to review',
    'Agreements will appear here when they need your signature or a tenant has signed.',
  ],
};

const ref = (a: AgreementRow) => 'AGR-' + a.id.slice(-8).toUpperCase();
const path = (a: AgreementRow) => root + '/agreements/' + a.id;
const needsReview = (a: AgreementRow) => ['pending_landlord', 'pending_tenant', 'tenant_signed'].includes(a.status) && !a.landlordSignedAt;
const ended = (a: AgreementRow) => ['terminated', 'expired'].includes(a.status);
const pending = (a: AgreementRow) =>
  !ended(a) && a.status !== 'fully_signed' && a.status !== 'draft';
const typeName = (a: AgreementRow) =>
  a.listing.listingType === 'commercial' ? 'Commercial' : label(a.type);
const tenantName = (a: AgreementRow) => a.tenant.fullName || a.tenant.email || 'Tenant';

function State({ row }: { row: AgreementRow }) {
  const text =
    row.status === 'pending_landlord'
      ? 'Awaiting you'
      : row.status === 'pending_tenant'
        ? 'Awaiting tenant'
        : label(row.status);
  return <Status value={pending(row) ? 'pending' : row.status} text={text} />;
}

function Terms({ row: a }: { row: AgreementRow }) {
  const copyText = useTranslations();

  return (
    <>
      <div className={o.between}>
        <h3>{a.listing.title}</h3>
        <State row={a} />
      </div>
      <div>
        <strong>{tenantName(a)}</strong>
        <small>
          {[a.listing.area, a.listing.state].filter(Boolean).join(', ')} · {ref(a)}
        </small>
      </div>
      <Facts
        items={[
          ['Rent', money(a.rentAmount)],
          ['Payment frequency', a.rentPeriod ? label(a.rentPeriod) : '—'],
          ['Start date', date(a.startDate)],
          ['End date', date(a.endDate)],
          ['Service charge', money(a.serviceCharge)],
          ['Caution deposit', money(a.cautionDeposit)],
          ['Notice period', count(a.noticePeriodDays, 'day')],
          ['Stamp duty', a.stampDuty ? label(a.stampDuty.status) : 'No record'],
        ]}
      />
      {a.specialClauses && (
        <div>
          <strong>{copyText('workflow.clauses')}</strong>
          <p className={s.copy}>{a.specialClauses}</p>
        </div>
      )}
      <div className={s.actions}>
        {needsReview(a) && !a.landlordSignedAt && (
          <Link className={s.primary} href={path(a) + '/sign'}>
            <PenLine size={16} />
            Review and sign
          </Link>
        )}
        {a.status==='draft' && <Link className={s.primary} href={path(a)+'/sign'}>Prepare for signing</Link>}
        <Link className={s.btn} href={path(a)}>
          Open agreement
          <ArrowRight size={15} />
        </Link>
        <Message tenantId={a.tenant.id} listingId={a.listing.id} />
        {a.status === 'fully_signed' && (
          <a className={s.btn} href={'/api/agreements/' + a.id + '/pdf'}>
            <FileDown size={16} />
            PDF
          </a>
        )}
      </div>
    </>
  );
}

export default function LandlordAgreementsClient({
  rows,
  view,
}: {
  rows: AgreementRow[];
  view: View;
}) {
  const copyText = useTranslations();

  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState('recent');
  const [selected, setSelected] = useState('');
  const [detail, setDetail] = useState<AgreementRow | null>(null);
  const [history, setHistory] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const router = useRouter();
  const [title, description, register, empty, help] = pages[view];
  const review = view === 'review',
    negotiate = view === 'negotiation',
    leases = view === 'leases';
  const signed = rows.filter((a) => a.status === 'fully_signed').length;
  const expiring = rows.filter((a) => a.expiring).length;
  const toSign = rows.filter(needsReview).length;
  const draft = rows.filter((a) => a.status === 'draft').length;
  const waiting = rows.filter(pending).length;
  const term = q.trim().toLowerCase();
  const filtered = rows.filter((a) => {
    if (filter === 'expiring' ? !a.expiring : filter !== 'all' && a.status !== filter) return false;
    return [
      a.listing.title,
      a.listing.area,
      a.listing.state,
      a.tenant.fullName,
      a.tenant.email,
      ref(a),
      typeName(a),
    ]
      .join(' ')
      .toLowerCase()
      .includes(term);
  });
  if (sort === 'expiry')
    filtered.sort((a, b) => (a.endDate || 'z').localeCompare(b.endDate || 'z'));
  if (sort === 'rent') filtered.sort((a, b) => (b.rentAmount ?? -1) - (a.rentAmount ?? -1));
  if (sort === 'tenant') filtered.sort((a, b) => tenantName(a).localeCompare(tenantName(b)));
  const current = filtered.find((a) => a.id === selected) ?? filtered[0];
  const create = (
    <Link className={s.primary} href={root + '/agreements/new'}>
      <Plus size={17} />
      {leases || negotiate ? 'New lease' : copyText('workspace.newAgreement')}
    </Link>
  );
  const exportRows = () =>
    downloadCsv(view, [
      [
        'Reference',
        'Property',
        'Area',
        'Type',
        'Tenant',
        'Status',
        'Rent (NGN)',
        'Period',
        'Service charge',
        'Deposit',
        'Start',
        'End',
        'Created',
        'Tenant signed',
        'Landlord signed',
      ],
      ...filtered.map((a) => [
        ref(a),
        a.listing.title,
        a.listing.area,
        typeName(a),
        tenantName(a),
        a.status,
        String(a.rentAmount ?? ''),
        a.rentPeriod ?? '',
        String(a.serviceCharge ?? ''),
        String(a.cautionDeposit ?? ''),
        a.startDate ?? '',
        a.endDate ?? '',
        a.createdAt,
        a.tenantSignedAt ?? '',
        a.landlordSignedAt ?? '',
      ]),
    ]);
  return (
    <div className={s.workspace + ' ' + o.page}>
      <SigningInvitations/>
      <PageHead
        title={title}
        description={description}
        actions={
          <>
            <Export disabled={!filtered.length} onClick={exportRows} />
            {review ? (
              <Link className={s.primary} href={root + '/agreements'}>
                {copyText('operations.allAgreements')}
                <ArrowRight size={16} />
              </Link>
            ) : (
              create
            )}
          </>
        }
      />
      <Overview
        items={
          review
            ? [
                ['To review', rows.length, FileCheck2],
                [
                  'Awaiting you',
                  rows.length - rows.filter((a) => a.status === 'tenant_signed').length,
                  PenLine,
                ],
                [
                  'Tenant signed',
                  rows.filter((a) => a.status === 'tenant_signed').length,
                  CheckCircle2,
                ],
                [
                  'Commercial',
                  rows.filter((a) => a.listing.listingType === 'commercial').length,
                  Building2,
                ],
              ]
            : negotiate
              ? [
                  ['Total proposals', rows.length, MessagesSquare],
                  ['Drafts', draft, FileText],
                  ['Awaiting signatures', waiting, Clock3],
                  ['Fully signed', signed, CheckCircle2],
                ]
              : [
                  [
                    leases ? 'Total leases' : 'Total agreements',
                    rows.length,
                    leases ? Building2 : Files,
                  ],
                  ['Fully signed', signed, FileCheck2],
                  leases
                    ? ['Ends within 30 days', expiring, CalendarClock]
                    : ['Awaiting signatures', waiting, PenLine],
                  ['Expired or ended', rows.filter(ended).length, Archive],
                ]
        }
      />
      <section className={d.directory}>
        <div className={o.title}>
          <h2>{register}</h2>
          <div className={s.inline}>
            {review && (
              <button
                className={s.link}
                disabled={!filtered.length}
                onClick={() => setHistory(true)}
              >
                <History size={16} />
                Signature history
              </button>
            )}
            {!review && toSign > 0 && (
              <Link className={s.link} href={root + '/commercial/agreements/review'}>
                {toSign} to review
                <ArrowRight size={15} />
              </Link>
            )}
            <button
              className={s.iconBtn}
              aria-label="Refresh agreements"
              disabled={refreshing}
              onClick={() => startRefresh(() => router.refresh())}
            >
              <RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>
        <div className={d.toolbar}>
          <SearchBox query={q} setQuery={setQ} placeholder="Search property, tenant or reference" />
          <Picker value={filter} onChange={setFilter} label="Agreement status">
            <option value="all">{copyText('common.allStatuses')}</option>
            {leases && <option value="expiring">Ends within 30 days</option>}
            {Array.from(new Set(rows.map((a) => a.status))).map((status) => (
              <option key={status} value={status}>
                {label(status)}
              </option>
            ))}
          </Picker>
          <Picker value={sort} onChange={setSort} icon={ArrowUpDown} label="Sort agreements">
            <option value="recent">{copyText('common.lastUpdated')}</option>
            <option value="expiry">Earliest end date</option>
            <option value="rent">Highest rent</option>
            <option value="tenant">{copyText('operations.tenantName')}</option>
          </Picker>
        </div>
        {!current ? (
          <Blank
            icon={review ? FileCheck2 : negotiate ? MessagesSquare : leases ? Building2 : FileText}
            title={empty}
            detail={help}
            reset={
              q || filter !== 'all'
                ? () => {
                    setQ('');
                    setFilter('all');
                  }
                : undefined
            }
          >
            {review ? (
              <Link className={s.link} href={root + '/commercial/leases/negotiation'}>
                View proposals
                <ArrowRight size={15} />
              </Link>
            ) : (
              create
            )}
          </Blank>
        ) : negotiate || review ? (
          <div className={o.queue}>
            <div className={o.list}>
              {filtered.map((a) => (
                <button
                  key={a.id}
                  aria-pressed={a.id === current.id}
                  onClick={() => setSelected(a.id)}
                >
                  <strong>{tenantName(a)}</strong>
                  <small>{a.listing.title}</small>
                  <div className={o.between}>
                    <State row={a} />
                    <small>{date(a.updatedAt)}</small>
                  </div>
                </button>
              ))}
            </div>
            <article className={o.detail}>
              <Terms row={current} />
            </article>
          </div>
        ) : (
          <table className={d.records}>
            <thead>
              <tr>
                <th>{copyText('common.property')}</th>
                <th>{copyText('navigation.tenant')}</th>
                <th>{copyText('navigation.rent')}</th>
                <th>Term</th>
                <th>{copyText('common.status')}</th>
                <th>{copyText('common.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((a) => (
                <tr key={a.id}>
                  <td>
                    <button className={o.open} onClick={() => setDetail(a)}>
                      {a.listing.title}
                    </button>
                    <small>
                      {typeName(a)} · {ref(a)}
                    </small>
                  </td>
                  <td data-label="Tenant">{tenantName(a)}</td>
                  <td data-label="Rent">
                    <strong>{money(a.rentAmount)}</strong>
                    <small>{a.rentPeriod && label(a.rentPeriod)}</small>
                  </td>
                  <td data-label="Term">
                    {date(a.startDate)}
                    <small>to {date(a.endDate)}</small>
                  </td>
                  <td data-label="Status">
                    <State row={a} />
                    {a.expiring && <small>Ending soon</small>}
                  </td>
                  <td>
                    <div className={s.actions}>
                      <button className={s.btn} onClick={() => setDetail(a)}>
                        {copyText('common.view')}
                      </button>
                      {needsReview(a) && !a.landlordSignedAt && (
                        <Link
                          className={s.iconBtn}
                          aria-label="Review and sign"
                          href={path(a) + '/sign'}
                        >
                          <PenLine size={16} />
                        </Link>
                      )}
                      {a.status === 'fully_signed' && (
                        <a
                          className={s.iconBtn}
                          aria-label={copyText('common.downloadPdf')}
                          href={'/api/agreements/' + a.id + '/pdf'}
                        >
                          <FileDown size={16} />
                        </a>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {!!filtered.length && (
          <footer className={d.footer}>
            {copyText('common.showing')} {filtered.length} of {count(rows.length, leases ? 'lease' : 'agreement')}
          </footer>
        )}
      </section>
      {detail && (
        <Sheet title={copyText('sections.agreementDetails')} description={ref(detail)} onClose={() => setDetail(null)}>
          <Terms row={detail} />
        </Sheet>
      )}
      {history && (
        <Sheet
          title="Signature history"
          description="Recorded dates for the agreements in this view."
          onClose={() => setHistory(false)}
        >
          {filtered.map((a) => (
            <div key={a.id}>
              <strong>
                {a.listing.title} · {tenantName(a)}
              </strong>
              <small>{copyText('common.created')} {date(a.createdAt)}</small>
              <small>
                {a.tenantSignedAt
                  ? 'Tenant signed ' + date(a.tenantSignedAt)
                  : 'No tenant signature recorded'}
              </small>
              <small>
                {a.landlordSignedAt
                  ? 'Landlord signed ' + date(a.landlordSignedAt)
                  : 'No landlord signature recorded'}
              </small>
            </div>
          ))}
        </Sheet>
      )}
    </div>
  );
}
