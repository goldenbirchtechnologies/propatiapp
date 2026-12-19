import type { Listing, User } from '@prisma/client';
import { getRoleRedirectPath } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { isRecordId } from '@/lib/record-id';
import { publicListingWhere, publicationIssues } from '@/lib/public-listing';

type Viewer = Pick<User, 'id' | 'role'>;
type Subject = Pick<Listing, 'id' | 'ownerId' | 'listingType'>;
export type WorkspaceLinks = Partial<Record<'application' | 'agreement' | 'reservation' | 'property', string>>;

export function accountDestinations(role: User['role']) {
  const dashboard = getRoleRedirectPath(role);
  return {
    dashboard,
    profile: dashboard + '/profile',
    messages: dashboard + '/messages',
    properties: role === 'estate_manager' ? dashboard + '/portfolio'
      : role === 'landlord' || role === 'agent' ? dashboard + '/properties' : undefined,
    create: role === 'landlord' ? dashboard + '/properties/new'
      : role === 'agent' || role === 'estate_manager' ? dashboard + '/listings/new' : undefined,
  };
}

/** The subject comes from the authorized listing read. Never take related IDs from URL parameters. */
export async function listingWorkspaceLinks(viewer: Viewer | null, listing: Subject): Promise<WorkspaceLinks> {
  const links: WorkspaceLinks = {};
  if (!viewer || !isRecordId(listing.id)) return links;
  const dashboard = getRoleRedirectPath(viewer.role);
  const listingId = listing.id;
  if (viewer.role === 'landlord' && viewer.id === listing.ownerId) {
    const property = await prisma.property.findFirst({
      where: {
        ownerId: viewer.id,
        OR: [
          { listings: { some: { id: listingId } } },
          { spaces: { some: { listings: { some: { id: listingId, propertyId: null } } } } },
        ],
      },
      select: { id: true },
    });
    if (isRecordId(property?.id)) links.property = dashboard + '/properties/' + property.id;
  }
  if (viewer.role !== 'tenant') return links;
  if (listing.listingType === 'rent') {
    const [application, agreement] = await Promise.all([
      prisma.application.findFirst({
        where: { listingId, tenantId: viewer.id, status: { not: 'withdrawn' } },
        orderBy: { createdAt: 'desc' }, select: { id: true },
      }),
      prisma.agreement.findFirst({
        where: {
          listingId, tenantId: viewer.id, type: 'rental',
          status: { in: ['pending_tenant', 'pending_landlord', 'tenant_signed', 'landlord_signed', 'fully_signed'] },
        },
        orderBy: { createdAt: 'desc' }, select: { id: true },
      }),
    ]);
    if (isRecordId(application?.id)) links.application = dashboard + '/applications/' + application.id;
    if (isRecordId(agreement?.id)) links.agreement = dashboard + '/agreements/' + agreement.id;
  }
  if (listing.listingType === 'short_let') {
    const booking = await prisma.booking.findFirst({
      where: { listingId, guestId: viewer.id, status: { in: ['pending', 'confirmed', 'checked_in'] } },
      orderBy: { createdAt: 'desc' }, select: { id: true },
    });
    if (isRecordId(booking?.id)) links.reservation = dashboard + '/reservations/' + booking.id;
  }
  return links;
}

/** Re-read the current public asking price, including an approved marketing override. */
export async function publicSaleForEstimate(id: unknown) {
  if (!isRecordId(id)) return null;
  const contact = { select: { fullName: true, email: true, phone: true } };
  const listing = await prisma.listing.findFirst({
    where: {
      ...publicListingWhere, id, listingType: 'sale',
      OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
    },
    select: {
      id: true, title: true, description: true, price: true, listingType: true, propertyType: true,
      address: true, area: true, state: true, owner: contact, agent: contact,
      marketingListings: {
        where: { status: 'published', approvalStatus: 'approved' },
        orderBy: { updatedAt: 'desc' }, take: 1,
        select: { price: true, title: true, description: true },
      },
    },
  });
  if (!listing) return null;
  const marketing = listing.marketingListings[0];
  const title = marketing?.title || listing.title;
  const price = Number(marketing?.price || listing.price);
  const description = marketing?.description || listing.description;
  if (publicationIssues({ ...listing, title, price, description }).length) return null;
  return { id: listing.id, title, price };
}
