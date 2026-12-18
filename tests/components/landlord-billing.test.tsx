import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import LandlordBilling from '@/app/dashboard/landlord/subscription/LandlordBilling';
import SubscriptionCenter from '@/components/SubscriptionCenter';
import type { Account } from '@/components/useSubscriptionCenter';
import { money, plans, price, rolePlans } from '@/lib/plans';

const [free, pro, portfolio] = rolePlans('landlord');
const paid = {
  plan: pro,
  start: '2026-01-01T00:00:00Z',
  end: '2099-02-01T00:00:00Z',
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
      role: 'landlord',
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
      {!overrides?.role || overrides.role === 'landlord' ? (
        <LandlordBilling />
      ) : (
        <SubscriptionCenter />
      )}
    </QueryClientProvider>,
  );
}

describe('Landlord billing', () => {
  it('waits for the signed-in account before showing offers', () => {
    const html = render();
    expect(html).toContain('Loading your subscription');
    expect(html).not.toContain('Compare plans');
  });
  it('uses catalogue allowances and features and offers a single first-tier trial', () => {
    const html = render({});
    expect(html.match(/Try free for 14 days/g)).toHaveLength(1);
    expect(html.match(/<progress/g)).toHaveLength(6);
    for (const id of [free, pro, portfolio]) {
      expect(html).toContain(plans[id].name);
      expect(html).toContain(money(price(id, 'monthly')));
      for (const feature of plans[id].features) expect(html).toContain(feature);
    }
  });
  it('keeps the actual usage accessible even when a progress bar is full', () => {
    const html = render({
      current: pro,
      account: paid,
      counts: {
        properties: 20,
        listings: 50,
        seats: 8,
      },
    });
    expect(html).toContain('20 of 25 Near limit');
    expect(html).toContain('50 of 50 At limit');
    expect(html).toContain('8 of 5 Over limit');
    expect(html).toContain('Cancel renewal');
    expect(html).toContain('Review upgrade');
    expect(html).not.toContain('Try free');
  });
  it('separates scheduled changes from immediate purchases on an annual account', () => {
    const account = { ...paid, plan: portfolio, cadence: 'annual' };
    const html = render({ current: portfolio, account });
    expect(html).toContain(money(price(portfolio, 'annual')));
    expect(html).toContain('Schedule at renewal');
    expect(html).not.toContain('Review upgrade');
    const scheduled = render({
      current: portfolio,
      account: { ...account, nextPlan: pro, nextCadence: 'monthly' },
    });
    expect(scheduled).toContain('Scheduled');
    expect(scheduled).toContain(money(price(pro, 'monthly')));
    const manual = render({
      current: portfolio,
      account: { ...account, autoRenew: false, canSchedule: false },
    });
    expect(manual).toContain('No reusable card');
    expect(manual).not.toContain('Schedule at renewal');
  });
  it('distinguishes trials, grace and expiry without offering another trial', () => {
    const trial = render({
      current: pro,
      account: { ...paid, cadence: 'trial', autoRenew: false },
    });
    expect(trial).toContain('Trial ends');
    expect(trial).toContain('Review purchase');
    expect(trial).not.toContain('Try free');
    const ended = { ...paid, end: '2026-02-01T00:00:00Z' };
    expect(render({ current: pro, account: ended })).toContain('Renewal due');
    const expired = render({ account: { ...ended, cadence: 'expired', autoRenew: false } });
    expect(expired).toContain('Expired');
    expect(expired).not.toContain('Try free');
  });
  it('only allows closing or resuming a pending payment with a checkout URL', () => {
    const pending = { reference: 'test-pending', checkout: null };
    const html = render({ pending });
    expect(html).toContain('Check payment');
    expect(html).not.toMatch(/Compare plans|Close unpaid checkout|Resume checkout/);
    const checkout = render({ pending: { ...pending, checkout: 'https://example.test/checkout' } });
    expect(checkout).toContain('Close unpaid checkout');
    expect(checkout).toContain('Resume checkout');
  });
  it('includes VAT in history and limits encoded private receipt links to paid invoices', () => {
    const bill = { ...paid, createdAt: paid.start, amount: 500000, vat: 37500 };
    const html = render({
      invoices: [
        { ...bill, status: 'failed', reference: 'test-failed' },
        { ...bill, status: 'paid', reference: 'test/paid' },
      ],
    });
    expect(html).toContain(money(bill.amount + bill.vat));
    expect(html).toContain('Failed');
    expect(html).not.toContain('test-failed');
    expect(html).toContain('/api/subscriptions/test%2Fpaid/receipt');
    expect(html).toContain('rel="noopener noreferrer"');
  });
  it.each([
    ['tenant', 'Saved searches'],
    ['agent', 'Agent Pro'],
    ['estate_manager', 'One subscription covers all organizations'],
    ['admin', 'Subscription revenue'],
  ])('retains the shared %s experience', (role, copy) => {
    const html = render({ role, current: rolePlans(role)[0] });
    expect(html).toContain(copy);
    expect(html).not.toContain('Portfolio capacity');
  });
});
