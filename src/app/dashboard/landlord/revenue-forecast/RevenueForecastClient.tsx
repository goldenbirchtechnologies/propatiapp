'use client';

import { useTranslations } from 'next-intl';
import { money } from '../_finance/model';

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Building2,
  ChartColumn,
  ReceiptText,
  SlidersHorizontal,
  Wallet,
  TrendingUp,
} from 'lucide-react';
import { Empty, Panel, Facts } from '../_portfolio/Workspace';
import { count } from '../_portfolio/model';
import { Export, Filter } from '../_rental/Shared';
import { Finance, Summary, f, s, finance } from '../_finance/Finance';
import { ReportDownload } from '../_finance/Reports';
import { Trend } from '../_finance/Trend';

export default function RevenueForecastClient({
  monthly,
  today,
  listings,
  transactions,
}: {
  monthly: number[];
  today: string;
  listings: number;
  transactions: number;
}) {
  const copyText = useTranslations();

  const [horizon, setHorizon] = useState('3');
  const year = today.slice(0, 4);
  const total = monthly.reduce((a, b) => a + b, 0);
  const average = total / monthly.length;
  const window = Number(horizon);
  const points = Array.from({ length: monthly.length + window }, (_, i) => ({
    month: new Date(Date.UTC(Number(year), i, 1)).toLocaleString('en-GB', {
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    }),
    amount: monthly[i] ?? average,
    forecast: i >= monthly.length,
  })).slice(-12);
  return (
    <Finance
      title={copyText('sections.revenueForecast')}
      description="Estimate future income from payments released to you this year."
      actions={
        <>
          <ReportDownload secondary range={{ from: year + '-01-01', to: today }} title="P&L PDF" />
          <Link className={s.primary} href={finance + '/scenario-builder'}>
            <SlidersHorizontal size={16} />
            Build scenario
          </Link>
        </>
      }
    >
      <Summary
        items={[
          [
            'Revenue this year',
            <span>{money(total)}</span>,
            Wallet,
            count(transactions, 'released payment'),
          ],
          ['Monthly average', <span>{money(average)}</span>, ChartColumn, 'Includes this month'],
          [
            'Next ' + horizon + ' months',
            <span>{transactions ? money(average * window) : '—'}</span>,
            TrendingUp,
            'Estimated revenue',
          ],
          ['Listings', listings, Building2, 'Across your portfolio'],
        ]}
      />
      <div className={s.split}>
        <Panel
          title="Monthly revenue"
          icon={ChartColumn}
          action={
            <Filter label="Forecast horizon" value={horizon} onChange={setHorizon}>
              <option value="3">Next 3 months</option>
              <option value="6">Next 6 months</option>
            </Filter>
          }
        >
          {transactions ? (
            <>
              <div className={f.legend}>
                <span>{copyText('common.released')}</span>
                <span>Estimated</span>
              </div>
              <Trend points={points} />
            </>
          ) : (
            <Empty
              title="No released payments this year"
              detail="Your first released payment will give us a starting point for the chart."
              icon={ReceiptText}
              action={
                <Link className={s.link} href={finance + '/forecasting'}>
                  View scheduled rent <ArrowRight size={14} />
                </Link>
              }
            />
          )}
          <div className={s.row}>
            <div className={s.grow}>
              <Link className={s.link} href="/dashboard/landlord/revenue-forecast/report">
                Full revenue report <ArrowRight size={14} />
              </Link>
            </div>
            {transactions > 0 && (
              <Export
                name="monthly-revenue"
                rows={[
                  ['Month', 'Series', 'Revenue (NGN)'],
                  ...points.map((p) => [
                    p.month,
                    p.forecast ? 'Estimated' : 'Released',
                    p.amount.toFixed(2),
                  ]),
                ]}
              />
            )}
          </div>
        </Panel>
        <Panel title="How the estimate works" icon={TrendingUp}>
          <p className={s.copy}>
            Each future month uses your average monthly revenue since January. Months without
            payments count as zero.
          </p>
          <Facts
            items={[
              ['Months so far', monthly.length],
              ['Monthly average', money(average)],
              ['Projected annual revenue', transactions ? money(average * 12) : '—'],
            ]}
          />
          <div className={s.row}>
            <small>For a different occupancy rate or rent amount, try the scenario builder.</small>
            <Link className={s.link} href={finance + '/scenario-builder'}>
              Model rental income <ArrowRight size={14} />
            </Link>
          </div>
        </Panel>
      </div>
    </Finance>
  );
}
