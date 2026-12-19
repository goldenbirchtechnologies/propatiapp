import { ArrowLeft, ArrowUpRight, Clock3, LockKeyhole, ReceiptText, RefreshCw } from 'lucide-react';
import {
  type Account,
  type Bill,
  type BillingControls,
  date,
  type Quote,
} from '@/components/useSubscriptionCenter';
import { money, plans, price } from '@/lib/plans';
import { ConfirmAction } from './ConfirmAction';
import { collectionFee } from './estatePlans';
import s from './billing.module.css';

export function PendingPayment({
  pending,
  billing,
}: {
  pending: NonNullable<Account['pending']>;
  billing: BillingControls;
}) {
  const { reference, checkout } = pending;
  const { busy, run } = billing;
  return (
    <section
      className={`${s.panel} ${s.pending}`}
      data-tone="warning"
      aria-labelledby="pending-payment"
    >
      <h2 className={s.inline} id="pending-payment">
        <Clock3 size={18} aria-hidden />
        Payment pending
      </h2>
      <p>Check this payment before trying again. Don’t start a duplicate checkout.</p>
      <p>
        Payment reference <code>{reference}</code>
      </p>
      <div className={s.actions}>
        <button className={s.primary} disabled={busy} onClick={() => run('verify', { reference })}>
          <RefreshCw size={15} aria-hidden /> Check payment
        </button>
        {checkout && (
          <>
            <a
              className={s.button}
              href={busy ? undefined : checkout}
              aria-disabled={busy}
              rel="noreferrer"
            >
              Resume checkout <ArrowUpRight size={15} aria-hidden />
            </a>
            <ConfirmAction
              title="Close unpaid checkout?"
              action="Close unpaid checkout"
              trigger={
                <button className={s.link} disabled={busy}>
                  Close unpaid checkout
                </button>
              }
              onConfirm={() => run('close', { reference })}
            >
              Close this checkout only if you haven’t paid. Later payments will need manual review.
              If you were charged, go back and check the payment.
            </ConfirmAction>
          </>
        )}
      </div>
    </section>
  );
}

export function Review({
  data,
  order,
  billing,
}: {
  data: Account;
  order: Quote;
  billing: BillingControls;
}) {
  const { account } = data;
  const { busy, auto, setAuto, setOrder, setNotice, checkout } = billing;
  const annual = order.cadence === 'annual';
  // Upgrade quotes retain the original period. Only the amount for the remaining time is due.
  const prorated = account && account.cadence !== 'trial' && order.end === account.end;
  const plan = plans[order.plan];
  const fee = collectionFee(order.plan);
  return (
    <section className={`${s.panel} ${s.review}`} aria-labelledby="review-payment">
      <h2 id="review-payment">Review payment</h2>
      <div className={s.summary}>
        <div>
          <h3>
            {plan.name} · {annual ? 'Annual' : 'Monthly'}
          </h3>
          {prorated ? (
            <p>
              Prorated upgrade for the time remaining. Access starts on payment and runs through{' '}
              {date(order.end)}.
            </p>
          ) : (
            <p>
              {date(order.start)} – {date(order.end)}. Your billing period starts when payment is
              confirmed.
            </p>
          )}
          {account?.cadence === 'trial' && data.current === account.plan && (
            <p>Payment ends your trial immediately.</p>
          )}
          {account?.nextPlan && <p>Payment replaces your scheduled plan change.</p>}
          <p>
            {plan.limits.units} managed units across your estates. The separate resident fee will be{' '}
            {fee.rate}, capped at {fee.cap}.
          </p>
        </div>
        <dl>
          <div>
            <dt>Base amount{prorated && ' (prorated)'}</dt>
            <dd>{money(order.amount)}</dd>
          </div>
          <div>
            <dt>VAT</dt>
            <dd>{money(order.vat)}</dd>
          </div>
          <div>
            <dt>Total due today</dt>
            <dd>{money(order.amount + order.vat)}</dd>
          </div>
        </dl>
      </div>
      <label className={s.consent}>
        <input
          type="checkbox"
          checked={auto}
          disabled={busy}
          onChange={(e) => setAuto(e.target.checked)}
        />
        <span>
          <strong>Automatically renew by card</strong>
          Pay {money(price(order.plan, order.cadence))} plus applicable VAT{' '}
          {annual ? 'each year' : 'each month'} from {date(order.end)}. Cancel before renewal. Leave
          unchecked to renew manually.
        </span>
      </label>
      <div className={s.actions}>
        <button className={s.primary} disabled={busy} onClick={checkout}>
          <LockKeyhole size={15} aria-hidden />
          Pay with Paystack
        </button>
        <button
          className={s.button}
          disabled={busy}
          onClick={() => {
            setOrder(null);
            setNotice('');
          }}
        >
          <ArrowLeft size={15} aria-hidden />
          Back
        </button>
      </div>
    </section>
  );
}

const invoiceTones: Record<string, string> = {
  paid: 'success',
  failed: 'error',
  pending: 'warning',
  review: 'warning',
};

export function BillingHistory({ invoices }: { invoices: Bill[] }) {
  return (
    <section className={`${s.panel} ${s.history}`} id="billing-history" tabIndex={-1}>
      <h2 className={s.inline}>
        <ReceiptText size={19} aria-hidden />
        Billing history
      </h2>
      {!invoices.length ? (
        <p>Your subscription payments and receipts will appear here.</p>
      ) : (
        <ul>
          {invoices.map((bill) => (
            <li key={bill.reference}>
              <div>
                <strong>{plans[bill.plan].name}</strong>
                <p>{date(bill.createdAt)}</p>
              </div>
              <div className={s.period}>
                {bill.cadence === 'annual' ? 'Annual' : 'Monthly'} billing period
                <p>
                  {date(bill.start)} – {date(bill.end)}
                </p>
              </div>
              <span className={s.badge} data-tone={invoiceTones[bill.status]}>
                {bill.status === 'review'
                  ? 'Under review'
                  : bill.status.charAt(0).toUpperCase() + bill.status.slice(1)}
              </span>
              <div className={s.total}>
                <strong>{money(bill.amount + bill.vat)}</strong>
                <p>
                  {money(bill.amount)} + {money(bill.vat)} VAT
                </p>
              </div>
              {bill.status === 'paid' && (
                <a
                  className={s.link}
                  href={`/api/subscriptions/${encodeURIComponent(bill.reference)}/receipt`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`View receipt for ${plans[bill.plan].name}, ${date(bill.createdAt)}`}
                >
                  View receipt <ArrowUpRight size={15} aria-hidden />
                </a>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
