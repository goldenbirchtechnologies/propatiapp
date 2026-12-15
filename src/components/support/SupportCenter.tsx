'use client';
import { supportStatuses, departmentLabel, supportPriority } from '@/i18n/support';
import { useTranslations, useLocale } from 'next-intl';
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
import { SUPPORT_DEPARTMENTS } from '@/lib/support';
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
  const copyText = useTranslations();
  const statusLabel = supportStatuses(copyText);
  const actions = [
    { href: '/support/tickets/new', label: copyText('workspace.createATicket'), icon: Ticket },
    { href: '/support/tickets', label: copyText('support.trackRequests'), icon: FileText },
    { href: '/support/contact', label: copyText('common.contactSupport'), icon: MessageSquare },
    {
      href: '/support/tickets/new?department=safety_fraud_disputes',
      label: copyText('support.reportAProblem'),
      icon: Flag,
    },
  ];

  const regionTag = useLocale() + '-NG';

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
            {copyText('support.supportCentre')}
          </p>
          <h1>{copyText('support.howCanWeHelp')}</h1>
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
              aria-label={copyText('support.searchSupport')}
              placeholder={copyText('support.searchArticlesAndGuides')}
            />
            <button type="submit" disabled={!query.trim()} aria-label={copyText('navigation.search')}>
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
                  {copyText('support.searchAllGuidesForValue', { value: query.trim() })}<ArrowRight size={15} />
                </Link>
              </div>
            )}
          </form>
        </div>
        <nav aria-label={copyText('support.supportActions')} className={s.actions}>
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
            <h2 id="topics">{copyText('support.browseByTopic')}</h2>
            <div className={s.topics}>
              {SUPPORT_DEPARTMENTS.map((d, i) => {
                const Icon = icons[i];
                return (
                  <Link key={d.key} href={'/support/' + d.slug}>
                    <span>
                      <Icon size={18} />
                    </span>
                    <div>
                      <h3>{copyText(`helpTopics.${d.key}`)}</h3>
                      <p>{copyText(`helpTopics.${d.key}_description`)}</p>
                    </div>
                    <ChevronRight size={15} />
                  </Link>
                );
              })}
            </div>
          </section>
          <section>
            <div className={s.heading}>
              <h2>{copyText('support.commonQuestions')}</h2>
              <Link href="/support/faqs">
                {copyText('support.allFAQs')} <ArrowRight size={15} />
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
              <h2>{copyText('support.myRequests')}</h2>
              <Link href="/support/tickets">
                {copyText('common.viewAll')} <ArrowRight size={15} />
              </Link>
            </div>
            <div className={s.list}>
              {tickets.length ? (
                tickets.map((ticket) => (
                  <Link key={ticket.id} href={'/support/tickets/' + ticket.id}>
                    <div>
                      <h3>{ticket.subject}</h3>
                      <p>
                        {ticket.reference} · {departmentLabel(copyText, ticket.department)} ·{' '}
                        {new Date(ticket.updatedAt).toLocaleDateString(regionTag, {
                          day: '2-digit',
                          month: 'short',
                        })}
                      </p>
                      <p>
                        <strong>{statusLabel[ticket.status] ?? ticket.status}</strong> ·{' '}
                        <span className={priorityClass[ticket.priority]}>
                          {copyText('common.priority')} · {supportPriority(copyText, ticket.priority)}
                        </span>
                      </p>
                    </div>
                    <ChevronRight size={15} />
                  </Link>
                ))
              ) : (
                <div className={s.empty}>
                  <Ticket size={26} />
                  <h3>{copyText('support.noSupportRequestsYet')}</h3>
                  <p>{copyText('support.trackRepliesAndUpdatesHereAfterYouSubmitA')}</p>
                  <Link href="/support/tickets/new">
                    {copyText('workspace.createATicket')} <ArrowRight size={15} />
                  </Link>
                </div>
              )}
            </div>
          </section>
          <section>
            <div className={s.heading}>
              <h2>{copyText('support.popularGuides')}</h2>
              <Link href="/support/knowledge-base">
                {copyText('support.browseAll')} <ArrowRight size={15} />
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
                        {article.readingTimeMinutes} {copyText('support.minRead') + ' ·'}{' '}
                        {departmentLabel(copyText, article.department)}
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
