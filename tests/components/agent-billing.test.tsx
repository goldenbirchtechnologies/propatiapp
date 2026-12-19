import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import AgentSubscriptionCenter from '@/app/dashboard/agent/subscription/AgentSubscriptionCenter';
import type { Account } from '@/components/useSubscriptionCenter';
import { money, plans, price, rolePlans } from '@/lib/plans';

const [free, pro, agency] = rolePlans('agent');
const paid = {
  plan: pro,
  cadence: 'monthly',
  start: '2026-01-01T00:00:00Z',
  end: '2099-02-01T00:00:00Z',
  nextPlan: null,
  nextCadence: null,
  autoRenew: true,
  canSchedule: true,
};

function render(overrides?: Partial<Account>) {
  const client = new QueryClient();
  if (overrides) {
    const data: Account = {
      role: 'agent',
      current: free,
      counts: {},
      pending: null,
      account: null,
      targets: [],
      invoices: [],
      searches: [],
      ...overrides,
    };
    client.setQueryData(['my-billing', 'test_user'], data);
  }
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <AgentSubscriptionCenter />
    </QueryClientProvider>,
  );
}

describe('Agent plan and billing workspace', () => {
  it('waits for the billing account before showing offers and usage', () => {
    const loading = render();
    expect(loading).toContain('Loading your subscription');
    expect(loading).not.toMatch(/Compare plans|Try free|<progress/);
  });

  it('shows only agent plans, their catalogue prices and features, and one eligible trial', () => {
    const html = render({});
    expect(html).toContain('Plan &amp; billing');
    expect(html.match(/Try free for 14 days/g)).toHaveLength(1);
    expect(html.match(/<progress/g)).toHaveLength(4);
    expect(html).toContain('0 of 0 Not included');
    expect(html).not.toMatch(/max="0"|Use one boost|Landlord Pro|Verified Tenant/);
    for (const id of [free, pro, agency]) {
      expect(html).toContain(plans[id].name);
      expect(html).toContain(money(price(id, 'monthly')));
      for (const feature of plans[id].features) expect(html).toContain(feature);
    }
  });

  it('labels near, at and over limit usage and clamps available boosts at zero', () => {
    const html = render({
      current: pro,
      account: paid,
      counts: { listings: 80, leads: 262, boosts: 3, seats: 3 },
    });
    expect(html).toContain('80 of 100 Near limit');
    expect(html).toContain('262 of 250 Over limit');
    expect(html).toContain('3 of 3 At limit');
    expect(html).toContain('3 of 2 Over limit');
    expect(html).toContain('0 available');
    expect(html).toContain('All boosts used');
    expect(html).toContain('Lagos time');
    expect(html).not.toContain('Use one boost');
  });

  it('only offers supplied active assignments when boosts remain', () => {
    const data = { current: pro, account: paid, counts: { boosts: 1 } };
    expect(render(data)).toContain('No active assigned listings');
    const html = render({ ...data, targets: [{ id: 'target-id', title: 'Flat in Ikoyi' }] });
    expect(html).toContain('1 available');
    expect(html).toContain('value="target-id">Flat in Ikoyi');
    expect(html).toContain('Use one boost');
    expect(html.indexOf('Use one boost')).toBeLessThan(html.indexOf('Compare plans'));
    expect(html).toContain('Review upgrade · Agency');
    expect(html).toContain('Cancel renewal');
  });

  it('uses the annual cadence, distinguishes scheduled changes and checks reusable cards and usage', () => {
    const account = { ...paid, plan: agency, cadence: 'annual' };
    const html = render({ current: agency, account });
    expect(html).toContain(money(price(agency, 'annual')));
    expect(html).toContain(money(price(pro, 'annual')));
    expect(html).toContain('Schedule renewal · Agent Pro · annual');
    expect(html).not.toContain('Review upgrade');
    const scheduled = render({
      current: agency,
      account: { ...account, nextPlan: pro, nextCadence: 'monthly' },
    });
    expect(scheduled).toContain('Scheduled · Agent Pro');
    expect(scheduled).toContain(money(price(pro, 'monthly')));
    const manual = render({
      current: agency,
      account: { ...account, canSchedule: false, autoRenew: false },
    });
    expect(manual).toContain('Auto-renew off');
    expect(manual).toContain('No reusable card');
    expect(manual).not.toContain('Schedule renewal');
    const over = render({ current: agency, account, counts: { listings: 101 } });
    expect(over).toContain('Reduce active listings to 100 before scheduling');
  });

  it('distinguishes trial access, grace and expiry without offering another trial', () => {
    const trial = render({
      current: pro,
      account: { ...paid, cadence: 'trial', autoRenew: false },
    });
    expect(trial).toContain('Trial ends');
    expect(trial).toContain('Review purchase');
    expect(trial).not.toMatch(/Try free|Cancel renewal|Schedule renewal/);
    const ended = { ...paid, end: '2026-02-01T00:00:00Z' };
    const grace = render({ current: pro, account: ended });
    expect(grace).toContain('Renewal due');
    expect(grace).toContain('Review renewal');
    const expired = render({ account: { ...ended, autoRenew: false, cadence: 'expired' } });
    expect(expired).toContain('Expired');
    expect(expired).toContain('Free limits now apply');
    expect(expired).not.toContain('Try free');
  });

  it('prioritises outstanding payments, restricting close and resume to hosted checkouts', () => {
    const pending = { reference: 'PBILL-fixture', checkout: null };
    const html = render({ pending });
    expect(html).toContain('Check payment');
    expect(html).toContain(pending.reference);
    expect(html).not.toMatch(/Compare plans|Close unpaid checkout|Resume checkout|Try free/);
    const resumable = render({ pending: { ...pending, checkout: 'https://example.test/payment' } });
    expect(resumable).toContain('Resume checkout');
    expect(resumable).toContain('Close unpaid checkout');
  });

  it('shows VAT-inclusive history and private receipts for paid transactions only', () => {
    const bill = { ...paid, createdAt: paid.start, amount: 350000, vat: 26250 };
    const html = render({
      invoices: [
        { ...bill, status: 'failed', reference: 'test-failed' },
        { ...bill, status: 'paid', reference: 'test/paid' },
      ],
    });
    expect(html).toContain('Failed');
    expect(html).toContain(money(bill.amount + bill.vat));
    expect(html).not.toContain('test-failed');
    expect(html).toContain('/api/subscriptions/test%2Fpaid/receipt');
    expect(html).toContain('rel="noopener noreferrer"');
  });
});
