'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Building2,
  CalendarClock,
  CalendarPlus,
  ChartNoAxesCombined,
  ChevronRight,
  FileSignature,
  Handshake,
  LayoutGrid,
  Mail,
  MessageCircle,
  Plus,
  ShieldCheck,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { PropertyArt, Skyline } from '@/components/agent/workspace/property-art';
import { SectionCard, StatusPill } from '@/components/agent/workspace/workspace-ui';
import type { PortfolioEstate } from '@/lib/agent-workspace';
import { agreementStatusPill, formatDate, naira, nairaCompact } from './agent-stitch';
import styles from '@/components/agent/workspace/agent.module.css';
import home from './dashboard.module.css';

export interface AgentDealRow {
  id: string;
  propertyTitle: string;
  coverImage: string | null;
  clientName: string;
  clientType: string;
  status: string;
  dealValue: number;
  rentPeriod: string | null;
  activityAt: string;
}

export interface AgentPipelineSegment {
  label: string;
  value: number;
  count: number;
}

export interface AgentScheduleItem {
  id: string;
  kind: string;
  listingTitle: string;
  scheduledAt: string;
}

type AssignedProperty = Pick<
  PortfolioEstate,
  'id' | 'name' | 'category' | 'area' | 'state' | 'coverImage' | 'unitCount' | 'vacantUnitCount'
>;

interface AgentDashboardClientProps {
  userName: string;
  agentTier: string;
  agentApproved: boolean;
  agentAreas: string[];
  managedProperties: number;
  properties: AssignedProperty[];
  totalUnits: number;
  occupiedUnits: number;
  vacantUnits: number;
  occupancyRate: number;
  activeDeals: number;
  pendingCommissionAmount: number;
  pendingCommissionCount: number;
  monthEarnings: number;
  previousMonthEarnings: number;
  pipelineSegments: AgentPipelineSegment[];
  recentDeals: AgentDealRow[];
  totalDeals: number;
  schedule: AgentScheduleItem[];
  enquiryCount: number;
  clientCount: number;
  pendingInvites: number;
  activeMarketingListings: number;
  newLeads: number;
  upcomingViewings: number;
  today: string;
}

const base = '/dashboard/agent';
const filters = [
  { label: 'All statuses', statuses: [] },
  { label: 'Under review', statuses: ['pending_landlord', 'pending_tenant', 'draft'] },
  { label: 'Awaiting payment', statuses: ['landlord_signed', 'tenant_signed'] },
  { label: 'Signed or closed', statuses: ['fully_signed', 'terminated', 'expired'] },
];

