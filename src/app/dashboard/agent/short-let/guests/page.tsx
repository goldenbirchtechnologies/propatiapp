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
export default async function AgentShortletGuestsPage() {
  const copyText = await getTranslations();

  const user = await getCurrentUserWithProfile();
  if (!user || user.role !== 'agent') redirect('/dashboard');
  const ids = await getAgentShortletListingIds(user.id);
  const scope = { listingType: 'short_let' as const, OR: [{ agentId: user.id }, { id: { in: ids } }] };
  const bookings = await prisma.booking.findMany({ where: { listing: scope }, orderBy: { createdAt: 'desc' }, take: 200, select: { id: true, guestId: true, guestName: true, guestEmail: true, guestPhone: true, status: true, checkIn: true, checkOut: true, guest: { select: { fullName: true, email: true, phone: true } }, listing: { select: { title: true } } } });
  const guests = Array.from(new Map(bookings.map((booking) => [booking.guestId ?? booking.id, booking])).values());
  return <DashboardShell navigation={AGENT_NAVIGATION} userRole={user.role} userName={user.fullName} userAvatar={user.avatarUrl || undefined}><main className="mx-auto w-full max-w-[1200px] space-y-6 px-4 py-5 sm:px-6 lg:px-8"><AgentPageHeader title={copyText('navigation.guests')} description="Review guest contacts and recent stay context from your managed reservations."  /><section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{guests.map((booking) => <article key={booking.id} className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"><h2 className="font-semibold text-zinc-900 dark:text-white">{booking.guestName || booking.guest.fullName || copyText('common.guest')}</h2><p className="mt-1 text-sm text-zinc-500">{booking.guestEmail || booking.guest.email || booking.guestPhone || booking.guest.phone || copyText('workflow.emptyContact')}</p><div className="mt-4 border-t border-zinc-100 pt-3 text-xs text-zinc-500 dark:border-zinc-800"><p>{booking.listing.title}</p><p className="mt-1 capitalize">{booking.status} · {booking.checkIn} to {booking.checkOut}</p></div></article>)}</section>{guests.length === 0 && <AgentEmptyState title="No guests yet" description="Guest records will appear after your first reservation." />}</main></DashboardShell>;
}
