'use client';

import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { CheckCircle2, Home, Loader2, ShieldCheck } from 'lucide-react';
import PropatiBoxLogo from '@/components/brand/PropatiBoxLogo';

type OwnerInviteDetails = { email: string; listingTitle: string; propertyName: string | null; estateManagerName: string };

export default function OwnerInviteAcceptPage() {
  const copyText = useTranslations();
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const token = searchParams.get('token');
  const [details, setDetails] = useState<OwnerInviteDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token) { setError('This invitation link is missing its token.'); setLoading(false); return; }
    fetch(`/api/orgs/${params.id}/owner-invites/accept?token=${encodeURIComponent(token)}`)
      .then(async (response) => { const json = await response.json(); if (!response.ok) throw new Error(json.error || copyText('workflow.invitation')); setDetails(json.data); })
      .catch((requestError) => setError(requestError instanceof Error ? requestError.message : copyText('workflow.invitation')))
      .finally(() => setLoading(false));
  }, [params.id, token]);

  const accept = async () => {
    if (!token) return;
    setBusy(true); setError('');
    try {
      const response = await fetch(`/api/orgs/${params.id}/owner-invites/accept?token=${encodeURIComponent(token)}`, { method: 'POST' });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || 'We could not accept this ownership invitation.');
      setAccepted(true);
    } catch (requestError) { setError(requestError instanceof Error ? requestError.message : 'We could not accept this ownership invitation.'); }
    finally { setBusy(false); }
  };

  return (
    <main className="min-h-dvh bg-[#f7faf8] px-4 py-10 text-zinc-900 dark:bg-zinc-950 dark:text-white sm:px-6">
      <div className="mx-auto max-w-xl">
        <Link href="/" aria-label="PropatiBox home"><PropatiBoxLogo size="sm" variant="horizontal" href={null} /></Link>
        <section className="mt-8 rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900 sm:p-8">
          {loading ? <div className="flex items-center gap-3 text-sm text-zinc-500"><Loader2 className="h-4 w-4 animate-spin" />Loading ownership invitation…</div> : accepted ? (
            <div className="text-center"><CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" /><h1 className="mt-4 text-2xl font-semibold">Ownership confirmed</h1><p className="mt-2 text-sm leading-6 text-zinc-600 dark:text-zinc-400">Your account is now linked to {details?.listingTitle}. Open your dashboard to continue.</p><Link href="/dashboard" className="mt-6 inline-flex rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800">Open dashboard</Link></div>
          ) : error ? <div role="alert"><h1 className="text-2xl font-semibold">Invitation unavailable</h1><p className="mt-2 text-sm leading-6 text-red-700 dark:text-red-300">{error}</p></div> : details ? (
            <>
              <div className="flex items-start gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300"><Home className="h-5 w-5" /></div><div><p className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">Ownership invitation</p><h1 className="mt-1 text-2xl font-semibold tracking-tight">Review your property invitation</h1></div></div>
              <p className="mt-5 text-sm leading-6 text-zinc-600 dark:text-zinc-400"><strong>{details.estateManagerName}</strong> invited you to claim ownership of <strong>{details.listingTitle}</strong>.</p>
              <div className="mt-6 rounded-lg bg-zinc-50 p-4 text-sm dark:bg-zinc-800/70"><div className="flex items-center gap-2 font-medium"><ShieldCheck className="h-4 w-4 text-emerald-600" />The existing ownership workflow will be used</div><p className="mt-2 text-xs leading-5 text-zinc-500 dark:text-zinc-400">Accepting links your account to this property only after the invitation is verified against your account email.</p></div>
              <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center"><button type="button" onClick={accept} disabled={busy} className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60">{busy && <Loader2 className="h-4 w-4 animate-spin" />}Accept ownership invitation</button><Link href={`/sign-in?redirect_url=${encodeURIComponent(`/orgs/${params.id}/owner-invite/accept?token=${token}`)}`} className="text-center text-sm font-semibold text-zinc-600 dark:text-zinc-400">Sign in with a different account</Link></div>
              {error && <p role="alert" className="mt-4 text-sm text-red-700 dark:text-red-300">{error}</p>}
            </>
          ) : null}
        </section>
      </div>
    </main>
  );
}
