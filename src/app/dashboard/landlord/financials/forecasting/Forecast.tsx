'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  CalendarDays,
  ChartColumn,
  SlidersHorizontal,
  NotebookPen,
  TrendingUp,
} from 'lucide-react';
import { localDay } from '@/lib/tenant-payments';
import { Empty, Panel } from '../../_portfolio/Workspace';
import { root, count, date } from '../../_portfolio/model';
import { Export, Filter } from '../../_rental/Shared';
import { Finance, Result, useRecords, Engraving, f, s, finance } from '../../_finance/Finance';
import { money, projection, reportDates } from '../../_finance/model';
import { Trend } from '../../_finance/Trend';
import { ReportDownload } from '../../_finance/Reports';

type Schedule = {
  id: string;
  amount: string | number;
  status: string;
  paidAt?: string;
  dueDate: string;
  agreement?: { listing?: { title: string }; tenant?: { fullName: string } };
};
type Saved = {
  id: string;
  name: string;
  createdAt: string;
  assumptions: { units?: number; rent?: number; occ?: number; expenses?: { amount: number }[] };
};
const builder = finance + '/scenario-builder';
export default function Forecast() {
  const copyText = useTranslations();

  const rent = useRecords<Schedule[]>(
    '/api/dashboard/landlord/rent',
    [],
    'Could not load your rent schedule.',
  );
  const saved = useRecords<{ scenarios: Saved[] }>(
    '/api/scenarios',
    { scenarios: [] },
    'Could not load saved scenarios.',
  );
  const [months, setMonths] = useState('6');
  const today = localDay(new Date().toISOString());
  const [year, month] = today.split('-').map(Number);
  const end = new Date(Date.UTC(year, month - 1 + Number(months), 1)).toISOString().slice(0, 10);
  const due = rent.data
    .filter((t) => !t.paidAt && t.status !== 'paid' && t.dueDate >= today && t.dueDate < end)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const points = Array.from({ length: Number(months) }, (_, i) => {
    const day = new Date(Date.UTC(year, month - 1 + i, 1));
    const key = day.toISOString().slice(0, 7);
    return {
      month: day.toLocaleString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' }),
      amount: due
        .filter((t) => t.dueDate.startsWith(key))
        .reduce((n, t) => n + Number(t.amount), 0),
    };
  });
  return (
    <Finance
      title={copyText('sections.financialForecasting')}
      description="Plan around upcoming rent and compare your saved scenarios."
      actions={
        <>
          <ReportDownload range={reportDates('year')} secondary title="P&L PDF" />
          <Link href={builder} className={s.primary}>
            <SlidersHorizontal size={16} />
            Build scenario
          </Link>
        </>
      }
    >
      <Result state={rent}>
        <div className={s.split}>
          <Panel
            title="Scheduled rent"
            icon={CalendarDays}
            action={
              <Filter label="Forecast window" value={months} onChange={setMonths}>
                {[3, 6, 12].map((n) => (
                  <option key={n} value={n}>
                    {n} months
                  </option>
                ))}
              </Filter>
            }
          >
            {due.length ? (
              <Trend points={points} />
            ) : (
              <Empty
                title="No rent scheduled"
                icon={CalendarDays}
                detail="Choose a longer period or review your rent schedule."
                action={
                  <Link className={s.link} href={root + '/rents'}>
                    View rent schedule <ArrowRight size={14} />
                  </Link>
                }
              />
            )}
          </Panel>
          <section className={f.hero}>
            <Engraving />
            <div className={f.heroTitle}>
              <TrendingUp size={18} />
              Expected rent
            </div>
            <strong className={f.balance}>{money(points.reduce((a, p) => a + p.amount, 0))}</strong>
            <small>
              {count(due.length, 'unpaid instalment')} from {date(today)} to{' '}
              {date(new Date(Date.parse(end) - 86400000).toISOString())}.
            </small>
            <div>
              <Link className={s.btn + ' ' + f.light} href={root + '/revenue-forecast'}>
                {copyText('sections.revenueForecast')} <ArrowRight size={15} />
              </Link>
            </div>
          </section>
        </div>
      </Result>
      <div className={s.pair}>
        <Panel
          title="Upcoming payments"
          icon={ChartColumn}
          action={
            <Export
              name="scheduled-rent"
              rows={[
                ['Due date', 'Property', 'Tenant', 'Amount (NGN)'],
                ...due.map((t) => [
                  t.dueDate,
                  t.agreement?.listing?.title,
                  t.agreement?.tenant?.fullName,
                  t.amount,
                ]),
              ]}
            />
          }
        >
          <Result state={rent}>
            {due.length ? (
              due.slice(0, 6).map((t) => (
                <div key={t.id} className={s.row}>
                  <div className={s.grow}>
                    <strong>{t.agreement?.listing?.title || copyText('navigation.rent')}</strong>
                    <small>
                      {t.agreement?.tenant?.fullName} · {date(t.dueDate)}
                    </small>
                  </div>
                  <strong>{money(Number(t.amount))}</strong>
                </div>
              ))
            ) : (
              <small>No payments due in this period.</small>
            )}
            <div className={s.row}>
              <Link className={s.link} href={root + '/rents'}>
                Full rent schedule <ArrowRight size={14} />
              </Link>
            </div>
          </Result>
        </Panel>
        <Panel
          title="Saved scenarios"
          icon={NotebookPen}
          action={
            <Link className={s.link} href={builder}>
              New scenario <ArrowRight size={14} />
            </Link>
          }
        >
          <Result state={saved}>
            {saved.data.scenarios.length ? (
              saved.data.scenarios.map(({ id, name, createdAt, assumptions: a }) => {
                const expenses = Array.isArray(a.expenses)
                  ? a.expenses.reduce((n, e) => n + Number(e?.amount ?? 0), 0)
                  : 0;
                const { annual } = projection(
                  Number(a.units),
                  Number(a.rent),
                  Number(a.occ),
                  expenses,
                );
                return (
                  <div key={id} className={s.row}>
                    <div className={s.grow}>
                      <strong>{name}</strong>
                      <small>
                        {date(createdAt)}
                        {Number.isFinite(annual) && ' · ' + a.occ + '% occupancy'}
                      </small>
                    </div>
                    {Number.isFinite(annual) && (
                      <div>
                        <strong>{money(annual)}</strong>
                        <small>Net per year</small>
                      </div>
                    )}
                  </div>
                );
              })
            ) : (
              <Empty
                title="No saved scenarios"
                icon={SlidersHorizontal}
                detail="Save a scenario to compare annual income at different occupancy rates."
              />
            )}
          </Result>
        </Panel>
      </div>
    </Finance>
  );
}
