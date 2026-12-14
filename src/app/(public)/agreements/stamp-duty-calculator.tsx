'use client';

import { useState } from 'react';
import { ArrowUpRight, FileBadge, Stamp } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { calculateStampDuty, getStampDutyRule } from '@/lib/stamp-duty-rules';
import { formatNaira, formatNairaFull } from '@/lib/utils';

const rule = getStampDutyRule('residential_tenancy');
const rate = rule.rate.toLocaleString('en-NG', { style: 'percent', maximumFractionDigits: 4 });
const threshold = formatNaira(rule.threshold);
const minimum = formatNaira(rule.minimum);

function CertificatePreview({ rent, estimate }: { rent: number; estimate: string }) {
  return (
    <Dialog>
      <DialogTrigger className="group flex min-h-12 w-full items-center gap-2.5 rounded-sm text-left text-sm font-semibold text-[#f4fff9] focus-visible:!outline-[#a5f2c7]">
        <FileBadge aria-hidden="true" className="size-5 shrink-0" />
        <span className="underline-offset-4 group-hover:underline">Preview sample certificate</span>
        <ArrowUpRight aria-hidden="true" className="ml-auto size-5 shrink-0" />
      </DialogTrigger>
      <DialogContent className="p-4 sm:p-6">
        <DialogTitle className="mb-5 pr-12 text-lg">Certificate preview</DialogTitle>
        <div className="rounded border-4 border-double border-[#98baa7] bg-[#f4faf5] px-4 py-6 text-[#16392c] sm:px-6">
          <Stamp className="mx-auto size-8" strokeWidth={1.5} aria-hidden="true" />
          <p className="mt-3 text-center text-xs font-semibold uppercase tracking-[0.18em]">Sample</p>
          <p className="mt-1 text-balance text-center text-xl font-semibold tracking-tight">
            Electronic stamp duty certificate
          </p>
          <dl className="mt-6 divide-y divide-[#cbdcd1] border-y border-[#cbdcd1]">
            {[
              ['Certificate number', 'FIRS-SD-XXXX-XXXX-NG'],
              ['Annual rent', formatNaira(rent)],
              ['Estimated duty', estimate],
            ].map(([label, value]) => (
              <div key={label} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-3">
                <dt>{label}</dt>
                <dd className="font-semibold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <DialogDescription className="mt-4">
          This sample uses the annual rent you entered. It does not confirm payment.
        </DialogDescription>
      </DialogContent>
    </Dialog>
  );
}

export function StampDutyCalculator() {
  const [input, setInput] = useState('1,200,000');
  const value = input.trim().replace(/^₦\s*/, '');
  const rent = Number(value.replaceAll(',', ''));
  const valid = /^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(value) && Number.isSafeInteger(rent);
  const invalid = input.trim() !== '' && !valid;
  const duty = valid ? calculateStampDuty(rent) : null;
  const estimate = duty === null ? '—' : Number.isInteger(duty) ? formatNaira(duty) : formatNairaFull(duty);

  let explanation = 'Enter your annual rent to see an estimate.';
  if (duty === 0) explanation = `No duty for annual rent of ${threshold} or less.`;
  else if (duty === rule.minimum) explanation = `The ${minimum} minimum applies.`;
  else if (duty !== null) explanation = `${rate} of ${formatNaira(rent)} annual rent`;

  return (
    <section
      aria-labelledby="calculator-title"
      className="grid items-center gap-7 py-10 sm:py-12 md:grid-cols-[1.05fr_1fr] md:gap-8 lg:gap-14 lg:py-14"
    >
      <div className="min-w-0 lg:max-w-lg">
        <h2 id="calculator-title" className="text-3xl font-semibold tracking-[-0.035em] max-[359px]:text-[1.625rem] lg:text-4xl">
          Stamp duty calculator
        </h2>
        <p id="rent-help" className="mt-3 text-sm leading-6 text-muted-foreground sm:text-base sm:leading-relaxed">
          If you pay monthly, multiply one month’s rent by 12.
        </p>
        <label htmlFor="annualRent" className="mt-6 block text-sm font-semibold">
          Annual rent <span className="sr-only">in naira</span>
        </label>
        <div className="relative mt-2">
          <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-lg text-muted-foreground">₦</span>
          <Input
            id="annualRent"
            inputMode="numeric"
            autoComplete="off"
            placeholder="1,200,000"
            value={input}
            aria-invalid={invalid}
            aria-describedby={invalid ? 'rent-error' : 'rent-help'}
            onFocus={(event) => event.currentTarget.select()}
            onChange={(event) => setInput(event.target.value)}
            onBlur={() => {
              if (valid) setInput(rent.toLocaleString('en-NG'));
            }}
            className="h-14 rounded border-[var(--outline)] bg-card pl-10 text-lg font-semibold tabular-nums hover:bg-card focus-visible:border-ring md:text-lg dark:bg-card"
          />
        </div>
        {invalid && (
          <p id="rent-error" role="alert" className="mt-2 text-sm text-destructive">
            Enter a whole amount in naira, such as 1,200,000.
          </p>
        )}
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          For residential rent of {threshold} a year or less, the estimate is ₦0. Above that, we use{' '}
          <strong className="font-semibold text-foreground">{rate}</strong> of annual rent, with a {minimum} minimum.
        </p>
      </div>

      <div className="relative isolate min-w-0 overflow-hidden rounded-md bg-[#063f32] px-6 pb-3 pt-6 text-[#f4fff9] sm:px-8 sm:pb-4 sm:pt-8 lg:px-10 lg:pt-9">
        <svg
          aria-hidden="true"
          viewBox="0 0 240 240"
          className="pointer-events-none absolute -right-6 -top-6 -z-10 w-[52%] max-w-72 text-[#87d7ac]/30"
          fill="none"
          stroke="currentColor"
          strokeWidth="0.75"
        >
          {Array.from({ length: 32 }, (_, i) => (
            <ellipse key={i} cx="200" cy="68" rx="137" ry="61" transform={`rotate(${i * 5.625} 200 68)`} />
          ))}
        </svg>
        <div aria-live="polite" aria-atomic="true" className="[container-type:inline-size]">
          <p className="text-sm font-medium text-[#cef1de]">Estimated stamp duty</p>
          <output
            htmlFor="annualRent"
            className="mt-3 block break-words font-semibold leading-[1.1] tracking-[-0.045em] tabular-nums"
            style={{ fontSize: `min(clamp(2.25rem, 4.3vw, 3.5rem), ${155 / estimate.length}cqi)` }}
          >
            {estimate}
          </output>
          <p className="mt-3 text-sm leading-6 text-[#cef1de]">{explanation}</p>
        </div>
        <div className="mt-7 border-t border-dashed border-[#85b9a5]/50 pt-2 sm:mt-9 sm:pt-3">
          {duty !== null && duty > 0 ? (
            <CertificatePreview rent={rent} estimate={estimate} />
          ) : (
            <p className="flex min-h-12 items-center text-sm text-[#cef1de]">
              {duty === 0 ? 'No payment is due for this estimate.' : 'A sample certificate is available for estimates above ₦0.'}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
