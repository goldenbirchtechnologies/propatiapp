import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { getAgentPermissionListingIds } from '@/lib/agent-access';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { AGENT_NAVIGATION } from '@/lib/navigation';

export default async function AgentSearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const user = await getCurrentUserWithProfile();
  if (!user || user.role !== 'agent') redirect('/dashboard');
  const q = (await searchParams).q?.trim() ?? '';
  const listingIds = q ? await getAgentPermissionListingIds(user.id, 'view_listings', 'view_leads', 'manage_leads', 'view_viewings', 'schedule_viewings') : [];
  const [listings, leads, agreements] = q ? await Promise.all([
    prisma.listing.findMany({ where: { id: { in: listingIds }, OR: [{ title: { contains: q, mode: 'insensitive' } }, { address: { contains: q, mode: 'insensitive' } }] }, select: { id: true, title: true, address: true }, take: 20 }),
    prisma.agentLead.findMany({ where: { agentId: user.id, listingId: { in: listingIds }, OR: [{ name: { contains: q, mode: 'insensitive' } }, { email: { contains: q, mode: 'insensitive' } }] }, select: { id: true, name: true, listing: { select: { title: true } } }, take: 20 }),
    prisma.agreement.findMany({ where: { agentId: user.id, OR: [{ id: { contains: q, mode: 'insensitive' } }, { listing: { title: { contains: q, mode: 'insensitive' } } }] }, select: { id: true, listing: { select: { title: true } } }, take: 20 }),
  ]) : [[], [], []];
  return <DashboardShell navigation={AGENT_NAVIGATION} userRole={user.role} userName={user.fullName} userAvatar={user.avatarUrl || undefined}><main className="mx-auto w-full max-w-5xl space-y-6 px-4 py-8 sm:px-6"><div><p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-400">Agent workspace</p><h1 className="mt-2 text-3xl font-semibold text-zinc-950 dark:text-white">Search workspace</h1><p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">Results are limited to active assignment scope and your own transaction records.</p></div>{!q ? <Empty text="Enter a search term in the workspace header." /> : listings.length + leads.length + agreements.length === 0 ? <Empty text={`No workspace records matched “${q}”.`} /> : <div className="grid gap-4">{listings.map((item) => <Result key={`listing-${item.id}`} href={`/dashboard/agent/properties/${item.id}`} label={item.title} detail={item.address} type="Property" />)}{leads.map((item) => <Result key={`lead-${item.id}`} href="/dashboard/agent/leads" label={item.name} detail={item.listing?.title ?? 'Lead'} type="Lead" />)}{agreements.map((item) => <Result key={`agreement-${item.id}`} href={`/dashboard/agent/agreements/${item.id}`} label={item.id} detail={item.listing.title} type="Agreement" />)}</div>}</main></DashboardShell>;
}

function Result({ href, label, detail, type }: { href: string; label: string; detail: string; type: string }) { return <Link href={href} className="rounded-2xl border border-zinc-200 bg-white p-5 transition hover:border-emerald-500 dark:border-zinc-800 dark:bg-zinc-900"><span className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700 dark:text-emerald-400">{type}</span><p className="mt-2 font-semibold text-zinc-950 dark:text-white">{label}</p><p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{detail}</p></Link>; }
function Empty({ text }: { text: string }) { return <div className="rounded-2xl border border-dashed border-zinc-300 p-10 text-center text-sm text-zinc-500 dark:border-zinc-700">{text}</div>; }
