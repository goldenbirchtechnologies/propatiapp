import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { hasFeatureAccess } from '@/lib/entitlements';

export default async function MaintenanceContractorsLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'estate_manager') redirect(getRoleRedirectPath(user.role));
  if (!(await hasFeatureAccess(user.id, 'estate.maintenance_workflows'))) redirect('/dashboard/estate-manager/subscription?reason=plan');
  return children;
}
