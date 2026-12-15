'use client';

import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowDownToLine, ArrowRight, Info } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import {
  CopyReference,
  CurrencySelect,
  EmptyState,
  FinanceLayout,
  InvoiceList,
  Metric,
  Pagination,
  PaymentDetails,
  PropertySelect,
  StatusBadge,
} from '@/components/payments/TenantFinanceUI';
import {
  csvCell,
  financeSummary,
  humanizePaymentType,
  isPayableInvoice,
  localDate,
  localDay,
  money,
  type TenantFinanceData,
} from '@/lib/tenant-payments';

export default function TenantPaymentsClient({ data }: { data: TenantFinanceData }) {
  const copyText = useTranslations();

  const search = useSearchParams();
  const [selected, setSelected] = useState<string | null>(search.get('transaction'));
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [category, setCategory] = useState('');
  const [property, setProperty] = useState('');
  const [currency, setCurrency] = useState('NGN');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const summary = financeSummary(data, currency);
  const invoices = data.invoices.filter((i) => isPayableInvoice(i) && i.currency === currency);
  const filtered = useMemo(
    () =>
      data.payments.filter((p) => {
        const date = localDay(p.createdAt);
        return (
          p.currency === currency &&
          (!property || p.propertyId === property) &&
          (!status || p.status === status) &&
          (!category || p.type === category) &&
          (!from || date >= from) &&
          (!to || date <= to) &&
          [p.reference, p.property, p.description]
            .join(' ')
            .toLowerCase()
            .includes(q.toLowerCase().trim())
        );
      }),
    [data.payments, currency, property, status, category, from, to, q],
  );
  const activePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / 10)));
  const setFilter = (setter: (value: string) => void) => (value: string) => {
    setter(value);
    setPage(1);
  };
  const clear = () => {
    setQ('');
    setStatus('');
    setCategory('');
    setProperty('');
    setFrom('');
    setTo('');
    setPage(1);
  };
  const exportLedger = () => {
    const rows = [
      [
        'Reference',
        'Property',
        'Type',
        'Initiated',
        'Confirmed',
        'Method',
        'Currency',
        'Amount',
        'Status',
      ],
      ...filtered.map((p) => [
        p.reference,
        p.property,
        humanizePaymentType(p.type),
        p.createdAt,
        p.paidAt || '',
        p.method,
        p.currency,
        (p.amountKobo / 100).toFixed(2),
        humanizePaymentType(p.status),
      ]),
    ];
    const url = URL.createObjectURL(
      new Blob(['\ufeff' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n')], {
        type: 'text/csv;charset=utf-8',
      }),
    );
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'propatibox-payments.csv';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <FinanceLayout
      view="payments"
      title={copyText('navigation.payments')}
      description="Check upcoming bills and track your payment history."
      actions={
        <>
          <button className="finance-button" disabled={!filtered.length} onClick={exportLedger}>
            <ArrowDownToLine size={15} />
            {copyText('common.exportCsv')}
          </button>
          <Link className="finance-button" href="/dashboard/tenant/payments/methods">
            {copyText('navigation.paymentMethods')}
            <ArrowRight size={15} />
          </Link>
        </>
      }
    >
      <div className="finance-actions justify-end mb-4">
        <CurrencySelect data={data} value={currency} onChange={setFilter(setCurrency)} />
      </div>
      <dl className="finance-summary">
        <Metric
          label="Amount outstanding"
          value={money(summary.due, currency)}
          note={`${invoices.length} unpaid invoice${invoices.length === 1 ? '' : 's'}`}
        />
        <Metric
          label={summary.overdue > 0 ? 'Oldest overdue date' : 'Next due date'}
          value={summary.nextInvoice ? localDate(summary.nextInvoice.dueDate) : 'Nothing due'}
          note={summary.nextInvoice ? summary.nextInvoice.property : 'You’re up to date'}
        />
        <Metric
          label="Payments processing"
          value={money(summary.processing, currency)}
          note={`${summary.processingCount} awaiting confirmation`}
        />
        <Metric
          label={`Paid in ${localDay(data.generatedAt).slice(0, 4)}`}
          value={money(summary.paidThisYear, currency)}
          note="Confirmed payments, including escrow"
        />
      </dl>
      {invoices.length > 0 && (
        <section className="finance-panel" aria-label="Unpaid invoices">
          <div className="finance-panel-title">
            <div>
              <h2>Invoices to pay</h2>
              <p>Payments in progress are shown against their invoice until confirmed.</p>
            </div>
            {summary.overdue > 0 && (
              <Link href="/dashboard/tenant/payments/overdue" className="finance-link">
                Review overdue
              </Link>
            )}
          </div>
          <InvoiceList invoices={invoices} />
        </section>
      )}
      {summary.processingCount > 0 && (
        <div className="finance-note">
          <Info size={17} />
          <p>
            <strong>Waiting for a payment to clear?</strong> Open its details to check the
            provider’s latest status before making another payment.
          </p>
        </div>
      )}
      <section className="finance-panel" aria-label={copyText('workspace.paymentHistory')}>
        <div className="finance-panel-title">
          <div>
            <h2>{copyText('workspace.paymentHistory')}</h2>
            <p>All your property payments, from initiation to confirmation.</p>
          </div>
          <span className="finance-secondary">
            {filtered.length} payment{filtered.length === 1 ? '' : 's'}
          </span>
        </div>
        <div className="finance-toolbar">
          <label className="finance-field finance-search">
            {copyText('operations.searchPayments')}
            <input
              type="search"
              value={q}
              onChange={(e) => setFilter(setQ)(e.target.value)}
              placeholder="Property or payment reference"
            />
          </label>
          <PropertySelect data={data} value={property} onChange={setFilter(setProperty)} />
          <label className="finance-field">
            {copyText('common.category')}
            <select value={category} onChange={(e) => setFilter(setCategory)(e.target.value)}>
              <option value="">{copyText('common.allCategories')}</option>
              {Array.from(new Set(data.payments.map((p) => p.type))).map((type) => (
                <option key={type} value={type}>
                  {humanizePaymentType(type)}
                </option>
              ))}
            </select>
          </label>
          <label className="finance-field">
            {copyText('common.status')}
            <select value={status} onChange={(e) => setFilter(setStatus)(e.target.value)}>
              <option value="">{copyText('common.allStatuses')}</option>
              {['pending', 'in_escrow', 'commission_held', 'released', 'failed', 'refunded'].map(
                (s) => (
                  <option key={s} value={s}>
                    {s === 'released'
                      ? 'Released to recipient'
                      : s === 'commission_held'
                        ? 'Commission held'
                        : humanizePaymentType(s)}
                  </option>
                ),
              )}
            </select>
          </label>
          <label className="finance-field">
            {copyText('common.from')}
            <input
              type="date"
              value={from}
              max={to || undefined}
              onChange={(e) => setFilter(setFrom)(e.target.value)}
            />
          </label>
          <label className="finance-field">
            {copyText('common.to')}
            <input
              type="date"
              value={to}
              min={from || undefined}
              onChange={(e) => setFilter(setTo)(e.target.value)}
            />
          </label>
          {(q || property || category || status || from || to) && (
            <button className="finance-button small" onClick={clear}>
              {copyText('common.clearFilters')}
            </button>
          )}
        </div>
        {!filtered.length ? (
          <EmptyState
            title={
              data.payments.length ? copyText('operations.noMatchingPayments') : 'Your payment history starts here'
            }
            description={
              data.payments.length
                ? 'Try another property, date range, or payment status.'
                : 'Once you make a property payment, you can follow its progress and find your receipt here.'
            }
          >
            {data.payments.length > 0 && (
              <button className="finance-button" onClick={clear}>
                {copyText('common.clearFilters')}
              </button>
            )}
          </EmptyState>
        ) : (
          <>
            <div className="finance-table-scroll">
              <table className="finance-table responsive">
                <thead>
                  <tr>
                    <th>Property / reference</th>
                    <th>Payment date</th>
                    <th className="optional">{copyText('workflow.method')}</th>
                    <th className="numeric">{copyText('common.amount')}</th>
                    <th>{copyText('common.status')}</th>
                    <th className="numeric">{copyText('common.details')}</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.slice((activePage - 1) * 10, activePage * 10).map((p) => (
                    <tr key={p.id}>
                      <td className="property">
                        <strong>{p.property}</strong>
                        <span className="finance-secondary">{humanizePaymentType(p.type)}</span>
                        <CopyReference reference={p.reference} />
                      </td>
                      <td>
                        {localDate(p.paidAt || p.createdAt)}
                        <span className="finance-secondary">
                          {p.paidAt ? 'Confirmed' : 'Initiated'}
                        </span>
                      </td>
                      <td className="optional">{p.method}</td>
                      <td className="numeric">
                        <strong>{money(p.amountKobo, p.currency)}</strong>
                      </td>
                      <td>
                        <StatusBadge status={p.status} />
                      </td>
                      <td className="numeric">
                        <button
                          className="finance-button small"
                          onClick={() => setSelected(p.id)}
                          aria-label={`View payment for ${p.property}`}
                        >
                          {copyText('common.view')}
                          <ArrowRight size={13} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={activePage} total={filtered.length} onChange={setPage} />
          </>
        )}
      </section>
      <PaymentDetails
        payment={data.payments.find((p) => p.id === selected) || null}
        onClose={() => setSelected(null)}
      />
    </FinanceLayout>
  );
}
