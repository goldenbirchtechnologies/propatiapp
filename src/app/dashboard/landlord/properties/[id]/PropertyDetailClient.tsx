'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  Check,
  ChevronRight,
  Ellipsis,
  Images,
  Layers,
  Megaphone,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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
} from '../../_portfolio/Workspace';
import { EditRecord, DeleteProperties } from '../../_portfolio/RecordActions';
import Gallery from '../../_portfolio/Gallery';
import type { PropertyView } from '../../_portfolio/property';
import {
  count,
  date,
  label,
  money,
  newListing,
  percent,
  period,
  propertyPath,
  reference,
  root,
  unitPath,
} from '../../_portfolio/model';

function Units({ property: p, limit }: { property: PropertyView; limit?: number }) {
  const copyText = useTranslations();

  const add = propertyPath(p.id) + '/units/new';
  return (
    <Panel
      title={`Units (${p.units.length})`}
      icon={Layers}
      action={
        <Link className={s.link} href={add}>
          <Plus size={15} />
          {copyText('common.addUnit')}
        </Link>
      }
    >
      {p.units.length ? (
        <div className={s.units}>
          <div className={s.unitLabels}>
            <span>{copyText('common.unit')}</span>
            <span>{copyText('common.status')}</span>
            <span>{copyText('workflow.photos')}</span>
            <span>{copyText('common.liveListings')}</span>
            <span />
          </div>
          {p.units.slice(0, limit).map((unit) => (
            <Link key={unit.id} className={s.unitRow} href={unitPath(p.id, unit.id)}>
              <div className={s.grow}>
                <strong>{unit.identifier}</strong>
                <small>{label(unit.type)}</small>
              </div>
              <Status value={unit.status} />
              <span>
                <Images size={15} />
                {count(unit.photos, 'photo')}
              </span>
              <span>{count(unit.live, 'live listing')}</span>
              <span className={s.link}>
                {copyText('common.manage')} <ChevronRight size={14} />
              </span>
            </Link>
          ))}
        </div>
      ) : (
        <Empty title="No units yet" icon={Layers} detail="Add the spaces you want to manage or list." />
      )}
    </Panel>
  );
}

