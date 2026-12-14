'use client';

import type { ReactNode } from 'react';
import { Wallet } from 'lucide-react';
import styles from './account.module.css';

export { styles as account };

export function Balance({
  amount,
  label,
  children,
}: {
  amount: string;
  label: string;
  children: ReactNode;
}) {
  return (
    <section className={styles.balance}>
      <div className="flex items-center gap-2 font-medium">
        <Wallet size={18} aria-hidden />
        {label}
      </div>
      <strong>{amount}</strong>
      <div className={styles.balanceDetails}>{children}</div>
    </section>
  );
}

export function Completion({ value, label }: { value: number; label: string }) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
      className={styles.ring}
    >
      <svg aria-hidden viewBox="0 0 80 80" fill="none" strokeWidth="6">
        <circle cx="40" cy="40" r="35" stroke="var(--divider)" />
        {value > 0 && (
          <circle
            cx="40"
            cy="40"
            r="35"
            pathLength="100"
            stroke="var(--action)"
            strokeLinecap="round"
            strokeDasharray={value + ' 100'}
            transform="rotate(-90 40 40)"
          />
        )}
      </svg>
      <strong>{value}%</strong>
    </div>
  );
}

export function Records({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className={styles.records}>
      <header>
        <h2>{title}</h2>
        {action}
      </header>
      {children}
    </section>
  );
}
