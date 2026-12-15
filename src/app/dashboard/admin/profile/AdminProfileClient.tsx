'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ADMIN_NAVIGATION } from '@/lib/navigation';
import { User, Camera, Save } from 'lucide-react';
import { useKycStatus } from '@/lib/dojah-client';
import KycVerificationCard from '@/components/verification/KycVerificationCard';
import { useUpdateProfile } from '@/hooks/useUsers';
import { toast } from 'sonner';

interface AdminProfileUser {
  fullName: string;
  email: string;
  phone?: string | null;
  role: string;
}

export default function AdminProfileClient({ user }: { user: AdminProfileUser }) {
  const copyText = useTranslations();

  const updateProfile = useUpdateProfile();
  // No invented fallbacks: an empty field is honest, a stranger's phone number
  // presented as the signed-in admin's is not.
  const [form, setForm] = useState({
    fullName: user.fullName ?? '',
    email: user.email ?? '',
    phone: user.phone ?? '',
    role: user.role,
  });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updateProfile.mutateAsync({
        fullName: form.fullName,
        phone: form.phone || undefined,
      });
      toast.success('Profile updated');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save your profile');
    }
  };
  const { data: kyc, reload } = useKycStatus();

  return (
    <DashboardShell navigation={ADMIN_NAVIGATION} userRole="admin" userName={form.fullName}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-headline-sm text-zinc-900 dark:text-white tracking-tight">{copyText('navigation.myProfile')}</h1>
          <p className="text-zinc-600 dark:text-zinc-400">Manage your administrative account settings</p>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form className="card-shell p-6" onSubmit={handleSave}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-[10px] font-label-sm text-zinc-600 dark:text-zinc-400 mb-1 block">{copyText('navigation.myProfile')}</label>
                <input
                  type="text"
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  className="inp-field w-full"
                />
                <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">Display name used across admin actions.</p>
              </div>
              <div>
                <label className="text-[10px] font-label-sm text-zinc-600 dark:text-zinc-400 mb-1 block">{copyText('common.fullName')}</label>
                <input
                  type="text"
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  className="inp-field w-full"
                />
              </div>
              <div>
                <label className="text-[10px] font-label-sm text-zinc-600 dark:text-zinc-400 mb-1 block">{copyText('authentication.emailAddress')}</label>
                {/* Email is owned by Clerk; an edit here would be silently discarded. */}
                <input
                  type="email"
                  value={form.email}
                  disabled
                  className="inp-field w-full opacity-60 cursor-not-allowed"
                />
                <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">Managed by your sign-in account.</p>
              </div>
              <div>
                <label className="text-[10px] font-label-sm text-zinc-600 dark:text-zinc-400 mb-1 block">{copyText('common.phoneNumber')}</label>
                <input
                  type="tel"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="inp-field w-full"
                />
                <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">Prefer +234 country format for SMS verifications.</p>
              </div>
              <div>
                <label className="text-[10px] font-label-sm text-zinc-600 dark:text-zinc-400 mb-1 block">Platform Role</label>
                <input
                  type="text"
                  value={form.role}
                  disabled
                  className="inp-field w-full opacity-60 cursor-not-allowed"
                />
                <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">Contact super admin to change platform role.</p>
              </div>
              <div>
                <label className="text-[10px] font-label-sm text-zinc-600 dark:text-zinc-400 mb-1 block">Account Status</label>
                <input
                  type="text"
                  value="Active"
                  disabled
                  className="inp-field w-full opacity-60 cursor-not-allowed"
                />
                <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">Locked status blocks dashboard access until cleared.</p>
              </div>
            </div>
            <button
              type="submit"
              disabled={updateProfile.isPending}
              className="btn btn-primary mt-4 inline-flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <Save className="w-4 h-4" /> {updateProfile.isPending ? copyText('common.saving') : copyText('common.saveChanges')}
            </button>
          </form>

          <div className="card-shell p-6 flex flex-col items-center text-center">
            <div className="relative">
              <div className="h-24 w-24 rounded-full flex items-center justify-center bg-primary text-on-primary">
                <User className="w-10 h-10" />
              </div>
              <button
                className="absolute bottom-0 right-0 p-2 rounded-full border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-white dark:bg-zinc-950/50"
              >
                <Camera className="w-4 h-4 text-zinc-900 dark:text-white" />
              </button>
            </div>
            <p className="mt-4 font-medium text-zinc-900 dark:text-white">{form.fullName}</p>
          </div>
        </div>

        <KycVerificationCard
          status={kyc?.status || 'not_started'}
          onVerified={(result) => {
            if (result.success) reload();
          }}
        />
      </div>
    </DashboardShell>
  );
}