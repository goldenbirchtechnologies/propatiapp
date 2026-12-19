import type { RefObject } from 'react';
import { ArrowRight, CalendarClock, Check } from 'lucide-react';
import { type Account, type BillingControls, date } from '@/components/useSubscriptionCenter';
import { labels, money, plans, price } from '@/lib/plans';
import { ConfirmAction } from '../../landlord/subscription/ConfirmAction';
import ui from '../../landlord/_portfolio/workspace.module.css';
import b from '../../landlord/subscription/billing.module.css';
import { agency, agentPlans, free, metrics, pro, type Status } from './agentPlans';
import s from './agent.module.css';

type Props = { data: Account; billing: BillingControls; status: Status };
const useCases = {
  [free]: 'For independent agents',
  [pro]: 'For growing teams',
  [agency]: 'For larger agencies',
};

function PlanAction({ id, data, billing, status }: Props & { id: string }) {
  const { account, current, counts } = data;
  const { busy, annual, run } = billing;
  const cadence = annual ? 'annual' : 'monthly';
  const plan = plans[id];
  const same = current === id;
  const paid = status === 'Active' || status === 'Auto-renew off';
  const selected = (
    <span className={s.selected}>
      <Check size={16} aria-hidden />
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

  const immediate =
    !paid || (account?.cadence === cadence && plan.monthly > plans[current].monthly);
  const action = same
    ? status === 'Trial'
      ? 'Review purchase'
      : 'Review renewal'
    : plan.monthly > plans[current].monthly
      ? 'Review upgrade'
      : 'Review plan';

  function schedule() {
    if (!account || !paid) return null;
    if (account.nextPlan === id && account.nextCadence === cadence) {
      return (
        <span className={s.selected}>
          <CalendarClock size={16} aria-hidden />
          Scheduled
        </span>
      );
    }
    if (same && account.cadence === cadence && account.autoRenew && !account.nextPlan)
      return selected;
    if (!account.canSchedule)
      return immediate ? null : (
        <p>No reusable card. Choose this plan when your paid period ends.</p>
      );

    const over = metrics.find(([key]) => counts[key] > plan.limits[key]);
    if (over) {
      const [key] = over;
      return (
        <p>
          Reduce {labels[key].toLowerCase()} to {plan.limits[key]} before scheduling.
        </p>
      );
    }
    return (
      <ConfirmAction
        title={`Schedule ${plan.name}?`}
        action="Schedule renewal"
        trigger={
          <button
            disabled={busy}
            className={immediate ? ui.link : ui.btn}
            aria-label={`Schedule renewal · ${plan.name} · ${cadence}`}
          >
            Schedule renewal
          </button>
        }
        onConfirm={() =>
          run('schedule', { plan: id, cadence }, `${plan.name} scheduled for ${date(account.end)}.`)
        }
      >
        You keep {plans[current].name} until {date(account.end)}. Starting then, your saved card
        will be charged {money(price(id, cadence))} plus applicable VAT{' '}
        {annual ? 'each year' : 'each month'}. This enables automatic renewal
        {account.nextPlan ? ' and replaces your scheduled change' : ''}.
      </ConfirmAction>
    );
  }

  return (
    <>
      {immediate && (
        <button
          disabled={busy}
          className={id === pro || current !== free ? ui.primary : ui.btn}
          aria-label={`${action} · ${plan.name}`}
          onClick={() => run('quote', { plan: id, cadence })}
        >
          {action} <ArrowRight size={15} aria-hidden />
        </button>
      )}
      {schedule()}
      {id === pro && !account && (
        <button
          disabled={busy}
          className={ui.link}
          onClick={() => run('trial', { plan: id }, 'Your 14-day Agent Pro trial has started.')}
        >
          Try free for 14 days
        </button>
      )}
    </>
  );
}

export function PlanComparison({
  heading,
  ...props
}: Props & { heading: RefObject<HTMLHeadingElement> }) {
  const {
    data,
    billing: { annual, setAnnual, busy },
    status,
  } = props;
  const cadence = annual ? 'annual' : 'monthly';
  const paid = status === 'Active' || status === 'Auto-renew off';

  return (
    <section className={b.compare} aria-labelledby="compare-plans">
      <div className={b.heading}>
        <h2 ref={heading} id="compare-plans" tabIndex={-1}>
          Compare plans
        </h2>
        <div className={b.toggle} role="group" aria-label="Billing cycle">
          <button disabled={busy} aria-pressed={!annual} onClick={() => setAnnual(false)}>
            Monthly
          </button>
          <button disabled={busy} aria-pressed={annual} onClick={() => setAnnual(true)}>
            Annual <span>Save 15%</span>
          </button>
        </div>
      </div>
      <div className={`${b.panel} ${s.matrix}`}>
        <div className={s.legend} aria-hidden>
          <div>Agent plan</div>
          <div>{annual ? 'Annual' : 'Monthly'} price</div>
          {metrics.map(([key, Icon]) => (
            <div key={key}>
              <Icon size={16} />
              {labels[key]}
            </div>
          ))}
          <div>Included features</div>
          <div />
        </div>
        {agentPlans.map((id) => {
          const plan = plans[id];
          const cost = price(id, cadence);
          const recommended =
            id === pro &&
            data.current === free &&
            metrics.every(([key]) => (data.counts[key] ?? 0) <= plan.limits[key]);
          return (
            <article key={id} className={s.plan} data-recommended={recommended}>
              <header>
                <div>
                  <h3>{plan.name}</h3>
                  {recommended && (
                    <span className={b.badge} data-tone="success">
                      Recommended
                    </span>
                  )}
                  {data.current === id && (
                    <span className={b.badge}>
                      {id === free
                        ? 'Current'
                        : status === 'Trial'
                          ? 'Trial'
                          : `Current · ${data.account?.cadence}`}
                    </span>
                  )}
                </div>
                <p>{useCases[id]}</p>
              </header>
              <div className={s.price}>
                <strong>{money(cost)}</strong> / {annual ? 'year' : 'month'}
                {annual && cost > 0 && <p>Save {money(price(id, 'monthly') * 12 - cost)} a year</p>}
              </div>
              {metrics.map(([key]) => (
                <div key={key} className={s.limit}>
                  <span>{labels[key]}</span>
                  <strong>{plan.limits[key].toLocaleString('en-NG')}</strong>
                </div>
              ))}
              <ul>
                {plan.features.map((feature) => (
                  <li key={feature}>
                    <Check size={15} aria-hidden />
                    {feature}
                  </li>
                ))}
              </ul>
              <div className={s.actions}>
                <PlanAction {...props} id={id} />
              </div>
            </article>
          );
        })}
      </div>
      <p>
        Prices exclude applicable VAT.{' '}
        {paid
          ? 'Upgrade now on the same billing cycle and pay the prorated difference. Downgrades and cycle changes start at renewal.'
          : status === 'Trial'
            ? 'Buying a plan ends your trial and starts paid access immediately.'
            : !data.account
              ? 'The trial ends automatically without a charge.'
              : 'Access starts when payment is confirmed.'}
      </p>
    </section>
  );
}
