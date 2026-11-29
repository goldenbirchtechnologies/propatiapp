import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile } from '@/lib/auth';
import NotificationsInboxClient from '@/components/notifications/NotificationsInboxClient';

export default async function NotificationsPage() {
  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  return <NotificationsInboxClient role={user.role} />;
}
