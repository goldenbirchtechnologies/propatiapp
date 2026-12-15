'use client';

import { useTranslations, useLocale } from 'next-intl';
import { useState } from 'react';
import { localDay } from '@/lib/tenant-payments';
import { Filter } from '../_rental/Shared';
import { Finance } from '../_finance/Finance';
import { ReportDownload, WalletLedger } from '../_finance/Reports';
import { periodDates } from '../_finance/model';

export default function StatementsClient() {
  const copyText = useTranslations();
  const regionTag = useLocale() + '-NG';

  const current = localDay(new Date().toISOString()).slice(0, 4);
  const [year, setYear] = useState(current);
  const [month, setMonth] = useState('all');
  const range = periodDates(year, month);
  return (
    <Finance
      title={copyText('navigation.statements')}
      description="Review wallet activity and download a profit and loss statement for the selected period."
      actions={
        <>
          <ReportDownload secondary format="csv" title="P&L CSV" range={range} />
          <ReportDownload title="P&L PDF" range={range} />
        </>
      }
    >
      <WalletLedger
        summary
        range={range}
        filters={
          <>
            <Filter label={copyText('operations.year')} value={year} onChange={setYear}>
              {Array.from({ length: 6 }, (_, i) => (
                <option key={i}>{Number(current) - i}</option>
              ))}
            </Filter>
            <Filter label="Month" value={month} onChange={setMonth}>
              <option value="all">{copyText('operations.allMonths')}</option>
              {Array.from({ length: 12 }, (_, i) => (
                <option value={String(i + 1).padStart(2, '0')} key={i}>
                  {new Date(2024, i, 1).toLocaleString(regionTag, { month: 'long' })}
                </option>
              ))}
            </Filter>
          </>
        }
      />
    </Finance>
  );
}
