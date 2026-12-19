'use client';

import { useTranslations, useLocale } from 'next-intl';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import Link from 'next/link';
import { ArrowRight, Calculator, Check, House, RotateCcw, Share2 } from 'lucide-react';
import { formatNaira } from '@/lib/utils';
import { PORTALS } from '@/lib/portal-registry';
import { calculateMortgage, defaultLoan, limits, readSharedLoan, type Loan } from './mortgage';
import styles from './mortgage.module.css';

function percent(value: number, locale: string) {
  return value.toLocaleString(locale, { style: 'percent', maximumFractionDigits: 1 });
}

export function MortgageCalculator({ priceFromListing }: { priceFromListing?: number } = {}) {
  const copyText = useTranslations();
  const regionTag = useLocale() + '-NG';

  const initial = priceFromListing === undefined ? defaultLoan : {
    ...defaultLoan, price: priceFromListing, down: Math.round(priceFromListing * defaultLoan.down / defaultLoan.price),
  };
  const [loan, setLoan] = useState(initial);
  const { price, rate, years } = loan;
  const estimate = calculateMortgage(loan);
  const { deposit, principal, payments, monthly } = estimate;

  useEffect(() => {
    function restoreEstimate() {
      const shared = readSharedLoan(window.location.hash);
      if (shared) setLoan(shared);
    }
    if (priceFromListing === undefined) restoreEstimate();
    window.addEventListener('hashchange', restoreEstimate);
    return () => window.removeEventListener('hashchange', restoreEstimate);
  }, [priceFromListing]);

  function update(field: keyof Loan, value: number) {
    setLoan((current) => ({ ...current, [field]: value }));
  }

  return (
    <div className={styles.calculator}>
      <section className={styles.fields} aria-labelledby="loan-heading">
        <div className="flex items-center justify-between">
          <h2
            id="loan-heading"
            className="flex items-center gap-2.5 text-xl font-semibold tracking-tight"
          >
            <Calculator className="size-[21px] text-primary" aria-hidden="true" />
            {copyText('discovery.loanDetails')}
          </h2>
          <button type="button" className={styles.reset} onClick={() => setLoan(initial)}>
            <RotateCcw size={15} aria-hidden="true" /> {copyText('common.reset')}
          </button>
        </div>
        <LoanField
          id="price"
          label={copyText('discovery.propertyPrice')}
          value={price}
          onChange={(value) => update('price', value)}
        />
        <LoanField
          id="down"
          label={copyText('discovery.downPayment')}
          value={deposit}
          max={price}
          onChange={(value) => update('down', value)}
        />
        <LoanField
          id="rate"
          label={copyText('propertyTools.annualInterestRate')}
          value={rate}
          onChange={(value) => update('rate', value)}
        />
        <LoanField
          id="years"
          label={copyText('discovery.loanTerm')}
          value={years}
          onChange={(value) => update('years', value)}
        />
      </section>

      <div className={styles.payment}>
        <h2 id="monthly-label">{copyText('discovery.estimatedMonthlyPayment')}</h2>
        <output aria-labelledby="monthly-label" className={styles.amount}>
          {formatNaira(monthly)}
        </output>
        <p className="text-[13px]">
          {copyText('propertyTools.payments', { count: payments })}{' '}
          <span className="mx-1.5" aria-hidden="true">
            ·
          </span>{' '}
          {percent(principal / price, regionTag)} {copyText('discovery.loanToValue')}
        </p>
      </div>

      <section className={styles.summary} aria-labelledby="breakdown-heading">
        <h2 id="breakdown-heading" className="sr-only">
          {copyText('discovery.costBreakdown')}
        </h2>
        <Breakdown estimate={estimate} />
        <div className={styles.total}>
          <span>{copyText('discovery.totalCost')}</span>
          <strong className="text-xl font-semibold tracking-tight">
            {formatNaira(estimate.total)}
          </strong>
        </div>
        <div className={styles.actions}>
          <ShareEstimate loan={{ ...loan, down: deposit }} monthly={monthly} />
          <Link
            href={`${PORTALS.homes.entryPath}?maxPrice=${price}`}
            prefetch={false}
            className={styles.browse}
          >
            {copyText('discovery.browseHomes')} <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </div>
      </section>
    </div>
  );
}

