'use client';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
const url = '/api/verification/co-owners';
type Invitation = { id: string; name: string; share: string };
export default function CoOwnerInvitations() {
  const copyText = useTranslations();

  const [rows, setRows] = useState<Invitation[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    fetch(url, { cache: 'no-store' })
      .then((r) => r.json())
      .then((r) => setRows(r.data ?? []))
      .catch(() => {});
  }, []);
  async function respond(id: string, accept: boolean) {
    setBusy(true);
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, accept }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setRows((list) => list.filter((row) => row.id !== id));
      setMessage(
        result.pending
          ? copyText('setup.consentRecordedCompleteYourIdentityCheckInOnboarding')
          : accept
            ? copyText('setup.coOwnershipAccepted')
            : copyText('setup.invitationDeclined')
      );
    } catch (err) {
      setMessage(err instanceof Error ? err.message : copyText('workflow.retry'));
    } finally {
      setBusy(false);
    }
  }
  if (!rows.length && !message) return null;
  return (
    <section className="mb-4 space-y-3 rounded-xl border bg-card p-4 text-sm">
      {rows.map((row) => (
        <div key={row.id} className="flex flex-wrap items-center gap-3">
          <p className="min-w-0 flex-1 basis-64 break-words">
            {copyText('setup.nameListedYouAsACoOwnerWithA', { name: row.name, share: row.share })}
          </p>
          <button disabled={busy} onClick={() => respond(row.id, false)}>
            {copyText('public.decline')}
          </button>
          <button
            disabled={busy}
            className="rounded-lg bg-emerald-800 px-3 py-2 text-white"
            onClick={() => respond(row.id, true)}
          >
            {copyText('setup.acceptShare')}
          </button>
        </div>
      ))}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
