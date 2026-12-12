'use client';

import { useState } from 'react';
import { CalendarDays, Check, Clock3, MapPin, UserRound, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from '@/hooks/use-toast';

export type LandlordInspection = {
  id: string;
  listingId: string;
  listingTitle: string;
  address: string;
  area: string;
  state: string;
  visitorName: string;
  visitorEmail: string;
  date: string;
  timeSlot: string;
  inspectionType: string;
  notes: string | null;
  status: string;
};

type Decision = 'confirm' | 'decline' | 'complete';

const STATUS_STYLE: Record<string, string> = {
  pending: 'bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-200',
  confirmed: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200',
  completed: 'bg-blue-50 text-blue-800 dark:bg-blue-500/10 dark:text-blue-200',
  declined: 'bg-rose-50 text-rose-800 dark:bg-rose-500/10 dark:text-rose-200',
  cancelled: 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300',
};

function formatDate(date: string) {
  const parsed = new Date(`${date}T12:00:00`);
  return Number.isNaN(parsed.getTime())
    ? date
    : parsed.toLocaleDateString('en-NG', { dateStyle: 'medium' });
}

function formatLabel(value: string) {
  return value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function LandlordInspectionsClient({ initialInspections }: { initialInspections: LandlordInspection[] }) {
  const [inspections, setInspections] = useState(initialInspections);
  const [busyId, setBusyId] = useState<string | null>(null);

  const pendingCount = inspections.filter((inspection) => inspection.status === 'pending').length;
  const confirmedCount = inspections.filter((inspection) => inspection.status === 'confirmed').length;

  async function decide(inspection: LandlordInspection, decision: Decision) {
    setBusyId(inspection.id);
    try {
      const response = await fetch(`/api/dashboard/landlord/inspections/${inspection.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'Could not update this inspection.');

      setInspections((current) => current.map((item) =>
        item.id === inspection.id ? { ...item, status: payload.booking.status } : item,
      ));
      toast({ title: decision === 'confirm' ? 'Inspection confirmed' : decision === 'decline' ? 'Request declined' : 'Inspection completed' });
    } catch (error) {
      toast({
        title: error instanceof Error ? error.message : 'Could not update this inspection.',
        variant: 'destructive',
      });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-col gap-6 p-4 sm:p-6 lg:p-8">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-white">Inspections</h1>
        <p className="max-w-3xl text-sm text-zinc-600 dark:text-zinc-400">
          Review and manage requests sent directly to you when the property had no assigned agent.
        </p>
      </header>

      <section className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-white/[0.08] dark:bg-zinc-900">
          <div className="text-sm text-zinc-500 dark:text-zinc-400">Awaiting your response</div>
          <div className="mt-2 text-3xl font-semibold text-zinc-900 dark:text-white">{pendingCount}</div>
        </div>
        <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-white/[0.08] dark:bg-zinc-900">
          <div className="text-sm text-zinc-500 dark:text-zinc-400">Confirmed inspections</div>
          <div className="mt-2 text-3xl font-semibold text-zinc-900 dark:text-white">{confirmedCount}</div>
        </div>
      </section>

      {inspections.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-10 text-center dark:border-zinc-700 dark:bg-zinc-900">
          <CalendarDays className="mx-auto h-8 w-8 text-zinc-400" aria-hidden="true" />
          <h2 className="mt-3 text-base font-semibold text-zinc-900 dark:text-white">No inspection requests yet</h2>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">Requests for your listings with no assigned agent will appear here.</p>
        </div>
      ) : (
        <section className="space-y-4" aria-label="Inspection requests">
          {inspections.map((inspection) => (
            <article key={inspection.id} className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-white/[0.08] dark:bg-zinc-900">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-zinc-900 dark:text-white">{inspection.listingTitle}</h2>
                  <p className="mt-1 flex items-center gap-1.5 text-sm text-zinc-500 dark:text-zinc-400">
                    <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {[inspection.address, inspection.area, inspection.state].filter(Boolean).join(', ')}
                  </p>
                </div>
                <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS_STYLE[inspection.status] ?? STATUS_STYLE.cancelled}`}>
                  {formatLabel(inspection.status)}
                </span>
              </div>

              <div className="mt-5 grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
                <div className="flex items-start gap-2 text-zinc-700 dark:text-zinc-300">
                  <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400" aria-hidden="true" />
                  <span>{formatDate(inspection.date)} · {formatLabel(inspection.timeSlot)}</span>
                </div>
                <div className="flex items-start gap-2 text-zinc-700 dark:text-zinc-300">
                  <Clock3 className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400" aria-hidden="true" />
                  <span>{formatLabel(inspection.inspectionType)}</span>
                </div>
                <div className="flex items-start gap-2 text-zinc-700 dark:text-zinc-300">
                  <UserRound className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400" aria-hidden="true" />
                  <span>{inspection.visitorName}<span className="block text-xs text-zinc-500 dark:text-zinc-400">{inspection.visitorEmail}</span></span>
                </div>
              </div>

              {inspection.notes && (
                <p className="mt-4 whitespace-pre-wrap rounded-lg bg-zinc-50 p-3 text-sm text-zinc-600 dark:bg-zinc-800/70 dark:text-zinc-300">
                  {inspection.notes}
                </p>
              )}

              {inspection.status === 'pending' && (
                <div className="mt-5 flex flex-wrap justify-end gap-2 border-t border-zinc-100 pt-4 dark:border-zinc-800">
                  <Button variant="outline" disabled={busyId === inspection.id} onClick={() => void decide(inspection, 'decline')}>
                    <X className="mr-1.5 h-4 w-4" aria-hidden="true" /> Decline
                  </Button>
                  <Button disabled={busyId === inspection.id} onClick={() => void decide(inspection, 'confirm')}>
                    <Check className="mr-1.5 h-4 w-4" aria-hidden="true" /> Confirm inspection
                  </Button>
                </div>
              )}

              {inspection.status === 'confirmed' && (
                <div className="mt-5 flex justify-end border-t border-zinc-100 pt-4 dark:border-zinc-800">
                  <Button variant="outline" disabled={busyId === inspection.id} onClick={() => void decide(inspection, 'complete')}>
                    <Check className="mr-1.5 h-4 w-4" aria-hidden="true" /> Mark completed
                  </Button>
                </div>
              )}
            </article>
          ))}
        </section>
      )}
    </main>
  );
}