export default function PropertyDetailClient({ property: p }: { property: PropertyView }) {
  const copyText = useTranslations();

  const [tab, setTab] = useState('Overview');
  const [remove, setRemove] = useState(false);
  const { units, occupied, available, live } = p.summary;
  const active = p.listings.filter((l) => l.status === 'active');
  const eligible = p.units.filter((u) => u.status === 'available' && !u.live);
  const add = propertyPath(p.id) + '/units/new';
  const listingAction =
    eligible.length === 1 ? (
      <Link className={s.primary} href={newListing + '?spaceId=' + eligible[0].id}>
        <Plus size={16} />
        {copyText('common.createListing')}
      </Link>
    ) : eligible.length > 1 ? (
      <DropdownMenu>
        <DropdownMenuTrigger className={s.primary}>
          <Plus size={16} />
          {copyText('common.createListing')}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="max-h-72">
          {eligible.map((u) => (
            <DropdownMenuItem key={u.id} asChild>
              <Link href={newListing + '?spaceId=' + u.id}>{copyText('common.unit')} {u.identifier}</Link>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    ) : (
      <Link className={s.primary} href={add}>
        <Plus size={16} />
        {copyText('common.addUnit')}
      </Link>
    );
  const events = [
    { title: 'Property registered', detail: p.name, at: p.createdAt },
    ...(p.updatedAt !== p.createdAt
      ? [{ title: 'Property updated', detail: p.name, at: p.updatedAt }]
      : []),
    ...p.units.map((u) => ({
      title: 'Unit added',
      detail: u.identifier,
      at: u.createdAt,
      href: unitPath(p.id, u.id),
    })),
    ...p.listings.map((l) => ({ title: 'Listing created', detail: l.title, at: l.createdAt })),
    ...p.payments.map((t) => ({
      title: label(t.type),
      detail: money(t.amount) + ' · ' + label(t.status),
      at: t.at,
    })),
  ];
  return (
    <div className={s.workspace}>
      <PageHead
        title={p.name}
        status={<Status value={p.onboardingStatus} />}
        description={[p.address, p.city, p.state].filter(Boolean).join(', ')}
        actions={
          <>
            <EditRecord record={p} />
            {listingAction}
            <DropdownMenu>
              <DropdownMenuTrigger className={s.iconBtn} aria-label="More property actions">
                <Ellipsis size={18} />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {eligible.length > 0 && (
                  <DropdownMenuItem asChild>
                    <Link href={add}>
                      <Plus />
                      {copyText('common.addUnit')}
                    </Link>
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem variant="destructive" onSelect={() => setRemove(true)}>
                  <Trash2 />
                  Delete property
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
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
                <Gallery propertyId={p.id} photos={p.photos} name={p.name} category={p.category} />
                <Panel
                  title="Property overview"
                  icon={Building2}
                  action={
                    <button className={s.link} onClick={() => setTab('Verification')}>
                      <ShieldCheck size={15} />
                      {label(p.verificationStatus)}
                    </button>
                  }
                >
                  {units > 0 ? (
                    <>
                      <div className={s.amount}>
                        {percent(occupied, units)}{' '}
                        <small>
                          occupied · {occupied} of {count(units, 'unit')}
                        </small>
                      </div>
                      <div className={s.meter}>
                        <span style={{ width: percent(occupied, units) }} />
                      </div>
                    </>
                  ) : (
                    <p className={s.copy}>Occupancy will appear after you add a unit.</p>
                  )}
                  <Facts
                    items={[
                      ['Property type', label(p.subtype || p.category)],
                      ['Available units', available],
                      ['Live listings', live],
                      ...(active.length === 1
                        ? [
                            [
                              active[0].listingType === 'sale' ? 'Asking price' : 'Advertised price',
                              money(active[0].price) + period(active[0].pricePeriod),
                            ] as [string, string],
                          ]
                        : []),
                      ['Reference', reference(p.id)],
                    ]}
                  />
                </Panel>
              </div>
              <Units property={p} limit={5} />
              {units > 5 && (
                <button className={s.link} onClick={() => setTab('Units')}>
                  {copyText('common.all')} {units} units <ArrowRight size={15} />
                </button>
              )}
              <div className={s.pair}>
                <Panel title={copyText('discovery.aboutThisProperty')}>
                  <p className={s.copy}>{p.description || 'No description added.'}</p>
                  <Facts
                    items={[
                      ['Category', label(p.category)],
                      ['Intended use', p.intendedUse || '—'],
                      ['Last updated', date(p.updatedAt)],
                    ]}
                  />
                </Panel>
                <Panel title={copyText('common.amenities')}>
                  {p.amenities.length ? (
                    <div className={s.amenities}>
                      {p.amenities.map((a) => (
                        <span key={a}>
                          <Check size={15} />
                          {a}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className={s.copy}>No amenities recorded.</p>
                  )}
                </Panel>
              </div>
            </>
          ),
          Units: <Units property={p} />,
          Listings: (
            <Panel title="Marketplace listings" icon={Megaphone} action={listingAction}>
              {p.listings.length ? (
                p.listings.map((l) => (
                  <div className={s.row} key={l.id}>
                    <div className={s.grow}>
                      <strong>{l.title}</strong>
                      <small>
                        {l.unit ? `Unit ${l.unit} · ` : ''}
                        {label(l.listingType)}
                      </small>
                    </div>
                    <strong>
                      {money(l.price)}
                      {period(l.pricePeriod)}
                    </strong>
                    <Status value={l.status} />
                    {l.status === 'active' && (
                      <Link className={s.link} href={'/listings/' + l.id}>
                        {copyText('common.view')} <ArrowUpRight size={14} />
                      </Link>
                    )}
                  </div>
                ))
              ) : (
                <Empty
                  icon={Megaphone}
                  title={copyText('operations.noListingsYet')}
                  detail="You can list available units on the marketplace."
                />
              )}
            </Panel>
          ),
          Financials: <Payments rows={p.payments} />,
          Verification: (
            <Panel
              title={copyText('navigation.verification')}
              icon={ShieldCheck}
              action={
                <Link className={s.link} href={root + '/verification'}>
                  {copyText('navigation.verificationCentre')} <ArrowUpRight size={14} />
                </Link>
              }
            >
              <Facts
                items={[
                  ['Registration', <Status key="reg" value={p.onboardingStatus} />],
                  ['Property verification', <Status key="status" value={p.verificationStatus} />],
                ]}
              />
              {p.listings.map((l) => (
                <details className={s.details} key={l.id}>
                  <summary>
                    {l.title} · {label(l.verification?.overallStatus || 'not_started')}
                  </summary>
                  {l.verification ? (
                    <Facts
                      items={Object.entries(l.verification)
                        .filter(([key]) => key !== 'overallStatus')
                        .map(([key, v]) => [`Layer ${key[1]}`, label(v)])}
                    />
                  ) : (
                    <p>Verification hasn’t started for this listing.</p>
                  )}
                </details>
              ))}
            </Panel>
          ),
          Activity: (
            <Panel title="Property activity">
              <Activity items={events} />
            </Panel>
          ),
        }}
      />
      {remove && <DeleteProperties detail records={[p]} onClose={() => setRemove(false)} />}
    </div>
  );
}
