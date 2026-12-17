import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { requireOrganisationPlan } from '@/lib/entitlements';
import { maintenanceOrgScopes } from '@/lib/facility/org-access';

const contractorSchema = z.object({
  orgId: z.string().min(1),
  businessName: z.string().trim().min(2).max(180),
  contactName: z.string().trim().max(120).nullable().optional(),
  email: z.string().email().max(254).nullable().optional(),
  phone: z.string().trim().max(40).nullable().optional(),
  serviceCategories: z.array(z.string().trim().min(1).max(80)).max(30).default([]),
  serviceAreas: z.array(z.string().trim().min(1).max(100)).max(30).default([]),
  availability: z.string().trim().max(500).nullable().optional(),
  certifications: z.array(z.string().trim().min(1).max(160)).max(30).default([]),
  insuranceExpiresAt: z.string().datetime().nullable().optional(),
  notes: z.string().trim().max(3000).nullable().optional(),
});

export async function GET(request: NextRequest) {
  const auth = await withAuth(request, ['estate_manager']);
  if (auth instanceof NextResponse) return auth;
  try {
    const orgScopes = await maintenanceOrgScopes(auth.user.id, 'view');
    const orgIds = orgScopes.map(({ orgId }) => orgId);
    const organisations = orgIds.length ? await prisma.organisation.findMany({ where: { id: { in: orgIds } }, select: { id: true, ownerId: true } }) : [];
    const canVerify = new Set(organisations.filter(({ ownerId }) => ownerId === auth.user.id).map(({ id }) => id));
    const category = request.nextUrl.searchParams.get('category')?.slice(0, 100);
    const includeInactive = request.nextUrl.searchParams.get('all') === '1';
    const contractors = orgIds.length ? await prisma.maintenanceContractor.findMany({
      where: {
        orgId: { in: orgIds }, ...(includeInactive ? {} : { active: true }),
        ...(category ? { OR: [{ serviceCategories: { isEmpty: true } }, { serviceCategories: { has: category } }] } : {}),
      },
      select: { id: true, orgId: true, businessName: true, contactName: true, email: true, phone: true, serviceCategories: true, serviceAreas: true, availability: true, certifications: true, insuranceExpiresAt: true, verifiedAt: true, active: true, createdAt: true },
      orderBy: [{ verifiedAt: 'desc' }, { businessName: 'asc' }],
    }) : [];
    return NextResponse.json({ success: true, data: contractors.map((item) => ({ ...item, canVerify: canVerify.has(item.orgId) })) }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('[GET maintenance contractors] failed', error);
    return NextResponse.json({ error: 'Contractors are temporarily unavailable' }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  const auth = await withAuth(request, ['estate_manager']);
  if (auth instanceof NextResponse) return auth;
  try {
    const body = contractorSchema.parse(await request.json());
    const scopes = await maintenanceOrgScopes(auth.user.id, 'create');
    if (!scopes.some(({ orgId }) => orgId === body.orgId)) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    const denied = await requireOrganisationPlan(body.orgId, 'ESTATE_STARTER');
    if (denied) return denied;
    const contractor = await prisma.maintenanceContractor.create({
      data: {
        orgId: body.orgId, businessName: body.businessName, contactName: body.contactName ?? null,
        email: body.email ?? null, phone: body.phone ?? null, serviceCategories: body.serviceCategories,
        serviceAreas: body.serviceAreas, availability: body.availability ?? null, certifications: body.certifications,
        insuranceExpiresAt: body.insuranceExpiresAt ? new Date(body.insuranceExpiresAt) : null,
        notes: body.notes ?? null, createdById: auth.user.id,
      },
      select: { id: true, orgId: true, businessName: true, contactName: true, email: true, phone: true, serviceCategories: true, serviceAreas: true, availability: true, certifications: true, insuranceExpiresAt: true, verifiedAt: true, active: true, createdAt: true },
    });
    return NextResponse.json({ success: true, data: contractor }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Validation error', details: error.flatten() }, { status: 400 });
    console.error('[POST maintenance contractor] failed', error);
    return NextResponse.json({ error: 'Contractor could not be saved' }, { status: 503 });
  }
}
