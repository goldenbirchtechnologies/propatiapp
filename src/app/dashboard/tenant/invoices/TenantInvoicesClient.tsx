'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Download } from 'lucide-react';
import {
  EmptyState,
  FinanceLayout,
  InvoiceList,
  Pagination,
  saveDownload,
} from '@/components/payments/TenantFinanceUI';
import { isPayableInvoice, type InvoiceRecord } from '@/lib/tenant-payments';

export function InvoiceDownload({ invoice }: { invoice: InvoiceRecord }) {
  const copyText = useTranslations();

  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function download() {
    setBusy(true);
    setFailed(false);
    try {
      const response = await fetch('/api/invoices/' + invoice.id + '/receipt');
      if (!response.ok) throw new Error();
      if (response.headers.get('content-type')?.includes('application/json')) {
        const { pdfUrl } = await response.json();
        if (!pdfUrl) throw new Error();
        window.location.assign(pdfUrl);
      } else {
        await saveDownload(response, 'invoice-' + invoice.reference + '.pdf');
      }
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <button className="finance-button small" onClick={download} disabled={busy}>
        <Download size={14} />
        {busy ? copyText('workflow.opening') : copyText('operations.invoicePDF')}
      </button>
      {failed && <p role="alert">Couldn’t open the PDF. Try again.</p>}
    </div>
  );
}

export default function TenantInvoicesClient({ invoices }: { invoices: InvoiceRecord[] }) {
  const copyText = useTranslations();

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(1);
  const results = invoices.filter(
    (item) =>
      (filter === 'all' || (filter === 'unpaid' ? isPayableInvoice(item) : item.status === filter)) &&
      [item.property, item.reference, item.recipient]
        .join(' ')
        .toLowerCase()
        .includes(query.toLowerCase().trim())
  );
  const current = Math.min(page, Math.max(1, Math.ceil(results.length / 10)));
  return (
    <FinanceLayout
      view="invoices"
      title={copyText('navigation.invoices')}
      description="Review amounts due, open invoice PDFs and check payment status."
    >
      <section className="finance-panel" aria-label={copyText('navigation.invoices')}>
        <div className="finance-toolbar">
          <label className="finance-field finance-search">
            Find an invoice
            <input
              type="search"
              placeholder="Property, reference or recipient"
              value={query}
              onChange={(e) => {
                setPage(1);
                setQuery(e.target.value);
              }}
            />
          </label>
          <label className="finance-field">
            {copyText('common.status')}
            <select
              value={filter}
              onChange={(e) => {
                setPage(1);
                setFilter(e.target.value);
              }}
            >
              <option value="all">All invoices</option>
              <option value="unpaid">Unpaid</option>
              <option value="paid">{copyText('common.paid')}</option>
            </select>
          </label>
        </div>
        {results.length ? (
          <>
            <InvoiceList
              invoices={results.slice((current - 1) * 10, current * 10)}
              documentAction={(invoice) => <InvoiceDownload invoice={invoice} />}
            />
            <Pagination total={results.length} page={current} onChange={setPage} />
          </>
        ) : invoices.length ? (
          <EmptyState title="No matching invoices" description="Try another reference or status.">
            <button
              className="finance-button"
              onClick={() => {
                setQuery('');
                setFilter('all');
              }}
            >
              {copyText('common.clearFilters')}
            </button>
          </EmptyState>
        ) : (
          <EmptyState
            title={copyText('workflow.emptyInvoices')}
            description="Invoices from your landlord will appear here."
            icon="file"
          />
        )}
      </section>
    </FinanceLayout>
  );
}
