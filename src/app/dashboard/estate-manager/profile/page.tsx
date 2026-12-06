'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Building2,
  Mail,
  MapPin,
  Lock,
  Camera,
  Briefcase,
  Check,
  ShieldCheck,
  ShieldAlert,
  IdCard,
  Phone,
  Bell,
  KeyRound,
  UserCog,
  Loader2,
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FileText,
  Smartphone,
  Users,
} from 'lucide-react';
import { ESTATE_MANAGER_NAVIGATION } from '@/lib/navigation';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { useKycStatus, type KycStatus } from '@/lib/dojah-client';
import KycVerificationCard from '@/components/verification/KycVerificationCard';

// ─── Notification preference keys (mirrors PATCH /api/users/notification-preferences) ───
type NotifTypes = {
  maintenance: boolean;
  rent_due: boolean;
  payment: boolean;
  message: boolean;
  verification: boolean;
  agreement: boolean;
  screening: boolean;
  system: boolean;
};

interface Preferences {
  email: boolean;
  sms: boolean;
  whatsapp: boolean;
  inapp: boolean;
  types: NotifTypes;
}

const DEFAULT_PREFS: Preferences = {
  email: true,
  sms: true,
  whatsapp: false,
  inapp: true,
  types: {
    maintenance: true,
    rent_due: true,
    payment: true,
    message: true,
    verification: true,
    agreement: true,
    screening: true,
    system: true,
  },
};

// The four operational toggles, mapped onto real preference keys
const TOGGLES: Array<{ id: keyof NotifTypes; label: string; description: string }> = [
  {
    id: 'maintenance',
    label: 'Maintenance tickets',
    description: 'Get notified when new maintenance tickets are created',
  },
  {
    id: 'rent_due',
    label: 'Service charge reminders',
    description: 'Get reminded before service charge due dates',
  },
  {
    id: 'payment',
    label: 'Utility reports',
    description: 'Get weekly utility consumption summaries',
  },
  {
    id: 'verification',
    label: 'Tenant onboarding',
    description: 'Get notified when a new tenant requests onboarding',
  },
];

// ─── Style primitives (bichrome light/dark, emerald --accent) ───
const CARD =
  'rounded-xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-7 dark:border-zinc-800 dark:bg-zinc-900';
const INPUT =
  'w-full rounded-lg border border-border bg-card px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground transition-all ' +
  'focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30 ' +
  'dark:border-zinc-800 dark:bg-zinc-900 dark:text-white';
const INPUT_READONLY =
  'w-full cursor-not-allowed rounded-lg border border-dashed border-border bg-muted/50 px-3.5 py-2.5 pr-9 text-sm text-muted-foreground';
