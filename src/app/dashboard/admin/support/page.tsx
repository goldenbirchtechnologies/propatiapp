import { redirect } from 'next/navigation';
import DashboardShell from '@/components/layout/DashboardShell';
import { ADMIN_NAVIGATION } from '@/lib/navigation';
import { getCurrentUserWithProfile } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import SupportOperationsClient from '@/components/support/SupportOperationsClient';

export const dynamic = 'force-dynamic';

export default async function AdminSupportPage() {
  const user = await getCurrentUserWithProfile();
  if (!user || user.role !== 'admin') redirect('/dashboard');
  const tickets = await prisma.supportTicket.findMany({ orderBy: { updatedAt: 'desc' }, take: 100, include: { requester: { select: { fullName: true, email: true, role: true } }, assignedTo: { select: { fullName: true } }, _count: { select: { messages: true, attachments: true } } } });
  const data = tickets.map((ticket) => ({ id: ticket.id, reference: ticket.reference, subject: ticket.subject, department: ticket.department, priority: ticket.priority, status: ticket.status, requester: ticket.requester, assignedTo: ticket.assignedTo?.fullName ?? null, updatedAt: ticket.updatedAt.toISOString(), messageCount: ticket._count.messages }));
  return <DashboardShell navigation={ADMIN_NAVIGATION} userRole={user.role} userName={user.fullName} userAvatar={user.avatarUrl || undefined}><SupportOperationsClient initialTickets={data} /></DashboardShell>;
}
