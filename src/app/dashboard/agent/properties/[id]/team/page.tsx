import { redirect } from 'next/navigation';
import { Users } from 'lucide-react';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import {
  estateListingIds,
  getCachedAgentEstate,
} from '@/lib/agent-workspace';
import { prisma } from '@/lib/prisma';
import {
  RestrictedNotice,
  SectionCard,
  StatusPill,
  statusTone,
} from '@/components/agent/workspace/workspace-ui';
import { RevokeTeamMemberButton } from './RevokeTeamMemberButton';

export const dynamic = 'force-dynamic';

type TeamMember = {
  assignmentId: string;
  agentId: string;
  name: string;
  email: string;
  status: string;
  source: 'listing' | 'property';
};

export default async function EstateTeamPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'agent') redirect(getRoleRedirectPath(user.role));

  const { id } = await params;
  const estate = await getCachedAgentEstate(user.id, id);
  if (!estate) return null;

  if (!estate.permissions.can('manage_team')) {
    return (
      <RestrictedNotice message="Team management is not delegated in your mandate. Ask the property owner to grant Manage team." />
    );
  }

  const [listingAssignments, propertyAssignments] = await Promise.all([
    prisma.agentAssignment.findMany({
      where: { listingId: { in: estateListingIds(estate) } },
      include: { agent: { select: { id: true, fullName: true, email: true } } },
      orderBy: { createdAt: 'asc' },
    }),
    estate.propertyId
      ? prisma.agentPropertyAssignment.findMany({
          where: { propertyId: estate.propertyId },
          include: { agent: { select: { id: true, fullName: true, email: true } } },
          orderBy: { createdAt: 'asc' },
        })
      : Promise.resolve([]),
  ]);

  const members = new Map<string, TeamMember>();
  for (const assignment of listingAssignments) {
    const existing = members.get(assignment.agentId);
    if (existing) {
      if (assignment.status === 'active') existing.status = 'active';
      continue;
    }
    members.set(assignment.agentId, {
        assignmentId: assignment.id,
        agentId: assignment.agentId,
        name: assignment.agent.fullName,
        email: assignment.agent.email,
        status: assignment.status,
        source: 'listing',
      });
  }
  for (const assignment of propertyAssignments) {
    const existing = members.get(assignment.agentId);
    if (existing) {
      if (assignment.status === 'active') existing.status = 'active';
      continue;
    }
    members.set(assignment.agentId, {
      assignmentId: assignment.id,
      agentId: assignment.agentId,
      name: assignment.agent.fullName,
      email: assignment.agent.email,
      status: assignment.status,
      source: 'property',
    });
  }

  const team = [...members.values()];

  return (
    <div className="space-y-4">
      <SectionCard
        title="Property team"
        description="People with delegated access to this property. You can remove other agents; only the owner can change your own access."
      >
        <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
          {team.map((member) => {
            const isCurrentUser = member.agentId === user.id;
            return (
              <div
                key={member.assignmentId}
                className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                    <Users className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-zinc-900 dark:text-white">
                      {member.name || member.email}
                      {isCurrentUser ? ' (you)' : ''}
                    </p>
                    <p className="truncate text-xs text-zinc-500">{member.email}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <StatusPill tone={statusTone(member.status)}>
                    {member.status.replaceAll('_', ' ')}
                  </StatusPill>
                  {!isCurrentUser && member.status === 'active' && (
                    <RevokeTeamMemberButton
                      propertyId={estate.id}
                      assignmentId={member.assignmentId}
                      agentName={member.name || member.email}
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </SectionCard>
    </div>
  );
}
