import { notFound, redirect } from 'next/navigation';
import { getCurrentUserWithProfile } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import SupportTicketDetailClient from '@/components/support/SupportTicketDetailClient';

export const dynamic = 'force-dynamic';

export default async function SupportTicketDetailPage({ params }: { params: Promise<{ ticketId: string }> }) {
  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  const { ticketId } = await params;
  const record = await prisma.supportTicket.findUnique({
    where: { id: ticketId },
    include: {
      requester: { select: { id: true, fullName: true, role: true } },
      assignedTo: { select: { id: true, fullName: true } },
      relatedListing: { select: { id: true, title: true, address: true } },
      relatedProperty: { select: { id: true, name: true, address: true } },
      relatedAgreement: { select: { id: true, type: true, status: true } },
      relatedTransaction: { select: { id: true, reference: true, status: true, amount: true, currency: true } },
      relatedBooking: { select: { id: true, status: true, checkIn: true, checkOut: true } },
      relatedMaintenanceTicket: { select: { id: true, reference: true, title: true, status: true } },
      messages: {
        where: user.role === 'admin' ? {} : { internal: false },
        orderBy: { createdAt: 'asc' },
        include: { author: { select: { id: true, fullName: true, role: true } }, attachments: true },
      },
      attachments: true,
      activities: {
        orderBy: { createdAt: 'asc' },
        include: { actor: { select: { id: true, fullName: true } } },
      },
    },
  });
  if (!record) notFound();
  if (user.role !== 'admin' && record.requesterId !== user.id && record.assignedToId !== user.id) redirect('/support/tickets');
  const ticket = JSON.parse(JSON.stringify(record, (_, value) => typeof value === 'bigint' ? value.toString() : value));
  return <SupportTicketDetailClient ticket={ticket} isAdmin={user.role === 'admin'} currentUserId={user.id} />;
}
