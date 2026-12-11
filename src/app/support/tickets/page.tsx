import { getCurrentUserWithProfile } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import SupportTicketsClient from '@/components/support/SupportTicketsClient';

export const dynamic = 'force-dynamic';

export default async function SupportTicketsPage() {
  const user = await getCurrentUserWithProfile();
  if (!user) return null;
  let tickets: any[] = [];
  try {
    const records = await prisma.supportTicket.findMany({ where: { requesterId: user.id }, orderBy: { updatedAt: 'desc' }, take: 50, include: { assignedTo: { select: { fullName: true } }, relatedListing: { select: { title: true } }, _count: { select: { messages: true, attachments: true } } } });
    tickets = records.map((ticket) => ({ id: ticket.id, reference: ticket.reference, subject: ticket.subject, department: ticket.department, priority: ticket.priority, status: ticket.status, updatedAt: ticket.updatedAt.toISOString(), createdAt: ticket.createdAt.toISOString(), assignedTo: ticket.assignedTo?.fullName ?? null, relatedListing: ticket.relatedListing?.title ?? null, messageCount: ticket._count.messages, attachmentCount: ticket._count.attachments }));
  } catch (error) { console.error('Support tickets page lookup failed:', error); }
  return <SupportTicketsClient initialTickets={tickets} />;
}
