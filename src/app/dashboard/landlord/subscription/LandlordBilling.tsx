'use client';

import { useEffect, useRef } from 'react';
import {
  ArrowDown,
  CalendarDays,
  CircleAlert,
  CircleCheck,
  Clock3,
  CreditCard,
  Info,
  ReceiptText,
  RefreshCw,
  RotateCw,
  TriangleAlert,
} from 'lucide-react';
import {
  type Account,
  type BillingControls,
  date,
  useSubscriptionCenter,
} from '@/components/useSubscriptionCenter';
import { labels, money, plans, price } from '@/lib/plans';
import { ConfirmAction } from './ConfirmAction';
import { metrics } from './capacity';
import { PlanComparison } from './PlanComparison';
import { BillingHistory, PendingPayment, Review } from './Payments';
import s from '../_portfolio/workspace.module.css';
import b from './billing.module.css';

function accountStatus({ current, account }: Account) {
  if (!account) return 'Free plan';
  if (current !== account.plan || account.cadence === 'expired') return 'Expired';
  if (account.cadence === 'trial') return 'Trial';
  return new Date(account.end) > new Date() ? 'Active' : 'Renewal due';
}

function accessNote({ account, pending }: Account, status: string) {
  if (!account) return 'No payment is due. Upgrade as your portfolio grows.';
  if (status === 'Expired') return `${plans[account.plan].name} ended. Free limits now apply.`;
  if (status === 'Renewal due') {
    return pending
      ? 'Check the pending payment before retrying your renewal.'
      : 'Retry payment during the seven-day grace period to keep your plan.';
  }
  if (status === 'Trial')
    return 'Your trial ends without a charge. Free limits apply unless you buy a plan.';
  return account.autoRenew
    ? 'If you cancel, access continues through the paid period.'
    : 'Free limits apply when your paid period ends unless you renew.';
}

function CurrentPlan({
  data,
  billing,
  status,
}: {
  data: Account;
  billing: BillingControls;
  status: string;
}) {
  const { current, account: a } = data;
  const plan = plans[current];
  const trial = status === 'Trial';
  const due = status === 'Renewal due';
  const expired = status === 'Expired';
  const next = a?.nextPlan || current;
  const cadence = a?.nextCadence || a?.cadence || 'monthly';
  const dateLabel = expired
    ? 'Ended'
    : trial
      ? 'Trial ends'
      : due
        ? 'Renewal due'
        : a?.autoRenew
          ? 'Renews'
          : 'Paid through';

  return (
    <section className={b.current} aria-label="Current plan">
      <div className={b.cover} data-paid={!!plan.monthly}>
        <p>
          <CreditCard size={17} aria-hidden />
          Current plan
        </p>
        <h2>{plan.name}</h2>
        <div className={b.rate}>
          <strong>{money(trial ? 0 : price(current, a?.cadence || 'monthly'))}</strong>
          {trial ? 'during trial' : a?.cadence === 'annual' && !expired ? '/ year' : '/ month'}
        </div>
      </div>
      <div className={b.terms}>
        <div>
          <CalendarDays size={16} aria-hidden />
          {a ? (
            <>
              {dateLabel} <strong>{date(a.end)}</strong>
            </>
          ) : (
            'No expiry date'
          )}
        </div>
        <div>
          <RefreshCw size={16} aria-hidden />
          Auto-renew <strong>{a?.autoRenew ? 'On' : 'Off'}</strong>
          {a?.autoRenew && (
            <ConfirmAction
              title="Cancel automatic renewal?"
              action="Cancel renewal"
              trigger={<button disabled={billing.busy || !!data.pending}>Cancel renewal</button>}
              onConfirm={() => billing.run('cancel')}
            >
              {due
                ? 'Your paid period has ended. Free limits will apply immediately.'
                : `You keep ${plan.name} through ${date(a.end)}. Free limits apply after that.`}
              {a.nextPlan && ' This also removes your scheduled change.'} Your records stay
              accessible.
            </ConfirmAction>
          )}
        </div>
        {a?.autoRenew && !expired && (
          <p>
            {a.nextPlan ? `Scheduled · ${plans[next].name} · ` : 'Renewal amount · '}
            {money(price(next, cadence))} {a.nextPlan && cadence} plus applicable VAT.
          </p>
        )}
        <p>{accessNote(data, status)}</p>
      </div>
    </section>
  );
}

