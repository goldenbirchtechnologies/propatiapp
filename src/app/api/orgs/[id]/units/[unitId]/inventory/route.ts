import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { getOrgPropertyAccess } from '@/lib/org-property-access';
import { prisma } from '@/lib/prisma';

type Context = { params: Promise<{ id: string; unitId: string }> };
const fields = z.object({
  name: z.string().trim().min(2).max(160),
  category: z.enum(['furniture', 'appliance', 'fixture', 'fitting', 'equipment', 'other']),
  quantity: z.number().int().min(1).max(10000),
  condition: z.enum(['not_assessed', 'new', 'good', 'fair', 'poor', 'damaged']),
  serialNumber: z.string().trim().max(120).nullable().optional(),
  acquiredAt: z.string().date().nullable().optional(),
  replacementNotes: z.string().trim().max(1000).nullable().optional(),
});
const update = fields.partial().extend({ itemId: z.string().min(1) });

async function scope(request: NextRequest, context: Context) {
  const auth = await withAuth(request, ['estate_manager', 'admin']);
  if (auth instanceof NextResponse) return auth;
  const { id, unitId } = await context.params;
  const access = await getOrgPropertyAccess(auth.user, id, 'manage');
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  const unit = await prisma.unit.findFirst({ where: { id: unitId, organizationId: id }, select: { id: true, unitNumber: true, buildingId: true } });
  return unit ? { unit, actorId: auth.user.id } : NextResponse.json({ error: 'Unit not found.' }, { status: 404 });
}

export async function POST(request: NextRequest, context: Context) {
  const access = await scope(request, context);
  if (access instanceof NextResponse) return access;
  const parsed = fields.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Check the inventory item details.', details: parsed.error.flatten() }, { status: 400 });
  const { acquiredAt, ...values } = parsed.data;
  const item = await prisma.$transaction(async (tx) => {
    const result = await tx.unitInventoryItem.create({ data: { ...values, unitId: access.unit.id, acquiredAt: acquiredAt ? new Date(acquiredAt) : null } });
    if (access.unit.buildingId) await tx.buildingActivity.create({ data: { buildingId: access.unit.buildingId, actorId: access.actorId, action: 'unit.inventory.added', summary: `${result.name} was added to Unit ${access.unit.unitNumber} inventory.`, metadata: { unitId: access.unit.id, itemId: result.id } } });
    return result;
  });
  return NextResponse.json({ success: true, data: item }, { status: 201 });
}

export async function PATCH(request: NextRequest, context: Context) {
  const access = await scope(request, context);
  if (access instanceof NextResponse) return access;
  const parsed = update.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Check the inventory changes.', details: parsed.error.flatten() }, { status: 400 });
  const { itemId, acquiredAt, ...values } = parsed.data;
  const existing = await prisma.unitInventoryItem.findFirst({ where: { id: itemId, unitId: access.unit.id }, select: { id: true } });
  if (!existing) return NextResponse.json({ error: 'Inventory item not found.' }, { status: 404 });
  const item = await prisma.$transaction(async (tx) => {
    const result = await tx.unitInventoryItem.update({ where: { id: itemId }, data: { ...values, ...(acquiredAt !== undefined ? { acquiredAt: acquiredAt ? new Date(acquiredAt) : null } : {}) } });
    if (access.unit.buildingId) await tx.buildingActivity.create({ data: { buildingId: access.unit.buildingId, actorId: access.actorId, action: 'unit.inventory.updated', summary: `${result.name} inventory details were updated.`, metadata: { unitId: access.unit.id, itemId } } });
    return result;
  });
  return NextResponse.json({ success: true, data: item });
}

export async function DELETE(request: NextRequest, context: Context) {
  const access = await scope(request, context);
  if (access instanceof NextResponse) return access;
  const itemId = request.nextUrl.searchParams.get('itemId');
  if (!itemId) return NextResponse.json({ error: 'Choose an inventory item.' }, { status: 400 });
  const existing = await prisma.unitInventoryItem.findFirst({ where: { id: itemId, unitId: access.unit.id }, select: { id: true, name: true } });
  if (!existing) return NextResponse.json({ error: 'Inventory item not found.' }, { status: 404 });
  await prisma.$transaction(async (tx) => {
    await tx.unitInventoryItem.delete({ where: { id: itemId } });
    if (access.unit.buildingId) await tx.buildingActivity.create({ data: { buildingId: access.unit.buildingId, actorId: access.actorId, action: 'unit.inventory.removed', summary: `${existing.name} was removed from Unit ${access.unit.unitNumber} inventory.`, metadata: { unitId: access.unit.id, itemId } } });
  });
  return NextResponse.json({ success: true });
}
