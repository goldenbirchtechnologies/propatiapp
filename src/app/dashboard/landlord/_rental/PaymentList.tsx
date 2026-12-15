'use client';

import { useTranslations } from 'next-intl';
import { FileDown, ReceiptText } from 'lucide-react';
import { isConfirmedPayment } from '@/lib/tenant-payments';
import { Status, s } from '../_portfolio/Workspace';
import { date, label, money } from '../_portfolio/model';
import { Blank, Export } from './Shared';
import r from './rental.module.css';
import type { Payment } from './payments';

export function paymentTotal(rows: Payment[], status: string) {
  return rows.filter((row) => row.status === status).reduce((sum, row) => sum + row.amount, 0);
}

export function PaymentExport({ rows }: { rows: Payment[] }) {
  return (
    <Export
      name="rental-payments"
      rows={[
        ['Date', 'Tenant', 'Property', 'Type', 'Status', 'Amount (NGN)', 'Reference'],
        ...rows.map((row) => [
          row.date,
          row.tenant,
          row.property,
          row.type,
          row.status,
          row.amount,
          row.reference,
        ]),
      ]}
    />
  );
}

export function PaymentList({ rows, reset }: { rows: Payment[]; reset?: () => void }) {
  const copyText = useTranslations();

  if (!rows.length)
    return (
      <Blank
        icon={ReceiptText}
        title={reset ? copyText('operations.noMatchingPayments') : copyText('dashboard.noPaymentsYet')}
        detail={
          reset
            ? 'Try a different tenant, date or payment filter.'
            : 'Payments will appear here when tenants pay for a rental.'
        }
      >
        {reset && (
          <button className={s.btn} onClick={reset}>
            {copyText('common.clearFilters')}
          </button>
        )}
      </Blank>
    );
  return (
    <div className={r.scroll}>
      <table className={r.table}>
        <thead>
          <tr>
            <th>Tenant / property</th>
            <th>{copyText('common.date')}</th>
            <th>{copyText('common.type')}</th>
            <th>{copyText('common.status')}</th>
            <th>{copyText('common.amount')}</th>
            <th>{copyText('workspace.receipt')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td data-label="Tenant / property">
                <strong>{row.tenant}</strong>
                <small>{row.property}</small>
              </td>
              <td data-label="Date">{date(row.date)}</td>
              <td data-label="Type">{label(row.type)}</td>
              <td data-label="Status">
                <Status value={row.status} />
              </td>
              <td data-label="Amount">
                <strong>{money(row.amount)}</strong>
              </td>
              <td data-label="Receipt">
                {isConfirmedPayment(row.status) ? (
                  <a
                    className={s.link}
                    href={`/api/payments/transactions/${row.id}/receipt`}
                    aria-label={`Download receipt for ${row.tenant}, ${date(row.date)}`}
                  >
                    <FileDown size={17} />
                    PDF
                  </a>
                ) : (
                  '—'
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
