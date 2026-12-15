import {requirePlan} from '@/lib/entitlements'
import { quotaError } from '@/lib/plans';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createHash } from 'crypto';
import { withAuth } from '@/lib/api-auth';
import { getOrgPropertyAccess } from '@/lib/org-property-access';
import { prisma } from '@/lib/prisma';

const rowSchema = z.object({
  name: z.string().trim().max(120).optional().default(''),
  city: z.string().trim().max(100).optional().default(''),
  state: z.string().trim().max(80).optional().default(''),
  streetAddress: z.string().trim().max(240).optional().default(''),
  category: z.string().trim().max(80).optional().default(''),
  floors: z.string().trim().max(20).optional().default(''),
  expectedUnits: z.string().trim().max(20).optional().default(''),
  buildingReference: z.string().trim().max(60).optional().default(''),
  unitNumber: z.string().trim().max(40).optional().default(''),
  type: z.string().trim().max(80).optional().default(''),
  floor: z.string().trim().max(20).optional().default(''),
  bedrooms: z.string().trim().max(20).optional().default(''),
  bathrooms: z.string().trim().max(20).optional().default(''),
  rent: z.string().trim().max(30).optional().default(''),
});
const schema = z.object({ kind: z.enum(['buildings', 'units']), rows: z.array(rowSchema).min(1).max(500), commit: z.boolean().default(false), reviewId: z.string().optional(), fileName: z.string().max(255).optional() });
const propertyTypes = ['apartment', 'house', 'duplex', 'land', 'office', 'shop', 'warehouse'] as const;
const additionalUnitTypes = ['flat', 'self-contained', 'room', 'shortlet'];
const categories = ['residential', 'commercial', 'mixed_use', 'industrial', 'hospitality', 'other'];

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await withAuth(request, ['estate_manager', 'admin']);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const access = await getOrgPropertyAccess(auth.user, id, 'manage');
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
    if(auth.user.role!=='admin'){const denied=await requirePlan(access.org.ownerId,'ESTATE_STARTER');if(denied)return denied}
  try {
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: 'Invalid import data. Use at most 500 rows and check field lengths.' }, { status: 400 });
    const { kind, rows, commit, fileName, reviewId } = parsed.data;
    const fingerprint = createHash('sha256').update(JSON.stringify({ kind, rows })).digest('hex');
    const buildings = await prisma.building.findMany({ where: { organizationId: id, isArchived: false }, select: { id: true, name: true, reference: true, city: true, streetAddress: true, estateListingId: true } });
    const existingUnits = kind === 'units' ? await prisma.unit.findMany({ where: { organizationId: id, buildingId: { in: buildings.map((b) => b.id) } }, select: { buildingId: true, unitNumber: true } }) : [];
    const buildingByReference = new Map(buildings.map((b) => [b.reference.toLowerCase(), b]));
    const existingUnitKeys = new Set(existingUnits.map((u) => `${u.buildingId}:${u.unitNumber.trim().toLowerCase()}`));
    const seen = new Set<string>();
    const errors = rows.map((row, index) => {
      const issues: string[] = [];
      if (kind === 'buildings') {
        if (row.name.length < 2) issues.push('Building name must contain at least two characters.');
        if (row.category && !categories.includes(row.category.toLowerCase())) issues.push('Invalid property type.');
        for (const [field, max] of [['floors', 200], ['expectedUnits', 100000]] as const) {
          if (row[field] && (!Number.isInteger(Number(row[field])) || Number(row[field]) < 0 || Number(row[field]) > max)) issues.push(`${field} must be a whole number from 0 to ${max}.`);
        }
        const key = `${row.name.toLowerCase()}|${row.city.toLowerCase()}`;
        if (seen.has(key) || buildings.some((b) => b.name.toLowerCase() === row.name.toLowerCase() && (b.city || '').toLowerCase() === row.city.toLowerCase())) issues.push('A building with this name and city already exists in the file or portfolio.');
        seen.add(key);
      } else {
        const building = buildingByReference.get(row.buildingReference.toLowerCase());
        if (!building) issues.push('Building reference was not found in this organisation.');
        if (!row.unitNumber) issues.push('Unit number is required.');
        if (row.type && !propertyTypes.includes(row.type.toLowerCase() as typeof propertyTypes[number]) && !additionalUnitTypes.includes(row.type.toLowerCase())) issues.push('Invalid unit type.');
        for (const [field, min, max] of [['floor', -10, 200], ['bedrooms', 0, 50], ['bathrooms', 0, 50]] as const) {
          if (row[field] && (!Number.isInteger(Number(row[field])) || Number(row[field]) < min || Number(row[field]) > max)) issues.push(`${field} must be a whole number from ${min} to ${max}.`);
        }
        if (row.rent && (!Number.isFinite(Number(row.rent)) || Number(row.rent) < 0 || Number(row.rent) >= 100000000)) issues.push('Rent must be a non-negative amount below 100,000,000.');
        const key = `${building?.id}:${row.unitNumber.toLowerCase()}`;
        if (seen.has(key) || existingUnitKeys.has(key)) issues.push('Unit number already exists in this building or file.');
        seen.add(key);
      }
      return { row: index + 2, messages: issues };
    });
    if (kind === 'units' && access.org.maxUnits > 0) {
      const count = await prisma.unit.count({ where: { organizationId: id } });
      if (count + rows.length > access.org.maxUnits) return NextResponse.json({ error: `Import exceeds the plan limit of ${access.org.maxUnits} units.` }, { status: 400 });
    }
    const invalid = errors.some((row) => row.messages.length);
    if (invalid) return NextResponse.json({ valid: false, errors, created: 0 });
    if (!commit) {
      const review = await prisma.propertyImport.create({ data: { organizationId: id, kind, fileName, status: 'reviewed', totalRows: rows.length, createdById: auth.user.id, errors: { fingerprint } } });
      return NextResponse.json({ valid: true, errors, created: 0, reviewId: review.id });
    }
    if (!reviewId) return NextResponse.json({ error: 'Validate and review this file before importing.' }, { status: 400 });
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`estate:${id}`}))::text`;
      const review = await tx.propertyImport.findFirst({ where: { id: reviewId, organizationId: id, createdById: auth.user.id, kind, status: 'reviewed', createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } } });
      if (!review || (review.errors as { fingerprint?: string } | null)?.fingerprint !== fingerprint) throw new Error('Review expired or the file changed. Validate again.');
      const claimed = await tx.propertyImport.updateMany({ where: { id: review.id, status: 'reviewed' }, data: { status: 'processing' } });
      if (claimed.count !== 1) throw new Error('This review has already been imported.');
      if (kind === 'buildings') {
        const current = await tx.building.findMany({ where: { organizationId: id, isArchived: false }, select: { name: true, city: true } });
        if (rows.some((row) => current.some((building) => building.name.toLowerCase() === row.name.toLowerCase() && (building.city || '').toLowerCase() === row.city.toLowerCase()))) throw new Error('Records changed since review. Validate again.');
      } else {
        const currentBuildings = await tx.building.findMany({ where: { organizationId: id, isArchived: false }, select: { id: true } });
        const activeIds = new Set(currentBuildings.map((building) => building.id));
        const currentUnits = await tx.unit.findMany({ where: { organizationId: id }, select: { buildingId: true, unitNumber: true } });
        const currentKeys = new Set(currentUnits.map((unit) => `${unit.buildingId}:${unit.unitNumber.trim().toLowerCase()}`));
        if ((access.org.maxUnits > 0 && currentUnits.length + rows.length > access.org.maxUnits) || rows.some((row) => { const building = buildingByReference.get(row.buildingReference.toLowerCase()); return !building || !activeIds.has(building.id) || currentKeys.has(`${building.id}:${row.unitNumber.toLowerCase()}`); })) throw new Error('Records changed since review. Validate again.');
      }
      for (const row of rows) {
        if (kind === 'buildings') {
          const category = row.category.toLowerCase() || 'residential';
          const created = await tx.building.create({ data: { organizationId: id, createdById: auth.user.id, name: row.name, reference: `BLD-${crypto.randomUUID().toUpperCase()}`, city: row.city || null, state: row.state || null, streetAddress: row.streetAddress || null, category, floors: row.floors ? Number(row.floors) : 0, expectedUnits: row.expectedUnits ? Number(row.expectedUnits) : 0, purpose: category === 'mixed_use' ? 'mixed_use' : category === 'residential' ? 'residential' : 'other' } });
          await tx.buildingActivity.create({ data: { buildingId: created.id, actorId: auth.user.id, action: 'building.imported', summary: `Building ${created.name} was imported.` } });
        } else {
          const building = buildingByReference.get(row.buildingReference.toLowerCase())!;
          const unitCategory = row.type.toLowerCase() || 'apartment';
          const type = (additionalUnitTypes.includes(unitCategory) ? 'apartment' : unitCategory) as typeof propertyTypes[number];
          await tx.unit.create({ data: { organizationId: id, buildingId: building.id, buildingName: building.name, listingId: building.estateListingId, unitNumber: row.unitNumber, type, unitCategory, floor: row.floor ? Number(row.floor) : null, bedrooms: row.bedrooms ? Number(row.bedrooms) : 0, bathrooms: row.bathrooms ? Number(row.bathrooms) : 0, rent: row.rent ? Number(row.rent) : 0, listingType: 'rent' } });
        }
      }
      await tx.propertyImport.update({ where: { id: reviewId }, data: { status: 'completed', createdRows: rows.length, failedRows: 0, completedAt: new Date() } });
    }, { timeout: 60000 });
    return NextResponse.json({ valid: true, errors, created: rows.length });
  } catch (error) {
    const limitResponse = quotaError(error);
    if (limitResponse) return limitResponse;
    console.error('Property import error:', error);
    if (error instanceof Error && /Review expired|already been imported|Records changed since review/.test(error.message)) return NextResponse.json({ error: error.message }, { status: 409 });
    if ((error as { code?: string }).code === 'P2002') return NextResponse.json({ error: 'A record was added since review. Review the file again.' }, { status: 409 });
    return NextResponse.json({ error: 'Could not import records. No changes were saved.' }, { status: 500 });
  }
}
