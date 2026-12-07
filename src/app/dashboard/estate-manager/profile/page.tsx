'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useClerk, useUser } from '@clerk/nextjs';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Circle,
  LockKeyhole,
  UserRound,
  Bell,
  ShieldCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useKycStatus } from '@/lib/dojah-client';
import NotificationSettings from '@/components/estate-settings/NotificationSettings';
import {
  dateLabel,
  Fact,
  Feedback,
  Field,
  inputClass,
  LoadState,
  request,
  ROOT,
  Section,
  SettingsPage,
  Status,
  useSettingsOrganization,
  useUnsavedChanges,
} from '@/components/estate-settings/shared';

interface Profile {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  phoneVerified: boolean;
  avatarUrl: string | null;
  role: string;
  lastLogin: string | null;
}
const sections = [
  { id: 'personal', label: 'Personal Details', icon: UserRound },
  { id: 'organization', label: 'Organization Profile', icon: Building2 },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'security', label: 'Security', icon: ShieldCheck },
] as const;
type SectionId = (typeof sections)[number]['id'];
const countries = [
  { code: '+234', label: 'Nigeria (+234)' },
  { code: '+233', label: 'Ghana (+233)' },
  { code: '+44', label: 'United Kingdom (+44)' },
  { code: '+1', label: 'US / Canada (+1)' },
  { code: '', label: 'Other country' },
];
function splitPhone(value: string | null) {
  const phone = value || '';
  const country = countries.find((item) => item.code && phone.startsWith(item.code));
  return {
    code: country?.code ?? (phone.startsWith('+') ? '' : '+234'),
    number: country ? phone.slice(country.code.length).trim() : phone,
  };
}

