'use client';

import { useTranslations } from 'next-intl';
import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useUser } from '@clerk/nextjs';
import {
  AlertTriangle, ArrowDownToLine, ArrowRight, BadgeCheck, Check, CheckCircle2,
  ChevronDown, Clipboard, Clock3, Copy, KeyRound, Loader2,
  MapPin, MonitorSmartphone, RefreshCw, Shield,
  ShieldAlert, ShieldCheck, Smartphone, Trash2, X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/modal';
import { AccountPageHeader, AccountSection, ProgressBar, StatusPill, UnavailableState } from '@/components/tenant-account/AccountUI';

type MfaStatus = {
  enrolled: boolean;
  pendingEnrolment: boolean;
  pendingReplacement: boolean;
  enabledAt: string | null;
  lastUsedAt: string | null;
  recoveryCodesRemaining: number;
  recoveryCodesGeneratedAt: string | null;
  emailVerified: boolean;
  phoneVerified: boolean;
  profilePhone: string | null;
  smsBackupEnabled: boolean;
  smsBackupVerifiedAt: string | null;
  policy: { required: boolean; source: 'Propatibox' | 'optional'; organisationPoliciesSupported: boolean };
};

type Session = {
  id: string;
  current: boolean;
  deviceType: string | null;
  browser: string | null;
  location: string | null;
  ipAddress: string | null;
  createdAt: string | null;
  lastActiveAt: string | null;
  status: string;
};

type TrustedDevice = {
  id: string;
  name: string;
  userAgent: string | null;
  createdAt: string;
  lastUsedAt: string;
  expiresAt: string;
  current: boolean;
};

type SecurityEvent = {
  id: string;
  eventType: string;
  status: string;
  userAgent: string | null;
  createdAt: string;
  metadata: Record<string, unknown> | null;
};

type SecurityPage<T> = { items: T[]; page: number; hasNext: boolean };
type ConfirmAction =
  | { kind: 'regenerate' }
  | { kind: 'disable' }
  | { kind: 'revoke-session'; id: string; current: boolean }
  | { kind: 'revoke-other-sessions' }
  | { kind: 'remove-device'; id: string }
  | { kind: 'remove-all-devices' }
  | { kind: 'remove-passkey'; id: string }
  | { kind: 'remove-sms' };

const eventLabels: Record<string, string> = {
  mfa_enabled: 'Authenticator enabled',
  mfa_disabled: 'Authenticator disabled',
  authenticator_replaced: 'Authenticator replaced',
  mfa_challenge_passed: 'Multi-factor check completed',
  mfa_challenge_failed: 'Multi-factor check failed',
  recovery_codes_regenerated: 'Recovery codes regenerated',
  recovery_code_used: 'Recovery code used',
  trusted_device_added: 'Trusted device added',
  trusted_device_removed: 'Trusted device removed',
  session_revoked: 'Session revoked',
  passkey_added: 'Passkey added',
  passkey_removed: 'Passkey removed',
  phone_backup_added: 'SMS backup verified',
  phone_backup_removed: 'SMS backup removed',
  phone_backup_code_sent: 'SMS verification code sent',
  phone_backup_verification_failed: 'SMS backup verification failed',
  phone_verified: 'Phone number verified',
  password_changed: 'Password changed',
  sign_in: 'Successful sign-in',
};

const eventOptions = Object.entries(eventLabels).map(([value, label]) => ({ value, label }));

async function readJson(response: Response) {
  return response.json().catch(() => ({}));
}

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: 'no-store', ...init, headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) } });
  const json = await readJson(response);
  if (!response.ok) throw new Error(json.error || 'The security request could not be completed.');
  return json as T;
}

function dateLabel(value: string | Date | null | undefined, withTime = true) {
  if (!value) return 'Not recorded';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not recorded';
  return new Intl.DateTimeFormat('en-NG', withTime
    ? { dateStyle: 'medium', timeStyle: 'short' }
    : { dateStyle: 'medium' }).format(date);
}

function eventDeviceLabel(userAgent: string | null) {
  if (!userAgent) return null;
  const browser = /Edg\//.test(userAgent) ? 'Microsoft Edge'
    : /Firefox\//.test(userAgent) ? 'Firefox'
    : /Chrome\//.test(userAgent) ? 'Chrome'
    : /Safari\//.test(userAgent) && !/Chrome\//.test(userAgent) ? 'Safari'
    : null;
  const os = /Windows NT/.test(userAgent) ? 'Windows'
    : /Mac OS X/.test(userAgent) ? 'macOS'
    : /Android/.test(userAgent) ? 'Android'
    : /iPhone|iPad|iPod/.test(userAgent) ? 'iOS'
    : /Linux/.test(userAgent) ? 'Linux'
    : null;
  return [browser, os].filter(Boolean).join(' on ') || 'Device details recorded';
}

function formatEvent(event: SecurityEvent) {
  return eventLabels[event.eventType] || 'Security event';
}

