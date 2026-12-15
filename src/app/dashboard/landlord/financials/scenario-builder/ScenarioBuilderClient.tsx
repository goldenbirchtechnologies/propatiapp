'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  CheckCircle2,
  Plus,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
  ChartColumn,
} from 'lucide-react';

import { Facts, Panel } from '../../_portfolio/Workspace';
import { Export } from '../../_rental/Shared';
import { Engraving, Finance, finance, s, r, f } from '../../_finance/Finance';
import { money, projection } from '../../_finance/model';

const presets = [
  { name: 'Baseline', rate: 72, icon: ChartColumn },
  { name: 'Optimistic', rate: 88, icon: TrendingUp },
  { name: 'Pessimistic', rate: 55, icon: TrendingDown },
];
const initialExpenses = () =>
  ['Utilities', 'Security', 'Levies', 'Maintenance', 'Other costs'].map((title) => ({
    title,
    amount: 0,
  }));

export default function ScenarioBuilderClient({
  baseRevenue,
  portfolios,
}: {
  baseRevenue: number;
  portfolios: { units: number; avgMonthlyRent: number };
}) {
  const copyText = useTranslations();

  const initial = {
    units: portfolios.units,
    atRisk: 0,
    rent: portfolios.avgMonthlyRent,
    occ: 72,
    inflation: 12,
    expenses: initialExpenses(),
  };
  const [model, update] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');
  const [name, setName] = useState('');
  const { units, rent, atRisk, occ, inflation, expenses } = model;
  const costs = expenses.reduce((a, e) => a + e.amount, 0);
  const { gross, net, annual, breakEven } = projection(units, rent, occ, costs);
  const title =
    name.trim() ||
    (presets.find((p) => p.rate === occ)?.name ?? 'Custom') + ' · ' + occ + '% occupancy';
  const snapshot = JSON.stringify({ name: title, assumptions: model });
  const valid = units >= 1 && rent > 0 && expenses.every((e) => e.title.trim());
  function change(fields: Partial<typeof model>) {
    setError('');
    update({ ...model, ...fields });
  }
  function editExpense(index: number, fields: Partial<(typeof expenses)[number]>) {
    change({
      expenses: expenses.map((expense, i) => (i === index ? { ...expense, ...fields } : expense)),
    });
  }
  async function save() {
    if (!valid || saving) return;
    setSaving(true);
    setError('');
    try {
      const res = await fetch('/api/scenarios', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: snapshot,
      });
      if (!res.ok || !(await res.json()).success) throw Error();
      setSaved(snapshot);
    } catch {
      setError('Could not save this scenario. Your edits are still here.');
    } finally {
      setSaving(false);
    }
  }
  const csv = [
    ['Assumption', 'Value'],
    ['Scenario', title],
    ['Units', units],
    ['At risk', atRisk],
    ['Monthly rent (NGN)', rent],
    ['Occupancy (%)', occ],
    ['Annual rent increase (%)', inflation],
    ...expenses.map((e) => [e.title, e.amount]),
    ['Monthly expenses', costs],
    ['Monthly gross', gross],
    ['Monthly net', net],
    ['Annual net', annual],
  ];
  return (
    <Finance
      title={copyText('sections.scenarioBuilder')}
      description="Test how occupancy, rent and expenses affect your annual income."
      actions={
        <>
          <button
            className={s.btn}
            onClick={() => {
              update(initial);
              setName('');
              setError('');
              setSaved('');
            }}
            disabled={saving}
          >
            <RotateCcw size={15} />
            {copyText('common.reset')}
          </button>
          <Export name="rental-scenario" rows={csv} />
          <button
            className={s.primary}
            disabled={!valid || saving || saved === snapshot}
            onClick={save}
          >
            <Save size={16} />
            {saving ? copyText('common.saving') : saved === snapshot ? copyText('common.saved') : 'Save scenario'}
          </button>
        </>
      }
    >
      {error && (
        <p className={f.error} role="alert">
          {error}
        </p>
      )}
      <div className={s.split}>
        <section className={r.directory}>
          <div className={r.heading}>
            <h2>Occupancy scenarios</h2>
            <small>Monthly gross rent</small>
          </div>
          <div className={f.options}>
            {presets.map(({ name, rate, icon: Icon }) => (
              <button key={rate} aria-pressed={occ === rate} onClick={() => change({ occ: rate })}>
                <Icon size={20} />
                <strong>{name}</strong>
                <small>
                  {rate}% · {money((units * rent * rate) / 100)}
                </small>
                {occ === rate && <CheckCircle2 size={16} />}
              </button>
            ))}
          </div>
          <label className={f.slider}>
            <span className={s.inline}>
              <strong className={s.grow}>Target occupancy</strong>
              {occ}%
            </span>
            <input
              type="range"
              value={occ}
              min={0}
              max={100}
              aria-label="Target occupancy"
              onChange={(e) => change({ occ: Number(e.target.value) })}
            />
          </label>
        </section>
        <section className={f.hero}>
          <Engraving />
          <div className={f.heroTitle}>
            <TrendingUp size={18} />
            Estimated annual net income
          </div>
          <strong className={f.balance} aria-live="polite">
            {money(annual)}
          </strong>
          <small>
            {money(gross)} monthly rent less {money(costs)} in expenses
          </small>
          <div>
            <strong>{money(net)}</strong> {copyText('discovery.perMonth')}
          </div>
          <small>
            {breakEven === null
              ? 'Enter units and monthly rent to see break-even occupancy.'
              : breakEven > 100
                ? 'Expenses exceed rent even at full occupancy.'
                : 'Break-even occupancy of ' + breakEven.toFixed(1) + '%'}
          </small>
        </section>
      </div>
      <div className={s.pair}>
        <Panel title="Rental assumptions" icon={SlidersHorizontal}>
          <div className={f.form}>
            <label>
              Scenario name
              <input
                type="text"
                maxLength={120}
                value={name}
                placeholder={title}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <div className={f.fields}>
              <label>
                Rental units
                <input
                  type="number"
                  min={0}
                  value={units || ''}
                  placeholder="0"
                  onChange={(e) => {
                    const units = Math.max(0, Math.floor(Number(e.target.value)));
                    change({ units, atRisk: Math.min(atRisk, units) });
                  }}
                />
              </label>
              <label>
                Units at risk
                <input
                  type="number"
                  min={0}
                  max={units}
                  value={atRisk || ''}
                  placeholder="0"
                  onChange={(e) =>
                    change({
                      atRisk: Math.min(units, Math.max(0, Math.floor(Number(e.target.value)))),
                    })
                  }
                />
              </label>
              <label>
                Rent per unit (₦/month)
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={rent || ''}
                  placeholder="0"
                  onChange={(e) => change({ rent: Math.max(0, Number(e.target.value)) })}
                />
              </label>
              <label>
                Annual rent increase (%)
                <input
                  type="number"
                  min={0}
                  step="0.1"
                  value={inflation || ''}
                  placeholder="0"
                  onChange={(e) => change({ inflation: Math.max(0, Number(e.target.value)) })}
                />
              </label>
            </div>
            <small>
              Monthly rent uses the unit count, rent per unit and target occupancy. Risk and next
              year’s increase are shown separately.
            </small>
          </div>
          <Facts
            items={[
              ['Rent at risk per month', money(atRisk * rent)],
              [
                'Next year’s net at the same costs',
                money((gross * (1 + inflation / 100) - costs) * 12),
              ],
              ['Released so far this year', money(baseRevenue)],
            ]}
          />
        </Panel>
        <Panel
          title="Monthly expenses"
          icon={Wallet}
          action={
            <button
              className={s.link}
              onClick={() => change({ expenses: [...expenses, { title: '', amount: 0 }] })}
            >
              <Plus size={15} />
              Add expense
            </button>
          }
        >
          <div className={f.expenses}>
            {expenses.map((e, i) => (
              <div key={i}>
                <input
                  type="text"
                  aria-label={'Expense ' + (i + 1)}
                  placeholder="Expense name"
                  maxLength={100}
                  value={e.title}
                  onChange={(event) => editExpense(i, { title: event.target.value })}
                />
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  aria-label={e.title + ' monthly amount in naira'}
                  placeholder="₦0"
                  value={e.amount || ''}
                  onChange={(event) =>
                    editExpense(i, { amount: Math.max(0, Number(event.target.value)) })
                  }
                />
                <button
                  aria-label={'Remove ' + (e.title || 'expense')}
                  className={s.iconBtn}
                  onClick={() => change({ expenses: expenses.filter((_, j) => i !== j) })}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>
          <Facts
            items={[
              ['Monthly costs', money(costs)],
              ['Annual costs', money(costs * 12)],
            ]}
          />
        </Panel>
      </div>
      <div className={s.row}>
        <span className={s.grow} role="status">
          {!valid
            ? 'Enter a unit count, rent and a name for each expense to save.'
            : saved === snapshot
              ? 'Scenario saved.'
              : 'Changes stay in this model until you save.'}
        </span>
        <Link className={s.link} href={finance + '/forecasting'}>
          View saved scenarios <ArrowRight size={15} />
        </Link>
      </div>
    </Finance>
  );
}
