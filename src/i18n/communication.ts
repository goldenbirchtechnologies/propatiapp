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
  const link = '<a href="' + escape(url) + '">' + escape(t('authentication.resetYourPassword')) + '</a>';
  return {
    subject: t('notifications.resetSubject'),
    text: [...lines, url, warning].join('\n\n'),
    html: '<html lang="' + resolveLanguage(language) + '"><body>' +
      [...lines.map(escape), link, escape(warning)].map(line => '<p>' + line + '</p>').join('') + '</body></html>',
  };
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
  const lines = [t('notifications.greeting', {name: owner.fullName}), subject,
    layer ? t('notifications.verificationLayer', {layer, status}) : '', instruction].filter(Boolean);
  return {subject, text: lines.join('\n\n'), html: lines.map(line => '<p>' + escape(String(line)) + '</p>').join('')};
}

export async function invitationEmail(language: unknown, name: string, url: string, listing?: string, message?: string) {
  const t = await communication(language);
  const subject = t('updates.invite');
  const accept = t('updates.accept');
  const lines = [t('updates.inviteBody', {name}), listing, message].filter((s): s is string => !!s);
  return {
    subject,
    html: '<div lang="' + resolveLanguage(language) + '" style="font-family:Inter,system-ui,sans-serif;max-width:600px;margin:auto">' +
      '<h1 style="color:#1e3a5f">' + escape(subject) + '</h1>' +
      lines.map(line => '<p>' + escape(line) + '</p>').join('') +
      '<a href="' + escape(url) + '" style="display:inline-block;background:#1e3a5f;color:white;padding:12px 24px;border-radius:6px;text-decoration:none">' + escape(accept) + '</a></div>',
    text: [...lines, accept, url].join('\n\n'),
  };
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
  const link = escape(invite.url);
  return {
    subject,
    text: [subject, body, invite.message, action, invite.url, footer].filter(Boolean).join('\n\n'),
    html: `<div lang="${locale}" style="font-family:Inter,system-ui,sans-serif;max-width:600px;margin:0 auto">
      <h1 style="color:#1e3a5f">${escape(subject)}</h1><p>${escape(body)}</p>
      ${invite.message ? '<blockquote style="white-space:pre-wrap">' + escape(invite.message) + '</blockquote>' : ''}
      <a href="${link}" style="display:inline-block;background:#1e3a5f;color:white;padding:12px 24px;border-radius:6px">${escape(action)}</a>
      <p style="overflow-wrap:anywhere">${link}</p><p>${escape(footer)}</p></div>`,
  };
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
