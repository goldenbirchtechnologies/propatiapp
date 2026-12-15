import { redirect } from 'next/navigation';
import { getCurrentUser, getRoleRedirectPath } from '@/lib/auth';
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ reference?: string; plan?: string; cadence?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect('/sign-in');
  const { reference, plan, cadence } = await searchParams;
  redirect(
    getRoleRedirectPath(user.role) +
      '/subscription' +
      (reference
        ? '?reference=' + encodeURIComponent(reference)
        : plan
          ? '?' + new URLSearchParams({ plan, cadence: cadence || 'monthly' })
          : ''),
  );
}
