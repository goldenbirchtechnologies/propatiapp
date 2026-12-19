import {
  CalendarDays,
  CreditCard,
  Info,
  RefreshCw,
  TriangleAlert,
  ReceiptText,
} from 'lucide-react';
import { type Account, type BillingControls, date } from '@/components/useSubscriptionCenter';
import { labels, money, plans, price } from '@/lib/plans';
import { ConfirmAction } from './ConfirmAction';
import { type AccountState, collectionFee, estatePlans, metrics } from './estatePlans';
import s from './billing.module.css';

export function CurrentPlan({
  data,
  status,
  billing,
}: {
  data: Account;
  status: AccountState;
  billing: BillingControls;
}) {
  const { current, account: a } = data;
  const trial = status === 'Trial';
  const expired = status === 'Expired';
  const due = status === 'Renewal due';
  const cadence = a?.cadence === 'annual' && !expired ? 'annual' : 'monthly';
  const next = a?.nextPlan || current;
  const nextCadence = a?.nextCadence || cadence;
  const auto = a?.autoRenew;
  const dateLabel = expired
    ? 'Ended'
    : trial
      ? 'Trial ends'
      : due
        ? 'Renewal due'
        : auto
          ? 'Renews'
          : 'Paid through';
  return (
    <section className={`${s.panel} ${s.current}`} aria-label="Current plan">
      <div className={s.cover}>
        <p className={s.inline}>
          <CreditCard size={17} aria-hidden />
          Current plan
        </p>
        <h2>{plans[current].name}</h2>
        <p>
          <strong>{money(trial ? 0 : price(current, cadence))}</strong>{' '}
          {trial ? 'during trial' : cadence === 'annual' ? '/ year' : '/ month'}
        </p>
      </div>
      <div className={s.terms}>
        <div className={s.inline}>
          <CalendarDays size={16} aria-hidden />
          {a ? (
            <>
              {dateLabel} <strong>{date(a.end)}</strong>
            </>
          ) : (
            'No expiry date'
          )}
        </div>
        <div className={s.inline}>
          <RefreshCw size={16} aria-hidden />
          Auto-renew <strong>{auto ? 'On' : 'Off'}</strong>
          {a && auto && (
            <ConfirmAction
              title="Cancel automatic renewal?"
              action="Cancel renewal"
              trigger={
                <button className={s.link} disabled={billing.busy || !!data.pending}>
                  Cancel renewal
                </button>
              }
              onConfirm={() => billing.run('cancel')}
            >
              {due || expired
                ? 'Your paid period has ended. Free limits apply immediately.'
                : `You keep ${plans[current].name} through ${date(a.end)}. Free limits apply after that.`}
              {a.nextPlan && ' This also removes your scheduled change.'} Your records stay
              accessible.
            </ConfirmAction>
          )}
        </div>
        {a && auto && !expired && (
          <p>
            {a.nextPlan ? <strong>Scheduled · {plans[next].name} · </strong> : 'Renewal · '}
            {money(price(next, nextCadence))} per {nextCadence === 'annual' ? 'year' : 'month'} plus applicable VAT.
          </p>
        )}
        {trial && (
          <p>The trial ends without a charge. Buying a plan starts paid access immediately.</p>
        )}
        {expired && a && <p>{plans[a.plan].name} ended. Free limits now apply.</p>}
        {due && (
          <p className={s.warning}>
            {data.pending
              ? 'Check your pending payment.'
              : 'Retry payment during the seven-day grace period.'}
          </p>
        )}
        {status === 'Auto-renew off' && <p>Free limits apply after this date unless you renew.</p>}
        <p className={s.note}>
          Your plan covers every organization you own. Members share your limits.
        </p>
      </div>
    </section>
  );
}

export function Capacity({ data }: { data: Account }) {
  const limits = plans[data.current].limits;
  return (
    <section className={`${s.panel} ${s.capacity}`}>
      <div>
        <h2>Shared portfolio capacity</h2>
        <p>Usage across all estates in the organizations you own.</p>
      </div>
      <div className={s.meters}>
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
            <div key={key} className={s.metric} data-warning={!!warning}>
              <div className={s.inline}>
                <Icon size={16} aria-hidden />
                {labels[key]}
                <span>
                  <strong>{used.toLocaleString('en-NG')}</strong> / {limit.toLocaleString('en-NG')}
                </span>
              </div>
              <progress
                aria-label={labels[key]}
                aria-valuetext={`${used} of ${limit} ${warning}`.trim()}
                value={Math.min(used, limit)}
                max={limit}
              />
              {warning && (
                <p className={s.warning}>
                  <TriangleAlert size={13} aria-hidden />
                  {warning}
                </p>
              )}
            </div>
          );
        })}
      </div>
      <p className={s.note}>
        <Info size={16} aria-hidden />
        Each resident counts once, even when assigned to multiple units.
      </p>
    </section>
  );
}

export function ResidentFees({ current }: { current: string }) {
  const fee = collectionFee(current);
  return (
    <section className={`${s.panel} ${s.fees}`}>
      <div>
        <h2 className={s.inline}>
          <ReceiptText size={19} aria-hidden />
          Resident collection fees
        </h2>
        <p>
          On {plans[current].name}, residents pay <strong>{fee.rate}</strong> per service-charge
          payment, capped at <strong>{fee.cap}</strong>. This fee is separate from your
          subscription.
        </p>
      </div>
      <dl>
        {estatePlans.map((id) => {
          const { rate, cap } = collectionFee(id);
          return (
            <div key={id} aria-current={id === current ? 'true' : undefined}>
              <dt>{plans[id].name}</dt>
              <dd>
                <strong>{rate}</strong>
                <span>{cap} cap</span>
              </dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
}
