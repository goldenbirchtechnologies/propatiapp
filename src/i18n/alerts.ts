import type { useTranslations } from 'next-intl';
import { alertFields } from './alert-data';
import { regionalTag, type Language } from './config';

type Translate = ReturnType<typeof useTranslations<never>>;
type Kind = keyof typeof alertFields;

function term(t: Translate, value: string) {
  switch (value) {
    case 'open': case 'assigned': case 'closed': case 'resolved': case 'rejected':
    case 'completed': case 'document':
      return t(`common.${value}`);
    case 'in_progress': return t('common.inProgress');
    case 'awaiting_review': return t('common.pendingReview');
    case 'morning': case 'afternoon': case 'evening':
      return t(`updates.${value}`);
    case 'image': case 'video': case 'quoted': case 'title_search': case 'deed_review':
    case 'survey': case 'structural':
      return t(`alertTerms.${value}`);
    default: return value;
  }
}

export function renderAlert(t: Translate, locale: Language, payload: unknown, original: string) {
  if (!payload || typeof payload !== 'object' || !('kind' in payload) || !('values' in payload)) return;
  if (typeof payload.kind !== 'string' || !Object.hasOwn(alertFields, payload.kind)) return;
  const kind = payload.kind as Kind;
  const raw = payload.values;
  if (!raw || typeof raw !== 'object') return;
  const args: Record<string, string | number> = {};
  for (const field of alertFields[kind]) {
    if (!Object.hasOwn(raw, field)) return;
    const value = (raw as Record<string, unknown>)[field];
    if (typeof value !== 'string' && (typeof value !== 'number' || !Number.isFinite(value))) return;
    args[field] = value;
  }

  const title = t(`alerts.${kind}`);
  if (kind === 'chat') return { title, body: original };
  for (const field of ['status', 'service', 'slot', 'file']) {
    if (typeof args[field] === 'string') args[field] = term(t, args[field]);
  }
  if (args.property === '') args.property = t('common.property');
  if (args.reason === '' || args.billing === '') {
    if (args.reason === '') args.reason = t('common.notSpecified');
    if (args.billing === '') args.billing = t('common.notSpecified');
  }

  const region = regionalTag(locale);
  // Amounts here are naira, already converted from the producer's storage unit.
  if ('amount' in args) {
    if (typeof args.amount !== 'number') return;
    args.amount = '₦' + new Intl.NumberFormat(region, {
      minimumFractionDigits: kind === 'withdrawn' ? 2 : 0, maximumFractionDigits: 2,
    }).format(args.amount);
  }
  for (const key of ['date', 'visit', 'time', 'billing']) {
    const value = args[key];
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}(T|$)/.test(value)) continue;
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return;
    const dayOnly = key === 'date' || key === 'billing';
    args[key] = new Intl.DateTimeFormat(region, {
      dateStyle: 'medium', timeStyle: dayOnly ? undefined : 'short',
      timeZone: dayOnly ? 'UTC' : 'Africa/Lagos',
    }).format(date);
  }

  if (kind === 'assignment' || kind === 'appointment') {
    const details: string[] = [];
    if (args.assignee === 0) details.push(t('alertTerms.removed'));
    else if (typeof args.assignee === 'string') {
      details.push(t('alertTerms.assigned', {name: args.assignee || t('alertTerms.member')}));
    }
    if (args.time === 0) details.push(t('alertTerms.cancel'));
    else if (typeof args.time === 'string') details.push(t('alertTerms.visit', {date: args.time}));
    if (!details.length) return;
    args.detail = details.join('. ');
  }
  return { title, body: t(`alerts.${kind}Body`, args) };
}
