import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import type { Amount } from './types';

export const panelClass = 'rounded-[12px] border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950';
export const mutedClass = 'text-zinc-600 dark:text-zinc-400';
export const actionClass = 'bg-emerald-900 text-[#fff] hover:bg-emerald-950 dark:bg-emerald-700 dark:hover:bg-emerald-600';
export const inputClass = 'h-10 w-full min-w-0 rounded-[8px] border border-zinc-300 bg-white px-3 text-sm text-zinc-900 placeholder:text-zinc-500 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100';
export function humanize(value?: string | null) { return value ? value.toLowerCase().replace(/[_-]/g, ' ').replace(/^\w/, (letter) => letter.toUpperCase()) : 'Not recorded'; }
export function money(value: Amount | undefined, currency = 'NGN') { return value == null ? 'Not recorded' : new Intl.NumberFormat('en-NG', { style: 'currency', currency, maximumFractionDigits: 2 }).format(Number(value)); }
export function date(value?: string | null) { return value ? new Date(value).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Not recorded'; }
export function StateBadge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'green' | 'amber' }) {
  return <span className={cn('inline-flex shrink-0 items-center rounded-md px-2 py-1 text-xs font-medium', tone === 'green' ? 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-300' : tone === 'amber' ? 'bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-200' : 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300')}>{children}</span>;
}
export function Detail({ label, children }: { label: string; children: ReactNode }) {
  return <div className="min-w-0"><dt className={`text-xs ${mutedClass}`}>{label}</dt><dd className="mt-1 break-words text-sm font-medium text-zinc-900 dark:text-zinc-100">{children}</dd></div>;
}
