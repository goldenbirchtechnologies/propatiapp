import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Clock3,
  LockKeyhole,
  ReceiptText,
  RefreshCw,
} from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import {
  type Account,
  type Bill,
  type BillingControls,
  type Quote,
  date,
} from '@/components/useSubscriptionCenter';
import { money, plans } from '@/lib/plans';
import s from './verification.module.css';

export function PaymentReview({
  order,
  billing,
  identityVerified,
}: {
  order: Quote;
  billing: BillingControls;
  identityVerified: boolean;
}) {
  const { busy, checkout, lastAction, setOrder, setNotice } = billing;
  const valid =
    order.plan === 'TENANT_VERIFIED' &&
    order.cadence === 'once' &&
    Number.isSafeInteger(order.amount) &&
    order.amount > 0 &&
    Number.isSafeInteger(order.vat) &&
    order.vat >= 0 &&
    Number.isSafeInteger(order.revision);
  return (
    <section className={s.panel}>
      <h2>Review payment</h2>
      {valid ? (
        <>
          <h3 className={s.purchase}>
            <BadgeCheck size={20} aria-hidden />
            {plans[order.plan].name}
            <span className={s.tag}>One-time purchase</span>
          </h3>
          <dl className={s.amounts}>
            <div>
              <dt>Verification fee</dt>
              <dd>{money(order.amount)}</dd>
            </div>
            {order.vat > 0 && (
              <div>
                <dt>VAT</dt>
                <dd>{money(order.vat)}</dd>
              </div>
            )}
            <div>
              <dt>Total due today</dt>
              <dd>{money(order.amount + order.vat)}</dd>
            </div>
          </dl>
          <p className={s.reminder}>
            {identityVerified
              ? 'Your ID or NIN check is complete. Your badge still requires a confirmed payment.'
              : 'After payment, complete the ID or NIN check in your profile. Your badge and higher limits unlock only after approval.'}
          </p>
        </>
      ) : (
        <p role="alert" className={s.error}>
          This quote is invalid. Go back to request a new price.
        </p>
      )}
      <div className={s.actions}>
        {valid && (
          <button className={s.primary} disabled={busy || billing.query.isError} onClick={checkout}>
            {busy && lastAction === 'checkout' ? 'Opening Paystack…' : 'Pay with Paystack'}
            <ArrowRight size={16} aria-hidden />
          </button>
        )}
        <button
          className={s.secondary}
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

export function PendingPayment({
  pending,
  billing,
}: {
  pending: NonNullable<Account['pending']>;
  billing: BillingControls;
}) {
  const { reference, checkout } = pending;
  const { busy, run, lastAction } = billing;
  return (
    <section className={s.panel}>
      <h2 className={s.pending}>
        <Clock3 size={19} aria-hidden />
        Payment pending
      </h2>
      <p className={s.reminder}>
        Check this payment before trying again. Don’t start another checkout for the same fee.
      </p>
      <div className={s.reference}>
        Payment reference <code>{reference}</code>
      </div>
      <div className={s.actions}>
        <button className={s.primary} disabled={busy} onClick={() => run('verify', { reference })}>
          <RefreshCw size={16} aria-hidden />
          {busy && lastAction === 'verify' ? 'Checking…' : 'Check payment'}
        </button>
        {checkout && (
          <>
            <a
              className={s.secondary}
              href={busy ? undefined : checkout}
              aria-disabled={busy}
              rel="noreferrer"
            >
              Resume checkout
              <ArrowUpRight size={16} aria-hidden />
            </a>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <button className={s.link} disabled={busy}>
                  {busy && lastAction === 'close' ? 'Closing…' : 'Close unpaid checkout'}
                </button>
              </AlertDialogTrigger>
              <AlertDialogContent className={s.dialog}>
                <AlertDialogHeader>
                  <AlertDialogTitle>Close unpaid checkout?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Only close this checkout if you haven’t paid. A later payment will need manual
                    review. If you were charged, go back and check the payment.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel className={s.secondary}>Go back</AlertDialogCancel>
                  <AlertDialogAction
                    className={s.primary}
                    disabled={busy}
                    onClick={() => run('close', { reference }, 'Unpaid checkout closed.')}
                  >
                    Close unpaid checkout
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </>
        )}
      </div>
    </section>
  );
}

const statuses: Record<string, { label: string; tone?: string }> = {
  paid: { label: 'Paid', tone: 'success' },
  pending: { label: 'Pending', tone: 'warning' },
  review: { label: 'Under review', tone: 'warning' },
  failed: { label: 'Failed', tone: 'error' },
  closed: { label: 'Closed' },
};

export function BillingHistory({ invoices }: { invoices: Bill[] }) {
  return (
    <section id="billing-history" tabIndex={-1} className={s.panel}>
      <div className={s.sectionHeading}>
        <h2>
          <ReceiptText size={20} aria-hidden />
          Billing history
        </h2>
        <span>
          <LockKeyhole size={14} aria-hidden />
          Private receipts
        </span>
      </div>
      {!invoices.length && (
        <p className={s.caption}>No payments yet. Your verification receipts will appear here.</p>
      )}
      <ol className={s.timeline}>
        {invoices.map((bill) => {
          const status = statuses[bill.status];
          const plan = plans[bill.plan]?.name ?? 'Verification payment';
          const when = date(bill.createdAt);
          return (
            <li key={bill.reference}>
              <div>
                <strong>{plan}</strong>
                <time dateTime={bill.createdAt}>{when}</time>
              </div>
              <span className={s.tag} data-tone={status?.tone}>
                {status?.label ?? 'Unknown status'}
              </span>
              <div className={s.total}>
                <strong>{money(bill.amount + bill.vat)}</strong>
                {bill.vat > 0 && <small>Includes {money(bill.vat)} VAT</small>}
              </div>
              {bill.status === 'paid' && (
                <a
                  className={s.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  href={'/api/subscriptions/' + encodeURIComponent(bill.reference) + '/receipt'}
                  aria-label={`View receipt for ${plan}, ${when} (opens in a new tab)`}
                >
                  View receipt
                  <ArrowUpRight size={15} aria-hidden />
                </a>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
