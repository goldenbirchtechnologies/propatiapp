import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import { prisma } from '@/lib/prisma';
import TurnoverClient from './TurnoverClient';

export const metadata = { title: 'Turnover tasks' };

export default async function LandlordTurnoverPage() {
  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'landlord') redirect(getRoleRedirectPath(user.role));
  const tasks = await prisma.turnoverTask.findMany({
    where: { listing: { ownerId: user.id } },
    select: {
      id: true,
      listing: { select: { id: true, title: true, address: true } },
      assignedToUser: { select: { fullName: true } },
      priority: true,
      status: true,
      notes: true,
      checklist: true,
      scheduledStart: true,
      scheduledEnd: true,
    },
    orderBy: { createdAt: 'desc' },
  });
  return (
    <ErrorBoundary>
      <TurnoverClient
        initialTasks={tasks.map((t) => ({
          ...t,
          scheduledStart: t.scheduledStart?.toISOString(),
          scheduledEnd: t.scheduledEnd?.toISOString(),
        }))}
      />
    </ErrorBoundary>
  );
}
