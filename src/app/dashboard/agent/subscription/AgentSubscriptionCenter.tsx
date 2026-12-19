'use client';

import { useEffect, useRef } from 'react';
import {
  ArrowDown,
  CircleAlert,
  CircleCheck,
  Clock3,
  LoaderCircle,
  ReceiptText,
  RotateCw,
  X,
} from 'lucide-react';
import { useSubscriptionCenter } from '@/components/useSubscriptionCenter';
import { BillingHistory, PendingPayment, Review } from '../../landlord/subscription/Payments';
import ui from '../../landlord/_portfolio/workspace.module.css';
import b from '../../landlord/subscription/billing.module.css';
import { accountStatus, metrics } from './agentPlans';
import { CurrentPlan, Capacity } from './Overview';
import { PlanComparison } from './PlanComparison';
import s from './agent.module.css';

function BillingRules() {
  return (
    <section className={b.help}>
      <h2>How agent plans work</h2>
      <div>
        <p>
          <strong>Monthly allowances</strong>
          Leads and boosts reset on the first of every month, Lagos time. A boost features one
          assigned listing for seven days.
        </p>
        <p>
          <strong>Pricing and changes</strong>
          Annual billing saves 15%. Prices exclude applicable VAT. Upgrades may be prorated.
          Scheduled changes start at renewal and require a reusable card.
        </p>
        <p>
          <strong>Renewal and expiry</strong>
          Auto-renew is optional. Failed renewals have a seven-day grace period. At expiry, Free
          limits apply and existing records stay accessible.
        </p>
      </div>
    </section>
  );
}

function Loading() {
  return (
    <div className={b.skeleton} role="status" aria-label="Loading your subscription">
      <div className={s.overview} aria-hidden>
        <div className={b.panel}>
          <div className={s.cover} />
        </div>
        <div className={b.panel}>
          <div className={s.metrics}>
            {metrics.map(([key]) => (
              <div key={key} />
            ))}
          </div>
        </div>
      </div>
      <div aria-hidden />
    </div>
  );
}

export default function AgentSubscriptionCenter() {
  const billing = useSubscriptionCenter();
  const { query, notice, noticeKind, setNotice, busy, order, setOrder } = billing;
  const data = query.data;
  const status = data && accountStatus(data);
  const attention = status === 'Renewal due' || status === 'Expired' || status === 'Auto-renew off';
  const StatusIcon = attention || status === 'Trial' ? Clock3 : CircleCheck;
  const NoticeIcon = noticeKind === 'success' ? CircleCheck : CircleAlert;
  const heading = useRef<HTMLHeadingElement>(null);
  const reviewing = !!(data && !data.pending && order);
  const wasReviewing = useRef(false);

  useEffect(() => {
    if (data?.pending && order) setOrder(null);
    if (reviewing !== wasReviewing.current) {
      heading.current?.focus({ preventScroll: true });
      heading.current?.scrollIntoView({ block: 'start' });
      wasReviewing.current = reviewing;
    }
  }, [reviewing, data?.pending, order, setOrder]);

  return (
    <main id="main-content" className={`${ui.workspace} ${b.page} ${s.page}`}>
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
          <p>Manage your listing capacity, lead allowance, boosts, and team access.</p>
        </div>
        {data && (
          <a className={ui.btn} href="#billing-history">
            <ReceiptText size={16} aria-hidden />
            Billing history <ArrowDown size={14} aria-hidden />
          </a>
        )}
      </header>
      {notice && (
        <div
          className={b.notice}
          data-tone={noticeKind}
          role={noticeKind === 'error' ? 'alert' : 'status'}
        >
          <NoticeIcon size={18} aria-hidden />
          {notice}
          <button className={s.dismiss} onClick={() => setNotice('')} aria-label="Dismiss notice">
            <X size={17} aria-hidden />
          </button>
        </div>
      )}
      {busy && !notice && (
        <div role="status" className={b.notice} data-tone="success">
          <LoaderCircle className="motion-safe:animate-spin" size={17} aria-hidden />
          Updating billing…
        </div>
      )}
      {query.isError && (
        <div role="alert" className={b.notice} data-tone="error">
          <CircleAlert size={18} aria-hidden />
          {data
            ? 'Unable to refresh billing. Your usage may be out of date.'
            : 'Unable to load billing.'}
          <button className={ui.btn} onClick={() => query.refetch()} disabled={query.isFetching}>
            <RotateCw size={16} aria-hidden />
            Retry
          </button>
        </div>
      )}
      {data && status ? (
        <>
          {data.pending && <PendingPayment pending={data.pending} billing={billing} />}
          <div className={s.overview}>
            <CurrentPlan data={data} billing={billing} status={status} />
            <Capacity data={data} billing={billing} />
          </div>
          {!data.pending &&
            (order ? (
              <Review order={order} data={data} billing={billing} heading={heading} />
            ) : (
              <PlanComparison data={data} billing={billing} status={status} heading={heading} />
            ))}
          <BillingHistory invoices={data.invoices} />
          <BillingRules />
        </>
      ) : (
        !query.isError && <Loading />
      )}
    </main>
  );
}
