'use client';

import { money } from './model';

import { useState } from 'react';

import { f, s } from './Finance';

export type Point = { month: string; amount: number; forecast?: boolean };
export function Trend({ points }: { points: Point[] }) {
  const [focus, setFocus] = useState('');
  const current =
    points.find((p) => p.month === focus) ??
    [...points].reverse().find((p) => !p.forecast && p.amount > 0) ??
    points[0];
  const max = Math.max(...points.map((p) => p.amount), 1);
  return (
    <figure>
      <figcaption className={s.row} aria-live="polite">
        <strong className={s.grow}>
          {current.month} {current.forecast ? '· Estimated' : ''}
        </strong>
        <strong>{money(current.amount)}</strong>
      </figcaption>
      <div className={f.chart}>
        {points.map((p) => (
          <button
            key={p.month}
            type="button"
            aria-label={p.month + (p.forecast ? ' estimate ' : ' ') + money(p.amount)}
            aria-pressed={current.month === p.month}
            onMouseEnter={() => setFocus(p.month)}
            onFocus={() => setFocus(p.month)}
            onClick={() => setFocus(p.month)}
          >
            <i data-forecast={p.forecast} style={{ height: (p.amount / max) * 100 + '%' }} />
            <span>{p.month.slice(0, 3)}</span>
          </button>
        ))}
      </div>
    </figure>
  );
}
