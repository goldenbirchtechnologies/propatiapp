'use client';
import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@clerk/nextjs';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { ArrowRight, Check, ReceiptText } from 'lucide-react';
import PixelCard from '@/components/PixelCard';
import styles from '@/components/PixelCard.module.css';
import { money, plans, labels, price, rolePlans } from '@/lib/plans';

type Bill = {
  reference: string;
  plan: string;
  cadence: string;
  amount: number;
  vat: number;
  status: string;
  createdAt: string;
  start: string;
  end: string;
};
type Account = {
  role: string;
  current: string;
  counts: Record<string, number>;
  account: null | {
    plan: string;
    cadence: string;
    start: string;
    end: string;
    autoRenew: boolean;
    canSchedule: boolean;
    nextPlan: string | null;
    nextCadence: string | null;
  };
  pending: null | { reference: string; checkout: string | null };
  invoices: Bill[];
  targets: { id: string; title: string }[];
  searches: { id: string; url: string; name: string }[];
  totals?: { plan: string; _sum: { amount: number; vat: number }; _count: number }[];
};
const date = (d: string) => new Date(d).toLocaleDateString('en-NG', { dateStyle: 'medium' });
const panel = 'rounded-xl border border-border bg-card p-5 sm:p-6';
const input = 'w-full min-w-0 rounded-lg border border-border bg-background px-3 py-2 text-sm';
async function api(payload?: object) {
  const r = await fetch(
    '/api/subscriptions',
    payload
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      : { cache: 'no-store' },
  );
  const data = await r.json();
  if (!r.ok) throw new Error(data.error || 'Unable to load billing.');
  return data;
}
export default function SubscriptionCenter() {
  const client = useQueryClient();
  const { userId } = useAuth();
  const query = useQuery<Account>({
    queryKey: ['my-billing', userId],
    queryFn: () => api(),
    retry: false,
    staleTime: 0,
    gcTime: 0,
    refetchInterval: (q) => (q.state.data?.pending ? 15000 : false),
  });
  const [annual, setAnnual] = useState(false);
  const [auto, setAuto] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [order, setOrder] = useState<(Bill & { revision: number }) | null>(null);
  const run = useCallback(
    async (action: string, payload: object = {}) => {
      setBusy(true);
      setNotice('');
      try {
        const result = await api({ action, ...payload });
        if (result.url) {
          window.location.assign(result.url);
          return;
        }
        if (action === 'quote') {
          setAuto(false);
          setOrder(result);
          return;
        }
        setOrder(null);
        setNotice(result.status ? 'Payment status · ' + result.status + '.' : 'Changes saved.');
        await client.invalidateQueries({ queryKey: ['my-billing'] });
      } catch (e) {
        setNotice(e instanceof Error ? e.message : 'Please try again.');
      } finally {
        setBusy(false);
      }
    },
    [client],
  );
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const reference = params.get('reference');
    const plan = params.get('plan');
    const cadence = params.get('cadence');
    if (
      !reference &&
      plan &&
      Object.prototype.hasOwnProperty.call(plans, plan) &&
      plans[plan].monthly
    ) {
      setAnnual(cadence === 'annual');
      void run('quote', { plan, cadence });
    }
    if (reference?.startsWith('PBILL-')) {
      window.history.replaceState(window.history.state, '', location.pathname);
      void run('verify', { reference });
    }
  }, [run]);
  const d = query.data;
  if (!d)
    return query.isError ? (
      <div role="alert">
        Unable to load billing. <Button onClick={() => query.refetch()}>Retry</Button>
      </div>
    ) : (
      <p role="status">Loading your subscription…</p>
    );
  const a = d.account,
    admin = d.role === 'admin',
    tenant = d.role === 'tenant',
    ids = rolePlans(d.role);
  const cadence = tenant ? 'once' : annual ? 'annual' : 'monthly';
  const active = a && new Date(a.end) > new Date() && a.cadence !== 'trial' && ids.includes(a.plan);
  const next = a?.nextPlan || a?.plan;
  return (
    <main className="mx-auto max-w-6xl space-y-6 pb-16 text-foreground">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          {admin
            ? 'Subscription revenue'
            : tenant
              ? 'Tenant plan & verification'
              : 'Subscription & billing'}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {admin
            ? 'Confirmed subscription payments, excluding VAT.'
            : d.role === 'estate_manager'
              ? 'One subscription covers all organizations you own. Members use the owner’s limits.'
              : tenant
                ? 'Your tenancy, receipts and maintenance requests are always available.'
                : 'Manage your plan, review usage and find your receipts.'}
        </p>
      </header>
      {notice && (
        <div
          role="status"
          className="sticky top-2 z-10 rounded-lg border border-border bg-card p-4 shadow-sm"
        >
          {notice}
        </div>
      )}
      {admin ? (
        <section className={panel}>
          {d.totals?.length
            ? d.totals.map((t) => (
                <div key={t.plan} className="flex justify-between py-2">
                  <span>
                    {plans[t.plan].name} · {t._count} payments
                  </span>
                  <strong>{money(t._sum.amount)}</strong>
                </div>
              ))
            : 'No paid subscriptions yet.'}
        </section>
      ) : (
        <>
          <section className={panel}>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-sm text-muted-foreground">Current plan</p>
                <h2 className="text-2xl font-semibold">{plans[d.current]?.name}</h2>
                {a && tenant && a.plan === 'TENANT_VERIFIED' && (
                  <p>
                    {d.current === a.plan
                      ? 'Identity verified'
                      : 'Payment received. Complete identity verification to unlock your badge.'}{' '}
                    <Link href="/dashboard/tenant/profile" className="underline">
                      View profile
                    </Link>
                  </p>
                )}
                {a && !tenant && ids.includes(a.plan) && (
                  <p className="mt-2 text-sm">
                    {a.cadence === 'trial'
                      ? 'Trial ends ' + date(a.end)
                      : a.autoRenew && next
                        ? new Date(a.end) <= new Date()
                          ? 'Renewal overdue. Retry below.'
                          : 'Renews ' +
                            date(a.end) +
                            ' · ' +
                            plans[next].name +
                            ' ' +
                            money(price(next, a.nextCadence || a.cadence)) +
                            ' + applicable VAT'
                        : (active ? 'Access until ' : 'Ended ') + date(a.end) + ' · Auto-renew off'}
                  </p>
                )}
              </div>
              {a?.autoRenew && (
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() =>
                    confirm(
                      'Turn off automatic renewal? You retain access through the paid period.',
                    ) && run('cancel')
                  }
                >
                  Cancel renewal
                </Button>
              )}
            </div>
            <div className="mt-6 grid grid-cols-2 gap-5 sm:grid-cols-3">
              {Object.entries(plans[d.current]?.limits || {}).map(([k, n]) => (
                <div key={k}>
                  <p className="text-sm text-muted-foreground">{labels[k]}</p>
                  <span className={(d.counts[k] || 0) > n ? 'text-destructive' : 'font-semibold'}>
                    {d.counts[k] || 0} / {n}
                  </span>
                </div>
              ))}
            </div>
            <p className="mt-5 text-sm text-muted-foreground">
              At a limit, free a slot or upgrade. Your existing records stay accessible.
            </p>
          </section>
          {d.pending ? (
            <section className={panel}>
              <h2 className="font-semibold">Payment pending</h2>
              <p className="my-3 break-all text-sm">{d.pending.reference}</p>
              <div className="flex flex-wrap gap-2">
                <Button
                  disabled={busy}
                  onClick={() => run('verify', { reference: d.pending!.reference })}
                >
                  Check payment
                </Button>
                {d.pending.checkout && (
                  <>
                    <Button asChild variant="outline">
                      <a href={d.pending.checkout}>Resume checkout</a>
                    </Button>
                    <Button
                      disabled={busy}
                      variant="ghost"
                      onClick={() =>
                        confirm(
                          'Only close an unpaid checkout. Later payments will require manual review.',
                        ) && run('close', { reference: d.pending!.reference })
                      }
                    >
                      Close unpaid checkout
                    </Button>
                  </>
                )}
              </div>
            </section>
          ) : order ? (
            <section className={panel}>
              <h2 className="text-xl font-semibold">Review {plans[order.plan].name}</h2>
              <p className="my-2 text-sm">
                {order.cadence === 'once'
                  ? 'One-time purchase'
                  : (active ? 'Prorated upgrade' : 'Plan access') + ' through ' + date(order.end)}
              </p>
              <p>
                {money(order.amount)} + {money(order.vat)} VAT
              </p>
              <strong className="text-xl">{money(order.amount + order.vat)} due today</strong>
              {!tenant && (
                <label className="my-4 flex items-start gap-3 text-sm">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={auto}
                    onChange={(e) => setAuto(e.target.checked)}
                  />
                  Automatically renew by card for {money(price(order.plan, order.cadence))} plus
                  applicable VAT {order.cadence === 'annual' ? 'each year' : 'each month'} from{' '}
                  {date(order.end)}. Cancel anytime before renewal. Unchecked means no automatic
                  renewal.
                </label>
              )}
              <div className="mt-4 flex flex-wrap gap-3">
                <Button
                  disabled={busy}
                  specular
                  onClick={() =>
                    run('checkout', {
                      plan: order.plan,
                      cadence: order.cadence,
                      revision: order.revision,
                      maximum: order.amount + order.vat,
                      auto,
                    })
                  }
                >
                  Pay with Paystack <ArrowRight size={16} />
                </Button>
                <Button variant="outline" onClick={() => setOrder(null)}>
                  Back
                </Button>
              </div>
            </section>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-xl font-semibold">
                  {tenant ? 'Optional verification' : 'Compare plans'}
                </h2>
                {!tenant && (
                  <div className="flex rounded-lg bg-muted p-1">
                    {['Monthly', 'Annual · save 15%'].map((t, i) => (
                      <Button
                        key={t}
                        size="sm"
                        aria-pressed={annual === !!i}
                        variant={annual === !!i ? 'default' : 'ghost'}
                        onClick={() => setAnnual(!!i)}
                      >
                        {t}
                      </Button>
                    ))}
                  </div>
                )}
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                {ids.map((id, i) => {
                  const p = plans[id],
                    same = id === d.current,
                    primary = i === 1 && !tenant;
                  const schedule =
                    active && (a.cadence !== cadence || p.monthly <= plans[a.plan].monthly);
                  return (
                    <PixelCard
                      key={id}
                      className={`${styles.subscriptionPixelCard} ${
                        primary ? styles.subscriptionPixelCardPrimary : ''
                      }`}
                      colors={['#006c49', '#10b981', '#82f5c1']}
                      glowColor="#10b981"
                      shape="square"
                      origin="pointer"
                      gap={8}
                      pixelSize={2}
                      speed={24}
                      revealDuration={650}
                      spotlight={0.35}
                      glow={0.55}
                      opacity={0.48}
                      fade={0.7}
                      trigger="hover"
                      clickPulse
                      intro
                      radius={16}
                      theme="light"
                    >
                      <section className="flex min-h-full flex-col p-5 sm:p-6">
                        <div className="flex items-center justify-between">
                          <h3 className="text-lg font-semibold">{p.name}</h3>
                          {same && <span className="text-sm">Current</span>}
                        </div>
                        <p className="my-3">
                          <strong className="text-2xl tracking-tight">
                            {money(price(id, cadence))}
                          </strong>{' '}
                          {p.monthly ? (tenant ? 'once' : annual ? '/ year' : '/ month') : ''}
                        </p>
                        <p className="mb-4 text-sm text-muted-foreground">
                          {Object.entries(p.limits)
                            .map(([k, v]) => v + ' ' + labels[k].toLowerCase())
                            .join(' · ')}
                        </p>
                        {p.cap > 0 && (
                          <p className="mb-3 text-sm">
                            Resident fee {p.feeBps / 100}% capped at {money(p.cap * 100)}
                          </p>
                        )}
                        {p.features.map((f) => (
                          <div className="mb-2 flex items-center gap-2 text-sm" key={f}>
                            <Check size={16} className="text-primary" />
                            {f}
                          </div>
                        ))}
                        <div className="mt-auto flex flex-wrap gap-2 pt-4">
                          {i > 0 && schedule && !tenant && !a?.canSchedule && (
                            <p className="text-sm text-muted-foreground">
                              No reusable card saved. Choose this plan when your current period ends.
                            </p>
                          )}
                          {i > 0 &&
                            (!schedule || a?.canSchedule) &&
                            !(tenant && a) &&
                            !(
                              same &&
                              active &&
                              a.cadence === cadence &&
                              a.autoRenew &&
                              !a.nextPlan
                            ) && (
                              <Button
                                disabled={busy}
                                specular
                                onClick={() =>
                                  schedule
                                    ? confirm(
                                        'Apply ' +
                                          p.name +
                                          ' at ' +
                                          money(price(id, cadence)) +
                                          ' plus applicable VAT ' +
                                          cadence +
                                          ' from ' +
                                          date(a!.end) +
                                          ' and enable automatic billing?',
                                      ) && run('schedule', { plan: id, cadence })
                                    : run('quote', { plan: id, cadence })
                                }
                              >
                                {schedule
                                  ? 'Schedule renewal'
                                  : tenant
                                    ? 'Review verification'
                                    : 'Review ' + p.name}
                              </Button>
                            )}
                          {i === 1 && !tenant && !a && (
                            <Button
                              variant="outline"
                              disabled={busy}
                              onClick={() => run('trial', { plan: id })}
                            >
                              Try free for 14 days
                            </Button>
                          )}
                          {id === 'ESTATE_BUSINESS' && (
                            <Link href="/contact-us" className="self-center text-sm underline">
                              Request a larger plan
                            </Link>
                          )}
                        </div>
                      </section>
                    </PixelCard>
                  );
                })}
              </div>
              <p className="text-sm text-muted-foreground">
                {tenant
                  ? 'Payment alone does not verify your identity or guarantee acceptance.'
                  : 'Prices exclude applicable VAT. Trials end without a charge. Paid upgrades are prorated. Scheduled changes take effect at renewal. Failed automatic renewals have a seven-day grace period.'}
              </p>
            </>
          )}

          {tenant && (
            <section className={panel}>
              <h2 className="font-semibold">Saved searches</h2>
              <form
                className="my-4 flex flex-wrap gap-2 sm:flex-nowrap"
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  try {
                    const url = new URL(String(f.get('url')), location.origin);
                    if (url.origin !== location.origin) throw Error();
                    void run('save', { name: f.get('name'), url: url.pathname + url.search });
                  } catch {
                    setNotice('Paste a Propati search URL.');
                  }
                }}
              >
                <input
                  name="name"
                  placeholder="Search name"
                  aria-label="Search name"
                  required
                  maxLength={80}
                  className={input}
                />
                <input
                  name="url"
                  required
                  placeholder="Paste a Propati search link"
                  aria-label="Search link"
                  className={input}
                />
                <Button disabled={busy}>Save</Button>
              </form>
              {d.searches.map((s) => (
                <div key={s.id} className="flex justify-between">
                  <Link href={s.url} className="underline">
                    {s.name}
                  </Link>
                  <Button
                    disabled={busy}
                    variant="ghost"
                    onClick={() => run('remove', { reference: s.id })}
                  >
                    Remove
                  </Button>
                </div>
              ))}
            </section>
          )}
          {d.role === 'agent' && !!plans[d.current].limits.boosts && (
            <section className={panel}>
              <h2 className="font-semibold">Feature an assigned listing for seven days</h2>
              {d.targets.length ? (
                <form
                  className="mt-4 flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void run('boost', { reference: new FormData(e.currentTarget).get('listing') });
                  }}
                >
                  <select name="listing" className={input} aria-label="Assigned listing">
                    {d.targets.map((t) => (
                      <option value={t.id} key={t.id}>
                        {t.title}
                      </option>
                    ))}
                  </select>
                  <Button disabled={busy}>Use one boost</Button>
                </form>
              ) : (
                'No active listings assigned.'
              )}
            </section>
          )}
        </>
      )}
      <section className={panel}>
        <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold">
          <ReceiptText size={19} />
          Billing history
        </h2>
        {!d.invoices.length && (
          <p className="text-sm text-muted-foreground">No settled subscription payments yet.</p>
        )}
        {d.invoices.map((b) => (
          <details key={b.reference} className="border-t border-border py-4 text-sm">
            <summary className="cursor-pointer">
              {date(b.createdAt)} · {plans[b.plan].name} · {b.status} · {money(b.amount + b.vat)}
            </summary>
            <div className="mt-3 space-y-1 break-all">
              <p>Propati / {b.reference}</p>
              <p>
                {b.cadence} · {money(b.amount)} + {money(b.vat)} VAT
              </p>
              {b.cadence !== 'once' && (
                <p>
                  {date(b.start)} to {date(b.end)}
                </p>
              )}
              {b.status === 'paid' && (
                <Button variant="outline" size="sm" asChild>
                  <a
                    target="_blank"
                    rel="noopener noreferrer"
                    href={'/api/subscriptions/' + encodeURIComponent(b.reference) + '/receipt'}
                  >
                    View receipt
                  </a>
                </Button>
              )}
            </div>
          </details>
        ))}
      </section>
    </main>
  );
}
