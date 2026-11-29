import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';

type ScheduleItem = {
  id: string;
  title: string;
  listing: string;
  date: string;
  time: string;
  type: string;
  status: string;
  address: string;
  startAt: string;
  endAt: string;
  client?: string | null;
  leadId?: string | null;
};

function formatTime(value: Date) {
  return value.toLocaleTimeString('en-NG', { hour: '2-digit', minute: '2-digit' });
}

function mapStatus(raw: string): ScheduleItem['status'] {
  const s = raw.toLowerCase();
  if (s === 'completed' || s === 'verified' || s === 'approved') return 'completed';
  if (s === 'cancelled' || s === 'rejected' || s === 'no_show') return 'cancelled';
  return 'upcoming';
}

/**
 * GET /api/dashboard/agent/schedule
 *
 * The signed-in agent's field calendar: physical inspections (Verification
 * layer 4 assigned to this agent) plus screening calls on their listings.
 */
export async function GET(request: NextRequest) {
  const authResult = await withAuth(request, ['agent', 'admin']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const [inspections, screenings, viewings] = await Promise.all([
      prisma.verification.findMany({
        where: { l4AgentId: user.id, l4ScheduledAt: { not: null } },
        orderBy: { l4ScheduledAt: 'asc' },
        take: 50,
        select: {
          id: true,
          l4ScheduledAt: true,
          l4Status: true,
          listing: { select: { title: true, address: true, area: true, state: true } },
        },
      }),
      prisma.screeningCall.findMany({
        where: { listing: { agentId: user.id } },
        orderBy: { scheduledAt: 'asc' },
        take: 50,
        select: {
          id: true,
          scheduledAt: true,
          status: true,
          listing: { select: { title: true, address: true, area: true, state: true } },
        },
      }),
      prisma.agentViewing.findMany({
        where: { agentId: user.id },
        orderBy: { startAt: 'asc' },
        take: 200,
        select: {
          id: true,
          title: true,
          appointmentType: true,
          startAt: true,
          endAt: true,
          status: true,
          meetingType: true,
          meetingLocation: true,
          meetingUrl: true,
          notes: true,
          outcome: true,
          createdAt: true,
          updatedAt: true,
          lead: { select: { id: true, name: true, email: true, phone: true } },
          listing: { select: { title: true, address: true, area: true, state: true } },
        },
      }),
    ]);

    const items: ScheduleItem[] = [
      ...inspections.map((v) => {
        const when = v.l4ScheduledAt as Date;
        return {
          id: `insp-${v.id}`,
          title: 'Property Inspection',
          listing: v.listing?.title ?? 'Property',
          date: when.toISOString().slice(0, 10),
          time: formatTime(when),
          type: 'inspection' as const,
          status: mapStatus(v.l4Status),
          address: [v.listing?.address, v.listing?.area, v.listing?.state].filter(Boolean).join(', '),
          startAt: when.toISOString(), endAt: new Date(when.getTime() + 60 * 60 * 1000).toISOString(),
        };
      }),
      ...screenings.map((s) => ({
        id: `scr-${s.id}`,
        title: 'Tenant Screening Call',
        listing: s.listing?.title ?? 'Property',
        date: s.scheduledAt.toISOString().slice(0, 10),
        time: formatTime(s.scheduledAt),
        type: 'meeting' as const,
        status: mapStatus(s.status),
        address: [s.listing?.address, s.listing?.area, s.listing?.state].filter(Boolean).join(', '),
        startAt: s.scheduledAt.toISOString(), endAt: new Date(s.scheduledAt.getTime() + 30 * 60 * 1000).toISOString(),
      })),
      ...viewings.map((v) => ({
        id: `viewing-${v.id}`,
        title: v.title || ({ inspection: 'Property inspection', tenant_viewing: 'Tenant viewing', buyer_viewing: 'Buyer viewing', landlord_meeting: 'Landlord meeting', follow_up: 'Follow-up', virtual_viewing: 'Virtual viewing' } as Record<string, string>)[v.appointmentType] || 'Appointment',
        listing: v.listing?.title ?? 'Property',
        date: v.startAt.toISOString().slice(0, 10),
        time: formatTime(v.startAt),
        type: v.appointmentType,
        status: v.status,
        address: [v.listing?.address, v.listing?.area, v.listing?.state].filter(Boolean).join(', '),
        startAt: v.startAt.toISOString(), endAt: v.endAt.toISOString(), client: v.lead?.name ?? null, leadId: v.lead?.id ?? null,
        meetingType: v.meetingType, meetingLocation: v.meetingLocation, meetingUrl: v.meetingUrl, notes: v.notes, outcome: v.outcome,
      })),
    ].sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));

    const now = new Date();
    const startOfWeek = new Date(now); startOfWeek.setDate(now.getDate() - ((now.getDay() + 6) % 7)); startOfWeek.setHours(0, 0, 0, 0);
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    return NextResponse.json({ success: true, data: items, stats: { today: items.filter((item) => item.date === now.toISOString().slice(0, 10)).length, week: items.filter((item) => new Date(item.startAt) >= startOfWeek && new Date(item.startAt) < new Date(startOfWeek.getTime() + 7 * 86400000)).length, pending: items.filter((item) => ['pending_confirmation', 'scheduled'].includes(item.status)).length, completed: items.filter((item) => item.status === 'completed' && new Date(item.startAt) >= startOfMonth).length } });
  } catch (error) {
    console.error('Agent schedule GET error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
