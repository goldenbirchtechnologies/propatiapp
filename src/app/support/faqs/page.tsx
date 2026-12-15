import { localFaqs } from '@/i18n/guides';
import { departmentLabel } from '@/i18n/support';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { getCurrentUserWithProfile } from '@/lib/auth';

export default async function SupportFaqsPage({ searchParams }: { searchParams: Promise<{ q?: string; department?: string }> }) {
  const copyText = await getTranslations();

  const user = await getCurrentUserWithProfile();
  if (!user) return null;
  const params = await searchParams;
  const query = (params.q ?? '').toLowerCase();
  const faqs = localFaqs(copyText).filter((faq) => (!params.department || faq.department === params.department) && (!query || `${faq.question} ${faq.answer}`.toLowerCase().includes(query)));
  return <main className="mx-auto w-full max-w-[1000px] space-y-7 px-4 py-6 sm:px-6 lg:px-8" id="main-content"><header><p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">{copyText('support.faqCentre')}</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">{copyText('support.frequentlyAskedQuestions')}</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">{copyText('support.searchByQuestionOrBrowseAnswersBySupportDepartment')}</p></header><form method="get" className="flex gap-2"><div className="relative flex-1"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input name="q" defaultValue={params.q} placeholder={copyText('support.searchFAQs')} className="pl-10" /></div><Button type="submit">{copyText('navigation.search')}</Button></form><div className="space-y-3">{faqs.map((faq) => <details key={faq.question} className="rounded-xl border border-border bg-card p-5"><summary className="cursor-pointer list-none pr-6 text-sm font-semibold">{faq.question}</summary><p className="mt-3 text-sm leading-6 text-muted-foreground">{faq.answer}</p><p className="mt-4 text-xs font-medium text-primary">{departmentLabel(copyText, faq.department)}</p></details>)}{!faqs.length && <div className="rounded-xl border border-dashed border-border p-10 text-center"><p className="text-sm font-medium">{copyText('support.noFAQsMatchThatSearch')}</p><Link href="/support/tickets/new" className="mt-2 inline-flex text-sm font-semibold text-primary hover:underline">{copyText('support.askSupportInstead')}</Link></div>}</div></main>;
}
