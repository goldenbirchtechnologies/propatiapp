import { alertData } from '@/i18n/alert-data';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { money } from '@/lib/tenant-payments';

const schema = z.object({
  proposal: z.string().trim().min(20, 'Describe your proposed dates and amounts.').max(2000),
});
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await withAuth(request, ['tenant']);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    const { proposal } = schema.parse(await request.json());
    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM invoices WHERE id = ${id} FOR UPDATE`;
      const invoice = await tx.invoice.findFirst({
        where: { id, tenantId: auth.user.id, status: { in: ['sent', 'overdue'] } },
      });
      if (!invoice)
        return { error: 'This invoice is not available for a payment-plan request.' };
      const subject = `Payment plan · ${invoice.invoiceNumber}`;
      const previous = await tx.conversation.findFirst({
        where: {
          tenantId: auth.user.id,
          landlordId: invoice.landlordId,
          subject,
          status: 'active',
        },
      });
      if (previous) return { conversationId: previous.id, existing: true };
      const content = `Payment-plan request for ${invoice.invoiceNumber} (${money(Math.round(Number(invoice.amount) * 100), invoice.currency)}).\n\n${proposal}\n\nThis is a request for review; the invoice remains due until a plan is agreed.`;
      const conversation = await tx.conversation.create({
        data: {
          tenantId: auth.user.id,
          landlordId: invoice.landlordId,
          listingId: invoice.listingId,
          participants: [
            { userId: auth.user.id, role: 'tenant' },
            { userId: invoice.landlordId, role: 'landlord' },
          ],
          subject,
          lastMessage: content,
          lastMessageAt: new Date(),
          unreadCounts: { [invoice.landlordId]: 1 },
          messages: { create: { senderId: auth.user.id, content } },
        },
      });
      await tx.notification.create({
        data: {
          userId: invoice.landlordId,
          type: 'payment',
          title: 'Payment-plan request',
          body: `${auth.user.fullName} requested a payment plan for invoice ${invoice.invoiceNumber}.`,
          data: {
            alert: alertData('plan', { name: auth.user.fullName, reference: invoice.invoiceNumber }),
            conversationId: conversation.id,
            invoiceId: id,
            actionUrl: `/dashboard/landlord/messages?conversationId=${conversation.id}`,
          },
        },
      });
      return { conversationId: conversation.id, existing: false };
    });
    return NextResponse.json(result, { status: 'error' in result ? 404 : 200 });
  } catch (error) {
    if (error instanceof z.ZodError)
      return NextResponse.json({ error: error.issues[0]?.message }, { status: 400 });
    console.error('Payment-plan request failed', error);
    return NextResponse.json(
      { error: 'Your request could not be saved. Please try again.' },
      { status: 500 },
    );
  }
}
