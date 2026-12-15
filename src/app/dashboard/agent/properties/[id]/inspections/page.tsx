import { getTranslations, getLocale } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { getCachedAgentEstate, loadEstateInspections, formatDate } from '@/lib/agent-workspace';
import { ReadOnlyNotice, SectionCard, StatusPill, statusTone } from '@/components/agent/workspace/workspace-ui';
import { ScheduleInspection } from '@/components/agent/workspace/schedule-inspection';

export const dynamic = 'force-dynamic';

export default async function EstateInspectionsPage({ params }: { params: Promise<{ id: string }> }) {
  const copyText = await getTranslations();
  const regionTag = await getLocale() + '-NG';

  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'agent') redirect(getRoleRedirectPath(user.role));
  const { id } = await params;
  const estate = await getCachedAgentEstate(user.id, id);
  if (!estate) return null;

  const { bookings, viewings } = await loadEstateInspections(estate, user.id);
  const primaryListingId = estate.listingId ?? estate.listings[0]?.id ?? null;
  const canSchedule = estate.permissions.can('manage_inspections');
  const upcoming = viewings.filter((viewing) => new Date(viewing.startAt) >= new Date());
  const past = viewings.filter((viewing) => new Date(viewing.startAt) < new Date());

  return (
    <div className="space-y-4">
      {!canSchedule && <ReadOnlyNotice message="Your mandate does not include scheduling inspections. You can review the inspection history for this estate." />}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: 'Upcoming viewings', value: upcoming.length },
          { label: 'Recorded viewings', value: viewings.length },
          { label: 'Booking requests', value: bookings.length },
          { label: 'Pending requests', value: bookings.filter((booking) => booking.status === 'pending').length },
        ].map((item) => (
          <div key={item.label} className="rounded-lg border border-zinc-200 bg-white px-4 py-3 dark:border-[#27272a] dark:bg-[#121214]">
            <p className="text-[11px] text-zinc-500">{item.label}</p>
            <p className="mt-1 text-xl font-bold text-zinc-900 dark:text-white">{item.value}</p>
          </div>
        ))}
      </div>

      <SectionCard
        title="Schedule & viewings"
        description="Inspections and viewings recorded by you for this estate."
        action={canSchedule ? (
          <ScheduleInspection
            listingId={primaryListingId ?? ''}
            defaultTitle={`${estate.name} inspection`}
            defaultLocation={estate.address}
            disabledReason={primaryListingId ? undefined : 'This estate has no marketplace listing to attach an inspection to.'}
          />
        ) : undefined}
      >
        {viewings.length === 0 ? (
          <p className="text-sm text-zinc-500">No viewings have been scheduled for this estate.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-left text-[11px] text-zinc-500 dark:border-[#27272a]">
                  <th className="px-2 py-2 font-medium">{copyText('workflow.viewing')}</th>
                  <th className="px-2 py-2 font-medium">When</th>
                  <th className="px-2 py-2 font-medium">{copyText('common.unit')}</th>
                  <th className="px-2 py-2 font-medium">Lead</th>
                  <th className="px-2 py-2 font-medium">{copyText('common.status')}</th>
                </tr>
              </thead>
              <tbody>
                {[...upcoming, ...past].map((viewing) => (
                  <tr key={viewing.id} className="border-b border-zinc-100 last:border-0 dark:border-zinc-800/60">
                    <td className="px-2 py-3 font-medium text-zinc-900 dark:text-zinc-100">{viewing.title ?? copyText('workflow.viewing')}</td>
                    <td className="px-2 py-3 text-zinc-600 dark:text-zinc-300">{new Date(viewing.startAt).toLocaleString(regionTag)}</td>
                    <td className="px-2 py-3 text-zinc-600 dark:text-zinc-300">{viewing.unit?.unitNumber ?? 'Whole property'}</td>
                    <td className="px-2 py-3 text-zinc-600 dark:text-zinc-300">{viewing.lead?.name ?? '—'}</td>
                    <td className="px-2 py-3"><StatusPill tone={statusTone(viewing.status)}>{viewing.status.replaceAll('_', ' ')}</StatusPill></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <SectionCard title="Inspection requests" description="Requests submitted against the marketplace listing.">
        {bookings.length === 0 ? (
          <p className="text-sm text-zinc-500">No inspection requests have been submitted.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-left text-[11px] text-zinc-500 dark:border-[#27272a]">
                  <th className="px-2 py-2 font-medium">Visitor</th>
                  <th className="px-2 py-2 font-medium">Requested slot</th>
                  <th className="px-2 py-2 font-medium">{copyText('common.type')}</th>
                  <th className="px-2 py-2 font-medium">{copyText('common.submitted')}</th>
                  <th className="px-2 py-2 font-medium">{copyText('common.status')}</th>
                </tr>
              </thead>
              <tbody>
                {bookings.map((booking) => (
                  <tr key={booking.id} className="border-b border-zinc-100 last:border-0 dark:border-zinc-800/60">
                    <td className="px-2 py-3">
                      <p className="font-medium text-zinc-900 dark:text-zinc-100">{booking.visitor?.fullName || booking.visitor?.email}</p>
                      <p className="text-xs text-zinc-500">{booking.visitor?.phone ?? booking.visitor?.email}</p>
                    </td>
                    <td className="px-2 py-3 text-zinc-600 dark:text-zinc-300">{booking.date} · {booking.timeSlot}</td>
                    <td className="px-2 py-3 capitalize text-zinc-600 dark:text-zinc-300">{booking.inspectionType.replaceAll('_', ' ')}</td>
                    <td className="px-2 py-3 text-zinc-600 dark:text-zinc-300">{formatDate(booking.createdAt.toISOString())}</td>
                    <td className="px-2 py-3"><StatusPill tone={statusTone(booking.status)}>{booking.status}</StatusPill></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  );
}
