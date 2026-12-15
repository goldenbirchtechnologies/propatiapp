import { renderAlert } from './alerts';
import { formatEvent, type SystemEvent } from './events';
import { useLocale, useTranslations } from 'next-intl';
import { regionalTag } from './config';

type Item = {title: string; body: string; data?: Record<string, unknown> | null; createdAt: Date | string};

// Only localize events explicitly tagged by their producer. Old records and free text are preserved.
export function useNotificationText() {
  const t = useTranslations('notifications');
  const locale = useLocale();
  const region = regionalTag(locale);
  const translate = useTranslations();
  const update = useTranslations('updates');
  const events = useTranslations('events');

  function time(value: Item['createdAt']) {
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return '—';
    const minutes = Math.floor((Date.now() - date.getTime()) / 60000);
    if (minutes < 1) return t('now');
    if (minutes < 60) return t('minutes', {count: minutes});
    if (minutes < 1440) return t('hours', {count: Math.floor(minutes / 60)});
    if (minutes < 10080) return t('days', {count: Math.floor(minutes / 1440)});
    return date.toLocaleDateString(region, {day: 'numeric', month: 'short', year: 'numeric'});
  }

  return (item: Item, defaultTitle = item.title) => {
    const data = item.data;
    const when = time(item.createdAt);
    const reference = data?.reference;
    if (data?.alert) {
      const text = renderAlert(translate, locale, data.alert, item.body);
      if (text) return {...text, when};
    }
    if (data?.systemEvent && typeof data.systemEvent === 'object') {
      const text = formatEvent(translate, locale, data.systemEvent as SystemEvent);
      if (text) return {title: text.title, body: text.message, when};
    }
    switch (data?.messageKey) {
      case 'agentSent':
        if (typeof data.email === 'string')
          return {title: update('sent'), body: [update('sentBody', {email: data.email}), data.property].filter(Boolean).join(' '), when};
        break;
      case 'agentRevokedOwner':
      case 'agentRevokedAgent':
      case 'agentAcceptedOwner':
      case 'agentAcceptedAgent': {
        const owner = data.messageKey.endsWith('Owner');
        const revoked = data.messageKey.startsWith('agentRevoked');
        const body = revoked ? update(owner ? 'revokedOwner' : 'revokedAgent') : update(owner ? 'acceptedOwner' : 'acceptedAgent');
        const count = Array.isArray(data.listingIds) ? data.listingIds.length : 0;
        return {title: update(revoked ? 'revoked' : 'accepted'), body: count ? body + ' ' + update('listings', {count}) : body, when};
      }
      case 'ticket':
        if (typeof reference === 'string') return {title: update('ticket'), body: update('ticketBody', {reference}), when};
        break;
      case 'repair':
        if (typeof reference === 'string') return {title: update('repair'), body: update('repairBody', {reference}), when};
        break;
      case 'repairUpdate':
        if (typeof reference === 'string') return {title: update('update'), body: update('updateBody', {reference}), when};
        break;
      case 'repairStatus': {
        const status = data.status === 'resolved' ? update('waiting') : data.status === 'open' ? translate('common.open') :
          data.status === 'closed' ? translate('common.closed') : data.status === 'assigned' ? translate('common.assigned') :
          data.status === 'in_progress' ? translate('common.inProgress') : null;
        if (status && typeof reference === 'string') return {title: update('update'), body: reference + ' · ' + status, when};
        break;
      }
      case 'movedInspection':
        if (typeof data.date === 'string' && (data.slot === 'morning' || data.slot === 'afternoon' || data.slot === 'evening')) {
          const day = new Date(data.date);
          if (!Number.isFinite(day.getTime())) break;
          const date = day.toLocaleDateString(region, {dateStyle: 'long', timeZone: 'UTC'});
          return {title: update('rescheduled'), body: update('newTime', {date, slot: update(data.slot)}), when};
        }
        break;
      case 'suspended':
        if (typeof data.reason === 'string') return {title: events('suspended'), body: events('suspendedBody', {reason: data.reason}), when};
        break;
      case 'activated':
        return {title: events('activated'), body: events('activatedBody'), when};
      case 'agentApproved':
        if (typeof data.agentTier === 'string') return {title: events('agentApproved'), body: events('agentApprovedBody', {tier: data.agentTier}), when};
        break;
      case 'reservation':
        if (typeof reference === 'string') return {title: events('reservation'), body: events('reservationBody', {reference}), when};
        break;
      case 'paymentConfirmed':
        if (typeof reference === 'string') return {title: t('confirmed'), body: t('paymentBody', {reference}), when};
        break;
      case 'supportReply':
      case 'supportUpdate':
        if (typeof reference === 'string') return {title: t(data.messageKey), body: t('supportBody', {reference}), when};
        break;
      case 'repairPlanned':
        if (typeof data.work === 'string' && typeof data.ticket === 'string')
          return {title: t('repairPlanned'), body: t('repairBody', {work: data.work, ticket: data.ticket}), when};
        break;
      case 'newInspection':
        if (typeof data.name === 'string' && typeof data.property === 'string')
          return {title: t('newInspection'), body: t('inspectionBody', {name: data.name, property: data.property}), when};
        break;
      case 'cancelInspection':
        return {title: t('cancelInspection'), body: t('cancelInspectionBody'), when};
    }
    return {title: defaultTitle, body: item.body, when};
  };
}
