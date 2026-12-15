'use client';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
export function OwnerReview({
  id,
  ownership = false,
  started = false,
}: {
  id: string;
  ownership?: boolean;
  started?: boolean;
}) {
  const copyText = useTranslations();

  const router = useRouter();
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function decide(status: string) {
    if (status === 'rejected' && !note.trim()) {
      setError('Tell the owner what needs to change.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const response = await fetch(
        ownership
          ? '/api/admin/legal-subjects/' + id + '/decision'
          : '/api/admin/landlord-documents',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id, note, status }),
        }
      );
      if (!response.ok) throw new Error((await response.json()).error);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save decision.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <fieldset disabled={busy} className="flex min-w-0 flex-wrap items-center gap-3 text-sm">
      <input
        aria-label="Review note"
        placeholder="Review note"
        maxLength={500}
        className="min-w-0 rounded-lg border bg-transparent px-3 py-2"
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      {!ownership && !started && (
        <button onClick={() => decide('under_review')}>Start review</button>
      )}
      <button
        className="text-red-700"
        onClick={() => decide(ownership ? 'rejected' : 'action_required')}
      >
        Request changes
      </button>
      <button
        className="rounded-md bg-emerald-800 px-3 py-2 text-white"
        onClick={() => decide(ownership ? 'approved' : 'verified')}
      >
        {copyText('common.approve')}
      </button>
      {error && <span role="alert">{error}</span>}
    </fieldset>
  );
}
