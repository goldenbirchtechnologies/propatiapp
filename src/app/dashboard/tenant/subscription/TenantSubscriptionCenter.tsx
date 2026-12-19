'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Bookmark,
  Check,
  CircleAlert,
  CircleCheck,
  Clock3,
  Files,
  IdCard,
  Info,
  ReceiptText,
  RefreshCw,
  UserRound,
} from 'lucide-react';
import {
  type Account,
  type BillingControls,
  useSubscriptionCenter,
} from '@/components/useSubscriptionCenter';
import { labels, money, plans, price } from '@/lib/plans';
import { BillingHistory, PaymentReview, PendingPayment } from './Payments';
import { SavedSearches } from './SavedSearches';
import s from './verification.module.css';

const free = 'TENANT_FREE';
const verified = 'TENANT_VERIFIED';
const profile = '/dashboard/tenant/profile';
const fee = money(price(verified, 'once'));
const allowances = [
  { key: 'searches', Icon: Bookmark },
  { key: 'applications', Icon: Files },
];

function tenantStatus(data: Account, identityVerified: boolean) {
  // The effective plan stays free until both the purchase and ID check are valid.
  const active = data.current === verified;
  const paid =
    active ||
    (data.account?.plan === verified &&
      data.account.cadence === 'once' &&
      Date.parse(data.account.end) > Date.now());
  const identity = active || (!paid && identityVerified);
  const review =
    !paid &&
    !data.pending &&
    data.invoices.some((bill) => bill.plan === verified && bill.status === 'review');
  return { active, paid, identity, review, pending: !!data.pending };
}

type Status = ReturnType<typeof tenantStatus>;

function StartVerification({ billing, label }: { billing: BillingControls; label: string }) {
  return (
    <button
      className={s.primary}
      disabled={billing.busy || billing.query.isError}
      onClick={() => billing.run('quote', { plan: verified, cadence: 'once' })}
    >
      {billing.busy && billing.lastAction === 'quote' ? 'Getting price…' : label}
      <ArrowRight size={16} aria-hidden />
    </button>
  );
}

