'use client';

import { useTranslations, useLocale } from 'next-intl';
import { useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, CheckCircle2, FileText, Hourglass, Printer, Receipt } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  base,
  downloadCsv,
  Empty,
  ExportButton,
  Filters,
  Heading,
  Metric,
  money,
  SearchBox,
} from './ui';

export type InvoiceRow = {
  id: string;
  invoiceNumber: string;
  type: string;
  amount: number;
  currency: string;
  status: string;
  dueDate: string;
  paidAt: string | null;
  createdAt: string;
  pdfUrl: string | null;
  listing: { id: string; title: string; address: string | null } | null;
  tenant: { id: string; fullName: string | null; email: string } | null;
  agreementId: string | null;
};

type Bucket = 'all' | 'paid' | 'pending' | 'overdue' | 'cancelled';
const types: Record<string, string> = {
  rent: 'Rent',
  service: 'Service charge',
  utility: 'Utility',
  agreement: 'Agreement fee',
  other: 'Other',
};

function date(value: string) {
  return new Date(value).toLocaleDateString('en-NG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export default function InvoiceRecords({
  rows,
  receipts = false,
}: {
  rows: InvoiceRow[];
  receipts?: boolean;
}) {
  const copyText = useTranslations();
  const regionTag = useLocale() + '-NG';

  const [query, setQuery] = useState('');
  const [record, setRecord] = useState<InvoiceRow | null>(null);
  const [bucket, setBucket] = useState<Bucket>('all');
  const [scope, setScope] = useState('all');
  const label = receipts ? 'receipts' : 'invoices';
  const options = new Map<string, string>();
  const counts = { all: rows.length, paid: 0, pending: 0, overdue: 0, cancelled: 0 };
  const amounts = { all: 0, paid: 0, pending: 0, overdue: 0, cancelled: 0 };
  const statusOf = (r: InvoiceRow) =>
    r.status === 'paid' || r.status === 'overdue' || r.status === 'cancelled'
      ? r.status
      : 'pending';
  const q = query.trim().toLowerCase();
  const filtered = rows.filter((r) => {
    const key = statusOf(r);
    counts[key]++;
    amounts[key] += r.amount;
    if (key !== 'cancelled') amounts.all += r.amount;
    if (receipts && r.tenant) options.set(r.tenant.id, r.tenant.fullName || r.tenant.email);
    if (!receipts && r.listing) options.set(r.listing.id, r.listing.title);
    return (
      (bucket === 'all' || bucket === key) &&
      (scope === 'all' || scope === (receipts ? r.tenant?.id : r.listing?.id)) &&
      [
        r.invoiceNumber,
        r.type,
        r.tenant?.fullName,
        r.tenant?.email,
        r.listing?.title,
        r.listing?.address,
        r.agreementId,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  });
  const statuses: [Bucket, string, number][] = [
    ['all', 'All', counts.all],
    ['paid', 'Paid', counts.paid],
    ['pending', 'Pending', counts.pending],
    ['overdue', 'Overdue', counts.overdue],
  ];
  if (counts.cancelled) statuses.push(['cancelled', 'Cancelled', counts.cancelled]);
  const currencies = new Set(rows.map((r) => r.currency));
  const total = (key: Bucket) =>
    currencies.size > 1 ? 'Multiple currencies' : money(amounts[key], rows[0]?.currency);
  function exportRows() {
    downloadCsv(label, [
      [
        receipts ? 'Receipt No' : 'Invoice No',
        'Class',
        'Tenant',
        'Property',
        'Amount',
        'Currency',
        'Status',
        'Due',
        'Issued',
        'Settled',
      ],
      ...filtered.map((r) => [
        r.invoiceNumber,
        r.type,
        r.tenant?.fullName ?? '',
        r.listing?.title ?? '',
        r.amount,
        r.currency,
        r.status,
        r.dueDate,
        r.createdAt,
        r.paidAt ?? '',
      ]),
    ]);
  }
  function reset() {
    setQuery('');
    setBucket('all');
    setScope('all');
  }
  return (
    <div className="ef">
      <Heading
        title={receipts ? copyText('navigation.receipts') : 'Billing & invoices'}
        description={
          receipts
            ? 'Review payment status and download receipts for settled invoices.'
            : 'Track rent and service charge invoices across managed properties.'
        }
      >
        <ExportButton onClick={exportRows} disabled={!filtered.length} />
        <Link
          className="ef-btn ef-primary"
          href={base + (receipts ? '/billing' : '/service-charges')}
        >
          <FileText />
          {receipts ? copyText('workspace.viewInvoices') : copyText('common.serviceCharges')}
        </Link>
      </Heading>
      <section className="ef-metrics" aria-label="Invoice summary">
        <Metric
          icon={Receipt}
          label="Total invoiced"
          value={total('all')}
          hint={
            counts.all -
            counts.cancelled +
            (counts.all - counts.cancelled === 1 ? ' invoice' : ' invoices')
          }
        />
        <Metric
          icon={CheckCircle2}
          label={copyText('common.paid')}
          value={total('paid')}
          hint={counts.paid + ' settled'}
        />
        <Metric
          icon={Hourglass}
          label={copyText('common.pending')}
          value={total('pending')}
          hint={counts.pending + ' draft or sent'}
          tone="warning"
        />
        <Metric
          icon={AlertTriangle}
          label={copyText('common.overdue')}
          value={total('overdue')}
          hint={counts.overdue + ' past due'}
          tone="bad"
        />
      </section>
      <section className="ef-panel">
        <div className="ef-tools">
          <SearchBox
            value={query}
            onChange={setQuery}
            placeholder="Search reference, tenant or property"
          />
          {options.size > 1 && (
            <select
              aria-label={receipts ? copyText('navigation.tenant') : copyText('common.property')}
              value={scope}
              onChange={(e) => setScope(e.target.value)}
            >
              <option value="all">{receipts ? 'All tenants' : copyText('navigation.allProperties')}</option>
              {Array.from(options, ([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          )}
          <Filters options={statuses} value={bucket} onChange={setBucket} />
        </div>
        {filtered.length === 0 ? (
          <Empty
            icon={receipts ? Receipt : FileText}
            title={'No ' + label + ' yet'}
            reset={rows.length ? reset : undefined}
          >
            <p>
              {receipts
                ? 'When a tenant pays an invoice, you can download the receipt here.'
                : 'Invoices will appear here when you bill a tenant for a managed property.'}
            </p>
            <Link className="ef-btn" href={base + (receipts ? '/statements' : '/collections')}>
              {receipts ? 'View statements' : 'View collections'}
            </Link>
          </Empty>
        ) : (
          <div className="ef-scroll">
            <table data-records="" className="min-w-[860px]">
              <thead>
                <tr>
                  <th>{copyText('common.reference')}</th>
                  <th>{copyText('navigation.tenant')}</th>
                  <th>{copyText('common.property')}</th>
                  <th>{copyText('common.amount')}</th>
                  <th>Due or paid</th>
                  <th>{copyText('common.status')}</th>
                  <th>{copyText('common.document')}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => {
                  const paid = r.status === 'paid';
                  const href = r.pdfUrl;
                  return (
                    <tr key={r.id}>
                      <td data-label="Reference">
                        <b>{r.invoiceNumber}</b>
                        <small>{types[r.type] ?? r.type}</small>
                      </td>
                      <td data-label="Tenant">
                        {r.tenant?.fullName || '—'}
                        <small>{r.tenant?.email}</small>
                      </td>
                      <td data-label="Property">
                        {r.listing?.title || '—'}
                        <small>{r.listing?.address}</small>
                      </td>
                      <td data-label="Amount" className="whitespace-nowrap font-bold">
                        {money(r.amount, r.currency)}
                      </td>
                      <td data-label="Due or paid" className="whitespace-nowrap">
                        {date(paid && r.paidAt ? r.paidAt : r.dueDate)}
                        <small>
                          {paid && r.paidAt
                            ? 'Paid ' +
                              new Date(r.paidAt).toLocaleTimeString(regionTag, {
                                hour: '2-digit',
                                minute: '2-digit',
                                timeZone: 'Africa/Lagos',
                              }) +
                              ' WAT'
                            : copyText('common.dueDate')}
                        </small>
                      </td>
                      <td data-label="Status">
                        <span className="ef-status" data-status={r.status}>
                          {r.status}
                        </span>
                      </td>
                      <td data-label="Document">
                        {href ? (
                          <a
                            href={href}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={'Open PDF for ' + r.invoiceNumber}
                            className="inline-flex items-center gap-1"
                          >
                            <FileText size={16} />
                            PDF
                          </a>
                        ) : (
                          <button
                            className="ef-btn"
                            onClick={() => setRecord(r)}
                            aria-label={'View ' + r.invoiceNumber}
                          >
                            {copyText('common.view')}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {rows.length > 0 && (
          <footer className="ef-footer">
            {copyText('common.showing')} {filtered.length} of {rows.length} {label}
            {rows.length === 300 ? ' · Latest 300 records' : ''}
          </footer>
        )}
      </section>
      <Dialog
        open={!!record}
        onOpenChange={(open) => {
          if (!open) setRecord(null);
        }}
      >
        {record && (
          <DialogContent className="ef-dialog ef-document">
            <DialogHeader>
              <DialogTitle>
                {receipts && record.status === 'paid' ? 'Payment record' : 'Invoice summary'}
              </DialogTitle>
              <DialogDescription>PropatiBox · {record.invoiceNumber}</DialogDescription>
            </DialogHeader>
            <div className="py-5">
              <p className="text-2xl font-bold">{money(record.amount, record.currency)}</p>
              <span className="ef-status" data-status={record.status}>
                {record.status}
              </span>
            </div>
            <dl>
              {[
                ['Tenant', record.tenant?.fullName || record.tenant?.email],
                ['Property', record.listing?.title],
                ['Address', record.listing?.address],
                ['Category', types[record.type] || record.type],
                ['Due date', date(record.dueDate)],
                ['Payment date', record.paidAt ? date(record.paidAt) : null],
              ].map(
                ([key, value]) =>
                  value && (
                    <div key={key} className="flex justify-between gap-4 border-t py-3">
                      <dt className="shrink-0">{key}</dt>
                      <dd className="text-right font-semibold break-words min-w-0">{value}</dd>
                    </div>
                  )
              )}
            </dl>
            <button className="ef-btn ef-primary mt-4" onClick={() => window.print()}>
              <Printer />
              {copyText('operations.printSavePDF')}
            </button>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
