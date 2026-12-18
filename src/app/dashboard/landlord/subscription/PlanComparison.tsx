import { useState, type RefObject } from 'react';
import { ArrowRight, Building2, Check, ChevronDown, House, Landmark } from 'lucide-react';
import { type Account, type BillingControls, date } from '@/components/useSubscriptionCenter';
import { labels, money, plans, price, rolePlans } from '@/lib/plans';
import { ConfirmAction } from './ConfirmAction';
import { metrics } from './capacity';
import s from '../_portfolio/workspace.module.css';
import b from './billing.module.css';

const ids = rolePlans('landlord');
const [free, pro] = ids;
const useCases = ['For a small portfolio', 'For growing portfolios', 'For larger property teams'];
const icons = [House, Building2, Landmark];

type Props = { data: Account; billing: BillingControls; active: boolean };

function PlanAction({ id, data, billing, active }: Props & { id: string }) {
  const { busy, run, annual } = billing;
  const { account: a, current } = data;
  const plan = plans[id];
  const cadence = annual ? 'annual' : 'monthly';
  const same = current === id;
  const currentLabel = (
    <span className={b.selected}>
      <Check size={16} aria-hidden />
      Current plan
    </span>
  );

  if (id === free) {
    if (same) return currentLabel;
    return (
      <p>{a?.autoRenew ? 'Cancel renewal to return to Free.' : 'Free limits apply at expiry.'}</p>
    );
  }

  if (active && a && (a.cadence !== cadence || plan.monthly <= plans[a.plan].monthly)) {
    const unchanged = same && a.cadence === cadence;
    if (unchanged && a.autoRenew && !a.nextPlan) return currentLabel;
    if (a.nextPlan === id && a.nextCadence === cadence) {
      return (
        <span className={b.selected}>
          <Check size={16} aria-hidden />
          Scheduled
        </span>
      );
    }
    if (!a.canSchedule) {
      return (
        <>
          {unchanged && currentLabel}
          <p>No reusable card. Choose this plan when your paid period ends.</p>
        </>
      );
    }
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
        title={`Schedule ${plan.name}?`}
        action="Schedule renewal"
        trigger={
          <button className={s.btn} disabled={busy}>
            {unchanged ? 'Schedule renewal' : 'Schedule at renewal'}
          </button>
        }
        onConfirm={() => run('schedule', { plan: id, cadence })}
      >
        Your current plan stays in place until {date(a.end)}. From then, your saved card will be
        charged {money(price(id, cadence))} {cadence === 'annual' ? 'each year' : 'each month'} plus
        applicable VAT. This enables automatic renewal
        {a.nextPlan ? ' and replaces the scheduled change' : ''}.
      </ConfirmAction>
    );
  }

  const action = same
    ? a?.cadence === 'trial'
      ? 'Review purchase'
      : 'Review renewal'
    : plan.monthly > plans[current].monthly
      ? 'Review upgrade'
      : 'Review plan';
  return (
    <>
      <button
        disabled={busy}
        className={id === pro || current !== free ? s.primary : s.btn}
        aria-label={`${action} · ${plan.name}`}
        onClick={() => run('quote', { plan: id, cadence })}
      >
        {action}
        <ArrowRight size={15} aria-hidden />
      </button>
      {id === pro && !a && (
        <button disabled={busy} className={s.link} onClick={() => run('trial', { plan: id })}>
          Try free for 14 days
        </button>
      )}
    </>
  );
}

function PlanRow({ id, index, ...props }: Props & { id: string; index: number }) {
  const [expanded, setExpanded] = useState(false);
  const {
    billing: { annual },
    data,
  } = props;
  const plan = plans[id];
  const Icon = icons[index];
  const cadence = annual ? 'annual' : 'monthly';
  const cost = price(id, cadence);
  const current = data.current === id && data.account;
  const recommended =
    id === pro &&
    data.current === free &&
    metrics.every(([key]) => (data.counts[key] ?? 0) <= plan.limits[key]);

  return (
    <article className={b.plan} data-recommended={recommended}>
      <div className={b.planRow}>
        <div className={b.identity}>
          <div className={b.planIcon}>
            <Icon size={22} aria-hidden />
          </div>
          <div>
            <div className={b.name}>
              <h3>{plan.name}</h3>
              {recommended && (
                <span className={b.badge} data-tone="success">
                  Recommended
                </span>
              )}
              {current &&
                (!current.autoRenew ||
                  current.nextPlan ||
                  current.cadence !== cadence ||
                  !props.active) && (
                  <span className={b.badge}>
                    {current.cadence === 'trial' ? 'Trial' : `Current · ${current.cadence}`}
                  </span>
                )}
            </div>
            <p>{useCases[index]}</p>
          </div>
        </div>
        <div className={b.price}>
          <strong>{money(cost)}</strong> / {annual ? 'year' : 'month'}
          {annual && !!cost && <p>Save {money(price(id, 'monthly') * 12 - cost)} a year</p>}
        </div>
        <div className={b.allowance}>
          <p>
            {plan.limits.properties} properties · {plan.limits.listings} active listings
          </p>
          <button
            className={s.link}
            aria-expanded={expanded}
            aria-controls={id + '-details'}
            aria-label={plan.name + ' limits and features'}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? 'Hide details' : 'Limits & features'}
            <ChevronDown size={15} aria-hidden />
          </button>
        </div>
        <div className={b.actions}>
          <PlanAction {...props} id={id} />
        </div>
      </div>
      <div id={id + '-details'} className={b.details} hidden={!expanded}>
        <dl>
          {metrics.map(([key]) => (
            <div key={key}>
              <dt>{labels[key]}</dt>
              <dd>{plan.limits[key]}</dd>
            </div>
          ))}
        </dl>
        <ul>
          {plan.features.map((feature) => (
            <li key={feature}>
              <Check size={15} aria-hidden />
              {feature}
            </li>
          ))}
        </ul>
      </div>
    </article>
  );
}

export function PlanComparison({
  heading,
  ...props
}: Props & { heading: RefObject<HTMLHeadingElement> }) {
  const {
    billing: { annual, setAnnual, busy },
    active,
    data,
  } = props;
  return (
    <section className={b.compare}>
      <div className={b.heading}>
        <h2 ref={heading} tabIndex={-1}>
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
      <div className={b.panel}>
        {ids.map((id, index) => (
          <PlanRow key={id} {...props} id={id} index={index} />
        ))}
      </div>
      <p>
        Prices exclude applicable VAT.{' '}
        {active
          ? 'Downgrades and billing cycle changes start at renewal so you keep the time you’ve paid for.'
          : !data.account
            ? 'The trial ends automatically without a charge.'
            : data.account.cadence === 'trial' && data.current !== free
              ? 'Buying a plan ends your trial and starts paid access immediately.'
              : 'Paid access starts when payment is confirmed.'}
      </p>
    </section>
  );
}
