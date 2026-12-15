import type { useTranslations } from 'next-intl';
import { regionalTag, type Language } from './config';

// Serializable event inputs. None of these fields are parsed out of prose.
export type SystemEvent =
  | { name: 'invoiceSent'; property: string; kind: string; amount: number; currency: string }
  | { name: 'invoicePaid'; property: string; reference: string }
  | { name: 'signature' | 'reminder' | 'signed'; property: string }
  | { name: 'draft'; property: string; kind: string }
  | { name: 'review'; property: string; stage: string }
  | { name: 'repairCreated'; property: string; priority?: string }
  | { name: 'repairStatus'; property: string; status: string }
  | { name: 'paymentStarted'; property: string; kobo: number; manager?: string | null; commissionKobo?: number }
  | { name: 'verificationSubmitted' };

type Translate = ReturnType<typeof useTranslations<never>>;

export function formatEvent(t: Translate, locale: Language, event: SystemEvent) {
  const property = 'property' in event && event.property || t('common.property');
  const amount = (value: number) => new Intl.NumberFormat(regionalTag(locale), {maximumFractionDigits: 2}).format(value);
  const naira = (kobo: number) => '₦' + amount(kobo / 100);
  switch (event.name) {
    case 'invoiceSent': {
      const kind = ({rent: t('events.rent'), service: t('common.serviceCharge'), utility: t('common.utilities'),
        agreement: t('common.agreement'), other: t('common.other')} as Record<string, string>)[event.kind] || event.kind;
      return {title: t('events.invoiceSent'), message: t('events.newInvoice', {
        property, kind, amount: event.currency + ' ' + amount(event.amount),
      })};
    }
    case 'invoicePaid':
      return {title: t('events.invoicePaid'), message: t('events.paidInvoice', {property, reference: event.reference})};
    case 'signature':
      return {title: t('events.signature'), message: t('events.signatureBody', {property})};
    case 'reminder':
      return {title: t('events.reminder'), message: t('events.reminderBody', {property})};
    case 'signed':
      return {title: t('events.signed'), message: t('events.signedBody', {property})};
    case 'draft': {
      const kind = event.kind === 'short_let' ? t('updates.shortStay') : event.kind === 'rental' ? t('updates.rental') :
        event.kind === 'share' ? t('updates.share') : event.kind === 'sale' ? t('updates.sale') : event.kind;
      return {title: t('events.draft'), message: t('events.draftBody', {property, kind})};
    }
    case 'review': {
      const stage = event.stage === 'pending_legal_review' ? t('events.legalReview') :
        event.stage === 'pending_owner_approval' ? t('events.ownerApproval') :
        event.stage === 'pending_company_approval' ? t('events.companyApproval') : t('common.review');
      return {title: t('events.review'), message: t('events.reviewBody', {property, stage})};
    }
    case 'repairCreated': {
      const priority = event.priority;
      const label = priority === 'high' || priority === 'medium' || priority === 'low' || priority === 'urgent'
        ? t(`events.${priority}`) : t('common.notSpecified');
      return {title: t('events.repair'), message: t('events.repairCreated', {property, priority: label})};
    }
    case 'repairStatus': {
      const status = ({closed: t('common.closed'), resolved: t('common.resolved'), assigned: t('common.assigned'),
        in_progress: t('common.inProgress')} as Record<string, string>)[event.status] || t('common.updated');
      return {title: t('events.repair'), message: t('events.repairStatus', {property, status})};
    }
    case 'paymentStarted':
      return {title: t('events.paymentStarted'), message: [
        t('events.paymentStartedBody', {property, amount: naira(event.kobo)}),
        event.manager && t('events.managerHold', {id: event.manager}),
        event.commissionKobo && t('events.commissionPending', {amount: naira(event.commissionKobo)}),
      ].filter(Boolean).join(' ')};
    case 'verificationSubmitted':
      return {title: t('events.verificationSubmitted'), message: t('events.verificationSubmittedBody')};
  }
}
