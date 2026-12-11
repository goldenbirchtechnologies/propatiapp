import Link from 'next/link';
import { ArrowUpRight, CalendarDays, ChevronRight, Plus } from 'lucide-react';

export const SHORTLET_TABS = [
  { key: 'overview', label: 'Overview', href: '/dashboard/estate-manager/shortlets' },
  { key: 'properties', label: 'Properties & units', href: '/dashboard/estate-manager/shortlets/properties' },
  { key: 'reservations', label: 'Reservations', href: '/dashboard/estate-manager/shortlets/reservations' },
  { key: 'calendar', label: 'Availability', href: '/dashboard/estate-manager/shortlets/calendar' },
  { key: 'guests', label: 'Guests', href: '/dashboard/estate-manager/shortlets/guests' },
  { key: 'operations', label: 'Daily operations', href: '/dashboard/estate-manager/shortlets/operations' },
  { key: 'housekeeping', label: 'Housekeeping', href: '/dashboard/estate-manager/shortlets/housekeeping' },
  { key: 'inspections', label: 'Inspections', href: '/dashboard/estate-manager/shortlets/inspections' },
  { key: 'pricing', label: 'Pricing & policies', href: '/dashboard/estate-manager/shortlets/pricing' },
  { key: 'payments', label: 'Payments', href: '/dashboard/estate-manager/shortlets/payments' },
  { key: 'expenses', label: 'Expenses', href: '/dashboard/estate-manager/shortlets/expenses' },
  { key: 'reports', label: 'Reports', href: '/dashboard/estate-manager/shortlets/reports' },
  { key: 'settings', label: 'Settings', href: '/dashboard/estate-manager/shortlets/settings' },
] as const;

export type ShortletTabKey = (typeof SHORTLET_TABS)[number]['key'];

export function ShortletPageShell({
  active,
  title,
  description,
  actions,
  children,
}: {
  active: ShortletTabKey;
  title: string;
  description: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <main className="mx-auto w-full max-w-[1500px] space-y-6 px-4 py-5 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400">
            <Link href="/dashboard/estate-manager" className="transition-colors hover:text-emerald-600 dark:hover:text-emerald-400">Estate management</Link>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Shortlets</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white">{title}</h1>
          <p className="mt-1 max-w-3xl text-sm leading-6 text-zinc-600 dark:text-zinc-400">{description}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      </div>

      <nav aria-label="Shortlet management" className="-mx-4 overflow-x-auto border-y border-zinc-200 bg-white px-4 dark:border-zinc-800 dark:bg-zinc-950/70 sm:mx-0 sm:rounded-xl sm:border sm:px-2">
        <div className="flex min-w-max items-center gap-1 py-1.5">
          <span className="mr-2 flex items-center gap-2 px-2 text-xs font-semibold uppercase tracking-[0.08em] text-zinc-400 dark:text-zinc-500">
            <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
            Operations
          </span>
          {SHORTLET_TABS.map((tab) => {
            const isActive = tab.key === active;
            return (
              <Link
                key={tab.key}
                href={tab.href}
                className={`rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${isActive ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300' : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-white'}`}
                aria-current={isActive ? 'page' : undefined}
              >
                {tab.label}
              </Link>
            );
          })}
        </div>
      </nav>

      {children}
    </main>
  );
}

export function ShortletPrimaryLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-zinc-950">
      <Plus className="h-4 w-4" aria-hidden="true" />
      {children}
    </Link>
  );
}

export function ShortletSecondaryLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-zinc-200 bg-white px-4 py-2 text-sm font-semibold text-zinc-800 transition-colors hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800">
      {children}
      <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
    </Link>
  );
}

