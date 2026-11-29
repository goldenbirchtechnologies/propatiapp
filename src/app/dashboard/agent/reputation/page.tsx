import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile } from '@/lib/auth';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import { AGENT_NAVIGATION } from '@/lib/navigation';
import AgentReputationClient from './AgentReputationClient';
import { prisma } from '@/lib/prisma';

export default async function AgentReputationPage() {
  const user = await getCurrentUserWithProfile();

  if (!user || user.role !== 'agent') {
    redirect('/dashboard');
  }

  const reviews = await prisma.agentReview.findMany({
    where: { agentId: user.id, status: 'verified' },
    include: { reviewer: { select: { fullName: true } } },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });

  const initialReviews = reviews.map((review) => ({
    id: review.id,
    rating: review.rating,
    comment: review.comment ?? 'No written comment provided.',
    author: review.reviewer.fullName,
    date: review.createdAt.toISOString(),
  }));

  return (
    <DashboardShell
      navigation={AGENT_NAVIGATION}
      userRole={user.role}
      userName={user.fullName}
      userAvatar={user.avatarUrl || undefined}
    >

      <ErrorBoundary>

      <AgentReputationClient initialReviews={initialReviews} />
    
      </ErrorBoundary>
</DashboardShell>
  );
}
