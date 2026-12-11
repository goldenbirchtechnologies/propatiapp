import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { ScreeningCallStatus } from '@prisma/client';
import { z } from 'zod';

const patchSchema = z.object({
  status: z.nativeEnum(ScreeningCallStatus).optional(),
  notes: z.string().max(5000).nullable().optional(),
  scheduledAt: z.string().datetime().optional(),
  meetingMethod: z.string().max(80).optional(),
  meetingLink: z.string().url().nullable().optional(),
});

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const call = await prisma.screeningCall.findUnique({
      where: { id: id },
      include: {
        listing: { select: { id: true, title: true, address: true } },
        landlord: { select: { id: true, fullName: true, email: true, phone: true } },
        tenant: { select: { id: true, fullName: true, email: true, phone: true } },
      },
    });

    if (!call) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    if (user.role !== 'admin' && call.landlordId !== user.id && call.tenantId !== user.id) {
      return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    }

    return NextResponse.json({ success: true, data: call });
  } catch (error) {
    console.error('screening-calls/[id] GET error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const existing = await prisma.screeningCall.findUnique({
      where: { id: id },
      select: { id: true, landlordId: true, tenantId: true, status: true },
    });

    if (!existing) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    if (user.role !== 'admin' && existing.landlordId !== user.id && existing.tenantId !== user.id) {
      return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    }

    const parsed = patchSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten().fieldErrors }, { status: 400 });
    if (parsed.data.status && user.role === 'tenant' && !['scheduled', 'cancelled', 'rescheduled'].includes(parsed.data.status)) {
      return NextResponse.json({ error: 'Tenants can only confirm, reschedule or cancel their appointment.' }, { status: 403 });
    }
    const patch = {
      ...(parsed.data.status ? { status: parsed.data.status } : {}),
      ...(parsed.data.notes !== undefined ? { notes: parsed.data.notes } : {}),
      ...(parsed.data.scheduledAt ? { scheduledAt: new Date(parsed.data.scheduledAt) } : {}),
      ...(parsed.data.meetingMethod !== undefined ? { meetingMethod: parsed.data.meetingMethod } : {}),
      ...(parsed.data.meetingLink !== undefined ? { meetingLink: parsed.data.meetingLink } : {}),
    };

    const updated = await prisma.screeningCall.update({
      where: { id: id },
      data: patch,
      include: {
        listing: { select: { id: true, title: true, address: true } },
        landlord: { select: { id: true, fullName: true } },
        tenant: { select: { id: true, fullName: true } },
      },
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    console.error('screening-calls/[id] PATCH error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const authResult = await withAuth(request, ['admin']);
  if (authResult instanceof NextResponse) return authResult;

  try {
    const existing = await prisma.screeningCall.findUnique({ where: { id: id }, select: { id: true } });
    if (!existing) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    await prisma.screeningCall.delete({ where: { id: id } });
    return NextResponse.json({ success: true, data: null });
  } catch (error) {
    console.error('screening-calls/[id] DELETE error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
