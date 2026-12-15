'use client';

import { useTranslations } from 'next-intl';
import { FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Check, Loader2, LockKeyhole, MessageSquareText, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';

type Method = 'totp' | 'recovery' | 'sms';
type SecurityStatus = { enrolled: boolean; smsBackupEnabled: boolean; profilePhone: string | null; policy: { required: boolean } };

async function readJson(response: Response) {
  return response.json().catch(() => ({}));
}

export default function TenantSecurityChallengeClient({ nextPath }: { nextPath: string }) {
  const copyText = useTranslations();

  const router = useRouter();
  const [method, setMethod] = useState<Method>('totp');
  const [status, setStatus] = useState<SecurityStatus | null>(null);
  const [code, setCode] = useState('');
  const [deviceName, setDeviceName] = useState('');
  const [rememberDevice, setRememberDevice] = useState(false);
  const [smsSent, setSmsSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const methods: { value: Method; label: string; detail: string }[] = [
    { value: 'totp', label: 'Authenticator app', detail: 'Enter the current six-digit code.' },
    { value: 'recovery', label: 'Recovery code', detail: 'Use one unused recovery code.' },
    ...(status?.smsBackupEnabled
      ? [{ value: 'sms' as const, label: 'Text message', detail: `Send a code to ${status.profilePhone || 'your verified phone'}.` }]
      : []),
  ];

  useEffect(() => {
    let active = true;
    fetch('/api/users/mfa', { cache: 'no-store' })
      .then(readJson)
      .then((json) => {
        if (!active) return;
        if (!json.success || !json.data) throw new Error(json.error || 'Security settings are unavailable.');
        const data = json.data as SecurityStatus;
        setStatus(data);
        if (!data.enrolled) {
          router.replace(data.policy.required ? '/dashboard/tenant/settings/mfa?required=1' : '/dashboard/tenant');
        }
      })
      .catch((err) => { if (active) setError(err instanceof Error ? err.message : 'Security settings are unavailable.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [router]);

  const requestSmsCode = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch('/api/users/mfa/sms-backup', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'send', purpose: 'challenge' }),
      });
      const json = await readJson(response);
      if (!response.ok) throw new Error(json.error || 'A text message code could not be sent.');
      setSmsSent(true);
      setNotice(`A one-time code was sent to ${json.data?.phone || 'your verified phone'}. It expires in 10 minutes.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'A text message code could not be sent.');
    } finally { setBusy(false); }
  };

  const verify = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch('/api/users/mfa/challenge', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ method, code, rememberDevice, deviceName: deviceName.trim() || undefined }),
      });
      const json = await readJson(response);
      if (!response.ok) throw new Error(json.error || 'We could not verify that code.');
      const safeNext = nextPath.startsWith('/dashboard/tenant/') && nextPath !== '/dashboard/tenant/security-check'
        ? nextPath
        : '/dashboard/tenant';
      router.replace(safeNext);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'We could not verify that code.');
    } finally { setBusy(false); }
  };

  if (loading) {
    return <div className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-white/[0.08] dark:bg-zinc-900"><div className="h-5 w-40 animate-pulse rounded bg-zinc-100 dark:bg-white/10" /><div className="mt-4 h-10 animate-pulse rounded-lg bg-zinc-100 dark:bg-white/10" /></div>;
  }

  return (
    <section className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-white/[0.08] dark:bg-zinc-900">
      <div className="border-b border-zinc-200 px-6 py-5 dark:border-white/[0.08]">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300"><LockKeyhole className="h-5 w-5" /></span>
          <div><p className="text-sm font-semibold text-zinc-950 dark:text-white">Verify it’s you</p><p className="mt-1 text-sm leading-6 text-zinc-600 dark:text-zinc-400">Enter a code from one of your registered security methods to continue to your account.</p></div>
        </div>
      </div>

      <form onSubmit={verify} className="space-y-5 p-6">
        <fieldset className="space-y-2">
          <legend className="mb-2 text-xs font-semibold text-zinc-700 dark:text-zinc-300">Choose a verification method</legend>
          {methods.map(({ value, label, detail }) => (
            <label key={value} className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors focus-within:ring-2 focus-within:ring-emerald-600 ${method === value ? 'border-emerald-600 bg-emerald-50/60 dark:border-emerald-500 dark:bg-emerald-500/[0.08]' : 'border-zinc-200 hover:bg-zinc-50 dark:border-white/[0.08] dark:hover:bg-white/[0.03]'}`}>
              <input type="radio" name="verification-method" value={value} checked={method === value} onChange={() => { setMethod(value); setCode(''); setError(null); setNotice(null); setSmsSent(false); }} className="mt-1 accent-emerald-600" />
              <span className="min-w-0"><span className="block text-sm font-medium text-zinc-900 dark:text-white">{label}</span><span className="mt-0.5 block text-xs leading-5 text-zinc-500 dark:text-zinc-400">{detail}</span></span>
            </label>
          ))}
        </fieldset>

        {method === 'sms' && !smsSent ? (
          <Button type="button" variant="outline" onClick={requestSmsCode} disabled={busy} className="w-full gap-2"><MessageSquareText className="h-4 w-4" />{busy ? 'Sending code…' : 'Send a text message code'}</Button>
        ) : (
          <div className="space-y-2">
            <label htmlFor="security-challenge-code" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">{method === 'recovery' ? 'Recovery code' : 'Six-digit code'}</label>
            <input id="security-challenge-code" value={code} onChange={(event) => setCode(method === 'totp' || method === 'sms' ? event.target.value.replace(/\D/g, '').slice(0, 6) : event.target.value.toUpperCase().slice(0, 32))} inputMode={method === 'recovery' ? 'text' : 'numeric'} autoComplete={method === 'recovery' ? 'off' : 'one-time-code'} autoFocus className="h-12 w-full rounded-lg border border-zinc-300 bg-white px-3 text-center font-mono text-xl tracking-[0.22em] text-zinc-950 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-white/10 dark:bg-zinc-950 dark:text-white" placeholder={method === 'recovery' ? 'XXXX-XXXX-XXXX' : '000000'} required />
          </div>
        )}

        <div className="space-y-3 rounded-lg bg-zinc-50 p-3 dark:bg-white/[0.03]">
          <label className="flex items-start gap-2.5 text-sm text-zinc-700 dark:text-zinc-300"><input type="checkbox" checked={rememberDevice} onChange={(event) => setRememberDevice(event.target.checked)} className="mt-0.5 accent-emerald-600" /><span>Trust this device for 30 days <span className="block text-xs leading-5 text-zinc-500 dark:text-zinc-400">Only select this on a device you control. You can revoke it later.</span></span></label>
          {rememberDevice && <input value={deviceName} onChange={(event) => setDeviceName(event.target.value.slice(0, 120))} maxLength={120} placeholder="Name this device (optional)" className="h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-white/10 dark:bg-zinc-950" />}
        </div>

        {notice && <p role="status" className="flex items-start gap-2 text-sm text-emerald-700 dark:text-emerald-300"><Check className="mt-0.5 h-4 w-4 shrink-0" />{notice}</p>}
        {error && <p role="alert" className="flex items-start gap-2 text-sm text-red-700 dark:text-red-300"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{error}</p>}

        <Button type="submit" disabled={busy || !code || (method === 'sms' && !smsSent)} className="w-full gap-2">{busy ? <><Loader2 className="h-4 w-4 animate-spin" />{copyText('workspace.verifying')}</> : <><ShieldCheck className="h-4 w-4" />Continue securely</>}</Button>
      </form>
      <div className="border-t border-zinc-200 px-6 py-4 dark:border-white/[0.08]"><p className="text-xs leading-5 text-zinc-500 dark:text-zinc-400">If you have lost access to all of your methods, use the account recovery process or <a href="mailto:support@propati.ng?subject=Account%20recovery" className="font-medium text-emerald-700 underline underline-offset-2 dark:text-emerald-300">contact Propatibox support</a>.</p></div>
    </section>
  );
}
