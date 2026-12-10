import { notFound, redirect } from 'next/navigation';
import { getCurrentUserWithProfile } from '@/lib/auth';
import TenantRailShell from '@/components/layout/TenantRailShell';
import { TENANT_NAVIGATION } from '@/lib/navigation';
import { prisma } from '@/lib/prisma';
import TenantMaintenanceTrackingClient, { type MaintenanceDetailTicket } from './TenantMaintenanceTrackingClient';

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ back?: string | string[] }> }) {
  const user = await getCurrentUserWithProfile();
  if (!user || user.role !== 'tenant') redirect('/dashboard');
  const { id } = await params;
  const { back } = await searchParams;
  const backQuery = new URLSearchParams();
  if (typeof back === 'string') {
    const allowed = new Set(['q', 'property', 'unit', 'category', 'priority', 'status', 'date', 'contractor', 'target', 'sort', 'page']);
    for (const [key, value] of new URLSearchParams(back)) {
      if (allowed.has(key) && value.length <= 200) backQuery.set(key, value);
    }
  }
  const backHref = `/dashboard/tenant/maintenance${backQuery.size ? `?${backQuery}` : ''}`;

  const ticket = await prisma.maintenanceTicket.findFirst({
    where: { id, tenantId: user.id },
    include: {
      listing: { select: { id: true, title: true, address: true } },
      space: { select: { id: true, identifier: true, name: true, property: { select: { name: true, address: true } } } },
      unit: { select: { id: true, unitNumber: true, building: { select: { name: true, streetAddress: true } }, organization: { select: { name: true, address: true } } } },
      assignedToUser: { select: { id: true, fullName: true } },
      org: { select: { id: true, name: true } },
      evidence: { where: { deletedAt: null }, select: { id: true, fileName: true, mimeType: true, sizeBytes: true } },
    },
  });
  if (!ticket) notFound();

  const metadata = ticket as typeof ticket & {
    reference?: string | null;
    subcategory?: string | null;
    startedAt?: Date | null;
    ongoing?: boolean | null;
    affectsOthers?: boolean | null;
    visibleDamage?: boolean | null;
    preferredAppointmentAt?: Date | null;
    additionalInstructions?: string | null;
    acknowledgementDueAt?: Date | null;
    assessmentDueAt?: Date | null;
    dispatchDueAt?: Date | null;
    arrivalDueAt?: Date | null;
    resolutionDueAt?: Date | null;
  };
  const detail: MaintenanceDetailTicket = {
    id: ticket.id,
    reference: metadata.reference ?? null,
    title: ticket.title,
    description: ticket.description ?? '',
    category: String(ticket.category),
    subcategory: metadata.subcategory ?? null,
    priority: String(ticket.priority),
    status: String(ticket.status),
    createdAt: ticket.createdAt.toISOString(),
    updatedAt: ticket.updatedAt.toISOString(),
    resolvedAt: ticket.resolvedAt?.toISOString() ?? null,
    closedAt: ticket.closedAt?.toISOString() ?? null,
    startedAt: metadata.startedAt?.toISOString() ?? null,
    ongoing: metadata.ongoing ?? null,
    affectsOthers: metadata.affectsOthers ?? null,
    visibleDamage: metadata.visibleDamage ?? null,
    preferredAppointmentAt: metadata.preferredAppointmentAt?.toISOString() ?? null,
    additionalInstructions: metadata.additionalInstructions ?? null,
    acknowledgementDueAt: metadata.acknowledgementDueAt?.toISOString() ?? null,
    assessmentDueAt: metadata.assessmentDueAt?.toISOString() ?? null,
    dispatchDueAt: metadata.dispatchDueAt?.toISOString() ?? null,
    arrivalDueAt: metadata.arrivalDueAt?.toISOString() ?? null,
    resolutionDueAt: metadata.resolutionDueAt?.toISOString() ?? null,
    resolutionNote: ticket.resolutionNote ?? null,
    property: ticket.space?.property.name ?? ticket.listing?.title ?? ticket.unit?.building?.name ?? ticket.unit?.organization.name ?? null,
    address: ticket.space?.property.address ?? ticket.listing?.address ?? ticket.unit?.building?.streetAddress ?? ticket.unit?.organization.address ?? null,
    unit: ticket.space?.identifier ?? ticket.unit?.unitNumber ?? ticket.space?.name ?? null,
    assignedTo: ticket.assignedToUser?.fullName ?? null,
    organisation: ticket.org?.name ?? null,
    evidence: ticket.evidence.map((file) => ({ id: file.id, name: file.fileName, mimeType: file.mimeType, sizeBytes: file.sizeBytes })),
  };

  return (
    <TenantRailShell
      navigation={TENANT_NAVIGATION}
      userRole={user.role}
      userName={user.fullName}
      userAvatar={user.avatarUrl || undefined}
    >
      <TenantMaintenanceTrackingClient ticket={detail} backHref={backHref} />
    </TenantRailShell>
  );
}
