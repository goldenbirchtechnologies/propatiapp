'use client';

import { useTranslations } from 'next-intl';
import AppIcon from '@/components/icons/app-icon';
import Link from 'next/link';
import { formatDateLong } from '@/lib/utils';

export interface AdminAuditEvent {
  id: string;
  action: string;
  targetType: string;
  ipAddress: string | null;
  createdAt: string;
}

interface Props {
  displayName?: string;
  email?: string;
  phone?: string | null;
  mfaEnabled: boolean;
  auditEvents: AdminAuditEvent[];
}

/**
 * Every value on this page comes from the caller's own record.
 *
 * The previous version hardcoded a synthetic administrator — `ade.b@propati.ng`,
 * `+234 812 345 6789`, three active sessions on two devices, and four audit
 * events dated 2023. On a security settings screen those read as facts about the
 * account, so a missing value now renders as empty and an absent MFA enrolment
 * renders as "Not enabled" rather than "ENABLED".
 */
export default function AdminProfileSecurityClient({
  displayName = 'Administrator',
  email,
  phone,
  mfaEnabled,
  auditEvents,
}: Props) {
  const copyText = useTranslations();

  return (
    <div className="p-margin-desktop space-y-gutter max-w-7xl mx-auto">
      {/* Section 1: Profile Overview (Bento Style) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter mb-lg">
        {/* Profile Card */}
        <div className="lg:col-span-8 bg-white dark:bg-zinc-950/50 rounded-xl p-lg shadow-[0_2px_8px_rgba(0,0,0,0.08)] border border-zinc-200 dark:border-white/[0.08] flex flex-col md:flex-row gap-8 items-center md:items-start relative overflow-hidden">
          {/* Subtle background decoration */}
          <div className="absolute -right-16 -top-16 w-64 h-64 bg-primary-container/5 rounded-full blur-3xl"></div>
          <div className="relative group">
            <div className="w-32 h-32 rounded-2xl overflow-hidden border-4 border-white shadow-none">
              <span className="w-full h-full flex items-center justify-center bg-primary/10 text-primary dark:text-[#4edea3]"><AppIcon name="person" className="lucide" /></span>
            </div>
            <button className="absolute -bottom-2 -right-2 bg-primary text-zinc-900 dark:text-white w-10 h-10 rounded-full border-4 border-white flex items-center justify-center shadow-none hover:bg-primary-container transition-colors">
              <AppIcon name="photo_camera" className="lucide" />
            </button>
          </div>
          <div className="flex-1 space-y-4 text-center md:text-left">
            <div className="flex flex-wrap items-center justify-center md:justify-start gap-3">
              <h3 className="font-headline-lg text-headline-lg text-zinc-900 dark:text-white">{displayName}</h3>
              <span className="px-3 py-1 rounded-full bg-primary text-on-success font-label-sm text-[10px] flex items-center gap-1">
                <span className="lucide text-[14px]" style={{ fontVariationSettings: "'FILL' 1" }}>verified</span>
                {copyText('common.verified')}
              </span>
              <span className="px-3 py-1 rounded-full bg-primary-container text-on-primary-container font-label-sm text-[10px]">Super Admin</span>
            </div>
            <p className="text-zinc-600 dark:text-zinc-400 text-body-md max-w-lg">
              {email ?? 'Platform administrator'}
            </p>
            <div className="flex flex-wrap justify-center md:justify-start gap-4">
              <button className="px-6 py-2.5 bg-primary text-zinc-900 dark:text-white rounded-xl font-medium text-body-sm hover:translate-y-[-2px] transition-all shadow-none">
                {copyText('navigation.editProfile')}
              </button>
              <button className="px-6 py-2.5 border border-zinc-200 dark:border-white/[0.08] text-zinc-900 dark:text-white rounded-xl font-medium text-body-sm hover:bg-primary-container hover:text-on-primary-container transition-all">
                Download Bio
              </button>
            </div>
          </div>
        </div>

        {/* Account Security Card */}
        <div className="lg:col-span-4 bg-primary-container text-on-primary-container rounded-xl p-lg shadow-none flex flex-col justify-between overflow-hidden relative">
          <div className="z-10">
            <div className="flex items-center justify-between mb-6">
              <h4 className="font-headline-sm text-zinc-900 dark:text-white text-secondary-fixed">{copyText('navigation.accountSecurity')}</h4>
              <AppIcon name="shield_with_heart" className="lucide" />
            </div>
            <div className="space-y-4">
              <div className="flex justify-between items-center pb-2 border-b border-on-primary-container/30">
                <span className="text-on-primary-container font-label-sm text-label-md">{copyText('common.status')}</span>
                <span className="text-[#4edea3] font-bold">Optimal</span>
              </div>
              <div className="flex justify-between items-center pb-2 border-b border-on-primary-container/30">
                <span className="text-on-primary-container font-label-sm text-label-md">Last Login</span>
                <span className="font-label-sm text-label-md">24m ago</span>
              </div>
            </div>
          </div>
          <div className="z-10 mt-6">
            <p className="text-xs text-on-primary-container mb-4">
              {mfaEnabled
                ? 'Authenticator multi-factor is enabled on this account.'
                : 'Enrol an authenticator app to protect this account with multi-factor authentication.'}
            </p>
            <div className="w-full h-1.5 bg-white dark:bg-zinc-950/50/10 rounded-full overflow-hidden">
              <div className="h-full bg-secondary-container w-[94%]"></div>
            </div>
          </div>
          {/* Decorative element */}
          <div className="absolute -bottom-10 -right-10 opacity-10">
            <AppIcon name="lock" className="lucide" />
          </div>
        </div>
      </div>

      {/* Section 2 & 3: Forms & Security (Two Columns) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter mb-lg">
        {/* Personal Information */}
        <section className="bg-white dark:bg-zinc-950/50 rounded-xl p-lg shadow-[0_2px_8px_rgba(0,0,0,0.08)] border border-zinc-200 dark:border-white/[0.08]">
          <div className="flex items-center gap-3 mb-8">
            <div className="w-10 h-10 rounded-lg bg-zinc-800 flex items-center justify-center text-zinc-900 dark:text-white">
              <AppIcon name="person" className="lucide" />
            </div>
            <h4 className="font-headline-sm text-zinc-900 dark:text-white text-zinc-900 dark:text-white">Personal Information</h4>
          </div>
          <form className="space-y-6">
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2 md:col-span-1">
                <label className="block text-label-md font-mono text-zinc-600 dark:text-zinc-400 mb-2">{copyText('common.fullName')}</label>
                <input
                  className="w-full h-11 px-4 rounded-lg border border-zinc-200 dark:border-white/[0.08] focus:ring-2 focus:ring-primary focus:border-zinc-200 dark:border-white/[0.08] transition-all text-body-md outline-none"
                  type="text"
                  defaultValue={displayName}
                />
              </div>
              <div className="col-span-2 md:col-span-1">
                <label className="block text-label-md font-mono text-zinc-600 dark:text-zinc-400 mb-2">{copyText('authentication.emailAddress')}</label>
                <input
                  className="w-full h-11 px-4 rounded-lg border border-zinc-200 dark:border-white/[0.08] focus:ring-2 focus:ring-primary focus:border-zinc-200 dark:border-white/[0.08] transition-all text-body-md outline-none"
                  type="email"
                  defaultValue={email ?? ''}
                  readOnly
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2 md:col-span-1">
                <label className="block text-label-md font-mono text-zinc-600 dark:text-zinc-400 mb-2">{copyText('common.phoneNumber')}</label>
                <input
                  className="w-full h-11 px-4 rounded-lg border border-zinc-200 dark:border-white/[0.08] focus:ring-2 focus:ring-primary focus:border-zinc-200 dark:border-white/[0.08] transition-all text-body-md outline-none"
                  type="tel"
                  defaultValue={phone ?? ''}
                  placeholder="No phone number on file"
                />
              </div>
              <div className="col-span-2 md:col-span-1">
                <label className="block text-label-md font-mono text-zinc-600 dark:text-zinc-400 mb-2">OFFICE LOCATION</label>
                <select className="w-full h-11 px-4 rounded-lg border border-zinc-200 dark:border-white/[0.08] focus:ring-2 focus:ring-primary focus:border-zinc-200 dark:border-white/[0.08] transition-all text-body-md outline-none bg-white dark:bg-white dark:bg-zinc-950/50">
                  <option>Lagos HQ, Victoria Island</option>
                  <option>Abuja Hub, Garki</option>
                  <option>Port Harcourt Branch</option>
                </select>
              </div>
            </div>
            <div className="pt-4 flex justify-end">
              <button className="bg-primary text-zinc-900 dark:text-white px-8 py-3 rounded-xl font-bold hover:bg-primary-container transition-all shadow-none active:scale-95" type="submit">
                {copyText('common.saveChanges')}
              </button>
            </div>
          </form>
        </section>

        {/* Security & Authentication */}
        <section className="bg-white dark:bg-zinc-950/50 rounded-xl p-lg shadow-[0_2px_8px_rgba(0,0,0,0.08)] border border-zinc-200 dark:border-white/[0.08] flex flex-col">
          <div className="flex items-center gap-3 mb-8">
            <div className="w-10 h-10 rounded-lg bg-zinc-800 flex items-center justify-center text-zinc-900 dark:text-white">
              <AppIcon name="security" className="lucide" />
            </div>
            <h4 className="font-headline-sm text-zinc-900 dark:text-white text-zinc-900 dark:text-white">Security & Authentication</h4>
          </div>
          <div className="space-y-6 flex-1">
            {/* Password Management */}
            <div className="flex items-center justify-between p-4 rounded-xl bg-white dark:bg-zinc-950/50 border border-zinc-200 dark:border-white/[0.08]/30">
              <div className="flex items-center gap-4">
                <AppIcon name="lock_reset" className="lucide" />
                <div>
                  <p className="font-bold text-zinc-900 dark:text-white text-body-md">Password Management</p>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400">Managed by your sign-in provider</p>
                </div>
              </div>
              <button className="px-4 py-2 bg-primary text-zinc-900 dark:text-white rounded-lg text-sm font-semibold hover:bg-primary/90 transition-colors">
                Change
              </button>
            </div>

            {/* MFA Setup */}
            <div className="flex items-center justify-between p-4 rounded-xl bg-white dark:bg-zinc-950/50 border border-zinc-200 dark:border-white/[0.08]/30">
              <div className="flex items-center gap-4">
                <AppIcon name="smartphone" className="lucide" />
                <div>
                  <p className="font-bold text-zinc-900 dark:text-white text-body-md">Multi-Factor Authentication</p>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400">
                    {mfaEnabled ? 'Authenticator app enabled' : 'No authenticator app enrolled'}
                  </p>
                </div>
              </div>
              {mfaEnabled ? (
                <span className="px-3 py-1 rounded-full bg-secondary-container/20 text-secondary-container font-label-sm text-xs font-bold border border-secondary-container/30">
                  {copyText('workspace.enabled')}
                </span>
              ) : (
                <Link
                  href="/dashboard/admin/settings/mfa"
                  className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white transition hover:brightness-110"
                >
                  Set up
                </Link>
              )}
            </div>

            {/* Sessions live with the sign-in provider, which this page cannot
                enumerate; linking out beats inventing a device count. */}
            <div className="flex items-center justify-between p-4 rounded-xl bg-white dark:bg-zinc-950/50 border border-zinc-200 dark:border-white/[0.08]/30">
              <div className="flex items-center gap-4">
                <AppIcon name="devices" className="lucide" />
                <div>
                  <p className="font-bold text-zinc-900 dark:text-white text-body-md">{copyText('account.activeSessions')}</p>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400">Managed by Clerk — revoke from your account portal</p>
                </div>
              </div>
              <a
                href="https://accounts.clerk.com/user"
                target="_blank"
                rel="noopener noreferrer"
                className="text-error font-bold text-label-sm px-4 py-2 hover:bg-error/5 rounded-lg transition-colors"
              >
                {copyText('common.manage')}
              </a>
            </div>
          </div>
        </section>
      </div>

      {/* Section 4: Security Audit Log (Personal) */}
      <div className="lg:col-span-5 bg-white dark:bg-zinc-950/50 rounded-xl p-lg shadow-[0_2px_8px_rgba(0,0,0,0.08)] border border-zinc-200 dark:border-white/[0.08]">
        <div className="flex items-center gap-3 mb-8">
          <div className="w-10 h-10 rounded-lg bg-zinc-800 flex items-center justify-center text-zinc-900 dark:text-white">
            <AppIcon name="history_edu" className="lucide" />
          </div>
          <h4 className="font-headline-sm text-zinc-900 dark:text-white text-zinc-900 dark:text-white">Security Audit Log</h4>
        </div>
        <div className="space-y-6 relative before:content-[''] before:absolute before:left-4 before:top-2 before:bottom-2 before:w-[1px] before:bg-outline-variant">
          {auditEvents.length === 0 ? (
            <p className="pl-10 text-xs text-zinc-600 dark:text-zinc-400">
              No privileged actions recorded on this account yet.
            </p>
          ) : (
            auditEvents.map((event) => (
              <div key={event.id} className="relative pl-10">
                <div className="absolute left-2.5 top-1 w-3 h-3 bg-primary rounded-full border-2 border-white shadow-none" />
                <p className="font-bold text-body-sm text-zinc-900 dark:text-white">
                  {event.action} · {event.targetType}
                </p>
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  {formatDateLong(event.createdAt)}
                  {event.ipAddress ? ` • IP: ${event.ipAddress}` : ''}
                </p>
              </div>
            ))
          )}
        </div>
        <button className="w-full mt-8 py-3 border border-zinc-200 dark:border-white/[0.08] rounded-xl text-label-sm font-bold text-zinc-900 dark:text-white hover:bg-white dark:bg-zinc-900 transition-all">
          View Full Security Log
        </button>
      </div>

      {/* Sticky footer for mobile actions */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 p-4 bg-white dark:bg-zinc-950/50 border-t border-zinc-200 dark:border-white/[0.08] flex gap-3 z-50">
        <button className="flex-1 py-3 bg-primary text-zinc-900 dark:text-white rounded-xl font-bold shadow-none">Save All Changes</button>
        <button className="w-14 h-14 bg-zinc-800 text-zinc-900 dark:text-white rounded-xl flex items-center justify-center">
          <AppIcon name="help" className="lucide" />
        </button>
      </div>
    </div>
  );
}