function LoanField({
  id,
  label,
  value,
  max = limits[id].max,
  onChange,
}: {
  id: keyof Loan;
  label: string;
  value: number;
  max?: number;
  onChange: (value: number) => void;
}) {
  const copyText = useTranslations();

  const regionTag = useLocale() + '-NG';

  const { min, step } = limits[id];
  const currency = id === 'price' || id === 'down';
  const [draft, setDraft] = useState<string | null>(null);
  const initialValue = useRef(value);
  const invalid = draft !== null && (!draft || Number(draft) < min || Number(draft) > max);
  const format = (amount: number) => {
    if (currency) return formatNaira(amount);
    if (id === 'rate') return `${amount}%`;
    return copyText('propertyTools.years', { count: amount });
  };

  function edit(text: string) {
    const raw = text.replace(/^₦\s*/, '').replaceAll(',', '');
    if (!(id === 'rate' ? /^\d*(\.\d{0,2})?$/ : /^\d*$/).test(raw) || raw === '.') return;
    setDraft(raw);
    if (raw && Number(raw) >= min && Number(raw) <= max) onChange(Number(raw));
  }

  // Keep exact typed figures while snapping slider gestures to convenient increments.
  function slide(next: number) {
    const snapped = Math.round(next / step) * step;
    onChange(next === max ? max : Math.max(min, Math.min(max, snapped)));
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className={styles.label}>
          {label}
          {id === 'down' && (
            <span aria-hidden="true" className={styles.percentage}>{percent(value / max, regionTag)}</span>
          )}
          <span className="sr-only">
            {currency ? copyText('discovery.inNaira') : id === 'rate' ? copyText('discovery.inPercent') : copyText('discovery.inYears')}
          </span>
        </label>
        <div className={styles.inputBox}>
          {currency && <span aria-hidden="true">₦</span>}
          <input
            id={id}
            type="text"
            inputMode={id === 'rate' ? 'decimal' : 'numeric'}
            autoComplete="off"
            value={draft ?? value.toLocaleString(regionTag)}
            aria-invalid={invalid}
            aria-describedby={invalid ? `${id}-error` : undefined}
            onFocus={(event) => {
              initialValue.current = value;
              event.target.select();
            }}
            onChange={(event) => edit(event.target.value)}
            onBlur={() => {
              if (invalid) onChange(initialValue.current);
              setDraft(null);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Escape') onChange(initialValue.current);
              if (event.key === 'Enter' || event.key === 'Escape') event.currentTarget.blur();
            }}
          />
          {!currency && (
            <span aria-hidden="true">{id === 'rate' ? '%' : value === 1 ? copyText('comparisonFields.year') : copyText('comparisonFields.years')}</span>
          )}
        </div>
      </div>
      {invalid && (
        <p className="mt-1 text-right text-xs text-rose-700 dark:text-rose-300" id={`${id}-error`}>
          {copyText('propertyTools.enterMinToMax', { min: format(min), max: format(max) })}
        </p>
      )}
      <input
        type="range"
        className={styles.range}
        min={min}
        max={max}
        step="any"
        value={value}
        aria-label={label}
        aria-valuetext={format(value)}
        style={{ '--progress': `${((value - min) / (max - min)) * 100}%` } as CSSProperties}
        onChange={(event) => slide(event.target.valueAsNumber)}
        onKeyDown={(event) => {
          const direction = ['ArrowUp', 'ArrowRight'].includes(event.key)
            ? 1
            : ['ArrowDown', 'ArrowLeft'].includes(event.key)
              ? -1
              : 0;
          if (!direction) return;
          event.preventDefault();
          onChange(Math.max(min, Math.min(max, Number((value + direction * step).toFixed(2)))));
        }}
      />
      <div aria-hidden="true" className="flex justify-between text-xs text-muted-foreground">
        <span>{id === 'price' ? '₦1M' : id === 'down' ? '0%' : format(min)}</span>
        <span>{id === 'price' ? '₦500M' : id === 'down' ? '100%' : format(max)}</span>
      </div>
    </div>
  );
}

function Breakdown({ estimate }: { estimate: ReturnType<typeof calculateMortgage> }) {
  const copyText = useTranslations();
  const { total, deposit, interest, principal } = estimate;
  const parts = [
    { label: copyText('discovery.loanAmount'), value: principal, color: '#65e4b0', start: 0 },
    { label: copyText('discovery.totalInterest'), value: interest, color: '#54aca8', start: principal },
    { label: copyText('discovery.downPayment'), value: deposit, color: '#f5ce8a', start: principal + interest },
  ];

  return (
    <div className={styles.breakdown}>
      <div className={styles.chart} aria-hidden="true">
        <svg viewBox="0 0 100 100" fill="none" className="size-full -rotate-90">
          {parts.map(({ label, value, color, start }) => {
            const length = (value / total) * 100;
            const gap = value === total ? 0 : Math.min(length / 4, 0.6);
            return (
              value > 0 && (
                <circle
                  key={label}
                  cx="50"
                  cy="50"
                  r="44"
                  strokeWidth="11"
                  stroke={color}
                  pathLength="100"
                  strokeDasharray={`${length - gap} 100`}
                  strokeDashoffset={(-100 * start) / total}
                />
              )
            );
          })}
        </svg>
        <House className="absolute size-[26%]" strokeWidth={1.5} />
      </div>
      <dl className="flex-1 space-y-4">
        {parts.map(({ label, value, color }) => (
          <div key={label} className="flex items-center justify-between gap-2">
            <dt className="flex items-center gap-2">
              <span className="size-2.5 rounded-full" style={{ backgroundColor: color }} /> {label}
            </dt>
            <dd className="font-semibold">{formatNaira(value)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function ShareEstimate({ loan, monthly }: { loan: Loan; monthly: number }) {
  const copyText = useTranslations();

  const [status, setStatus] = useState<'copied' | 'error' | null>(null);
  const { price, down, rate, years } = loan;
  useEffect(() => {
    if (!status) return;
    const timer = window.setTimeout(() => setStatus(null), 3500);
    return () => window.clearTimeout(timer);
  }, [status]);

  async function share() {
    const url = new URL(window.location.pathname, window.location.origin);
    url.hash = new URLSearchParams({
      price: String(price),
      down: String(down),
      rate: String(rate),
      years: String(years),
    }).toString();
    const text = copyText('comparisonFields.estimate', { monthly: formatNaira(monthly), price: formatNaira(price), deposit: formatNaira(down), rate, years: copyText('propertyTools.years', { count: years }) });
    try {
      if (navigator.share) {
        await navigator.share({ title: copyText('discovery.propatiboxMortgageEstimate'), text, url: url.href });
      } else {
        await navigator.clipboard.writeText(`${text} ${url.href}`);
        setStatus('copied');
      }
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return;
      setStatus('error');
    }
  }

  const Icon = status === 'copied' ? Check : Share2;
  return (
    <button type="button" className={styles.share} onClick={share} aria-live="polite">
      <Icon size={16} aria-hidden="true" />
      {status === 'copied' ? copyText('workspace.copied') : status === 'error' ? copyText('discovery.retrySharing') : copyText('discovery.shareEstimate')}
    </button>
  );
}
