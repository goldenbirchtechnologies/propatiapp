'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  Building2,
  CalendarDays,
  ChevronDown,
  Clock,
  Download,
  Eye,
  EyeOff,
  FileText,
  FileWarning,
  Image as ImageIcon,
  Loader2,
  MapPin,
  Megaphone,
  MessageSquare,
  PauseCircle,
  Plus,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Tag,
  UserRoundCheck,
  X,
  XCircle,
} from 'lucide-react';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { EmptyState } from '@/components/ui/empty-state';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import type { AgentAttentionItem, AgentListingState, AgentListingWorkspaceRow } from '@/lib/agent-listing-workspace';

type ListingTab = 'all' | 'active' | 'drafts' | 'pending' | 'unavailable';
type ListingAction = 'pause' | 'unpublish' | 'close';

const ALL = 'all';
const CARD = 'rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950';
const SELECT = 'h-10 rounded-lg border border-zinc-200 bg-white px-3 pr-8 text-sm text-zinc-700 outline-none transition-colors focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200';

const TAB_LABELS: Record<ListingTab, string> = {
  all: 'All properties',
  active: 'Active',
  drafts: 'Drafts',
  pending: 'Pending review',
  unavailable: 'Unavailable',
};

const STATUS_META: Record<AgentListingState, { label: string; className: string; dotClassName: string }> = {
  live: {
    label: 'Live',
    className: 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300',
    dotClassName: 'bg-emerald-500',
  },
  draft: {
    label: 'Draft',
    className: 'border-zinc-200 bg-zinc-100 text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300',
    dotClassName: 'bg-zinc-400',
  },
  pending_review: {
    label: 'Pending review',
    className: 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300',
    dotClassName: 'bg-amber-500',
  },
  paused: {
    label: 'Paused',
    className: 'border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300',
    dotClassName: 'bg-zinc-400',
  },
  unavailable: {
    label: 'Unavailable',
    className: 'border-red-200 bg-red-50 text-red-700 dark:border-red-500/25 dark:bg-red-500/10 dark:text-red-300',
    dotClassName: 'bg-red-500',
  },
  expired: {
    label: 'Expired',
    className: 'border-red-200 bg-red-50 text-red-700 dark:border-red-500/25 dark:bg-red-500/10 dark:text-red-300',
    dotClassName: 'bg-red-500',
  },
  not_listed: {
    label: 'Not advertised',
    className: 'border-zinc-200 bg-white text-zinc-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-400',
    dotClassName: 'bg-zinc-300',
  },
};

const DIALOG_COPY: Record<ListingAction, { title: string; description: string; action: string }> = {
  pause: {
    title: 'Pause this listing?',
    description: 'The property will remain assigned to you, but the advert will no longer be visible on the marketplace.',
    action: 'Pause listing',
  },
  unpublish: {
    title: 'Unpublish this listing?',
    description: 'The marketplace advert will be withdrawn. The landlord-owned property record and your assignment are not changed.',
    action: 'Unpublish listing',
  },
  close: {
    title: 'Close this listing?',
    description: 'This ends the advert and marks it unavailable. You can still open the property workspace to review its history.',
    action: 'Close listing',
  },
};

function naira(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return 'Price not set';
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    maximumFractionDigits: 0,
  }).format(value);
}

function humanise(value: string | null | undefined): string {
  if (!value) return 'Not provided';
  return value.replaceAll('_', ' ').replace(/\b\w/g, (character) => character.toUpperCase());
}

function primaryAction(row: AgentListingWorkspaceRow): string {
  if (row.listingStatus === 'pending_review') return 'Review';
  if (row.listingStatus === 'draft') return 'Complete';
  return 'Manage';
}

function filterByTab(row: AgentListingWorkspaceRow, tab: ListingTab): boolean {
  if (tab === 'all') return true;
  if (tab === 'active') return row.listingStatus === 'live';
  if (tab === 'drafts') return row.listingStatus === 'draft';
  if (tab === 'pending') return row.listingStatus === 'pending_review';
  return ['paused', 'unavailable', 'expired'].includes(row.listingStatus);
}

