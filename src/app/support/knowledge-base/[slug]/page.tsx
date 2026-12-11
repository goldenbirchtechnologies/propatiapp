import Link from 'next/link';
import { ArrowLeft, BookOpen, CheckCircle2, ChevronRight, Clock3 } from 'lucide-react';
import { notFound } from 'next/navigation';
import { getCurrentUserWithProfile } from '@/lib/auth';
import { getDepartmentLabel, getSupportArticle, SUPPORT_ARTICLES } from '@/lib/support';
import { prisma } from '@/lib/prisma';
import ArticleFeedback from '@/components/support/ArticleFeedback';

export default async function KnowledgeArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const user = await getCurrentUserWithProfile();
  if (!user) return null;
  const { slug } = await params;
  let article: any = null;
  try {
    const managed = await prisma.supportArticle.findUnique({ where: { slug } });
    if (managed && (managed.status === 'published' && (user.role === 'admin' || managed.visibleToRoles.includes(user.role)))) article = managed;
  } catch (error) { console.error('Support article page lookup failed:', error); }
  if (!article) article = getSupportArticle(slug, user.role);
  if (!article) notFound();
  const department = getDepartmentLabel(article.department);
  const paragraphs = typeof article.content === 'string' ? article.content.split(/\n+/).filter(Boolean) : article.content;
  const related = SUPPORT_ARTICLES.filter((candidate) => candidate.department === article.department && candidate.slug !== slug).slice(0, 3);
  return <main className="mx-auto w-full max-w-[1100px] space-y-6 px-4 py-6 sm:px-6 lg:px-8" id="main-content"><nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><Link href="/support" className="hover:text-foreground">Support</Link><ChevronRight className="h-3.5 w-3.5" /><Link href="/support/knowledge-base" className="hover:text-foreground">Knowledge base</Link><ChevronRight className="h-3.5 w-3.5" /><span>{article.title}</span></nav><div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_280px]"><article className="rounded-xl border border-border bg-card p-5 sm:p-8"><div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><span className="rounded-full bg-primary/10 px-2.5 py-1 font-medium text-primary">{department}</span><span className="inline-flex items-center gap-1"><Clock3 className="h-3.5 w-3.5" />{article.readingTimeMinutes} min read</span></div><h1 className="mt-5 text-3xl font-semibold tracking-tight">{article.title}</h1><p className="mt-3 max-w-2xl text-base leading-7 text-muted-foreground">{article.excerpt}</p><div className="mt-8 space-y-5 border-t border-border pt-7">{paragraphs.map((paragraph: string, index: number) => <div key={`${paragraph}-${index}`} className="flex gap-3"><CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-primary" /><p className="text-sm leading-7 text-foreground">{paragraph}</p></div>)}</div><div className="mt-8 border-t border-border pt-6"><ArticleFeedback slug={slug} /></div></article><aside className="space-y-4"><Link href="/support/knowledge-base" className="inline-flex items-center text-sm font-medium text-muted-foreground hover:text-foreground"><ArrowLeft className="mr-2 h-4 w-4" />Back to knowledge base</Link><div className="rounded-xl border border-border bg-card p-5"><BookOpen className="h-5 w-5 text-primary" /><h2 className="mt-3 text-sm font-semibold">Related articles</h2><div className="mt-3 space-y-3">{related.length ? related.map((candidate) => <Link key={candidate.slug} href={`/support/knowledge-base/${candidate.slug}`} className="block text-sm leading-5 text-primary hover:underline">{candidate.title}</Link>) : <p className="text-sm text-muted-foreground">Browse the full knowledge base for more guidance.</p>}</div></div><div className="rounded-xl border border-primary/20 bg-primary/5 p-5"><h2 className="text-sm font-semibold">Need more help?</h2><p className="mt-2 text-sm leading-6 text-muted-foreground">Create a ticket and include the article you were following.</p><Link href="/support/tickets/new" className="mt-3 inline-flex text-sm font-semibold text-primary hover:underline">Create a ticket <ChevronRight className="ml-1 h-4 w-4" /></Link></div></aside></div></main>;
}
