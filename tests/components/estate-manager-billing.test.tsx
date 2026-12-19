import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import EstateBilling from '@/app/dashboard/estate-manager/subscription/page';
import type { Account } from '@/components/useSubscriptionCenter';
import { money, plans, price, rolePlans } from '@/lib/plans';

const ids = rolePlans('estate_manager');
const [free, starter, growth] = ids;
const paid = {
  plan: growth,
  start: '2026-01-01T00:00:00Z',
  end: '2099-01-01T00:00:00Z',
  cadence: 'monthly',
  autoRenew: true,
  canSchedule: true,
  nextPlan: null,
  nextCadence: null,
};

function render(overrides?: Partial<Account>) {
  const client = new QueryClient();
  if (overrides) {
    const data: Account = {
      role: 'estate_manager',
      current: free,
      counts: {},
      account: null,
      pending: null,
      invoices: [],
      targets: [],
      searches: [],
      ...overrides,
    };
    client.setQueryData(['my-billing', 'test_user'], data);
  }
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <EstateBilling />
    </QueryClientProvider>,
  );
}

describe('Estate plan and billing', () => {
  it('shows a skeleton without offers until the account is available', () => {
    const html = render();
    expect(html).toContain('Loading estate billing');
    expect(html).not.toContain('Compare plans');
  });

  it.each(ids)('shows the effective %s limits, fee and cap from the catalogue', (id) => {
    const plan = plans[id];
    const html = render({ current: id, account: id === free ? null : { ...paid, plan: id } });
    expect(html).toContain('Estate plan &amp; billing');
    expect(html).toContain(`On ${plan.name}, residents pay <strong>${plan.feeBps / 100}%</strong>`);
    expect(html).toContain(`capped at <strong>${money(plan.cap * 100)}</strong>`);
    expect(html.match(/<progress/g)).toHaveLength(6);
    for (const limit of Object.values(plan.limits)) expect(html).toContain(`0 of ${limit}"`);
    expect(html.match(/Try free for 14 days/g) ?? []).toHaveLength(id === free ? 1 : 0);
    for (const other of ids) {
      expect(html).toContain(money(price(other, 'monthly')));
      for (const feature of plans[other].features) expect(html).toContain(feature);
    }
    expect(html).toContain('href="/contact-us"');
  });

  it('keeps shared counts visible and blocks a downgrade that exceeds the new limits', () => {
    const html = render({
      current: growth,
      account: paid,
      counts: { estates: 4, buildings: 50, units: 263, residents: 589 },
    });
    expect(html).toContain('4 of 5 Near limit');
    expect(html).toContain('50 of 50 At limit');
    expect(html).toContain('263 of 250 Over limit');
    expect(html).toContain('589 of 750');
    expect(html).toContain('Reduce estates to 2 before scheduling.');
    expect(html).not.toContain('Schedule renewal · Starter');
    expect(html).toContain('Review upgrade · Business');
  });

  it('opens annual accounts on annual prices and distinguishes a scheduled downgrade', () => {
    const account = { ...paid, cadence: 'annual' };
    const html = render({ current: growth, account });
    expect(html).toContain('Save 15%');
    for (const id of ids) expect(html).toContain(money(price(id, 'annual')));
    expect(html).toContain('Schedule renewal · Starter');
    expect(html).toContain('Cancel renewal');
    const scheduled = render({
      current: growth,
      account: { ...account, nextPlan: starter, nextCadence: 'monthly' },
    });
    expect(scheduled).toContain('Scheduled · Starter');
    expect(scheduled).toContain(money(price(starter, 'monthly')));
    const manual = render({
      current: growth,
      account: { ...account, autoRenew: false, canSchedule: false },
    });
    expect(manual).toContain('Auto-renew off');
    expect(manual).toContain('No reusable card');
    expect(manual).not.toContain('Schedule renewal');
    expect(manual).toContain('Review upgrade · Business');
  });

  it('distinguishes trial, grace period and expiry without offering another trial', () => {
    const trial = render({
      current: starter,
      account: { ...paid, plan: starter, cadence: 'trial', autoRenew: false },
    });
    expect(trial).toContain('Trial ends');
    expect(trial).toContain('Review purchase · Starter');
    expect(trial).not.toContain('Try free');
    const ended = { ...paid, end: '2026-02-01T00:00:00Z' };
    expect(render({ current: growth, account: ended })).toContain('Review renewal · Growth');
    const expired = render({ account: { ...ended, cadence: 'expired', autoRenew: false } });
    expect(expired).toContain('Expired');
    expect(expired).toContain('On Free, residents pay');
    expect(expired).not.toContain('Try free');
  });

  it('blocks duplicate purchases and only offers to close or resume an open checkout', () => {
    const pending = { reference: 'PBILL-test', checkout: null };
    const html = render({ pending });
    expect(html).toContain('Check payment');
    expect(html).not.toMatch(/Compare plans|Review upgrade|Resume checkout|Close unpaid checkout/);
    const open = render({ pending: { ...pending, checkout: 'https://example.test/checkout' } });
    expect(open).toContain('Resume checkout');
    expect(open).toContain('Close unpaid checkout');
  });

  it('includes VAT and only links paid invoices to private, encoded receipts', () => {
    const invoice = { ...paid, amount: 6000000, vat: 450000, createdAt: paid.start };
    const html = render({
      invoices: [
        { ...invoice, status: 'failed', reference: 'test-failed' },
        { ...invoice, status: 'paid', reference: 'test/paid' },
      ],
    });
    expect(html).toContain(money(invoice.amount + invoice.vat));
    expect(html).toContain('Failed');
    expect(html).not.toContain('test-failed');
    expect(html).toContain('/api/subscriptions/test%2Fpaid/receipt');
    expect(html).toContain('rel="noopener noreferrer"');
  });
});