export default function EstateManagerProfilePage() {
  const { user, isLoaded } = useUser();
  const clerk = useClerk();
  const cache = useQueryClient();
  const organization = useSettingsOrganization();
  const kyc = useKycStatus();
  const profile = useQuery({
    queryKey: ['estate-settings', 'profile'],
    queryFn: async () => (await request<{ data: Profile }>('/api/users/me/profile')).data,
    refetchOnWindowFocus: false,
  });
  const [section, setSection] = useState<SectionId>('personal');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState({ code: '+234', number: '' });
  const [saving, setSaving] = useState(false);
  const [photoSaving, setPhotoSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const [preferencesDirty, setPreferencesDirty] = useState(false);
  useEffect(() => {
    const hash = window.location.hash.slice(1);
    if (sections.some((item) => item.id === hash)) setSection(hash as SectionId);
  }, []);
  useEffect(() => {
    if (profile.data) {
      setFullName(profile.data.fullName || '');
      setPhone(splitPhone(profile.data.phone));
    }
  }, [profile.data]);
  const savedPhone = splitPhone(profile.data?.phone || null);
  const phoneChanged = phone.code !== savedPhone.code || phone.number !== savedPhone.number;
  const dirty = !!profile.data && (fullName !== profile.data.fullName || phoneChanged);
  const normalizedPhone = phone.number.trim()
    ? phone.number.trim().startsWith('+')
      ? phone.number.replace(/[\s()-]/g, '')
      : phone.code
        ? phone.code + phone.number.replace(/\D/g, '').replace(/^0+/, '')
        : phone.number.replace(/[\s()-]/g, '')
    : '';
  const nameError =
    fullName.trim().length < 2
      ? 'Enter your full name (at least 2 characters).'
      : fullName.trim().length > 120
        ? 'Use 120 characters or fewer.'
        : '';
  const phoneError =
    phoneChanged &&
    normalizedPhone &&
    (!/^\+[1-9]\d{6,14}$/.test(normalizedPhone) || /[^\d\s+()-]/.test(phone.number))
      ? 'Enter a valid number with country code, for example +234 803 123 4567.'
      : '';
  useUnsavedChanges(dirty || preferencesDirty);
  const selectSection = (id: SectionId) => {
    if (
      preferencesDirty &&
      id !== section &&
      !window.confirm('Discard your unsaved notification preferences?')
    )
      return;
    setSection(id);
    window.history.replaceState(window.history.state, '', `#${id}`);
  };
  const manageAccount = () => clerk.openUserProfile();
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!dirty || nameError || phoneError) return;
    setSaving(true);
    setMessage('');
    setFailed(false);
    try {
      const result = await request<{ data: Partial<Profile> }>('/api/users/me/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: fullName.trim(),
          ...(phoneChanged ? { phone: normalizedPhone || null } : {}),
        }),
      });
      cache.setQueryData(['estate-settings', 'profile'], { ...profile.data, ...result.data });
      setFullName(result.data.fullName ?? fullName.trim());
      setPhone(splitPhone(result.data.phone ?? null));
      setMessage('Personal details saved.');
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : 'Could not save your details.');
    } finally {
      setSaving(false);
    }
  };
  const updatePhoto = async (file: File | null) => {
    if (!user) return;
    if (
      file &&
      (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
        file.size > 5 * 1024 * 1024)
    ) {
      setFailed(true);
      setMessage('Choose a JPG, PNG, or WebP image smaller than 5 MB.');
      return;
    }
    setPhotoSaving(true);
    setMessage('');
    setFailed(false);
    try {
      await user.setProfileImage({ file });
      await user.reload();
      setMessage(file ? 'Profile photo updated.' : 'Profile photo removed.');
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : 'Could not update your photo.');
    } finally {
      setPhotoSaving(false);
    }
  };
  const p = profile.data;
  const org = organization.data;
  const checklist = [
    { label: 'Personal details', done: !!p?.fullName?.trim(), section: 'personal' },
    { label: 'Email connected', done: !!p?.email, section: 'personal' },
    { label: 'Phone number', done: !!p?.phone, section: 'personal' },
    { label: 'Organization profile', done: !!org?.name, section: 'organization' },
    { label: 'Office address', done: !!org?.address, section: 'organization' },
    { label: 'Identity verification', done: kyc.data?.status === 'approved', section: null },
  ];
  const progressKnown = !!p && !kyc.loading && !kyc.error && (!organization.selected || !!org);
  const completed = checklist.filter((item) => item.done).length;
  const percent = Math.round((completed / checklist.length) * 100);
  const avatar = user ? (user.hasImage ? user.imageUrl : null) : p?.avatarUrl;
  const checklistContent = (
    <>
      <ul className="mt-3 space-y-1">
        {checklist.map((item) => (
          <li key={item.label}>
            {item.section ? (
              <button
                type="button"
                className="flex min-h-10 items-center gap-2 text-left text-xs text-muted-foreground hover:text-primary"
                onClick={() => selectSection(item.section as SectionId)}
              >
                {item.done ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
                ) : (
                  <Circle className="h-4 w-4 shrink-0" />
                )}
                {item.label}
              </button>
            ) : (
              <Link
                href={`${ROOT}/verification`}
                className="flex min-h-10 items-center gap-2 text-xs text-muted-foreground hover:text-primary"
              >
                {item.done ? (
                  <CheckCircle2 className="h-4 w-4 text-primary" />
                ) : (
                  <Circle className="h-4 w-4" />
                )}
                {item.label}
              </Link>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs leading-5 text-muted-foreground">
        Saved profile details. Workspace setup is tracked separately in{' '}
        <Link className="text-primary underline" href={`${ROOT}/onboarding`}>
          Onboarding
        </Link>
        .
      </p>
    </>
  );
  return (
    <SettingsPage
      title="My Profile"
      description="Manage your personal information, organization details, communication preferences, and account security."
      action={
        <Button variant="outline" asChild>
          <Link href={`${ROOT}/organizations`}>
            Manage Organization
            <ArrowUpRight className="ml-2 h-4 w-4" />
          </Link>
        </Button>
      }
    >
      <LoadState loading={profile.isPending} error={profile.error} retry={profile.refetch} />
      {p && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-5 rounded-xl border border-border bg-card px-5 py-4">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/10 font-semibold text-primary">
                {avatar ? (
                  <img src={avatar} alt="" className="h-full w-full object-cover" />
                ) : (
                  p.fullName.slice(0, 2).toUpperCase()
                )}
              </div>
              <div className="min-w-0">
                <p className="break-words font-semibold">{p.fullName}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Estate Manager · {organization.selected?.name || 'No organization linked'}
                </p>
              </div>
            </div>
            <div className="w-full sm:w-52">
              <div className="mb-2 flex items-center justify-between gap-3 text-xs">
                <span>Profile completeness</span>
                <span className="font-semibold">
                  {progressKnown ? `${percent}%` : 'Unavailable'}
                </span>
              </div>
              {progressKnown && (
                <progress
                  aria-label="Profile completeness"
                  value={completed}
                  max={checklist.length}
                  className="h-1.5 w-full accent-primary"
                />
              )}
            </div>
          </div>
          <div className="grid min-w-0 gap-6 lg:grid-cols-[200px_minmax(0,1fr)] xl:grid-cols-[220px_minmax(0,1fr)]">
            <aside className="min-w-0">
              <nav
                aria-label="Profile sections"
                className="flex gap-1 overflow-x-auto pb-2 lg:flex-col"
              >
                {sections.map((item) => (
                  <button
                    type="button"
                    key={item.id}
                    onClick={() => selectSection(item.id)}
                    aria-current={section === item.id ? 'location' : undefined}
                    className={`flex min-h-11 shrink-0 items-center gap-2 rounded-lg px-3 text-left text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${section === item.id ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted hover:text-foreground'}`}
                  >
                    <item.icon aria-hidden className="h-4 w-4" />
                    {item.label}
                  </button>
                ))}
              </nav>
              <div className="mt-6 hidden border-t border-border pt-5 lg:block">
                <p className="text-xs font-semibold">Complete your profile</p>
                {checklistContent}
              </div>
            </aside>
            <div className="min-w-0 space-y-5">
              {dirty && section !== 'personal' && (
                <p role="status" className="text-sm text-muted-foreground">
                  Your personal details draft is kept.{' '}
                  <button
                    type="button"
                    className="text-primary underline"
                    onClick={() => selectSection('personal')}
                  >
                    Return to save changes
                  </button>
                  .
                </p>
              )}
              {section === 'personal' && (
                <Section
                  title="Personal Details"
                  description="Your contact information and identity within this workspace."
                >
                  <form onSubmit={save} className="space-y-6">
                    <div className="flex flex-wrap items-center gap-4 border-b border-border pb-6">
                      <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-full bg-primary/10 text-xl font-semibold text-primary">
                        {avatar ? (
                          <img
                            src={avatar}
                            alt="Your profile"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <UserRound className="h-7 w-7" />
                        )}
                      </div>
                      <div>
                        <div className="flex flex-wrap gap-2">
                          <label
                            className={`inline-flex min-h-10 items-center rounded-lg border border-border px-4 text-sm font-medium ${!user || photoSaving ? 'cursor-not-allowed opacity-50' : 'cursor-pointer hover:bg-muted'}`}
                            htmlFor="profile-photo"
                          >
                            {photoSaving ? 'Updating photo…' : 'Upload photo'}
                            <input
                              id="profile-photo"
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              className="sr-only"
                              disabled={!user || photoSaving}
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) void updatePhoto(file);
                                e.target.value = '';
                              }}
                            />
                          </label>
                          <Button
                            type="button"
                            variant="ghost"
                            disabled={!user?.hasImage || photoSaving}
                            onClick={() => updatePhoto(null)}
                          >
                            Remove
                          </Button>
                        </div>
                        <p className="mt-2 text-xs text-muted-foreground">
                          JPG, PNG, or WebP · up to 5 MB. Changes save immediately.
                        </p>
                      </div>
                    </div>
                    <fieldset disabled={saving} className="grid gap-5 sm:grid-cols-2">
                      <Field htmlFor="full-name" label="Full name *" error={nameError}>
                        <input
                          id="full-name"
                          autoComplete="name"
                          required
                          maxLength={120}
                          className={inputClass}
                          value={fullName}
                          aria-invalid={!!nameError}
                          aria-describedby={nameError ? 'full-name-error' : undefined}
                          onChange={(e) => {
                            setFullName(e.target.value);
                            setMessage('');
                          }}
                        />
                      </Field>
                      <Field
                        htmlFor="account-email"
                        label="Email address"
                        hint="Managed securely through your sign-in account."
                      >
                        <div className="relative">
                          <input
                            id="account-email"
                            className={`${inputClass} pr-10`}
                            readOnly
                            value={user?.primaryEmailAddress?.emailAddress || p.email}
                          />
                          <LockKeyhole
                            aria-hidden
                            className="absolute right-3 top-3 h-4 w-4 text-muted-foreground"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={!user}
                          className="mt-2 min-h-8 text-xs font-medium text-primary underline disabled:text-muted-foreground"
                          onClick={manageAccount}
                        >
                          Manage email
                        </button>
                      </Field>
                      <Field
                        htmlFor="phone-number"
                        label="Phone number"
                        error={phoneError}
                        hint={
                          !phoneChanged && p.phoneVerified
                            ? 'Verified phone number'
                            : 'Not verified. Updating your number requires verification again.'
                        }
                      >
                        <div className="flex flex-col gap-2 xl:flex-row">
                          <select
                            aria-label="Phone country code"
                            className={`${inputClass} xl:w-40`}
                            value={phone.code}
                            onChange={(e) => setPhone({ ...phone, code: e.target.value })}
                          >
                            {countries.map((country) => (
                              <option key={country.label} value={country.code}>
                                {country.label}
                              </option>
                            ))}
                          </select>
                          <input
                            id="phone-number"
                            type="tel"
                            autoComplete="tel-national"
                            inputMode="tel"
                            className={`${inputClass} min-w-0`}
                            value={phone.number}
                            placeholder={phone.code ? '803 123 4567' : '+country code and number'}
                            aria-invalid={!!phoneError}
                            aria-describedby={phoneError ? 'phone-number-error' : undefined}
                            onChange={(e) => {
                              setPhone({ ...phone, number: e.target.value });
                              setMessage('');
                            }}
                          />
                        </div>
                      </Field>
                      <Field
                        htmlFor="account-role"
                        label="Account role"
                        hint="Assigned to your account and not editable here."
                      >
                        <input
                          id="account-role"
                          className={inputClass}
                          readOnly
                          value="Estate Manager"
                        />
                      </Field>
                    </fieldset>
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
                      <Feedback
                        message={message || (dirty ? 'You have unsaved changes.' : '')}
                        error={failed}
                      />
                      <Button
                        type="submit"
                        disabled={!dirty || !!nameError || !!phoneError || saving}
                      >
                        {saving ? 'Saving…' : 'Save Changes'}
                      </Button>
                    </div>
                  </form>
                </Section>
              )}
              {section === 'organization' && (
                <Section
                  title="Organization Profile"
                  description="Shared business information is managed centrally in Organization Settings."
                >
                  <LoadState
                    loading={organization.isFetching && !org}
                    error={organization.error}
                    retry={organization.refetch}
                  />
                  {org ? (
                    <>
                      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                        <p className="font-medium">{org.name}</p>
                        <Status value={org.verified ? 'verified' : 'Not verified'} />
                      </div>
                      <dl className="grid gap-6 sm:grid-cols-2">
                        <Fact label="Organization name" value={org.name} />
                        <Fact label="CAC registration number" value={org.cacNumber} />
                        <Fact
                          label="Registered business address / office location"
                          value={org.address}
                        />
                        <Fact label="Billing email" value={org.billingEmail} />
                        <Fact label="Legal business name" value="Not recorded separately" />
                        <Fact label="Operating / trading name" value="Not recorded separately" />
                        <Fact label="Organization type" value="Not recorded" />
                        <Fact label="Verified on" value={dateLabel(org.verifiedAt)} />
                      </dl>
                      <p className="mt-6 text-xs leading-5 text-muted-foreground">
                        These are shared, read-only details. An organization owner or manager can
                        edit the supported fields in Organization Settings.
                      </p>
                      <Button asChild variant="outline" className="mt-4">
                        <Link href={`${ROOT}/organizations`}>Edit Organization Details</Link>
                      </Button>
                    </>
                  ) : (
                    !organization.isFetching &&
                    !organization.error && (
                      <>
                        <p className="text-sm text-muted-foreground">
                          No organization is linked to this account.
                        </p>
                        <Button asChild className="mt-4">
                          <Link href={`${ROOT}/organizations/new`}>Create organization</Link>
                        </Button>
                      </>
                    )
                  )}
                </Section>
              )}
              {section === 'notifications' && (
                <NotificationSettings
                  email={p.email}
                  phone={p.phone}
                  phoneVerified={p.phoneVerified}
                  onDirtyChange={setPreferencesDirty}
                />
              )}
              {section === 'security' && (
                <Section
                  title="Security"
                  description="Manage authentication, recovery, and signed-in devices through your secure account settings."
                >
                  <div className="divide-y divide-border">
                    {[
                      {
                        title: 'Two-factor authentication',
                        detail:
                          !isLoaded || !user
                            ? 'Status unavailable without an active sign-in session.'
                            : user.twoFactorEnabled
                              ? 'Enabled. Manage your factors and recovery options.'
                              : 'Not enabled. Add another layer of protection to your account.',
                        action: 'Manage two-factor authentication',
                      },
                      {
                        title: 'Password',
                        detail: user?.passwordEnabled
                          ? 'A password is configured for your account.'
                          : 'Manage your password or connected sign-in methods.',
                        action: 'Manage password',
                      },
                      {
                        title: 'Sessions and devices',
                        detail:
                          'Review active sessions and revoke access to other devices. Available controls depend on your sign-in method.',
                        action: 'Review active sessions',
                      },
                    ].map((row) => (
                      <div
                        key={row.title}
                        className="flex flex-col justify-between gap-3 py-5 first:pt-0 xl:flex-row xl:items-center"
                      >
                        <div>
                          <h3 className="text-sm font-semibold">{row.title}</h3>
                          <p className="mt-1 max-w-md text-sm leading-6 text-muted-foreground">
                            {row.detail}
                          </p>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          className="shrink-0"
                          disabled={!user}
                          onClick={manageAccount}
                        >
                          {row.action}
                        </Button>
                      </div>
                    ))}
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">
                    Last recorded login: {dateLabel(p.lastLogin)}. Sign-in and recovery alerts are
                    controlled by your authentication provider.
                  </p>
                  <div className="mt-6 border-t border-border pt-5">
                    <Link
                      className="text-sm font-medium text-primary underline"
                      href={`${ROOT}/organizations`}
                    >
                      Manage organization roles and team access
                    </Link>
                  </div>
                </Section>
              )}
              <details className="rounded-xl border border-border bg-card p-4 lg:hidden">
                <summary className="cursor-pointer text-sm font-medium">
                  Profile checklist{' '}
                  {progressKnown ? `· ${completed} of ${checklist.length} complete` : ''}
                </summary>
                {checklistContent}
              </details>
            </div>
          </div>
        </>
      )}
    </SettingsPage>
  );
}