export default function TenantSecurityClient({ initialEmailVerified }: { initialEmailVerified: boolean }) {
  const copyText = useTranslations();

  const router = useRouter();
  const { isLoaded: clerkLoaded, isSignedIn, user } = useUser();
  const [status, setStatus] = useState<MfaStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [sessionsError, setSessionsError] = useState<string | null>(null);
  const [devices, setDevices] = useState<TrustedDevice[]>([]);
  const [devicesLoading, setDevicesLoading] = useState(true);
  const [devicesError, setDevicesError] = useState<string | null>(null);
  const [activity, setActivity] = useState<SecurityPage<SecurityEvent>>({ items: [], page: 1, hasNext: false });
  const [activityLoading, setActivityLoading] = useState(true);
  const [activityError, setActivityError] = useState<string | null>(null);
  const [activityType, setActivityType] = useState('');
  const [activityStatus, setActivityStatus] = useState('');
  const [activityFrom, setActivityFrom] = useState('');
  const [activityTo, setActivityTo] = useState('');

  const [setupData, setSetupData] = useState<{ qrCode: string; manualEntryKey: string; expiresAt: string; replacing: boolean } | null>(null);
  const [setupBusy, setSetupBusy] = useState(false);
  const [setupCode, setSetupCode] = useState('');
  const [setupError, setSetupError] = useState<string | null>(null);
  const [replacementPrompt, setReplacementPrompt] = useState(false);
  const [replacementCode, setReplacementCode] = useState('');
  const [replacementError, setReplacementError] = useState<string | null>(null);
  const [newRecoveryCodes, setNewRecoveryCodes] = useState<string[]>([]);
  const [codesAcknowledged, setCodesAcknowledged] = useState(false);
  const [codesCopied, setCodesCopied] = useState(false);

  const [smsCode, setSmsCode] = useState('');
  const [smsSent, setSmsSent] = useState(false);
  const [smsBusy, setSmsBusy] = useState(false);
  const [smsError, setSmsError] = useState<string | null>(null);
  const [smsNotice, setSmsNotice] = useState<string | null>(null);
  const [reauthCode, setReauthCode] = useState('');
  const [reauthKind, setReauthKind] = useState<'disable' | 'regenerate' | 'remove-sms' | null>(null);
  const [reauthError, setReauthError] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [renameDeviceId, setRenameDeviceId] = useState<string | null>(null);
  const [renameDeviceValue, setRenameDeviceValue] = useState('');
  const [renamePasskeyId, setRenamePasskeyId] = useState<string | null>(null);
  const [renamePasskeyValue, setRenamePasskeyValue] = useState('');
  const [pageNotice, setPageNotice] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    setStatusLoading(true);
    setStatusError(null);
    try {
      const json = await api<{ success: boolean; data: MfaStatus }>('/api/users/mfa');
      setStatus(json.data);
      return json.data;
    } catch (error) {
      setStatusError(error instanceof Error ? error.message : 'Security settings could not be loaded.');
      return null;
    } finally { setStatusLoading(false); }
  }, []);

  const loadSessions = useCallback(async () => {
    setSessionsLoading(true);
    setSessionsError(null);
    try {
      const json = await api<{ success: boolean; data: Session[] }>('/api/users/security/sessions');
      setSessions(json.data);
    } catch (error) { setSessionsError(error instanceof Error ? error.message : 'Active sessions could not be loaded.'); }
    finally { setSessionsLoading(false); }
  }, []);

  const loadDevices = useCallback(async () => {
    setDevicesLoading(true);
    setDevicesError(null);
    try {
      const json = await api<{ success: boolean; data: TrustedDevice[] }>('/api/users/security/devices');
      setDevices(json.data);
    } catch (error) { setDevicesError(error instanceof Error ? error.message : 'Trusted devices could not be loaded.'); }
    finally { setDevicesLoading(false); }
  }, []);

  const loadActivity = useCallback(async (page = 1, append = false) => {
    setActivityLoading(true);
    setActivityError(null);
    const params = new URLSearchParams({ page: String(page), limit: '20' });
    if (activityType) params.set('type', activityType);
    if (activityStatus) params.set('status', activityStatus);
    if (activityFrom) params.set('from', activityFrom);
    if (activityTo) params.set('to', activityTo);
    try {
      const json = await api<{ success: boolean; data: SecurityEvent[]; pagination: { page: number; hasNext: boolean } }>(`/api/users/security/activity?${params.toString()}`);
      setActivity((current) => ({ items: append ? [...current.items, ...json.data] : json.data, page: json.pagination.page, hasNext: json.pagination.hasNext }));
    } catch (error) { setActivityError(error instanceof Error ? error.message : 'Security activity could not be loaded.'); }
    finally { setActivityLoading(false); }
  }, [activityType, activityStatus, activityFrom, activityTo]);

  useEffect(() => { void loadStatus(); }, [loadStatus]);
  useEffect(() => {
    if (!status) return;
    void Promise.all([loadSessions(), loadDevices(), loadActivity(1)]);
  }, [status, status?.enrolled, status?.policy.required, loadSessions, loadDevices, loadActivity]);

  const passkeys = useMemo(() => user?.passkeys || [], [user?.passkeys]);
  const passwordConfigured = Boolean(user?.passwordEnabled || user?.externalAccounts?.length || passkeys.length);
  const emailVerified = status?.emailVerified ?? initialEmailVerified;
  const hasBackupMethod = Boolean((status?.smsBackupEnabled || passkeys.length > 0));
  const checklist = [
    { label: 'Email verified', complete: emailVerified },
    { label: 'Sign-in method configured', complete: passwordConfigured },
    { label: 'Multi-factor authentication enabled', complete: Boolean(status?.enrolled) },
    { label: 'Recovery codes available', complete: Boolean(status?.enrolled && status.recoveryCodesRemaining > 0) },
    { label: 'Backup method registered', complete: hasBackupMethod },
  ];
  const completion = checklist.filter((item) => item.complete).length / checklist.length * 100;
  const overall = status?.policy.required && !status.enrolled
    ? { label: 'Action required', tone: 'attention' as const, message: 'Propatibox policy requires an authenticator before you can continue using your tenant account.' }
    : !emailVerified || (status?.enrolled && status.recoveryCodesRemaining === 0)
      ? { label: 'Needs attention', tone: 'attention' as const, message: !emailVerified ? 'Verify your email address in My Profile.' : 'Generate a new set of recovery codes while you still have your authenticator.' }
      : status?.enrolled || passkeys.length > 0
        ? { label: 'Protected', tone: 'verified' as const, message: 'An additional sign-in protection is configured. Keep your recovery methods current.' }
        : { label: 'Setup incomplete', tone: 'not_started' as const, message: 'Add an authenticator or passkey to strengthen sign-in protection.' };

  const startEnrollment = async (replacing = false) => {
    setSetupBusy(true);
    setSetupError(null);
    setReplacementError(null);
    try {
      const body = replacing ? { replace: true, code: replacementCode } : {};
      const json = await api<{ success: boolean; data: { qrCode: string; manualEntryKey: string; expiresAt: string; replacing: boolean } }>('/api/users/mfa/setup', {
        method: 'POST', body: JSON.stringify(body),
      });
      setSetupData(json.data);
      setSetupCode('');
      setReplacementPrompt(false);
      setReplacementCode('');
      setReauthError(null);
      setPageNotice(null);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Authenticator setup could not start.';
      if (replacing) setReplacementError(message); else setSetupError(message);
    } finally { setSetupBusy(false); }
  };

  const verifyEnrollment = async (event: FormEvent) => {
    event.preventDefault();
    if (!setupData) return;
    setSetupBusy(true);
    setSetupError(null);
    try {
      const json = await api<{ success: boolean; data: { recoveryCodes: string[]; replaced?: boolean } }>('/api/users/mfa/verify', {
        method: 'POST', body: JSON.stringify({ code: setupCode, replacement: setupData.replacing }),
      });
      setNewRecoveryCodes(json.data.recoveryCodes);
      setCodesAcknowledged(false);
      setSetupData(null);
      setSetupCode('');
      setPageNotice(json.data.replaced ? 'Authenticator replaced. Save your new recovery codes before leaving this page.' : 'Multi-factor authentication is enabled. Save your recovery codes before leaving this page.');
      await loadStatus();
      await Promise.all([loadSessions(), loadDevices(), loadActivity(1)]);
    } catch (error) {
      setSetupError(error instanceof Error ? error.message : 'The code could not be verified.');
    } finally { setSetupBusy(false); }
  };

  const copyCodes = async () => {
    try {
      await navigator.clipboard.writeText(newRecoveryCodes.join('\n'));
      setCodesCopied(true);
      window.setTimeout(() => setCodesCopied(false), 1800);
    } catch { setPageNotice('Clipboard access was blocked. Use Download codes to save a copy.'); }
  };

  const downloadCodes = () => {
    const blob = new Blob([`PropatiBox recovery codes\nGenerated ${new Date().toLocaleString('en-NG')}\n\n${newRecoveryCodes.join('\n')}\n`], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'propatibox-recovery-codes.txt';
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const finishSavingCodes = () => {
    if (!codesAcknowledged) return;
    setNewRecoveryCodes([]);
    setCodesAcknowledged(false);
    setPageNotice('Recovery codes saved. The plaintext codes will not be available again.');
  };

  const sendSmsCode = async () => {
    setSmsBusy(true); setSmsError(null); setSmsNotice(null);
    try {
      const json = await api<{ success: boolean; data: { phone: string; expiresInSeconds: number } }>('/api/users/mfa/sms-backup', {
        method: 'POST', body: JSON.stringify({ action: 'send', purpose: 'setup' }),
      });
      setSmsSent(true); setSmsCode('');
      setSmsNotice(`A verification code was sent to ${json.data.phone}. It expires in 10 minutes.`);
    } catch (error) { setSmsError(error instanceof Error ? error.message : 'A code could not be sent.'); }
    finally { setSmsBusy(false); }
  };

  const verifySmsCode = async (event: FormEvent) => {
    event.preventDefault(); setSmsBusy(true); setSmsError(null);
    try {
      await api('/api/users/mfa/sms-backup', { method: 'POST', body: JSON.stringify({ action: 'verify', code: smsCode }) });
      setSmsSent(false); setSmsCode(''); setSmsNotice('SMS backup is verified and enabled.');
      await loadStatus();
    } catch (error) { setSmsError(error instanceof Error ? error.message : 'The phone could not be verified.'); }
    finally { setSmsBusy(false); }
  };

  const createPasskey = async () => {
    if (!user || !isSignedIn) return;
    if (typeof window.PublicKeyCredential === 'undefined') { setPageNotice('This browser does not support passkey registration. Try a recent browser or device.'); return; }
    setActionBusy(true); setPageNotice(null);
    try {
      const passkey = await user.createPasskey();
      try {
        await api('/api/users/security/passkeys', { method: 'POST', body: JSON.stringify({ passkeyId: passkey.id }) });
        setPageNotice('Passkey registered.');
      } catch { setPageNotice('The passkey was registered, but its activity could not be recorded. Refresh the activity log later.'); }
      await user.reload();
      await loadActivity(1);
    } catch {
      setPageNotice('Passkey setup did not complete. Check browser support and your identity-provider settings, then try again.');
    } finally { setActionBusy(false); }
  };

  const savePasskeyName = async (passkeyId: string) => {
    const passkey = passkeys.find((item) => item.id === passkeyId);
    if (!passkey) return;
    setActionBusy(true);
    try {
      await passkey.update({ name: renamePasskeyValue.trim() || 'My passkey' });
      await user?.reload();
      setRenamePasskeyId(null);
      setPageNotice('Passkey name updated.');
    } catch { setPageNotice('The passkey name could not be changed.'); }
    finally { setActionBusy(false); }
  };

  const disableMfa = async () => {
    setActionBusy(true); setReauthError(null);
    try {
      await api('/api/users/mfa', { method: 'DELETE', body: JSON.stringify({ code: reauthCode }) });
      setReauthKind(null); setReauthCode(''); setSetupData(null); setPageNotice('Authenticator disabled.');
      await loadStatus();
      await Promise.all([loadDevices(), loadSessions()]);
    } catch (error) { setReauthError(error instanceof Error ? error.message : 'MFA could not be disabled.'); }
    finally { setActionBusy(false); }
  };

  const regenerateCodes = async () => {
    setActionBusy(true); setReauthError(null);
    try {
      const json = await api<{ success: boolean; data: { recoveryCodes: string[] } }>('/api/users/mfa/recovery-codes', {
        method: 'POST', body: JSON.stringify({ code: reauthCode }),
      });
      setNewRecoveryCodes(json.data.recoveryCodes); setCodesAcknowledged(false); setReauthKind(null); setReauthCode('');
      setPageNotice('Recovery codes regenerated. Previous codes are invalid. Save the new set before leaving this page.');
      await loadStatus(); await loadActivity(1);
    } catch (error) { setReauthError(error instanceof Error ? error.message : 'Recovery codes could not be regenerated.'); }
    finally { setActionBusy(false); }
  };

  const removeSmsBackup = async () => {
    setActionBusy(true); setReauthError(null);
    try {
      await api('/api/users/mfa/sms-backup', { method: 'POST', body: JSON.stringify({ action: 'disable', code: reauthCode }) });
      setReauthKind(null); setReauthCode(''); setPageNotice('SMS backup removed.'); await loadStatus(); await loadActivity(1);
    } catch (error) { setReauthError(error instanceof Error ? error.message : 'SMS backup could not be removed.'); }
    finally { setActionBusy(false); }
  };

  const executeConfirmation = async () => {
    if (!confirmAction) return;
    const action = confirmAction;
    setConfirmAction(null);
    if (action.kind === 'regenerate') { setReauthKind('regenerate'); setReauthCode(''); setReauthError(null); return; }
    if (action.kind === 'disable') { setReauthKind('disable'); setReauthCode(''); setReauthError(null); return; }
    if (action.kind === 'remove-sms') { setReauthKind('remove-sms'); setReauthCode(''); setReauthError(null); return; }

    setActionBusy(true);
    try {
      if (action.kind === 'revoke-other-sessions') {
        const json = await api<{ data: { revoked: number; failed: number } }>('/api/users/security/sessions', { method: 'DELETE', body: JSON.stringify({ allOtherSessions: true }) });
        setPageNotice(`${json.data.revoked} other session${json.data.revoked === 1 ? '' : 's'} revoked.`);
        await loadSessions(); await loadActivity(1);
      }
      if (action.kind === 'revoke-session') {
        await api(`/api/users/security/sessions`, { method: 'DELETE', body: JSON.stringify({ sessionId: action.id }) });
        if (action.current) { router.replace('/sign-in'); return; }
        setPageNotice('Session revoked.'); await loadSessions(); await loadActivity(1);
      }
      if (action.kind === 'remove-device') {
        await api(`/api/users/security/devices/${encodeURIComponent(action.id)}`, { method: 'DELETE' });
        setPageNotice('Trusted device removed.'); await loadDevices(); await loadActivity(1);
      }
      if (action.kind === 'remove-all-devices') {
        const json = await api<{ data: { revoked: number } }>('/api/users/security/devices', { method: 'DELETE' });
        setPageNotice(`${json.data.revoked} trusted device${json.data.revoked === 1 ? '' : 's'} revoked.`); await loadDevices(); await loadActivity(1);
      }
      if (action.kind === 'remove-passkey') {
        await api(`/api/users/security/passkeys/${encodeURIComponent(action.id)}`, { method: 'DELETE' });
        await user?.reload(); setPageNotice('Passkey removed.'); await loadActivity(1);
      }
    } catch (error) {
      setPageNotice(error instanceof Error ? error.message : 'The security change could not be completed.');
    } finally { setActionBusy(false); }
  };

  const confirmation = useMemo(() => {
    if (!confirmAction) return null;
    switch (confirmAction.kind) {
      case 'regenerate': return { title: 'Regenerate recovery codes?', description: 'Every existing recovery code will become invalid. You will see the new codes once and need to save them.', confirmLabel: 'Continue' };
      case 'disable': return { title: 'Disable multi-factor authentication?', description: 'Your account will lose its authenticator protection. You will need to enter a current authenticator code to confirm.', confirmLabel: 'Continue' };
      case 'revoke-session': return { title: confirmAction.current ? 'Sign out this device?' : 'Sign out this session?', description: 'The identity provider will revoke this session. The device will need to sign in again.', confirmLabel: confirmAction.current ? 'Sign out' : 'Revoke session' };
      case 'revoke-other-sessions': return { title: 'Sign out all other sessions?', description: 'Every other active session will be revoked. This device stays signed in.', confirmLabel: 'Sign out other sessions' };
      case 'remove-device': return { title: 'Remove this trusted device?', description: 'This device will need an additional verification step the next time it signs in.', confirmLabel: 'Remove device' };
      case 'remove-all-devices': return { title: 'Revoke all trusted devices?', description: 'Every saved device will need an additional verification step the next time it signs in.', confirmLabel: 'Revoke all devices' };
      case 'remove-passkey': return { title: 'Remove this passkey?', description: 'It can no longer be used to sign in. You may need another method to access your account.', confirmLabel: 'Remove passkey' };
      case 'remove-sms': return { title: 'Remove SMS backup?', description: 'Text message codes will no longer be available as a fallback. Enter your authenticator code to confirm.', confirmLabel: 'Continue' };
    }
  }, [confirmAction]);

  const renameDevice = async (deviceId: string) => {
    setActionBusy(true);
    try {
      await api(`/api/users/security/devices/${encodeURIComponent(deviceId)}`, { method: 'PATCH', body: JSON.stringify({ name: renameDeviceValue.trim() }) });
      setRenameDeviceId(null); setPageNotice('Trusted device name updated.'); await loadDevices();
    } catch (error) { setDevicesError(error instanceof Error ? error.message : 'The device name could not be saved.'); }
    finally { setActionBusy(false); }
  };

  const statusBadge = statusError
    ? <StatusPill status="attention">Unable to check</StatusPill>
    : <StatusPill status={overall.tone}>{overall.label}</StatusPill>;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <AccountPageHeader
        title={copyText('navigation.accountSecurity')}
        description="Manage sign-in methods and review devices with access to your account."
        actions={!status?.enrolled && <Button asChild><a href="#authenticator" className="gap-2"><ShieldCheck className="h-4 w-4" />Set up MFA</a></Button>}
      />

      {pageNotice && <div role="status" className="flex items-start justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-200"><span>{pageNotice}</span><button type="button" onClick={() => setPageNotice(null)} aria-label={copyText('workspace.dismissMessage')} className="rounded p-1 hover:bg-emerald-100 dark:hover:bg-emerald-500/15"><X className="h-4 w-4" /></button></div>}

      <AccountSection title="Account Security Overview" description="A live summary based on your current account settings. Recommendations are optional unless a policy says otherwise.">
        <div className="grid gap-6 p-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(280px,0.8fr)]">
          <div>
            <div className="flex flex-wrap items-center gap-3">{statusBadge}<span className="text-sm text-zinc-600 dark:text-zinc-400">{statusLoading ? 'Refreshing security status…' : overall.message}</span></div>
            {statusError && <p role="alert" className="mt-3 text-sm text-red-700 dark:text-red-300">{statusError} <button type="button" onClick={() => void loadStatus()} className="font-semibold underline underline-offset-2">{copyText('common.retry')}</button></p>}
            <div className="mt-5 max-w-xl"><ProgressBar value={completion} label={`Security recommendations · ${checklist.filter((item) => item.complete).length} of ${checklist.length} complete`} /></div>
            <ul className="mt-4 grid gap-x-6 gap-y-2 text-xs sm:grid-cols-2">
              {checklist.map((item) => <li key={item.label} className="flex items-center gap-2"><span className={item.complete ? 'text-emerald-700 dark:text-emerald-300' : 'text-zinc-400'}>{item.complete ? <CheckCircle2 className="h-4 w-4" /> : <Clock3 className="h-4 w-4" />}</span><span className={item.complete ? 'text-zinc-700 dark:text-zinc-300' : 'text-zinc-500'}>{item.label}{!item.complete && item.label === 'Backup method registered' ? ' · optional' : ''}</span></li>)}
            </ul>
            <p className="mt-3 text-xs text-zinc-500 dark:text-zinc-400">The progress score reflects account settings only. It is not a security guarantee.</p>
          </div>
          <dl className="grid gap-3 border-t border-zinc-200 pt-4 text-sm dark:border-white/[0.08] lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
            <div className="flex items-start justify-between gap-4"><dt className="text-zinc-500">Last successful login</dt><dd className="text-right font-medium text-zinc-800 dark:text-zinc-200">{clerkLoaded ? dateLabel(user?.lastSignInAt) : copyText('common.loading')}</dd></div>
            <div className="flex items-start justify-between gap-4"><dt className="text-zinc-500">Last security review</dt><dd className="text-right font-medium text-zinc-800 dark:text-zinc-200">{copyText('common.notRecorded')}</dd></div>
            <div className="flex items-start justify-between gap-4"><dt className="text-zinc-500">MFA policy</dt><dd className="text-right font-medium text-zinc-800 dark:text-zinc-200">{statusLoading ? copyText('common.loading') : status?.policy.required ? 'Required by Propatibox' : copyText('common.optional')}</dd></div>
          </dl>
        </div>
      </AccountSection>

      <section aria-label="Security summary" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <a href="#authenticator" className="group rounded-xl border border-zinc-200 bg-white p-4 transition-colors hover:border-emerald-300 hover:bg-emerald-50/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:border-white/[0.08] dark:bg-zinc-900/60 dark:hover:border-emerald-500/30 dark:hover:bg-emerald-500/[0.04]">
          <span className={`flex h-9 w-9 items-center justify-center rounded-lg ${status?.enrolled ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300' : 'bg-zinc-100 text-zinc-500 dark:bg-white/[0.06]'}`}><ShieldCheck className="h-4 w-4" /></span>
          <p className="mt-3 text-xs font-medium text-zinc-500">Authenticator app</p><p className="mt-1 font-semibold text-zinc-950 dark:text-white">{statusLoading ? copyText('common.loading') : status?.enrolled ? copyText('workspace.enabled') : copyText('operations.notEnabled')}</p><p className="mt-1 text-xs text-zinc-500">{status?.enabledAt ? `Enabled ${dateLabel(status.enabledAt, false)}` : 'Time-based verification codes'}</p>
        </a>
        <a href="#recovery-codes" className="group rounded-xl border border-zinc-200 bg-white p-4 transition-colors hover:border-emerald-300 hover:bg-emerald-50/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:border-white/[0.08] dark:bg-zinc-900/60 dark:hover:border-emerald-500/30 dark:hover:bg-emerald-500/[0.04]">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-zinc-100 text-zinc-600 dark:bg-white/[0.06] dark:text-zinc-300"><KeyRound className="h-4 w-4" /></span>
          <p className="mt-3 text-xs font-medium text-zinc-500">{copyText('operations.recoveryCodes')}</p><p className="mt-1 font-semibold text-zinc-950 dark:text-white">{status?.enrolled ? `${status.recoveryCodesRemaining} unused` : 'After MFA setup'}</p><p className="mt-1 text-xs text-zinc-500">Single-use access codes</p>
        </a>
        <a href="#backup-methods" className="group rounded-xl border border-zinc-200 bg-white p-4 transition-colors hover:border-emerald-300 hover:bg-emerald-50/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:border-white/[0.08] dark:bg-zinc-900/60 dark:hover:border-emerald-500/30 dark:hover:bg-emerald-500/[0.04]">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-zinc-100 text-zinc-600 dark:bg-white/[0.06] dark:text-zinc-300"><Smartphone className="h-4 w-4" /></span>
          <p className="mt-3 text-xs font-medium text-zinc-500">Backup phone</p><p className="mt-1 font-semibold text-zinc-950 dark:text-white">{status?.smsBackupEnabled ? copyText('common.verified') : status?.phoneVerified ? copyText('operations.notEnabled') : copyText('common.notVerified')}</p><p className="mt-1 text-xs text-zinc-500">{status?.profilePhone || 'Manage your phone in My Profile'}</p>
        </a>
        <a href="#security-policy" className="group rounded-xl border border-zinc-200 bg-white p-4 transition-colors hover:border-emerald-300 hover:bg-emerald-50/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:border-white/[0.08] dark:bg-zinc-900/60 dark:hover:border-emerald-500/30 dark:hover:bg-emerald-500/[0.04]">
          <span className={`flex h-9 w-9 items-center justify-center rounded-lg ${status?.policy.required ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300' : 'bg-zinc-100 text-zinc-500 dark:bg-white/[0.06]'}`}><Shield className="h-4 w-4" /></span>
          <p className="mt-3 text-xs font-medium text-zinc-500">Security policy</p><p className="mt-1 font-semibold text-zinc-950 dark:text-white">{status?.policy.required ? 'MFA required' : 'MFA optional'}</p><p className="mt-1 text-xs text-zinc-500">{status?.policy.required ? 'Set by Propatibox' : 'Tenant setting'}</p>
        </a>
      </section>

      <AccountSection title="Authenticator App" description="Time-based one-time passwords add a second check after your normal sign-in. Compatible apps include Google Authenticator, Microsoft Authenticator and other standards-based authenticator apps. These apps are independent of Propatibox.">
        <div id="authenticator" className="scroll-mt-24 p-5">
          {status?.enrolled ? (
            <div className="space-y-4">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3"><span className="mt-0.5 text-emerald-700 dark:text-emerald-300"><BadgeCheck className="h-5 w-5" /></span><div><p className="text-sm font-semibold text-zinc-900 dark:text-white">Authenticator active</p><p className="mt-1 text-xs text-zinc-500">{copyText('workspace.enabled')} {dateLabel(status.enabledAt)}{status.lastUsedAt ? ` · Last verified ${dateLabel(status.lastUsedAt)}` : ''}</p></div></div>
                {!setupData && <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" onClick={() => { setReplacementPrompt((open) => !open); setReplacementError(null); }} disabled={setupBusy}><RefreshCw className="mr-2 h-4 w-4" />Replace authenticator</Button><Button type="button" variant="destructive" onClick={() => setConfirmAction({ kind: 'disable' })} disabled={setupBusy}>{copyText('workflow.disableMfa')}</Button></div>}
              </div>
              {replacementPrompt && !setupData && <div className="max-w-xl rounded-lg border border-zinc-200 bg-zinc-50 p-4 dark:border-white/[0.08] dark:bg-white/[0.03]"><p className="text-sm font-medium text-zinc-900 dark:text-white">Confirm with your current authenticator</p><p className="mt-1 text-xs leading-5 text-zinc-500">Your current authenticator remains active until the replacement code is verified.</p><div className="mt-3 flex flex-col gap-2 sm:flex-row"><input aria-label="Current authenticator code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={replacementCode} onChange={(event) => setReplacementCode(event.target.value.replace(/\D/g, '').slice(0, 6))} className="h-10 w-full max-w-[200px] rounded-lg border border-zinc-300 bg-white px-3 text-center font-mono text-sm tracking-[0.2em] dark:border-white/10 dark:bg-zinc-950" placeholder="000000" /><Button type="button" onClick={() => void startEnrollment(true)} disabled={setupBusy || replacementCode.length !== 6}>{setupBusy ? 'Starting…' : 'Continue replacement'}</Button><Button type="button" variant="ghost" onClick={() => setReplacementPrompt(false)}>{copyText('common.cancel')}</Button></div>{replacementError && <p role="alert" className="mt-2 text-sm text-red-700 dark:text-red-300">{replacementError}</p>}</div>}
            </div>
          ) : setupData ? (
            <div className="grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
              <div className="flex flex-col items-center rounded-lg bg-white p-3 dark:bg-zinc-950"><img src={setupData.qrCode} alt="Authenticator setup QR code" className="h-52 w-52 max-w-full" /><p className="mt-2 text-center text-xs leading-5 text-zinc-500">Scan using your authenticator app.</p></div>
              <div className="space-y-4">
                <div><h3 className="text-sm font-semibold text-zinc-900 dark:text-white">{setupData.replacing ? 'Verify the replacement' : 'Connect your authenticator'}</h3><p className="mt-1 text-xs leading-5 text-zinc-500">{setupData.replacing ? 'Add this new key to your authenticator, then verify a code. The existing authenticator stays active until this step succeeds.' : 'Scan the QR code, then enter the six-digit code shown by your app. Setup expires at ' + dateLabel(setupData.expiresAt) + '.'}</p></div>
                <details className="rounded-lg border border-zinc-200 p-3 dark:border-white/[0.08]"><summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-medium text-zinc-800 dark:text-zinc-200">Can’t scan the QR code?<ChevronDown className="h-4 w-4" /></summary><div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center"><code className="min-w-0 break-all rounded-md bg-zinc-100 px-3 py-2 font-mono text-xs text-zinc-800 dark:bg-white/[0.06] dark:text-zinc-200">{setupData.manualEntryKey}</code><button type="button" onClick={() => void navigator.clipboard.writeText(setupData.manualEntryKey)} className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg border border-zinc-200 px-3 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-white/10 dark:text-zinc-300 dark:hover:bg-white/[0.05]"><Copy className="h-3.5 w-3.5" />Copy key</button></div></details>
                <form onSubmit={verifyEnrollment} className="max-w-md space-y-3"><label htmlFor="mfa-setup-code" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">Six-digit verification code</label><input id="mfa-setup-code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={setupCode} onChange={(event) => setSetupCode(event.target.value.replace(/\D/g, '').slice(0, 6))} className="h-12 w-full rounded-lg border border-zinc-300 bg-white px-3 text-center font-mono text-xl tracking-[0.25em] text-zinc-950 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-white/10 dark:bg-zinc-950 dark:text-white" placeholder="000000" required /><p className="text-xs text-zinc-500">You can paste the complete code into this field.</p>{setupError && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{setupError}</p>}<div className="flex flex-wrap gap-2"><Button type="submit" disabled={setupBusy || setupCode.length !== 6} className="gap-2">{setupBusy ? <><Loader2 className="h-4 w-4 animate-spin" />{copyText('workspace.verifying')}</> : 'Verify and enable'}</Button><Button type="button" variant="outline" onClick={() => { setSetupData(null); setSetupCode(''); setSetupError(null); }}>Cancel setup</Button></div></form>
              </div>
            </div>
          ) : statusLoading ? (
            <div className="space-y-3"><div className="h-5 w-40 animate-pulse rounded bg-zinc-100 dark:bg-white/10" /><div className="h-10 w-48 animate-pulse rounded bg-zinc-100 dark:bg-white/10" /></div>
          ) : (
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div><p className="text-sm font-semibold text-zinc-900 dark:text-white">Add an authenticator app</p><p className="mt-1 max-w-xl text-xs leading-5 text-zinc-500">Once you verify the first code, Propatibox will enable MFA and issue recovery codes. Your setup key is protected and shown only during enrollment.</p>{status?.pendingEnrolment && <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">An earlier setup expired or was interrupted. Starting again will replace its unverified key.</p>}{status?.policy.required && <p className="mt-2 text-xs font-semibold text-amber-800 dark:text-amber-300">MFA is required by Propatibox policy for this account.</p>}</div><Button type="button" onClick={() => void startEnrollment(false)} disabled={setupBusy}>{setupBusy ? copyText('common.preparing') : status?.pendingEnrolment ? 'Restart setup' : 'Enable MFA'}</Button></div>
          )}

          {newRecoveryCodes.length > 0 && <div className="mt-6 rounded-lg border border-amber-300 bg-amber-50 p-4 dark:border-amber-500/25 dark:bg-amber-500/[0.08]"><div className="flex items-start gap-3"><AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-amber-300" /><div className="min-w-0 flex-1"><h3 className="text-sm font-semibold text-amber-950 dark:text-amber-100">Save your recovery codes now</h3><p className="mt-1 text-xs leading-5 text-amber-900/80 dark:text-amber-200/80">Each code works once. They are stored as hashes, so Propatibox cannot show them again after you leave this screen.</p><div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">{newRecoveryCodes.map((code) => <code key={code} className="rounded-md border border-amber-200 bg-white px-3 py-2 font-mono text-sm tracking-wide text-zinc-900 dark:border-amber-500/20 dark:bg-zinc-950 dark:text-zinc-100">{code}</code>)}</div><div className="mt-4 flex flex-wrap gap-2"><Button type="button" variant="outline" size="sm" onClick={() => void copyCodes()} className="gap-2">{codesCopied ? <Check className="h-4 w-4" /> : <Clipboard className="h-4 w-4" />}{codesCopied ? copyText('workspace.copied') : 'Copy codes'}</Button><Button type="button" variant="outline" size="sm" onClick={downloadCodes} className="gap-2"><ArrowDownToLine className="h-4 w-4" />Download codes</Button></div><label className="mt-4 flex items-start gap-2 text-xs font-medium text-amber-950 dark:text-amber-100"><input type="checkbox" checked={codesAcknowledged} onChange={(event) => setCodesAcknowledged(event.target.checked)} className="mt-0.5 accent-amber-700" />I have saved these codes somewhere safe.</label><Button type="button" size="sm" disabled={!codesAcknowledged} onClick={finishSavingCodes} className="mt-3">{copyText('workspace.done')}</Button></div></div></div>}
        </div>
      </AccountSection>

      <AccountSection title="Passkeys and security keys" description="Passkeys are phishing-resistant credentials managed by your sign-in provider. Registration and removal use the Clerk account currently signed in to this page.">
        <div className="p-5">
          {!clerkLoaded ? <div className="h-10 animate-pulse rounded-lg bg-zinc-100 dark:bg-white/10" /> : passkeys.length ? <div className="divide-y divide-zinc-200 dark:divide-white/[0.08]">{passkeys.map((passkey) => <div key={passkey.id} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"><div className="flex items-start gap-3"><span className="mt-0.5 text-zinc-500"><KeyRound className="h-4 w-4" /></span><div className="min-w-0"><p className="text-sm font-semibold text-zinc-900 dark:text-white">{passkey.name || 'Unnamed passkey'}</p><p className="mt-1 text-xs text-zinc-500">{copyText('workspace.added')} {dateLabel(passkey.createdAt)} · Last used {dateLabel(passkey.lastUsedAt)}</p></div></div><div className="flex flex-wrap gap-2">{renamePasskeyId === passkey.id ? <><input aria-label="Passkey name" value={renamePasskeyValue} onChange={(event) => setRenamePasskeyValue(event.target.value.slice(0, 120))} className="h-9 min-w-[160px] rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-white/10 dark:bg-zinc-950" /><Button type="button" size="sm" onClick={() => void savePasskeyName(passkey.id)} disabled={actionBusy}>Save name</Button><Button type="button" variant="ghost" size="sm" onClick={() => setRenamePasskeyId(null)}>{copyText('common.cancel')}</Button></> : <><Button type="button" variant="outline" size="sm" onClick={() => { setRenamePasskeyId(passkey.id); setRenamePasskeyValue(passkey.name || ''); }}>Rename</Button><Button type="button" variant="outline" size="sm" onClick={() => setConfirmAction({ kind: 'remove-passkey', id: passkey.id })} disabled={actionBusy}><Trash2 className="mr-2 h-3.5 w-3.5" />{copyText('common.remove')}</Button></>}</div></div>)}</div> : <div className="space-y-4"><p className="text-sm text-zinc-600 dark:text-zinc-400">No passkeys are registered to this account.</p><Button type="button" onClick={() => void createPasskey()} disabled={actionBusy || !isSignedIn}>{actionBusy ? 'Waiting for your device…' : 'Register a passkey'}</Button></div>}
          {passkeys.length > 0 && <Button type="button" variant="outline" onClick={() => void createPasskey()} disabled={actionBusy || !isSignedIn} className="mt-4">{actionBusy ? 'Waiting for your device…' : 'Register another passkey'}</Button>}
          <p className="mt-4 text-xs leading-5 text-zinc-500">Hardware security keys can be registered as passkeys when the browser and security key support WebAuthn. Passkey sign-in availability depends on your identity-provider configuration and device.</p>
        </div>
      </AccountSection>

      <AccountSection title="Backup authentication methods" description="SMS is a fallback and is less secure than an authenticator app or passkey. Your phone number remains managed in My Profile; this section only controls whether it can receive security codes.">
        <div id="backup-methods" className="scroll-mt-24 p-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between"><div className="flex items-start gap-3"><span className="mt-0.5 text-zinc-500"><Smartphone className="h-5 w-5" /></span><div><p className="text-sm font-semibold text-zinc-900 dark:text-white">SMS backup</p><p className="mt-1 text-xs leading-5 text-zinc-500">{status?.profilePhone ? `Profile phone ${status.profilePhone}` : 'No phone number is on your profile.'}{status?.smsBackupEnabled && status.smsBackupVerifiedAt ? ` · Verified ${dateLabel(status.smsBackupVerifiedAt, false)}` : ''}</p></div></div><div className="flex flex-wrap gap-2">{status?.smsBackupEnabled ? <><StatusPill status="verified">{copyText('common.verified')}</StatusPill><Button type="button" variant="outline" size="sm" onClick={() => setConfirmAction({ kind: 'remove-sms' })}>Remove SMS backup</Button></> : status?.phoneVerified ? <Button type="button" variant="outline" onClick={() => void sendSmsCode()} disabled={smsBusy}>{smsBusy ? copyText('common.sending') : smsSent ? 'Send another code' : 'Verify phone for SMS backup'}</Button> : <Button type="button" variant="outline" asChild><Link href="/dashboard/tenant/profile">Manage phone in My Profile</Link></Button>}</div></div>
          {!status?.phoneVerified && <p className="mt-3 text-xs text-zinc-500">Add and verify a phone number in <Link href="/dashboard/tenant/profile" className="font-semibold text-emerald-700 underline underline-offset-2 dark:text-emerald-300">{copyText('navigation.myProfile')}</Link> first. This avoids keeping a separate profile phone form here.</p>}
          {smsNotice && <p role="status" className="mt-3 text-sm text-emerald-700 dark:text-emerald-300">{smsNotice}</p>}
          {smsError && <p role="alert" className="mt-3 text-sm text-red-700 dark:text-red-300">{smsError}</p>}
          {smsSent && !status?.smsBackupEnabled && <form onSubmit={verifySmsCode} className="mt-4 flex flex-col gap-2 sm:max-w-md sm:flex-row"><input aria-label="SMS verification code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={smsCode} onChange={(event) => setSmsCode(event.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="6-digit code" className="h-10 min-w-0 flex-1 rounded-lg border border-zinc-300 bg-white px-3 text-center font-mono text-sm tracking-[0.2em] dark:border-white/10 dark:bg-zinc-950" /><Button type="submit" disabled={smsBusy || smsCode.length !== 6}>{smsBusy ? copyText('workspace.verifying') : 'Verify number'}</Button></form>}
          {status?.smsBackupEnabled && <p className="mt-3 text-xs text-zinc-500">SMS is a recovery fallback. Propatibox will not use it as your default authenticator.</p>}
        </div>
      </AccountSection>

      <AccountSection title={copyText('operations.recoveryCodes')} description="Recovery codes are single-use and stored as one-way hashes. Plaintext is shown only when a set is generated.">
        <div id="recovery-codes" className="scroll-mt-24 p-5">
          {!status?.enrolled ? <p className="text-sm text-zinc-600 dark:text-zinc-400">Recovery codes become available after you enable multi-factor authentication.</p> : <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div><p className="text-sm font-semibold text-zinc-900 dark:text-white">{status.recoveryCodesRemaining} unused code{status.recoveryCodesRemaining === 1 ? '' : 's'}</p><p className="mt-1 text-xs text-zinc-500">{status.recoveryCodesGeneratedAt ? `Last generated ${dateLabel(status.recoveryCodesGeneratedAt)}` : 'No generation date is available.'} · Each code can be used once.</p>{status.recoveryCodesRemaining === 0 && <p className="mt-2 text-xs font-medium text-amber-700 dark:text-amber-300">Generate a new set now. Your authenticator is still active.</p>}</div><Button type="button" variant="outline" onClick={() => setConfirmAction({ kind: 'regenerate' })} disabled={actionBusy}><RefreshCw className="mr-2 h-4 w-4" />{status.recoveryCodesRemaining ? 'Regenerate codes' : 'Generate codes'}</Button></div>}
        </div>
      </AccountSection>

      <AccountSection title="Trusted Devices" description="A trusted device is remembered for up to 30 days after a successful verification. It is separate from your active sessions.">
        <div className="p-5">
          {devicesLoading ? <div className="space-y-3"><div className="h-12 animate-pulse rounded-lg bg-zinc-100 dark:bg-white/10" /><div className="h-12 animate-pulse rounded-lg bg-zinc-100 dark:bg-white/10" /></div> : devicesError ? <div><p role="alert" className="text-sm text-red-700 dark:text-red-300">{devicesError}</p><Button type="button" variant="outline" size="sm" onClick={() => void loadDevices()} className="mt-3">{copyText('common.retry')}</Button></div> : devices.length ? <><div className="mb-4 flex justify-end"><Button type="button" variant="outline" size="sm" onClick={() => setConfirmAction({ kind: 'remove-all-devices' })}>Revoke all trusted devices</Button></div><div className="divide-y divide-zinc-200 dark:divide-white/[0.08]">{devices.map((device) => <div key={device.id} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"><div className="flex min-w-0 items-start gap-3"><MonitorSmartphone className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500" /><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><p className="text-sm font-semibold text-zinc-900 dark:text-white">{device.name}</p>{device.current && <StatusPill status="active">This device</StatusPill>}</div><p className="mt-1 text-xs text-zinc-500">{copyText('workspace.added')} {dateLabel(device.createdAt)} · Last activity {dateLabel(device.lastUsedAt)}</p><p className="mt-1 text-xs text-zinc-500">Trust expires {dateLabel(device.expiresAt, false)} · {device.userAgent ? 'Browser details recorded' : 'Browser details unavailable'}</p></div></div><div className="flex flex-wrap gap-2">{renameDeviceId === device.id ? <><input aria-label="Trusted device name" value={renameDeviceValue} onChange={(event) => setRenameDeviceValue(event.target.value.slice(0, 120))} className="h-9 min-w-[150px] rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-white/10 dark:bg-zinc-950" /><Button type="button" size="sm" onClick={() => void renameDevice(device.id)} disabled={actionBusy}>{copyText('common.save')}</Button><Button type="button" variant="ghost" size="sm" onClick={() => setRenameDeviceId(null)}>{copyText('common.cancel')}</Button></> : <><Button type="button" variant="outline" size="sm" onClick={() => { setRenameDeviceId(device.id); setRenameDeviceValue(device.name); }}>Rename</Button><Button type="button" variant="outline" size="sm" onClick={() => setConfirmAction({ kind: 'remove-device', id: device.id })}><Trash2 className="mr-2 h-3.5 w-3.5" />Revoke trust</Button></>}</div></div>)}</div></> : <UnavailableState title="No trusted devices" description="When you pass a verification challenge, you can choose to trust that device for 30 days. Devices remain separate from active sessions." />}
        </div>
      </AccountSection>

      <AccountSection title={copyText('account.activeSessions')} description="Sessions are listed by your sign-in provider. Device, browser, location and IP details appear only when the provider supplies them.">
        <div className="p-5">
          {sessionsLoading ? <div className="space-y-3"><div className="h-16 animate-pulse rounded-lg bg-zinc-100 dark:bg-white/10" /><div className="h-16 animate-pulse rounded-lg bg-zinc-100 dark:bg-white/10" /></div> : sessionsError ? <div><p role="alert" className="text-sm text-red-700 dark:text-red-300">{sessionsError}</p><Button type="button" variant="outline" size="sm" onClick={() => void loadSessions()} className="mt-3">{copyText('common.retry')}</Button></div> : sessions.length ? <><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-zinc-500">{sessions.length} active session{sessions.length === 1 ? '' : 's'}</p>{sessions.some((session) => !session.current) && <Button type="button" variant="outline" size="sm" onClick={() => setConfirmAction({ kind: 'revoke-other-sessions' })}>Sign out all other sessions</Button>}</div><div className="divide-y divide-zinc-200 dark:divide-white/[0.08]">{sessions.map((session) => <div key={session.id} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between"><div className="flex min-w-0 items-start gap-3"><MonitorSmartphone className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500" /><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><p className="text-sm font-semibold text-zinc-900 dark:text-white">{[session.browser, session.deviceType].filter(Boolean).join(' · ') || 'Device details unavailable'}</p>{session.current && <StatusPill status="active">This device</StatusPill>}</div><p className="mt-1 flex items-center gap-1 text-xs text-zinc-500"><MapPin className="h-3 w-3" />{session.location || 'Location unavailable'}</p><p className="mt-1 text-xs text-zinc-500">Signed in {dateLabel(session.createdAt)} · Last activity {dateLabel(session.lastActiveAt)}</p>{session.ipAddress && <p className="mt-1 text-xs text-zinc-500">IP address {session.ipAddress}</p>}</div></div><Button type="button" variant="outline" size="sm" onClick={() => setConfirmAction({ kind: 'revoke-session', id: session.id, current: session.current })}>{session.current ? 'Sign out this device' : copyText('navigation.signOut')}</Button></div>)}</div></> : <UnavailableState title="No active sessions found" description="When you sign in to Propatibox, your current session will appear here." />}
        </div>
      </AccountSection>

      <AccountSection title="Security Activity" description="Events are recorded by Propatibox security actions and Clerk sign-in webhooks. Older activity before this centre was enabled is not reconstructed.">
        <div className="p-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><label className="space-y-1 text-xs font-medium text-zinc-600 dark:text-zinc-400"><span>Event type</span><select value={activityType} onChange={(event) => setActivityType(event.target.value)} className="h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 dark:border-white/10 dark:bg-zinc-950 dark:text-white"><option value="">All events</option>{eventOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label><label className="space-y-1 text-xs font-medium text-zinc-600 dark:text-zinc-400"><span>{copyText('common.status')}</span><select value={activityStatus} onChange={(event) => setActivityStatus(event.target.value)} className="h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 dark:border-white/10 dark:bg-zinc-950 dark:text-white"><option value="">{copyText('common.allStatuses')}</option><option value="success">{copyText('operations.successful')}</option><option value="failed">{copyText('common.failed')}</option></select></label><label className="space-y-1 text-xs font-medium text-zinc-600 dark:text-zinc-400"><span>{copyText('common.from')}</span><input type="date" value={activityFrom} onChange={(event) => setActivityFrom(event.target.value)} className="h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 dark:border-white/10 dark:bg-zinc-950 dark:text-white" /></label><label className="space-y-1 text-xs font-medium text-zinc-600 dark:text-zinc-400"><span>{copyText('common.to')}</span><input type="date" value={activityTo} onChange={(event) => setActivityTo(event.target.value)} className="h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 dark:border-white/10 dark:bg-zinc-950 dark:text-white" /></label></div>
          <div className="mt-3 flex justify-end"><Button type="button" variant="outline" size="sm" onClick={() => void loadActivity(1)} disabled={activityLoading}>{activityLoading ? copyText('common.loading') : copyText('discovery.applyFilters')}</Button></div>
          {activityError ? <p role="alert" className="mt-4 text-sm text-red-700 dark:text-red-300">{activityError}</p> : activity.items.length ? <div className="mt-4 divide-y divide-zinc-200 dark:divide-white/[0.08]">{activity.items.map((event) => <div key={event.id} className="flex items-start gap-3 py-4 first:pt-0 last:pb-0"><span className={`mt-0.5 h-2.5 w-2.5 shrink-0 rounded-full ${event.status === 'failed' ? 'bg-red-500' : 'bg-emerald-500'}`} aria-hidden="true" /><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><p className="text-sm font-medium text-zinc-900 dark:text-white">{formatEvent(event)}</p><StatusPill status={event.status === 'failed' ? 'attention' : 'verified'}>{event.status === 'failed' ? copyText('common.failed') : copyText('operations.successful')}</StatusPill></div><p className="mt-1 text-xs text-zinc-500">{dateLabel(event.createdAt)}{eventDeviceLabel(event.userAgent) ? ` · ${eventDeviceLabel(event.userAgent)}` : ''}</p></div></div>)}</div> : !activityLoading ? <div className="mt-4"><UnavailableState title="No matching security activity" description="New events appear here as authentication methods change, codes are used or sessions are revoked." /></div> : <div className="mt-4 h-20 animate-pulse rounded-lg bg-zinc-100 dark:bg-white/10" />}
          {activity.hasNext && <div className="mt-4 text-center"><Button type="button" variant="outline" onClick={() => void loadActivity(activity.page + 1, true)} disabled={activityLoading}>{activityLoading ? copyText('common.loading') : 'Load more activity'}</Button></div>}
        </div>
      </AccountSection>

      <AccountSection title="Account Recovery" description="If you lose an authentication method, use another method already registered to your account. Propatibox support cannot bypass MFA without identity checks.">
        <div className="grid gap-4 p-5 sm:grid-cols-2"><div><h3 className="text-sm font-semibold text-zinc-900 dark:text-white">If you lose access</h3><ol className="mt-3 space-y-2 text-xs leading-5 text-zinc-600 dark:text-zinc-400"><li>1. Use an unused recovery code.</li><li>2. Verify with another registered method, such as SMS backup.</li><li>3. If all methods are unavailable, start an account recovery request.</li><li>4. Contact Propatibox support if you cannot complete recovery.</li></ol></div><div className="rounded-lg bg-zinc-50 p-4 dark:bg-white/[0.03]"><p className="text-sm font-medium text-zinc-900 dark:text-white">Protect against account takeover</p><p className="mt-1 text-xs leading-5 text-zinc-500">Support will follow the approved identity verification process. We do not offer an agent-controlled MFA bypass.</p><Link href="/dashboard/tenant/support" className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 hover:underline dark:text-emerald-300">{copyText('common.contactSupport')} <ArrowRight className="h-4 w-4" /></Link></div></div>
      </AccountSection>

      <AccountSection title="Security Policy" description="Policy requirements are set by Propatibox and cannot be changed from tenant account settings.">
        <div id="security-policy" className="scroll-mt-24 p-5"><div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div className="flex items-start gap-3"><ShieldAlert className={`mt-0.5 h-5 w-5 ${status?.policy.required ? 'text-amber-600 dark:text-amber-300' : 'text-zinc-500'}`} /><div><p className="text-sm font-semibold text-zinc-900 dark:text-white">{status?.policy.required ? 'MFA is required by Propatibox' : 'MFA is optional'}</p><p className="mt-1 max-w-2xl text-xs leading-5 text-zinc-500">{status?.policy.required ? 'This platform policy applies to tenant accounts. The authenticator cannot be disabled while the requirement is active.' : 'The current Propatibox tenant policy recommends MFA. Tenant settings do not have permission to override platform or organisation requirements.'}</p><p className="mt-2 text-xs text-zinc-500">Organisation-specific MFA policies are not configured in the current tenant account model.</p></div></div>{status?.policy.required && <StatusPill status="attention">{copyText('workspace.required')}</StatusPill>}</div></div>
      </AccountSection>

      <nav aria-label="Related account settings" className="flex flex-wrap gap-x-5 gap-y-2 border-t border-zinc-200 pt-4 text-sm dark:border-white/[0.08]"><Link href="/dashboard/tenant/profile" className="font-medium text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white">{copyText('navigation.myProfile')}</Link><Link href="/dashboard/tenant/verification" className="font-medium text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white">{copyText('navigation.verificationCentre')}</Link><Link href="/dashboard/tenant/notifications" className="font-medium text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white">{copyText('navigation.notifications')}</Link><Link href="/dashboard/tenant/support" className="font-medium text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white">{copyText('navigation.support')}</Link></nav>

      {reauthKind && <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-white/[0.08] dark:bg-zinc-900/60"><div className="flex items-start justify-between gap-4"><div><h2 className="text-sm font-semibold text-zinc-900 dark:text-white">Confirm with your authenticator</h2><p className="mt-1 text-xs leading-5 text-zinc-500">{reauthKind === 'disable' ? 'Enter a current code to disable MFA.' : reauthKind === 'regenerate' ? 'Existing recovery codes will stop working after you confirm.' : 'Enter a current code to remove SMS backup.'}</p></div><button type="button" onClick={() => { setReauthKind(null); setReauthCode(''); setReauthError(null); }} aria-label={copyText('common.cancel')} className="rounded-md p-1 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-white/[0.05]"><X className="h-4 w-4" /></button></div><div className="mt-4 flex flex-col gap-2 sm:flex-row"><input aria-label="Current authenticator code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={reauthCode} onChange={(event) => setReauthCode(event.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="000000" className="h-10 w-full max-w-[200px] rounded-lg border border-zinc-300 bg-white px-3 text-center font-mono text-sm tracking-[0.2em] dark:border-white/10 dark:bg-zinc-950" /><Button type="button" onClick={() => reauthKind === 'disable' ? void disableMfa() : reauthKind === 'regenerate' ? void regenerateCodes() : void removeSmsBackup()} disabled={actionBusy || reauthCode.length !== 6} variant={reauthKind === 'disable' ? 'destructive' : 'default'}>{actionBusy ? copyText('workspace.verifying') : reauthKind === 'disable' ? copyText('workflow.disableMfa') : reauthKind === 'regenerate' ? 'Regenerate codes' : 'Remove SMS backup'}</Button><Button type="button" variant="outline" onClick={() => { setReauthKind(null); setReauthCode(''); }}>{copyText('common.cancel')}</Button></div>{reauthError && <p role="alert" className="mt-2 text-sm text-red-700 dark:text-red-300">{reauthError}</p>}</div>}

      {confirmation && <ConfirmDialog open={Boolean(confirmAction)} onOpenChange={(open) => { if (!open) setConfirmAction(null); }} title={confirmation.title} description={confirmation.description} confirmLabel={confirmation.confirmLabel} confirmVariant={['disable', 'remove-device', 'remove-all-devices', 'remove-passkey', 'remove-sms'].includes(confirmAction?.kind || '') ? 'destructive' : 'default'} onConfirm={executeConfirmation} />}
    </div>
  );
}
