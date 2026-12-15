'use client';

import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Activity, ArrowRight, CircleCheck, Clock3, FileText, Wrench } from 'lucide-react';
import { EmptyState, StatusPill, fieldClass, formatDate, secondaryButtonClass, titleCase } from './primitives';
import { buildingAddress } from '@/lib/building-workspace';
import type { BuildingDetailResponse } from './types';

export type BuildingData = BuildingDetailResponse['data'];
export function Panel({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return <section className="min-w-0 rounded-card border border-border bg-card"><div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4"><h2 className="text-base font-semibold">{title}</h2>{action}</div><div className="p-5">{children}</div></section>;
}
function Row({ label, value }: { label: string; value?: ReactNode }) {
  if (value === null || value === undefined || value === '') return null;
  return <div className="flex items-start justify-between gap-5 py-2.5 first:pt-0 last:pb-0"><dt className="text-sm text-muted-foreground">{label}</dt><dd className="max-w-[65%] break-words text-right text-sm font-medium">{value}</dd></div>;
}
export function BuildingInformation({ data, onEdit }: { data: BuildingData; onEdit: () => void }) {
  const copyText = useTranslations();

  const b = data.building;
  const facilities = [...new Set([...(b.facilities || []), ...(b.sharedAmenities || []), ...(b.security || []), ...(b.hasElevator ? ['Elevator'] : [])])];
  return <div className="space-y-5">
    <Panel title="Building information" action={data.permissions.canManage && <button className="text-sm font-medium text-primary hover:underline" onClick={onEdit}>{copyText('common.edit')}</button>}><dl className="divide-y divide-border"><Row label={copyText('common.reference')} value={b.reference} /><Row label={copyText('common.category')} value={titleCase(b.category)} /><Row label="Building type" value={b.configuration || titleCase(b.purpose)} /><Row label="Floors / blocks" value={`${b.floors} / ${b.blocks}`} /><Row label={copyText('workspace.condition')} value={titleCase(b.condition)} /><Row label="Registered units" value={data.metrics.totalUnits} /><Row label="Planned capacity" value={b.expectedUnits || null} /><Row label="Construction year" value={b.constructionYear} /></dl>{b.description && <p className="mt-4 border-t border-border pt-4 text-sm leading-6 text-muted-foreground">{b.description}</p>}</Panel>
    <Panel title={copyText('common.location')}><p className="text-sm leading-6">{buildingAddress(b) || 'No address recorded.'}</p><dl className="mt-4 divide-y divide-border"><Row label="Local government" value={b.lga} /><Row label={copyText('operations.postalCode')} value={b.postalCode} /><Row label="Landmark" value={b.landmark} /><Row label={copyText('common.estate')} value={b.estate?.title} />{b.coordinates?.latitude != null && b.coordinates?.longitude != null && <Row label="Coordinates" value={`${b.coordinates.latitude}, ${b.coordinates.longitude}`} />}</dl></Panel>
    <Panel title="Ownership & management"><dl className="divide-y divide-border"><Row label="Owner / landlord" value={b.ownerName} /><Row label={copyText('operations.assignedManager')} value={b.assignedManagerName} /><Row label="Management status" value={titleCase(b.managementStatus)} /><Row label="Managed since" value={b.managementStartDate ? formatDate(b.managementStartDate) : null} />{data.staff.filter((person) => b.responsibleStaff?.includes(person.user?.id || '')).map((person) => <Row key={person.id} label={titleCase(person.role)} value={person.user?.fullName} />)}</dl></Panel>
    {(facilities.length > 0 || b.parkingCapacity > 0 || Object.values(b.utilities || {}).some(Boolean)) && <Panel title="Facilities & utilities"><dl className="divide-y divide-border"><Row label={copyText('operations.parkingSpaces')} value={b.parkingCapacity || null} /><Row label="Water supply" value={b.utilities?.water} /><Row label={copyText('navigation.electricity')} value={b.utilities?.electricity} /><Row label="Waste collection" value={b.utilities?.waste} /></dl>{facilities.length > 0 && <ul className="mt-3 space-y-2">{facilities.map((item) => <li key={item} className="flex items-start gap-2 text-sm"><CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />{titleCase(item)}</li>)}</ul>}</Panel>}
  </div>;
}

export function BuildingActivity({ data, preview = false, onViewAll }: { data: BuildingData; preview?: boolean; onViewAll?: () => void }) {
  const copyText = useTranslations();

  const [query, setQuery] = useState('');
  const activity = data.building.activity.filter((event) => `${event.summary} ${event.actorName || ''}`.toLowerCase().includes(query.toLowerCase()));
  const events = preview ? activity.slice(0, 4) : activity;
  return <Panel title={copyText('workspace.recentActivity')} action={preview && <button onClick={onViewAll} className="text-sm font-medium text-primary hover:underline">View log</button>}>
    {!preview && <label className="mb-5 block"><span className="sr-only">Search activity</span><input className={fieldClass} placeholder="Search activity or person…" value={query} onChange={(e) => setQuery(e.target.value)} /></label>}
    {events.length ? <ol className="space-y-5">{events.map((event) => <li key={event.id} className="flex items-start gap-3"><span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground">{event.action.startsWith('document') ? <FileText className="h-4 w-4" /> : <Activity className="h-4 w-4" />}</span><div className="min-w-0"><p className="text-sm leading-6">{event.summary}</p><p className="mt-0.5 text-xs leading-5 text-muted-foreground">{event.actorName && `${event.actorName} · `}<time dateTime={event.createdAt}>{formatDate(event.createdAt, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</time></p></div></li>)}</ol> : <p className="py-5 text-sm text-muted-foreground">{query ? 'No activity matches this search.' : 'No activity has been recorded for this building yet.'}</p>}
    {!preview && data.building.activity.length >= 100 && <p className="mt-5 text-xs text-muted-foreground">Showing the latest 100 recorded events.</p>}
  </Panel>;
}

export function BuildingMaintenance({ data }: { data: BuildingData }) {
  const copyText = useTranslations();

  const [filter, setFilter] = useState('all');
  const tickets = data.building.maintenanceTickets;
  const completed = tickets.filter((ticket) => ['resolved', 'closed'].includes(ticket.status)).length;
  const working = tickets.filter((ticket) => ['assigned', 'in_progress'].includes(ticket.status)).length;
  const records = tickets.filter((ticket) => filter === 'all' || (filter === 'open' ? !['resolved', 'closed'].includes(ticket.status) : filter === 'completed' ? ['resolved', 'closed'].includes(ticket.status) : ['assigned', 'in_progress'].includes(ticket.status)));
  return <div className="space-y-5"><div className="grid gap-3 sm:grid-cols-3">{[{ id: 'open', label: 'Open requests', count: tickets.length - completed, Icon: Wrench }, { id: 'working', label: 'Assigned / in progress', count: working, Icon: Clock3 }, { id: 'completed', label: 'Completed requests', count: completed, Icon: CircleCheck }].map(({ id, label, count, Icon }) => <button key={id} onClick={() => setFilter(filter === id ? 'all' : id)} aria-pressed={filter === id} className={`flex items-center justify-between rounded-btn border p-4 text-left ${filter === id ? 'border-primary bg-primary/5' : 'border-border bg-card'}`}><span><span className="block text-sm text-muted-foreground">{label}</span><span className="mt-2 block text-2xl font-semibold tabular-nums">{count}</span></span><Icon className="h-5 w-5 text-primary" /></button>)}</div>
    <Panel title={copyText('navigation.maintenanceRequests')} action={<Link className="text-sm font-medium text-primary hover:underline" href="/dashboard/estate-manager/maintenance">Maintenance workspace <ArrowRight className="inline h-4 w-4" /></Link>}>
      <p className="mb-4 text-sm text-muted-foreground">{data.metrics.maintenanceUnits} units under maintenance · {data.metrics.openMaintenance} open requests. A request does not change a unit’s physical status.</p>
      {filter !== 'all' && <button className="mb-4 text-sm font-medium text-primary hover:underline" onClick={() => setFilter('all')}>Show all requests</button>}
      {!records.length ? <EmptyState compact icon={Wrench} title="No maintenance requests in this view" description="Requests linked to this building or its unit listings will appear here. Use the maintenance workspace to manage work and assignments." /> : <ul className="divide-y divide-border">{records.map((ticket) => <li key={ticket.id} className="flex flex-col justify-between gap-3 py-4 first:pt-0 sm:flex-row"><div className="min-w-0"><Link href={`/dashboard/estate-manager/maintenance/${ticket.id}`} className="text-sm font-semibold hover:text-primary hover:underline">{ticket.title}</Link><p className="mt-1 text-sm text-muted-foreground">{ticket.listing?.unit ? `Unit ${ticket.listing.unit.unitNumber}` : copyText('workspace.building')} · {titleCase(ticket.category)}</p><p className="mt-2 text-xs text-muted-foreground">{ticket.assignedToUser?.fullName ? `Assigned to ${ticket.assignedToUser.fullName} · ` : 'Unassigned · '}{formatDate(ticket.createdAt)}</p></div><div className="flex shrink-0 items-start gap-2"><StatusPill value={ticket.priority} tone={['urgent', 'high'].includes(ticket.priority) ? 'danger' : 'neutral'} /><StatusPill value={ticket.status} /></div></li>)}</ul>}
    </Panel>
    {data.building.inspections.length > 0 && <Panel title="Building inspections"><ul className="divide-y divide-border">{data.building.inspections.map((inspection) => <li key={inspection.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="text-sm font-medium">{inspection.title}</p><p className="mt-1 text-xs text-muted-foreground">{inspection.inspectorName}{inspection.scheduledFor && ` · ${formatDate(inspection.scheduledFor)}`}</p>{inspection.notes && <p className="mt-2 text-sm text-muted-foreground">{inspection.notes}</p>}</div><StatusPill value={inspection.status} /></li>)}</ul></Panel>}
  </div>;
}

export function BuildingFinancials({ data }: { data: BuildingData }) {
  if (!data.financials) return null;
  const finance = data.financials;
  const money = (amount: number, currency: string) => new Intl.NumberFormat('en-NG', { style: 'currency', currency, maximumFractionDigits: 2 }).format(amount);
  return <div className="space-y-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-base font-semibold">Rent & collections</h2><p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">Payments and rent schedules linked to this building’s individual unit listings. Shared estate payments are excluded because they cannot be attributed to a single building.</p></div><Link href="/dashboard/estate-manager/reports" className={secondaryButtonClass}>Estate reports <ArrowRight className="h-4 w-4" /></Link></div>
    {finance.totals.length ? finance.totals.map((total) => <section key={total.currency} aria-label={`${total.currency} financial summary`}><p className="mb-2 text-sm font-medium">{total.currency} · all recorded periods</p><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[{ label: 'Rent due to date', value: money(total.totalDue, total.currency), detail: 'Scheduled charges due today or earlier' }, { label: 'Rent collected', value: money(total.collected, total.currency), detail: 'Confirmed payments, including escrow' }, { label: 'Outstanding rent', value: money(total.outstanding, total.currency), detail: 'Unpaid scheduled charges due to date' }, { label: 'Collection performance', value: total.collectionRate === null ? '—' : `${total.collectionRate}%`, detail: 'Paid share of scheduled rent due' }].map((item) => <div key={item.label} className="rounded-btn border border-border bg-card p-4"><p className="text-sm text-muted-foreground">{item.label}</p><p className="mt-3 break-words text-xl font-semibold tabular-nums">{item.value}</p><p className="mt-2 text-xs leading-5 text-muted-foreground">{item.detail}</p></div>)}</div></section>) : <EmptyState compact icon={FileText} title="No building-level financial records yet" description="Rent schedules and confirmed payments will appear once agreements are linked to this building’s individual unit listings." />}
    <Panel title="Recent rent payments"><p className="mb-4 text-sm text-muted-foreground">{finance.agreementCount} linked agreements · {finance.scheduleCount} rent schedule entries</p>{!finance.transactions.length ? <p className="py-4 text-sm text-muted-foreground">No confirmed rent payments recorded for these units.</p> : <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr>{['Unit / reference', 'Payment date', 'Status', 'Received'].map((text) => <th key={text} className="border-b border-border px-3 py-3 text-xs font-medium text-muted-foreground">{text}</th>)}</tr></thead><tbody className="divide-y divide-border">{finance.transactions.map((transaction) => <tr key={transaction.id}><td className="px-3 py-4"><p className="font-medium">{transaction.unitNumber}</p>{transaction.reference && <p className="mt-1 text-xs text-muted-foreground">{transaction.reference}</p>}</td><td className="whitespace-nowrap px-3 py-4">{formatDate(transaction.paidAt || transaction.createdAt)}</td><td className="px-3 py-4"><StatusPill value={transaction.status} /></td><td className="whitespace-nowrap px-3 py-4 font-medium tabular-nums">{money(Number(transaction.amount) / 100, transaction.currency || 'NGN')}</td></tr>)}</tbody></table></div>}</Panel>
  </div>;
}
