import { Suspense } from 'react';
import AccountSettingsCenter from '@/components/estate-settings/AccountSettingsCenter';

export default function EstateManagerProfilePage() {
  return (
    <Suspense fallback={<div className="mx-auto w-full max-w-7xl px-4 py-8 text-sm text-zinc-500">Loading account settings…</div>}>
      <AccountSettingsCenter />
    </Suspense>
  );
}
