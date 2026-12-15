import { describe, expect, it } from 'vitest';
import { useNotificationText } from '@/i18n/notifications';
import { renderToStaticMarkup } from './render-localized';
import { alertData, alertFields } from '@/i18n/alert-data';
import { renderAlert } from '@/i18n/alerts';
import { communication } from '@/i18n/communication';
import { loadCatalog } from '@/i18n/catalog';
import { regionalTag } from '@/i18n/config';

const sample = {
  name: 'Ada & Co', reference: 'REF-7', property: 'Flat <3>', reason: 'User note',
  date: '2026-12-15', visit: '2026-12-15T14:04:00Z', time: '2026-12-15T14:04:00Z',
  amount: 1087.75, file: 'image', status: 'in_progress', slot: 'morning', service: 'survey',
  organisation: 'XYZ', billing: '2027-01-01', code: 'A-01', assignee: 'Ayo',
};
const body = 'Ada: Hi, <property>!';
const payout = alertData('released', {property: sample.property, amount: sample.amount});

function Preview({alert}: {alert: unknown}) {
  const text = useNotificationText()({title:'Existing', body, data:{alert}, createdAt:new Date()});
  return <p>{text.title} | {text.body}</p>;
}

describe.each(['en', 'yo', 'ha', 'ig'] as const)('Structured alerts in %s', (locale) => {
  it('renders every registered notice with all its required values', async () => {
    const t = await communication(locale);
    const {alerts} = await loadCatalog(locale);
    for (const [kind, fields] of Object.entries(alertFields)) {
      const values = Object.fromEntries(fields.map(k => [k, sample[k as keyof typeof sample] ?? 'A-71']));
      const result = renderAlert(t, locale, {kind, values}, body);
      expect(result?.title,kind).toBe(alerts[kind as keyof typeof alerts]);
      expect(result?.body,kind).toBeTruthy();
      expect(result?.body,kind).not.toMatch(/…$|alerts\.|\{\w+\}/);
      if (fields.some(x => x === 'property')) expect(result?.body).toContain(sample.property);
      if (fields.some(x => x === 'amount')) {
        expect(result?.body).toContain('₦' + sample.amount.toLocaleString(regionalTag(locale)));
      }
      if (fields.some(x => x === 'reference')) expect(result?.body).toContain(sample.reference);
    }
  });

  it('preserves the original message and untagged or malformed records', () => {
    for (const alert of [null, {kind: 'constructor', values:{}}, {kind: 'signed', values:{}},
      {kind: 'transferred', values:{amount:'1200'}}]) {
      expect(renderToStaticMarkup(<Preview alert={alert}/>, locale)).toContain('Existing | Ada: Hi, &lt;property&gt;!');
    }
    expect(renderToStaticMarkup(<Preview alert={alertData('chat', {})}/>, locale)).toContain('Ada: Hi, &lt;property&gt;!');
  });

  it('uses the active locale on a single immutable payment record', async () => {
    const html = renderToStaticMarkup(<Preview alert={payout}/>, locale);
    expect(html).toContain((await loadCatalog(locale)).alerts.released);
    expect(html).toContain('Flat &lt;3&gt;');
    expect(payout.values).toEqual({property: sample.property, amount: sample.amount});
  });
});