function RecentAgreements({ deals, total }: { deals: AgentDealRow[]; total: number }) {
  const [filter, setFilter] = useState(0);
  const visible = deals.filter((deal) => !filter || filters[filter].statuses.includes(deal.status));
  return (
    <section className={styles.panel}>
      <header className={styles.sectionTitle}>
        <h2>Recent agreements</h2>
        {total > 0 && (
          <select
            className={styles.select}
            value={filter}
            aria-label="Filter recent agreements"
            onChange={(event) => setFilter(Number(event.target.value))}
          >
            {filters.map(({ label }, index) => (
              <option key={label} value={index}>
                {label}
              </option>
            ))}
          </select>
        )}
      </header>
      {visible.length ? (
        <ul className={home.rows}>
          {visible.map((deal) => (
            <li key={deal.id}>
              <Link className={home.deal} href={`${base}/agreements/${deal.id}`}>
                <span className={styles.identity}>
                  <PropertyArt
                    src={deal.coverImage}
                    name={deal.propertyTitle}
                    className={styles.thumb}
                  />
                  <span>
                    <strong>{deal.propertyTitle}</strong>
                    <small>
                      {deal.clientName} · {deal.clientType}
                    </small>
                  </span>
                </span>
                <StatusPill tone={deal.status === 'fully_signed' ? 'success' : 'neutral'}>
                  {agreementStatusPill(deal.status).label}
                </StatusPill>
                <span>
                  <strong>
                    {naira(deal.dealValue)}
                    {deal.rentPeriod && ' / ' + deal.rentPeriod}
                  </strong>
                  <small>{formatDate(deal.activityAt)}</small>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className={styles.empty}>
          <FileSignature size={26} />
          <strong>{total ? 'No recent agreements match' : 'No agreements yet'}</strong>
          {total ? (
            <button className={styles.jump} onClick={() => setFilter(0)}>
              Clear filter
            </button>
          ) : (
            <Link href={base + '/agreements/new'} className={styles.jump}>
              Create an agreement <ArrowRight size={14} />
            </Link>
          )}
        </div>
      )}
      <footer className={styles.panelFoot}>
        <span>
          {visible.length} of {total} agreements
        </span>
        <Link className={styles.jump} href={base + '/agreements'}>
          All agreements <ArrowRight size={14} />
        </Link>
      </footer>
    </section>
  );
}

function PropertyPreview({ properties }: { properties: AssignedProperty[] }) {
  return (
    <section className={styles.panel}>
      <header className={styles.sectionTitle}>
        <h2>Assigned properties</h2>
        <Link href={base + '/properties'} className={styles.jump}>
          View all <ArrowRight size={15} />
        </Link>
      </header>
      {properties.length ? (
        <ul className={home.rows}>
          {properties.map((property) => (
            <li key={property.id}>
              <Link href={`${base}/properties/${property.id}/overview`} className={home.property}>
                <span className={styles.identity}>
                  <PropertyArt
                    className={styles.thumb}
                    name={property.name}
                    category={property.category}
                    src={property.coverImage}
                  />
                  <span>
                    <strong>{property.name}</strong>
                    <small className="capitalize">
                      {[
                        property.category.replaceAll('_', ' '),
                        [property.area, property.state].filter(Boolean).join(', '),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </small>
                  </span>
                </span>
                <span>
                  {property.unitCount} {property.unitCount === 1 ? 'unit' : 'units'}
                </span>
                <span>{property.vacantUnitCount} vacant</span>
                <ChevronRight size={17} />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className={styles.empty}>
          <Building2 size={26} />
          <strong>No assignments yet</strong>
          <p>When you accept a property invitation, its units and mandate will appear here.</p>
          <Link href={base + '/invites'} className={styles.jump}>
            View invitations <ArrowRight size={14} />
          </Link>
        </div>
      )}
    </section>
  );
}

function Schedule({ items, today }: { items: AgentScheduleItem[]; today: string }) {
  const zone = { timeZone: 'Africa/Lagos' };
  const date = new Date(today);
  return (
    <section className={`${styles.panel} ${home.schedule}`}>
      <header className={styles.sectionTitle}>
        <h2>Upcoming visits</h2>
        <Link href={base + '/schedule'} className={styles.jump}>
          Calendar <ArrowUpRight size={15} />
        </Link>
      </header>
      {items.length ? (
        <ul className={home.rows}>
          {items.map((item) => {
            const when = new Date(item.scheduledAt);
            return (
              <li key={item.id}>
                <Link className={styles.identity} href={base + '/schedule'}>
                  <time className={home.date} dateTime={item.scheduledAt}>
                    {when.toLocaleDateString('en-GB', { ...zone, month: 'short' })}
                    <strong>{when.toLocaleDateString('en-GB', { ...zone, day: 'numeric' })}</strong>
                  </time>
                  <span>
                    <strong>{item.listingTitle}</strong>
                    <small>
                      {item.kind} ·{' '}
                      {when.toLocaleTimeString('en-GB', { ...zone, hour: '2-digit', minute: '2-digit' })}{' '}
                      WAT
                    </small>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className={styles.empty}>
          <time className={home.date} dateTime={today}>
            {date.toLocaleDateString('en-GB', { ...zone, month: 'short' })}
            <strong>{date.toLocaleDateString('en-GB', { ...zone, day: 'numeric' })}</strong>
          </time>
          <strong>No upcoming visits</strong>
          <p>Scheduled viewings and site inspections will appear here.</p>
          <Link className={styles.jump} href={base + '/schedule?new=inspection'}>
            <Plus size={15} />
            Schedule inspection
          </Link>
        </div>
      )}
    </section>
  );
}

export default function AgentDashboardClient({
  userName,
  agentTier,
  agentApproved,
  agentAreas,
  managedProperties,
  properties,
  totalUnits,
  occupiedUnits,
  vacantUnits,
  occupancyRate,
  activeDeals,
  pendingCommissionAmount,
  pendingCommissionCount,
  monthEarnings,
  previousMonthEarnings,
  pipelineSegments,
  recentDeals,
  totalDeals,
  schedule,
  enquiryCount,
  clientCount,
  pendingInvites,
  activeMarketingListings,
  newLeads,
  upcomingViewings,
  today,
}: AgentDashboardClientProps) {
  const tier =
    agentTier === 'senior' ? 'Senior' : agentTier === 'probation' ? 'Probationary' : 'Standard';
  const pipeline = pipelineSegments.reduce((sum, item) => sum + item.value, 0);
  const change = previousMonthEarnings > 0 ? (monthEarnings / previousMonthEarnings - 1) * 100 : null;
  const metrics = [
    {
      label: 'Published listings',
      value: activeMarketingListings,
      route: '/listings',
      icon: LayoutGrid,
    },
    { label: 'Leads this month', value: newLeads, route: '/leads', icon: UserPlus },
    { label: 'Upcoming viewings', value: upcomingViewings, route: '/schedule', icon: CalendarClock },
    { label: 'Active deals', value: activeDeals, route: '/deals', icon: Handshake },
  ];

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <h1>Welcome back, {userName.trim().split(' ')[0]}</h1>
          <div className={styles.meta}>
            <Link href={base + '/verifications'}>
              {agentApproved ? <BadgeCheck size={16} /> : <ShieldCheck size={16} />}
              {agentApproved ? `Verified ${tier.toLowerCase()} agent` : 'Approval pending'}
            </Link>
            {agentAreas.length > 0 && <span>{agentAreas.join(', ')}</span>}
          </div>
        </div>
        <div className={styles.actions}>
          <Link className={styles.secondary} href={base + '/schedule?new=inspection'}>
            <CalendarPlus size={16} />
            Schedule inspection
          </Link>
          <Link className={styles.primary} href={base + '/agreements/new'}>
            <Plus size={17} />
            New agreement
          </Link>
        </div>
      </header>

      <div className={styles.columns}>
        <Link href={base + '/properties'} className={home.portfolio}>
          <Skyline />
          <div>
            <span className={home.kicker}>
              <Building2 size={17} />
              Property portfolio <ArrowUpRight size={16} />
            </span>
            <div className={home.counts}>
              <strong>{managedProperties}</strong> {managedProperties === 1 ? 'property' : 'properties'}
              <i aria-hidden />
              <strong>{totalUnits}</strong> {totalUnits === 1 ? 'unit' : 'units'}
            </div>
            <div
              className={home.meter}
              role="meter"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={occupancyRate}
              aria-label="Occupancy"
            >
              <span style={{ width: occupancyRate + '%' }} />
            </div>
            <p>
              {occupiedUnits} occupied · {vacantUnits} vacant
            </p>
          </div>
        </Link>
        <section className={`${styles.panel} ${home.earnings}`}>
          <header className={styles.sectionTitle}>
            <h2>
              <Wallet size={18} />
              Commissions
            </h2>
            <Link href={base + '/commissions'} className={styles.jump}>
              Details <ArrowUpRight size={15} />
            </Link>
          </header>
          <div>
            <small>Cleared this month</small>
            <div className={styles.title}>
              <strong title={naira(monthEarnings)}>{nairaCompact(monthEarnings)}</strong>
              {change !== null && (
                <small>
                  {change >= 0 ? '+' : ''}
                  {change.toFixed(1)}% vs last month
                </small>
              )}
            </div>
          </div>
          <footer className={styles.panelFoot}>
            <span>Pending release ({pendingCommissionCount})</span>
            <b title={naira(pendingCommissionAmount)}>{nairaCompact(pendingCommissionAmount)}</b>
          </footer>
        </section>
      </div>

      <section aria-label="Business activity" className={`${styles.panel} ${home.metrics}`}>
        {metrics.map(({ label, value, route, icon: Icon }) => (
          <Link key={route} href={base + route}>
            <span>
              <Icon size={20} />
            </span>
            <div>
              {label}
              <strong>{value}</strong>
            </div>
            <ChevronRight size={15} />
          </Link>
        ))}
      </section>

      <div className={styles.columns}>
        <PropertyPreview properties={properties} />
        <Schedule items={schedule} today={today} />
        <RecentAgreements deals={recentDeals} total={totalDeals} />
        <SectionCard
          title="Deal pipeline"
          action={
            <Link className={styles.jump} href={base + '/deals'}>
              All deals <ArrowUpRight size={15} />
            </Link>
          }
        >
          {pipelineSegments.length > 0 ? (
            <>
              <strong className="text-xl tracking-tight">{nairaCompact(pipeline)}</strong>
              {pipeline > 0 && (
                <div className={home.chart} aria-hidden>
                  {pipelineSegments.map((segment) => (
                    <span
                      key={segment.label}
                      style={{ width: `${(segment.value / pipeline) * 100}%` }}
                    />
                  ))}
                </div>
              )}
              {pipelineSegments.map((segment) => (
                <div key={segment.label} className={styles.line}>
                  <span>
                    {segment.label} ({segment.count})
                  </span>
                  <span>{nairaCompact(segment.value)}</span>
                </div>
              ))}
            </>
          ) : (
            <div className={styles.empty}>
              <ChartNoAxesCombined size={26} />
              <p>Active agreements will show here by deal type and value.</p>
            </div>
          )}
        </SectionCard>
      </div>
      <div className={home.shortcuts}>
        <Link href={base + '/messages'}>
          <MessageCircle size={16} />
          Enquiries <b>{enquiryCount}</b>
        </Link>
        <Link href={base + '/clients'}>
          <Users size={16} />
          Clients <b>{clientCount}</b>
        </Link>
        <Link href={base + '/invites'}>
          <Mail size={16} />
          Invitations <b>{pendingInvites}</b>
        </Link>
        <Link href={base + '/verifications'}>
          <ShieldCheck size={16} />
          Verification & compliance <ArrowUpRight size={14} />
        </Link>
      </div>
    </div>
  );
}
