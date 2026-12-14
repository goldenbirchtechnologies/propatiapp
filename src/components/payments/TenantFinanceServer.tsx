import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile } from '@/lib/auth';
import { loadTenantFinance } from '@/lib/tenant-payments-server';
import TenantRailShell from '@/components/layout/TenantRailShell';
import { TENANT_NAVIGATION } from '@/lib/navigation';
import TenantInvoicesClient from '@/app/dashboard/tenant/invoices/TenantInvoicesClient';
import TenantPaymentsClient from '@/app/dashboard/tenant/payments/TenantPaymentsClient';
import TenantOverdueClient from '@/app/dashboard/tenant/payments/overdue/TenantOverdueClient';
import TenantReceiptsClient from '@/app/dashboard/tenant/receipts/TenantReceiptsClient';
import AutomatedMonthlyStatementClient from '@/app/dashboard/tenant/payments/statements/AutomatedMonthlyStatementClient';
import { FinanceUnavailable, type FinanceView } from './TenantFinanceUI';

export default async function TenantFinanceServer({ view }: { view: FinanceView }) {
  const user = await getCurrentUserWithProfile();
  if (!user || user.role !== 'tenant') redirect('/dashboard');
  let data;
  try {
    data = await loadTenantFinance(user.id, user.fullName);
  } catch (error) {
    console.error('Tenant finance records unavailable', error);
  }
  return (
    <TenantRailShell
      navigation={TENANT_NAVIGATION}
      userRole={user.role}
      userName={user.fullName}
      userAvatar={user.avatarUrl || undefined}
    >
      {!data ? (
        <FinanceUnavailable view={view} />
      ) : view === 'invoices' ? (
        <TenantInvoicesClient invoices={data.invoices} />
      ) : view === 'payments' ? (
        <TenantPaymentsClient data={data} />
      ) : view === 'overdue' ? (
        <TenantOverdueClient data={data} />
      ) : view === 'receipts' ? (
        <TenantReceiptsClient data={data} />
      ) : (
        <AutomatedMonthlyStatementClient data={data} />
      )}
    </TenantRailShell>
  );
}
