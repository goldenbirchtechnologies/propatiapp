'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  Check,
  Clock3,
  Copy,
  Download,
  FileText,
  KeyRound,
  Plus,
  ReceiptText,
  UserRound,
  Wallet,
  Wrench,
} from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import Gallery from '../../../../_portfolio/Gallery';
import { EditRecord } from '../../../../_portfolio/RecordActions';
import {
  Activity,
  Empty,
  Facts,
  PageHead,
  Panel,
  Payments,
  Sections,
  Status,
  s,
} from '../../../../_portfolio/Workspace';
import {
  count,
  date,
  label,
  money,
  newListing,
  openStatuses,
  period,
  reference,
  root,
} from '../../../../_portfolio/model';
import type { UnitView } from '../../../../_portfolio/unit';

function Tenancy({ unit, full = false, open }: { unit: UnitView; full?: boolean; open?: () => void }) {
  const copyText = useTranslations();

  const tenant = unit.currentTenant;
  const agreement = unit.agreements.find(
    (a) => a.tenant.id === tenant?.id && !['terminated', 'expired'].includes(a.status)
  );
  return (
    <Panel
      title={copyText('operations.tenancy')}
      icon={UserRound}
      action={
        open && (
          <button className={s.link} onClick={open}>
            {copyText('common.details')} <ArrowRight size={14} />
          </button>
        )
      }
    >
      {tenant ? (
        <>
          <div className={s.row}>
            <span className={s.symbol}>{tenant.fullName.charAt(0)}</span>
            <div className={s.grow}>
              <strong>{tenant.fullName}</strong>
              <small>
                {tenant.email}
                {tenant.phone && ' · ' + tenant.phone}
              </small>
            </div>
          </div>
          <Facts
            items={[
              ['Lease starts', date(unit.leaseStartDate || agreement?.startDate)],
              ['Lease ends', date(unit.leaseEndDate || agreement?.endDate)],
              ['Agreement', agreement ? label(agreement.status) : 'None recorded'],
            ]}
          />
          {full && (
            <>
              <Facts
                items={[
                  ['Agreed rent', money(agreement?.rentAmount)],
                  ['Frequency', agreement?.rentPeriod],
                ]}
              />
              <div className={s.actions}>
                <Link className={s.btn} href={root + '/tenants/' + tenant.id}>
                  View tenant
                </Link>
                {agreement?.pdfUrl && (
                  <a className={s.link} href={agreement.pdfUrl} target="_blank" rel="noreferrer">
                    Lease agreement <ArrowUpRight size={15} />
                  </a>
                )}
              </div>
            </>
          )}
        </>
      ) : (
        <>
          <p className={s.lead}>{copyText('operations.noTenantAssigned')}</p>
          <p className={s.copy}>
            {unit.operationalStatus === 'available'
              ? 'This unit is available for a new tenancy.'
              : `Unit status · ${label(unit.operationalStatus)}`}
          </p>
          <Link className={s.btn} href={root + '/tenants'}>
            <UserRound size={15} />
            Manage tenants
          </Link>
        </>
      )}
    </Panel>
  );
}

function Pricing({ unit, open }: { unit: UnitView; open?: () => void }) {
  const copyText = useTranslations();

  const active = unit.active;
  return (
    <Panel
      title="Advertised price"
      icon={Wallet}
      action={
        open && (
          <button className={s.link} onClick={open}>
            {copyText('navigation.financials')} <ArrowRight size={14} />
          </button>
        )
      }
    >
      {active ? (
        <>
          <div className={s.amount}>
            {money(active.price)}
            <small>{period(active.period)}</small>
          </div>
          <Facts
            items={[
              ...(active.period === 'year'
                ? [['Monthly equivalent', money(active.price / 12)] as [string, string]]
                : []),
              ['Caution deposit', money(active.deposit)],
              ['Service charge', money(active.service)],
              ['Payment records', unit.payments.length],
            ]}
          />
        </>
      ) : (
        <p className={s.copy}>No active listing for this unit.</p>
      )}
    </Panel>
  );
}

