import type { useTranslations } from 'next-intl';
import { getSupportArticlesForRole, SUPPORT_ARTICLES, SUPPORT_FAQS } from '@/lib/support';
import { departmentLabel } from './support';

type Translator = ReturnType<typeof useTranslations<never>>;
type Article = (typeof SUPPORT_ARTICLES)[number];

// Only the built-in guides use these messages. Never substitute a managed article by slug.
export function localGuide(t: Translator, article: Article) {
  const { slug } = article;
  return {
    ...article,
    title: t(`guides.${slug}_title`),
    excerpt: t(`guides.${slug}_excerpt`),
    content: (['step1', 'step2', 'step3'] as const).map(step => t(`guides.${slug}_${step}`)),
  };
}

export function localFaqs(t: Translator) {
  return SUPPORT_FAQS.map(({ department }) => ({
    department,
    question: t(`guides.${department}_question`),
    answer: t(`guides.${department}_answer`),
  }));
}

export function searchGuides(t: Translator, role: string, query = '', department?: string) {
  const term = query.trim().toLowerCase();
  const englishMatches = term ? new Set(getSupportArticlesForRole(role, query, department)) : null;
  return getSupportArticlesForRole(role, '', department).flatMap(article => {
    const guide = localGuide(t, article);
    const text = [guide.title, guide.excerpt, departmentLabel(t, guide.department), ...guide.content];
    return !englishMatches || englishMatches.has(article) || text.join(' ').toLowerCase().includes(term)
      ? [guide] : [];
  });
}
