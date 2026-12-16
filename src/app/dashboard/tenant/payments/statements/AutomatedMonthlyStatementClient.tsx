'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, Info, Printer, ArrowRight } from 'lucide-react';
import {
  CurrencySelect,
  DownloadButton,
  EmptyState,
  FinanceLayout,
  Metric,
  PropertySelect,
} from '@/components/payments/TenantFinanceUI';
import {
  buildTenantStatement,
  currentMonth,
  localDate,
  money,
  type TenantFinanceData,
} from '@/lib/tenant-payments';
import PropatiBoxLogo from '@/components/brand/PropatiBoxLogo';

export default function AutomatedMonthlyStatementClient({ data }: { data: TenantFinanceData }) {
  const copyText = useTranslations();

  const [month, setMonth] = useState(currentMonth(new Date(data.generatedAt)));
  const [currency, setCurrency] = useState('NGN');
  const [property, setProperty] = useState('');
  const statement = buildTenantStatement(data, month, property, currency);
  const period = new Date(`${month}-15T12:00:00Z`).toLocaleDateString('en-NG', {
    month: 'long',
    year: 'numeric',
    timeZone: 'Africa/Lagos',
  });
  const propertyName =
    [...data.invoices, ...data.payments].find((p) => p.propertyId === property)?.property ||
    'All properties';
  const statementUrl = `/api/tenant/finance/statement?${new URLSearchParams({ month, currency, property })}`;
  const changeMonth = (delta: number) => {
    const date = new Date(`${month}-15T12:00:00Z`);
    date.setUTCMonth(date.getUTCMonth() + delta);
    setMonth(date.toISOString().slice(0, 7));
  };
  return (
    <FinanceLayout
      view="statements"
      title={copyText('navigation.statements')}
      description="Review charges, payments and balances by month."
      actions={
        <>
          <button
            className="finance-button"
            onClick={() => window.print()}
            disabled={statement.missingDates}
          >
            <Printer size={15} />
            {copyText('workflow.print')}
          </button>
          {!statement.missingDates && (
            <DownloadButton href={statementUrl} filename={`propatibox-statement-${month}.pdf`} />
          )}
        </>
      }
    >
      <div
        className="finance-toolbar finance-no-print"
        style={{ border: '1px solid var(--finance-line)', borderRadius: 10 }}
      >
        <div className="finance-actions">
          <button
            className="finance-button"
            aria-label={copyText('workspace.previousMonth')}
            onClick={() => changeMonth(-1)}
          >
            <ChevronLeft size={16} />
          </button>
          <label className="finance-field">
            Statement month
            <input
              type="month"
              value={month}
              max={currentMonth()}
              onChange={(e) => {
                if (/^\d{4}-(0[1-9]|1[0-2])$/.test(e.target.value)) setMonth(e.target.value);
              }}
            />
          </label>
          <button
            className="finance-button"
            aria-label={copyText('workspace.nextMonth')}
            disabled={month >= currentMonth()}
            onClick={() => changeMonth(1)}
          >
            <ChevronRight size={16} />
          </button>
        </div>
        <PropertySelect data={data} value={property} onChange={setProperty} />
        <CurrencySelect data={data} value={currency} onChange={setCurrency} />
      </div>
      {statement.missingDates && (
        <p className="finance-error" role="alert">
          Some paid invoices have no recorded payment date. The statement may be incomplete, so
          exports are paused. Contact support to correct the records.
        </p>
      )}
      <article className="finance-document" aria-label={`Account statement for ${period}`}>
        <div className="finance-document-header">
          <div>
            <div className="finance-wordmark"><PropatiBoxLogo size="sm" variant="horizontal" href={null} /></div>
            <p className="finance-secondary">Tenant account statement</p>
          </div>
          <div>
            <h2>{period}</h2>
            <p className="finance-secondary">
              {currency} · Generated {localDate(data.generatedAt)}
            </p>
          </div>
        </div>
        <dl className="finance-document-meta">
          <div>
            <dt>Prepared for</dt>
            <dd>{data.tenantName}</dd>
          </div>
          <div>
            <dt>{copyText('common.property')}</dt>
            <dd>{propertyName}</dd>
          </div>
        </dl>
        <dl className="finance-summary">
          <Metric label="Opening balance" value={money(statement.opening, currency)} />
          <Metric label="New charges" value={money(statement.charges, currency)} />
          <Metric label="Invoice payments" value={money(statement.payments, currency)} />
          <Metric label="Closing balance" value={money(statement.closing, currency)} />
        </dl>
        {!statement.entries.length ? (
          <EmptyState
            icon="file"
            title={`No invoice activity for ${period}`}
            description={
              statement.opening
                ? 'Your opening balance carries forward. Choose another month to see earlier activity.'
                : 'No invoices or payments against invoices were recorded for this month.'
            }
          >
            <button className="finance-button finance-no-print" onClick={() => changeMonth(-1)}>
              View previous month
            </button>
          </EmptyState>
        ) : (
          <div className="finance-table-scroll">
            <table className="finance-table">
              <thead>
                <tr>
                  <th>{copyText('common.date')}</th>
                  <th>Description / reference</th>
                  <th className="numeric">Charge</th>
                  <th className="numeric">{copyText('common.payment')}</th>
                  <th className="numeric">Balance</th>
                </tr>
              </thead>
              <tbody>
                {statement.entries.map((row) => (
                  <tr key={row.id}>
                    <td className="whitespace-nowrap">{localDate(row.date)}</td>
                    <td className="property">
                      <strong>{row.description}</strong>
                      <span className="finance-secondary">{row.property}</span>
                      <span className="finance-secondary">{row.reference}</span>
                    </td>
                    <td className="numeric">{row.charge ? money(row.charge, currency) : '—'}</td>
                    <td className="numeric">{row.payment ? money(row.payment, currency) : '—'}</td>
                    <td className="numeric">
                      <strong>{money(row.balance, currency)}</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="finance-secondary mt-6">
          The account balance includes issued invoices and recorded payments against them. Other
          confirmed property payments are listed separately and do not reduce this invoice balance.
        </p>
        {statement.otherPayments.length > 0 && (
          <section className="mt-8">
            <h2>Other confirmed payments</h2>
            <p className="finance-secondary mb-4">Property payments without a linked invoice.</p>
            <div className="finance-table-scroll">
              <table className="finance-table">
                <thead>
                  <tr>
                    <th>Payment date</th>
                    <th>Property / reference</th>
                    <th className="numeric">{copyText('common.amount')}</th>
                  </tr>
                </thead>
                <tbody>
                  {statement.otherPayments.map((p) => (
                    <tr key={p.id}>
                      <td>{localDate(p.paidAt)}</td>
                      <td className="property">
                        <strong>{p.property}</strong>
                        <span className="finance-secondary break-all">{p.reference}</span>
                      </td>
                      <td className="numeric">{money(p.amountKobo, p.currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </article>
      <div className="finance-note finance-no-print">
        <Info size={17} />
        <div>
          <strong>Prefer automatic payments?</strong>
          <p>
            Manage your mandate and payment schedule in{' '}
            <Link className="finance-link" href="/dashboard/tenant/payments/auto-pay">
              auto-pay settings
              <ArrowRight size={12} className="inline ml-1" />
            </Link>
            .
          </p>
        </div>
      </div>
    </FinanceLayout>
  );
}
