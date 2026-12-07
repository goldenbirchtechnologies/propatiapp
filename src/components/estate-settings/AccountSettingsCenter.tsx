'use client';

import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { useClerk, useUser } from '@clerk/nextjs';
import { useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  BadgeCheck,
  Bell,
  Building2,
  Check,
  ChevronRight,
  CircleAlert,
  Clock3,
  CreditCard,
  Globe2,
  KeyRound,
  Laptop2,
  LockKeyhole,
  Mail,
  ShieldCheck,
  Trash2,
  Upload,
  UserRound,
  WalletCards,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import NotificationSettings from './NotificationSettings';
import {
  dateLabel,
  Fact,
  Feedback,
  Field,
  inputClass,
  LoadState,
  request,
  ROOT,
  Status,
  useSettingsOrganization,
  useUnsavedChanges,
} from './shared';
import { useKycStatus } from '@/lib/dojah-client';

type SectionId =
  | 'personal'
  | 'organization'
  | 'verification'
  | 'notifications'
  | 'regional'
  | 'security'
  | 'sessions'
  | 'billing'
  | 'status'
  | 'danger';

type Tone = 'success' | 'warning' | 'danger' | 'neutral';

interface Profile {
  id: string;
  clerkId?: string;
  fullName: string;
  displayName: string | null;
  email: string;
  emailVerified?: boolean;
  phone: string | null;
  phoneVerified: boolean;
  avatarUrl: string | null;
  role: string;
  preferredLanguage: string;
  timeZone: string;
  createdAt: string;
  lastLogin: string | null;
  isActive: boolean;
  isBanned: boolean;
  banReason: string | null;
}

interface BillingData {
  noOrg: boolean;
  org: {
    id: string;
    name: string;
    planTier: string;
    maxUnits: number;
    maxSeats: number;
    billingEmail: string | null;
  } | null;
  subscription: {
    plan: string;
    status: string;
    amount: number;
    currentPeriodStart: string;
    currentPeriodEnd: string;
    nextBillingDate: string;
  } | null;
  planDetails: { id: string; name: string; price: number; features: string[] } | null;
  unitCount: number;
  teamMemberCount: number;
  billingHistory: {
    id: string;
    date: string;
    amount: number;
    currency: string;
    reference: string;
    description: string | null;
    status: string;
  }[];
}

const countries = [
  { code: '+234', label: 'Nigeria (+234)' },
  { code: '+233', label: 'Ghana (+233)' },
  { code: '+44', label: 'United Kingdom (+44)' },
  { code: '+1', label: 'US / Canada (+1)' },
  { code: '', label: 'Other country' },
];

const navigation: { title: string; items: { id: SectionId; label: string; icon: typeof UserRound }[] }[] = [
  {
    title: 'Account',
    items: [
      { id: 'personal', label: 'Personal profile', icon: UserRound },
      { id: 'organization', label: 'Organization profile', icon: Building2 },
      { id: 'verification', label: 'Verification & KYC', icon: ShieldCheck },
    ],
  },
  {
    title: 'Preferences',
    items: [
      { id: 'notifications', label: 'Notifications', icon: Bell },
      { id: 'regional', label: 'Language & regional settings', icon: Globe2 },
    ],
  },
  {
    title: 'Security',
    items: [
      { id: 'security', label: 'Password & authentication', icon: KeyRound },
      { id: 'sessions', label: 'Sessions & devices', icon: Laptop2 },
    ],
  },
  {
    title: 'Billing',
    items: [{ id: 'billing', label: 'Subscription & billing', icon: WalletCards }],
  },
  {
    title: 'Account management',
    items: [
      { id: 'status', label: 'Account status', icon: Activity },
      { id: 'danger', label: 'Deactivation & deletion', icon: Trash2 },
    ],
  },
];

const validSections = new Set<SectionId>(navigation.flatMap((group) => group.items.map((item) => item.id)));

function splitPhone(value: string | null) {
  const phone = value || '';
  const country = countries.find((item) => item.code && phone.startsWith(item.code));
  return {
    code: country?.code ?? (phone.startsWith('+') ? '' : '+234'),
    number: country ? phone.slice(country.code.length).trim() : phone,
  };
}

function splitName(value: string) {
  const parts = value.trim().split(/\s+/).filter(Boolean);
  return { firstName: parts.shift() || '', lastName: parts.join(' ') };
}

function normalizePhone(code: string, number: string) {
  const value = number.trim();
  if (!value) return '';
  return value.startsWith('+')
    ? value.replace(/[\s()-]/g, '')
    : code + value.replace(/\D/g, '').replace(/^0+/, '');
}

function sectionHref(id: SectionId) {
  return `${ROOT}/profile?section=${id}`;
}

function StatusBadge({ label, tone = 'neutral' }: { label: string; tone?: Tone }) {
  const styles: Record<Tone, string> = {
    success: 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300',
    warning: 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300',
    danger: 'border-red-200 bg-red-50 text-red-700 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-300',
    neutral: 'border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300',
  };
  return <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${styles[tone]}`}><span aria-hidden className="h-1.5 w-1.5 rounded-full bg-current" />{label}</span>;
}

function Panel({ title, description, action, children }: { title: string; description?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-zinc-200 bg-white dark:border-white/[0.08] dark:bg-zinc-900">
      <div className="flex flex-col gap-3 border-b border-zinc-100 px-5 py-5 dark:border-white/[0.06] sm:flex-row sm:items-start sm:justify-between sm:px-6">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-zinc-950 dark:text-white">{title}</h2>
          {description && <p className="mt-1 max-w-2xl text-sm leading-6 text-zinc-600 dark:text-zinc-400">{description}</p>}
        </div>
        {action}
      </div>
      <div className="px-5 py-5 sm:px-6">{children}</div>
    </section>
  );
}

function FormActions({ dirty, saving, message, error, label = 'Save changes' }: { dirty: boolean; saving: boolean; message: string; error: boolean; label?: string }) {
  return (
    <div className="flex flex-col gap-3 border-t border-zinc-100 pt-5 dark:border-white/[0.06] sm:flex-row sm:items-center sm:justify-between">
      <Feedback message={message || (dirty ? 'You have unsaved changes.' : '')} error={error} />
      <Button type="submit" disabled={!dirty || saving}>{saving ? 'Saving…' : label}</Button>
    </div>
  );
}

function CompletionItem({ label, complete, required, href }: { label: string; complete: boolean; required?: boolean; href: string }) {
  return (
    <Link href={href} className="group flex items-center justify-between gap-3 rounded-lg px-2 py-2.5 text-sm hover:bg-zinc-50 dark:hover:bg-white/[0.04]">
      <span className="flex min-w-0 items-center gap-2.5">
        <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${complete ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-zinc-300 text-transparent dark:border-zinc-600'}`}><Check aria-hidden className="h-3.5 w-3.5" /></span>
        <span className={complete ? 'text-zinc-600 dark:text-zinc-400' : 'text-zinc-900 dark:text-zinc-200'}>{label}</span>
        {!required && <span className="text-[11px] text-zinc-400">Optional</span>}
      </span>
      {!complete && <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-zinc-400 transition-transform group-hover:translate-x-0.5" />}
    </Link>
  );
}

