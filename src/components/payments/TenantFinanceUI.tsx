'use client';

import { useTranslations, useLocale } from 'next-intl';
import { useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowDownToLine,
  ArrowRight,
  Check,
  CircleCheck,
  Clock3,
  Copy,
  FileText,
  Info,
  LifeBuoy,
  Loader2,
  Receipt,
  RefreshCw,
} from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import {
  humanizePaymentType,
  isConfirmedPayment,
  isOverdueInvoice,
  isPayableInvoice,
  localDate,
  money,
  type InvoiceRecord,
  type PaymentRecord,
  type TenantFinanceData,
} from '@/lib/tenant-payments';
import './tenant-finance.css';

const titles = { payments: 'Payments', overdue: 'Overdue', statements: 'Statements', receipts: 'Receipts', invoices: 'Invoices' };
export type FinanceView = keyof typeof titles;
export function FinanceLayout({
  view,
  title,
  description,
  actions,
  children,
}: {
  view: FinanceView;
  title: string;
  description: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="tenant-finance" data-view={view}>

      <header className="finance-heading">
        <div>
          <h1>{title}</h1>
          <p>{description}</p>
        </div>
        <div className="finance-actions">{actions}</div>
      </header>
      {children}
      <footer className="finance-help">
        <span>Keep your payment reference handy when contacting support.</span>
        <a
          className="finance-actions"
          href="mailto:support@propati.ng?subject=Tenant%20payment%20support"
        >
          <LifeBuoy size={15} />
          Need help? Contact support
          <ArrowRight size={14} />
        </a>
      </footer>
    </div>
  );
}
export function FinanceUnavailable({ view }: { view: FinanceView }) {
  const copyText = useTranslations();

  const router = useRouter();
  return (
    <FinanceLayout
      view={view}
      title={titles[view]}
      description="Your property payments, in one place."
    >
      <div className="finance-error" role="alert">
        <strong>We couldn’t load your financial records.</strong>
        <p>Your balance is unavailable. Please try again.</p>
        <button className="finance-button" onClick={() => router.refresh()}>
          <RefreshCw size={15} />
          {copyText('common.tryAgain')}
        </button>
      </div>
    </FinanceLayout>
  );
}
export function Metric({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="finance-metric">
      <dt>{label}</dt>
      <dd>{value}</dd>
      {note && <p>{note}</p>}
    </div>
  );
}
export function EmptyState({
  title,
  description,
  children,
  icon = 'receipt',
}: {
  title: string;
  description: string;
  children?: ReactNode;
  icon?: 'receipt' | 'check' | 'file';
}) {
  const Icon = icon === 'check' ? CircleCheck : icon === 'file' ? FileText : Receipt;
  return (
    <div className="finance-empty">
      <div className="finance-empty-icon">
        <Icon size={24} strokeWidth={1.5} />
      </div>
      <h2>{title}</h2>
      <p>{description}</p>
      {children}
    </div>
  );
}
export function StatusBadge({ status }: { status: string }) {
  const good = isConfirmedPayment(status) || status === 'paid';
  const bad = status === 'failed' || status === 'overdue';
  return (
    <span
      className={`finance-badge ${good ? 'good' : bad ? 'bad' : status === 'pending' ? 'wait' : ''}`}
    >
      {good ? <Check size={12} /> : status === 'pending' ? <Clock3 size={12} /> : null}
      {humanizePaymentType(status)}
    </span>
  );
}
export function CopyReference({ reference }: { reference: string }) {
  const copyText = useTranslations();

  const [copied, setCopied] = useState(false);
  const [error, setError] = useState(false);
  return (
    <>
      <button
        className="finance-reference"
        title={reference}
        aria-label={`Copy reference ${reference}`}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(reference);
            setCopied(true);
            setError(false);
          } catch {
            setError(true);
          }
        }}
      >
        {copied ? <Check size={12} /> : <Copy size={12} />}
        {copied
          ? copyText('workspace.copied')
          : reference.length > 22
            ? `${reference.slice(0, 9)}…${reference.slice(-8)}`
            : reference}
      </button>
      {error && (
        <span className="finance-secondary" role="status">
          Copy this reference: {reference}
        </span>
      )}
    </>
  );
}
export function CurrencySelect({
  data,
  value,
  onChange,
}: {
  data: TenantFinanceData;
  value: string;
  onChange: (value: string) => void;
}) {
  const copyText = useTranslations();

  const currencies = Array.from(
    new Set([
      'NGN',
      ...data.payments.map((p) => p.currency),
      ...data.invoices.map((i) => i.currency),
    ]),
  );
  if (currencies.length === 1)
    return <span className="finance-secondary">All amounts in {currencies[0]}</span>;
  return (
    <label className="finance-field">
      {copyText('operations.currency')}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {currencies.map((c) => (
          <option key={c}>{c}</option>
        ))}
      </select>
    </label>
  );
}
export function PropertySelect({
  data,
  value,
  onChange,
}: {
  data: TenantFinanceData;
  value: string;
  onChange: (value: string) => void;
}) {
  const copyText = useTranslations();

  const properties = new Map(
    [...data.invoices, ...data.payments]
      .filter((p) => p.propertyId)
      .map((p) => [p.propertyId, p.property]),
  );
  return (
    <label className="finance-field">
      {copyText('common.property')}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{copyText('navigation.allProperties')}</option>
        {Array.from(properties).map(([id, title]) => (
          <option value={id} key={id}>
            {title}
          </option>
        ))}
      </select>
    </label>
  );
}
export function Pagination({
  page,
  total,
  pageSize = 10,
  onChange,
}: {
  page: number;
  total: number;
  pageSize?: number;
  onChange: (page: number) => void;
}) {
  const copyText = useTranslations();

  return (
    <div className="finance-pagination">
      <span>
        {total
          ? `${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, total)} of ${total}`
          : '0 records'}
      </span>
      <div className="finance-actions">
        <button
          className="finance-button small"
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
        >
          {copyText('common.previous')}
        </button>
        <button
          className="finance-button small"
          disabled={page * pageSize >= total}
          onClick={() => onChange(page + 1)}
        >
          {copyText('common.next')}
        </button>
      </div>
    </div>
  );
}
export async function saveDownload(response: Response, filename: string) {
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || 'Download failed. Please try again.');
  }
  const url = URL.createObjectURL(await response.blob());
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function DownloadButton({
  href,
  filename,
  label = 'Download PDF',
  small = false,
}: {
  href: string;
  filename: string;
  label?: string;
  small?: boolean;
}) {
  const copyText = useTranslations();

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <div>
      <button
        className={`finance-button ${small ? 'small' : ''}`}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError('');
          try {
            await saveDownload(await fetch(href), filename);
          } catch (e) {
            setError(e instanceof Error ? e.message : 'Download failed.');
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? (
          <Loader2 size={14} className="animate-spin motion-reduce:animate-none" />
        ) : (
          <ArrowDownToLine size={14} />
        )}
        {busy ? copyText('common.preparing') : label}
      </button>
      {error && (
        <p className="finance-secondary" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
export function VerifyButton({
  paymentId,
  onVerified,
}: {
  paymentId: string;
  onVerified?: () => void;
}) {
  const copyText = useTranslations();

  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  return (
    <div>
      <button
        className="finance-button small"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setMessage('');
          try {
            const response = await fetch(`/api/payments/${paymentId}/verify`, { method: 'POST' });
            const body = await response.json();
            setMessage(
              response.ok ? 'Payment confirmed.' : body.error || 'Could not check payment.',
            );
            router.refresh();
            if (response.ok) onVerified?.();
          } catch {
            setMessage('Could not connect. Please try again.');
          } finally {
            setBusy(false);
          }
        }}
      >
        <RefreshCw size={13} className={busy ? 'animate-spin motion-reduce:animate-none' : ''} />
        {busy ? copyText('discovery.checking') : copyText('operations.checkStatus')}
      </button>
      {message && (
        <p className="finance-secondary" role="status">
          {message}
        </p>
      )}
    </div>
  );
}
export function PaymentDetails({
  payment,
  onClose,
}: {
  payment: PaymentRecord | null;
  onClose: () => void;
}) {
  const copyText = useTranslations();
  const regionTag = useLocale() + '-NG';

  return (
    <Dialog
      open={Boolean(payment)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="tenant-finance finance-detail !p-6">
        {payment && (
          <>
            <DialogTitle>
              {isConfirmedPayment(payment.status) ? copyText('sections.paymentReceipt') : 'Payment details'}
            </DialogTitle>
            <DialogDescription>{payment.property}</DialogDescription>
            <div className="my-5">
              <p className="text-3xl font-semibold tabular-nums">
                {money(payment.amountKobo, payment.currency)}
              </p>
              <div className="mt-3">
                <StatusBadge status={payment.status} />
              </div>
            </div>
            <dl className="finance-document-meta">
              <div>
                <dt>{copyText('common.reference')}</dt>
                <dd className="break-all">
                  {payment.reference}
                  <br />
                  <CopyReference reference={payment.reference} />
                </dd>
              </div>
              <div>
                <dt>Paid by / recipient</dt>
                <dd>
                  {payment.payer} → {payment.recipient}
                </dd>
              </div>
              <div>
                <dt>{copyText('operations.purpose')}</dt>
                <dd>
                  {humanizePaymentType(payment.type)}
                  {payment.description && (
                    <span className="finance-secondary">{payment.description}</span>
                  )}
                </dd>
              </div>
              <div>
                <dt>Payment method</dt>
                <dd>{payment.method}</dd>
              </div>
              <div>
                <dt>Initiated</dt>
                <dd>{localDate(payment.createdAt)}</dd>
              </div>
              <div>
                <dt>Payment confirmed</dt>
                <dd>
                  {payment.paidAt
                    ? localDate(payment.paidAt)
                    : isConfirmedPayment(payment.status)
                      ? 'Confirmed; date not recorded'
                      : 'Awaiting confirmation'}
                </dd>
              </div>
              <div>
                <dt>Record updated</dt>
                <dd>
                  {new Date(payment.updatedAt).toLocaleString(regionTag, {
                    timeZone: 'Africa/Lagos',
                  })}{' '}
                  WAT
                </dd>
              </div>
            </dl>
            {payment.status === 'in_escrow' && (
              <p className="finance-note">
                <Info size={16} />
                Your payment is confirmed. Funds are held in escrow until release to the recipient;
                you do not need to pay again.
              </p>
            )}
            <div className="finance-actions mt-5">
              {isConfirmedPayment(payment.status) ? (
                <DownloadButton
                  href={`/api/payments/transactions/${payment.id}/receipt`}
                  filename={`receipt-${payment.id}.pdf`}
                />
              ) : payment.hasGatewayReference && payment.status !== 'refunded' ? (
                <VerifyButton paymentId={payment.id} />
              ) : null}
              <a
                className="finance-button"
                href={`mailto:support@propati.ng?subject=${encodeURIComponent(`Payment enquiry: ${payment.reference}`)}`}
              >
                Report an issue
              </a>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
export function PayInvoiceButton({ invoice }: { invoice: InvoiceRecord }) {
  const copyText = useTranslations();

  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <>
      <button className="finance-button small primary" onClick={() => setOpen(true)}>
        {invoice.pendingPaymentId ? 'Continue checkout' : 'Pay invoice'}
        <ArrowRight size={13} />
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="tenant-finance !p-6">
          <DialogTitle>Review your payment</DialogTitle>
          <DialogDescription>Invoice {invoice.reference}</DialogDescription>
          <dl className="finance-document-meta">
            <div>
              <dt>{copyText('common.property')}</dt>
              <dd>{invoice.property}</dd>
            </div>
            <div>
              <dt>Recipient</dt>
              <dd>{invoice.recipient}</dd>
            </div>
            <div>
              <dt>{copyText('common.dueDate')}</dt>
              <dd>{localDate(invoice.dueDate)}</dd>
            </div>
            <div>
              <dt>Total to pay</dt>
              <dd className="text-xl font-semibold">
                {money(invoice.amountKobo, invoice.currency)}
              </dd>
            </div>
          </dl>
          <p className="finance-secondary">
            You’ll complete this payment on Paystack’s secure checkout.
          </p>
          {error && (
            <p className="finance-error" role="alert">
              {error}
            </p>
          )}
          <button
            className="finance-button primary mt-5"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError('');
              try {
                const response = await fetch(`/api/invoices/${invoice.id}/pay`, { method: 'POST' });
                const body = await response.json();
                if (!response.ok) throw new Error(body.error);
                if(body.fees?.gateway){
                  const f=body.fees
                  const format=(v:number)=>'₦'+(v/100).toLocaleString('en-NG')
                  if(!window.confirm(['Invoice '+format(f.base),'Propati fee '+format(f.platformFee),'VAT '+format(f.vat),'Processing '+format(f.gateway),'Continue to pay '+format(f.amount)+'?'].join('\\n'))){setBusy(false);return}
                }
                const url = new URL(body.authorizationUrl);
                if (
                  url.protocol !== 'https:' ||
                  !(
                    url.hostname === 'checkout.paystack.com' ||
                    url.hostname.endsWith('.paystack.co') ||
                    url.hostname === 'paystack.com'
                  )
                )
                  throw new Error('Checkout returned an unexpected address. Contact support.');
                window.location.assign(url.href);
              } catch (e) {
                setError(e instanceof Error ? e.message : 'Checkout unavailable.');
                setBusy(false);
              }
            }}
          >
            {busy ? 'Opening checkout…' : 'Continue to Paystack'}
            <ArrowRight size={15} />
          </button>
        </DialogContent>
      </Dialog>
    </>
  );
}
export function InvoiceList({
  invoices,
  overdue = false,
  documentAction,
  onRequestPlan,
}: {
  invoices: InvoiceRecord[];
  overdue?: boolean;
  documentAction?: (invoice: InvoiceRecord) => ReactNode;
  onRequestPlan?: (invoice: InvoiceRecord) => void;
}) {
  const copyText = useTranslations();

  return (
    <div className="finance-table-scroll">
      <table className="finance-table responsive">
        <thead>
          <tr>
            <th>Property / invoice</th>
            <th>{copyText('common.dueDate')}</th>
            <th className="numeric">{documentAction ? copyText('common.amount') : 'Amount due'}</th>
            <th>{copyText('common.status')}</th>
            <th className="numeric">{copyText('common.actions')}</th>
          </tr>
        </thead>
        <tbody>
          {invoices.map((invoice) => (
            <tr key={invoice.id}>
              <td className="property">
                <strong>{invoice.property}</strong>
                <span className="finance-secondary">
                  {humanizePaymentType(invoice.type)} · {invoice.reference}
                </span>
              </td>
              <td>{localDate(invoice.dueDate)}</td>
              <td className="numeric">
                <strong>{money(invoice.amountKobo, invoice.currency)}</strong>
              </td>
              <td>
                <StatusBadge
                  status={
                    !isPayableInvoice(invoice) ? invoice.status : invoice.pendingPaymentId
                      ? 'pending'
                      : isOverdueInvoice(invoice)
                        ? 'overdue'
                        : 'sent'
                  }
                />
              </td>
              <td>
                <div className="finance-actions justify-end">
                  {documentAction?.(invoice)}
                  {isPayableInvoice(invoice) && invoice.pendingPaymentId && (
                    <VerifyButton paymentId={invoice.pendingPaymentId} />
                  )}
                  {isPayableInvoice(invoice) && <PayInvoiceButton invoice={invoice} />}
                  {overdue && onRequestPlan && (
                    <button className="finance-button small" onClick={() => onRequestPlan(invoice)}>
                      Request a plan
                    </button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
