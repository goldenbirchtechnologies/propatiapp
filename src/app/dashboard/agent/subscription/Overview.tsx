import { useState } from 'react';
import {
  ArrowDown,
  ArrowUpRight,
  CalendarDays,
  Layers3,
  RefreshCw,
  TriangleAlert,
  Zap,
} from 'lucide-react';
import { Skyline } from '@/components/agent/workspace/property-art';
import { type Account, type BillingControls, date } from '@/components/useSubscriptionCenter';
import { labels, money, plans, price } from '@/lib/plans';
import { ConfirmAction } from '../../landlord/subscription/ConfirmAction';
import ui from '../../landlord/_portfolio/workspace.module.css';
import b from '../../landlord/subscription/billing.module.css';
import { agency, metrics, pro, type Status } from './agentPlans';
import s from './agent.module.css';

type Props = { data: Account; billing: BillingControls };

function accessNote(status: Status) {
  switch (status) {
    case 'Free':
      return 'No payment required. Upgrade anytime.';
    case 'Trial':
      return 'Your trial ends without a charge. Buy a plan to keep your trial benefits.';
    case 'Expired':
      return 'Free limits now apply. You still have access to your records.';
    case 'Renewal due':
      return 'Renew within the seven-day grace period to keep your paid limits.';
    case 'Auto-renew off':
      return 'Free limits apply after this period unless you renew. Your records stay accessible.';
    case 'Active':
      return 'If you cancel, you keep paid access until the end of this period.';
  }
}

export function CurrentPlan({ data, billing, status }: Props & { status: Status }) {
  const { current, account, pending } = data;
  const plan = plans[current];
  const trial = status === 'Trial';
  const due = status === 'Renewal due';
  const expired = status === 'Expired';
  const next = account?.nextPlan || current;
  const interval = account?.nextCadence || account?.cadence || 'monthly';
  const dateLabel = trial
    ? 'Trial ends'
    : due
      ? 'Renewal due'
      : account?.autoRenew
        ? 'Renews'
        : 'Paid through';

  return (
    <section className={`${b.panel} ${s.current}`} aria-label="Current plan">
      <div className={s.cover}>
        <Skyline />
        <p>
          <Layers3 size={16} aria-hidden />
          Current plan
        </p>
        <h2>{plan.name}</h2>
        <div>
          <strong>{money(trial ? 0 : price(current, account?.cadence || 'monthly'))}</strong>{' '}
          {trial
            ? 'during trial'
            : account?.cadence === 'annual' && !expired
              ? '/ year'
              : '/ month'}
        </div>
      </div>
      <div className={s.terms}>
        <div>
          <CalendarDays size={16} aria-hidden />
          {account ? (
            <>
              {expired ? plans[account.plan].name + ' ended' : dateLabel}{' '}
              <strong>{date(account.end)}</strong>
            </>
          ) : (
            'No expiry date'
          )}
        </div>
        <div>
          <RefreshCw size={16} aria-hidden />
          Auto-renew <strong>{account?.autoRenew ? 'On' : 'Off'}</strong>
          {account?.autoRenew && (
            <ConfirmAction
              trigger={
                <button className={ui.link} disabled={billing.busy || !!pending || !!billing.order}>
                  Cancel renewal
                </button>
              }
              title="Cancel automatic renewal?"
              action="Cancel renewal"
              onConfirm={() => billing.run('cancel', {}, 'Automatic renewal is off.')}
            >
              {due || expired
                ? 'Your paid period has ended. Free limits will apply immediately.'
                : `You keep ${plan.name} through ${date(account.end)}. Free limits apply after that.`}
              {account.nextPlan && ' This also removes your scheduled change.'} Your records stay
              accessible.
            </ConfirmAction>
          )}
        </div>
        {account?.autoRenew && !expired && (
          <p>
            <strong>{account.nextPlan ? `Scheduled · ${plans[next].name}` : 'Renewal'}</strong>
            {' · '}
            {money(price(next, interval))} {interval} plus applicable VAT.
          </p>
        )}
        <p>{accessNote(status)}</p>
      </div>
    </section>
  );
}

