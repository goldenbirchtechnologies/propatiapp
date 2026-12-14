import { redirect } from 'next/navigation';
import { getCurrentUser, getRoleRedirectPath } from '@/lib/auth';

export default async function MyAgreementsPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/sign-in?redirect_url=%2Fagreements%2Fmine');

  redirect(`${getRoleRedirectPath(user.role)}/agreements`);
}
