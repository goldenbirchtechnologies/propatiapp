import { requirePlan } from '@/lib/entitlements';
import { ElectricityAssignmentKind, Prisma } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { getElectricityLocationOptions, getElectricityMeterScope, resolveElectricityLocation } from '@/lib/electricity/access';
import { getElectricityProviderAdapter } from '@/lib/electricity/providers/registry';
import { prisma } from '@/lib/prisma';
import { ensureRemitaElectricityProvider } from '@/lib/electricity/service';

export const dynamic = 'force-dynamic';

const meterSelect = {
  id: true,
  meterNumber: true,
  serialNumber: true,
  brand: true,
  model: true,
  meterType: true,
  disco: true,
  assignmentKind: true,
  purpose: true,
  isShared: true,
  registrationStatus: true,
  verificationStatus: true,
  monitoringStatus: true,
  connectivityStatus: true,
  registeredAt: true,
  lastSuccessfulReading: true,
  lastCommunicationAt: true,
  property: { select: { id: true, name: true } },
  listing: { select: { id: true, title: true, address: true } },
  building: { select: { id: true, name: true } },
  unit: { select: { id: true, unitNumber: true, buildingName: true } },
  vendingProvider: { select: { id: true, name: true, code: true, status: true } },
  monitoringProvider: { select: { id: true, name: true, code: true, status: true } },
  readings: true,
} satisfies Prisma.ElectricityMeterSelect;

export async function GET(request: NextRequest) {
  const auth = await withAuth(request, ['tenant', 'landlord', 'agent', 'estate_manager', 'admin']);
  if (auth instanceof NextResponse) return auth;
  const { user } = auth;

  if (user.role === 'estate_manager') {
    const denied = await requirePlan(user.id, 'ESTATE_GROWTH');
    if (denied) return denied;
  }

  try {
    await ensureRemitaElectricityProvider();
    const where = await getElectricityMeterScope(user.id, user.role);
    const canSeeReadings = user.role === 'tenant' || user.role === 'admin';
    const requestWhere: Prisma.ElectricityMeterRequestWhereInput = user.role === 'admin'
      ? { status: 'pending' }
      : user.role === 'tenant' || user.role === 'agent'
        ? { requestedById: user.id }
        : {
            status: 'pending',
            OR: [
              { unit: { is: { organization: { is: { ownerId: user.id } } } } },
              { unit: { is: { listing: { is: { ownerId: user.id } } } } },
              {
                unit: {
                  is: {
                    listing: {
                      is: {
                        orgListings: { some: { org: { is: { ownerId: user.id } } } },
                      },
                    },
                  },
                },
              },
            ],
          };
    const [meters, meterCount, verifiedCount, monitoredCount, attentionCount, transactions, requests, locations, providers] = await Promise.all([
      prisma.electricityMeter.findMany({
        where,
        orderBy: [{ updatedAt: 'desc' }],
        take: 200,
        select: {
          ...meterSelect,
          readings: canSeeReadings ? { orderBy: { readingAt: 'desc' }, take: 1, select: { value: true, unit: true, readingType: true, quality: true, source: true, readingAt: true, receivedAt: true } } : false,
        },
      }),
      prisma.electricityMeter.count({ where }),
      prisma.electricityMeter.count({ where: { AND: [where, { verificationStatus: 'verified' }] } }),
      prisma.electricityMeter.count({ where: { AND: [where, { monitoringStatus: 'active' }] } }),
      prisma.electricityMeter.count({ where: { AND: [where, { OR: [{ verificationStatus: 'failed' }, { connectivityStatus: 'offline' }] }] } }),
      prisma.electricityTransaction.findMany({
        where: user.role === 'admin' ? {} : { purchaserId: user.id },
        orderBy: { createdAt: 'desc' },
        take: 50,
        select: {
          id: true,
          reference: true,
          meter: { select: { meterNumber: true } },
          amount: true,
          fees: true,
          currency: true,
          unitsPurchased: true,
          paymentStatus: true,
          vendingStatus: true,
          tokenDeliveryStatus: true,
          paymentReference: true,
          providerReference: true,
          createdAt: true,
        },
      }),
      prisma.electricityMeterRequest.findMany({
        where: requestWhere,
        orderBy: { createdAt: 'desc' },
        take: 50,
        select: { id: true, meterNumber: true, disco: true, reason: true, status: true, unitId: true, createdAt: true, requestedBy: { select: { fullName: true } } },
      }),
      getElectricityLocationOptions(user.id, user.role),
      prisma.electricityProvider.findMany({ select: { id: true, code: true, status: true, capabilities: { where: { enabled: true }, select: { capability: true } } } }),
    ]);

    const capabilityIsReady = (providerCode: string, capability: string) => {
      const provider = providers.find((entry) => entry.code.toLowerCase() === providerCode.toLowerCase());
      return Boolean(provider?.status === 'connected' && provider.capabilities.some((entry) => entry.capability === capability) && getElectricityProviderAdapter(providerCode));
    };
    const data = meters.map((meter) => {
      const { readings: latestReadings, ...rest } = meter;
      const reading = Array.isArray(latestReadings) ? latestReadings[0] : undefined;
      return {
        ...rest,
        latestReading: reading ? { ...reading, value: Number(reading.value) } : null,
        vendingAvailable: meter.vendingProvider ? capabilityIsReady(meter.vendingProvider.code, 'prepaid_vending') : false,
        monitoringAvailable: meter.monitoringProvider ? capabilityIsReady(meter.monitoringProvider.code, 'remaining_balance') : false,
      };
    });

    return NextResponse.json({
      success: true,
      data: {
        meters: data,
        transactions,
        requests,
        locations,
        summary: { meterCount, verifiedCount, monitoredCount, attentionCount },
        services: {
          vendingAvailable: providers.some((provider) => provider.code && capabilityIsReady(provider.code, 'prepaid_vending')),
          monitoringAvailable: providers.some((provider) => provider.code && capabilityIsReady(provider.code, 'remaining_balance')),
        },
        limited: meterCount > meters.length,
      },
    });
  } catch (error) {
    console.error('Electricity overview failed:', error);
    return NextResponse.json({ error: 'Unable to load electricity information' }, { status: 500 });
  }
}

