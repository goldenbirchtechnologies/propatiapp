import { notFound } from 'next/navigation';
import { industrySchema } from '@/lib/partners';
import { PartnerFlow } from '../partner-flow';

export const metadata = { robots: { index: false } };

export default async function IndustryPage({ params }: { params: Promise<{ industry: string }> }) {
  const industry = industrySchema.safeParse((await params).industry);
  if (!industry.success) notFound();
  return <PartnerFlow key={industry.data} industry={industry.data} />;
}
