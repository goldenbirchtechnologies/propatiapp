import english from '../../messages/en.json';
import type { useTranslations } from 'next-intl';
import { SUPPORT_DEPARTMENTS } from '@/lib/support';

type Translator = ReturnType<typeof useTranslations<never>>;

export function supportStatuses(t: Translator, staff = false): Record<string, string> {
  return {
    open: t('common.open'),
    awaiting_support: t('support.awaitingSupport'),
    awaiting_user: staff ? t('support.awaitingUser') : t('support.awaitingYourReply'),
    in_progress: t('support.inProgress'),
    escalated: t('support.escalated'),
    resolved: t('common.resolved'),
    closed: t('common.closed'),
  };
}

export function supportPriority(t: Translator, code: string) {
  switch (code) {
    case 'low': return t('events.low');
    case 'normal': return t('support.normal');
    case 'high': return t('events.high');
    case 'urgent': return t('events.urgent');
    default: return code;
  }
}

export function departmentLabel(t: Translator, code: string) {
  const entry = SUPPORT_DEPARTMENTS.find(item => item.key === code);
  return entry ? t(`helpTopics.${entry.key}`) : code.replaceAll('_', ' ');
}

// Match only known API errors. Never interpolate response bodies or field values.
const failureKeys = ['missing', 'related', 'staff', 'change', 'closed', 'size', 'format', 'upload'] as const;

export function supportFailure(t: Translator, error: unknown, fallback: string) {
  if (error === 'FORBIDDEN') return t('formErrors.forbidden');
  const key = failureKeys.find(key => english.formErrors[key] === error);
  return key ? t(`formErrors.${key}`) : fallback;
}
