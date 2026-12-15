import { searchGuides } from '@/i18n/guides';
import { departmentLabel } from '@/i18n/support';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { BookOpen, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { getCurrentUserWithProfile } from '@/lib/auth';
import { SUPPORT_DEPARTMENTS } from '@/lib/support';

export default async function KnowledgeBasePage({ searchParams }: { searchParams: Promise<{ q?: string; department?: string }> }) {
  const copyText = await getTranslations();

  const user = await getCurrentUserWithProfile();
  if (!user) return null;
  const params = await searchParams;
  const articles = searchGuides(copyText, user.role, params.q ?? '', params.department);
  return <main className="mx-auto w-full max-w-[1200px] space-y-7 px-4 py-6 sm:px-6 lg:px-8" id="main-content"><header><p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">{copyText('support.knowledgeBase')}</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">{copyText('support.guidanceForEveryPropertyWorkflow')}</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">{copyText('support.searchClearRoleAwareInstructionsForListingsAgreementsPayments')}</p></header><form method="get" className="grid gap-3 sm:grid-cols-[1fr_240px_auto]"><div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input name="q" defaultValue={params.q} placeholder={copyText('support.searchTheKnowledgeBase')} className="pl-10" /></div><select name="department" defaultValue={params.department ?? ''} className="h-10 rounded-md border border-input bg-background px-3 text-sm"><option value="">{copyText('support.allDepartments')}</option>{SUPPORT_DEPARTMENTS.map((department) => <option key={department.key} value={department.key}>{copyText(`helpTopics.${department.key}`)}</option>)}</select><Button type="submit">{copyText('navigation.search')}</Button></form><div className="flex items-center justify-between"><p className="text-sm text-muted-foreground">{copyText('support.articleCount', { count: articles.length })}</p><Link href="/support/faqs" className="text-sm font-medium text-primary hover:underline">{copyText('support.browseFAQs')}</Link></div>{articles.length ? <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">{articles.map((article) => <Link key={article.slug} href={`/support/knowledge-base/${article.slug}`} className="group rounded-xl border border-border bg-card p-5 transition-colors hover:border-primary/40 hover:bg-muted/20"><BookOpen className="h-5 w-5 text-primary" /><h2 className="mt-5 text-sm font-semibold">{article.title}</h2><p className="mt-2 text-sm leading-6 text-muted-foreground">{article.excerpt}</p><div className="mt-4 flex items-center justify-between text-xs text-muted-foreground"><span>{departmentLabel(copyText, article.department)}</span><span>{article.readingTimeMinutes} {copyText('support.minRead')}</span></div></Link>)}</div> : <div className="rounded-xl border border-dashed border-border p-10 text-center"><BookOpen className="mx-auto h-8 w-8 text-muted-foreground/60" /><h2 className="mt-3 text-sm font-semibold">{copyText('support.noArticlesFound')}</h2><p className="mt-1 text-sm text-muted-foreground">{copyText('support.tryABroaderSearchOrCreateASupportTicket')}</p></div>}</main>;
}
