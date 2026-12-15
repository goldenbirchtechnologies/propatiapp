'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

type ReservationToCancel = { id: string; title: string; checkIn: string; checkOut: string };

function dateLabel(value: string) {
  return new Date(`${value.slice(0, 10)}T12:00:00`).toLocaleDateString('en-NG', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Lagos',
  });
}

const reasons = [
  ['travel_plans_changed', 'My travel plans changed'],
  ['dates_changed', 'I need different dates'],
  ['found_another_place', 'I found another place'],
  ['no_longer_travelling', 'I am no longer travelling'],
  ['other', 'Other reason'],
] as const;

export default function CancellationDialog({ reservation, onCancelled }: { reservation: ReservationToCancel; onCancelled: () => void }) {
  const copyText = useTranslations();

  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [explanation, setExplanation] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirmCancellation() {
    if (!reason) return;
    setSubmitting(true);
    setError(null);
    try {
      const response = await fetch(`/api/bookings/${reservation.id}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason, explanation: explanation.trim() || undefined }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'We could not cancel this reservation.');
      setOpen(false);
      setReason('');
      setExplanation('');
      onCancelled();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'We could not cancel this reservation. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return <>
    <button type="button" onClick={() => setOpen(true)} className="inline-flex min-h-9 items-center rounded-md px-2.5 text-sm font-medium text-zinc-600 transition hover:bg-rose-50 hover:text-rose-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600 dark:text-zinc-400 dark:hover:bg-rose-500/10 dark:hover:text-rose-300">{copyText('common.cancel')}</button>
    <Dialog open={open} onOpenChange={(value) => { setOpen(value); if (!value) setError(null); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cancel this reservation?</DialogTitle>
          <DialogDescription>Review the booking before confirming. Your reason will be saved with the reservation.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 dark:border-white/[0.08] dark:bg-white/[0.03]">
            <p className="font-semibold text-zinc-950 dark:text-white">{reservation.title}</p>
            <p className="mt-1 break-all text-xs text-zinc-500 dark:text-zinc-400">Booking ref · {reservation.id}</p>
            <p className="mt-2 text-sm text-zinc-700 dark:text-zinc-300">{dateLabel(reservation.checkIn)} – {dateLabel(reservation.checkOut)}</p>
          </div>
          <div className="space-y-2 text-sm">
            <p className="text-zinc-700 dark:text-zinc-300"><span className="font-semibold">Cancellation policy:</span> No policy is recorded for this property.</p>
            <p className="text-zinc-700 dark:text-zinc-300"><span className="font-semibold">Payment and refund:</span> No payment transaction is linked to this booking, so no refund will be initiated.</p>
            <p className="text-zinc-700 dark:text-zinc-300"><span className="font-semibold">Cancellation fee:</span> No fee is recorded for this unpaid reservation.</p>
          </div>
          <label className="block space-y-1.5 text-sm font-medium text-zinc-800 dark:text-zinc-200" htmlFor={`cancel-reason-${reservation.id}`}>Why are you cancelling?
            <select id={`cancel-reason-${reservation.id}`} required value={reason} onChange={(event) => setReason(event.target.value)} className="h-10 w-full rounded-md border border-zinc-200 bg-white px-3 text-sm font-normal outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 dark:border-zinc-700 dark:bg-zinc-900">
              <option value="">Select a reason</option>{reasons.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="block space-y-1.5 text-sm font-medium text-zinc-800 dark:text-zinc-200" htmlFor={`cancel-note-${reservation.id}`}>Additional details <span className="font-normal text-zinc-500">{copyText('workspace.optional')}</span>
            <Textarea id={`cancel-note-${reservation.id}`} value={explanation} onChange={(event) => setExplanation(event.target.value)} maxLength={1000} rows={3} placeholder="Add context for the host" className="resize-y bg-white dark:bg-zinc-900" />
          </label>
          {error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error}</p>}
          <div className="flex items-start gap-2 rounded-md bg-amber-50 px-3 py-2.5 text-xs leading-5 text-amber-900 dark:bg-amber-500/10 dark:text-amber-200"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />This reservation will be marked cancelled only after the server confirms the change.</div>
        </div>
        <DialogFooter>
          <button type="button" disabled={submitting} onClick={() => setOpen(false)} className="inline-flex h-10 items-center justify-center rounded-md border border-zinc-200 px-4 text-sm font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800">Keep reservation</button>
          <button type="button" disabled={!reason || submitting} onClick={confirmCancellation} className="inline-flex h-10 items-center justify-center rounded-md bg-rose-700 px-4 text-sm font-semibold text-white hover:bg-rose-800 disabled:cursor-not-allowed disabled:opacity-50">{submitting ? 'Cancelling…' : 'Confirm cancellation'}</button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}
