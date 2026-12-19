'use client';

import { useEffect, useRef } from 'react';
import {
  ArrowDown,
  CircleAlert,
  CircleCheck,
  Clock3,
  History,
  LoaderCircle,
  RotateCw,
  X,
} from 'lucide-react';
import { date, useSubscriptionCenter } from '@/components/useSubscriptionCenter';
import { accountState, annualSaving, metrics } from './estatePlans';
import { Capacity, CurrentPlan, ResidentFees } from './Overview';
import { BillingHistory, PendingPayment, Review } from './Payments';
import { PlanComparison } from './PlanComparison';
import s from './billing.module.css';

function BillingRules() {
  return (
    <section className={s.rules}>
      <h2>How estate plans work</h2>
      <div>
        <p>
          <strong>Shared limits</strong>One subscription covers all organizations you own. Members
          use your shared estate limits. At a limit, free a slot or upgrade to add more.
        </p>
        <p>
          <strong>Pricing and fees</strong>Annual billing saves {annualSaving}% over 12 monthly
          payments. Prices exclude applicable VAT. Resident service-charge collection fees are
          separate.
        </p>
        <p>
          <strong>Plan changes</strong>Upgrades on the same billing cycle are prorated for the time
          left. Scheduled changes take effect at renewal if your usage still fits the new limits.
        </p>
        <p>
          <strong>Renewal and expiry</strong>Auto-renew is optional. Cancel to keep access through
          the paid period. Failed renewals have a seven-day grace period. At expiry, Free limits
          apply and existing records stay accessible.
        </p>
      </div>
    </section>
  );
}

function Loading() {
  return (
    <div role="status" aria-label="Loading estate billing" className={s.skeleton}>
      <div className={s.overview} aria-hidden>
        <div className={s.panel}>
          <div className={s.cover} />
          <span />
          <span />
        </div>
        <div className={`${s.panel} ${s.capacity}`}>
          <span />
          <div className={s.meters}>
            {metrics.map(([key]) => (
              <span key={key} />
            ))}
          </div>
          <span />
        </div>
      </div>
      <div className={s.panel} aria-hidden>
        <span />
        <span />
      </div>
      <div className={s.panel} aria-hidden>
        <span />
        <span />
        <span />
      </div>
    </div>
  );
}

export default function EstateManagerSubscriptionCenter() {
  const billing = useSubscriptionCenter();
  const { query, busy, notice, noticeKind, setNotice, order } = billing;
  const data = query.data;
  const status = data && accountState(data);
  const warning = status === 'Renewal due' || status === 'Expired';
  const StateIcon = warning || status === 'Trial' ? Clock3 : CircleCheck;
  const NoticeIcon = noticeKind === 'success' ? CircleCheck : CircleAlert;
  const reviewing = !!(data && !data.pending && order);
  const changing = useRef<HTMLDivElement>(null);
  const wasReviewing = useRef(false);

  useEffect(() => {
    if (reviewing !== wasReviewing.current) {
      changing.current?.focus({ preventScroll: true });
      changing.current?.scrollIntoView({ block: 'start' });
      wasReviewing.current = reviewing;
    }
  }, [reviewing]);

  return (
    <div className={s.page}>
      <header className="em-heading">
        <div>
          <div className={s.inline}>
            <h1>Estate plan &amp; billing</h1>
            {status && (
              <span className={s.inline}>
                <span className={s.badge} data-tone={warning ? 'warning' : 'success'}>
                  <StateIcon size={14} aria-hidden />
                  {status}
                </span>
                {data?.account && (status === 'Active' || status === 'Auto-renew off') && (
                  <span className={s.date}>
                    {status === 'Active' ? 'Renews' : 'Paid through'} {date(data.account.end)}
                  </span>
                )}
              </span>
            )}
          </div>
          <p>One plan covers the estates and organizations you manage.</p>
        </div>
        {data && (
          <div className={s.actions}>
            <a href="#billing-history" className={s.button}>
              <History size={16} aria-hidden />
              Billing history
            </a>
            {!data.pending && (
              <a href="#plan-options" className={s.primary}>
                {reviewing ? 'Review payment' : 'Compare plans'}
                <ArrowDown size={15} aria-hidden />
              </a>
            )}
          </div>
        )}
      </header>

      {query.isError && (
        <div role="alert" className={s.notice} data-tone="error">
          <CircleAlert size={18} aria-hidden />
          {data
            ? 'Unable to refresh billing. Displayed details may be out of date.'
            : 'Unable to load billing.'}
          <button className={s.button} disabled={query.isFetching} onClick={() => query.refetch()}>
            <RotateCw size={15} aria-hidden />
            {query.isFetching ? 'Retrying…' : 'Retry'}
          </button>
        </div>
      )}
      {busy && (
        <div role="status" className={s.busy}>
          <LoaderCircle size={16} aria-hidden />
          Updating billing…
        </div>
      )}
      {notice && (
        <div
          className={s.notice}
          role={noticeKind === 'error' ? 'alert' : 'status'}
          data-tone={noticeKind}
        >
          <NoticeIcon size={18} aria-hidden />
          <span>{notice}</span>
          <button aria-label="Dismiss notice" onClick={() => setNotice('')}>
            <X size={16} aria-hidden />
          </button>
        </div>
      )}
      {data && status ? (
        <>
          {data.pending && <PendingPayment pending={data.pending} billing={billing} />}
          <div className={s.overview}>
            <CurrentPlan data={data} status={status} billing={billing} />
            <Capacity data={data} />
          </div>
          <ResidentFees current={data.current} />
          {!data.pending && (
            <div ref={changing} tabIndex={-1} id="plan-options" className={s.options}>
              {order ? (
                <Review order={order} data={data} billing={billing} />
              ) : (
                <PlanComparison
                  data={data}
                  billing={billing}
                  active={status === 'Active' || status === 'Auto-renew off'}
                />
              )}
            </div>
          )}
          <BillingHistory invoices={data.invoices} />
          <BillingRules />
        </>
      ) : (
        !query.isError && <Loading />
      )}
    </div>
  );
}
