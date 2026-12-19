import { after } from 'next/server';
import type { PartnerEmail } from '@prisma/client';
import { communication, escape } from '@/i18n/communication';
import { resolveLanguage } from '@/i18n/config';
import { sendQueuedEmail } from '@/lib/email';
import { PORTAL_ORIGIN } from '@/lib/portal-registry';
import { prisma } from '@/lib/prisma';

type Notice = Pick<PartnerEmail, 'reference' | 'status' | 'confirmation'> & {
  request: { email: string; language: string };
};

export async function partnerEmail(event: Notice) {
  const language = resolveLanguage(event.request.language);
  const t = await communication(language);
  const title = event.confirmation ? t('partners.receiptSubject') : t('partners.statusSubject');
  const body = event.confirmation ? t('partners.receiptBody') : t(`partners.${event.status}Body`);
  const status = t(`partners.${event.status}`);
  const reference = t('common.reference') + ' · ' + event.reference;
  const instructions = t('partners.emailTrack');
  const action = t('partners.track');
  const warning = t('partners.emailIgnore');
  const origin = process.env.NEXT_PUBLIC_APP_URL || PORTAL_ORIGIN;
  const link = new URL('/partners/track', origin).href;

  // The submitted name and message are untrusted. Do not forward arbitrary
  // text, links or business details to a guest-supplied email address.
  return {
    to: event.request.email,
    subject: [title, ...(event.confirmation ? [] : [status]), event.reference].join(' · '),
    text: [title, body, status, reference, instructions, link, warning].join('\n\n'),
    html: `<html lang="${language}"><body style="font:16px/1.5 Arial,sans-serif;color:#122f25">
      <div style="max-width:560px;margin:auto;padding:24px">
        <strong style="color:#006c49">PropatiBox</strong>
        <h1 style="font-size:24px">${escape(title)}</h1>
        <p>${escape(body)}</p>
        <p><strong>${escape(status)}</strong><br>${escape(reference)}</p>
        <p>${escape(instructions)}</p>
        <a style="display:inline-block;padding:12px 18px;background:#006c49;color:white;border-radius:8px" href="${escape(link)}">${escape(action)}</a>
        <p style="color:#51645b;font-size:14px">${escape(warning)}</p>
      </div></body></html>`,
  };
}

const retryDelay = [60, 300, 1800, 3600, 14400, 43200];

async function deliver(id: string) {
  const event = await prisma.partnerEmail.findUnique({
    where: { id }, include: { request: { select: { email: true, language: true } } },
  });
  if (!event || event.sentAt || event.attempts >= retryDelay.length) return;

  // Claim before the network call. An interrupted worker releases its claim
  // automatically when the retry becomes due. Never hold a DB lock over HTTP.
  const now = new Date();
  const claim = await prisma.partnerEmail.updateMany({
    where: { id, attempts: event.attempts, sentAt: null, dueAt: { lte: now } },
    data: { attempts: { increment: 1 }, dueAt: new Date(now.getTime() + retryDelay[event.attempts] * 1000) },
  });
  if (!claim.count) return;
  const accepted = await sendQueuedEmail(await partnerEmail(event), 'partner/' + event.id);
  if (accepted) {
    await prisma.partnerEmail.update({ where: { id }, data: { sentAt: new Date() } });
  } else if (event.attempts + 1 === retryDelay.length) {
    console.error('[partners] Delivery needs review', id);
  }
}

export async function deliverPartnerEmails(firstId?: string) {
  // Missing credentials must leave the outbox intact, even when other email
  // flows are using the development mock.
  if (!process.env.RESEND_API_KEY || !(process.env.EMAIL_FROM || process.env.RESEND_FROM)) return;
  if (firstId) await deliver(firstId);
  const pending = await prisma.partnerEmail.findMany({
    where: { sentAt: null, attempts: { lt: retryDelay.length }, dueAt: { lte: new Date() } },
    select: { id: true }, orderBy: { dueAt: 'asc' }, take: 3,
  });
  for (const row of pending) await deliver(row.id);
}

// Only schedule work after a successful commit. A later request or an admin
// queue visit will also retry pending deliveries after an outage.
export function schedulePartnerEmails(firstId?: string) {
  after(async () => {
    try {
      await deliverPartnerEmails(firstId);
    } catch {
      console.error('[partners] Email queue processing failed');
    }
  });
}
