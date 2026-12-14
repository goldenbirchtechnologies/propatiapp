import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { loadTenantWallet } from '@/lib/tenant-wallet-data';
import { TENANT_NAVIGATION } from '@/lib/navigation';
import TenantRailShell from '@/components/layout/TenantRailShell';
import TenantWalletClient from './TenantWalletClient';
import styles from './wallet.module.css';

async function Wallet({ userId }: { userId: string }) {
  const data = await loadTenantWallet(userId).catch((error) => {
    console.error('[tenant wallet] Read failed', error instanceof Error ? error.name : 'Unknown error');
    return null;
  });
  return <TenantWalletClient data={data} />;
}

export default async function TenantWalletPage() {
  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'tenant') redirect(getRoleRedirectPath(user.role));

  return (
    <TenantRailShell
      navigation={TENANT_NAVIGATION}
      userRole={user.role}
      userName={user.fullName}
      userAvatar={user.avatarUrl || undefined}
    >
      <Suspense fallback={<div className={styles.loading} role="status">Loading wallet…</div>}>
        <Wallet userId={user.id} />
      </Suspense>
    </TenantRailShell>
  );
}
