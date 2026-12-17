import type { ApplicationStatus, ListingType, UserRole } from '@prisma/client';
import { matchesAgentPermission } from '@/lib/agent-permissions';
import { getRoleRedirectPath } from '@/lib/auth';
import { sendEmail } from '@/lib/email';
import { notificationService } from '@/lib/notification-service';
import { prisma } from '@/lib/prisma';
import { renderApplicationStatusEmail } from './templates/application-status';

interface ApplicationEmailEvent {
  id: string;
  status: ApplicationStatus;
  listingId: string;
  landlordId: string;
  tenantId: string;
  listing: { title: string; listingType: ListingType };
  tenant: { fullName: string };
  rejectionReason: string | null;
}

async function reviewingAgents(application: ApplicationEmailEvent) {
  const listing = await prisma.listing.findUnique({
    where: { id: application.listingId },
    select: { propertyId: true, unitId: true, space: { select: { propertyId: true } } },
  });
  if (!listing) return [];
  const propertyId = listing.propertyId ?? listing.space?.propertyId;
  const now = new Date();
  const active = {
    status: 'active',
    revokedAt: null,
    invite: { landlordId: application.landlordId },
    OR: [{ effectiveFrom: null }, { effectiveFrom: { lte: now } }],
    AND: [{ OR: [{ effectiveUntil: null }, { effectiveUntil: { gt: now } }] }],
  };
  const select = { agentId: true, permissions: true, unitIds: true } as const;
  const [direct, property] = await Promise.all([
    prisma.agentAssignment.findMany({
      where: { ...active, listingId: application.listingId },
      select,
    }),
    propertyId
      ? prisma.agentPropertyAssignment.findMany({ where: { ...active, propertyId }, select })
      : [],
  ]);
  // The listing assignment takes precedence over a broader property mandate,
  // as it does when opening the individual application.
  const mandates = new Map([...property, ...direct].map((row) => [row.agentId, row]));
  return [...mandates.values()]
    .filter(
      ({ permissions, unitIds }) =>
        matchesAgentPermission(permissions, 'view_applications') &&
        Array.isArray(unitIds) &&
        (!unitIds.length || (listing.unitId && unitIds.includes(listing.unitId)))
    )
    .map(({ agentId }) => agentId);
}

function applicationPath(role: UserRole, id: string) {
  // Admins can open the estate manager detail view. Agents use their review queue.
  const base = getRoleRedirectPath(role === 'admin' ? 'estate_manager' : role);
  const applicationId = encodeURIComponent(id);
  return role === 'agent'
    ? base + '/applications?applicationId=' + applicationId
    : base + '/applications/' + applicationId;
}

/** Called with the persisted result, after the write's transaction commits. */
export async function notifyRentalApplication(
  application: ApplicationEmailEvent,
  previousStatus?: ApplicationStatus
) {
  if (application.listing.listingType !== 'rent' || application.status === previousStatus) return;
  const forReviewers = application.status === 'pending' || application.status === 'withdrawn';
  const primaryId = forReviewers ? application.landlordId : application.tenantId;
  try {
    const agentIds = forReviewers
      ? await reviewingAgents(application).catch(() => {
          console.error('Could not resolve application review agents', application.id);
          return [];
        })
      : [];
    const recipients = await prisma.user.findMany({
      where: {
        isActive: true,
        isBanned: false,
        OR: [{ id: primaryId }, { id: { in: agentIds }, role: 'agent' }],
      },
      select: { id: true, role: true, fullName: true, email: true },
    });
    await Promise.all(
      recipients.map(async (recipient) => {
        try {
          if (
            !recipient.email ||
            !(await notificationService.shouldNotifyUser(recipient.id, 'screening', 'email'))
          )
            return;
          const sent = await sendEmail({
            to: recipient.email,
            ...renderApplicationStatusEmail({
              recipientName: recipient.fullName,
              applicantName: application.tenant.fullName,
              propertyTitle: application.listing.title,
              applicationStatus: application.status,
              returnedToPending: application.status === 'pending' && previousStatus !== undefined,
              applicationUrl: applicationPath(recipient.role, application.id),
              reason:
                application.status === 'rejected'
                  ? (application.rejectionReason ?? undefined)
                  : undefined,
            }),
          });
          if (!sent)
            console.error(
              'Application email delivery failed',
              application.id,
              application.status,
              recipient.id
            );
        } catch {
          console.error(
            'Application email delivery failed',
            application.id,
            application.status,
            recipient.id
          );
        }
      })
    );
  } catch {
    console.error(
      'Could not resolve application email recipients',
      application.id,
      application.status
    );
  }
}
