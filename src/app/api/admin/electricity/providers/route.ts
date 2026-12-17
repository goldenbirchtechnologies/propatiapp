import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { ensureRemitaElectricityProvider } from '@/lib/electricity/service';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const auth = await withAuth(request, ['admin']);
  if (auth instanceof NextResponse) return auth;

  await ensureRemitaElectricityProvider();
  const providers = await prisma.electricityProvider.findMany({
    orderBy: { name: 'asc' },
    select: {
      id: true,
      code: true,
      name: true,
      status: true,
      environment: true,
      integrationNotes: true,
      lastHealthcheckAt: true,
      lastSuccessfulCallAt: true,
      capabilities: { orderBy: { capability: 'asc' } },
    },
  });
  const catalog = providers.some(({ code }) => code.toLowerCase() === 'arotob')
    ? []
    : [{
        id: null,
        code: 'arotob',
        name: 'Arotob',
        status: 'disconnected' as const,
        environment: 'unconfigured',
        integrationNotes: 'Awaiting the authorised API/HES contract, supported meter list, and server-side credentials.',
        lastHealthcheckAt: null,
        lastSuccessfulCallAt: null,
        capabilities: [],
      }];

  return NextResponse.json({ success: true, data: [...providers, ...catalog] });
}

const createSchema = z.object({
  code: z.string().trim().min(2).max(40).regex(/^[a-z0-9_-]+$/i),
  name: z.string().trim().min(2).max(100),
  integrationNotes: z.string().trim().max(2000).optional(),
});

export async function POST(request: NextRequest) {
  const auth = await withAuth(request, ['admin']);
  if (auth instanceof NextResponse) return auth;

  let input: z.infer<typeof createSchema>;
  try {
    input = createSchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: 'Enter a valid provider code and name' }, { status: 400 });
  }

  try {
    const provider = await prisma.$transaction(async (tx) => {
      const created = await tx.electricityProvider.create({
        data: {
          code: input.code.toLowerCase(),
          name: input.name,
          status: 'disconnected',
          environment: 'unconfigured',
          integrationNotes: input.integrationNotes || null,
        },
        select: { id: true, code: true, name: true, status: true, environment: true },
      });
      await tx.electricityAuditLog.create({
        data: {
          actorId: auth.user.id,
          action: 'provider_registered',
          targetType: 'electricity_provider',
          targetId: created.id,
          details: { code: created.code, status: 'disconnected' },
        },
      });
      return created;
    });
    return NextResponse.json({ success: true, data: provider }, { status: 201 });
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') {
      return NextResponse.json({ error: 'A provider with this code already exists' }, { status: 409 });
    }
    console.error('Electricity provider registration failed:', error);
    return NextResponse.json({ error: 'Unable to save provider configuration' }, { status: 500 });
  }
}
