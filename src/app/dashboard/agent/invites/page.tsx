import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile } from '@/lib/auth';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import { AGENT_NAVIGATION } from '@/lib/navigation';
import { prisma } from '@/lib/prisma';
import AcceptInviteClient from './AcceptInviteClient';

export default async function AgentInvitesPage() {
  const user = await getCurrentUserWithProfile();
  if (!user || user.role !== 'agent') {
    redirect('/dashboard');
  }

  const invites = await prisma.agentInvite.findMany({
    where: { email: user.email },
    include: {
      sender: { select: { id: true, fullName: true, email: true, avatarUrl: true } },
      assignments: {
        include: {
          listing: {
            select: {
              id: true,
              title: true,
              address: true,
              area: true,
              state: true,
              propertyType: true,
              status: true,
              images: { where: { isCover: true }, take: 1, select: { url: true } },
            },
          },
        },
      },
      propertyAssignments: {
        include: {
          property: {
            select: {
              id: true,
              name: true,
              address: true,
              city: true,
              state: true,
              category: true,
              photos: { where: { isCover: true }, take: 1, select: { url: true } },
            },
          },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  const listingIds = invites.flatMap((invite) =>
    Array.isArray(invite.listingIds)
      ? invite.listingIds.filter((id): id is string => typeof id === 'string')
      : []
  );
  const propertyIds = invites.flatMap((invite) =>
    Array.isArray(invite.propertyIds)
      ? invite.propertyIds.filter((id): id is string => typeof id === 'string')
      : []
  );
  const [listings, properties] = await Promise.all([
    listingIds.length
      ? prisma.listing.findMany({
          where: { id: { in: [...new Set(listingIds)] } },
          select: {
            id: true,
            title: true,
            address: true,
            area: true,
            state: true,
            propertyType: true,
            status: true,
            images: { where: { isCover: true }, take: 1, select: { url: true } },
          },
        })
      : [],
    propertyIds.length
      ? prisma.property.findMany({
          where: { id: { in: [...new Set(propertyIds)] } },
          select: {
            id: true,
            name: true,
            address: true,
            city: true,
            state: true,
            category: true,
            photos: { where: { isCover: true }, take: 1, select: { url: true } },
          },
        })
      : [],
  ]);
  const listingMap = new Map(listings.map((listing) => [listing.id, listing] as const));
  const propertyMap = new Map(properties.map((property) => [property.id, property] as const));
  const serialized = invites.map((invite) => ({
    ...invite,
    listingIds: Array.isArray(invite.listingIds) ? invite.listingIds : [],
    propertyIds: Array.isArray(invite.propertyIds) ? invite.propertyIds : [],
    assignments: [
      ...invite.assignments.map((assignment) => ({ ...assignment, kind: 'listing' as const })),
      ...invite.propertyAssignments.map((assignment) => ({
        id: assignment.id,
        kind: 'property' as const,
        listing: {
          ...assignment.property,
          title: assignment.property.name,
          area: assignment.property.city,
          propertyType: assignment.property.category,
          status: 'registered',
          images: assignment.property.photos,
        },
      })),
      ...(Array.isArray(invite.listingIds) ? invite.listingIds : [])
        .filter((id): id is string => typeof id === 'string')
        .map((id) => listingMap.get(id))
        .filter(Boolean)
        .map((listing) => ({ id: listing!.id, kind: 'listing' as const, listing })),
      ...(Array.isArray(invite.propertyIds) ? invite.propertyIds : [])
        .filter((id): id is string => typeof id === 'string')
        .map((id) => propertyMap.get(id))
        .filter(Boolean)
        .map((property) => ({
          id: property!.id,
          kind: 'property' as const,
          listing: {
            ...property!,
            title: property!.name,
            area: property!.city,
            propertyType: property!.category,
            status: 'registered',
            images: property!.photos,
          },
        })),
    ],
  }));

  return (
    <DashboardShell
      navigation={AGENT_NAVIGATION}
      userRole="agent"
      userName={user.fullName}
      userAvatar={user.avatarUrl || undefined}
    >
      <ErrorBoundary>
        <AcceptInviteClient invites={serialized} email={user.email ?? ''} />
      </ErrorBoundary>
    </DashboardShell>
  );
}
