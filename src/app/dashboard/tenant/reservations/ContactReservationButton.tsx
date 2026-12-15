'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { LoaderCircle, MessageSquare } from 'lucide-react';

export default function ContactReservationButton({
  bookingId,
  listingTitle,
  compact = false,
}: {
  bookingId: string;
  listingTitle: string;
  compact?: boolean;
}) {
  const copyText = useTranslations();

  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function openConversation() {
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      const response = await fetch(`/api/bookings/${bookingId}/conversation`, { method: 'POST' });
      const body = await response.json().catch(() => ({}));
      if (!response.ok || !body?.data?.id) {
        throw new Error(body?.error || 'The reservation conversation could not be opened. Please try again.');
      }
      router.push(`/dashboard/tenant/messages?conversationId=${encodeURIComponent(body.data.id)}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The reservation conversation could not be opened. Please try again.');
    } finally {
      setPending(false);
    }
  }

  return <span className="inline-flex flex-col items-stretch gap-1">
    <button
      type="button"
      onClick={openConversation}
      disabled={pending}
      aria-label={`Contact host about ${listingTitle}`}
      className={compact
        ? 'inline-flex min-h-9 items-center rounded-md border border-zinc-200 px-3 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 disabled:cursor-wait disabled:opacity-60 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800'
        : 'inline-flex min-h-10 items-center justify-center gap-2 rounded-md bg-primary px-3 text-sm font-semibold text-white transition hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 disabled:cursor-wait disabled:opacity-60'}
    >
      {pending ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <MessageSquare className="h-4 w-4" />}
      {pending ? copyText('workflow.opening') : 'Contact host'}
    </button>
    {error && <span role="alert" className="max-w-48 text-xs leading-4 text-rose-700 dark:text-rose-300">{error}</span>}
  </span>;
}