function MfaBlock() {
  const query = useQuery({ queryKey: ['account-settings', 'mfa'], queryFn: async () => (await request<{ data: { enrolled: boolean; enabledAt: string | null; recoveryCodesRemaining: number } }>('/api/users/mfa')).data });
  const [setup, setSetup] = useState<{ qrCode: string; manualEntryKey: string; recoveryCodes: string[] } | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState(false);
  const start = async () => {
    setBusy(true); setError(false); setMessage('');
    try { setSetup((await request<{ data: { qrCode: string; manualEntryKey: string; recoveryCodes: string[] } }>('/api/users/mfa/setup', { method: 'POST' })).data); }
    catch (e) { setError(true); setMessage(e instanceof Error ? e.message : 'Could not start authenticator setup.'); }
    finally { setBusy(false); }
  };
  const verify = async () => {
    if (code.length !== 6) { setError(true); setMessage('Enter the 6-digit code from your authenticator app.'); return; }
    setBusy(true); setError(false); setMessage('');
    try { await request('/api/users/mfa/verify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }) }); setSetup(null); setCode(''); setMessage('Two-factor authentication is now enabled.'); await query.refetch(); }
    catch (e) { setError(true); setMessage(e instanceof Error ? e.message : 'That code could not be verified.'); }
    finally { setBusy(false); }
  };
  const disable = async () => {
    if (!window.confirm('Disable two-factor authentication for this account?')) return;
    setBusy(true); setError(false); setMessage('');
    try { await request('/api/users/mfa', { method: 'DELETE' }); setMessage('Two-factor authentication disabled.'); await query.refetch(); }
    catch (e) { setError(true); setMessage(e instanceof Error ? e.message : 'Could not disable two-factor authentication.'); }
    finally { setBusy(false); }
  };
  const status = query.data?.enrolled;
  return (
    <div className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex gap-3">
          <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${status ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300' : 'bg-zinc-100 text-zinc-500 dark:bg-zinc-800'}`}><ShieldCheck className="h-5 w-5" /></div>
          <div><p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">Authenticator app</p><p className="mt-1 text-sm leading-5 text-zinc-600 dark:text-zinc-400">{status ? `Enabled${query.data?.enabledAt ? ` · ${dateLabel(query.data.enabledAt)}` : ''}` : 'Add a time-based code as a second sign-in step.'}</p></div>
        </div>
        {status ? <Button type="button" variant="outline" disabled={busy} onClick={disable}>Disable</Button> : <Button type="button" variant="outline" disabled={busy} onClick={start}>{busy ? 'Starting…' : 'Set up authenticator'}</Button>}
      </div>
      {setup && !status && <div className="mt-5 grid gap-5 border-t border-zinc-100 pt-5 dark:border-white/[0.06] sm:grid-cols-[160px_minmax(0,1fr)]"><div className="rounded-lg border border-zinc-200 bg-white p-2 dark:border-zinc-700"><img src={setup.qrCode} alt="QR code for authenticator setup" className="h-full w-full" /></div><div><p className="text-sm font-medium">Scan this code, then confirm a code</p><p className="mt-1 text-sm leading-5 text-zinc-600 dark:text-zinc-400">If you cannot scan, enter <code className="rounded bg-zinc-100 px-1.5 py-0.5 text-xs dark:bg-zinc-800">{setup.manualEntryKey}</code> manually.</p><Field htmlFor="mfa-code" label="6-digit code"><input id="mfa-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} className={`${inputClass} mt-1 max-w-xs font-mono tracking-[0.35em]`} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} /></Field><div className="mt-3 flex flex-wrap gap-2"><Button type="button" disabled={busy || code.length !== 6} onClick={verify}>{busy ? 'Verifying…' : 'Verify and enable'}</Button><Button type="button" variant="ghost" disabled={busy} onClick={() => setSetup(null)}>Cancel</Button></div><div className="mt-4 rounded-lg bg-amber-50 p-3 dark:bg-amber-500/10"><p className="text-xs font-medium text-amber-900 dark:text-amber-200">Recovery codes</p><div className="mt-2 grid grid-cols-2 gap-2">{setup.recoveryCodes.map((recoveryCode) => <code key={recoveryCode} className="rounded bg-white px-2 py-1 text-xs text-zinc-800 dark:bg-zinc-900 dark:text-zinc-200">{recoveryCode}</code>)}</div><p className="mt-2 text-xs leading-5 text-amber-800 dark:text-amber-200">Save these codes in a secure place. Never share them with support.</p></div></div></div>}
      {query.data?.recoveryCodesRemaining !== undefined && status && <p className="mt-4 text-xs text-zinc-500">{query.data.recoveryCodesRemaining} recovery codes remaining.</p>}
      {message && <p role={error ? 'alert' : 'status'} className={`mt-4 text-sm ${error ? 'text-red-600' : 'text-emerald-700 dark:text-emerald-300'}`}>{message}</p>}
    </div>
  );
}

export default function AccountSettingsCenter() {
  const { user } = useUser();
  const clerk = useClerk();
  const searchParams = useSearchParams();
  const cache = useQueryClient();
  const organization = useSettingsOrganization();
  const kyc = useKycStatus();
  const [activeSection, setActiveSection] = useState<SectionId>('personal');
  const [personalMessage, setPersonalMessage] = useState('');
  const [personalError, setPersonalError] = useState(false);
  const [personalSaving, setPersonalSaving] = useState(false);
  const [photoSaving, setPhotoSaving] = useState(false);
  const [notificationsDirty, setNotificationsDirty] = useState(false);
  const [phoneOtpCode, setPhoneOtpCode] = useState('');
  const [phoneOtpRequested, setPhoneOtpRequested] = useState(false);
  const [phoneOtpBusy, setPhoneOtpBusy] = useState(false);
  const [phoneOtpMessage, setPhoneOtpMessage] = useState('');
  const [phoneOtpError, setPhoneOtpError] = useState(false);
  const [regionalMessage, setRegionalMessage] = useState('');
  const [regionalError, setRegionalError] = useState(false);
  const [regionalSaving, setRegionalSaving] = useState(false);
  const [orgMessage, setOrgMessage] = useState('');
  const [orgError, setOrgError] = useState(false);
  const [orgSaving, setOrgSaving] = useState(false);
  const [logoSaving, setLogoSaving] = useState(false);

  const profile = useQuery({ queryKey: ['estate-settings', 'profile'], queryFn: async () => (await request<{ data: Profile }>('/api/users/me/profile')).data, refetchOnWindowFocus: false });
  const p = profile.data;
  const org = organization.data;
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [phoneCode, setPhoneCode] = useState('+234');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [language, setLanguage] = useState('en');
  const [timeZone, setTimeZone] = useState('Africa/Lagos');
  const [orgDraft, setOrgDraft] = useState({ name: '', billingEmail: '', businessPhone: '', cacNumber: '', address: '', state: '', lga: '', website: '', description: '' });

  useEffect(() => {
    const section = searchParams.get('section') as SectionId | null;
    setActiveSection(section && validSections.has(section) ? section : 'personal');
  }, [searchParams]);
  useEffect(() => {
    if (!p) return;
    const name = splitName(p.fullName);
    const phone = splitPhone(p.phone);
    setFirstName(name.firstName); setLastName(name.lastName); setDisplayName(p.displayName || ''); setPhoneCode(phone.code); setPhoneNumber(phone.number); setLanguage(p.preferredLanguage || 'en'); setTimeZone(p.timeZone || 'Africa/Lagos');
  }, [p]);
  useEffect(() => {
    if (!org) return;
    setOrgDraft({ name: org.name || '', billingEmail: org.billingEmail || '', businessPhone: org.businessPhone || '', cacNumber: org.cacNumber || '', address: org.address || '', state: org.state || '', lga: org.lga || '', website: org.website || '', description: org.description || '' });
  }, [org]);

  const fullName = `${firstName.trim()} ${lastName.trim()}`.trim();
  const normalizedPhone = normalizePhone(phoneCode, phoneNumber);
  const savedPhone = splitPhone(p?.phone || null);
  const personalDirty = !!p && (fullName !== p.fullName || displayName.trim() !== (p.displayName || '') || phoneCode !== savedPhone.code || phoneNumber !== savedPhone.number);
  const regionalDirty = !!p && (language !== p.preferredLanguage || timeZone !== p.timeZone);
  const orgSaved = { name: org?.name || '', billingEmail: org?.billingEmail || '', businessPhone: org?.businessPhone || '', cacNumber: org?.cacNumber || '', address: org?.address || '', state: org?.state || '', lga: org?.lga || '', website: org?.website || '', description: org?.description || '' };
  const orgDirty = !!org && JSON.stringify(orgDraft) !== JSON.stringify(orgSaved);
  const nameError = !firstName.trim() || !lastName.trim() ? 'Enter both first and last name.' : fullName.length > 120 ? 'Use 120 characters or fewer.' : '';
  const phoneError = !normalizedPhone ? 'Phone number is required.' : (!/^\+[1-9]\d{6,14}$/.test(normalizedPhone) || /[^\d\s+()-]/.test(phoneNumber)) ? 'Enter a valid number with country code.' : '';
  const orgNameError = orgDraft.name.trim().length < 2 ? 'Enter an organization name with at least 2 characters.' : '';
  const orgEmailError = orgDraft.billingEmail && !/^\S+@\S+\.\S+$/.test(orgDraft.billingEmail) ? 'Enter a valid organization email.' : '';
  const orgWebsiteError = orgDraft.website && !/^https?:\/\/\S+$/i.test(orgDraft.website) ? 'Use a full URL, for example https://example.ng.' : '';
  const canEditOrg = !!org && (org.ownerId === p?.id || org.userRole === 'manager');
  useUnsavedChanges(personalDirty || regionalDirty || orgDirty || notificationsDirty);

  const completion = useMemo(() => {
    const items = [
      { label: 'Personal details', complete: !!p?.fullName?.trim() && !!p?.displayName?.trim(), required: true, href: sectionHref('personal') },
      { label: 'Email connected', complete: !!p?.email && p.emailVerified !== false, required: true, href: sectionHref('personal') },
      { label: 'Phone number', complete: !!p?.phone && !!p.phoneVerified, required: true, href: sectionHref('personal') },
      { label: 'Organization profile', complete: !!org?.name && !!org?.address, required: true, href: sectionHref('organization') },
      { label: 'Identity verification', complete: kyc.data?.status === 'approved', required: true, href: sectionHref('verification') },
      { label: 'Regional settings', complete: !!p?.preferredLanguage && !!p?.timeZone, required: false, href: sectionHref('regional') },
    ];
    const complete = items.filter((item) => item.complete).length;
    return { items, complete, total: items.length, percent: Math.round((complete / items.length) * 100) };
  }, [p, org, kyc.data]);

  const savePersonal = async (event: FormEvent) => {
    event.preventDefault(); if (!p || !personalDirty || nameError || phoneError) return;
    setPersonalSaving(true); setPersonalError(false); setPersonalMessage('');
    try { const result = await request<{ data: Partial<Profile> }>('/api/users/me/profile', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fullName, displayName: displayName.trim() || null, ...(phoneCode !== savedPhone.code || phoneNumber !== savedPhone.number ? { phone: normalizedPhone || null } : {}) }) }); cache.setQueryData(['estate-settings', 'profile'], { ...p, ...result.data }); setPersonalMessage('Personal profile saved.'); }
    catch (e) { setPersonalError(true); setPersonalMessage(e instanceof Error ? e.message : 'Could not save your personal profile.'); }
    finally { setPersonalSaving(false); }
  };
  const updatePhoto = async (file: File | null) => {
    if (!user) return;
    if (file && (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024)) { setPersonalError(true); setPersonalMessage('Choose a JPG, PNG, or WebP image smaller than 5 MB.'); return; }
    setPhotoSaving(true); setPersonalError(false); setPersonalMessage('');
    try { await user.setProfileImage({ file }); await user.reload(); setPersonalMessage(file ? 'Profile photo updated.' : 'Profile photo removed.'); }
    catch (e) { setPersonalError(true); setPersonalMessage(e instanceof Error ? e.message : 'Could not update your profile photo.'); }
    finally { setPhotoSaving(false); }
  };
  const requestPhoneOtp = async () => {
    if (!normalizedPhone || phoneError) return;
    setPhoneOtpBusy(true); setPhoneOtpError(false); setPhoneOtpMessage('');
    try {
      const result = await request<{ data: { devCode?: string } }>('/api/onboarding/contact', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ phone: normalizedPhone }) });
      setPhoneOtpRequested(true);
      setPhoneOtpMessage(result.data.devCode ? `Code sent. Development code: ${result.data.devCode}` : 'Code sent. It expires in 5 minutes.');
    } catch (e) { setPhoneOtpError(true); setPhoneOtpMessage(e instanceof Error ? e.message : 'Could not send a verification code.'); }
    finally { setPhoneOtpBusy(false); }
  };
  const verifyPhoneOtp = async () => {
    if (phoneOtpCode.length !== 6) { setPhoneOtpError(true); setPhoneOtpMessage('Enter the 6-digit code.'); return; }
    setPhoneOtpBusy(true); setPhoneOtpError(false); setPhoneOtpMessage('');
    try { await request('/api/onboarding/phone/verify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: phoneOtpCode }) }); cache.setQueryData(['estate-settings', 'profile'], { ...p, phoneVerified: true }); setPhoneOtpMessage('Phone number verified.'); setPhoneOtpRequested(false); setPhoneOtpCode(''); }
    catch (e) { setPhoneOtpError(true); setPhoneOtpMessage(e instanceof Error ? e.message : 'That code could not be verified.'); }
    finally { setPhoneOtpBusy(false); }
  };
  const saveRegional = async (event: FormEvent) => {
    event.preventDefault(); if (!p || !regionalDirty) return;
    setRegionalSaving(true); setRegionalError(false); setRegionalMessage('');
    try { const result = await request<{ data: Partial<Profile> }>('/api/users/me/profile', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ preferredLanguage: language, timeZone }) }); cache.setQueryData(['estate-settings', 'profile'], { ...p, ...result.data }); setRegionalMessage('Language and regional settings saved.'); }
    catch (e) { setRegionalError(true); setRegionalMessage(e instanceof Error ? e.message : 'Could not save regional settings.'); }
    finally { setRegionalSaving(false); }
  };
  const saveOrganization = async (event: FormEvent) => {
    event.preventDefault(); if (!org || !canEditOrg || !orgDirty || orgNameError || orgEmailError || orgWebsiteError) return;
    setOrgSaving(true); setOrgError(false); setOrgMessage('');
    try { const result = await request<{ data: typeof org }>(`/api/orgs/${org.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...orgDraft, name: orgDraft.name.trim(), billingEmail: orgDraft.billingEmail.trim() || null, businessPhone: orgDraft.businessPhone.trim() || null, state: orgDraft.state.trim() || null, lga: orgDraft.lga.trim() || null, website: orgDraft.website.trim() || null, description: orgDraft.description.trim() || null }) }); cache.setQueryData(['estate-settings', 'organization', org.id], { ...org, ...result.data }); setOrgMessage('Organization profile saved.'); }
    catch (e) { setOrgError(true); setOrgMessage(e instanceof Error ? e.message : 'Could not save organization profile.'); }
    finally { setOrgSaving(false); }
  };
  const uploadLogo = async (file: File | null) => {
    if (!org || !canEditOrg || !file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) { setOrgError(true); setOrgMessage('Choose a JPG, PNG, or WebP image smaller than 5 MB.'); return; }
    setLogoSaving(true); setOrgError(false); setOrgMessage('');
    try { const form = new FormData(); form.append('file', file); const result = await request<{ data: { logoUrl: string; logoPublicId: string } }>(`/api/orgs/${org.id}/logo`, { method: 'POST', body: form }); cache.setQueryData(['estate-settings', 'organization', org.id], { ...org, ...result.data }); setOrgMessage('Organization logo updated.'); }
    catch (e) { setOrgError(true); setOrgMessage(e instanceof Error ? e.message : 'Could not update the organization logo.'); }
    finally { setLogoSaving(false); }
  };
  const removeLogo = async () => {
    if (!org || !canEditOrg || !org.logoUrl || !window.confirm('Remove the organization logo?')) return;
    setLogoSaving(true); setOrgError(false); setOrgMessage('');
    try { await request(`/api/orgs/${org.id}/logo`, { method: 'DELETE' }); cache.setQueryData(['estate-settings', 'organization', org.id], { ...org, logoUrl: null, logoPublicId: null }); setOrgMessage('Organization logo removed.'); }
    catch (e) { setOrgError(true); setOrgMessage(e instanceof Error ? e.message : 'Could not remove the organization logo.'); }
    finally { setLogoSaving(false); }
  };

  const activeLabel = navigation.flatMap((group) => group.items).find((item) => item.id === activeSection)?.label || 'Personal profile';
  const avatar = user?.hasImage ? user.imageUrl : p?.avatarUrl;
  const initials = (p?.fullName || 'PM').split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase();

  const renderPersonal = () => (
    <div className="space-y-5">
      <Panel title="Personal profile" description="Keep the personal details PropatiBox uses to identify and contact you.">
        <div className="flex flex-col gap-5 border-b border-zinc-100 pb-5 dark:border-white/[0.06] sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4"><div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-emerald-50 text-lg font-semibold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">{avatar ? <img src={avatar} alt={`${p?.fullName || 'Your'} profile`} className="h-full w-full object-cover" /> : initials}</div><div><p className="font-semibold text-zinc-950 dark:text-white">{p?.displayName || p?.fullName}</p><p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">Estate manager · {org?.name || 'No organization linked'}</p><div className="mt-2"><StatusBadge label={p?.isActive && !p.isBanned ? 'Active account' : 'Action required'} tone={p?.isActive && !p.isBanned ? 'success' : 'danger'} /></div></div></div>
          <div className="flex flex-wrap gap-2"><label htmlFor="account-profile-photo" className={`inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-zinc-200 px-3 text-sm font-medium hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800 ${photoSaving ? 'pointer-events-none opacity-50' : ''}`}><Upload className="h-4 w-4" />{photoSaving ? 'Updating…' : 'Upload photo'}<input id="account-profile-photo" type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={photoSaving} onChange={(event) => { const file = event.target.files?.[0]; if (file) void updatePhoto(file); event.currentTarget.value = ''; }} /></label><Button type="button" variant="ghost" disabled={!user?.hasImage || photoSaving} onClick={() => void updatePhoto(null)}>Remove</Button></div>
        </div>
        <p className="mt-3 text-xs text-zinc-500">JPG, PNG, or WebP · up to 5 MB. Profile photos are managed securely by your sign-in account.</p>
        <form onSubmit={savePersonal} className="mt-6 space-y-6">
          <div className="grid gap-5 sm:grid-cols-2">
            <Field htmlFor="first-name" label="First name *" error={nameError}><input id="first-name" required autoComplete="given-name" className={inputClass} value={firstName} onChange={(e) => setFirstName(e.target.value)} /></Field>
            <Field htmlFor="last-name" label="Last name *"><input id="last-name" required autoComplete="family-name" className={inputClass} value={lastName} onChange={(e) => setLastName(e.target.value)} /></Field>
            <Field htmlFor="display-name" label="Display name *" hint="Shown in conversations and workspace activity."><input id="display-name" required maxLength={120} className={inputClass} value={displayName} onChange={(e) => setDisplayName(e.target.value)} /></Field>
            <Field htmlFor="primary-email" label="Primary email" hint="Email changes are managed through your secure sign-in account."><div className="relative"><input id="primary-email" className={`${inputClass} pr-10`} readOnly value={user?.primaryEmailAddress?.emailAddress || p?.email || ''} /><LockKeyhole aria-hidden className="absolute right-3 top-3 h-4 w-4 text-zinc-400" /></div><button type="button" className="mt-2 text-xs font-medium text-emerald-700 underline dark:text-emerald-300" onClick={() => clerk.openUserProfile()}>Manage email</button></Field>
            <Field htmlFor="phone-number" label="Phone number *" hint={p?.phoneVerified && !personalDirty ? 'Verified phone number.' : 'A phone number is required for account alerts and verification.'} error={phoneError}>
              <div className="flex flex-col gap-2 sm:flex-row"><select aria-label="Phone country code" className={`${inputClass} sm:w-44`} value={phoneCode} onChange={(e) => setPhoneCode(e.target.value)}>{countries.map((country) => <option key={country.label} value={country.code}>{country.label}</option>)}</select><input id="phone-number" type="tel" autoComplete="tel-national" inputMode="tel" className={`${inputClass} min-w-0`} value={phoneNumber} onChange={(e) => setPhoneNumber(e.target.value)} placeholder="803 123 4567" /></div>
              {p?.phone && !p.phoneVerified && !personalDirty && <div className="mt-3 rounded-lg bg-amber-50 p-3 dark:bg-amber-500/10"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs leading-5 text-amber-800 dark:text-amber-200">Verify this number with a one-time code.</p><Button type="button" variant="outline" size="sm" disabled={phoneOtpBusy} onClick={() => void requestPhoneOtp()}>{phoneOtpBusy ? 'Sending…' : 'Send code'}</Button></div>{phoneOtpRequested && <div className="mt-3 flex flex-wrap gap-2"><input aria-label="Phone verification code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} className={`${inputClass} max-w-40 font-mono tracking-[0.25em]`} value={phoneOtpCode} onChange={(e) => setPhoneOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="000000" /><Button type="button" size="sm" disabled={phoneOtpBusy || phoneOtpCode.length !== 6} onClick={() => void verifyPhoneOtp()}>Verify</Button></div>}{phoneOtpMessage && <p role={phoneOtpError ? 'alert' : 'status'} className={`mt-2 text-xs ${phoneOtpError ? 'text-red-600' : 'text-amber-800 dark:text-amber-200'}`}>{phoneOtpMessage}</p>}</div>}
            </Field>
          </div>
          <div><div className="mb-3 flex items-center gap-2"><h3 className="text-sm font-semibold">Account information</h3><span className="text-xs text-zinc-500">System controlled</span></div><dl className="grid gap-5 rounded-lg bg-zinc-50 p-4 dark:bg-zinc-800/60 sm:grid-cols-2 lg:grid-cols-4"><Fact label="Assigned role" value="Estate manager" /><Fact label="Account created" value={dateLabel(p?.createdAt)} /><Fact label="Account ID" value={p?.id} /><Fact label="Email status" value={p?.emailVerified === false ? 'Verification required' : 'Verified'} /></dl></div>
          <FormActions dirty={personalDirty} saving={personalSaving} message={personalMessage} error={personalError} />
        </form>
      </Panel>
    </div>
  );

  const renderOrganization = () => {
    if (organization.isPending || (organization.isFetching && !org)) return <LoadState loading />;
    if (organization.error) return <LoadState error={organization.error} retry={organization.refetch} />;
    if (!org) return <Panel title="Organization profile" description="Your organization details are separate from your personal account."><p className="text-sm text-zinc-600 dark:text-zinc-400">No organization is linked to this account yet.</p><Button asChild className="mt-4"><Link href={`${ROOT}/organizations/new`}>Create organization</Link></Button></Panel>;
    return <Panel title="Organization profile" description="Manage the shared identity, contact details, and Nigerian business address for your organization." action={<StatusBadge label={org.verified ? 'Verified organization' : 'Not verified'} tone={org.verified ? 'success' : 'warning'} />}>
      <div className="flex flex-col gap-4 border-b border-zinc-100 pb-5 dark:border-white/[0.06] sm:flex-row sm:items-center sm:justify-between"><div className="flex items-center gap-3"><div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-zinc-100 text-lg font-semibold text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">{org.logoUrl ? <img src={org.logoUrl} alt={`${org.name} logo`} className="h-full w-full object-cover" /> : <Building2 className="h-6 w-6" />}</div><div><p className="font-semibold text-zinc-950 dark:text-white">{org.name}</p><p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">Shared with approved organization members</p></div></div>{canEditOrg && <div className="flex flex-wrap gap-2"><label htmlFor="organization-logo" className={`inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-zinc-200 px-3 text-sm font-medium hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800 ${logoSaving ? 'pointer-events-none opacity-50' : ''}`}><Upload className="h-4 w-4" />{logoSaving ? 'Updating…' : 'Upload logo'}<input id="organization-logo" type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={logoSaving} onChange={(e) => { const file = e.target.files?.[0]; if (file) void uploadLogo(file); e.currentTarget.value = ''; }} /></label><Button type="button" variant="ghost" disabled={!org.logoUrl || logoSaving} onClick={() => void removeLogo()}>Remove</Button></div>}</div>
      <form onSubmit={saveOrganization} className="mt-6 space-y-6"><fieldset disabled={!canEditOrg || orgSaving} className="grid gap-5 sm:grid-cols-2"><Field htmlFor="organization-name" label="Organization name *" error={orgNameError}><input id="organization-name" required maxLength={100} className={inputClass} value={orgDraft.name} onChange={(e) => setOrgDraft({ ...orgDraft, name: e.target.value })} /></Field><Field htmlFor="organization-email" label="Organization email" error={orgEmailError}><input id="organization-email" type="email" className={inputClass} value={orgDraft.billingEmail} onChange={(e) => setOrgDraft({ ...orgDraft, billingEmail: e.target.value })} /></Field><Field htmlFor="business-phone" label="Business phone"><input id="business-phone" type="tel" className={inputClass} value={orgDraft.businessPhone} onChange={(e) => setOrgDraft({ ...orgDraft, businessPhone: e.target.value })} /></Field><Field htmlFor="cac-number" label="CAC registration number"><input id="cac-number" className={inputClass} value={orgDraft.cacNumber} onChange={(e) => setOrgDraft({ ...orgDraft, cacNumber: e.target.value })} /></Field><Field htmlFor="office-address" label="Office address"><textarea id="office-address" rows={3} className={inputClass} value={orgDraft.address} onChange={(e) => setOrgDraft({ ...orgDraft, address: e.target.value })} /></Field><Field htmlFor="organization-website" label="Website" error={orgWebsiteError}><input id="organization-website" type="url" placeholder="https://example.ng" className={inputClass} value={orgDraft.website} onChange={(e) => setOrgDraft({ ...orgDraft, website: e.target.value })} /></Field><Field htmlFor="organization-state" label="State"><input id="organization-state" className={inputClass} value={orgDraft.state} onChange={(e) => setOrgDraft({ ...orgDraft, state: e.target.value })} placeholder="Lagos" /></Field><Field htmlFor="organization-lga" label="LGA"><input id="organization-lga" className={inputClass} value={orgDraft.lga} onChange={(e) => setOrgDraft({ ...orgDraft, lga: e.target.value })} placeholder="Ikeja" /></Field><div className="sm:col-span-2"><Field htmlFor="organization-description" label="Business description" hint="A short description used in organization-facing records."><textarea id="organization-description" rows={4} maxLength={2000} className={inputClass} value={orgDraft.description} onChange={(e) => setOrgDraft({ ...orgDraft, description: e.target.value })} /></Field></div></fieldset>{!canEditOrg && <p className="text-sm text-zinc-600 dark:text-zinc-400">Only the organization owner or an organization manager can edit these shared details.</p>}<FormActions dirty={orgDirty} saving={orgSaving} message={orgMessage} error={orgError} label="Save organization profile" /></form>
    </Panel>;
  };

  const renderVerification = () => {
    const kycTone: Tone = kyc.data?.status === 'approved' ? 'success' : kyc.data?.status === 'rejected' ? 'danger' : 'warning';
    return <div className="space-y-5"><Panel title="Verification & KYC" description="Verification is a review process. Uploading a document starts a submission, but it does not make an account verified." action={<Button asChild><Link href={`${ROOT}/verification`}>Open verification centre<ChevronRight className="ml-2 h-4 w-4" /></Link></Button>}><div className="grid gap-3 md:grid-cols-2"><div className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800"><div className="flex items-start justify-between gap-3"><div><p className="text-sm font-medium">Email verification</p><p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{p?.email || 'No email connected'}</p></div><StatusBadge label={p?.emailVerified === false ? 'Action required' : 'Verified'} tone={p?.emailVerified === false ? 'warning' : 'success'} /></div></div><div className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800"><div className="flex items-start justify-between gap-3"><div><p className="text-sm font-medium">Phone OTP</p><p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{p?.phone || 'Add a phone number in your personal profile'}</p></div><StatusBadge label={p?.phoneVerified ? 'Verified' : 'Not started'} tone={p?.phoneVerified ? 'success' : 'warning'} /></div></div><div className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800 md:col-span-2"><div className="flex items-start justify-between gap-3"><div><p className="text-sm font-medium">Identity verification</p><p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">Supported documents and Dojah identity checks are handled in the verification centre.</p>{kyc.data?.rejectionReason && <p className="mt-3 text-sm text-red-600">{kyc.data.rejectionReason}</p>}</div><StatusBadge label={kyc.data?.status === 'approved' ? 'Verified' : kyc.data?.status === 'requires_review' ? 'Under review' : kyc.data?.status === 'rejected' ? 'Action required' : kyc.data?.status === 'in_progress' ? 'Submitted' : 'Not started'} tone={kycTone} /></div></div></div></Panel><Panel title="Verification history" description="Review submission and approval records without confusing them with your personal details."><div className="flex items-center gap-3 text-sm text-zinc-600 dark:text-zinc-400"><Clock3 className="h-4 w-4" />Latest identity review: {dateLabel(kyc.data?.verifiedAt || kyc.data?.rejectedAt)}</div><Link href={`${ROOT}/verification`} className="mt-4 inline-flex items-center text-sm font-medium text-emerald-700 dark:text-emerald-300">View full history<ChevronRight className="ml-1 h-4 w-4" /></Link></Panel></div>;
  };

  const renderRegional = () => <Panel title="Language & regional settings" description="Choose how PropatiBox formats messages, dates, and account activity for you."><form onSubmit={saveRegional} className="space-y-6"><div className="grid gap-5 sm:grid-cols-2"><Field htmlFor="preferred-language" label="Preferred language"><select id="preferred-language" className={inputClass} value={language} onChange={(e) => setLanguage(e.target.value)}><option value="en">English</option><option value="yo">Yorùbá</option><option value="ig">Igbo</option><option value="ha">Hausa</option></select></Field><Field htmlFor="time-zone" label="Time zone"><select id="time-zone" className={inputClass} value={timeZone} onChange={(e) => setTimeZone(e.target.value)}><option value="Africa/Lagos">West Africa Time · Lagos</option><option value="Africa/Accra">Greenwich Mean Time · Accra</option><option value="Europe/London">Greenwich Mean Time · London</option><option value="America/New_York">Eastern Time · New York</option><option value="UTC">UTC</option></select></Field></div><p className="flex items-start gap-2 rounded-lg bg-zinc-50 p-3 text-xs leading-5 text-zinc-600 dark:bg-zinc-800/60 dark:text-zinc-400"><Globe2 className="mt-0.5 h-4 w-4 shrink-0" />Nigeria remains the default jurisdiction for your account and organization records.</p><FormActions dirty={regionalDirty} saving={regionalSaving} message={regionalMessage} error={regionalError} /></form></Panel>;

  const renderSecurity = () => <div className="space-y-5"><Panel title="Password & authentication" description="Manage sign-in methods through Clerk, the secure authentication provider for your account."><div className="divide-y divide-zinc-100 dark:divide-white/[0.06]"><div className="flex flex-col gap-3 py-4 first:pt-0 sm:flex-row sm:items-center sm:justify-between"><div className="flex gap-3"><LockKeyhole className="mt-0.5 h-5 w-5 text-zinc-500" /><div><p className="text-sm font-medium">Password and connected sign-in methods</p><p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{user?.passwordEnabled ? 'A password is configured for this account.' : 'Manage your password, email, and connected sign-in methods.'}</p></div></div><Button type="button" variant="outline" onClick={() => clerk.openUserProfile()}>Manage sign-in</Button></div><div className="py-4"><MfaBlock /></div></div></Panel><Panel title="Account recovery" description="Recovery options are handled by your authentication provider. PropatiBox never displays passwords or authentication secrets."><div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div className="flex gap-3"><Mail className="mt-0.5 h-5 w-5 text-zinc-500" /><div><p className="text-sm font-medium">Recovery email and verification</p><p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">Review recovery details and verification methods in your secure account profile.</p></div></div><Button type="button" variant="outline" onClick={() => clerk.openUserProfile()}>Review recovery</Button></div></Panel></div>;

  const renderSessions = () => <Panel title="Sessions & devices" description="Review where your account is signed in and revoke access through Clerk's secure session controls."><div className="rounded-lg bg-zinc-50 p-4 dark:bg-zinc-800/60"><div className="flex gap-3"><Laptop2 className="mt-0.5 h-5 w-5 text-zinc-500" /><div><p className="text-sm font-medium">Active sessions</p><p className="mt-1 text-sm leading-6 text-zinc-600 dark:text-zinc-400">Session names, device identifiers, and revocation controls are not copied into PropatiBox. Open your secure account profile to manage them.</p></div></div><Button type="button" className="mt-4" variant="outline" onClick={() => clerk.openUserProfile()}>Review sessions & devices</Button></div><div className="mt-5 grid gap-4 sm:grid-cols-2"><div className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800"><p className="text-xs text-zinc-500">Last recorded dashboard login</p><p className="mt-1 text-sm font-medium text-zinc-900 dark:text-zinc-100">{dateLabel(p?.lastLogin)}</p></div><div className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800"><p className="text-xs text-zinc-500">Two-factor authentication</p><p className="mt-1 text-sm font-medium text-zinc-900 dark:text-zinc-100">Manage in Password & authentication</p></div></div></Panel>;

  const billingQuery = useQuery({ queryKey: ['estate-settings', 'billing', organization.selected?.id], enabled: activeSection === 'billing', queryFn: () => request<BillingData>(`/api/dashboard/estate-manager/subscription${organization.selected ? `?orgId=${organization.selected.id}` : ''}`) });
  const renderBilling = () => { const data = billingQuery.data; const money = (value: number, currency = 'NGN') => new Intl.NumberFormat('en-NG', { style: 'currency', currency, maximumFractionDigits: 2 }).format(value); return <div className="space-y-5"><Panel title="Subscription & billing" description="Review the plan, usage, renewal dates, and settled billing records for your organization." action={<Button asChild variant="outline"><Link href={`${ROOT}/subscription`}>Open full billing view</Link></Button>}><LoadState loading={billingQuery.isPending} error={billingQuery.error} retry={billingQuery.refetch} />{data?.noOrg && <p className="text-sm text-zinc-600 dark:text-zinc-400">Create or link an organization to view subscription details.</p>}{data?.org && <><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><div className="rounded-lg bg-zinc-50 p-4 dark:bg-zinc-800/60"><p className="text-xs text-zinc-500">Current plan</p><p className="mt-1 font-semibold text-zinc-950 dark:text-white">{data.planDetails?.name || data.org.planTier}</p></div><div className="rounded-lg bg-zinc-50 p-4 dark:bg-zinc-800/60"><p className="text-xs text-zinc-500">Status</p><div className="mt-2"><Status value={data.subscription?.status || 'not_started'} /></div></div><div className="rounded-lg bg-zinc-50 p-4 dark:bg-zinc-800/60"><p className="text-xs text-zinc-500">Billing cycle</p><p className="mt-1 font-semibold text-zinc-950 dark:text-white">{data.subscription ? `${dateLabel(data.subscription.currentPeriodStart)} to ${dateLabel(data.subscription.currentPeriodEnd)}` : 'Not recorded'}</p></div><div className="rounded-lg bg-zinc-50 p-4 dark:bg-zinc-800/60"><p className="text-xs text-zinc-500">Renewal date</p><p className="mt-1 font-semibold text-zinc-950 dark:text-white">{dateLabel(data.subscription?.nextBillingDate)}</p></div></div><div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-sm text-zinc-600 dark:text-zinc-400"><span>{data.unitCount} units in use</span><span>{data.teamMemberCount} active team members</span><span>Billing email: {data.org.billingEmail || 'Not provided'}</span></div></>}</Panel><Panel title="Payment history" description="Only settled subscription transactions appear here.">{data?.billingHistory?.length ? <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-left text-sm"><caption className="sr-only">Subscription payment history</caption><thead><tr className="border-b border-zinc-200 text-xs text-zinc-500 dark:border-zinc-800"><th className="py-3 pr-4">Date / reference</th><th className="py-3 pr-4">Amount</th><th className="py-3">Status</th></tr></thead><tbody>{data.billingHistory.map((item) => <tr key={item.id} className="border-b border-zinc-100 last:border-0 dark:border-white/[0.06]"><td className="py-4 pr-4"><p>{dateLabel(item.date)}</p><p className="mt-1 text-xs text-zinc-500">{item.reference}</p></td><td className="py-4 pr-4">{money(item.amount, item.currency || 'NGN')}</td><td className="py-4"><Status value={item.status} /></td></tr>)}</tbody></table></div> : <div className="flex items-center gap-3 text-sm text-zinc-600 dark:text-zinc-400"><CreditCard className="h-5 w-5" />No settled subscription payments were found.</div>}<div className="mt-4 flex flex-wrap gap-4 border-t border-zinc-100 pt-4 text-sm dark:border-white/[0.06]"><Link href={`${ROOT}/billing`} className="font-medium text-emerald-700 hover:underline dark:text-emerald-300">View issued invoices</Link><Link href={`${ROOT}/subscription`} className="font-medium text-emerald-700 hover:underline dark:text-emerald-300">View receipts and plan changes</Link></div></Panel></div>; };

  const renderStatus = () => <Panel title="Account status" description="Your account state affects access to your dashboard, organization, and property operations."><div className="flex flex-col gap-4 rounded-lg bg-zinc-50 p-4 dark:bg-zinc-800/60 sm:flex-row sm:items-start sm:justify-between"><div className="flex gap-3"><BadgeCheck className="mt-0.5 h-5 w-5 text-emerald-600" /><div><p className="text-sm font-medium">{p?.isActive && !p.isBanned ? 'Account is active' : 'Account needs attention'}</p><p className="mt-1 text-sm leading-6 text-zinc-600 dark:text-zinc-400">{p?.isBanned ? p.banReason || 'This account has been restricted. Contact support for next steps.' : 'You can use your estate manager dashboard and organization permissions.'}</p></div></div><StatusBadge label={p?.isActive && !p.isBanned ? 'Active' : 'Restricted'} tone={p?.isActive && !p.isBanned ? 'success' : 'danger'} /></div><dl className="mt-5 grid gap-5 sm:grid-cols-3"><Fact label="Account created" value={dateLabel(p?.createdAt)} /><Fact label="Last dashboard login" value={dateLabel(p?.lastLogin)} /><Fact label="Assigned role" value="Estate manager" /></dl></Panel>;
  const renderDanger = () => <Panel title="Deactivation & deletion" description="Account closure is a controlled support process so active agreements, properties, payments, and organization records are not lost accidentally."><div className="flex gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-amber-900 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-200"><CircleAlert className="mt-0.5 h-5 w-5 shrink-0" /><div><p className="text-sm font-medium">Review active obligations first</p><p className="mt-1 text-sm leading-6">Before closure, support will confirm ownership, billing, open agreements, and organization access. This prevents a personal account change from orphaning shared records.</p></div></div><div className="mt-5 flex flex-col gap-4 rounded-lg border border-zinc-200 p-4 dark:border-zinc-800 sm:flex-row sm:items-center sm:justify-between"><div><p className="text-sm font-medium">Request account closure</p><p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">This starts a review. It does not delete anything immediately.</p></div><Button asChild variant="outline"><Link href="/contact-us?topic=account-closure">Contact support</Link></Button></div></Panel>;

  const renderSection = () => { switch (activeSection) { case 'organization': return renderOrganization(); case 'verification': return renderVerification(); case 'notifications': return <NotificationSettings email={p?.email || ''} phone={p?.phone || null} phoneVerified={!!p?.phoneVerified} onDirtyChange={setNotificationsDirty} />; case 'regional': return renderRegional(); case 'security': return renderSecurity(); case 'sessions': return renderSessions(); case 'billing': return renderBilling(); case 'status': return renderStatus(); case 'danger': return renderDanger(); default: return renderPersonal(); } };

  if (profile.isPending) return <div className="mx-auto w-full max-w-7xl px-4 py-8 lg:px-8"><LoadState loading /></div>;
  if (profile.error || !p) return <div className="mx-auto w-full max-w-7xl px-4 py-8 lg:px-8"><LoadState error={profile.error || new Error('Your account profile could not be loaded.')} retry={profile.refetch} /></div>;

  return <div className="mx-auto w-full max-w-7xl px-4 pb-24 pt-6 sm:px-6 lg:px-8 lg:pb-10"><header className="mb-7"><nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-2 text-xs text-zinc-500"><Link href={ROOT} className="hover:text-zinc-900 dark:hover:text-white">Dashboard</Link><ChevronRight aria-hidden className="h-3.5 w-3.5" /><span className="text-zinc-700 dark:text-zinc-300">Account & organization</span></nav><div className="flex flex-col gap-5 border-b border-zinc-200 pb-6 dark:border-white/[0.08] lg:flex-row lg:items-end lg:justify-between"><div><h1 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white sm:text-3xl">Account & organization</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-600 dark:text-zinc-400">Manage your personal account, organization, verification, preferences, and billing from one place.</p></div><StatusBadge label="Active account" tone="success" /></div></header><div className="mb-7 grid gap-4 rounded-xl border border-zinc-200 bg-white p-4 dark:border-white/[0.08] dark:bg-zinc-900 sm:grid-cols-[minmax(0,1fr)_260px] sm:p-5"><div className="flex min-w-0 items-center gap-3"><div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-emerald-50 font-semibold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">{avatar ? <img src={avatar} alt="" className="h-full w-full object-cover" /> : initials}</div><div className="min-w-0"><p className="truncate font-semibold text-zinc-950 dark:text-white">{p.displayName || p.fullName}</p><p className="mt-1 truncate text-sm text-zinc-600 dark:text-zinc-400">Estate manager{org ? ` · ${org.name}` : ''}</p></div></div><div className="border-t border-zinc-100 pt-4 sm:border-l sm:border-t-0 sm:pl-5 sm:pt-0"><div className="flex items-center justify-between gap-3 text-sm"><span className="font-medium text-zinc-900 dark:text-zinc-100">Profile completion</span><span className="font-semibold tabular-nums text-zinc-950 dark:text-white">{completion.percent}%</span></div><div className="mt-3 h-2 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800"><div className="h-full rounded-full bg-emerald-500 transition-[width] duration-300" style={{ width: `${completion.percent}%` }} /></div><p className="mt-2 text-xs text-zinc-500">{completion.complete} of {completion.total} items complete</p></div></div><div className="grid min-w-0 gap-6 lg:grid-cols-[232px_minmax(0,1fr)]"><aside className="min-w-0"><nav aria-label="Account settings" className="flex gap-1 overflow-x-auto pb-2 lg:block lg:space-y-5 lg:overflow-visible lg:pb-0">{navigation.map((group) => <div key={group.title} className="shrink-0 lg:space-y-1"><p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-500">{group.title}</p><div className="flex gap-1 lg:block">{group.items.map((item) => { const Icon = item.icon; const active = activeSection === item.id; return <Link key={item.id} href={sectionHref(item.id)} aria-current={active ? 'page' : undefined} onClick={(event) => { if (personalDirty || orgDirty || regionalDirty || notificationsDirty) { if (!window.confirm('You have unsaved changes. Leave without saving?')) event.preventDefault(); } else setActiveSection(item.id); }} className={`flex min-h-10 shrink-0 items-center gap-2 rounded-lg px-3 text-left text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 lg:w-full ${active ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300' : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white'}`}><Icon aria-hidden className="h-4 w-4 shrink-0" />{item.label}</Link>; })}</div></div>)}</nav><div className="mt-6 hidden rounded-lg border border-zinc-200 p-3 lg:block dark:border-zinc-800"><p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">Complete your profile</p><p className="mt-1 text-xs leading-5 text-zinc-500">Required details keep your account ready for verification and operations.</p><div className="mt-3 space-y-0.5">{completion.items.map((item) => <CompletionItem key={item.label} {...item} />)}</div></div></aside><main className="min-w-0" aria-labelledby="settings-section-title"><div className="mb-4 flex items-center justify-between gap-3"><div><p className="text-xs font-medium text-zinc-500">Account settings</p><h2 id="settings-section-title" className="mt-1 text-lg font-semibold text-zinc-950 dark:text-white">{activeLabel}</h2></div>{activeSection !== 'personal' && <Link href={sectionHref('personal')} className="text-sm font-medium text-emerald-700 hover:text-emerald-800 dark:text-emerald-300">Personal profile</Link>}</div>{renderSection()}</main></div></div>;
}
