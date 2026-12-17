import { renderBrandedEmail } from '@/lib/email/templates/shared';
import { createTranslator } from 'next-intl';
import { loadCatalog, messageFallback } from './catalog';
import { resolveLanguage } from './config';
import { prisma } from '@/lib/prisma';

export async function communication(language: unknown) {
  const locale = resolveLanguage(language);
  const messages = await loadCatalog(locale);
  return createTranslator({locale, messages, getMessageFallback: messageFallback});
}

export async function phoneCode(userId: string, code: string, minutes: number, business = false) {
  const user = await prisma.user.findUnique({where: {id: userId}, select: {preferredLanguage: true}});
  const t = await communication(user?.preferredLanguage);
  return business ? t('notifications.businessOtp', {code}) : t('notifications.otp', {code, minutes});
}

export function escape(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

export async function resetEmail(language: unknown, name: string, url: string) {
  const t = await communication(language);
  const lines = [t('notifications.greeting', {name}), t('notifications.resetBody'), t('notifications.resetLink')];
  const warning = t('notifications.resetWarning');
  return renderBrandedEmail({
    lang: resolveLanguage(language),
    subject: t('notifications.resetSubject'),
    paragraphs: lines,
    action: { label: t('authentication.resetYourPassword'), url, showUrl: true },
    note: warning,
  });
}

type VerificationEvent = 'docsApproved' | 'docsRejected' | 'identityFailed' | 'certified' | 'frozen' | 'inspectionApproved' | 'inspectionRejected';
export async function verificationEmail(owner: {fullName: string; preferredLanguage?: string}, property: string,
  event: VerificationEvent, detail?: string | null) {
  const t = await communication(owner.preferredLanguage);
  const subject = t('notifications.verificationSubject', {property});
  const reason = detail || t('common.notSpecified');
  const [layer, status, instruction] = {
    docsApproved: [1, t('common.approved'), t('notifications.docsApproved')],
    docsRejected: [1, t('common.rejected'), t('notifications.docsRejected', {reason})],
    identityFailed: [2, t('common.rejected'), t('notifications.identityFailed')],
    inspectionApproved: [4, t('common.approved'), detail || ''],
    inspectionRejected: [4, t('common.rejected'), detail || ''],
    certified: [5, t('common.certified'), t('notifications.certified')],
    frozen: [0, '', t('notifications.frozen', {reason})],
  }[event];
  return renderBrandedEmail({
    lang: resolveLanguage(owner.preferredLanguage), subject,
    greeting: t('notifications.greeting', {name: owner.fullName}),
    paragraphs: [layer ? t('notifications.verificationLayer', {layer, status}) : undefined, String(instruction)],
  });
}

export async function invitationEmail(language: unknown, name: string, url: string, listing?: string, message?: string) {
  const t = await communication(language);
  const subject = t('updates.invite');
  const accept = t('updates.accept');
  return renderBrandedEmail({
    lang: resolveLanguage(language), subject,
    paragraphs: [t('updates.inviteBody', {name}), listing], quote: message,
    action: { label: accept, url, showUrl: true },
  });
}

type Invite = { name: string; url: string; message?: string } & (
  | { kind: 'join' | 'rejoin' | 'manager' | 'managerReminder'; organisation: string }
  | { kind: 'ownership' | 'ownerReminder'; property: string }
);

export async function organisationInvitation(language: unknown, invite: Invite) {
  const locale = resolveLanguage(language);
  const t = await communication(locale);
  const subjectKey = invite.kind === 'manager' ? 'join' : invite.kind;
  const values: Record<string, string> = 'property' in invite
    ? { name: invite.name, property: invite.property }
    : { name: invite.name, organisation: invite.organisation };
  const subject = t(`invitations.${subjectKey}`, values);
  const body = t(`invitations.${invite.kind}Body`, values);
  const action = t('invitations.review');
  const footer = [invite.kind === 'manager' ? t('invitations.expiry') : '', t('invitations.ignore')]
    .filter(Boolean).join(' ');
  return renderBrandedEmail({
    lang: locale, subject, paragraphs: [body], quote: invite.message,
    action: { label: action, url: invite.url, showUrl: true }, note: footer,
  });
}

export async function invitationLanguage(email: string) {
  try {
    const user = await prisma.user.findUnique({
      where: { email: email.trim().toLowerCase() }, select: { preferredLanguage: true },
    });
    return resolveLanguage(user?.preferredLanguage);
  } catch {
    console.error('[i18n] Could not read invitation recipient language. Using English.');
    return 'en';
  }
}
