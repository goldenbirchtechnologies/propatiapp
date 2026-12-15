'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import Link from 'next/link';
import { ArrowDownToLine, ArrowRight, Info } from 'lucide-react';
import {
  CopyReference,
  CurrencySelect,
  DownloadButton,
  EmptyState,
  FinanceLayout,
  Metric,
  Pagination,
  PaymentDetails,
  PropertySelect,
  saveDownload,
} from '@/components/payments/TenantFinanceUI';
import {
  humanizePaymentType,
  isConfirmedPayment,
  localDate,
  localDay,
  money,
  type TenantFinanceData,
} from '@/lib/tenant-payments';

export default function TenantReceiptsClient({ data }: { data: TenantFinanceData }) {
  const copyText = useTranslations();

  const [currency, setCurrency] = useState('NGN');
  const [property, setProperty] = useState('');
  const [q, setQ] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState('newest');
  const [selected, setSelected] = useState<string[]>([]);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const receipts = data.payments.filter((p) => isConfirmedPayment(p.status));
  const filtered = receipts
    .filter((p) => {
      const date = p.paidAt ? localDay(p.paidAt) : null;
      return (
        p.currency === currency &&
        (!property || p.propertyId === property) &&
        (!from || (date !== null && date >= from)) &&
        (!to || (date !== null && date <= to)) &&
        [p.reference, p.property, p.method].join(' ').toLowerCase().includes(q.trim().toLowerCase())
      );
    })
    .sort(
      (a, b) =>
        (sort === 'newest' ? -1 : 1) *
        (a.paidAt || a.createdAt).localeCompare(b.paidAt || b.createdAt),
    );
  const activePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / 10)));
  const selectedVisible = selected.filter((id) => filtered.some((p) => p.id === id));
  const change = (setter: (value: string) => void) => (value: string) => {
    setter(value);
    setPage(1);
    setSelected([]);
  };
  const clear = () => {
    setProperty('');
    setQ('');
    setFrom('');
    setTo('');
    setPage(1);
    setSelected([]);
  };
  return (
    <FinanceLayout
      view="receipts"
      title={copyText('navigation.receipts')}
      description="Find and download receipts for confirmed payments."
      actions={
        <button
          className="finance-button"
          disabled={!selectedVisible.length || busy}
          onClick={async () => {
            setBusy(true);
            setError('');
            try {
              await saveDownload(
                await fetch('/api/tenant/finance/receipts', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ ids: selectedVisible }),
                }),
                'propatibox-receipts.pdf',
              );
            } catch (e) {
              setError(e instanceof Error ? e.message : 'Download failed.');
            } finally {
              setBusy(false);
            }
          }}
        >
          <ArrowDownToLine size={15} />
          {busy
            ? copyText('common.preparing')
            : selectedVisible.length
              ? `Download selected (${selectedVisible.length})`
              : 'Select receipts to download'}
        </button>
      }
    >
      <div className="finance-actions justify-end mb-4">
        <CurrencySelect data={data} value={currency} onChange={change(setCurrency)} />
      </div>
      <dl className="finance-summary" style={{ gridTemplateColumns: 'repeat(2,minmax(0,1fr))' }}>
        <Metric
          label="Receipts in this view"
          value={String(filtered.length)}
          note="Confirmed payments only"
        />
        <Metric
          label="Receipted amount"
          value={money(
            filtered.reduce((s, p) => s + p.amountKobo, 0),
            currency,
          )}
          note="For the selected property and period"
        />
      </dl>
      {error && (
        <p className="finance-error" role="alert">
          {error}
        </p>
      )}
      <section className="finance-panel">
        <div className="finance-panel-title">
          <div>
            <h2>Your receipt library</h2>
            <p>Preview a receipt, save a PDF, or select up to 25 to download together.</p>
          </div>
        </div>
        <div className="finance-toolbar">
          <label className="finance-field finance-search">
            Search receipts
            <input
              type="search"
              value={q}
              onChange={(e) => change(setQ)(e.target.value)}
              placeholder="Property, reference, or method"
            />
          </label>
          <PropertySelect data={data} value={property} onChange={change(setProperty)} />
          <label className="finance-field">
            {copyText('common.from')}
            <input
              type="date"
              value={from}
              max={to || undefined}
              onChange={(e) => change(setFrom)(e.target.value)}
            />
          </label>
          <label className="finance-field">
            {copyText('common.to')}
            <input
              type="date"
              value={to}
              min={from || undefined}
              onChange={(e) => change(setTo)(e.target.value)}
            />
          </label>
          <label className="finance-field">
            {copyText('discovery.sortBy')}
            <select value={sort} onChange={(e) => change(setSort)(e.target.value)}>
              <option value="newest">{copyText('common.newestFirst')}</option>
              <option value="oldest">{copyText('workspace.oldestFirst')}</option>
            </select>
          </label>
          {(q || property || from || to) && (
            <button className="finance-button small" onClick={clear}>
              {copyText('common.clearFilters')}
            </button>
          )}
        </div>
        {!filtered.length ? (
          <EmptyState
            title={
              receipts.length ? 'No receipts match this view' : 'Your receipts will appear here'
            }
            description={
              receipts.length
                ? 'Try a different property, date range, or search term.'
                : 'A receipt becomes available when your payment is confirmed, including payments held in escrow.'
            }
          >
            {receipts.length ? (
              <button className="finance-button" onClick={clear}>
                {copyText('common.clearFilters')}
              </button>
            ) : (
              <Link className="finance-button primary" href="/dashboard/tenant/payments">
                View payments
                <ArrowRight size={15} />
              </Link>
            )}
          </EmptyState>
        ) : (
          <>
            <div className="finance-table-scroll">
              <table className="finance-table responsive">
                <thead>
                  <tr>
                    <th>
                      <span className="sr-only">Select receipt</span>
                    </th>
                    <th>Property / receipt</th>
                    <th>Confirmed on</th>
                    <th className="numeric">{copyText('common.amount')}</th>
                    <th className="numeric">{copyText('common.actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.slice((activePage - 1) * 10, activePage * 10).map((p) => (
                    <tr key={p.id}>
                      <td>
                        <input
                          className="finance-checkbox"
                          type="checkbox"
                          aria-label={`Select receipt ${p.reference}`}
                          checked={selected.includes(p.id)}
                          disabled={!selected.includes(p.id) && selectedVisible.length >= 25}
                          onChange={(e) =>
                            setSelected(
                              e.target.checked
                                ? [...selected, p.id]
                                : selected.filter((id) => id !== p.id),
                            )
                          }
                        />
                      </td>
                      <td className="property">
                        <strong>{p.property}</strong>
                        <span className="finance-secondary">{humanizePaymentType(p.type)}</span>
                        <CopyReference reference={p.reference} />
                      </td>
                      <td>
                        {localDate(p.paidAt)}
                        <span className="finance-secondary">{p.method}</span>
                      </td>
                      <td className="numeric">
                        <strong>{money(p.amountKobo, p.currency)}</strong>
                      </td>
                      <td>
                        <div className="finance-actions justify-end">
                          <button className="finance-button small" onClick={() => setPreview(p.id)}>
                            {copyText('workflow.receipt')}
                          </button>
                          <DownloadButton
                            href={`/api/payments/transactions/${p.id}/receipt`}
                            filename={`receipt-${p.id}.pdf`}
                            small
                            label="PDF"
                          />
                        </div>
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
      <div className="finance-note">
        <Info size={17} />
        <p>
          A payment receipt confirms money received. Any applicable stamp-duty certificate is held
          with your tenancy agreement.
        </p>
      </div>
      <PaymentDetails
        payment={receipts.find((p) => p.id === preview) || null}
        onClose={() => setPreview(null)}
      />
    </FinanceLayout>
  );
}
