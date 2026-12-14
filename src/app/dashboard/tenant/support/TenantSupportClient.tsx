'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  ChevronRight,
  CreditCard,
  FileText,
  LifeBuoy,
  LockKeyhole,
  Search,
  ShieldCheck,
  Wrench,
} from 'lucide-react';

const topics = [
  {
    icon: CreditCard,
    title: 'Rent and payments',
    text: 'Find invoices, receipts, statements and auto-pay settings.',
    path: 'payments',
  },
  {
    icon: Wrench,
    title: 'Repairs and maintenance',
    text: 'Report an issue or check an existing request.',
    path: 'maintenance',
  },
  {
    icon: FileText,
    title: 'Tenancy agreements',
    text: 'Review your lease, signatures and documents.',
    path: 'agreements',
  },
  {
    icon: CalendarDays,
    title: 'Short stays',
    text: 'Manage bookings, reservations and cancellations.',
    path: 'reservations',
  },
  {
    icon: ShieldCheck,
    title: 'Identity verification',
    text: 'Check your progress and outstanding requirements.',
    path: 'verification',
  },
  {
    icon: LockKeyhole,
    title: 'Account security',
    text: 'Manage sign-in, devices and two-factor authentication.',
    path: 'settings/mfa',
  },
];

export default function TenantSupportClient() {
  const [query, setQuery] = useState('');
  const matches = topics.filter((item) =>
    (item.title + ' ' + item.text).toLowerCase().includes(query.trim().toLowerCase())
  );
  return (
    <div className="space-y-6">
      <header>
        <h1>Help &amp; support</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Find a task or get help from the support team.
        </p>
      </header>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <section className="overflow-hidden rounded-2xl border border-border bg-card">
          <label className="flex items-center gap-3 border-b border-border px-5 py-3 text-muted-foreground">
            <Search size={19} />
            <input
              type="search"
              aria-label="Search help topics"
              placeholder="Search help topics"
              className="min-w-0 flex-1 border-none bg-transparent px-1 text-sm text-foreground"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <div className="divide-y divide-border">
            {matches.map(({ icon: Icon, title, text, path }) => (
              <Link
                className="flex items-center gap-4 p-5 hover:bg-muted"
                key={path}
                href={'/dashboard/tenant/' + path}
              >
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--tint)] text-primary">
                  <Icon size={19} />
                </span>
                <div className="flex-1">
                  <h2 className="text-sm font-semibold">{title}</h2>
                  <p className="mt-1 text-sm text-muted-foreground">{text}</p>
                </div>
                <ChevronRight className="shrink-0 text-muted-foreground" size={16} />
              </Link>
            ))}
            {!matches.length && (
              <p role="status" className="p-6 text-sm">
                No matching topics. Try a shorter search or{' '}
                <Link className="underline" href="/support/contact">
                  contact support
                </Link>
                .
              </p>
            )}
          </div>
        </section>
        <aside className="space-y-4">
          <div className="rounded-2xl bg-[var(--tint)] p-6">
            <LifeBuoy className="mb-4 text-primary" />
            <h2 className="font-semibold">Need personal help?</h2>
            <Link
              className="mt-5 flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary text-sm font-semibold text-primary-foreground"
              href="/support/tickets/new"
            >
              Open a ticket <ArrowUpRight size={16} />
            </Link>
            <Link
              className="mt-4 block text-center text-sm font-semibold text-primary hover:underline"
              href="/support/tickets"
            >
              My support tickets
            </Link>
          </div>
          <Link
            className="flex items-center gap-3 rounded-xl border border-border bg-card p-4 text-sm font-medium hover:bg-muted"
            href="/support/knowledge-base"
          >
            <BookOpen size={17} />
            Knowledge base
          </Link>
          <Link
            className="block rounded-xl border border-border bg-card p-4 text-sm font-medium hover:bg-muted"
            href="/support/faqs"
          >
            Frequently asked questions
          </Link>
          <Link
            className="block rounded-xl border border-border bg-card p-4 text-sm font-medium text-red-700 hover:bg-muted dark:text-red-300"
            href="/dashboard/tenant/maintenance/emergency"
          >
            Emergency assistance
          </Link>
        </aside>
      </div>
    </div>
  );
}