export default function UnitDetailClient({ unit: u }: { unit: UnitView }) {
  const copyText = useTranslations();

  const [tab, setTab] = useState('Overview');
  const { property: p, active } = u;
  const title = 'Unit ' + u.identifier;
  const gallery = {
    propertyId: p.id,
    spaceId: u.id,
    name: title,
    category: p.category,
    photos: u.photos,
  };
  const open = u.tickets.filter((t) => openStatuses.some((status) => t.status === status));
  const events = [
    { title: 'Unit registered', detail: u.name, at: u.createdAt },
    ...(active ? [{ title: 'Listing created', detail: active.title, at: active.createdAt }] : []),
    ...u.tickets.map((t) => ({ title: 'Maintenance requested', detail: t.title, at: t.createdAt })),
    ...u.documents.map((d) => ({ title: 'Document uploaded', detail: d.name, at: d.createdAt })),
    ...u.payments.map((t) => ({
      title: label(t.type),
      detail: money(t.amount) + ' · ' + label(t.status),
      at: t.at,
    })),
  ];
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast({ title: 'Unit link copied' });
    } catch {
      toast({
        title: 'Could not copy the link',
        description: 'Copy the address from your browser.',
        variant: 'destructive',
      });
    }
  };
  const show = (name: string) => (
    <button className={s.link} onClick={() => setTab(name)}>
      {copyText('common.viewAll')} <ArrowRight size={14} />
    </button>
  );
  return (
    <div className={s.workspace}>
      <PageHead
        parent={p}
        title={title}
        description={[p.address, p.city, p.state].filter(Boolean).join(', ')}
        status={<Status value={u.operationalStatus} />}
        actions={
          <>
            <button
              className={s.iconBtn}
              onClick={copy}
              title="Copy unit link"
              aria-label="Copy unit link"
            >
              <Copy size={16} />
            </button>
            <EditRecord record={u} propertyId={p.id} />
            {active ? (
              <Link className={s.primary} href={'/listings/' + active.id}>
                {copyText('common.viewListing')} <ArrowUpRight size={16} />
              </Link>
            ) : (
              u.operationalStatus === 'available' && (
                <Link className={s.primary} href={newListing + '?spaceId=' + u.id}>
                  <Plus size={16} />
                  {copyText('common.createListing')}
                </Link>
              )
            )}
          </>
        }
      />
      <Sections
        tab={tab}
        onChange={setTab}
        items={{
          Overview: (
            <>
              <div className={s.split}>
                <Gallery {...gallery} />
                <Panel
                  title={copyText('sections.unitDetails')}
                  icon={Building2}
                  action={
                    <Status
                      value={active ? 'active' : 'not_listed'}
                      text={active ? 'Live listing' : copyText('common.notListed')}
                    />
                  }
                >
                  <Facts
                    items={[
                      ['Unit name', u.name],
                      ['Type', label(u.category.spaceType)],
                      ['Floor area', u.size == null ? '—' : u.size + ' m²'],
                      ...(p.category === 'residential'
                        ? ([
                            ['Bedrooms', u.bedrooms],
                            ['Bathrooms', u.bathrooms],
                          ] as [string, number | null][])
                        : [['Capacity', u.capacity] as [string, number | null]]),
                      ['Listing type', active ? label(active.type) : '—'],
                      ['Reference', reference(u.id)],
                    ]}
                  />
                  {u.amenities.length > 0 && (
                    <div className={s.amenities}>
                      {u.amenities.map((a) => (
                        <span key={a}>
                          <Check size={14} />
                          {a}
                        </span>
                      ))}
                    </div>
                  )}
                </Panel>
              </div>
              <div className={s.pair}>
                <Pricing unit={u} open={() => setTab('Financials')} />
                <Tenancy unit={u} open={() => setTab('Tenancy')} />
              </div>
              <div className={s.pair}>
                <Panel title={copyText('navigation.maintenance')} icon={Wrench} action={show('Maintenance')}>
                  {open.length ? (
                    open.slice(0, 3).map((t) => (
                      <div className={s.row} key={t.id}>
                        <strong>{t.title}</strong>
                        <Status value={t.status} />
                      </div>
                    ))
                  ) : (
                    <Empty title={copyText('dashboard.noOpenRequests')} />
                  )}
                </Panel>
                <Panel title={copyText('workspace.recentActivity')} icon={Clock3} action={show('Activity')}>
                  <Activity items={events} limit={3} />
                </Panel>
              </div>
            </>
          ),
          Tenancy: (
            <div className={s.pair}>
              <Tenancy unit={u} full />
              <Panel title="Tenancy history" icon={KeyRound}>
                {u.agreements.length ? (
                  u.agreements.map((a) => (
                    <div key={a.id} className={s.row}>
                      <div className={s.grow}>
                        <strong>{a.tenant.fullName}</strong>
                        <small>
                          {date(a.startDate)} – {date(a.endDate)}
                        </small>
                      </div>
                      <Status value={a.status} />
                    </div>
                  ))
                ) : (
                  <Empty title="No agreements recorded" icon={FileText} />
                )}
              </Panel>
            </div>
          ),
          Financials: (
            <>
              <Pricing unit={u} />
              <Payments rows={u.payments} />
            </>
          ),
          Maintenance: (
            <Panel
              title={copyText('navigation.maintenanceRequests')}
              icon={Wrench}
              action={
                <Link className={s.link} href={root + '/maintenance'}>
                  Manage requests <ArrowUpRight size={15} />
                </Link>
              }
            >
              <p className={s.copy}>
                {count(open.length, 'open request')} ·{' '}
                <Link className={s.link} href={root + '/inspections'}>
                  {copyText('navigation.inspections')} <ArrowUpRight size={14} />
                </Link>
              </p>
              {u.tickets.length ? (
                u.tickets.map((t) => (
                  <div key={t.id} className={s.row}>
                    <div className={s.grow}>
                      <strong>{t.title}</strong>
                      <small>
                        {label(t.priority)} · {date(t.createdAt)}
                      </small>
                      {t.description && <p>{t.description}</p>}
                    </div>
                    <Status value={t.status} />
                  </div>
                ))
              ) : (
                <Empty title="No requests recorded" />
              )}
            </Panel>
          ),
          Documents: (
            <Panel
              title="Listing documents"
              icon={ReceiptText}
              action={
                <Link className={s.link} href={root + '/agreements'}>
                  {copyText('navigation.agreements')} <ArrowUpRight size={14} />
                </Link>
              }
            >
              {u.documents.length ? (
                u.documents.map((d) => (
                  <div key={d.id} className={s.row}>
                    <FileText size={18} />
                    <div className={s.grow}>
                      <strong>{d.name}</strong>
                      <small>
                        {label(d.type)} · {date(d.createdAt)} · {d.uploadedBy.fullName}
                      </small>
                    </div>
                    {d.href && (
                      <a className={s.link} href={d.href} download target="_blank" rel="noreferrer">
                        <Download size={15} />
                        {copyText('common.download')}
                      </a>
                    )}
                  </div>
                ))
              ) : (
                <Empty
                  title="No documents yet"
                  detail="Files linked to this unit’s listings appear here."
                  icon={FileText}
                />
              )}
            </Panel>
          ),
          Photos: <Gallery {...gallery} expanded />,
          Activity: (
            <Panel title={copyText('operations.unitActivity')}>
              <Activity items={events} />
            </Panel>
          ),
        }}
      />
    </div>
  );
}
