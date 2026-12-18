import type { RefObject } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, Clock3, ReceiptText, RefreshCw } from 'lucide-react';
import {
  type Account,
  type Bill,
  type BillingControls,
  type Quote,
  date,
} from '@/components/useSubscriptionCenter';
import { money, plans, price } from '@/lib/plans';
import { ConfirmAction } from './ConfirmAction';
import s from '../_portfolio/workspace.module.css';
import b from './billing.module.css';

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
    <section className={`${b.panel} ${b.pending}`} data-tone="warning">
      <h2>
        <Clock3 size={19} aria-hidden />
        Payment pending
      </h2>
      <p>
        Check this payment before trying again. Don’t start another checkout for the same payment.
      </p>
      <p>
        Payment reference <code>{reference}</code>
      </p>
      <div className={b.buttons}>
        <button className={s.primary} disabled={busy} onClick={() => run('verify', { reference })}>
          <RefreshCw size={15} aria-hidden />
          Check payment
        </button>
        {checkout && (
          <>
            <a
              className={s.btn}
              href={busy ? undefined : checkout}
              aria-disabled={busy}
              rel="noreferrer"
            >
              Resume checkout
              <ArrowUpRight size={15} aria-hidden />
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
              Only close this checkout if you haven’t paid. Any later payment will need manual
              review. If your card was charged, go back and check the payment.
            </ConfirmAction>
          </>
        )}
      </div>
    </section>
  );
}

export function Review({
  order,
  data,
  billing,
  heading,
}: {
  order: Quote;
  data: Account;
  billing: BillingControls;
  heading: RefObject<HTMLHeadingElement>;
}) {
  const { account } = data;
  const { auto, setAuto, checkout, busy, setOrder, setNotice } = billing;
  const annual = order.cadence === 'annual';
  // The server preserves the original billing period on prorated upgrades.
  const prorated = account && account.cadence !== 'trial' && order.end === account.end;
  const recurringPrice = money(price(order.plan, order.cadence));
  return (
    <section className={`${b.panel} ${b.review}`}>
      <h2 ref={heading} tabIndex={-1}>
        Review payment
      </h2>
      <div className={b.reviewGrid}>
        <div>
          <h3>
            {plans[order.plan].name} · {annual ? 'Annual' : 'Monthly'}
          </h3>
          {prorated ? (
            <p>
              Prorated upgrade for the time left in your billing period. Upgraded access starts on
              payment and runs through {date(order.end)}.
            </p>
          ) : (
            <p>
              Full price for {date(order.start)} to {date(order.end)}. Your new billing period
              starts when payment is confirmed.
            </p>
          )}
          {account?.cadence === 'trial' && data.current === account.plan && (
            <p>Payment ends your trial immediately.</p>
          )}
          {account?.nextPlan && <p>Payment replaces your scheduled plan change.</p>}
        </div>
        <dl className={b.amounts}>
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
      <label className={b.consent}>
        <input
          type="checkbox"
          checked={auto}
          disabled={busy}
          onChange={(e) => setAuto(e.target.checked)}
        />
        <span>
          <strong>Automatically renew by card</strong>
          Pay {recurringPrice} plus applicable VAT {annual ? 'each year' : 'each month'} from{' '}
          {date(order.end)}. Cancel before renewal. Leave unchecked for no automatic renewal.
        </span>
      </label>
      <div className={b.buttons}>
        <button className={s.primary} disabled={busy} onClick={checkout}>
          Pay with Paystack
          <ArrowRight size={16} aria-hidden />
        </button>
        <button
          className={s.btn}
          disabled={busy}
          onClick={() => {
            setOrder(null);
            setNotice('');
          }}
        >
          <ArrowLeft size={16} aria-hidden />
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
    <section className={`${b.panel} ${b.history}`} id="billing-history" tabIndex={-1}>
      <h2>
        <ReceiptText size={19} aria-hidden />
        Billing history
      </h2>
      {!invoices.length && <p>No payments yet. Your subscription receipts will appear here.</p>}
      <ul>
        {invoices.map((bill) => (
          <li key={bill.reference}>
            <div>
              <strong>{plans[bill.plan].name}</strong>
              <p>{date(bill.createdAt)}</p>
            </div>
            <div className={b.period}>
              <span>{bill.cadence} billing period</span>
              <p>
                {date(bill.start)} – {date(bill.end)}
              </p>
            </div>
            <span className={b.badge} data-tone={invoiceTones[bill.status]}>
              {bill.status === 'review'
                ? 'Under review'
                : bill.status.charAt(0).toUpperCase() + bill.status.slice(1)}
            </span>
            <div className={b.total}>
              <strong>{money(bill.amount + bill.vat)}</strong>
              <p>
                {money(bill.amount)} + {money(bill.vat)} VAT
              </p>
            </div>
            {bill.status === 'paid' && (
              <a
                className={s.link}
                target="_blank"
                rel="noopener noreferrer"
                href={'/api/subscriptions/' + encodeURIComponent(bill.reference) + '/receipt'}
                aria-label={`View receipt for ${plans[bill.plan].name}, ${date(bill.createdAt)}`}
              >
                View receipt
                <ArrowUpRight size={15} aria-hidden />
              </a>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