function VerificationBadge({ status }: { status: string }) {
  const normalized = status.toLowerCase();
  const verified = ['verified', 'inspected', 'certified', 'approved'].includes(normalized);
  const warning = ['pending', 'submitted', 'basic', 'draft', 'not_started', 'documents_required'].includes(normalized);
  const Icon = verified ? BadgeCheck : warning ? Clock : FileWarning;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium',
        verified
          ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300'
          : warning
            ? 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300'
            : 'border-red-200 bg-red-50 text-red-700 dark:border-red-500/25 dark:bg-red-500/10 dark:text-red-300'
      )}
    >
      <Icon className="h-3.5 w-3.5" />
      {verified ? 'Verified' : humanise(status)}
    </span>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <label className="min-w-0">
      <span className="sr-only">{label}</span>
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={cn(SELECT, 'w-full min-w-[132px]')}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function StatCard({
  label,
  value,
  description,
  action,
  icon: Icon,
  tone,
  onClick,
}: {
  label: string;
  value: number;
  description: string;
  action: string;
  icon: React.ElementType;
  tone: 'emerald' | 'amber' | 'red';
  onClick: () => void;
}) {
  const iconTone = {
    emerald: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300',
    amber: 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300',
    red: 'bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300',
  }[tone];

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        CARD,
        'group flex min-h-[142px] flex-col p-4 text-left transition-colors hover:border-emerald-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 dark:hover:border-emerald-500/40',
      )}
    >
      <div className="flex items-start gap-3">
        <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', iconTone)}>
          <Icon className="h-5 w-5" />
        </span>
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-zinc-900 dark:text-white">{label}</span>
          <span className="mt-0.5 block text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">{value}</span>
        </span>
      </div>
      <span className="mt-2 text-xs leading-5 text-zinc-500 dark:text-zinc-400">{description}</span>
      <span className="mt-auto flex items-center gap-1 pt-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
        {action}
        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
      </span>
    </button>
  );
}

