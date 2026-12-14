import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile } from '@/lib/auth';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import { prisma } from '@/lib/prisma';

import TurnoverQueue from './TurnoverQueue';

export const dynamic = 'force-dynamic';

const CHECKLIST_TOTAL = 8;

function checklistScore(checklist: unknown): number {
  if (!Array.isArray(checklist) || checklist.length === 0) return 0;
  const done = checklist.filter((item) => {
    if (!item || typeof item !== 'object') return false;
    return Boolean(
      (item as { done?: boolean; complete?: boolean; checked?: boolean }).done ??
      (item as { complete?: boolean }).complete ??
      (item as { checked?: boolean }).checked
    );
  }).length;
  return Math.round((done / Math.max(checklist.length, CHECKLIST_TOTAL)) * 100);
}

export default async function EstateManagerTurnoverPage() {
  const user = await getCurrentUserWithProfile();
  if (!user || user.role !== 'estate_manager') redirect('/dashboard');

  const orgMemberships = await prisma.orgMember.findMany({
    where: { userId: user.id, status: 'active' },
    select: { orgId: true },
  });
  const orgIds = orgMemberships.map((m) => m.orgId);

  const tasks = orgIds.length
    ? await prisma.turnoverTask.findMany({
        where: { listing: { orgListings: { some: { orgId: { in: orgIds } } } } },
        orderBy: { createdAt: 'desc' },
        take: 50,
        select: {
          id: true,
          status: true,
          priority: true,
          checklist: true,
          scheduledStart: true,
          listing: { select: { title: true } },
          assignedToUser: { select: { fullName: true } },
        },
      })
    : [];

  return (
    <ErrorBoundary>
      <TurnoverQueue
        tasks={tasks.map((task) => ({
          id: task.id,
          title: task.listing?.title || 'Unassigned unit',
          assignee: task.assignedToUser?.fullName || 'Unassigned',
          date: task.scheduledStart?.toISOString() ?? null,
          score: checklistScore(task.checklist),
          priority: task.priority,
          status: task.status,
        }))}
      />
    </ErrorBoundary>
  );
}
