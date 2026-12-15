import { getTranslations } from 'next-intl/server';
import type { Prisma } from '@prisma/client';
import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile } from '@/lib/auth';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { AGENT_NAVIGATION } from '@/lib/navigation';
import { prisma } from '@/lib/prisma';
import { getAgentShortletListingIds } from '@/lib/agent-access';
import { AgentEmptyState, AgentPageHeader } from '../../_lib/agent-ui';

export const dynamic = 'force-dynamic';
export default async function AgentShortletCalendarPage() {
  const copyText = await getTranslations();

  const user = await getCurrentUserWithProfile();
  if (!user || user.role !== 'agent') redirect('/dashboard');
  const ids = await getAgentShortletListingIds(user.id);
  const scope = { listingType: 'short_let' as const, OR: [{ agentId: user.id }, { id: { in: ids } }] };
  const today = new Date().toISOString().slice(0, 10);
  const [listings, bookings, slots] = await Promise.all([
    prisma.listing.findMany({ where: scope, orderBy: { title: 'asc' }, select: { id: true, title: true, address: true } }),
    prisma.booking.findMany({ where: { listing: scope, status: { in: ['pending', 'confirmed'] }, checkOut: { gte: today } }, orderBy: { checkIn: 'asc' }, take: 100, select: { listingId: true, checkIn: true, checkOut: true, status: true, guestName: true, guest: { select: { fullName: true } } } }),
    prisma.calendarSlot.findMany({ where: { listing: scope, date: { gte: today }, status: { not: 'available' } }, orderBy: { date: 'asc' }, take: 100, select: { listingId: true, date: true, status: true, reason: true } }),
  ]);
  return <DashboardShell navigation={AGENT_NAVIGATION} userRole={user.role} userName={user.fullName} userAvatar={user.avatarUrl || undefined}><main className="mx-auto w-full max-w-[1200px] space-y-6 px-4 py-5 sm:px-6 lg:px-8"><AgentPageHeader title={copyText('navigation.availability')} description="Review upcoming reservations and blocked dates across your managed listings."  /><section className="space-y-3">{listings.map((listing) => <article key={listing.id} className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"><div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start"><div><h2 className="font-semibold text-zinc-900 dark:text-white">{listing.title}</h2><p className="mt-1 text-xs text-zinc-500">{listing.address}</p></div><span className="text-xs text-zinc-500">Manage dates through the listing calendar API</span></div><div className="mt-4 grid gap-2 sm:grid-cols-2">{bookings.filter((booking) => booking.listingId === listing.id).map((booking, index) => <div key={`${booking.listingId}-${booking.checkIn}-${index}`} className="rounded-lg bg-emerald-50 p-3 text-sm dark:bg-emerald-950/20"><p className="font-medium text-emerald-900 dark:text-emerald-200">{booking.guestName || booking.guest.fullName || copyText('common.guest')} · {booking.status}</p><p className="mt-1 text-xs text-emerald-800/70 dark:text-emerald-300/70">{booking.checkIn} – {booking.checkOut}</p></div>)}{slots.filter((slot) => slot.listingId === listing.id).map((slot) => <div key={`${slot.listingId}-${slot.date}`} className="rounded-lg bg-amber-50 p-3 text-sm dark:bg-amber-950/20"><p className="font-medium capitalize text-amber-900 dark:text-amber-200">{slot.date} · {slot.status}</p><p className="mt-1 text-xs text-amber-800/70 dark:text-amber-300/70">{slot.reason || 'Blocked date'}</p></div>)}{!bookings.some((booking) => booking.listingId === listing.id) && !slots.some((slot) => slot.listingId === listing.id) && <p className="text-sm text-zinc-500">No upcoming reservations or blocked dates.</p>}</div></article>)}{listings.length === 0 && <AgentEmptyState title="No short-let assignments" description="Add or accept a short-let assignment to start managing availability." />}</section></main></DashboardShell>;
}
