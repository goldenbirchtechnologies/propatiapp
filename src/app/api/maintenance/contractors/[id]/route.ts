import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { requirePlan } from '@/lib/entitlements';
import { prisma } from '@/lib/prisma';
import { orgMaintenanceListingScope } from '@/lib/facility/org-access';

const updateSchema = z.object({
  businessName: z.string().trim().min(2).max(180).optional(),
  contactName: z.string().trim().max(120).nullable().optional(),
  email: z.string().email().max(254).nullable().optional(),
  phone: z.string().trim().max(40).nullable().optional(),
  serviceCategories: z.array(z.string().trim().min(1).max(80)).max(30).optional(),
  serviceAreas: z.array(z.string().trim().min(1).max(100)).max(30).optional(),
  availability: z.string().trim().max(500).nullable().optional(),
  certifications: z.array(z.string().trim().min(1).max(160)).max(30).optional(),
  insuranceExpiresAt: z.string().datetime().nullable().optional(),
  notes: z.string().trim().max(3000).nullable().optional(),
  active: z.boolean().optional(),
  verified: z.boolean().optional(),
}).refine((body) => Object.keys(body).length > 0, { message: 'No changes provided' });

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await withAuth(request, ['estate_manager', 'landlord']);
  if (auth instanceof NextResponse) return auth;
  if (auth.user.role === 'estate_manager') {
    const denied = await requirePlan(auth.user.id, 'ESTATE_STARTER');
    if (denied) return denied;
  }
  const { id } = await params;
  try {
    const body = updateSchema.parse(await request.json());
    const current = await prisma.maintenanceContractor.findUnique({ where: { id }, select: { id: true, orgId: true } });
    if (!current) return NextResponse.json({ error: 'Contractor not found' }, { status: 404 });
    const scope = await orgMaintenanceListingScope(auth.user.id, current.orgId, 'create');
    if (!scope) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    if (body.verified !== undefined) {
      const org = await prisma.organisation.findUnique({ where: { id: current.orgId }, select: { ownerId: true } });
      if (!org || org.ownerId !== auth.user.id) return NextResponse.json({ error: 'Only an organisation owner can verify a contractor' }, { status: 403 });
    }
    const data = {
      ...(body.businessName !== undefined ? { businessName: body.businessName } : {}),
      ...(body.contactName !== undefined ? { contactName: body.contactName } : {}),
      ...(body.email !== undefined ? { email: body.email } : {}),
      ...(body.phone !== undefined ? { phone: body.phone } : {}),
      ...(body.serviceCategories !== undefined ? { serviceCategories: body.serviceCategories } : {}),
      ...(body.serviceAreas !== undefined ? { serviceAreas: body.serviceAreas } : {}),
      ...(body.availability !== undefined ? { availability: body.availability } : {}),
      ...(body.certifications !== undefined ? { certifications: body.certifications } : {}),
      ...(body.insuranceExpiresAt !== undefined ? { insuranceExpiresAt: body.insuranceExpiresAt ? new Date(body.insuranceExpiresAt) : null } : {}),
      ...(body.notes !== undefined ? { notes: body.notes } : {}),
      ...(body.active !== undefined ? { active: body.active } : {}),
      ...(body.verified !== undefined ? { verifiedAt: body.verified ? new Date() : null } : {}),
    };
    const contractor = await prisma.maintenanceContractor.update({ where: { id }, data, select: { id: true, orgId: true, businessName: true, contactName: true, email: true, phone: true, serviceCategories: true, serviceAreas: true, availability: true, certifications: true, insuranceExpiresAt: true, verifiedAt: true, active: true, createdAt: true } });
    return NextResponse.json({ success: true, data: contractor });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Validation error', details: error.flatten() }, { status: 400 });
    console.error('[PATCH maintenance contractor] failed', error);
    return NextResponse.json({ error: 'Contractor could not be updated' }, { status: 503 });
  }
}
