import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import TenantSubscriptionCenter from '@/app/dashboard/tenant/subscription/TenantSubscriptionCenter';
import { PaymentReview } from '@/app/dashboard/tenant/subscription/Payments';
import {
  type Account,
  type Quote,
  useSubscriptionCenter,
} from '@/components/useSubscriptionCenter';
import { money, plans, price, rolePlans } from '@/lib/plans';

const account = {
  plan: 'TENANT_VERIFIED',
  cadence: 'once',
  start: '2026-01-01T00:00:00Z',
  end: '9999-12-31T00:00:00Z',
  autoRenew: false,
  canSchedule: false,
  nextPlan: null,
  nextCadence: null,
};
const order: Quote = { ...account, amount: price(account.plan, 'once'), vat: 18750, revision: 3 };
const bill = { ...order, reference: 'test/paid', status: 'paid', createdAt: account.start };

function render(overrides?: Partial<Account>, identityVerified = false) {
  const client = new QueryClient();
  if (overrides) {
    client.setQueryData<Account>(['my-billing', 'test_user'], {
      role: 'tenant',
      current: 'TENANT_FREE',
      counts: { searches: 4, applications: 1 },
      account: null,
      pending: null,
      invoices: [],
      targets: [],
      searches: [],
      ...overrides,
    });
  }
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <TenantSubscriptionCenter identityVerified={identityVerified} />
    </QueryClientProvider>,
  );
}

function Review({ quote }: { quote: Quote }) {
  const billing = useSubscriptionCenter('tenant');
  return <PaymentReview billing={billing} order={quote} identityVerified={false} />;
}

function review(quote: Quote) {
  return renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <Review quote={quote} />
    </QueryClientProvider>,
  );
}

describe('Tenant verification', () => {
  it('waits for tenant billing data before showing private details or a purchase', () => {
    expect(render()).toContain('Loading tenant verification');
    for (const html of [
      render(),
      render({ role: 'admin', invoices: [bill] }),
      render({ current: 'invalid' }),
    ]) {
      expect(html).not.toMatch(/Start verification|View receipt|Pay with Paystack/);
    }
  });

  it('shows the catalogue, real usage, free access and only the one-time option', () => {
    const html = render({});
    expect(html).toContain('Free tenant');
    expect(html).toContain('Identity not verified');
    expect(html).toContain('4 of 5 used');
    expect(html).toContain('1 of 3 used');
    expect(html).toContain('Start verification');
    expect(html).toContain('stay available on the free plan');
    expect(html).not.toMatch(/monthly|annual|renewal|trial/i);
    for (const id of rolePlans('tenant')) {
      expect(html).toContain(plans[id].name);
      expect(html).toContain(money(price(id, 'once')));
      for (const feature of plans[id].features) expect(html).toContain(feature);
    }
  });

  it('does not award a tenant badge for an ID check alone', () => {
    const html = render({}, true);
    expect(html).toContain('Identity verified');
    expect(html).toContain('Free tenant');
    expect(html).not.toContain('You’re verified');
  });

  it('keeps free limits after payment and sends the tenant to their profile', () => {
    const html = render({ account, invoices: [bill] });
    expect(html).toContain('Payment received. Complete your identity check to unlock your badge.');
    expect(html).toContain('4 of 5 used');
    expect(html).toContain('Identity check pending');
    expect(html).toContain('href="/dashboard/tenant/profile"');
    expect(html).not.toMatch(/Start verification|Review verification|You’re verified/);
  });

  it('uses the effective verified plan for the badge and allowances', () => {
    const html = render({ current: account.plan, account, invoices: [bill] });
    expect(html).toContain('You’re verified');
    expect(html).toContain('4 of 20 used');
    expect(html).toContain('1 of 10 used');
    expect(html).not.toMatch(/Pay with Paystack|Start verification|Complete verification/);
  });

  it('only offers checkout recovery actions supported by the pending payment', () => {
    const pending = { reference: 'PBILL-test', checkout: null };
    const html = render({ pending });
    expect(html).toContain(pending.reference);
    expect(html).toContain('Check payment');
    expect(html).not.toMatch(/Start verification|Resume checkout|Close unpaid checkout/);
    const open = render({
      pending: { ...pending, checkout: 'https://checkout.paystack.com/test' },
    });
    expect(open).toContain('Resume checkout');
    expect(open).toContain('Close unpaid checkout');
  });

  it('includes quoted VAT only when applicable and rejects invalid quotes', () => {
    const html = review(order);
    expect(html).toContain('Total due today');
    expect(html).toContain(money(order.amount + order.vat));
    expect(html).toContain('Pay with Paystack');
    expect(review({ ...order, vat: 0 })).not.toContain('VAT');
    expect(review({ ...order, cadence: 'monthly' })).not.toContain('Pay with Paystack');
    expect(review({ ...order, amount: -1 })).toContain('This quote is invalid');
  });

  it('keeps receipts private and never treats payments under review as approval', () => {
    const unpaid = ['review', 'pending', 'closed', 'failed', 'invalid'].map((status) => ({
      ...bill,
      status,
      reference: 'private-' + status,
    }));
    const html = render({ invoices: [bill, ...unpaid] });
    expect(html).toContain(money(bill.amount + bill.vat));
    expect(html).toContain('Under review');
    expect(html).not.toMatch(/private-|You’re verified|Start verification/);
    expect(html.match(/\/api\/subscriptions\//g)).toHaveLength(1);
    expect(html).toContain('/api/subscriptions/test%2Fpaid/receipt');
    expect(html).toContain('rel="noopener noreferrer"');
  });

  it('shows a usable saved search even when combined usage exceeds the limit', () => {
    const html = render({
      counts: { searches: 6, applications: 3 },
      searches: [{ id: 'saved', name: 'Yaba flats', url: '/listings?area=Yaba' }],
    });
    expect(html).toContain('6 of 5 used');
    expect(html).toContain('Over limit');
    expect(html).toContain('href="/listings?area=Yaba"');
    expect(html).toContain('Remove Yaba flats');
  });
});
