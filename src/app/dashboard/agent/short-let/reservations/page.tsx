import { getTranslations, getLocale } from 'next-intl/server';
import type { Prisma } from '@prisma/client';
import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile } from '@/lib/auth';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { AGENT_NAVIGATION } from '@/lib/navigation';
import { prisma } from '@/lib/prisma';
import { getAgentShortletListingIds } from '@/lib/agent-access';
import { AgentEmptyState, AgentPageHeader } from '../../_lib/agent-ui';

export const dynamic = 'force-dynamic';
const date = (value: string) => new Date(`${value}T00:00:00`).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' });

export default async function AgentShortletReservationsPage() {
  const copyText = await getTranslations();
  const regionTag = await getLocale() + '-NG';

  const user = await getCurrentUserWithProfile();
  if (!user || user.role !== 'agent') redirect('/dashboard');
  const ids = await getAgentShortletListingIds(user.id);
  const scope = { listingType: 'short_let' as const, OR: [{ agentId: user.id }, { id: { in: ids } }] };
  const bookings = await prisma.booking.findMany({ where: { listing: scope }, orderBy: [{ checkIn: 'asc' }, { createdAt: 'desc' }], take: 200, select: { id: true, checkIn: true, checkOut: true, nights: true, totalPrice: true, status: true, paymentStatus: true, guestName: true, guest: { select: { fullName: true, email: true, phone: true } }, listing: { select: { title: true, address: true } } } });
  return <DashboardShell navigation={AGENT_NAVIGATION} userRole={user.role} userName={user.fullName} userAvatar={user.avatarUrl || undefined}><main className="mx-auto w-full max-w-[1480px] space-y-6 px-4 py-5 sm:px-6 lg:px-8"><AgentPageHeader title={copyText('navigation.reservations')} description="Confirm stays, review payment state and prepare the next guest handover."  /><section className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"><div className="overflow-x-auto"><table className="w-full min-w-[820px] text-left text-sm"><thead className="bg-zinc-50 text-xs text-zinc-500 dark:bg-zinc-950/50 dark:text-zinc-400"><tr><th className="px-5 py-3 font-medium">{copyText('common.guest')}</th><th className="px-5 py-3 font-medium">{copyText('common.property')}</th><th className="px-5 py-3 font-medium">{copyText('workflow.stay')}</th><th className="px-5 py-3 font-medium">{copyText('common.amount')}</th><th className="px-5 py-3 font-medium">{copyText('common.status')}</th></tr></thead><tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">{bookings.map((booking) => <tr key={booking.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40"><td className="px-5 py-4"><p className="font-medium text-zinc-900 dark:text-white">{booking.guestName || booking.guest.fullName || copyText('common.guest')}</p><p className="mt-0.5 text-xs text-zinc-500">{booking.guest.email || booking.guest.phone || copyText('workflow.emptyContact')}</p></td><td className="px-5 py-4"><p className="font-medium text-zinc-900 dark:text-white">{booking.listing.title}</p><p className="mt-0.5 text-xs text-zinc-500">{booking.listing.address}</p></td><td className="px-5 py-4 text-zinc-600 dark:text-zinc-400">{date(booking.checkIn)} – {date(booking.checkOut)}<span className="mt-0.5 block text-xs text-zinc-500">{booking.nights} nights</span></td><td className="px-5 py-4 font-mono tabular-nums text-zinc-900 dark:text-white">₦{Math.round(Number(booking.totalPrice)).toLocaleString(regionTag)}</td><td className="px-5 py-4"><span className="rounded-full bg-zinc-100 px-2 py-1 text-xs font-medium capitalize text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">{booking.status} · {booking.paymentStatus}</span></td></tr>)}</tbody></table></div>{bookings.length === 0 && <AgentEmptyState title={copyText('workflow.emptyReservations')} description="Reservations will appear after a guest books one of your managed short-let listings." />}</section></main></DashboardShell>;
}