const LABEL = 'mb-1.5 block text-xs font-medium text-zinc-900 dark:text-white';
const TITLE = 'text-base font-semibold tracking-tight text-zinc-900 dark:text-white sm:text-lg';
const SUB = 'mt-0.5 text-xs text-zinc-500 dark:text-zinc-400 sm:text-sm';
const MUTED = 'text-xs text-zinc-500 dark:text-zinc-400';
const SECTION_ICON = 'h-4 w-4 text-primary dark:text-[#4edea3]';

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'EM';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <label className="relative inline-flex shrink-0 cursor-pointer items-center">
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        aria-checked={checked}
        aria-label={label}
        className="peer sr-only"
      />
      <div className="h-6 w-11 rounded-full border border-zinc-200 bg-zinc-200 transition-colors duration-200 peer-checked:border-primary peer-checked:bg-primary peer-focus-visible:ring-2 peer-focus-visible:ring-primary/40 dark:border-zinc-700 dark:bg-zinc-700">
        <div
          className={`mt-1 ml-1 h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-200 ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </div>
    </label>
  );
}

export default function EstateManagerProfilePage() {
  const { data: kycRecord, reload: reloadKyc } = useKycStatus();
  const kyc: KycStatus = kycRecord?.status ?? 'not_started';

  // ─── Profile state, hydrated from the live session profile ───
  const [form, setForm] = useState({ fullName: '', phone: '', company: '' });
  const [initial, setInitial] = useState({ fullName: '', phone: '', company: '' });
  const [email, setEmail] = useState('');
  const [orgName, setOrgName] = useState<string | null>(null);
  const [orgAddress, setOrgAddress] = useState<string | null>(null);
  const [memberSince, setMemberSince] = useState<string | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const [prefs, setPrefs] = useState<Preferences>(DEFAULT_PREFS);
  const [prefsSaving, setPrefsSaving] = useState(false);
  const [prefsError, setPrefsError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/users/me/profile', { cache: 'no-store' });
        if (!res.ok) throw new Error(`Failed to load profile (${res.status})`);
        const json = await res.json();
        const u = json?.data;
        if (!u) throw new Error('Profile unavailable');
        if (cancelled) return;

        const org = u.orgMemberships?.[0]?.org ?? null;
        setEmail(u.email ?? '');
        setAvatarUrl(u.avatarUrl ?? null);
        setOrgName(org?.name ?? null);
        setOrgAddress(org?.address ?? null);
        setMemberSince(
          u.createdAt
            ? new Date(u.createdAt).toLocaleDateString('en-NG', { month: 'short', year: 'numeric' })
            : null
        );
        const next = {
          fullName: u.fullName ?? '',
          phone: u.phone ?? '',
          company: u.companyName ?? '',
        };
        setForm(next);
        setInitial(next);

        const pRes = await fetch('/api/users/notification-preferences', { cache: 'no-store' });
        if (pRes.ok) {
          const pJson = await pRes.json();
          if (!cancelled && pJson?.data) {
            setPrefs({
              email: pJson.data.email ?? DEFAULT_PREFS.email,
              sms: pJson.data.sms ?? DEFAULT_PREFS.sms,
              whatsapp: pJson.data.whatsapp ?? DEFAULT_PREFS.whatsapp,
              inapp: pJson.data.inapp ?? DEFAULT_PREFS.inapp,
              types: { ...DEFAULT_PREFS.types, ...(pJson.data.types ?? {}) },
            });
          }
        }
      } catch (e) {
        if (!cancelled) setLoadError((e as Error).message ?? 'Could not load profile');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const dirty = form.fullName !== initial.fullName || form.phone !== initial.phone || form.company !== initial.company;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    setSaved(false);
    if (!form.fullName.trim()) {
      setSaveError('Full name is required.');
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/users/me/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: form.fullName.trim(),
          phone: form.phone.trim(),
          companyName: form.company.trim(),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSaveError(body?.error || `Could not save (${res.status}).`);
        setSaving(false);
        return;
      }
      setInitial(form);
      setSaved(true);
    } catch {
      setSaveError('Network error. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const togglePref = useCallback(async (key: keyof NotifTypes, value: boolean) => {
    setPrefsError(null);
    const previous = prefs;
    // Optimistic, then persist one key at a time — the PATCH route merges.
    setPrefs((p) => ({ ...p, types: { ...p.types, [key]: value } }));
    setPrefsSaving(true);
    try {
      const res = await fetch('/api/users/notification-preferences', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ types: { [key]: value } }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setPrefs(previous);
        setPrefsError(body?.error || 'Could not save preference.');
      }
    } catch {
      setPrefs(previous);
      setPrefsError('Network error. Preference not saved.');
    } finally {
      setPrefsSaving(false);
    }
  }, [prefs]);

  const toggleChannel = useCallback(async (key: keyof Omit<Preferences, 'types'>, value: boolean) => {
    setPrefsError(null);
    const previous = prefs;
    setPrefs((p) => ({ ...p, [key]: value }));
    setPrefsSaving(true);
    try {
      const res = await fetch('/api/users/notification-preferences', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [key]: value }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setPrefs(previous);
        setPrefsError(body?.error || 'Could not save notification channel.');
      }
    } catch {
      setPrefs(previous);
      setPrefsError('Network error. Preference not saved.');
    } finally {
      setPrefsSaving(false);
    }
  }, [prefs]);

  // Profile readiness derived from real fields
  const readinessItems = [
    { label: 'Personal details', complete: !!form.fullName.trim(), href: '#personal-details' },
    { label: 'Email connected', complete: !!email, href: '#personal-details' },
    { label: 'Phone number', complete: !!form.phone.trim(), href: '#personal-details' },
    { label: 'Company profile', complete: !!form.company.trim() || !!orgName, href: '#organization-profile' },
    { label: 'Office location', complete: !!orgAddress, href: '#organization-profile' },
    { label: 'Identity verification', complete: kyc === 'approved', href: '#identity-verification' },
  ];
  const readiness = Math.round((readinessItems.filter((item) => item.complete).length / readinessItems.length) * 100);
  const readinessHint =
    kyc === 'approved'
      ? 'Your profile is ready for day-to-day estate operations.'
      : 'Complete the remaining items to unlock trusted operations.';

  if (loading) {
    return (
      <DashboardShell navigation={ESTATE_MANAGER_NAVIGATION} userRole="estate_manager" userName="Estate Manager">
        <div className="mx-auto w-full max-w-[1240px] space-y-6" aria-busy="true">
          <div className="h-8 w-48 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="h-72 animate-pulse rounded-xl bg-zinc-200 dark:bg-zinc-800" />
            <div className="space-y-6 lg:col-span-2">
              <div className="h-56 animate-pulse rounded-xl bg-zinc-200 dark:bg-zinc-800" />
              <div className="h-48 animate-pulse rounded-xl bg-zinc-200 dark:bg-zinc-800" />
            </div>
          </div>
        </div>
      </DashboardShell>
    );
  }

  if (loadError) {
    return (
      <DashboardShell navigation={ESTATE_MANAGER_NAVIGATION} userRole="estate_manager" userName="Estate Manager">
        <div className="mx-auto w-full max-w-md rounded-xl border border-red-200 bg-red-50 p-8 text-center dark:border-red-900/50 dark:bg-red-950/30">
          <AlertCircle className="mx-auto h-8 w-8 text-red-500" />
          <p className="mt-3 text-sm font-semibold text-zinc-900 dark:text-white">Could not load your profile</p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">{loadError}</p>
        </div>
      </DashboardShell>
    );
  }

  const kycTone =
    kyc === 'approved'
      ? { label: 'Verified', cls: 'bg-primary/10 border-primary/30 text-primary dark:text-[#4edea3]', icon: ShieldCheck }
      : kyc === 'in_review'
        ? { label: 'In review', cls: 'bg-amber-50 border-amber-200 text-amber-800 dark:bg-amber-500/10 dark:border-amber-500/30 dark:text-amber-400', icon: ShieldAlert }
        : { label: 'Not started', cls: 'bg-zinc-50 border-zinc-200 text-zinc-600 dark:bg-zinc-800/60 dark:border-zinc-700 dark:text-zinc-300', icon: ShieldAlert };

  const KycIcon = kycTone.icon;

  return (
    <DashboardShell
      navigation={ESTATE_MANAGER_NAVIGATION}
      userRole="estate_manager"
      userName={form.fullName || 'Estate Manager'}
    >
      <main className="mx-auto w-full max-w-[1320px] px-4 pb-12 pt-6 sm:px-6 lg:px-8 lg:pt-8">
        <header className="mb-8 flex flex-col gap-5 border-b border-zinc-200 pb-6 dark:border-zinc-800 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-primary dark:text-[#4edea3]">
              <UserCog className="h-3.5 w-3.5" /> Management profile
            </div>
            <h1 className="text-3xl font-semibold tracking-[-0.03em] text-zinc-900 dark:text-white">My profile</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-600 dark:text-zinc-400">
              Keep your personal details, operating entity, verification, and alerts ready for the work your team does every day.
            </p>
          </div>
          <Link href="/dashboard/estate-manager/organizations" className="inline-flex items-center gap-2 self-start rounded-lg border border-zinc-200 bg-white px-3.5 py-2.5 text-sm font-medium text-zinc-800 transition-colors hover:border-primary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 lg:self-auto">
            Manage organization <ArrowRight className="h-4 w-4" />
          </Link>
        </header>

        <div className="grid items-start gap-8 lg:grid-cols-[280px_minmax(0,1fr)]">
          <aside className="space-y-5 lg:sticky lg:top-24">
            <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center gap-3">
                <div className="relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-primary/20 bg-primary/10 text-lg font-bold text-primary dark:text-[#4edea3]">
                  {avatarUrl ? <img src={avatarUrl} alt={form.fullName || 'Profile photo'} className="h-full w-full object-cover" /> : initialsOf(form.fullName || 'Estate Manager')}
                  <span className="absolute bottom-0 right-0 grid h-5 w-5 place-items-center rounded-md border border-white bg-white text-primary shadow-sm dark:border-zinc-900 dark:bg-zinc-900" title="Avatar is managed by Clerk"><Camera className="h-3 w-3" /></span>
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-base font-semibold text-zinc-900 dark:text-white">{form.fullName || 'Estate Manager'}</h2>
                  <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">Estate manager{memberSince ? ` · since ${memberSince}` : ''}</p>
                </div>
              </div>
              <div className={`mt-4 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 ${kycTone.cls}`}><KycIcon className="h-3.5 w-3.5" /><span className="text-xs font-semibold">{kycTone.label}</span></div>
              <div className="mt-5 space-y-2 border-t border-zinc-200 pt-4 text-xs dark:border-zinc-800">
                <div className="flex items-start gap-2 text-zinc-600 dark:text-zinc-400"><Building2 className="mt-0.5 h-3.5 w-3.5 shrink-0" /><span className="truncate">{orgName || 'No organization linked'}</span></div>
                <div className="flex items-start gap-2 text-zinc-600 dark:text-zinc-400"><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" /><span>{orgAddress || 'Office location not set'}</span></div>
              </div>
            </div>

            <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between"><p className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">Profile readiness</p><span className="text-sm font-semibold tabular-nums text-primary dark:text-[#4edea3]">{readiness}%</span></div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800"><div className="h-full rounded-full bg-primary transition-all" style={{ width: `${readiness}%` }} /></div>
              <p className="mt-3 text-xs leading-5 text-zinc-600 dark:text-zinc-400">{readinessHint}</p>
              <div className="mt-4 space-y-2.5">
                {readinessItems.map((item) => <a key={item.label} href={item.href} className="flex items-center gap-2 text-xs text-zinc-700 transition-colors hover:text-primary dark:text-zinc-300 dark:hover:text-[#4edea3]"><span className={`grid h-4 w-4 place-items-center rounded-full border ${item.complete ? 'border-primary bg-primary text-white' : 'border-zinc-300 text-transparent dark:border-zinc-700'}`}>{item.complete && <Check className="h-2.5 w-2.5" />}</span>{item.label}</a>)}
              </div>
            </div>

            <nav aria-label="Profile sections" className="hidden space-y-1 lg:block">
              {[['#personal-details', 'Personal details'], ['#organization-profile', 'Organization profile'], ['#identity-verification', 'Verification'], ['#notifications', 'Notifications'], ['#security', 'Security']].map(([href, label]) => <a key={href} href={href} className="block rounded-lg px-3 py-2 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white">{label}</a>)}
            </nav>
          </aside>

          <div className="space-y-6">
            <form onSubmit={handleSave} className="space-y-6">
              <section id="personal-details" className={CARD}>
                <div className="border-b border-zinc-200 pb-4 dark:border-zinc-800"><h3 className={`${TITLE} flex items-center gap-2`}><UserCog className={SECTION_ICON} />Personal details</h3><p className={SUB}>This information identifies you to owners, residents, and your team.</p></div>
                {saveError && (
                  <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{saveError}</span>
                  </div>
                )}
                {saved && (
                  <div className="flex items-center gap-2 rounded-lg border border-primary bg-[var(--sovereign-container-bg)] px-3.5 py-2.5 text-xs text-[var(--sovereign-hover)] dark:border-primary/30 dark:bg-primary/10 dark:text-[#4edea3]">
                    <Check className="h-3.5 w-3.5" />
                    <span>Profile changes saved.</span>
                  </div>
                )}

                <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className={LABEL} htmlFor="fullName">
                      Full name <span className="text-primary">*</span>
                    </label>
                    <input
                      id="fullName"
                      type="text"
                      required
                      value={form.fullName}
                      onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                      className={INPUT}
                    />
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label className="block text-xs font-medium text-zinc-900 dark:text-white" htmlFor="email">
                        Email Address
                      </label>
                      <span className="text-[10px] text-zinc-500 dark:text-zinc-400">Managed by Clerk</span>
                    </div>
                    <div className="relative">
                      <input id="email" type="email" readOnly value={email} className={INPUT_READONLY} />
                      <Lock className="absolute right-3 top-3 h-3.5 w-3.5 text-zinc-400" />
                    </div>
                  </div>

                  <div>
                    <label className={LABEL} htmlFor="phone">
                      Phone number
                    </label>
                    <input
                      id="phone"
                      type="tel"
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      placeholder="0803 456 7890"
                      className={INPUT}
                    />
                  </div>

                  <div>
                    <label className={LABEL} htmlFor="company">
                      Operating company name
                    </label>
                    <input
                      id="company"
                      type="text"
                      value={form.company}
                      onChange={(e) => setForm({ ...form, company: e.target.value })}
                      className={INPUT}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-zinc-200 pt-4 dark:border-zinc-800">
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">Your email is managed securely by Clerk.</p>
                  <button
                    type="submit"
                    disabled={saving || !dirty}
                    className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-xs font-medium text-white shadow-sm transition-all hover:bg-[var(--sovereign-hover)] disabled:opacity-50 sm:text-sm"
                  >
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                    {saving ? 'Saving…' : 'Save Changes'}
                  </button>
                </div>
              </section>

              <section id="organization-profile" className={CARD}>
                <div className="flex flex-col gap-3 border-b border-zinc-200 pb-4 dark:border-zinc-800 sm:flex-row sm:items-start sm:justify-between"><div><h3 className={`${TITLE} flex items-center gap-2`}><Briefcase className={SECTION_ICON} />Organization profile</h3><p className={SUB}>The entity you use to manage properties and communicate with occupants.</p></div><span className="inline-flex w-fit items-center gap-1.5 rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-semibold text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"><Building2 className="h-3.5 w-3.5" /> {orgName ? 'Linked organization' : 'Needs setup'}</span></div>
                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <div><label className={LABEL} htmlFor="organizationName">Organization</label><input id="organizationName" readOnly value={orgName || 'No organization linked'} className={INPUT_READONLY} /></div>
                  <div><label className={LABEL} htmlFor="company">Operating company name</label><input id="company" type="text" value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} placeholder="Name used with owners and residents" className={INPUT} /></div>
                  <div className="sm:col-span-2"><label className={LABEL} htmlFor="officeAddress">Office location</label><div className="flex items-center gap-2 rounded-lg border border-dashed border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800/60 dark:text-zinc-300"><MapPin className="h-4 w-4 shrink-0 text-primary" />{orgAddress || 'Add an office address from organization settings.'}</div></div>
                </div>
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 pt-4 dark:border-zinc-800"><p className="text-xs text-zinc-500 dark:text-zinc-400">CAC details and office address are managed in organization settings.</p><Link href="/dashboard/estate-manager/organizations" className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline dark:text-[#4edea3]">Open organization settings <ArrowRight className="h-3.5 w-3.5" /></Link></div>
              </section>
            </form>

            <section id="identity-verification" className={CARD}>
              <div className="flex flex-col gap-3 border-b border-zinc-200 pb-4 dark:border-zinc-800 sm:flex-row sm:items-start sm:justify-between"><div><h3 className={`${TITLE} flex items-center gap-2`}><ShieldCheck className={SECTION_ICON} />Verification</h3><p className={SUB}>Build trust with verified identity and business records.</p></div><span className={`inline-flex w-fit items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${kycTone.cls}`}><KycIcon className="h-3.5 w-3.5" />{kycTone.label}</span></div>
              <div className="mt-5 grid gap-4 lg:grid-cols-[1fr_auto] lg:items-center">
                <div><p className="text-sm font-semibold text-zinc-900 dark:text-white">{kyc === 'approved' ? 'Your identity has been verified.' : 'Complete your verification profile.'}</p><p className="mt-1 max-w-xl text-sm leading-6 text-zinc-600 dark:text-zinc-400">Submit your business and identity records so owners and residents can understand who operates this portfolio. Reviews usually take 24–48 business hours.</p><div className="mt-4 flex flex-wrap gap-2 text-xs text-zinc-600 dark:text-zinc-400"><span className="inline-flex items-center gap-1.5 rounded-md bg-zinc-100 px-2.5 py-1.5 dark:bg-zinc-800"><FileText className="h-3.5 w-3.5" /> CAC / business documents</span><span className="inline-flex items-center gap-1.5 rounded-md bg-zinc-100 px-2.5 py-1.5 dark:bg-zinc-800"><IdCard className="h-3.5 w-3.5" /> Personal identity</span></div></div>
                <div className="flex flex-wrap gap-2 lg:justify-end"><Link href="/dashboard/estate-manager/verification" className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[var(--sovereign-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40">{kyc === 'approved' ? 'View verification' : 'Start verification'} <ArrowRight className="h-4 w-4" /></Link><button type="button" onClick={() => reloadKyc()} className="inline-flex items-center justify-center gap-2 rounded-lg border border-zinc-200 px-3.5 py-2.5 text-sm font-medium text-zinc-700 transition-colors hover:border-primary hover:text-primary dark:border-zinc-700 dark:text-zinc-300"><CheckCircle2 className="h-4 w-4" /> Refresh status</button></div>
              </div>
            </section>

            <section id="notifications" className={CARD}>
              <div className="border-b border-zinc-200 pb-4 dark:border-zinc-800"><h3 className={`${TITLE} flex items-center gap-2`}><Bell className={SECTION_ICON} />Notifications</h3><p className={SUB}>Choose how and when PropatiBox should reach you.</p></div>

              {prefsError && (
                <div className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{prefsError}</span>
                </div>
              )}

              <div className={`mt-5 grid gap-3 sm:grid-cols-2 ${prefsSaving ? 'opacity-60' : ''}`}>
                {([['email', 'Email', Mail], ['sms', 'SMS', Smartphone], ['whatsapp', 'WhatsApp', Phone], ['inapp', 'In-app', Bell]] as const).map(([id, label, Icon]) => <div key={id} className="flex items-center justify-between rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-3 dark:border-zinc-800 dark:bg-zinc-800/40"><span className="flex items-center gap-2 text-sm font-medium text-zinc-800 dark:text-zinc-200"><Icon className="h-4 w-4 text-primary" />{label}</span><Toggle label={`${label} notifications`} checked={prefs[id]} onChange={(v) => toggleChannel(id, v)} /></div>)}
              </div>
              <div className={`mt-5 divide-y divide-zinc-200 border-t border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800 ${prefsSaving ? 'opacity-60' : ''}`}>
                {TOGGLES.map((t) => (
                  <div key={t.id} className="flex items-center justify-between gap-4 py-3.5">
                    <div className="pr-2">
                      <div className="flex items-center gap-2 text-sm font-medium text-zinc-900 dark:text-white">
                        <span>{t.label}</span>
                        <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                      </div>
                      <p className={`mt-0.5 ${MUTED}`}>{t.description}</p>
                    </div>
                    <Toggle
                      label={t.label}
                      checked={!!prefs.types[t.id]}
                      onChange={(v) => togglePref(t.id, v)}
                    />
                  </div>
                ))}
              </div>
            </section>

            <section id="security" className={CARD}>
              <div className="border-b border-zinc-200 pb-4 dark:border-zinc-800"><h3 className={`${TITLE} flex items-center gap-2`}><KeyRound className={SECTION_ICON} />Account security</h3><p className={SUB}>Protect access to your profile and organization.</p></div>
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                <Link
                  href="/dashboard/estate-manager/settings/mfa"
                  className="flex items-center justify-between rounded-lg border border-zinc-200 bg-zinc-50 p-4 transition-colors hover:border-primary dark:border-zinc-800 dark:bg-zinc-800/40"
                >
                  <span><span className="block text-sm font-semibold text-zinc-900 dark:text-white">Two-factor authentication</span><span className="mt-1 block text-xs text-zinc-500 dark:text-zinc-400">Add an extra sign-in check.</span></span><ArrowRight className="h-4 w-4 text-primary" />
                </Link>
                <Link href="/sign-in" className="flex items-center justify-between rounded-lg border border-zinc-200 bg-zinc-50 p-4 transition-colors hover:border-primary dark:border-zinc-800 dark:bg-zinc-800/40"><span><span className="block text-sm font-semibold text-zinc-900 dark:text-white">Password</span><span className="mt-1 block text-xs text-zinc-500 dark:text-zinc-400">Managed securely through Clerk.</span></span><ArrowRight className="h-4 w-4 text-primary" /></Link>
              </div>
              <div className="mt-4 flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400"><Users className="h-3.5 w-3.5" />Manage team access and organization roles from your organization settings.</div>
            </section>

            <section aria-label="Identity verification details"><KycVerificationCard status={kyc} description="Verify your personal identity to unlock payments and documents." onVerified={() => reloadKyc()} /></section>
          </div>
        </div>
      </main>
    </DashboardShell>
  );
}
