import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { getTenantFacilityLocations } from '@/lib/facility/access';

export async function GET(request: NextRequest) {
  const auth = await withAuth(request, ['tenant']);
  if (auth instanceof NextResponse) return auth;

  try {
    const locations = await getTenantFacilityLocations(auth.user.id);
    const propertyIds = [...new Set(locations.map((location) => location.propertyId).filter((id): id is string => !!id))];
    const now = new Date();
    const propertyRecords = propertyIds.length ? await prisma.property.findMany({
      where: { id: { in: propertyIds } },
      select: {
        id: true, name: true, address: true,
        facilityContacts: {
          where: { active: true, verifiedAt: { not: null, lte: now } },
          select: { id: true, name: true, role: true, organisation: true, description: true, phone: true, sourceUrl: true, verifiedAt: true },
          orderBy: { name: 'asc' },
        },
        facilitySafetyProfile: true,
        facilityServiceLevels: {
          where: { approvedAt: { not: null, lte: now } },
          orderBy: { priority: 'asc' },
        },
        facilityDocuments: {
          where: { approvedAt: { not: null, lte: now } },
          orderBy: { updatedAt: 'desc' },
        },
      },
    }) : [];
    const byId = new Map(propertyRecords.map((property) => [property.id, property]));
    const mappedLocations = locations.map((location) => {
      const record = location.propertyId ? byId.get(location.propertyId) : null;
      const profile = record?.facilitySafetyProfile?.verifiedAt && record.facilitySafetyProfile.verifiedAt <= now
        ? record.facilitySafetyProfile : null;
      return {
        ...location,
        emergencyContacts: record?.facilityContacts.map((contact) => ({
          id: contact.id,
          name: contact.name,
          role: contact.role,
          organisation: contact.organisation,
          description: contact.description,
          phone: contact.phone,
          source: contact.sourceUrl ?? 'Property management record',
          verifiedAt: contact.verifiedAt?.toISOString() ?? null,
        })) ?? [],
        safetyProfile: profile ? {
          accessInstructions: profile.accessInstructions,
          fireEscapeRoutes: profile.fireEscapeRoutes,
          assemblyPoint: profile.assemblyPoint,
          fireEquipment: profile.fireEquipment,
          electricalIsolation: profile.electricalIsolation,
          waterShutoff: profile.waterShutoff,
          gasShutoff: profile.gasShutoff,
          verifiedAt: profile.verifiedAt?.toISOString() ?? null,
        } : null,
        approvedMap: profile?.mapPublicId && profile.mapApprovedAt && profile.mapApprovedAt <= now ? {
          url: `/api/facility/maps/${record!.id}`,
          title: profile.mapTitle ?? 'Approved emergency safety map',
          approvedAt: profile.mapApprovedAt.toISOString(),
        } : null,
      };
    });

    const propertyMap = new Map<string, { id: string; name: string; address: string; unitLabel: string | null }>();
    for (const location of locations) {
      const id = location.propertyId ?? location.id;
      if (!propertyMap.has(id)) propertyMap.set(id, {
        id,
        name: location.propertyId ? byId.get(location.propertyId)?.name ?? location.name : location.name,
        address: location.address,
        unitLabel: location.unitLabel,
      });
    }

    const priorities = { urgent: 'critical', high: 'high', medium: 'routine', low: 'low' } as const;
    const serviceLevels = propertyRecords.flatMap((property) => property.facilityServiceLevels.map((level) => ({
      id: level.id,
      propertyId: property.id,
      priority: priorities[level.priority],
      qualifyingConditions: level.qualifyingConditions,
      acknowledgementMinutes: level.acknowledgementMinutes,
      assessmentMinutes: level.assessmentMinutes,
      dispatchMinutes: level.dispatchMinutes,
      arrivalMinutes: level.arrivalMinutes,
      resolutionMinutes: level.resolutionMinutes,
      escalationConditions: level.escalationConditions,
      businessHours: level.businessHours,
      exclusions: level.exclusions,
      agreementReference: level.agreementReference,
    })));
    const documents = propertyRecords.flatMap((property) => property.facilityDocuments.map((document) => ({
      id: document.id,
      propertyId: property.id,
      type: document.type,
      title: document.title,
      reference: document.reference,
      revision: document.revision,
      effectiveAt: document.effectiveAt?.toISOString() ?? null,
      updatedAt: document.updatedAt.toISOString(),
      responsibleOrganisation: document.responsibleOrganisation,
      issuingOrganisation: document.issuingOrganisation,
      certificateNumber: document.certificateNumber,
      scope: document.scope,
      issuedAt: document.issuedAt?.toISOString() ?? null,
      expiresAt: document.expiresAt?.toISOString() ?? null,
      verificationSource: document.verificationSource,
      downloadUrl: document.publicId ? `/api/facility/documents/${document.id}` : null,
    })));

    return NextResponse.json({ locations: mappedLocations, properties: [...propertyMap.values()], serviceLevels, documents }, {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (error) {
    console.error('[GET /api/facility/context] failed', error);
    return NextResponse.json({ error: 'Facility information is temporarily unavailable' }, { status: 503 });
  }
}