function CurrentPlan({
  data,
  status,
  billing,
  reviewing,
}: {
  data: Account;
  status: Status;
  billing: BillingControls;
  reviewing: boolean;
}) {
  const { active, paid, identity, review, pending } = status;
  const Icon = identity ? BadgeCheck : paid ? Clock3 : IdCard;
  return (
    <section className={s.current} aria-label="Current plan">
      <div className={s.banner}>
        <div className={s.summary}>
          <p className={s.eyebrow}>Current plan</p>
          <div className={s.titleLine}>
            <h2>{active ? plans[verified].name : 'Free tenant'}</h2>
            <span className={s.tag} data-tone={identity ? 'success' : paid ? 'warning' : undefined}>
              <Icon size={15} aria-hidden />
              {identity
                ? 'Identity verified'
                : paid
                  ? 'Identity check pending'
                  : 'Identity not verified'}
            </span>
          </div>
          {paid && !active && (
            <p className={s.received} role="status">
              Payment received. Complete your identity check to unlock your badge.
            </p>
          )}
          <div className={s.actions}>
            {pending || review || reviewing ? (
              <a className={s.primary} href="#verification-payment">
                {pending
                  ? 'View pending payment'
                  : review
                    ? 'View payment status'
                    : 'Review payment'}
                <ArrowRight size={16} aria-hidden />
              </a>
            ) : paid ? (
              <Link className={s.primary} href={profile}>
                {active ? 'View verification profile' : 'Complete verification'}
                <ArrowUpRight size={16} aria-hidden />
              </Link>
            ) : (
              <>
                <StartVerification billing={billing} label="Start verification" />
                <span className={s.fee}>{fee} one-time fee</span>
              </>
            )}
          </div>
        </div>
      </div>
      <div className={s.usage}>
        {allowances.map(({ key, Icon }) => {
          const used = data.counts[key] ?? 0;
          const limit = plans[data.current].limits[key];
          return (
            <div className={s.meter} key={key}>
              <span className={s.symbol}>
                <Icon size={20} aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <div className={s.meterLabel}>
                  <span>{labels[key]}</span>
                  <span>
                    {used >= limit && <small>{used > limit ? 'Over limit' : 'At limit'}</small>}
                    <strong>{used}</strong> of {limit}
                  </span>
                </div>
                <progress
                  aria-label={labels[key]}
                  aria-valuetext={`${used} of ${limit} used`}
                  value={Math.min(used, limit)}
                  max={limit}
                />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Journey({ status, reviewing }: { status: Status; reviewing: boolean }) {
  const { active, identity, pending, paid, review } = status;
  const steps = [
    {
      title: 'Choose ' + plans[verified].name,
      detail: 'Review the benefits and limits.',
      done: paid || pending || review || reviewing,
    },
    {
      title: 'Pay ' + fee + ' once',
      detail: pending
        ? 'Payment pending with Paystack.'
        : review
          ? 'Payment under review.'
          : paid
            ? 'Payment received.'
            : 'Pay securely with Paystack.',
      done: paid,
    },
    {
      title: 'Confirm your identity',
      detail: identity ? (
        'Your identity check is complete.'
      ) : (
        <>
          Check your ID or NIN in <Link href={profile}>your profile</Link>.
        </>
      ),
      done: identity,
    },
    {
      title: 'Get your tenant badge',
      detail: active
        ? 'Your verified tenant badge is active.'
        : 'Your badge appears after approval.',
      done: active,
    },
  ];
  const current = steps.findIndex((step) => !step.done);
  return (
    <section className={s.journey}>
      <h2>{active ? 'You’re verified' : 'How verification works'}</h2>
      <ol>
        {steps.map(({ title, detail, done }, i) => (
          <li key={title} aria-current={i === current ? 'step' : undefined} data-done={done}>
            <span className={s.step}>
              {done ? (
                <>
                  <Check size={16} aria-hidden />
                  <span className="sr-only">Completed</span>
                </>
              ) : (
                i + 1
              )}
            </span>
            <div>
              <strong>{title}</strong>
              <p>{detail}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className={s.note}>
        <Info size={16} aria-hidden />
        Payment alone doesn’t verify your identity or guarantee rental acceptance.
      </p>
    </section>
  );
}

function Comparison({
  data,
  status,
  billing,
}: {
  data: Account;
  status: Status;
  billing: BillingControls;
}) {
  return (
    <section className={s.comparison}>
      <h2>Compare plans</h2>
      <div className={s.plans}>
        {[free, verified].map((id) => {
          const plan = plans[id];
          const upgrade = id === verified;
          const Icon = upgrade ? BadgeCheck : UserRound;
          return (
            <article key={id} data-upgrade={upgrade}>
              <div className={s.planHeading}>
                <h3>
                  <Icon size={21} aria-hidden />
                  {plan.name}
                </h3>
                {data.current === id && <span className={s.tag}>Current plan</span>}
              </div>
              <p className={s.price}>
                <strong>{money(price(id, 'once'))}</strong>
                {upgrade ? 'One-time payment' : 'Free'}
              </p>
              <ul>
                {allowances.map(({ key }) => (
                  <li key={key}>
                    <Check size={16} aria-hidden />
                    <span>
                      <strong>{plan.limits[key]}</strong> {labels[key].toLowerCase()}
                    </span>
                  </li>
                ))}
                {plan.features.map((feature) => (
                  <li key={feature}>
                    <Check size={16} aria-hidden />
                    {feature}
                  </li>
                ))}
              </ul>
              {!upgrade ? (
                <a className={s.secondary} href="#saved-searches">
                  Manage saved searches
                </a>
              ) : status.paid ? (
                <Link className={s.primary} href={profile}>
                  {status.active ? 'View verification profile' : 'Complete verification'}
                  <ArrowUpRight size={16} aria-hidden />
                </Link>
              ) : status.review ? (
                <a className={s.secondary} href="#billing-history">
                  View payment history
                </a>
              ) : (
                <StartVerification billing={billing} label="Review verification" />
              )}
            </article>
          );
        })}
      </div>
      <p className={s.caption}>
        Your tenancy, payments, maintenance requests and receipts stay available on the free plan.
      </p>
    </section>
  );
}

function Loading() {
  return (
    <div className={s.skeleton} role="status" aria-label="Loading tenant verification">
      <div className={s.current} aria-hidden>
        <div className={s.banner}>
          <span />
          <span />
          <span />
        </div>
        <div className={s.usage}>
          <span />
          <span />
        </div>
      </div>
      <div className={s.layout} aria-hidden>
        <div className={s.journey}>
          <span />
          <span />
          <span />
          <span />
          <span />
        </div>
        <div className={s.comparison}>
          <span />
          <div className={s.plans}>
            <article />
            <article />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function TenantSubscriptionCenter({
  identityVerified,
}: {
  identityVerified: boolean;
}) {
  const billing = useSubscriptionCenter('tenant');
  const { query, order, notice, noticeKind, lastAction, busy } = billing;
  const data = query.data;
  const valid = data?.role === 'tenant' && [free, verified].includes(data.current);
  const status = valid ? tenantStatus(data, identityVerified) : null;
  const reviewing = !!(order && status && !status.paid && !status.pending && !status.review);
  const heading = useRef<HTMLHeadingElement>(null);
  const payment = useRef<HTMLDivElement>(null);
  const wasReviewing = useRef(false);
  const searchAction = lastAction === 'save' || lastAction === 'remove';
  const checking = busy && lastAction === 'verify';
  const confirmed = status?.paid && lastAction === 'verify' && !busy && noticeKind === 'success';
  // The pending invoice can settle on a later poll, after the last manual check.
  const settled = lastAction === 'verify' && noticeKind === 'warning' && !status?.pending;
  const paymentNotice = searchAction || confirmed || checking || settled ? '' : notice;

  useEffect(() => {
    if (confirmed || reviewing !== wasReviewing.current || paymentNotice) {
      const target = confirmed ? heading.current : payment.current;
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: 'start' });
    }
    wasReviewing.current = reviewing;
  }, [confirmed, reviewing, paymentNotice]);

  return (
    <section aria-labelledby="tenant-verification-title" className={s.page}>
      <header className={s.heading}>
        <div>
          <h1 id="tenant-verification-title" ref={heading} tabIndex={-1}>
            Tenant verification
          </h1>
          <p>
            Verified tenants can save more searches, apply for more homes and display an identity
            badge.
          </p>
        </div>
        {valid && (
          <a className={s.secondary} href="#billing-history">
            <ReceiptText size={17} aria-hidden />
            Billing history
          </a>
        )}
      </header>
      {checking && (
        <p className={s.notice} data-tone="warning" role="status">
          <Clock3 size={17} aria-hidden />
          Checking payment…
        </p>
      )}
      {confirmed && (
        <span className="sr-only" role="status">
          {notice}
        </span>
      )}
      {(query.isError || (data && !valid)) && (
        <div className={s.notice} data-tone="error" role="alert">
          <CircleAlert size={18} aria-hidden />
          <span>We couldn’t {valid ? 'refresh' : 'load'} your verification details.</span>
          <button
            className={s.secondary}
            disabled={query.isFetching}
            onClick={() => query.refetch()}
          >
            <RefreshCw size={15} aria-hidden />
            {query.isFetching ? 'Retrying…' : 'Retry'}
          </button>
        </div>
      )}
      {!data && !query.isError && <Loading />}
      {data && status && (
        <>
          <CurrentPlan data={data} billing={billing} status={status} reviewing={reviewing} />
          <div className={s.layout} data-transaction={!!data.pending || reviewing || status.review}>
            <Journey status={status} reviewing={reviewing} />
            <div ref={payment} id="verification-payment" tabIndex={-1} className={s.payment}>
              {paymentNotice && (
                <div
                  className={s.notice}
                  data-tone={noticeKind}
                  role={noticeKind === 'error' ? 'alert' : 'status'}
                >
                  {noticeKind === 'success' ? (
                    <CircleCheck size={17} aria-hidden />
                  ) : (
                    <CircleAlert size={17} aria-hidden />
                  )}
                  {paymentNotice}
                </div>
              )}
              {status.review && (
                <p className={s.notice} data-tone="warning" role="status">
                  <Clock3 size={18} aria-hidden />
                  <span>
                    Your payment is under review. Please don’t pay again.{' '}
                    <Link href="/dashboard/tenant/support">Contact support</Link> for help.
                  </span>
                </p>
              )}
              {data.pending ? (
                <PendingPayment pending={data.pending} billing={billing} />
              ) : reviewing && order ? (
                <PaymentReview order={order} billing={billing} identityVerified={status.identity} />
              ) : (
                <Comparison data={data} status={status} billing={billing} />
              )}
            </div>
          </div>
          <SavedSearches searches={data.searches} billing={billing} />
          <BillingHistory invoices={data.invoices} />
        </>
      )}
    </section>
  );
}