function RowActionMenu({
  row,
  onConfirmAction,
}: {
  row: AgentListingWorkspaceRow;
  onConfirmAction: (row: AgentListingWorkspaceRow, action: ListingAction) => void;
}) {
  const workspace = row.estateId;
  const leadHref = `/dashboard/agent/properties/${workspace}/leads`;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 text-xs font-semibold text-zinc-800 transition-colors hover:border-emerald-500 hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/35 dark:border-emerald-500/30 dark:bg-zinc-950 dark:text-zinc-100 dark:hover:bg-emerald-500/10"
          aria-label={`${primaryAction(row)} ${row.title}`}
        >
          {primaryAction(row)}
          <ChevronDown className="h-3.5 w-3.5" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel>{row.title}</DropdownMenuLabel>
        <DropdownMenuItem asChild>
          <Link href={`/dashboard/agent/properties/${workspace}/overview`}>
            <Eye className="h-4 w-4" /> View property details
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href={`/dashboard/agent/properties/${workspace}/mandate`}>
            <ShieldCheck className="h-4 w-4" /> View assignment or mandate
          </Link>
        </DropdownMenuItem>

        <DropdownMenuSeparator />
        {row.canEditListing && row.marketingListingId && (
          <DropdownMenuItem asChild>
            <Link href={`/dashboard/agent/properties/${workspace}/listings`}>
              <Tag className="h-4 w-4" /> Edit listing
            </Link>
          </DropdownMenuItem>
        )}
        {row.canManageMedia && (
          <DropdownMenuItem asChild>
            <Link href={`/dashboard/agent/properties/${workspace}/documents`}>
              <ImageIcon className="h-4 w-4" /> Manage photos and media
            </Link>
          </DropdownMenuItem>
        )}
        {row.canEditListing && row.marketingListingId && (
          <DropdownMenuItem asChild>
            <Link href={`/dashboard/agent/properties/${workspace}/units`}>
              <Tag className="h-4 w-4" /> Update pricing
            </Link>
          </DropdownMenuItem>
        )}
        {row.canManageAvailability && (
          <DropdownMenuItem asChild>
            <Link href={`/dashboard/agent/properties/${workspace}/units`}>
              <CalendarDays className="h-4 w-4" /> Manage availability
            </Link>
          </DropdownMenuItem>
        )}
        {row.canViewInquiries && (
          <DropdownMenuItem asChild>
            <Link href={leadHref}>
              <MessageSquare className="h-4 w-4" /> View inquiries
            </Link>
          </DropdownMenuItem>
        )}
        {row.canManageInspections && (
          <DropdownMenuItem asChild>
            <Link href={`/dashboard/agent/properties/${workspace}/inspections`}>
              <UserRoundCheck className="h-4 w-4" /> Manage inspection requests
            </Link>
          </DropdownMenuItem>
        )}
        {row.canViewDocuments && (
          <DropdownMenuItem asChild>
            <Link href={`/dashboard/agent/properties/${workspace}/documents`}>
              <FileText className="h-4 w-4" /> View verification documents
            </Link>
          </DropdownMenuItem>
        )}
        {row.canCreateListing && !row.marketingListingId && row.sourceListingId && (
          <DropdownMenuItem asChild>
            <Link href={`/dashboard/agent/listings/new?sourceListingId=${encodeURIComponent(row.sourceListingId)}`}>
              <Plus className="h-4 w-4" /> Create marketplace listing
            </Link>
          </DropdownMenuItem>
        )}

        {row.marketingListingId && row.canPublishListing && row.listingStatus === 'live' && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => onConfirmAction(row, 'pause')}>
              <PauseCircle className="h-4 w-4" /> Pause listing
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onConfirmAction(row, 'unpublish')}>
              <EyeOff className="h-4 w-4" /> Unpublish listing
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onSelect={() => onConfirmAction(row, 'close')}>
              <XCircle className="h-4 w-4" /> Close listing
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export default function AgentListingsWorkspace({
  initialRows,
  attentionItems,
  agentName,
}: {
  initialRows: AgentListingWorkspaceRow[];
  attentionItems: AgentAttentionItem[];
  agentName: string;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [rows, setRows] = useState(initialRows);
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<ListingTab>('all');
  const [propertyType, setPropertyType] = useState(ALL);
  const [assignmentType, setAssignmentType] = useState(ALL);
  const [verification, setVerification] = useState(ALL);
  const [listingStatus, setListingStatus] = useState(ALL);
  const [stateFilter, setStateFilter] = useState(ALL);
  const [inquiryFilter, setInquiryFilter] = useState(ALL);
  const [sort, setSort] = useState('recent');
  const [moreOpen, setMoreOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [showAllAttention, setShowAllAttention] = useState(false);
  const [confirmAction, setConfirmAction] = useState<{ row: AgentListingWorkspaceRow; action: ListingAction } | null>(null);
  const [busyRowId, setBusyRowId] = useState<string | null>(null);

  useEffect(() => {
    setRows(initialRows);
  }, [initialRows]);

  const options = useMemo(() => ({
    propertyTypes: Array.from(new Set(rows.map((row) => row.propertyType).filter(Boolean))).sort(),
    states: Array.from(new Set(rows.map((row) => row.state).filter(Boolean))).sort(),
  }), [rows]);

  const tabCounts = useMemo(() => ({
    all: rows.length,
    active: rows.filter((row) => row.listingStatus === 'live').length,
    drafts: rows.filter((row) => row.listingStatus === 'draft').length,
    pending: rows.filter((row) => row.listingStatus === 'pending_review').length,
    unavailable: rows.filter((row) => ['paused', 'unavailable', 'expired'].includes(row.listingStatus)).length,
  }), [rows]);

  const stats = useMemo(() => ({
    assigned: rows.length,
    live: rows.filter((row) => row.listingStatus === 'live').length,
    pending: rows.filter((row) => row.listingStatus === 'pending_review').length,
    attention: attentionItems.length,
  }), [rows, attentionItems.length]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const matching = rows.filter((row) => {
      if (!filterByTab(row, tab)) return false;
      if (propertyType !== ALL && row.propertyType !== propertyType) return false;
      if (assignmentType !== ALL && row.assignmentType !== assignmentType) return false;
      if (verification !== ALL && row.verificationStatus !== verification) return false;
      if (listingStatus !== ALL && row.listingStatus !== listingStatus) return false;
      if (stateFilter !== ALL && row.state !== stateFilter) return false;
      if (inquiryFilter === 'with' && row.inquiryCount === 0) return false;
      if (inquiryFilter === 'without' && row.inquiryCount > 0) return false;
      if (!needle) return true;
      return [
        row.title,
        row.address,
        row.area,
        row.state,
        row.ownerName,
        row.ownerEmail,
        row.sourceListingId,
        row.marketingListingId,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(needle);
    });

    return matching.sort((left, right) => {
      if (sort === 'price_asc') return left.price - right.price;
      if (sort === 'price_desc') return right.price - left.price;
      if (sort === 'inquiries') return right.inquiryCount - left.inquiryCount;
      if (sort === 'name') return left.title.localeCompare(right.title);
      return new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime();
    });
  }, [
    rows,
    query,
    tab,
    propertyType,
    assignmentType,
    verification,
    listingStatus,
    stateFilter,
    inquiryFilter,
    sort,
  ]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / perPage));
  const currentPage = Math.min(page, pageCount);
  const visibleRows = filtered.slice((currentPage - 1) * perPage, currentPage * perPage);
  const hasFilters = Boolean(query.trim())
    || tab !== 'all'
    || propertyType !== ALL
    || assignmentType !== ALL
    || verification !== ALL
    || listingStatus !== ALL
    || stateFilter !== ALL
    || inquiryFilter !== ALL
    || sort !== 'recent';
  const hasDataFilters = Boolean(query.trim())
    || propertyType !== ALL
    || assignmentType !== ALL
    || verification !== ALL
    || listingStatus !== ALL
    || stateFilter !== ALL
    || inquiryFilter !== ALL;
  const attentionToShow = showAllAttention ? attentionItems : attentionItems.slice(0, 2);

  const resetPage = () => setPage(1);
  const clearFilters = () => {
    setQuery('');
    setTab('all');
    setPropertyType(ALL);
    setAssignmentType(ALL);
    setVerification(ALL);
    setListingStatus(ALL);
    setStateFilter(ALL);
    setInquiryFilter(ALL);
    setSort('recent');
    setPage(1);
  };

  const exportListings = () => {
    const exportRows = [
      ['Property', 'Address', 'Owner', 'Assignment', 'Listing status', 'Price', 'Period', 'Inquiries', 'Verification', 'Workspace'],
      ...filtered.map((row) => [
        row.title,
        row.address,
        row.ownerName || row.ownerEmail || '',
        row.assignmentType === 'direct' ? 'Direct mandate' : 'Co-brokered',
        STATUS_META[row.listingStatus].label,
        String(row.price),
        row.pricePeriod || '',
        String(row.inquiryCount),
        row.verificationStatus,
        row.workspaceHref,
      ]),
    ];
    const csv = exportRows
      .map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(','))
      .join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `agent-listings-${new Date().toISOString().slice(0, 10)}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const updateListingStatus = async () => {
    if (!confirmAction?.row.marketingListingId) return;
    const { row, action } = confirmAction;
    setBusyRowId(row.id);
    try {
      const response = await fetch(`/api/dashboard/agent/marketing-listings/${row.marketingListingId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || 'The listing could not be updated.');

      const nextState: AgentListingState = action === 'pause' ? 'paused' : 'unavailable';
      setRows((current) => current.map((item) => item.id === row.id
        ? {
            ...item,
            listingStatus: nextState,
            marketingStatus: action === 'close' ? 'closed' : action === 'pause' ? 'paused' : 'withdrawn',
            updatedAt: new Date().toISOString(),
          }
        : item));
      setConfirmAction(null);
      toast({
        title: action === 'pause' ? 'Listing paused' : action === 'unpublish' ? 'Listing unpublished' : 'Listing closed',
        description: `${row.title} was updated successfully.`,
      });
      router.refresh();
    } catch (error) {
      toast({
        title: 'Listing update failed',
        description: error instanceof Error ? error.message : 'Try again in a moment.',
        variant: 'destructive',
      });
    } finally {
      setBusyRowId(null);
    }
  };

  const getEmptyContent = () => {
    if (rows.length === 0) {
      return {
        icon: Building2,
        title: 'No assigned properties',
        description: 'Properties appear here after a landlord assigns them to you. You can review invitations from the assignments page.',
        action: <Button asChild variant="outline"><Link href="/dashboard/agent/invites">View assignments</Link></Button>,
      };
    }
    if (hasDataFilters) {
      return {
        icon: Search,
        title: 'No matching listings',
        description: 'No property or advert matches this search and filter combination.',
        action: <Button variant="outline" onClick={clearFilters}>Clear filters</Button>,
      };
    }
    if (tab === 'active') {
      return {
        icon: Megaphone,
        title: 'No active listings',
        description: 'Publish a marketplace advert from an assigned property to make it visible to tenants and buyers.',
        action: <Button asChild><Link href="/dashboard/agent/listings/new"><Plus className="mr-2 h-4 w-4" />Create listing</Link></Button>,
      };
    }
    if (tab === 'pending') {
      return {
        icon: Clock,
        title: 'No listings pending review',
        description: 'Submitted adverts will appear here while they await owner or verification review.',
        action: undefined,
      };
    }
    if (tab === 'drafts') {
      return {
        icon: FileText,
        title: 'No draft listings',
        description: 'Saved marketplace adverts appear here until they are submitted or published.',
        action: <Button asChild variant="outline"><Link href="/dashboard/agent/listings/new">Create draft</Link></Button>,
      };
    }
    if (tab === 'unavailable') {
      return {
        icon: EyeOff,
        title: 'No unavailable listings',
        description: 'Paused, withdrawn and expired adverts will appear here.',
        action: undefined,
      };
    }
    return {
      icon: Megaphone,
      title: 'No marketplace listings yet',
      description: 'Your assigned properties are ready. Create an advert for one of them to start marketing it.',
      action: <Button asChild><Link href="/dashboard/agent/listings/new"><Plus className="mr-2 h-4 w-4" />Create listing</Link></Button>,
    };
  };
  const emptyContent = getEmptyContent();

  return (
    <div className="space-y-4">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-[30px] font-bold tracking-[-0.03em] text-zinc-950 dark:text-white">My Listings</h1>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            Manage properties assigned to you and the marketplace adverts you publish.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button type="button" variant="outline" onClick={exportListings} className="h-10 rounded-lg border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
            <Download className="mr-2 h-4 w-4" />
            Export
          </Button>
          <Button asChild className="h-10 rounded-lg bg-emerald-700 px-4 text-white shadow-sm hover:bg-emerald-800 dark:bg-emerald-500 dark:text-emerald-950 dark:hover:bg-emerald-400">
            <Link href="/dashboard/agent/listings/new">
              <Plus className="mr-2 h-4 w-4" />
              Create listing
            </Link>
          </Button>
        </div>
      </header>

      <section className="flex flex-col gap-3 rounded-xl border border-emerald-200/80 bg-emerald-50/60 px-4 py-3.5 dark:border-emerald-500/20 dark:bg-emerald-500/[0.06] sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-emerald-700 shadow-sm dark:bg-emerald-500/10 dark:text-emerald-300">
            <Building2 className="h-[18px] w-[18px]" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-zinc-950 dark:text-white">Your portfolio is connected to landlord assignments</h2>
            <p className="mt-0.5 max-w-3xl text-xs leading-5 text-zinc-600 dark:text-zinc-400">
              Assignment records and marketplace adverts are separate. You receive property access through a direct mandate or co-brokerage, and can publish only when the landlord grants listing permission.
            </p>
          </div>
        </div>
        <Link href="/dashboard/agent/properties" className="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold text-emerald-800 hover:underline dark:text-emerald-300">
          View assignments <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </section>

      <section aria-label="Listing summary" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Assigned properties"
          value={stats.assigned}
          description="Properties assigned to your agent portfolio."
          action="View properties"
          icon={Building2}
          tone="emerald"
          onClick={() => router.push('/dashboard/agent/properties')}
        />
        <StatCard
          label="Live listings"
          value={stats.live}
          description="Currently visible on the marketplace."
          action="View live listings"
          icon={Megaphone}
          tone="emerald"
          onClick={() => {
            setTab('active');
            setListingStatus(ALL);
            resetPage();
          }}
        />
        <StatCard
          label="Pending review"
          value={stats.pending}
          description="Awaiting approval or verification."
          action="View pending"
          icon={Clock}
          tone="amber"
          onClick={() => {
            setTab('pending');
            setListingStatus(ALL);
            resetPage();
          }}
        />
        <StatCard
          label="Needs attention"
          value={stats.attention}
          description="Action required to keep listings current."
          action="View items"
          icon={AlertTriangle}
          tone="red"
          onClick={() => document.getElementById('needs-attention')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
        />
      </section>

      <section className="space-y-3">
        <div className="flex gap-5 overflow-x-auto border-b border-zinc-200 dark:border-zinc-800" role="tablist" aria-label="Listing status">
          {(Object.keys(TAB_LABELS) as ListingTab[]).map((item) => (
            <button
              key={item}
              type="button"
              role="tab"
              aria-selected={tab === item}
              onClick={() => {
                setTab(item);
                setListingStatus(ALL);
                resetPage();
              }}
              className={cn(
                'relative flex shrink-0 items-center gap-2 pb-3 pt-1 text-sm transition-colors',
                tab === item
                  ? 'font-semibold text-emerald-700 after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-emerald-600 dark:text-emerald-300 dark:after:bg-emerald-400'
                  : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white',
              )}
            >
              {TAB_LABELS[item]}
              <span className={cn(
                'rounded-full px-2 py-0.5 text-[11px] font-semibold',
                tab === item
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300'
                  : 'bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400',
              )}>
                {tabCounts[item]}
              </span>
            </button>
          ))}
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-950">
          <div className="flex flex-col gap-2 xl:flex-row xl:items-center">
            <label className="relative min-w-0 flex-1">
              <span className="sr-only">Search properties</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                type="search"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  resetPage();
                }}
                placeholder="Search property, address or landlord"
                className="h-10 w-full rounded-lg border border-zinc-200 bg-white pl-9 pr-3 text-sm text-zinc-800 outline-none transition-colors placeholder:text-zinc-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:flex xl:flex-wrap">
              <FilterSelect
                label="Property type"
                value={propertyType}
                onChange={(value) => { setPropertyType(value); resetPage(); }}
                options={[
                  { value: ALL, label: 'Property type' },
                  ...options.propertyTypes.map((value) => ({ value, label: humanise(value) })),
                ]}
              />
              <FilterSelect
                label="Assignment type"
                value={assignmentType}
                onChange={(value) => { setAssignmentType(value); resetPage(); }}
                options={[
                  { value: ALL, label: 'Assignment' },
                  { value: 'direct', label: 'Direct mandate' },
                  { value: 'cobrokered', label: 'Co-brokered' },
                ]}
              />
              <FilterSelect
                label="Verification status"
                value={verification}
                onChange={(value) => { setVerification(value); resetPage(); }}
                options={[
                  { value: ALL, label: 'Verification' },
                  ...Array.from(new Set(rows.map((row) => row.verificationStatus))).map((value) => ({
                    value,
                    label: humanise(value),
                  })),
                ]}
              />
              <FilterSelect
                label="Listing status"
                value={listingStatus}
                onChange={(value) => { setListingStatus(value); setTab('all'); resetPage(); }}
                options={[
                  { value: ALL, label: 'Listing status' },
                  { value: 'live', label: 'Live' },
                  { value: 'draft', label: 'Draft' },
                  { value: 'pending_review', label: 'Pending review' },
                  { value: 'paused', label: 'Paused' },
                  { value: 'unavailable', label: 'Unavailable' },
                  { value: 'expired', label: 'Expired' },
                  { value: 'not_listed', label: 'Not advertised' },
                ]}
              />
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setMoreOpen((open) => !open)}
                  aria-expanded={moreOpen}
                  className={cn(
                    'inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-900',
                    moreOpen && 'border-emerald-400 bg-emerald-50 dark:bg-emerald-500/10',
                  )}
                >
                  <SlidersHorizontal className="h-4 w-4" />
                  More filters
                  <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', moreOpen && 'rotate-180')} />
                </button>
                {moreOpen && (
                  <div className="absolute right-0 top-12 z-30 w-[min(22rem,calc(100vw-2rem))] rounded-xl border border-zinc-200 bg-white p-4 shadow-xl dark:border-zinc-800 dark:bg-zinc-950">
                    <div className="mb-3 flex items-center justify-between">
                      <p className="text-sm font-semibold text-zinc-900 dark:text-white">More filters</p>
                      <button type="button" onClick={() => setMoreOpen(false)} className="rounded-md p-1 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800" aria-label="Close more filters">
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="space-y-3">
                      <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300">
                        State
                        <select
                          value={stateFilter}
                          onChange={(event) => { setStateFilter(event.target.value); resetPage(); }}
                          className={cn(SELECT, 'mt-1.5 w-full')}
                        >
                          <option value={ALL}>All states</option>
                          {options.states.map((state) => <option key={state} value={state}>{state}</option>)}
                        </select>
                      </label>
                      <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300">
                        Buyer and tenant interest
                        <select
                          value={inquiryFilter}
                          onChange={(event) => { setInquiryFilter(event.target.value); resetPage(); }}
                          className={cn(SELECT, 'mt-1.5 w-full')}
                        >
                          <option value={ALL}>All inquiry levels</option>
                          <option value="with">Has inquiries</option>
                          <option value="without">No inquiries</option>
                        </select>
                      </label>
                      <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300">
                        Sort by
                        <select
                          value={sort}
                          onChange={(event) => { setSort(event.target.value); resetPage(); }}
                          className={cn(SELECT, 'mt-1.5 w-full')}
                        >
                          <option value="recent">Recently updated</option>
                          <option value="price_desc">Highest price</option>
                          <option value="price_asc">Lowest price</option>
                          <option value="inquiries">Most inquiries</option>
                          <option value="name">Property name</option>
                        </select>
                      </label>
                    </div>
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={clearFilters}
                disabled={!hasFilters}
                className="h-10 whitespace-nowrap px-2 text-xs font-semibold text-emerald-800 underline-offset-4 hover:underline disabled:cursor-default disabled:opacity-40 dark:text-emerald-300"
              >
                Clear filters
              </button>
            </div>
          </div>
        </div>
      </section>

      {rows.length === 0 || filtered.length === 0 ? (
        <div className={cn(CARD, 'overflow-hidden')}>
          <EmptyState
            icon={emptyContent.icon}
            variant="plain"
            title={emptyContent.title}
            description={emptyContent.description}
            action={emptyContent.action}
            size="lg"
          />
        </div>
      ) : (
        <>
          <div className={cn(CARD, 'hidden overflow-hidden lg:block')}>
            <div className="grid grid-cols-[minmax(280px,2.1fr)_1fr_1fr_0.9fr_0.55fr_1fr_0.82fr] items-center gap-4 bg-zinc-50/80 px-4 py-2.5 text-[10px] font-semibold uppercase tracking-[0.075em] text-zinc-500 dark:bg-zinc-900/60 dark:text-zinc-400">
              <span>Property</span>
              <span>Assignment</span>
              <span>Listing status</span>
              <span>Price</span>
              <span>Inquiries</span>
              <span>Verification</span>
              <span className="text-right">Actions</span>
            </div>
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
              {visibleRows.map((row) => {
                const status = STATUS_META[row.listingStatus];
                return (
                  <div
                    key={row.id}
                    className="grid grid-cols-[minmax(280px,2.1fr)_1fr_1fr_0.9fr_0.55fr_1fr_0.82fr] items-center gap-4 px-4 py-3 transition-colors hover:bg-zinc-50/60 dark:hover:bg-zinc-900/35"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <Link
                        href={row.workspaceHref}
                        className="h-14 w-[74px] shrink-0 overflow-hidden rounded-lg bg-zinc-100 dark:bg-zinc-800"
                        aria-label={`Open ${row.title}`}
                      >
                        {row.coverImage ? (
                          <img src={row.coverImage} alt="" className="h-full w-full object-cover transition-transform duration-300 hover:scale-[1.03]" />
                        ) : (
                          <span className="flex h-full w-full items-center justify-center bg-emerald-50 dark:bg-emerald-500/10">
                            <Building2 className="h-5 w-5 text-emerald-700/60 dark:text-emerald-300/60" />
                          </span>
                        )}
                      </Link>
                      <div className="min-w-0">
                        <Link href={row.workspaceHref} className="block truncate text-sm font-semibold text-zinc-950 hover:text-emerald-700 dark:text-white dark:hover:text-emerald-300">
                          {row.title}
                        </Link>
                        <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-zinc-500 dark:text-zinc-400">
                          <MapPin className="h-3 w-3 shrink-0" />
                          {[row.area, row.state].filter(Boolean).join(', ') || row.address}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] text-zinc-400">{humanise(row.propertyType)}</p>
                      </div>
                    </div>

                    <span className={cn(
                      'inline-flex w-fit items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium',
                      row.assignmentType === 'direct'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300'
                        : 'border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300',
                    )}>
                      <Building2 className="h-3.5 w-3.5" />
                      {row.assignmentType === 'direct' ? 'Direct mandate' : 'Co-brokered'}
                    </span>

                    <span className={cn('inline-flex w-fit items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium', status.className)}>
                      <span className={cn('h-1.5 w-1.5 rounded-full', status.dotClassName)} />
                      {status.label}
                    </span>

                    <div>
                      <p className="text-sm font-semibold text-zinc-950 dark:text-white">{naira(row.price)}</p>
                      <p className="mt-0.5 text-[11px] text-zinc-500">
                        {row.pricePeriod ? `per ${row.pricePeriod}` : 'Price period not set'}
                      </p>
                    </div>

                    <div>
                      <Link href="/dashboard/agent/leads" className="text-sm font-semibold text-emerald-700 hover:underline dark:text-emerald-300">
                        {row.inquiryCount}
                      </Link>
                      <p className="mt-0.5 text-[11px] text-zinc-500">{row.pendingInspectionCount} inspections</p>
                    </div>

                    <VerificationBadge status={row.verificationStatus} />

                    <div className="flex justify-end">
                      <RowActionMenu row={row} onConfirmAction={(target, action) => setConfirmAction({ row: target, action })} />
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center justify-between gap-4 border-t border-zinc-200 bg-zinc-50/60 px-4 py-3 dark:border-zinc-800 dark:bg-zinc-900/50">
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Showing {(currentPage - 1) * perPage + 1}-{Math.min(currentPage * perPage, filtered.length)} of {filtered.length}
              </p>
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-2 text-xs text-zinc-500">
                  Rows
                  <select
                    value={perPage}
                    onChange={(event) => { setPerPage(Number(event.target.value)); setPage(1); }}
                    className="h-8 rounded-md border border-zinc-200 bg-white px-2 text-xs text-zinc-700 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
                  >
                    {[5, 10, 20, 50].map((size) => <option key={size} value={size}>{size}</option>)}
                  </select>
                </label>
                <div className="flex items-center gap-1">
                  <Button variant="outline" size="sm" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>Previous</Button>
                  <span className="px-2 text-xs text-zinc-500">{currentPage} / {pageCount}</span>
                  <Button variant="outline" size="sm" disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)}>Next</Button>
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-3 lg:hidden">
            {visibleRows.map((row) => {
              const status = STATUS_META[row.listingStatus];
              return (
                <article key={row.id} className={cn(CARD, 'overflow-hidden p-4')}>
                  <div className="flex items-start gap-3">
                    <Link href={row.workspaceHref} className="h-16 w-20 shrink-0 overflow-hidden rounded-lg bg-zinc-100 dark:bg-zinc-800">
                      {row.coverImage ? (
                        <img src={row.coverImage} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <span className="flex h-full w-full items-center justify-center"><Building2 className="h-5 w-5 text-emerald-700/60" /></span>
                      )}
                    </Link>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <Link href={row.workspaceHref} className="truncate text-sm font-semibold text-zinc-950 dark:text-white">{row.title}</Link>
                        <RowActionMenu row={row} onConfirmAction={(target, action) => setConfirmAction({ row: target, action })} />
                      </div>
                      <p className="mt-1 flex items-center gap-1 truncate text-xs text-zinc-500">
                        <MapPin className="h-3 w-3" /> {[row.area, row.state].filter(Boolean).join(', ')}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <span className={cn('rounded-full border px-2 py-1 text-[11px] font-medium', status.className)}>{status.label}</span>
                        <span className="rounded-full border border-zinc-200 px-2 py-1 text-[11px] text-zinc-600 dark:border-zinc-700 dark:text-zinc-300">
                          {row.assignmentType === 'direct' ? 'Direct mandate' : 'Co-brokered'}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="mt-4 grid grid-cols-3 gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
                    <div>
                      <p className="text-[10px] uppercase tracking-wide text-zinc-400">Price</p>
                      <p className="mt-0.5 truncate text-xs font-semibold text-zinc-900 dark:text-white">{naira(row.price)}</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wide text-zinc-400">Inquiries</p>
                      <p className="mt-0.5 text-xs font-semibold text-zinc-900 dark:text-white">{row.inquiryCount}</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wide text-zinc-400">Verification</p>
                      <div className="mt-1"><VerificationBadge status={row.verificationStatus} /></div>
                    </div>
                  </div>
                </article>
              );
            })}
            <div className="flex items-center justify-between rounded-xl border border-zinc-200 bg-white px-3 py-2.5 dark:border-zinc-800 dark:bg-zinc-950">
              <p className="text-xs text-zinc-500">{filtered.length} results</p>
              <div className="flex items-center gap-1">
                <Button variant="outline" size="sm" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>Previous</Button>
                <span className="px-2 text-xs text-zinc-500">{currentPage} / {pageCount}</span>
                <Button variant="outline" size="sm" disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)}>Next</Button>
              </div>
            </div>
          </div>
        </>
      )}

      {attentionItems.length > 0 && (
        <section id="needs-attention" className="scroll-mt-4 rounded-xl border border-amber-200 bg-amber-50/55 p-4 dark:border-amber-500/20 dark:bg-amber-500/[0.06]">
          <div className="flex flex-col gap-4 lg:flex-row">
            <div className="flex items-start gap-3 lg:w-64 lg:shrink-0">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
                <AlertTriangle className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-base font-semibold text-zinc-950 dark:text-white">Needs your attention</h2>
                <p className="mt-1 text-xs leading-5 text-zinc-600 dark:text-zinc-400">
                  {attentionItems.length} {attentionItems.length === 1 ? 'item requires' : 'items require'} action to keep your listings current.
                </p>
              </div>
            </div>
            <div className="min-w-0 flex-1 divide-y divide-amber-200/70 border-amber-200/70 dark:divide-amber-500/15 lg:border-l lg:pl-5">
              {attentionToShow.map((item) => (
                <div key={item.id} className="flex items-center gap-3 py-2.5 first:pt-0">
                  <span className={cn(
                    'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
                    item.tone === 'danger'
                      ? 'bg-red-100 text-red-600 dark:bg-red-500/10 dark:text-red-300'
                      : item.tone === 'warning'
                        ? 'bg-amber-100 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300'
                        : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300',
                  )}>
                    {item.tone === 'danger' ? <FileWarning className="h-4 w-4" /> : item.tone === 'warning' ? <Clock className="h-4 w-4" /> : <UserRoundCheck className="h-4 w-4" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-zinc-900 dark:text-white">{item.title}</p>
                    <p className="mt-0.5 truncate text-xs text-zinc-500 dark:text-zinc-400">{item.description}</p>
                  </div>
                  <Link href={item.href} className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-emerald-500/40 bg-white px-3 py-2 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-50 dark:bg-zinc-950 dark:text-emerald-300 dark:hover:bg-emerald-500/10">
                    {item.actionLabel} <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              ))}
              {attentionItems.length > 2 && (
                <button type="button" onClick={() => setShowAllAttention((show) => !show)} className="pt-3 text-xs font-semibold text-emerald-800 hover:underline dark:text-emerald-300">
                  {showAllAttention ? 'Show fewer items' : `Show all ${attentionItems.length} items`}
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      <div className="flex flex-col gap-1 px-1 text-[11px] text-zinc-400 sm:flex-row sm:items-center sm:justify-between">
        <span>{agentName} · Listing data is sourced from assignments, source property records and marketplace adverts.</span>
        <span>Permission-controlled workspace</span>
      </div>

      <AlertDialog open={Boolean(confirmAction)} onOpenChange={(open) => { if (!open && !busyRowId) setConfirmAction(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmAction ? DIALOG_COPY[confirmAction.action].title : 'Update listing?'}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmAction ? DIALOG_COPY[confirmAction.action].description : 'Confirm this listing action.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={Boolean(busyRowId)}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={(event) => { event.preventDefault(); void updateListingStatus(); }} disabled={Boolean(busyRowId)}>
              {busyRowId && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {confirmAction ? DIALOG_COPY[confirmAction.action].action : 'Confirm'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
