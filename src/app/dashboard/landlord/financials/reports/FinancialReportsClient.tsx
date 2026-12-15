'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { ChartNoAxesColumn, Landmark, ArrowRightLeft, CheckCircle2 } from 'lucide-react';
import { date } from '../../_portfolio/model';
import { Filter } from '../../_rental/Shared';
import { Finance, s, r, f } from '../../_finance/Finance';
import { ReportDownload, WalletLedger } from '../../_finance/Reports';
import { reportDates } from '../../_finance/model';

const types = [
  {
    id: 'pl',
    name: 'Profit and loss',
    description: 'Income, expenses and net earnings',
    icon: ChartNoAxesColumn,
  },
  {
    id: 'balance-sheet',
    name: 'Balance sheet',
    description: 'Assets, liabilities and equity',
    icon: Landmark,
  },
  {
    id: 'cashflow',
    name: 'Cash flow',
    description: 'Money received and paid out',
    icon: ArrowRightLeft,
  },
];
export default function FinancialReportsClient() {
  const copyText = useTranslations();

  const [type, setType] = useState('pl');
  const [format, setFormat] = useState('csv');
  const [period, setPeriod] = useState('year');
  const range = reportDates(period);
  return (
    <Finance
      title={copyText('sections.financialReports')}
      description="Choose a report, a period and a file format to download."
    >
      <section className={r.directory}>
        <div className={r.heading}>
          <h2>Report type</h2>
        </div>
        <div className={f.options}>
          {types.map(({ id, name, description, icon: Icon }) => (
            <button key={id} aria-pressed={type === id} onClick={() => setType(id)}>
              <Icon size={23} />
              <strong>{name}</strong>
              <small>{description}</small>
              {type === id && <CheckCircle2 size={17} />}
            </button>
          ))}
        </div>
        <div className={r.heading}>
          <div className={s.actions}>
            <Filter label={copyText('common.period')} value={period} onChange={setPeriod}>
              <option value="month">{copyText('workspace.thisMonth')}</option>
              <option value="quarter">This quarter</option>
              <option value="year">This year</option>
            </Filter>
            <Filter label="Format" value={format} onChange={setFormat}>
              <option value="csv">CSV</option>
              <option value="pdf">PDF</option>
            </Filter>
            <small>
              {date(range.from)} – {date(range.to)}
            </small>
          </div>
          <ReportDownload
            key={type + period + format}
            type={type}
            range={range}
            format={format}
            title={'Download ' + format.toUpperCase()}
          />
        </div>
      </section>
      <WalletLedger range={range} />
    </Finance>
  );
}
