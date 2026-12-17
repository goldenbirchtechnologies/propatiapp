import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { planMeetsMinimum } from '@/lib/entitlements';
import { getOrganisationPlanLimits } from '@/lib/org-property-access';

const OPEN_TICKET_STATUSES = ['open', 'assigned', 'in_progress'];

/**
 * GET /api/dashboard/estate-manager/command?orgId=<id>
 *
 * Aggregated "Estate Operations & Facility Command" payload for the estate
 * manager dashboard. Every field is derived from live database records — no
 * synthetic values.
 */
export async function GET(request: NextRequest) {
  const authResult = await withAuth(request, ['estate_manager', 'admin']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const orgId = request.nextUrl.searchParams.get('orgId');
    const propertyId = request.nextUrl.searchParams.get('propertyId');

    if (!orgId) {
      return NextResponse.json({ error: 'orgId is required' }, { status: 400 });
    }

    const org = await prisma.organisation.findUnique({
      where: { id: orgId },
      select: {
        id: true,
        name: true,
        ownerId: true,
        address: true,
        maxUnits: true,
        _count: { select: { units: true, listings: true } },
      },
    });

    if (!org) {
      return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
    }

    const planLimits = user.role === 'admin'
      ? null
      : await getOrganisationPlanLimits(org.ownerId);
    const hasGrowthAccess = user.role === 'admin' || Boolean(planLimits?.planId && planMeetsMinimum(planLimits.planId, 'ESTATE_GROWTH'));

    const isOwner = org.ownerId === user.id;
    const membership = user.role === 'estate_manager' && !isOwner
      ? await prisma.orgMember.findFirst({
          where: { orgId, userId: user.id, status: 'active' },
          select: {
            id: true,
            role: true,
            permissions: true,
            scope: true,
            propertyIds: true,
            includeFutureProperties: true,
          },
        })
      : null;
    if (user.role === 'estate_manager' && !isOwner && (!membership || !['manager', 'maintenance'].includes(membership.role))) {
      return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    }

    const memberPermissions = Array.isArray(membership?.permissions)
      ? membership.permissions.filter((permission): permission is string => typeof permission === 'string')
      : [];
    const allowedListingIds = Array.isArray(membership?.propertyIds)
      ? membership.propertyIds.filter((propertyId): propertyId is string => typeof propertyId === 'string')
      : [];
    const hasAllPropertyAccess = user.role === 'admin' || isOwner || membership?.scope === 'future' || Boolean(membership?.includeFutureProperties);
    const hasPermission = (...ids: string[]) => ids.some((id) => memberPermissions.includes(id));
    const canViewFinance = user.role === 'admin' || isOwner || hasPermission(
      'view_payments', 'view_financial_reports', 'view_financial_summaries', 'view_rent_collection_summaries',
      'view_payment_history', 'view_financial_statements', 'view_expenditure_records'
    );
    const canViewTenants = user.role === 'admin' || isOwner || hasPermission('view_tenants');
    const canViewLeases = user.role === 'admin' || isOwner || hasPermission('view_leases');
    const canViewPortfolio = user.role === 'admin' || isOwner || hasPermission(
      'view_operational_reports', 'view_property_performance', 'view_property_performance_reports',
      'view_owned_properties', 'view_property_details', 'manage_property_operations', 'edit_property_details'
    );
    const canViewOccupancy = user.role === 'admin' || isOwner || hasPermission(
      'view_occupancy_information', 'view_operational_reports', 'view_property_performance',
      'view_property_performance_reports'
    );
    const canViewInspections = user.role === 'admin' || isOwner || hasPermission('view_inspections', 'view_operational_reports');
    const canViewIncidents = user.role === 'admin' || isOwner || hasPermission('view_operational_reports');
    const canViewActivity = user.role === 'admin' || isOwner || hasPermission('view_operational_reports', 'view_property_performance', 'view_property_performance_reports');
    const canViewCommunications = user.role === 'admin' || isOwner || hasPermission('view_communications');
    const canViewMaintenanceDetails = user.role === 'admin' || isOwner || hasPermission('view_maintenance');
    const canViewMaintenance = canViewMaintenanceDetails || hasPermission('view_maintenance_summaries');
    const canViewShortletOperations = hasGrowthAccess && (user.role === 'admin' || isOwner || (
      membership?.role === 'manager' && hasPermission(
        'manage_property_operations', 'view_operational_reports', 'view_property_performance', 'view_property_performance_reports'
      )
    ));
    const canViewUtilities = hasGrowthAccess && canViewFinance;
    const canCreateWorkOrders = user.role === 'admin' || isOwner || hasPermission('create_maintenance');
    const canManagePortfolio = user.role === 'admin' || isOwner;
    const canViewBusinessVerification = user.role === 'admin' || isOwner;

    const maintenanceScope = user.role === 'admin' || isOwner
      ? { all: true, listingIds: [] as string[] }
      : canViewMaintenance
        ? { all: hasAllPropertyAccess, listingIds: allowedListingIds }
        : null;

    const [buildings, units, tickets, serviceCharges, utilityAllocations, listings] =
      await Promise.all([
        prisma.building.findMany({
          where: {
            organizationId: orgId,
            isArchived: false,
            ...(!hasAllPropertyAccess ? { estateListingId: { in: allowedListingIds } } : {}),
          },
          select: { id: true, name: true, estateListingId: true },
          orderBy: { name: 'asc' },
        }),
        prisma.unit.findMany({
          where: {
            organizationId: orgId,
            ...(propertyId ? { buildingId: propertyId } : {}),
            ...(!hasAllPropertyAccess ? {
              OR: [
                { listingId: { in: allowedListingIds } },
                { building: { estateListingId: { in: allowedListingIds } } },
              ],
            } : {}),
          },
          select: {
            id: true,
            buildingId: true,
            unitNumber: true,
            buildingName: true,
            type: true,
            unitCategory: true,
            bedrooms: true,
            bathrooms: true,
            rent: true,
            serviceCharge: true,
            status: true,
            occupancy: true,
            leaseStartDate: true,
            leaseEndDate: true,
            nextMaintenanceDate: true,
            currentTenant: { select: { fullName: true } },
            listing: { select: { id: true, title: true, address: true } },
          },
          orderBy: [{ buildingName: 'asc' }, { unitNumber: 'asc' }],
        }),
        prisma.maintenanceTicket.findMany({
          where: maintenanceScope
            ? {
                orgId,
                ...(maintenanceScope.all ? {} : { listingId: { in: maintenanceScope.listingIds } }),
                ...(!hasAllPropertyAccess ? { listingId: { in: allowedListingIds } } : {}),
                ...(propertyId ? { OR: [{ buildingId: propertyId }, { unit: { buildingId: propertyId } }] } : {}),
              }
            : { id: { in: [] } },
          select: {
            id: true,
            buildingId: true,
            unitId: true,
            title: true,
            category: true,
            priority: true,
            status: true,
            createdAt: true,
            resolutionDueAt: true,
            raisedByUser: { select: { fullName: true } },
            assignedToUser: { select: { fullName: true } },
            listing: { select: { id: true, title: true, address: true } },
          },
          orderBy: { createdAt: 'desc' },
        }),
        prisma.serviceCharge.findMany({
          where: {
            organizationId: orgId,
            ...(!hasAllPropertyAccess ? { listingId: { in: allowedListingIds } } : {}),
            ...(propertyId ? { listing: { units: { some: { buildingId: propertyId } } } } : {}),
          },
          select: {
            id: true,
            period: true,
            amount: true,
            status: true,
            dueDate: true,
            paidAt: true,
            createdAt: true,
            listing: { select: { id: true, title: true, address: true } },
          },
          orderBy: { createdAt: 'desc' },
        }),
        canViewUtilities ? prisma.utilityAllocation.findMany({
          where: {
            unit: {
              organizationId: orgId,
              ...(propertyId ? { buildingId: propertyId } : {}),
              ...(!hasAllPropertyAccess ? {
                OR: [
                  { listingId: { in: allowedListingIds } },
                  { building: { estateListingId: { in: allowedListingIds } } },
                ],
              } : {}),
            },
          },
          select: {
            id: true,
            type: true,
            amount: true,
            status: true,
            billingPeriod: true,
            dueDate: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'desc' },
        }) : Promise.resolve([]),
        prisma.listing.findMany({
          where: {
            orgListings: { some: { orgId, ...(!hasAllPropertyAccess ? { listingId: { in: allowedListingIds } } : {}) } },
            ...(propertyId ? { units: { some: { buildingId: propertyId } } } : {}),
          },
          select: { id: true, title: true, address: true, propertyType: true },
          orderBy: { title: 'asc' },
        }),
      ]);

    const now = new Date();
    const scopedBuildingIds = propertyId
      ? buildings.filter((building) => building.id === propertyId).map((building) => building.id)
      : buildings.map((building) => building.id);

    // Shortlets stay a separate workflow from tenancy. Only managers with
    // operational/report access, owners, and admins receive these summary counts.
    const shortletListings = canViewShortletOperations
      ? await prisma.listing.findMany({
          where: {
            listingType: 'short_let',
            orgListings: {
              some: {
                orgId,
                ...(!hasAllPropertyAccess ? { listingId: { in: allowedListingIds } } : {}),
              },
            },
            ...(propertyId
              ? scopedBuildingIds.length > 0
                ? { units: { some: { buildingId: { in: scopedBuildingIds } } } }
                : { id: { in: [] } }
              : {}),
          },
          select: { id: true },
        })
      : [];
    const shortletListingIds = shortletListings.map((listing) => listing.id);
    const todayKey = now.toISOString().slice(0, 10);
    const nextWeekKey = new Date(now.getTime() + 7 * 86400000).toISOString().slice(0, 10);
    const shortletSummary = canViewShortletOperations && shortletListingIds.length > 0
      ? await Promise.all([
          prisma.booking.count({
            where: {
              listingId: { in: shortletListingIds },
              status: { notIn: ['cancelled', 'declined', 'expired'] },
              checkIn: { gte: todayKey, lte: nextWeekKey },
            },
          }),
          prisma.booking.count({
            where: {
              listingId: { in: shortletListingIds },
              status: 'pending',
            },
          }),
          prisma.booking.count({
            where: {
              listingId: { in: shortletListingIds },
              status: { notIn: ['cancelled', 'declined', 'expired'] },
              checkIn: todayKey,
            },
          }),
          prisma.booking.count({
            where: {
              listingId: { in: shortletListingIds },
              status: { notIn: ['cancelled', 'declined', 'expired'] },
              checkOut: todayKey,
            },
          }),
          prisma.turnoverTask.count({
            where: {
              status: { notIn: ['completed', 'cancelled'] },
              OR: [
                { listingId: { in: shortletListingIds } },
                { booking: { listingId: { in: shortletListingIds } } },
              ],
            },
          }),
        ])
      : [0, 0, 0, 0, 0];

    const [inspections, incidents, activities] = await Promise.all([
      canViewInspections && scopedBuildingIds.length > 0
        ? prisma.buildingInspection.findMany({
            where: { buildingId: { in: scopedBuildingIds } },
            select: {
              id: true,
              title: true,
              status: true,
              scheduledFor: true,
              completedAt: true,
              building: { select: { id: true, name: true } },
              unit: { select: { id: true, unitNumber: true } },
            },
            orderBy: [{ scheduledFor: 'asc' }, { createdAt: 'desc' }],
            take: 100,
          })
        : [],
      canViewIncidents ? prisma.facilityIncident.findMany({
        where: {
          unit: {
            organizationId: orgId,
            ...(propertyId ? { buildingId: propertyId } : {}),
            ...(!hasAllPropertyAccess ? {
              OR: [
                { listingId: { in: allowedListingIds } },
                { building: { estateListingId: { in: allowedListingIds } } },
              ],
            } : {}),
          },
        },
        select: {
          id: true,
          reference: true,
          category: true,
          status: true,
          occurredAt: true,
          unit: { select: { id: true, unitNumber: true, building: { select: { name: true } } } },
        },
        orderBy: { occurredAt: 'desc' },
        take: 50,
      }) : Promise.resolve([]),
      canViewActivity && scopedBuildingIds.length > 0
        ? prisma.buildingActivity.findMany({
            where: { buildingId: { in: scopedBuildingIds } },
            select: {
              id: true,
              action: true,
              summary: true,
              actorId: true,
              createdAt: true,
              building: { select: { id: true, name: true } },
            },
            orderBy: { createdAt: 'desc' },
            take: 12,
          })
        : [],
    ]);
    const actorIds = Array.from(new Set(activities.flatMap((activity) => activity.actorId ? [activity.actorId] : [])));
    const activityActors = actorIds.length > 0
      ? await prisma.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, fullName: true } })
      : [];
    const actorNames = new Map(activityActors.map((actor) => [actor.id, actor.fullName]));

    // ---- Fleet / unit aggregates -------------------------------------------
    const totalUnits = units.length;
    const occupiedUnits = units.filter((u) => u.occupancy === 'OCCUPIED');
    const vacantUnits = units.filter((u) => u.occupancy === 'VACANT');
    const noticeUnits = units.filter((u) => u.occupancy === 'NOTICE_GIVEN');
    const maintenanceUnits = units.filter((u) => u.status === 'MAINTENANCE');
    const occupancyRate = totalUnits > 0 ? Math.round((occupiedUnits.length / totalUnits) * 100) : null;
    const commercialTypes = new Set(['commercial', 'industrial', 'retail', 'office', 'shop', 'warehouse']);
    const residentialTypes = new Set(['residential', 'apartment', 'house', 'duplex']);
    const isCommercialUnit = (unit: (typeof units)[number]) => {
      const category = String(unit.unitCategory).toLowerCase();
      return commercialTypes.has(category) || commercialTypes.has(String(unit.type).toLowerCase());
    };
    const isResidentialUnit = (unit: (typeof units)[number]) => {
      const category = String(unit.unitCategory).toLowerCase();
      return residentialTypes.has(category) || residentialTypes.has(String(unit.type).toLowerCase());
    };
    const commercialUnitCount = units.filter(isCommercialUnit).length;
    const residentialUnitCount = units.filter(isResidentialUnit).length;
    const unavailableUnits = units.filter((u) => u.status === 'UNAVAILABLE').length;

    const monthlyRentRoll = units
      .filter((u) => u.occupancy === 'OCCUPIED')
      .reduce((sum, u) => sum + Number(u.rent), 0);

    // ---- Service charge / escrow pool aggregates ---------------------------
    const billableCharges = serviceCharges.filter((sc) => sc.status !== 'cancelled');
    const escrowBilled = billableCharges.reduce((sum, sc) => sum + Number(sc.amount), 0);
    const escrowCollected = serviceCharges
      .filter((sc) => sc.status === 'paid')
      .reduce((sum, sc) => sum + Number(sc.amount), 0);
    const escrowPending = billableCharges
      .filter((sc) => sc.status !== 'paid')
      .reduce((sum, sc) => sum + Number(sc.amount), 0);
    const collectionRate = escrowBilled > 0 ? Math.round((escrowCollected / escrowBilled) * 100) : 0;

    const overdueWorkOrders = tickets.filter(
      (ticket) => OPEN_TICKET_STATUSES.includes(ticket.status) && ticket.resolutionDueAt && ticket.resolutionDueAt < now
    );

    // ---- Maintenance / work order aggregates -------------------------------
    const openTickets = tickets.filter((t) => OPEN_TICKET_STATUSES.includes(t.status));
    const urgentTickets = openTickets.filter((t) => t.priority === 'urgent');
    const highTickets = openTickets.filter((t) => t.priority === 'high');
    const dispatchedTickets = tickets.filter((t) => t.status === 'assigned');
    const inProgressTickets = tickets.filter((t) => t.status === 'in_progress');
    const resolvedTickets = tickets.filter((t) => t.status === 'resolved' || t.status === 'closed');

    // ---- Utility (OpEx) aggregates -----------------------------------------
    const utilityOpex = utilityAllocations
      .filter((ua) => ua.status !== 'cancelled')
      .reduce((sum, ua) => sum + Number(ua.amount), 0);
    const utilityOpexPaid = utilityAllocations
      .filter((ua) => ua.status === 'paid')
      .reduce((sum, ua) => sum + Number(ua.amount), 0);

    const utilityBreakdown: Record<string, number> = {};
    for (const ua of utilityAllocations) {
      const key = String(ua.type);
      utilityBreakdown[key] = (utilityBreakdown[key] || 0) + Number(ua.amount);
    }

    // ---- Monthly inflow vs OpEx (12 months) --------------------------------
    const months: Array<{
      key: string;
      month: string;
      collections: number;
      opex: number;
      isCurrent: boolean;
    }> = [];
    for (let i = 11; i >= 0; i--) {
      const monthStart = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const monthEnd = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
      const label = monthStart.toLocaleString('en-US', { month: 'short' }).toUpperCase();

      const collections = serviceCharges
        .filter(
          (sc) =>
            sc.status === 'paid' &&
            (sc.paidAt ?? sc.createdAt) >= monthStart &&
            (sc.paidAt ?? sc.createdAt) < monthEnd
        )
        .reduce((sum, sc) => sum + Number(sc.amount), 0);

      const opex = utilityAllocations
        .filter((ua) => ua.createdAt >= monthStart && ua.createdAt < monthEnd)
        .reduce((sum, ua) => sum + Number(ua.amount), 0);

      months.push({
        key: `${monthStart.getFullYear()}-${monthStart.getMonth()}`,
        month: label,
        collections: Math.round(collections),
        opex: Math.round(opex),
        isCurrent: i === 0,
      });
    }

    const collectionsYtd = serviceCharges
      .filter(
        (sc) => sc.status === 'paid' && (sc.paidAt ?? sc.createdAt).getFullYear() === now.getFullYear()
      )
      .reduce((sum, sc) => sum + Number(sc.amount), 0);
    const opexYtd = utilityAllocations
      .filter(
        (ua) => ua.status !== 'cancelled' && ua.createdAt.getFullYear() === now.getFullYear()
      )
      .reduce((sum, ua) => sum + Number(ua.amount), 0);

    // ---- Per-estate (per-listing) breakdown --------------------------------
    const estates = listings
      .map((listing) => {
        const estateUnits = units.filter((u) => u.listing?.id === listing.id);
        const charges = serviceCharges.filter((sc) => sc.listing?.id === listing.id);
        const billed = charges
          .filter((sc) => sc.status !== 'cancelled')
          .reduce((sum, sc) => sum + Number(sc.amount), 0);
        const collected = charges
          .filter((sc) => sc.status === 'paid')
          .reduce((sum, sc) => sum + Number(sc.amount), 0);
        const occupied = estateUnits.filter((u) => u.occupancy === 'OCCUPIED').length;

        return {
          id: listing.id,
          name: listing.title,
          address: listing.address,
          propertyType: listing.propertyType,
          unitCount: estateUnits.length,
          occupiedCount: occupied,
          billed: Math.round(billed),
          collected: Math.round(collected),
          paidRate: billed > 0 ? Math.round((collected / billed) * 100) : 0,
          openTickets: canViewMaintenance ? tickets.filter(
            (t) => t.listing?.id === listing.id && OPEN_TICKET_STATUSES.includes(t.status)
          ).length : null,
        };
      })
      .filter((e) => e.unitCount > 0 || (canViewFinance && e.billed > 0));

    // ---- Overdue service charges -------------------------------------------
    const overdueCharges = serviceCharges
      .filter(
        (sc) =>
          sc.status !== 'paid' && sc.status !== 'cancelled' && new Date(sc.dueDate).getTime() < now.getTime()
      )
      .map((sc) => {
        const days = Math.floor((now.getTime() - new Date(sc.dueDate).getTime()) / 86400000);
        return {
          id: sc.id,
          period: sc.period,
          amount: Number(sc.amount),
          status: sc.status,
          dueDate: sc.dueDate,
          daysOverdue: Math.max(0, days),
          listing: sc.listing,
        };
      })
      .sort((a, b) => b.daysOverdue - a.daysOverdue);

    return NextResponse.json({
      success: true,
      data: {
        generatedAt: now.toISOString(),
        org: {
          id: org.id,
          name: org.name,
          address: org.address,
          maxUnits: planLimits?.maxUnits ?? org.maxUnits,
        },
        fleet: {
          totalUnits: canViewPortfolio || canViewOccupancy ? totalUnits : null,
          buildingCount: canViewPortfolio ? (propertyId ? buildings.filter((building) => building.id === propertyId).length : buildings.length) : null,
          estateCount: canViewPortfolio ? estates.length : null,
          residentialUnits: canViewPortfolio ? residentialUnitCount : null,
          commercialUnits: canViewPortfolio ? commercialUnitCount : null,
          occupiedUnits: canViewOccupancy ? occupiedUnits.length : null,
          vacantUnits: canViewOccupancy ? vacantUnits.length : null,
          noticeUnits: canViewOccupancy ? noticeUnits.length : null,
          maintenanceUnits: canViewMaintenance ? maintenanceUnits.length : null,
          unavailableUnits: canViewOccupancy ? unavailableUnits : null,
          occupancyRate: canViewOccupancy ? occupancyRate : null,
          monthlyRentRoll: canViewFinance ? Math.round(monthlyRentRoll) : null,
        },
        escrow: {
          billed: canViewFinance ? Math.round(escrowBilled) : null,
          collected: canViewFinance ? Math.round(escrowCollected) : null,
          pending: canViewFinance ? Math.round(escrowPending) : null,
          collectionRate: canViewFinance ? collectionRate : null,
          collectionsYtd: canViewFinance ? Math.round(collectionsYtd) : null,
          opexYtd: canViewFinance ? Math.round(opexYtd) : null,
          overdueCount: canViewFinance ? overdueCharges.length : null,
        },
        workOrders: {
          open: openTickets.length,
          new: tickets.filter((t) => t.status === 'open').length,
          urgent: urgentTickets.length,
          high: highTickets.length,
          dispatched: dispatchedTickets.length,
          inProgress: inProgressTickets.length,
          overdue: overdueWorkOrders.length,
          resolved: resolvedTickets.length,
          total: tickets.length,
        },
        inspections: {
          overdue: inspections.filter((inspection) =>
            !['completed', 'cancelled'].includes(inspection.status.toLowerCase()) &&
            inspection.scheduledFor !== null && inspection.scheduledFor < now
          ).length,
          upcoming: inspections.filter((inspection) =>
            !['completed', 'cancelled'].includes(inspection.status.toLowerCase()) &&
            inspection.scheduledFor !== null && inspection.scheduledFor >= now &&
            inspection.scheduledFor <= new Date(now.getTime() + 30 * 86400000)
          ).length,
          recent: inspections.slice(0, 10).map((inspection) => ({
            id: inspection.id,
            title: inspection.title,
            status: inspection.status,
            scheduledFor: inspection.scheduledFor,
            completedAt: inspection.completedAt,
            building: inspection.building,
            unit: inspection.unit,
          })),
        },
        incidents: {
          open: incidents.filter((incident) => !['resolved', 'closed', 'dismissed'].includes(incident.status.toLowerCase())).length,
          recent: incidents.slice(0, 10).map((incident) => ({
            id: incident.id,
            reference: incident.reference,
            category: incident.category,
            status: incident.status,
            occurredAt: incident.occurredAt,
            unit: incident.unit ? {
              id: incident.unit.id,
              unitNumber: incident.unit.unitNumber,
              buildingName: incident.unit.building?.name ?? null,
            } : null,
          })),
        },
        activity: activities.map((activity) => ({
          id: activity.id,
          action: activity.action,
          summary: activity.summary,
          actorName: activity.actorId ? actorNames.get(activity.actorId) ?? null : null,
          createdAt: activity.createdAt,
          building: activity.building,
        })),
        permissions: {
          canViewFinance,
          canViewTenants,
          canViewLeases,
          canViewPortfolio,
          canViewOccupancy,
          canViewMaintenance,
          canViewInspections,
          canViewIncidents,
          canViewActivity,
          canViewCommunications,
          canCreateWorkOrders,
          canViewMaintenanceDetails,
          canManagePortfolio,
          canViewBusinessVerification,
          canViewShortletOperations,
          canViewUtilities,
        },
        shortlets: canViewShortletOperations ? {
          propertyCount: shortletListings.length,
          upcomingReservations: shortletSummary[0],
          pendingReservations: shortletSummary[1],
          arrivalsToday: shortletSummary[2],
          departuresToday: shortletSummary[3],
          openTurnovers: shortletSummary[4],
        } : null,
        utilities: {
          totalOpex: canViewUtilities ? Math.round(utilityOpex) : null,
          paidOpex: canViewUtilities ? Math.round(utilityOpexPaid) : null,
          breakdown: canViewUtilities ? Object.entries(utilityBreakdown).map(([type, amount]) => ({
            type,
            amount: Math.round(amount),
          })) : [],
        },
        months: canViewFinance ? months : [],
        buildings: buildings.map((building) => ({
          id: building.id,
          name: building.name,
          estateListingId: building.estateListingId,
        })),
        estates: canViewOccupancy ? estates.map((estate) => ({
          ...estate,
          billed: canViewFinance ? estate.billed : null,
          collected: canViewFinance ? estate.collected : null,
          paidRate: canViewFinance ? estate.paidRate : null,
        })) : [],
        overdueCharges: canViewFinance ? overdueCharges : [],
        recentTickets: canViewMaintenance ? tickets.slice(0, 10).map((t) => ({
          id: t.id,
          buildingId: t.buildingId,
          unitId: t.unitId,
          title: t.title,
          category: t.category,
          priority: t.priority,
          status: t.status,
          createdAt: t.createdAt,
          resolutionDueAt: t.resolutionDueAt,
          raisedBy: t.raisedByUser?.fullName ?? null,
          assignedTo: t.assignedToUser?.fullName ?? null,
          listing: t.listing,
        })) : [],
        recentCharges: canViewFinance ? serviceCharges.slice(0, 10).map((sc) => ({
          id: sc.id,
          period: sc.period,
          amount: Number(sc.amount),
          status: sc.status,
          dueDate: sc.dueDate,
          paidAt: sc.paidAt,
          listing: sc.listing,
        })) : [],
        units: (canViewPortfolio || canViewTenants || canViewLeases || canViewMaintenanceDetails || canCreateWorkOrders ? units : []).map((u) => ({
          id: u.id,
          buildingId: u.buildingId,
          unitNumber: u.unitNumber,
          buildingName: u.buildingName,
          type: u.type,
          unitCategory: u.unitCategory,
          bedrooms: u.bedrooms,
          bathrooms: u.bathrooms,
          rent: canViewFinance ? Number(u.rent) : null,
          serviceCharge: canViewFinance && u.serviceCharge ? Number(u.serviceCharge) : null,
          status: canViewOccupancy || canViewMaintenance ? u.status : 'RESTRICTED',
          occupancy: canViewOccupancy ? u.occupancy : 'RESTRICTED',
          leaseStartDate: canViewLeases ? u.leaseStartDate : null,
          leaseEndDate: canViewLeases ? u.leaseEndDate : null,
          nextMaintenanceDate: canViewMaintenanceDetails ? u.nextMaintenanceDate : null,
          currentTenant: canViewTenants ? u.currentTenant : null,
          listing: u.listing,
        })),
      },
    });
  } catch (error) {
    console.error('Estate command GET error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
