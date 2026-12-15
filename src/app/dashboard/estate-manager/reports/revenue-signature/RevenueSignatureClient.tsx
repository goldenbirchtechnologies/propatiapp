'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, BarChart3, Download, FileText, Home, Receipt, Wallet } from 'lucide-react';
import {
  base,
  downloadCsv,
  Empty,
  Failure,
  Heading,
  Loading,
  Metric,
  money,
} from '../../_finance/ui';
import { useFinanceData } from '../../_finance/useFinanceData';

type Month = {
  month: string;
  billed: number;
  rent: number;
  service: number;
  collected: number;
  netCashMovement: number;
};
type Revenue = {
  monthlyTrend: Month[];
  kpis: { billed: number; collected: number; receivables: number; netOperatingIncome: number };
  revenueBreakdown: { transactions: number }[];
};
export default function RevenueSignatureClient() {
  const copyText = useTranslations();

  const now = new Date().getFullYear();
  const [year, setYear] = useState(now);
  const [format, setFormat] = useState('csv');
  const { organization, data, error, loading, retry } = useFinanceData<Revenue>(
    year + '-01-01',
    year + '-12-31',
    'revenue'
  );
  const months = data?.monthlyTrend ?? [];
  const max = Math.max(0, ...months.map((m) => m.billed));
  const count = data?.revenueBreakdown.reduce((sum, item) => sum + item.transactions, 0) ?? 0;
  const hasData = months.some((m) => m.billed || m.collected || m.netCashMovement);
  const headers = ['Month', 'Billed', 'Rent', 'Service charges', 'Collected', 'Net cash'];
  function exportSummary() {
    const name = 'revenue-signature-' + year;
    if (format === 'csv')
      return downloadCsv(name, [
        headers,
        ...months.map((m) => [
          m.month,
          m.billed,
          m.rent,
          m.service,
          m.collected,
          m.netCashMovement,
        ]),
      ]);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(months, null, 2)], { type: 'application/json' })
    );
    link.download = name + '.json';
    link.click();
    URL.revokeObjectURL(link.href);
  }
  return (
    <div className="ef">
      <Heading
        title="Revenue signature"
        description={'Monthly revenue by source for ' + (organization?.name || 'your estate') + '.'}
      >
        <Link className="ef-btn" href={base + '/reports'}>
          <ArrowLeft />
          {copyText('navigation.reports')}
        </Link>
      </Heading>
      <section className="ef-panel">
        <div className="ef-tools">
          <h2>Annual breakdown</h2>
          <select aria-label={copyText('operations.year')} value={year} onChange={(e) => setYear(Number(e.target.value))}>
            {Array.from({ length: now - 2019 }, (_, i) => (
              <option key={i}>{now - i}</option>
            ))}
          </select>
          <select
            aria-label="File format"
            value={format}
            onChange={(e) => setFormat(e.target.value)}
          >
            <option value="csv">CSV</option>
            <option value="json">JSON</option>
          </select>
          <button className="ef-btn ef-primary" disabled={!hasData} onClick={exportSummary}>
            <Download />
            {copyText('common.export')}
          </button>
        </div>
      </section>
      {!organization ? (
        <p>Select an organization to view revenue.</p>
      ) : error ? (
        <Failure message={error} retry={retry} />
      ) : loading || !data ? (
        <Loading />
      ) : !hasData ? (
        <section className="ef-panel">
          <Empty icon={BarChart3} title={'No revenue for ' + year}>
            <p>Try another year or review your billing records.</p>
            <Link className="ef-btn" href={base + '/billing'}>
              {copyText('workspace.viewInvoices')}
            </Link>
          </Empty>
        </section>
      ) : (
        <>
          <section className="ef-metrics">
            <Metric
              icon={FileText}
              label="Total billed"
              value={money(data.kpis.billed)}
              hint={count + ' records'}
            />
            <Metric
              icon={Home}
              label="Rent billed"
              value={money(months.reduce((s, m) => s + m.rent, 0))}
            />
            <Metric
              icon={Receipt}
              label={copyText('common.serviceCharges')}
              value={money(months.reduce((s, m) => s + m.service, 0))}
            />
            <Metric
              icon={Wallet}
              label="Net cash"
              value={money(data.kpis.netOperatingIncome)}
              hint={money(data.kpis.receivables) + ' outstanding'}
            />
          </section>
          <section className="ef-panel">
            <div className="ef-tools">
              <h2>Monthly totals</h2>
              <span>{money(data.kpis.collected)} collected</span>
            </div>
            <div className="ef-scroll">
              <table data-records="" className="min-w-[780px]">
                <thead>
                  <tr>
                    {headers.map((h) => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {months.map((m) => (
                    <tr key={m.month}>
                      <td data-label="Month">{m.month}</td>
                      <td data-label="Billed">
                        <b>{money(m.billed)}</b>
                        <progress
                          className="block mt-1 h-2 accent-primary"
                          value={m.billed}
                          max={max || 1}
                          aria-label={m.month + ' billed relative to highest month'}
                        />
                      </td>
                      <td data-label="Rent">{money(m.rent)}</td>
                      <td data-label="Service charges">{money(m.service)}</td>
                      <td data-label="Collected">{money(m.collected)}</td>
                      <td data-label="Net cash">{money(m.netCashMovement)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
