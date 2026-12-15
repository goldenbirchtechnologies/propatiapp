'use client';

import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Check,
  ChevronDown,
  FileText,
  Info,
  MapPin,
  UserCheck,
  Video,
  XCircle,
} from 'lucide-react';

import { PageHead, SearchBox, Empty, s } from '../_portfolio/Workspace';
import ui from '../_workspace.module.css';

type Listing = {
  id: string;
  title: string;
  address: string;
  area: string;
  state: string;
  createdAt: string;
  images: { url: string; isCover: boolean; sortOrder: number }[];
  verification: {
    id: string;
    l1Status: string;
    l2Status: string;
    l3Status: string;
    l4Status: string;
    overallStatus: string;
    adminNotes: string | null;
    frozenReason: string | null;
  } | null;
};

type Filter = 'all' | 'not_started' | 'in_progress' | 'verified' | 'action_required';
type Sort = 'recent' | 'oldest' | 'alphabetical' | 'progress';

const stages = [
  {
    key: 'l1Status',
    title: 'Property documents',
    detail: 'Title deed, survey plan, tax receipts and utility bills.',
    action: 'Upload Documents',
    href: 'step1/documents',
    icon: FileText,
  },
  {
    key: 'l2Status',
    title: 'Identity verification',
    detail: 'Match NIN or BVN with the property document owner.',
    action: 'Verify Identity',
    href: 'step2/identity',
    icon: UserCheck,
  },
  {
    key: 'l3Status',
    title: 'Live video verification',
    detail: 'Record a walkthrough at the property using its QR code.',
    action: 'Record Video',
    href: 'step3/video',
    icon: Video,
  },
  {
    key: 'l4Status',
    title: 'Physical inspection',
    detail: 'Schedule an inspection with a verified inspection agent.',
    action: 'Schedule Inspection',
    href: 'step4/inspection',
    icon: MapPin,
  },
] as const;

function completedStages(listing: Listing) {
  return stages.filter(
    (stage) =>
      listing.verification?.[stage.key as keyof NonNullable<Listing['verification']>] ===
      'approved',
  ).length;
}

function hasActionRequired(listing: Listing) {
  return (
    listing.verification?.overallStatus === 'frozen' ||
    listing.verification?.overallStatus === 'rejected' ||
    stages.some(
      (stage) =>
        listing.verification?.[stage.key as keyof NonNullable<Listing['verification']>] ===
        'rejected',
    )
  );
}

function getStageLabel(status: string | undefined, overallStatus: string) {
  if (status === 'approved') return 'Completed';
  if (status === 'rejected') return 'Rejected';
  if (overallStatus === 'frozen') return 'Blocked';
  if (overallStatus === 'in_progress') return 'Pending';
  return 'Not Started';
}

function getStatusLabel(status: string) {
  if (status === 'certified') return 'Verified';
  if (status === 'in_progress') return 'In Progress';
  if (status === 'rejected') return 'Action Required';
  if (status === 'frozen') return 'Blocked';
  return 'Not Started';
}

function statusClass(status: string) {
  if (status === 'approved' || status === 'certified')
    return 'border-primary/25 bg-primary/10 text-primary dark:text-[#63e6b2]';
  if (status === 'rejected' || status === 'frozen')
    return 'border-red-500/25 bg-red-500/10 text-red-700 dark:text-red-300';
  if (status === 'in_progress')
    return 'border-amber-500/25 bg-amber-500/10 text-amber-800 dark:text-amber-300';
  return 'border-border bg-muted/60 text-muted-foreground';
}

function stageHref(listingId: string, stageHref: string) {
  return `/dashboard/verification/${stageHref}?listingId=${encodeURIComponent(listingId)}`;
}

export default function LandlordPropertyVerificationClient({ listings }: { listings: Listing[] }) {
  const copyText = useTranslations();

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<Sort>('recent');
  const [expanded, setExpanded] = useState<string | null>(listings[0]?.id ?? null);

  const filters: [Filter, string][] = [
    ['all', 'All properties'],
    ['not_started', 'Not started'],
    ['in_progress', 'In progress'],
    ['verified', 'Verified'],
    ['action_required', 'Action required'],
  ];
  const matches = (listing: Listing, key: Filter) =>
    key === 'all' ||
    (key === 'action_required'
      ? hasActionRequired(listing)
      : (listing.verification?.overallStatus ?? 'not_started') ===
        (key === 'verified' ? 'certified' : key));
  const filteredListings = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return listings
      .filter((listing) => {
        const matchesQuery =
          !normalizedQuery ||
          `${listing.title} ${listing.address} ${listing.area} ${listing.state}`
            .toLowerCase()
            .includes(normalizedQuery);
        return matchesQuery && matches(listing, filter);
      })
      .sort((a, b) => {
        if (sort === 'alphabetical') return a.title.localeCompare(b.title);
        if (sort === 'oldest') return a.createdAt.localeCompare(b.createdAt);
        if (sort === 'progress') return completedStages(b) - completedStages(a);
        return b.createdAt.localeCompare(a.createdAt);
      });
  }, [filter, listings, query, sort]);

  return (
    <main className={s.workspace}>
      <PageHead
        title={copyText('navigation.propertyVerification')}
        description="Review progress and complete the remaining steps for each property."
        actions={
          <Link className={s.btn} href="/dashboard/verification/guide?type=property">
            <Info size={16} />
            Verification requirements
          </Link>
        }
      />
      <section className={s.panel} aria-label="Your properties">
        <div className={ui.toolbar}>
          <SearchBox
            query={query}
            setQuery={setQuery}
            placeholder={copyText('navigation.searchProperties')}
          />
          <label className={s.select}>
            <select
              aria-label={copyText('discovery.sortProperties')}
              value={sort}
              onChange={(e) => setSort(e.target.value as Sort)}
            >
              <option value="recent">Recently added</option>
              <option value="oldest">{copyText('workspace.oldestFirst')}</option>
              <option value="alphabetical">Alphabetical</option>
              <option value="progress">{copyText('workflow.progress')}</option>
            </select>
            <ChevronDown size={16} />
          </label>
        </div>
        <div role="group" aria-label={copyText('workflow.verification')} className={ui.filters}>
          {filters.map(([key, label]) => (
            <button key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>
              {label} <b>{listings.filter((l) => matches(l, key)).length}</b>
            </button>
          ))}
        </div>
        {!listings.length ? (
          <Empty
            icon={Building2}
            title="No properties to verify"
            detail="Add your first property to start verification."
            action={
              <Link href="/dashboard/landlord/properties/new" className={s.primary}>
                {copyText('common.addProperty')}
              </Link>
            }
          />
        ) : !filteredListings.length ? (
          <Empty
            title="No properties match these filters"
            action={
              <button
                className={s.btn}
                onClick={() => {
                  setQuery('');
                  setFilter('all');
                }}
              >
                {copyText('common.clearFilters')}
              </button>
            }
          />
        ) : (
          filteredListings.map((listing) => (
            <PropertyRow
              key={listing.id}
              listing={listing}
              expanded={expanded === listing.id}
              onToggle={() => setExpanded(expanded === listing.id ? null : listing.id)}
            />
          ))
        )}
      </section>
    </main>
  );
}