function Capacity({ data }: { data: Account }) {
  const limits = plans[data.current].limits;
  return (
    <section className={`${b.panel} ${b.capacity}`}>
      <h2>Portfolio capacity</h2>
      <div className={b.meters}>
        {metrics.map(([key, Icon]) => {
          const used = data.counts[key] ?? 0;
          const limit = limits[key];
          const warning =
            used > limit
              ? 'Over limit'
              : used === limit
                ? 'At limit'
                : used >= limit * 0.8
                  ? 'Near limit'
                  : '';
          return (
            <div key={key} className={b.metric} data-warning={!!warning}>
              <div>
                <Icon size={16} aria-hidden />
                {labels[key]}
                <span>
                  <strong>{used}</strong> / {limit}
                </span>
              </div>
              <progress
                aria-label={labels[key]}
                aria-valuetext={`${used} of ${limit} ${warning}`.trim()}
                value={Math.min(used, limit)}
                max={limit}
              />
              {warning && (
                <p>
                  <TriangleAlert size={13} aria-hidden />
                  {warning}
                </p>
              )}
            </div>
          );
        })}
      </div>
      <p className={b.tip}>
        <Info size={16} aria-hidden />
        At a limit, free up a slot or upgrade to add more. Existing records stay accessible.
      </p>
    </section>
  );
}

function BillingHelp() {
  return (
    <section className={b.help}>
      <h2>How plan changes work</h2>
      <div>
        <p>
          <strong>Upgrades and downgrades</strong>Same-cycle upgrades are prorated for the time
          left. Downgrades and billing cycle changes start at renewal.
        </p>
        <p>
          <strong>Annual billing and VAT</strong>Annual plans save 15% compared with 12 monthly
          payments. Prices exclude applicable VAT.
        </p>
        <p>
          <strong>Optional auto-renewal</strong>Cancel before renewal to keep access through the
          paid period. Failed renewals have a seven-day grace period.
        </p>
      </div>
    </section>
  );
}

function Loading() {
  return (
    <div className={b.skeleton} role="status" aria-label="Loading your subscription">
      <div className={b.overview} aria-hidden>
        <div />
        <div />
      </div>
      <div aria-hidden />
    </div>
  );
}

export default function LandlordBilling() {
  const billing = useSubscriptionCenter();
  const { query, order, notice, noticeKind, busy } = billing;
  const data = query.data;
  const status = data && accountStatus(data);
  const attention = status === 'Renewal due' || status === 'Expired';
  const StatusIcon = attention || status === 'Trial' ? Clock3 : CircleCheck;
  const NoticeIcon = noticeKind === 'success' ? CircleCheck : CircleAlert;
  const comparison = useRef<HTMLHeadingElement>(null);
  const review = useRef<HTMLHeadingElement>(null);
  const reviewing = !!(data && !data.pending && order);
  const wasReviewing = useRef(false);

  useEffect(() => {
    if (reviewing || wasReviewing.current) {
      const heading = reviewing ? review.current : comparison.current;
      heading?.focus({ preventScroll: true });
      heading?.scrollIntoView({ block: 'start' });
    }
    wasReviewing.current = reviewing;
  }, [reviewing]);

  return (
    <div className={`${s.workspace} ${b.page}`}>
      <header className={b.header}>
        <div>
          <div className={b.title}>
            <h1>Plan &amp; billing</h1>
            {status && (
              <span className={b.badge} data-tone={attention ? 'warning' : 'success'}>
                <StatusIcon size={14} aria-hidden />
                {status}
              </span>
            )}
          </div>
          <p>Manage your subscription and track capacity across your property portfolio.</p>
        </div>
        {data && (
          <a href="#billing-history" className={s.btn}>
            <ReceiptText size={16} aria-hidden />
            Billing history
            <ArrowDown size={14} aria-hidden />
          </a>
        )}
      </header>
      {notice && (
        <div
          className={b.notice}
          role={noticeKind === 'error' ? 'alert' : 'status'}
          data-tone={noticeKind}
        >
          <NoticeIcon size={18} aria-hidden />
          {notice}
        </div>
      )}
      {busy && (
        <span className="sr-only" role="status">
          Updating billing…
        </span>
      )}
      {!data ? (
        query.isError ? (
          <div role="alert" className={b.notice} data-tone="error">
            <CircleAlert size={18} aria-hidden />
            Unable to load billing.
            <button className={s.btn} onClick={() => query.refetch()} disabled={query.isFetching}>
              <RotateCw size={16} aria-hidden />
              Retry
            </button>
          </div>
        ) : (
          <Loading />
        )
      ) : (
        <>
          {data.pending && <PendingPayment pending={data.pending} billing={billing} />}
          <div className={b.overview}>
            <CurrentPlan data={data} status={status!} billing={billing} />
            <Capacity data={data} />
          </div>
          {!data.pending &&
            (order ? (
              <Review order={order} data={data} billing={billing} heading={review} />
            ) : (
              <PlanComparison
                data={data}
                billing={billing}
                active={status === 'Active'}
                heading={comparison}
              />
            ))}
          <BillingHistory invoices={data.invoices} />
          <BillingHelp />
        </>
      )}
    </div>
  );
}
