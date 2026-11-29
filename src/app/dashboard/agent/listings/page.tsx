import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import { AGENT_NAVIGATION } from '@/lib/navigation';
import AgentListingsClient, { type AgentListingRow } from './AgentListingsClient';

const toNumber = (v: unknown): number =>
  typeof v === 'number' ? v : typeof v === 'string' ? Number(v) || 0 : 0;

export default async function Page() {
  const user = await getCurrentUserWithProfile();
  if (!user || user.role !== 'agent') redirect('/dashboard');

  const [listings, totalCount, marketingListings] = await Promise.all([
    prisma.listing.findMany({
      where: {
        OR: [
          { agentId: user.id },
          { assignments: { some: { agentId: user.id, status: 'active' } } },
        ],
      },
      select: {
        id: true,
        title: true,
        address: true,
        area: true,
        state: true,
        listingType: true,
        propertyType: true,
        status: true,
        price: true,
        pricePeriod: true,
        viewsCount: true,
        verificationTier: true,
        createdAt: true,
        agentId: true,
        owner: { select: { fullName: true, email: true } },
        images: { where: { isCover: true }, take: 1, select: { url: true } },
        units: { select: { id: true, occupancy: true } },
        assignments: {
          where: { agentId: user.id, status: 'active' },
          select: { id: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    }),
    prisma.listing.count({
      where: {
        OR: [
          { agentId: user.id },
          { assignments: { some: { agentId: user.id, status: 'active' } } },
        ],
      },
    }),
    prisma.marketingListing.findMany({
      where: { agentId: user.id },
      include: { sourceListing: { select: { title: true, address: true } } },
      orderBy: { updatedAt: 'desc' },
      take: 50,
    }),
  ]);

  const initialListings: AgentListingRow[] = listings.map((l) => ({
    id: l.id,
    title: l.title,
    address: l.address,
    area: l.area,
    state: l.state,
    listingType: l.listingType,
    propertyType: l.propertyType,
    status: l.status,
    verificationTier: l.verificationTier,
    viewsCount: l.viewsCount,
    price: toNumber(l.price),
    pricePeriod: l.pricePeriod,
    coverImage: l.images?.[0]?.url ?? null,
    ownerName: l.owner?.fullName ?? null,
    ownerEmail: l.owner?.email ?? null,
    mandateType: l.agentId === user.id ? 'direct' : 'cobrokered',
    unitCount: l.units.length,
    vacantUnitCount: l.units.filter((u) => u.occupancy === 'VACANT').length,
    createdAt: l.createdAt.toISOString(),
  }));

  return (
    <DashboardShell
      navigation={AGENT_NAVIGATION}
      userRole={user.role}
      userName={user.fullName}
      userAvatar={user.avatarUrl || undefined}
    >
      <ErrorBoundary>
        <div className="space-y-6">
          <section className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 dark:border-emerald-500/20 dark:bg-emerald-500/10">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700 dark:text-emerald-400">Marketing records</p><h2 className="mt-1 text-lg font-semibold text-zinc-900 dark:text-white">Your owner-linked listings</h2><p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">These adverts reference landlord-owned properties and keep their source data separate.</p></div>
              <a href="/dashboard/agent/listings/new" className="inline-flex h-10 items-center rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700">Create listing</a>
            </div>
            {marketingListings.length === 0 ? <p className="mt-5 rounded-xl border border-dashed border-emerald-300/70 bg-white/60 p-4 text-sm text-zinc-600 dark:border-emerald-500/30 dark:bg-zinc-950/20 dark:text-zinc-400">No marketing records yet. Start from an assignment with listing-creation permission.</p> : <div className="mt-5 grid gap-3 md:grid-cols-2">{marketingListings.slice(0, 4).map((listing) => <article key={listing.id} className="rounded-xl border border-emerald-200/80 bg-white p-4 dark:border-emerald-500/20 dark:bg-zinc-950/40"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><h3 className="truncate text-sm font-semibold text-zinc-900 dark:text-white">{listing.title}</h3><p className="mt-1 truncate text-xs text-zinc-500">{listing.sourceListing.title} · {listing.sourceListing.address}</p></div><span className="shrink-0 rounded-full bg-zinc-100 px-2.5 py-1 text-[11px] font-semibold capitalize text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">{listing.status.replace('_', ' ')}</span></div><p className="mt-3 text-xs text-zinc-500">Updated {listing.updatedAt.toLocaleDateString('en-NG', { day: '2-digit', month: 'short', year: 'numeric' })}</p></article>)}</div>}
          </section>
          <AgentListingsClient initialListings={initialListings} totalCount={totalCount} agentName={user.fullName || 'Agent'} />
        </div>
      </ErrorBoundary>
    </DashboardShell>
  );
}
