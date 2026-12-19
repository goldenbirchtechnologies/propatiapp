import Link from 'next/link';
import { ArrowRight, ArrowUpRight, Check, CircleCheck } from 'lucide-react';
import { type Account, type BillingControls, date } from '@/components/useSubscriptionCenter';
import { labels, money, plans, price } from '@/lib/plans';
import { ConfirmAction } from './ConfirmAction';
import { annualSaving, collectionFee, estatePlans, free, metrics, starter } from './estatePlans';
import s from './billing.module.css';

type Props = { data: Account; billing: BillingControls; active: boolean };

function PlanAction({ id, data, billing, active }: Props & { id: string }) {
  const { current, account } = data;
  const { busy, annual, run } = billing;
  const cadence = annual ? 'annual' : 'monthly';
  const plan = plans[id];
  const same = current === id;
  const selected = (
    <span className={s.inline}>
      <CircleCheck size={16} aria-hidden />
      Current plan
    </span>
  );

  if (id === free) {
    if (same) return selected;
    return (
      <p>
        {account?.autoRenew ? 'Cancel renewal to return to Free.' : 'Free limits apply at expiry.'}
      </p>
    );
  }
  if (
    active &&
    account &&
    (account.cadence !== cadence || plan.monthly <= plans[account.plan].monthly)
  ) {
    if (same && account.cadence === cadence && account.autoRenew && !account.nextPlan)
      return selected;
    if (account.nextPlan === id && account.nextCadence === cadence) {
      return (
        <span className={s.inline}>
          <Check size={16} aria-hidden />
          Scheduled
        </span>
      );
    }
    if (!account.canSchedule)
      return <p>No reusable card. Choose this plan when your paid period ends.</p>;
    const exceeded = metrics.find(([key]) => data.counts[key] > plan.limits[key]);
    if (exceeded) {
      const [key] = exceeded;
      return (
        <p>
          Reduce {labels[key].toLowerCase()} to {plan.limits[key]} before scheduling.
        </p>
      );
    }
    return (
      <ConfirmAction
        title={`Schedule ${plan.name} at renewal?`}
        action="Schedule renewal"
        trigger={
          <button
            className={s.button}
            aria-label={`Schedule renewal · ${plan.name}`}
            disabled={busy}
          >
            Schedule renewal
          </button>
        }
        onConfirm={() => run('schedule', { plan: id, cadence })}
      >
        Keep {plans[current].name} until {date(account.end)}. Starting then, your saved card will be
        charged {money(price(id, cadence))} plus applicable VAT{' '}
        {annual ? 'each year' : 'each month'}. This turns on automatic renewal
        {account.nextPlan ? ' and replaces the scheduled change' : ''}. Your portfolio must still
        fit the new limits at renewal.
      </ConfirmAction>
    );
  }

  const label = same
    ? account?.cadence === 'trial'
      ? 'Review purchase'
      : 'Review renewal'
    : plan.monthly > plans[current].monthly
      ? 'Review upgrade'
      : 'Review plan';
  return (
    <>
      <button
        className={(id === starter && !account) || active ? s.primary : s.button}
        disabled={busy}
        aria-label={`${label} · ${plan.name}`}
        onClick={() => run('quote', { plan: id, cadence })}
      >
        {label} <ArrowRight size={15} aria-hidden />
      </button>
      {!account && id === starter && (
        <button className={s.link} disabled={busy} onClick={() => run('trial', { plan: id })}>
          Try free for 14 days
        </button>
      )}
    </>
  );
}

const rows = [...metrics.map(([key]) => labels[key]), 'Collection fee', 'Fee cap'];

export function PlanComparison(props: Props) {
  const {
    data,
    billing: { annual, setAnnual, busy },
    active,
  } = props;
  const cadence = annual ? 'annual' : 'monthly';
  return (
    <section aria-labelledby="estate-plans">
      <div className={s.bar}>
        <div>
          <h2 id="estate-plans">Compare plans</h2>
          <p>One subscription price across your portfolio, excluding applicable VAT.</p>
        </div>
        <div role="group" aria-label="Billing cycle" className={s.toggle}>
          <button disabled={busy} aria-pressed={!annual} onClick={() => setAnnual(false)}>
            Monthly
          </button>
          <button disabled={busy} aria-pressed={annual} onClick={() => setAnnual(true)}>
            Annual <span>Save {annualSaving}%</span>
          </button>
        </div>
      </div>
      <div className={`${s.matrix} ${s.panel}`}>
        <div className={s.rowLabels} aria-hidden>
          <strong>Estate plans</strong>
          <p>
            {active
              ? 'Downgrades and cycle changes start at renewal.'
              : !data.account
                ? 'The trial ends without a charge.'
                : 'Paid access starts on payment.'}
          </p>
          {rows.map((label) => (
            <span key={label}>{label}</span>
          ))}
          <strong>Core features</strong>
        </div>
        {estatePlans.map((id) => {
          const plan = plans[id];
          const current = data.current === id;
          const fee = collectionFee(id);
          const amount = price(id, cadence);
          const values = [
            ...metrics.map(([key]) => plan.limits[key].toLocaleString('en-NG')),
            fee.rate,
            fee.cap,
          ];
          return (
            <article key={id} className={s.column} aria-labelledby={id} data-current={current}>
              <div className={s.planName}>
                <h3 id={id}>
                  {plan.name}
                  {current ? (
                    <span>Current</span>
                  ) : (
                    !data.account && id === starter && <span>Recommended</span>
                  )}
                </h3>
                <p>
                  <strong>{money(amount)}</strong>
                  {plan.monthly > 0 && (annual ? ' / year' : ' / month')}
                </p>
                {annual && amount > 0 && (
                  <small>Save {money(12 * price(id, 'monthly') - amount)} a year</small>
                )}
              </div>
              <div className={s.action}>
                <PlanAction {...props} id={id} />
              </div>
              {rows.map((label, index) => (
                <p key={label} className={s.value}>
                  <span>{label}</span>
                  {values[index]}
                </p>
              ))}
              <ul aria-label="Core features">
                {plan.features.map((feature) => (
                  <li key={feature}>
                    <Check size={14} aria-hidden />
                    {feature}
                  </li>
                ))}
              </ul>
            </article>
          );
        })}
      </div>
      <p className={s.contact}>
        Portfolios above {plans.ESTATE_BUSINESS.limits.units} units require separate approval.
        <Link href="/contact-us" className={s.link}>
          Request a larger plan <ArrowUpRight size={15} aria-hidden />
        </Link>
      </p>
    </section>
  );
}
