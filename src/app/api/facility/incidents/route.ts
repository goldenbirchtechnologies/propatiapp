import { alertData } from '@/i18n/alert-data';
import { randomBytes } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { findTenantFacilityLocation } from '@/lib/facility/access';

const reportSchema = z.object({
  locationId: z.string().min(1),
  category: z.enum(['fire_smoke', 'gas_leak', 'electrical', 'flooding', 'structural', 'lift_entrapment', 'medical', 'security', 'other']),
  description: z.string().trim().min(20).max(5000),
  occurredAt: z.string().datetime(),
  peopleAffected: z.number().int().min(0).max(10000).nullish(),
  emergencyServicesContacted: z.string().trim().max(500).nullish(),
  additionalInformation: z.string().trim().max(3000).nullish(),
  evidenceIds: z.array(z.string().min(1)).max(5).optional().default([]),
  submissionKey: z.string().uuid().optional(),
});

export async function GET(request: NextRequest) {
  const auth = await withAuth(request, ['tenant']);
  if (auth instanceof NextResponse) return auth;
  try {
    const page = Math.max(1, Math.min(100000, Number(request.nextUrl.searchParams.get('page')) || 1));
    const limit = Math.max(1, Math.min(50, Number(request.nextUrl.searchParams.get('limit')) || 20));
    const [records, total] = await Promise.all([
      prisma.facilityIncident.findMany({
        where: { tenantId: auth.user.id }, orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit, take: limit,
        select: { id: true, reference: true, category: true, locationId: true, occurredAt: true, createdAt: true, status: true },
      }),
      prisma.facilityIncident.count({ where: { tenantId: auth.user.id } }),
    ]);
    return NextResponse.json({ incidents: records.map((incident) => ({
      ...incident, occurredAt: incident.occurredAt.toISOString(), createdAt: incident.createdAt.toISOString(),
    })), pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } }, {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (error) {
    console.error('[GET facility incidents] failed', error);
    return NextResponse.json({ error: 'Incident history is temporarily unavailable' }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  const auth = await withAuth(request, ['tenant']);
  if (auth instanceof NextResponse) return auth;
  try {
    const body = reportSchema.parse(await request.json());
    if (body.submissionKey) {
      const existing = await prisma.facilityIncident.findUnique({ where: { submissionKey: body.submissionKey } });
      if (existing) {
        if (existing.tenantId !== auth.user.id) return NextResponse.json({ error: 'Submission key already used' }, { status: 409 });
        return NextResponse.json({ incident: {
          id: existing.id, reference: existing.reference, category: existing.category,
          locationId: existing.locationId, occurredAt: existing.occurredAt.toISOString(),
          createdAt: existing.createdAt.toISOString(), status: existing.status,
        }, duplicate: true });
      }
    }
    const occurredAt = new Date(body.occurredAt);
    if (occurredAt.getTime() > Date.now() + 5 * 60_000) {
      return NextResponse.json({ error: 'Incident time cannot be in the future' }, { status: 400 });
    }
    const location = await findTenantFacilityLocation(auth.user.id, { locationId: body.locationId });
    if (!location) return NextResponse.json({ error: 'You cannot report an incident for this property or unit' }, { status: 403 });
    const evidenceIds = [...new Set(body.evidenceIds)];
    if (evidenceIds.length !== body.evidenceIds.length) return NextResponse.json({ error: 'Duplicate evidence selected' }, { status: 400 });
    if (evidenceIds.length) {
      const count = await prisma.facilityEvidence.count({ where: {
        id: { in: evidenceIds }, ownerId: auth.user.id, kind: 'incident', ticketId: null, incidentId: null, deletedAt: null,
      } });
      if (count !== evidenceIds.length) return NextResponse.json({ error: 'Evidence is unavailable or belongs to another user' }, { status: 403 });
    }
    const reference = `INC-${new Date().getUTCFullYear()}-${randomBytes(6).toString('hex').toUpperCase()}`;
    const incident = await prisma.$transaction(async (tx) => {
      const saved = await tx.facilityIncident.create({ data: {
        reference, submissionKey: body.submissionKey ?? null, locationId: location.id, tenantId: auth.user.id,
        propertyId: location.propertyId, listingId: location.listingId,
        spaceId: location.spaceId, unitId: location.unitId,
        category: body.category, description: body.description, occurredAt,
        peopleAffected: body.peopleAffected ?? null,
        emergencyServicesContacted: body.emergencyServicesContacted ?? null,
        additionalInformation: body.additionalInformation ?? null,
      } });
      if (evidenceIds.length) {
        const updated = await tx.facilityEvidence.updateMany({
          where: { id: { in: evidenceIds }, ownerId: auth.user.id, kind: 'incident', ticketId: null, incidentId: null, deletedAt: null },
          data: { incidentId: saved.id },
        });
        if (updated.count !== evidenceIds.length) throw new Error('Evidence changed during submission');
      }
      await tx.notification.create({ data: {
        userId: auth.user.id, type: 'maintenance', title: 'Incident report saved',
        body: `${reference} was recorded. Call public emergency services directly if danger continues.`,
        data: { alert: alertData('incident', { reference }), incidentId: saved.id, reference },
      } });
      return saved;
    });
    return NextResponse.json({ incident: {
      id: incident.id, reference: incident.reference, category: incident.category,
      locationId: incident.locationId, occurredAt: incident.occurredAt.toISOString(),
      createdAt: incident.createdAt.toISOString(), status: incident.status,
    } }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Validation error', details: error.flatten() }, { status: 400 });
    console.error('[POST facility incidents] failed', error);
    return NextResponse.json({ error: 'The incident could not be saved. Please try again.' }, { status: 503 });
  }
}
