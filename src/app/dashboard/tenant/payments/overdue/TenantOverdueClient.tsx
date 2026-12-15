'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import Link from 'next/link';
import { CircleCheck, ArrowRight, Info } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import {
  CurrencySelect,
  FinanceLayout,
  InvoiceList,
  Metric,
  PropertySelect,
} from '@/components/payments/TenantFinanceUI';
import {
  daysOverdue,
  isOverdueInvoice,
  isPayableInvoice,
  localDate,
  money,
  type InvoiceRecord,
  type TenantFinanceData,
} from '@/lib/tenant-payments';

export default function TenantOverdueClient({ data }: { data: TenantFinanceData }) {
  const copyText = useTranslations();

  const [currency, setCurrency] = useState('NGN');
  const [property, setProperty] = useState('');
  const [invoice, setInvoice] = useState<InvoiceRecord | null>(null);
  const [proposal, setProposal] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [conversation, setConversation] = useState('');
  const rows = data.invoices.filter(
    (i) =>
      isOverdueInvoice(i) && i.currency === currency && (!property || i.propertyId === property),
  );
  const allOverdue = data.invoices.filter((i) => isOverdueInvoice(i));
  const next = data.invoices.find(
    (i) => isPayableInvoice(i) && !isOverdueInvoice(i) && i.currency === currency,
  );
  const total = rows.reduce((s, i) => s + i.amountKobo, 0);
  const oldest = rows.reduce((n, i) => Math.max(n, daysOverdue(i)), 0);
  return (
    <FinanceLayout
      view="overdue"
      title={copyText('navigation.overduePayments')}
      description="Review outstanding invoices and available payment options."
      actions={
        <Link href="/dashboard/tenant/payments/statements" className="finance-button">
          View statement
          <ArrowRight size={15} />
        </Link>
      }
    >
      <div className="finance-actions justify-end mb-5">
        <PropertySelect data={data} value={property} onChange={setProperty} />
        <CurrencySelect data={data} value={currency} onChange={setCurrency} />
      </div>
      {rows.length ? (
        <>
          <dl className="finance-summary">
            <Metric
              label="Overdue balance"
              value={money(total, currency)}
              note="Issued invoices past their due date"
            />
            <Metric
              label="Invoices overdue"
              value={String(rows.length)}
              note="Review each invoice below"
            />
            <Metric
              label="Oldest outstanding"
              value={`${oldest} day${oldest === 1 ? '' : 's'}`}
              note={localDate(rows[0].dueDate)}
            />
            <Metric
              label="Payments in progress"
              value={String(rows.filter((i) => i.pendingPaymentId).length)}
              note="Check status before paying again"
            />
          </dl>
          <div className="finance-note">
            <Info size={17} />
            <p>
              Pay an invoice below or propose a payment plan to your landlord. A request does not
              change the amount or due date until a plan is agreed.
            </p>
          </div>
          <section className="finance-panel">
            <div className="finance-panel-title">
              <div>
                <h2>Invoices needing attention</h2>
                <p>
                  Amounts shown are the invoice totals. No additional penalties have been added
                  here.
                </p>
              </div>
            </div>
            <InvoiceList
              invoices={rows}
              overdue
              onRequestPlan={(i) => {
                setInvoice(i);
                setProposal('');
                setError('');
                setConversation('');
              }}
            />
          </section>
        </>
      ) : (
        <section className="finance-success">
          <CircleCheck size={48} strokeWidth={1.4} />
          <div>
            <h2>{allOverdue.length ? 'Nothing overdue in this view' : copyText('dashboard.youReAllCaughtUp')}</h2>
            <p>
              {allOverdue.length
                ? 'There are no overdue invoices for the selected property and currency. Other accounts may still need attention.'
                : 'You have no overdue invoices. Your payment records and receipts are ready whenever you need them.'}
            </p>
            {next && (
              <p>
                Next payment: <strong>{money(next.amountKobo, next.currency)}</strong> due{' '}
                {localDate(next.dueDate)}.
              </p>
            )}
            <Link className="finance-button primary" href="/dashboard/tenant/payments">
              {copyText('workflow.backPayments')}
              <ArrowRight size={15} />
            </Link>
          </div>
        </section>
      )}
      <div className="finance-note">
        <Info size={17} />
        <p>
          Already paid outside PropatiBox?{' '}
          <a
            className="finance-link"
            href={`mailto:support@propati.ng?subject=${encodeURIComponent('Invoice payment reconciliation')}`}
          >
            {copyText('common.contactSupport')}
          </a>{' '}
          with your invoice reference and payment confirmation so your records can be checked.
        </p>
      </div>
      <Dialog
        open={Boolean(invoice)}
        onOpenChange={(open) => {
          if (!open && !busy) setInvoice(null);
        }}
      >
        <DialogContent className="tenant-finance !p-6">
          <DialogTitle>Request a payment plan</DialogTitle>
          <DialogDescription>
            {invoice?.reference} · {invoice && money(invoice.amountKobo, invoice.currency)}
          </DialogDescription>
          {conversation ? (
            <div className="mt-5">
              <p>Your request is saved in Messages. Your landlord can review the proposal there.</p>
              <Link
                className="finance-button primary mt-5"
                href={`/dashboard/tenant/messages?conversationId=${conversation}`}
              >
                Open conversation
                <ArrowRight size={15} />
              </Link>
            </div>
          ) : (
            <form
              onSubmit={async (event) => {
                event.preventDefault();
                if (!invoice) return;
                setBusy(true);
                setError('');
                try {
                  const response = await fetch(`/api/invoices/${invoice.id}/payment-plan`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ proposal }),
                  });
                  const body = await response.json();
                  if (!response.ok) throw new Error(body.error);
                  setConversation(body.conversationId);
                } catch (e) {
                  setError(e instanceof Error ? e.message : 'Request could not be saved.');
                } finally {
                  setBusy(false);
                }
              }}
            >
              <label className="finance-field mt-5">
                Your proposed dates and amounts
                <textarea
                  rows={5}
                  minLength={20}
                  maxLength={2000}
                  required
                  value={proposal}
                  onChange={(e) => setProposal(e.target.value)}
                  placeholder="Tell your landlord how much you can pay and on which dates."
                />
              </label>
              <p className="finance-secondary">
                This sends a proposal to {invoice?.recipient}. Your existing invoice stays due while
                the request is reviewed.
              </p>
              {error && (
                <p className="finance-error" role="alert">
                  {error}
                </p>
              )}
              <button className="finance-button primary mt-5" disabled={busy}>
                {busy ? 'Sending request…' : 'Send request to landlord'}
                <ArrowRight size={15} />
              </button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </FinanceLayout>
  );
}
