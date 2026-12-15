'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Building2, TrendingDown, TrendingUp, Wallet } from 'lucide-react';
import { base, Heading, Metric, money } from '../../_finance/ui';
interface Scenario {
  name: string;
  occupancyRate: number;
  monthlyIncome: number;
  monthlyExpenses: number;
}

interface ScenarioBuilderClientProps {
  scenarios: Scenario[];
  hasRealData: boolean;
  orgName?: string | null;
}

export default function ScenarioBuilderClient({
  scenarios,
  hasRealData,
  orgName,
}: ScenarioBuilderClientProps) {
  const copyText = useTranslations();

  const [index, setIndex] = useState(0);
  const current = scenarios[index];
  const net = current.monthlyIncome - current.monthlyExpenses;
  return (
    <div className="ef">
      <Heading
        title={copyText('sections.scenarioBuilder')}
        description={'Compare monthly projections for ' + (orgName || 'your estate') + '.'}
      >
        <Link href={base + '/financials'} className="ef-btn">
          <ArrowLeft />
          {copyText('operations.financialOverview')}
        </Link>
      </Heading>
      {!hasRealData && (
        <p className="ef-panel p-4" role="note">
          Preview only. These projections use sample figures because there are no registered units.
        </p>
      )}
      <div className="ef-tabs" role="group" aria-label="Select scenario">
        {scenarios.map((s, i) => (
          <button key={s.name} aria-pressed={i === index} onClick={() => setIndex(i)}>
            {s.name}
          </button>
        ))}
      </div>
      <section className="ef-metrics" aria-live="polite">
        <Metric
          icon={Wallet}
          label="Monthly net"
          value={money(net)}
          hint={
            current.monthlyIncome
              ? ((net / current.monthlyIncome) * 100).toFixed(1) + '% margin'
              : 'No income'
          }
        />
        <Metric icon={TrendingUp} label={copyText('operations.income')} value={money(current.monthlyIncome)} />
        <Metric
          icon={TrendingDown}
          label={copyText('common.expenses')}
          value={money(current.monthlyExpenses)}
          tone="warning"
        />
        <Metric icon={Building2} label={copyText('common.occupancy')} value={current.occupancyRate.toFixed(1) + '%'} />
      </section>
      <section className="ef-panel">
        <div className="ef-tools">
          <h2>Scenario comparison</h2>
          <Link className="ef-btn" href={base + '/ledger'}>
            {copyText('workflow.ledger')}
          </Link>
        </div>
        <div className="ef-scroll">
          <table data-records="" className="min-w-[720px]">
            <thead>
              <tr>
                <th>Scenario</th>
                <th>{copyText('common.occupancy')}</th>
                <th>{copyText('operations.income')}</th>
                <th>{copyText('common.expenses')}</th>
                <th>Monthly net</th>
                <th>Margin</th>
              </tr>
            </thead>
            <tbody>
              {scenarios.map((s, i) => {
                const balance = s.monthlyIncome - s.monthlyExpenses;
                return (
                  <tr key={s.name} className={i === index ? 'bg-[var(--em-soft)]' : ''}>
                    <td data-label="Scenario">
                      <b>{s.name}</b>
                    </td>
                    <td data-label="Occupancy">
                      {s.occupancyRate.toFixed(1)}%
                      <progress
                        className="block h-2 mt-2 accent-primary"
                        max={100}
                        value={s.occupancyRate}
                      />
                    </td>
                    <td data-label="Income">{money(s.monthlyIncome)}</td>
                    <td data-label="Expenses">{money(s.monthlyExpenses)}</td>
                    <td data-label="Monthly net">
                      <b>{money(balance)}</b>
                    </td>
                    <td data-label="Margin">
                      {s.monthlyIncome ? ((balance / s.monthlyIncome) * 100).toFixed(1) + '%' : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
