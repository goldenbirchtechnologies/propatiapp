'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  BookOpen,
  Building2,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  FileText,
  Flag,
  LifeBuoy,
  MessageSquare,
  Search,
  ShieldCheck,
  Ticket,
  Wrench,
  WalletCards,
  UserRound,
  Scale,
  BriefcaseBusiness,
} from 'lucide-react';
import Architecture from '@/app/dashboard/landlord/_portfolio/Architecture';
import { getDepartmentLabel, SUPPORT_DEPARTMENTS } from '@/lib/support';
import s from './support.module.css';

type TicketSummary = {
  id: string;
  reference: string;
  subject: string;
  department: string;
  priority: string;
  status: string;
  updatedAt: string;
  assignedTo: string | null;
};
type ArticleSummary = {
  slug: string;
  title: string;
  excerpt: string;
  department: string;
  readingTimeMinutes: number;
  popular: boolean;
};
type FaqSummary = { question: string; answer: string; department: string };

const icons = [
  UserRound,
  Building2,
  Search,
  FileText,
  WalletCards,
  Wrench,
  CalendarDays,
  Scale,
  BriefcaseBusiness,
  LifeBuoy,
  ShieldCheck,
  Flag,
];
const actions = [
  { href: '/support/tickets/new', label: 'Create a ticket', icon: Ticket },
  { href: '/support/tickets', label: 'Track requests', icon: FileText },
  { href: '/support/contact', label: 'Contact support', icon: MessageSquare },
  {
    href: '/support/tickets/new?department=safety_fraud_disputes',
    label: 'Report a problem',
    icon: Flag,
  },
];
const statusLabel: Record<string, string> = {
  open: 'Open',
  awaiting_support: 'Awaiting support',
  awaiting_user: 'Awaiting your reply',
  in_progress: 'In progress',
  escalated: 'Escalated',
  resolved: 'Resolved',
  closed: 'Closed',
};
const priorityClass: Record<string, string> = {
  low: 'text-zinc-500',
  normal: 'text-zinc-600 dark:text-zinc-300',
  high: 'text-amber-700 dark:text-amber-300',
  urgent: 'text-red-700 dark:text-red-300',
};

export default function SupportCenter({
  tickets,
  articles,
  faqs,
}: {
  tickets: TicketSummary[];
  articles: ArticleSummary[];
  faqs: FaqSummary[];
}) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [showResults, setShowResults] = useState(false);
  const suggestions = useMemo(() => {
    const value = query.trim().toLowerCase();
    if (!value) return [];
    return articles
      .filter((article) => `${article.title} ${article.excerpt}`.toLowerCase().includes(value))
      .slice(0, 4);
  }, [articles, query]);

  const submitSearch = (event: React.FormEvent) => {
    event.preventDefault();
    const value = query.trim();
    if (value) router.push(`/support/knowledge-base?q=${encodeURIComponent(value)}`);
  };

  return (
    <main id="main-content" className={s.home}>
      <section className={s.banner}>
        <div className={s.art}>
          <Architecture panorama />
        </div>
        <div className={s.intro}>
          <p>
            <LifeBuoy size={16} />
            Support centre
          </p>
          <h1>How can we help?</h1>
          <form
            role="search"
            onSubmit={submitSearch}
            onFocus={() => setShowResults(true)}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) setShowResults(false);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setShowResults(false);
            }}
          >
            <Search size={19} />
            <input
              type="search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setShowResults(true);
              }}
              aria-label="Search support"
              placeholder="Search articles and guides"
            />
            <button type="submit" disabled={!query.trim()} aria-label="Search">
              <ArrowRight size={19} />
            </button>
            {showResults && query.trim() && (
              <div className={s.suggestions}>
                {suggestions.map((article) => (
                  <Link key={article.slug} href={'/support/knowledge-base/' + article.slug}>
                    {article.title}
                    <ChevronRight size={14} />
                  </Link>
                ))}
                <Link href={'/support/knowledge-base?q=' + encodeURIComponent(query.trim())}>
                  Search all guides for “{query.trim()}”<ArrowRight size={15} />
                </Link>
              </div>
            )}
          </form>
        </div>
        <nav aria-label="Support actions" className={s.actions}>
          {actions.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href}>
              <Icon size={18} />
              {label}
              <ChevronRight size={14} />
            </Link>
          ))}
        </nav>
      </section>
      <div className={s.columns}>
        <div>
          <section aria-labelledby="topics">
            <h2 id="topics">Browse by topic</h2>
            <div className={s.topics}>
              {SUPPORT_DEPARTMENTS.map((d, i) => {
                const Icon = icons[i];
                return (
                  <Link key={d.key} href={'/support/' + d.slug}>
                    <span>
                      <Icon size={18} />
                    </span>
                    <div>
                      <h3>{d.label}</h3>
                      <p>{d.description}</p>
                    </div>
                    <ChevronRight size={15} />
                  </Link>
                );
              })}
            </div>
          </section>
          <section>
            <div className={s.heading}>
              <h2>Common questions</h2>
              <Link href="/support/faqs">
                All FAQs <ArrowRight size={15} />
              </Link>
            </div>
            <div className={s.list}>
              {faqs.map((faq) => (
                <details key={faq.question}>
                  <summary>
                    {faq.question}
                    <ChevronDown size={16} />
                  </summary>
                  <p>{faq.answer}</p>
                </details>
              ))}
            </div>
          </section>
        </div>
        <aside>
          <section>
            <div className={s.heading}>
              <h2>My requests</h2>
              <Link href="/support/tickets">
                View all <ArrowRight size={15} />
              </Link>
            </div>
            <div className={s.list}>
              {tickets.length ? (
                tickets.map((ticket) => (
                  <Link key={ticket.id} href={'/support/tickets/' + ticket.id}>
                    <div>
                      <h3>{ticket.subject}</h3>
                      <p>
                        {ticket.reference} · {getDepartmentLabel(ticket.department)} ·{' '}
                        {new Date(ticket.updatedAt).toLocaleDateString('en-NG', {
                          day: '2-digit',
                          month: 'short',
                        })}
                      </p>
                      <p>
                        <strong>{statusLabel[ticket.status] ?? ticket.status}</strong> ·{' '}
                        <span className={priorityClass[ticket.priority]}>
                          {ticket.priority} priority
                        </span>
                      </p>
                    </div>
                    <ChevronRight size={15} />
                  </Link>
                ))
              ) : (
                <div className={s.empty}>
                  <Ticket size={26} />
                  <h3>No support requests yet</h3>
                  <p>Track replies and updates here after you submit a ticket.</p>
                  <Link href="/support/tickets/new">
                    Create a ticket <ArrowRight size={15} />
                  </Link>
                </div>
              )}
            </div>
          </section>
          <section>
            <div className={s.heading}>
              <h2>Popular guides</h2>
              <Link href="/support/knowledge-base">
                Browse all <ArrowRight size={15} />
              </Link>
            </div>
            <div className={s.list}>
              {articles
                .filter((article) => article.popular)
                .slice(0, 5)
                .map((article) => (
                  <Link key={article.slug} href={'/support/knowledge-base/' + article.slug}>
                    <BookOpen size={17} />
                    <div>
                      <h3>{article.title}</h3>
                      <p>
                        {article.readingTimeMinutes} min read ·{' '}
                        {getDepartmentLabel(article.department)}
                      </p>
                    </div>
                  </Link>
                ))}
            </div>
          </section>
        </aside>
      </div>
    </main>
  );
}
