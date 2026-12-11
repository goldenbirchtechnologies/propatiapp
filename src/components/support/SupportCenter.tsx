'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowRight, BookOpen, Building2, CalendarDays, CheckCircle2, ChevronRight, CircleHelp,
  FileText, Flag, LifeBuoy, MessageSquare, Search, ShieldCheck, Ticket, Wrench, WalletCards,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { getDepartmentLabel, SUPPORT_DEPARTMENTS, type SupportRole } from '@/lib/support';

type TicketSummary = { id: string; reference: string; subject: string; department: string; priority: string; status: string; updatedAt: string; assignedTo: string | null };
type ArticleSummary = { slug: string; title: string; excerpt: string; department: string; readingTimeMinutes: number; popular: boolean };
type FaqSummary = { question: string; answer: string; department: string };

const icons = [Building2, Search, FileText, WalletCards, Wrench, CalendarDays, FileText, ShieldCheck, Building2, LifeBuoy, ShieldCheck, Flag];
const statusLabel: Record<string, string> = { open: 'Open', awaiting_support: 'Awaiting support', awaiting_user: 'Awaiting your reply', in_progress: 'In progress', escalated: 'Escalated', resolved: 'Resolved', closed: 'Closed' };
const priorityClass: Record<string, string> = { low: 'text-zinc-500', normal: 'text-zinc-600 dark:text-zinc-300', high: 'text-amber-700 dark:text-amber-300', urgent: 'text-red-700 dark:text-red-300' };

