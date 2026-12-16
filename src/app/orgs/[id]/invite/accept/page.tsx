'use client';

import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, Loader2, ShieldCheck } from 'lucide-react';
import { permissionLabel } from '@/lib/estate-invitation-permissions';
import PropatiBoxLogo from '@/components/brand/PropatiBoxLogo';

type InviteDetails = {
  email?: string | null;
  role: string;
  organisationName: string;
  permissions: unknown;
  scope: string;
  includeFutureProperties: boolean;
  message?: string | null;
  expiresAt?: string | null;
};

export default function OrganizationInviteAcceptPage() {
  const copyText = useTranslations();

  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const token = searchParams.get('token');
  const [details, setDetails] = useState<InviteDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [accepting, setAccepting] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token) {
      setError('This invitation link is missing its token.');
      setLoading(false);
      return;
    }
    fetch(`/api/orgs/${params.id}/invite/accept?token=${encodeURIComponent(token)}`)
      .then(async (response) => {
        const json = await response.json();
        if (!response.ok) throw new Error(json.message || json.error || copyText('workflow.invitation'));
        setDetails(json.data);
      })
      .catch((requestError) => setError(requestError instanceof Error ? requestError.message : copyText('workflow.invitation')))
      .finally(() => setLoading(false));
  }, [params.id, token]);

  const accept = async () => {
    if (!token) return;
    setAccepting(true);
    setError('');
    try {
      const response = await fetch(`/api/orgs/${params.id}/invite/accept?token=${encodeURIComponent(token)}`, { method: 'POST' });
      const json = await response.json();
      if (!response.ok) throw new Error(json.message || json.error || 'We could not accept this invitation.');
      setAccepted(true);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'We could not accept this invitation.');
    } finally {
      setAccepting(false);
    }
  };

  const permissions = Array.isArray(details?.permissions) ? details.permissions.filter((item): item is string => typeof item === 'string') : [];

  return (
    <main className="min-h-dvh bg-[#f7faf8] px-4 py-10 text-zinc-900 dark:bg-zinc-950 dark:text-white sm:px-6">
      <div className="mx-auto max-w-xl">
        <Link href="/" aria-label="PropatiBox home"><PropatiBoxLogo size="sm" variant="horizontal" href={null} /></Link>
        <section className="mt-8 rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900 sm:p-8">
          {loading ? <div className="flex items-center gap-3 text-sm text-zinc-500"><Loader2 className="h-4 w-4 animate-spin" />Loading invitation…</div> : accepted ? (
            <div className="text-center">
              <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
              <h1 className="mt-4 text-2xl font-semibold">You’re in</h1>
              <p className="mt-2 text-sm leading-6 text-zinc-600 dark:text-zinc-400">Your access to {details?.organisationName} is active. Open your dashboard to continue.</p>
              <Link href="/dashboard" className="mt-6 inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800">Open dashboard <ArrowRight className="h-4 w-4" /></Link>
            </div>
          ) : error ? <div role="alert"><h1 className="text-2xl font-semibold">Invitation unavailable</h1><p className="mt-2 text-sm leading-6 text-red-700 dark:text-red-300">{error}</p><Link href="/" className="mt-6 inline-flex text-sm font-semibold text-emerald-700 dark:text-emerald-300">Return home</Link></div> : details ? (
            <>
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300"><ShieldCheck className="h-5 w-5" /></div>
                <div><p className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">Workspace invitation</p><h1 className="mt-1 text-2xl font-semibold tracking-tight">Join {details.organisationName}</h1></div>
              </div>
              <p className="mt-5 text-sm leading-6 text-zinc-600 dark:text-zinc-400">You were invited as a {details.role === 'manager' ? 'property manager' : 'property owner'}. Review the access below before accepting.</p>
              {details.message && <blockquote className="mt-5 rounded-lg bg-zinc-50 p-4 text-sm leading-6 text-zinc-700 dark:bg-zinc-800/70 dark:text-zinc-300">{details.message}</blockquote>}
              <div className="mt-6 border-y border-zinc-200 py-5 dark:border-zinc-800"><p className="text-xs font-semibold uppercase tracking-[0.12em] text-zinc-500">Included access</p><ul className="mt-3 grid gap-2 sm:grid-cols-2">{permissions.map((permission) => <li key={permission} className="flex items-center gap-2 text-sm text-zinc-700 dark:text-zinc-300"><CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />{permissionLabel(permission)}</li>)}</ul><p className="mt-4 text-xs text-zinc-500">{details.scope === 'selected' ? 'Access is limited to selected properties.' : details.includeFutureProperties ? 'Access includes current and future properties.' : 'Access includes current properties only.'}</p></div>
              <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center"><button type="button" onClick={accept} disabled={accepting} className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60">{accepting && <Loader2 className="h-4 w-4 animate-spin" />}Accept invitation</button><Link href={`/sign-in?redirect_url=${encodeURIComponent(`/orgs/${params.id}/invite/accept?token=${token}`)}`} className="text-center text-sm font-semibold text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white">Sign in with a different account</Link></div>
              {error && <p role="alert" className="mt-4 text-sm text-red-700 dark:text-red-300">{error}</p>}
            </>
          ) : null}
        </section>
      </div>
    </main>
  );
}