function ListingBoosts({ data, billing }: Props) {
  const [selected, setSelected] = useState('');
  const limit = plans[data.current].limits.boosts;
  const available = Math.max(0, limit - (data.counts.boosts ?? 0));
  const listing = data.targets.find((target) => target.id === selected);
  const comparing = !billing.order && !data.pending;
  return (
    <section className={s.boosts} aria-labelledby="boost-title">
      <div className={s.boostIntro}>
        <span className={s.bolt}>
          <Zap size={21} aria-hidden />
        </span>
        <div>
          <div className={s.boostHeading}>
            <h2 id="boost-title">Listing boosts</h2>
            <span className={b.badge} data-tone={available ? 'success' : undefined}>
              {available} available
            </span>
          </div>
          <p>Feature an assigned listing for seven days.</p>
        </div>
      </div>
      {!limit ? (
        <div className={s.boostNote}>
          <p>
            Included with {plans[pro].name} and {plans[agency].name}.
          </p>
          {comparing && (
            <a className={ui.link} href="#compare-plans">
              Compare plans <ArrowDown size={14} aria-hidden />
            </a>
          )}
        </div>
      ) : !available ? (
        <p>
          All boosts used. Your {plans[data.current].name} allowance resets on the first of next
          month, Lagos time.
        </p>
      ) : !data.targets.length ? (
        <div className={s.boostNote}>
          <p>
            No active assigned listings. You need an active listing and assignment to use a boost.
          </p>
          <a className={ui.link} href="/dashboard/agent/listings">
            My listings <ArrowUpRight size={14} aria-hidden />
          </a>
        </div>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (!listing || billing.busy || billing.order) return;
            void billing.run(
              'boost',
              { reference: listing.id },
              'Listing featured for seven days.',
            );
          }}
        >
          <select
            name="listing"
            aria-label="Assigned listing"
            value={listing?.id ?? ''}
            onChange={(event) => setSelected(event.target.value)}
            disabled={billing.busy || !!billing.order}
            required
          >
            <option value="" disabled>
              Select an assigned listing
            </option>
            {data.targets.map(({ id, title }) => (
              <option key={id} value={id}>
                {title}
              </option>
            ))}
          </select>
          <button className={ui.primary} disabled={!listing || billing.busy || !!billing.order}>
            Use one boost <Zap size={15} aria-hidden />
          </button>
        </form>
      )}
    </section>
  );
}

export function Capacity({ data, billing }: Props) {
  const limits = plans[data.current].limits;
  return (
    <div className={`${b.panel} ${s.usage}`}>
      <section aria-labelledby="capacity-title">
        <h2 id="capacity-title">Agent capacity</h2>
        <div className={s.metrics}>
          {metrics.map(([key, Icon]) => {
            const used = data.counts[key] ?? 0;
            const limit = limits[key];
            const warning =
              used > limit
                ? 'Over limit'
                : !limit
                  ? ''
                  : used === limit
                    ? 'At limit'
                    : used >= 0.8 * limit
                      ? 'Near limit'
                      : '';
            const text = warning || (!limit ? 'Not included' : '');
            return (
              <div className={s.metric} key={key} data-warning={!!warning}>
                <div>
                  <Icon size={16} aria-hidden />
                  {labels[key]}
                </div>
                <p>
                  <strong>{used.toLocaleString('en-NG')}</strong> / {limit.toLocaleString('en-NG')}
                </p>
                <progress
                  aria-label={labels[key]}
                  aria-valuetext={`${used} of ${limit} ${text}`.trim()}
                  value={Math.min(used, limit || 1)}
                  max={limit || 1}
                />
                {text && (
                  <span>
                    {warning && <TriangleAlert size={13} aria-hidden />}
                    {text}
                  </span>
                )}
              </div>
            );
          })}
        </div>
        <p className={s.reset}>
          <RefreshCw size={14} aria-hidden />
          Leads and boosts reset on the first of each month, Lagos time.
        </p>
      </section>
      <ListingBoosts data={data} billing={billing} />
    </div>
  );
}
