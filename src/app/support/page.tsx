import { getCurrentUserWithProfile } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { getTranslations } from 'next-intl/server';
import { localFaqs, searchGuides } from '@/i18n/guides';
import SupportCenter from '@/components/support/SupportCenter';

export const dynamic = 'force-dynamic';

export default async function SupportPage() {
  const user = await getCurrentUserWithProfile();
  if (!user) return null;

  let tickets: Array<{
    id: string;
    reference: string;
    subject: string;
    department: string;
    priority: string;
    status: string;
    updatedAt: string;
    assignedTo: string | null;
  }> = [];
  try {
    const records = await prisma.supportTicket.findMany({
      where: { requesterId: user.id },
      orderBy: { updatedAt: 'desc' },
      take: 5,
      include: { assignedTo: { select: { fullName: true } } },
    });
    tickets = records.map((ticket) => ({
      ...ticket,
      updatedAt: ticket.updatedAt.toISOString(),
      assignedTo: ticket.assignedTo?.fullName ?? null,
    }));
  } catch (error) {
    console.error('Support home activity lookup failed:', error);
  }

  const copyText = await getTranslations();
  const visibleArticles = searchGuides(copyText, user.role).map(({ content, roles, ...summary }) => summary);
  return (
    <SupportCenter tickets={tickets} articles={visibleArticles} faqs={localFaqs(copyText).slice(0, 5)} />
  );
}