export default function SupportCenter({ role: _role, fullName, tickets, articles, faqs }: { role: SupportRole; fullName: string; tickets: TicketSummary[]; articles: ArticleSummary[]; faqs: FaqSummary[] }) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [activeFaq, setActiveFaq] = useState<string | null>(null);
  const suggestions = useMemo(() => {
    const value = query.trim().toLowerCase();
    if (!value) return [];
    return articles.filter((article) => `${article.title} ${article.excerpt}`.toLowerCase().includes(value)).slice(0, 4);
  }, [articles, query]);

  const submitSearch = (event: React.FormEvent) => {
    event.preventDefault();
    const value = query.trim();
    if (value) router.push(`/support/knowledge-base?q=${encodeURIComponent(value)}`);
  };

  const firstName = fullName.split(' ')[0];
  return (
    <main className="mx-auto w-full max-w-[1400px] space-y-8 px-4 py-5 sm:px-6 lg:px-8" id="main-content">
      <section className="relative overflow-hidden rounded-2xl border border-emerald-900/10 bg-[#082f25] px-5 py-8 text-white shadow-sm sm:px-8 lg:px-10 lg:py-10">
        <div className="relative z-10 max-w-3xl">
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-emerald-200">PropatiBox support centre</p>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">How can we help you today?</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-emerald-50/80">Good to see you, {firstName}. Search guidance, browse your role-aware help centre or send a request to the support team.</p>
          <form onSubmit={submitSearch} className="relative mt-7 max-w-2xl">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-zinc-500" aria-hidden="true" />
            <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search payments, maintenance, agreements…" aria-label="Search support" className="h-12 rounded-xl border-white/10 bg-white pl-12 pr-28 text-zinc-900 placeholder:text-zinc-500" />
            <Button type="submit" size="sm" className="absolute right-1.5 top-1.5 h-9">Search</Button>
            {suggestions.length > 0 && (
              <div className="absolute left-0 right-0 top-[calc(100%+0.5rem)] z-20 overflow-hidden rounded-xl border border-border bg-card p-1 text-card-foreground shadow-lg">
                {suggestions.map((article) => <Link key={article.slug} href={`/support/knowledge-base/${article.slug}`} className="flex items-center justify-between rounded-lg px-3 py-2 text-sm hover:bg-muted"><span>{article.title}</span><ArrowRight className="h-4 w-4 text-muted-foreground" /></Link>)}
              </div>
            )}
          </form>
        </div>
        <div className="absolute -right-20 -top-28 h-72 w-72 rounded-full border border-emerald-300/20" aria-hidden="true" />
        <div className="absolute -bottom-28 right-28 h-52 w-52 rounded-full border border-emerald-300/10" aria-hidden="true" />
      </section>

      <section aria-labelledby="quick-actions-heading">
        <div className="mb-3 flex items-end justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Support activity</p><h2 id="quick-actions-heading" className="mt-1 text-xl font-semibold tracking-tight text-foreground">Start with the next step</h2></div><Link href="/support/contact" className="hidden text-sm font-medium text-primary hover:underline sm:inline-flex">Contact support <ArrowRight className="ml-1 h-4 w-4" /></Link></div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            { href: '/support/tickets/new', icon: Ticket, title: 'Create a support ticket', text: 'Send a detailed request with the right department.' },
            { href: '/support/contact', icon: MessageSquare, title: 'Start a conversation', text: 'See the available support channels and enquiry form.' },
            { href: '/support/tickets/new?department=safety_fraud_disputes', icon: Flag, title: 'Report a problem', text: 'Raise a confidential safety, fraud or dispute concern.' },
            { href: '/support/tickets', icon: CheckCircle2, title: 'Track a support request', text: 'Review status, replies and the complete activity history.' },
          ].map(({ href, icon: Icon, title, text }) => <Link key={href} href={href} className="group rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/40 hover:bg-muted/30"><div className="mb-5 flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary"><Icon className="h-4 w-4" /></div><h3 className="text-sm font-semibold text-foreground">{title}</h3><p className="mt-1 text-sm leading-5 text-muted-foreground">{text}</p><span className="mt-4 inline-flex items-center text-xs font-semibold text-primary">Open <ChevronRight className="ml-1 h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" /></span></Link>)}
        </div>
      </section>

      <section aria-labelledby="departments-heading">
        <div className="mb-4"><p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Browse help</p><h2 id="departments-heading" className="mt-1 text-xl font-semibold tracking-tight text-foreground">Find the right department</h2></div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {SUPPORT_DEPARTMENTS.map((department, index) => { const Icon = icons[index % icons.length]; return <Link key={department.key} href={`/support/${department.slug}`} className="group flex min-h-[138px] flex-col rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/40 hover:bg-muted/20"><div className="flex items-start justify-between"><span className="flex h-9 w-9 items-center justify-center rounded-lg bg-muted text-primary"><Icon className="h-4 w-4" /></span><ArrowRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" /></div><h3 className="mt-4 text-sm font-semibold text-foreground">{department.label}</h3><p className="mt-1 text-xs leading-5 text-muted-foreground">{department.description}</p></Link>; })}
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-[1.25fr_0.75fr]">
        <section aria-labelledby="activity-heading" className="rounded-xl border border-border bg-card">
          <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4"><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">My support activity</p><h2 id="activity-heading" className="mt-1 text-lg font-semibold">Requests and replies</h2></div><Link href="/support/tickets" className="text-sm font-medium text-primary hover:underline">View all</Link></div>
          {tickets.length ? <div className="divide-y divide-border">{tickets.map((ticket) => <Link key={ticket.id} href={`/support/tickets/${ticket.id}`} className="flex flex-wrap items-center gap-3 px-5 py-4 transition-colors hover:bg-muted/20 sm:flex-nowrap"><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-foreground">{ticket.subject}</p><p className="mt-1 text-xs text-muted-foreground">{ticket.reference} · {getDepartmentLabel(ticket.department)} · {new Date(ticket.updatedAt).toLocaleDateString('en-NG', { day: '2-digit', month: 'short' })}</p></div><span className={cn('text-xs font-medium', priorityClass[ticket.priority])}>{ticket.priority}</span><span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-foreground">{statusLabel[ticket.status] ?? ticket.status}</span><ChevronRight className="h-4 w-4 text-muted-foreground" /></Link>)}</div> : <div className="px-5 py-10 text-center"><Ticket className="mx-auto h-8 w-8 text-muted-foreground/60" /><h3 className="mt-3 text-sm font-semibold">No support requests yet</h3><p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">When you contact support, your request history and replies will appear here.</p><Link href="/support/tickets/new" className="mt-4 inline-flex text-sm font-semibold text-primary hover:underline">Create your first request <ArrowRight className="ml-1 h-4 w-4" /></Link></div>}
        </section>
        <section aria-labelledby="articles-heading" className="rounded-xl border border-border bg-card">
          <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4"><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Knowledge base</p><h2 id="articles-heading" className="mt-1 text-lg font-semibold">Popular guidance</h2></div><Link href="/support/knowledge-base" className="text-sm font-medium text-primary hover:underline">Browse all</Link></div>
          <div className="divide-y divide-border">{articles.filter((article) => article.popular).slice(0, 5).map((article) => <Link key={article.slug} href={`/support/knowledge-base/${article.slug}`} className="flex gap-3 px-5 py-3.5 hover:bg-muted/20"><BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-primary" /><span className="min-w-0"><span className="block text-sm font-medium text-foreground">{article.title}</span><span className="mt-1 block text-xs text-muted-foreground">{article.readingTimeMinutes} min read · {getDepartmentLabel(article.department)}</span></span></Link>)}</div>
        </section>
      </div>

      <section aria-labelledby="faq-heading" className="rounded-xl border border-border bg-card">
        <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4"><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Quick answers</p><h2 id="faq-heading" className="mt-1 text-lg font-semibold">Frequently asked questions</h2></div><Link href="/support/faqs" className="text-sm font-medium text-primary hover:underline">See all FAQs</Link></div>
        <div className="grid gap-0 divide-y divide-border md:grid-cols-2 md:divide-x md:divide-y-0">{faqs.map((faq) => <div key={faq.question} className="p-5"><button type="button" onClick={() => setActiveFaq(activeFaq === faq.question ? null : faq.question)} className="flex w-full items-start justify-between gap-4 text-left text-sm font-medium text-foreground"><span>{faq.question}</span><CircleHelp className="h-4 w-4 shrink-0 text-muted-foreground" /></button>{activeFaq === faq.question && <p className="mt-3 pr-7 text-sm leading-6 text-muted-foreground">{faq.answer}</p>}</div>)}</div>
      </section>

      <section className="flex flex-col gap-4 rounded-xl border border-primary/20 bg-primary/5 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6"><div className="flex gap-3"><LifeBuoy className="mt-0.5 h-5 w-5 shrink-0 text-primary" /><div><h2 className="text-sm font-semibold text-foreground">Need help with something specific?</h2><p className="mt-1 text-sm text-muted-foreground">Use the contact page to see the support channels that are available for your account. We do not publish unverified phone numbers or response promises.</p></div></div><Button asChild variant="outline" className="shrink-0"><Link href="/support/contact">Contact support</Link></Button></section>
    </main>
  );
}