function PropertyRow({
  listing,
  expanded,
  onToggle,
}: {
  listing: Listing;
  expanded: boolean;
  onToggle: () => void;
}) {
  const verification = listing.verification;
  const overallStatus = verification?.overallStatus ?? 'not_started';
  const completed = completedStages(listing);
  const primaryStage =
    stages.find(
      (stage) =>
        verification?.[stage.key as keyof NonNullable<Listing['verification']>] !== 'approved',
    ) ?? null;
  const actionHref = primaryStage
    ? stageHref(listing.id, primaryStage.href)
    : `/dashboard/landlord/properties/${listing.id}`;
  const actionLabel = primaryStage
    ? completed === 0
      ? 'Start Verification'
      : 'Continue Verification'
    : 'Manage Property';

  return (
    <article className={ui.asset}>
      <button
        className={ui.property}
        onClick={onToggle}
        aria-expanded={expanded}
        aria-label={(expanded ? 'Collapse ' : 'Expand ') + listing.title}
      >
        {listing.images[0]?.url ? (
          <img className={ui.thumb} src={listing.images[0].url} alt="" />
        ) : (
          <span className={ui.thumb}>
            <Building2 size={20} />
          </span>
        )}
        <span className={s.grow}>
          <strong>{listing.title}</strong>
          <small>
            {[listing.area || listing.address, listing.state].filter(Boolean).join(', ')}
          </small>
        </span>
        <span
          className={
            'rounded-md border px-2 py-1 text-xs font-medium ' + statusClass(overallStatus)
          }
        >
          {getStatusLabel(overallStatus)}
        </span>
        <span className="w-36 text-xs">
          {completed} of 4 approved
          <span className={ui.track}>
            {stages.map((stage) => (
              <i key={stage.key} data-done={verification?.[stage.key] === 'approved'} />
            ))}
          </span>
        </span>
        <ChevronDown size={17} />
      </button>
      {expanded && (
        <div className="mb-4 rounded-xl bg-[var(--canvas)] px-4">
          <div className={s.row}>
            <h2 className={s.grow}>Verification stages</h2>
            {overallStatus !== 'frozen' && (
              <Link href={actionHref} className={s.primary}>
                {actionLabel}
                <ArrowRight size={15} />
              </Link>
            )}
          </div>
          {hasActionRequired(listing) && (
            <div className="mb-3 flex gap-2 text-sm text-[var(--danger)]">
              <XCircle className="shrink-0" size={16} />
              <p>
                {verification?.frozenReason ||
                  verification?.adminNotes ||
                  (overallStatus === 'frozen'
                    ? 'Verification is currently blocked.'
                    : 'Review the rejected stage and resubmit the requested information.')}
              </p>
            </div>
          )}
          <ol>
            {stages.map(({ key, title, detail, href, action, icon: Icon }, index) => {
              const status = verification?.[key],
                done = status === 'approved';
              return (
                <li key={key} className={ui.stage}>
                  <span className={ui.number} data-done={done}>
                    {done ? <Check size={16} /> : index + 1}
                  </span>
                  <div className={s.grow}>
                    <strong>{title}</strong>
                    <small>{detail}</small>
                  </div>
                  <span
                    className={
                      'rounded-md border px-2 py-1 text-xs ' +
                      statusClass(done || status === 'rejected' ? status : overallStatus)
                    }
                  >
                    {getStageLabel(status, overallStatus)}
                  </span>
                  {!done && overallStatus !== 'frozen' && (
                    <Link
                      href={stageHref(listing.id, href)}
                      className={s.link}
                      aria-label={action + ' for ' + listing.title}
                    >
                      <Icon size={15} />
                      {action}
                    </Link>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </article>
  );
}
