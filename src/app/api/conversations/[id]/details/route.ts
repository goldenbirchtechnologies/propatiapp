import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { withAuth } from '@/lib/api-auth';
import { canAccessConversation, parseConversationParticipants } from '@/lib/conversation-access';
import { prisma } from '@/lib/prisma';

type RouteProps = { params: Promise<{ id: string }> };

function maskEmail(email: string) {
  const value = email.trim();
  const separator = value.lastIndexOf('@');
  if (separator <= 0 || separator === value.length - 1) return '***';
  return `${value.slice(0, 1)}***@${value.slice(separator + 1)}`;
}

function maskPhone(phone: string | null) {
  if (!phone) return null;
  const value = phone.trim();
  const digits = value.replace(/\D/g, '');
  if (!digits) return '*'.repeat(value.length);
  if (digits.length <= 4) return '*'.repeat(digits.length);
  const prefixLength = digits.length >= 11 ? 3 : 2;
  const prefix = digits.slice(0, prefixLength);
  const suffix = digits.slice(-2);
  const maskedLength = Math.max(4, digits.length - prefix.length - suffix.length);
  return `${value.startsWith('+') ? '+' : ''}${prefix}${'*'.repeat(maskedLength)}${suffix}`;
}

function maskContact<T extends { email: string; phone: string | null }>(contact: T) {
  return { ...contact, email: maskEmail(contact.email), phone: maskPhone(contact.phone) };
}

function applicationHref(role: string, id: string) {
  return role === 'agent' ? '/dashboard/agent/applications' : `/dashboard/${role}/applications/${id}`;
}

function maintenanceHref(role: string, id: string) {
  if (role === 'tenant' || role === 'estate_manager') return `/dashboard/${role}/maintenance/${id}`;
  return `/dashboard/${role}/maintenance`;
}

