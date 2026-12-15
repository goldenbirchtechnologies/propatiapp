import { localFaqs, searchGuides } from '@/i18n/guides';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { ArrowRight, BookOpen, LifeBuoy, Search, Ticket } from 'lucide-react';
import { notFound } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { getCurrentUserWithProfile } from '@/lib/auth';
import { getDepartmentBySlug } from '@/lib/support';

export default async function SupportDepartmentPage({ params, searchParams }: { params: Promise<{ department: string }>; searchParams: Promise<{ q?: string }> }) {
  const copyText = await getTranslations();

  const user = await getCurrentUserWithProfile();
  if (!user) return null;
  const { department: slug } = await params;
  const { q = '' } = await searchParams;
  const department = getDepartmentBySlug(slug);
  if (!department) notFound();
  const articles = searchGuides(copyText, user.role, q, department.key);
  const faqs = localFaqs(copyText).filter((faq) => faq.department === department.key);
  return (
    <main className="mx-auto w-full max-w-[1200px] space-y-7 px-4 py-6 sm:px-6 lg:px-8" id="main-content">

      <header className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">{copyText('support.supportDepartment')}</p><h1 className="mt-2 text-3xl font-semibold tracking-tight text-foreground">{copyText(`helpTopics.${department.key}`)}</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">{copyText(`helpTopics.${department.key}_description`)}</p></div><Button asChild><Link href={`/support/tickets/new?department=${department.key}`}><Ticket className="mr-2 h-4 w-4" />{copyText('workspace.createATicket')}</Link></Button></header>
      <form className="relative max-w-2xl" method="get"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input name="q" defaultValue={q} placeholder={copyText('support.searchValueHelp', { value: copyText(`helpTopics.${department.key}`).toLowerCase() })} className="pl-10" /><Button type="submit" size="sm" className="absolute right-1 top-1">{copyText('navigation.search')}</Button></form>
      <section><div className="mb-3 flex items-end justify-between"><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">{copyText('support.knowledgeBase')}</p><h2 className="mt-1 text-xl font-semibold">{q ? copyText('support.resultsForValue', { value: q }) : copyText('support.popularArticles')}</h2></div><Link href={`/support/knowledge-base?department=${department.key}`} className="text-sm font-medium text-primary hover:underline">{copyText('support.browseKnowledgeBase')}</Link></div>{articles.length ? <div className="grid gap-3 md:grid-cols-2">{articles.map((article) => <Link key={article.slug} href={`/support/knowledge-base/${article.slug}`} className="group rounded-xl border border-border bg-card p-5 hover:border-primary/40"><div className="flex items-start justify-between gap-3"><BookOpen className="h-5 w-5 text-primary" /><ArrowRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" /></div><h3 className="mt-5 text-sm font-semibold">{article.title}</h3><p className="mt-2 text-sm leading-6 text-muted-foreground">{article.excerpt}</p><p className="mt-4 text-xs text-muted-foreground">{article.readingTimeMinutes} {copyText('support.minRead')}</p></Link>)}</div> : <div className="rounded-xl border border-dashed border-border p-8 text-center"><p className="text-sm font-medium">{copyText('support.noArticlesMatchThatSearch')}</p><Link href={`/support/${department.slug}`} className="mt-2 inline-flex text-sm text-primary hover:underline">{copyText('workspace.clearSearch')}</Link></div>}</section>
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]"><section className="rounded-xl border border-border bg-card p-5"><p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">{copyText('support.relatedFAQs')}</p>{faqs.length ? <div className="mt-3 divide-y divide-border">{faqs.map((faq) => <details key={faq.question} className="py-3"><summary className="cursor-pointer text-sm font-medium">{faq.question}</summary><p className="mt-2 text-sm leading-6 text-muted-foreground">{faq.answer}</p></details>)}</div> : <p className="mt-3 text-sm text-muted-foreground">{copyText('support.weAreAddingFAQsForThisDepartmentYouCan')}</p>}</section><aside className="rounded-xl border border-primary/20 bg-primary/5 p-5"><LifeBuoy className="h-5 w-5 text-primary" /><h2 className="mt-3 text-sm font-semibold">{copyText('support.stillNeedHelp')}</h2><p className="mt-2 text-sm leading-6 text-muted-foreground">{copyText('support.includeTheRecordReferenceAndWhatYouHaveAlready')}</p><Link href={`/support/tickets/new?department=${department.key}`} className="mt-4 inline-flex items-center text-sm font-semibold text-primary hover:underline">{copyText('common.contactSupport')} <ArrowRight className="ml-1 h-4 w-4" /></Link></aside></div>
    </main>
  );
}
