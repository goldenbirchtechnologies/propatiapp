import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile } from '@/lib/auth';
import ChatInitializer from './ChatInitializer';

export default async function ChatPage({ params }: { params: Promise<{ role: string; id: string }> }) {
  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');

  const { role, id } = await params;
  if (user.role !== role) redirect('/dashboard');
  if (user.role === 'admin') redirect('/dashboard/admin/support');

  return <ChatInitializer conversationId={id} userId={user.id} userName={user.fullName} userRole={user.role} />;
}