export async function GET(request: NextRequest, { params }: RouteProps) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;
  const { id } = await params;

  try {
    const conversation = await prisma.conversation.findUnique({
      where: { id },
      include: {
        agent: { select: { id: true, fullName: true, avatarUrl: true, role: true, email: true, phone: true } },
        booking: {
          select: {
            id: true,
            status: true,
            paymentStatus: true,
            checkIn: true,
            checkOut: true,
            nights: true,
            totalPrice: true,
            createdAt: true,
          },
        },
        listing: {
          select: {
            id: true,
            title: true,
            listingType: true,
            propertyType: true,
            address: true,
            area: true,
            city: true,
            state: true,
            price: true,
            pricePeriod: true,
            property: { select: { id: true, name: true, address: true, city: true, state: true, category: true } },
            unit: {
              select: {
                id: true,
                unitNumber: true,
                buildingName: true,
                type: true,
                bedrooms: true,
                bathrooms: true,
                status: true,
                leaseStartDate: true,
                leaseEndDate: true,
              },
            },
            space: {
              select: {
                id: true,
                name: true,
                identifier: true,
                operationalStatus: true,
                leaseStartDate: true,
                leaseEndDate: true,
                category: { select: { categoryName: true, spaceType: true } },
              },
            },
            agent: { select: { id: true, fullName: true, avatarUrl: true, role: true, email: true, phone: true } },
          },
        },
      },
    });

    if (!conversation) return NextResponse.json({ error: 'Conversation not found.' }, { status: 404 });
    if (!await canAccessConversation(user, conversation)) return NextResponse.json({ error: 'Not authorized.' }, { status: 403 });

    const participantMetadata = parseConversationParticipants(conversation.participants);
    const participantIds = Array.from(new Set([
      conversation.landlordId,
      conversation.tenantId,
      conversation.agentId,
      ...participantMetadata.map((participant) => participant.userId),
    ].filter((participantId): participantId is string => !!participantId)));
    const participantUsers = participantIds.length
      ? await prisma.user.findMany({
          where: { id: { in: participantIds } },
          select: { id: true, fullName: true, avatarUrl: true, role: true, email: true, phone: true },
        })
      : [];
    const usersById = new Map(participantUsers.map((participant) => [participant.id, participant]));
    const roleById = new Map(participantMetadata.map((participant) => [participant.userId, participant.role]));
    if (conversation.landlordId) roleById.set(conversation.landlordId, 'landlord');
    if (conversation.tenantId) roleById.set(conversation.tenantId, 'tenant');
    if (conversation.agentId) roleById.set(conversation.agentId, 'agent');
    const contacts = participantIds
      .map((participantId) => {
        const participant = usersById.get(participantId);
        return participant ? { ...participant, role: roleById.get(participantId) || participant.role } : null;
      })
      .filter((participant): participant is NonNullable<typeof participant> => !!participant);
    const maskedContacts = contacts.map(maskContact);

    const landlordId = conversation.landlordId ?? contacts.find((contact) => contact.role === 'landlord')?.id ?? null;
    const tenantId = conversation.tenantId ?? contacts.find((contact) => contact.role === 'tenant')?.id ?? null;
    const propertyId = conversation.propertyId ?? conversation.listing?.property?.id ?? null;
    const property = conversation.listing?.property ?? (propertyId
      ? await prisma.property.findUnique({
          where: { id: propertyId },
          select: { id: true, name: true, address: true, city: true, state: true, category: true },
        })
      : null);

    // A failed optional lookup should not discard the authorised conversation.
    const results = await Promise.allSettled([
      conversation.listingId && landlordId && tenantId
        ? prisma.agreement.findFirst({
            where: { listingId: conversation.listingId, landlordId, tenantId },
            orderBy: { updatedAt: 'desc' },
            select: { id: true, type: true, status: true, startDate: true, endDate: true, rentAmount: true, rentPeriod: true, createdAt: true },
          })
        : Promise.resolve(null),
      conversation.listingId && tenantId
        ? prisma.application.findFirst({
            where: { listingId: conversation.listingId, tenantId },
            orderBy: { updatedAt: 'desc' },
            select: { id: true, status: true, createdAt: true },
          })
        : Promise.resolve(null),
      conversation.listingId && tenantId
        ? prisma.maintenanceTicket.findFirst({
            where: { listingId: conversation.listingId, tenantId },
            orderBy: { updatedAt: 'desc' },
            select: {
              id: true, reference: true, title: true, status: true,
              // Older maintenance schemas only have the tenant's preferred time.
              ...('scheduledAppointmentAt' in Prisma.MaintenanceTicketScalarFieldEnum
                ? { scheduledAppointmentAt: true }
                : {}),
            },
          })
        : Promise.resolve(null),
      conversation.listingId && tenantId
        ? prisma.inspectionBooking.findFirst({
            where: { listingId: conversation.listingId, visitorId: tenantId },
            orderBy: { createdAt: 'desc' },
            select: { id: true, date: true, timeSlot: true, status: true, createdAt: true },
          })
        : Promise.resolve(null),
      prisma.message.findMany({
        where: { conversationId: id, attachmentUrl: { not: null } },
        orderBy: { createdAt: 'desc' },
        take: 8,
        select: {
          id: true,
          content: true,
          attachmentUrl: true,
          attachmentType: true,
          createdAt: true,
          sender: { select: { fullName: true } },
        },
      }),
    ]);

    const sections = ['tenancy', 'application', 'maintenance', 'inspection', 'shared files'];
    const unavailable = results.flatMap((result, index) => {
      if (result.status === 'fulfilled') return [];
      console.error(`[conversation details] ${sections[index]} unavailable`, result.reason);
      return [sections[index]];
    });
    const tenancy = results[0].status === 'fulfilled' ? results[0].value : null;
    const application = results[1].status === 'fulfilled' ? results[1].value : null;
    const maintenanceTicket = results[2].status === 'fulfilled' ? results[2].value : null;
    const inspection = results[3].status === 'fulfilled' ? results[3].value : null;
    const sharedFiles = results[4].status === 'fulfilled' ? results[4].value : [];

    const assignedTeamMember = conversation.agent
      ?? conversation.listing?.agent
      ?? contacts.find((contact) => contact.id !== user.id && contact.role === 'estate_manager')
      ?? null;
    const relatedRecords = [
      application ? {
        id: application.id,
        label: 'Rental application',
        summary: `Application · ${String(application.status).toLowerCase().replace(/_/g, ' ')}`,
        href: applicationHref(user.role, application.id),
      } : null,
      maintenanceTicket ? {
        id: maintenanceTicket.id,
        label: maintenanceTicket.reference || 'Maintenance request',
        summary: `${maintenanceTicket.title} · ${String(maintenanceTicket.status).toLowerCase().replace(/_/g, ' ')}`,
        href: maintenanceHref(user.role, maintenanceTicket.id),
      } : null,
      inspection ? {
        id: inspection.id,
        label: 'Property inspection',
        summary: `${inspection.date} · ${String(inspection.status).toLowerCase().replace(/_/g, ' ')}`,
        href: conversation.listingId ? `/listings/${conversation.listingId}` : null,
      } : null,
    ].filter((record): record is NonNullable<typeof record> => !!record);

    const unit = conversation.listing?.unit
      ? {
          id: conversation.listing.unit.id,
          kind: 'unit' as const,
          name: [conversation.listing.unit.buildingName, `Unit ${conversation.listing.unit.unitNumber}`].filter(Boolean).join(' · '),
          category: conversation.listing.unit.type,
          status: conversation.listing.unit.status,
          bedrooms: conversation.listing.unit.bedrooms,
          bathrooms: conversation.listing.unit.bathrooms,
          leaseStartDate: conversation.listing.unit.leaseStartDate,
          leaseEndDate: conversation.listing.unit.leaseEndDate,
        }
      : conversation.listing?.space
        ? {
            id: conversation.listing.space.id,
            kind: 'space' as const,
            name: [conversation.listing.space.name, conversation.listing.space.identifier].filter(Boolean).join(' · '),
            category: conversation.listing.space.category.categoryName || conversation.listing.space.category.spaceType,
            status: conversation.listing.space.operationalStatus,
            bedrooms: null,
            bathrooms: null,
            leaseStartDate: conversation.listing.space.leaseStartDate,
            leaseEndDate: conversation.listing.space.leaseEndDate,
          }
        : null;

    return NextResponse.json({
      success: true,
      data: {
        unavailable,
        contacts: maskedContacts,
        property: property ? {
          id: property.id,
          name: property.name,
          address: property.address,
          city: property.city,
          state: property.state,
          category: property.category,
        } : null,
        listing: conversation.listing ? {
          id: conversation.listing.id,
          title: conversation.listing.title,
          listingType: conversation.listing.listingType,
          propertyType: conversation.listing.propertyType,
          address: conversation.listing.address,
          area: conversation.listing.area,
          city: conversation.listing.city,
          state: conversation.listing.state,
          price: conversation.listing.price.toString(),
          pricePeriod: conversation.listing.pricePeriod,
        } : null,
        unit,
        reservation: conversation.booking ? {
          id: conversation.booking.id,
          status: conversation.booking.status,
          paymentStatus: conversation.booking.paymentStatus,
          checkIn: conversation.booking.checkIn,
          checkOut: conversation.booking.checkOut,
          nights: conversation.booking.nights,
          totalPrice: conversation.booking.totalPrice.toString(),
          createdAt: conversation.booking.createdAt,
        } : null,
        tenancy: tenancy ? {
          id: tenancy.id,
          type: tenancy.type,
          status: tenancy.status,
          startDate: tenancy.startDate,
          endDate: tenancy.endDate,
          rentAmount: tenancy.rentAmount?.toString() ?? null,
          rentPeriod: tenancy.rentPeriod,
          createdAt: tenancy.createdAt,
        } : null,
        assignedTeamMember: assignedTeamMember ? maskContact(assignedTeamMember) : null,
        relatedRecords,
        sharedFiles: sharedFiles.map((file) => ({
          id: file.id,
          label: file.content.trim() || `${file.attachmentType || 'File'} shared`,
          attachmentType: file.attachmentType,
          attachmentUrl: file.attachmentUrl?.startsWith('private:cloudinary:')
            ? `/api/conversations/${id}/attachments/${file.id}`
            : file.attachmentUrl,
          createdAt: file.createdAt,
          senderName: file.sender.fullName,
        })),
        dates: {
          createdAt: conversation.createdAt,
          lastActivityAt: conversation.lastMessageAt ?? conversation.updatedAt,
          applicationCreatedAt: application?.createdAt ?? null,
          maintenanceAppointmentAt: maintenanceTicket && 'scheduledAppointmentAt' in maintenanceTicket
            ? maintenanceTicket.scheduledAppointmentAt ?? null
            : null,
          inspectionDate: inspection?.date ?? null,
        },
      },
    });
  } catch (error) {
    console.error('[conversation details] failed:', error);
    return NextResponse.json({ error: 'Could not load conversation details.' }, { status: 500 });
  }
}