const meterInputSchema = z.object({
  meterNumber: z.string().trim().min(4).max(40),
  serialNumber: z.string().trim().max(80).optional().or(z.literal('')),
  brand: z.string().trim().max(80).optional().or(z.literal('')),
  model: z.string().trim().max(80).optional().or(z.literal('')),
  meterType: z.enum(['prepaid', 'postpaid', 'unknown']).default('unknown'),
  disco: z.string().trim().max(80).optional().or(z.literal('')),
  purpose: z.string().trim().max(120).optional().or(z.literal('')),
  isShared: z.boolean().default(false),
  requestOnly: z.boolean().default(false),
  location: z.object({
    propertyId: z.string().optional(),
    listingId: z.string().optional(),
    buildingId: z.string().optional(),
    unitId: z.string().optional(),
  }).optional(),
  reason: z.string().trim().max(500).optional(),
});

export async function POST(request: NextRequest) {
  const auth = await withAuth(request, ['tenant', 'landlord', 'agent', 'estate_manager', 'admin']);
  if (auth instanceof NextResponse) return auth;
  const { user } = auth;

  let body: z.infer<typeof meterInputSchema>;
  try {
    body = meterInputSchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: 'Enter valid meter details and a permitted property location' }, { status: 400 });
  }

  const meterNumber = body.meterNumber.toUpperCase();
  const disco = body.disco ? body.disco.toUpperCase() : null;

  if (user.role === 'tenant' || user.role === 'agent' || body.requestOnly) {
    if (user.role !== 'tenant' && user.role !== 'agent') {
      return NextResponse.json({ error: 'Meter requests are for tenants and assigned agents' }, { status: 403 });
    }

    let unitId: string | null = null;
    if (user.role === 'tenant') {
      if (!body.location?.unitId) {
        return NextResponse.json({ error: 'Select your currently assigned unit' }, { status: 400 });
      }
      const location = await resolveElectricityLocation(user.id, 'tenant', body.location, false);
      if (!location?.unitId || location.occupantId !== user.id) {
        return NextResponse.json({ error: 'You do not have an active tenancy for that unit' }, { status: 403 });
      }
      unitId = location.unitId;
    } else {
      if (!body.location) return NextResponse.json({ error: 'Select an assigned property for this request' }, { status: 400 });
      const location = await resolveElectricityLocation(user.id, 'agent', body.location, false);
      if (!location || !location.unitId || !location.listingId || !(await isAgentElectricityManager(user.id, location.listingId))) {
        return NextResponse.json({ error: 'You do not have permission to request a meter record for this property' }, { status: 403 });
      }
      unitId = location.unitId;
    }

    const meterRequest = await prisma.electricityMeterRequest.create({
      data: {
        requestedById: user.id,
        unitId,
        meterNumber,
        disco,
        reason: body.reason || null,
      },
      select: { id: true, meterNumber: true, status: true, createdAt: true },
    });
    return NextResponse.json({ success: true, data: { request: meterRequest } }, { status: 201 });
  }

  if (!['landlord', 'estate_manager', 'admin'].includes(user.role)) {
    return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
  }
  if (!body.location) return NextResponse.json({ error: 'Choose a property, building, or unit' }, { status: 400 });

  const location = await resolveElectricityLocation(user.id, user.role, body.location, true);
  if (!location) return NextResponse.json({ error: 'Property access could not be verified' }, { status: 403 });

  try {
    if (user.role === 'estate_manager') {
      const unit = location.unitId ? await prisma.unit.findUnique({
        where: {id: location.unitId}, select:{organization:{select:{ownerId:true}}}
      }) : null;
      const denied = await requirePlan(unit?.organization?.ownerId ?? user.id, 'ESTATE_GROWTH');
      if (denied) return denied;
    }
    const duplicate = await prisma.electricityMeter.findFirst({ where: { meterNumber, disco } });
    if (duplicate) return NextResponse.json({ error: 'This meter number is already registered for this DisCo' }, { status: 409 });

    const kind: ElectricityAssignmentKind = body.isShared
      ? (location.kind === 'common_area' ? 'common_area' : 'shared')
      : location.unitId ? 'unit' : location.kind === 'common_area' ? 'common_area' : 'property';
    const now = new Date();
    const meter = await prisma.$transaction(async (tx) => {
      const created = await tx.electricityMeter.create({
        data: {
          meterNumber,
          serialNumber: body.serialNumber || null,
          brand: body.brand || null,
          model: body.model || null,
          meterType: body.meterType,
          disco,
          purpose: body.purpose || null,
          isShared: body.isShared,
          assignmentKind: kind,
          registrationStatus: 'active',
          verificationStatus: 'pending',
          monitoringStatus: 'unavailable',
          registeredAt: now,
          registeredById: user.id,
          updatedById: user.id,
          propertyId: location.propertyId,
          listingId: location.listingId,
          buildingId: location.buildingId,
          unitId: location.unitId,
        },
        select: { id: true, meterNumber: true, registrationStatus: true, verificationStatus: true },
      });
      await tx.electricityMeterAssignment.create({
        data: {
          meterId: created.id,
          propertyId: location.propertyId,
          listingId: location.listingId,
          buildingId: location.buildingId,
          unitId: location.unitId,
          occupantId: location.occupantId,
          assignmentKind: kind,
          assignedById: user.id,
          reason: body.purpose || null,
        },
      });
      await tx.electricityAuditLog.create({
        data: {
          actorId: user.id,
          action: 'meter_registered',
          targetType: 'electricity_meter',
          targetId: created.id,
          details: { registrationStatus: 'active', verificationStatus: 'pending', assignmentKind: kind },
        },
      });
      return created;
    });
    return NextResponse.json({
      success: true,
      data: { meter, notice: 'Meter recorded. Provider verification, vending, and remote monitoring are not connected.' },
    }, { status: 201 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return NextResponse.json({ error: 'This meter number is already registered' }, { status: 409 });
    }
    console.error('Electricity meter registration failed:', error);
    return NextResponse.json({ error: 'Unable to register this meter' }, { status: 500 });
  }
}

async function isAgentElectricityManager(agentId: string, listingId: string) {
  const { hasAgentAccessToListing } = await import('@/lib/agent-access');
  return hasAgentAccessToListing(agentId, listingId, 'manage_units', 'manage_tenancy');
}
