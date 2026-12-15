import { getTranslations } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { ShortletPageShell } from '@/components/shortlets/ShortletPageShell';
import { AlertTriangle, CheckCircle2, ClipboardCheck, ShieldCheck } from 'lucide-react';

export const dynamic = 'force-dynamic';

export default async function ShortletInspectionsPage() {
  const copyText = await getTranslations();

  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'estate_manager' && user.role !== 'admin') redirect(getRoleRedirectPath(user.role));
  return <ShortletPageShell title={copyText('navigation.inspections')} description="Use a separate readiness gate for pre-arrival, post-cleaning, checkout and damage reviews." ><div className="space-y-5"><div className="rounded-xl border border-amber-200 bg-amber-50/70 p-5 text-sm text-amber-950 dark:border-amber-500/20 dark:bg-amber-500/5 dark:text-amber-200"><div className="flex gap-3"><AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" /><div><p className="font-semibold">Inspection records are not yet represented in the current Prisma schema.</p><p className="mt-1 leading-6">The interface is intentionally shown as a configuration state until inspection and inspection-item records are added. A housekeeping completion must not be treated as a passed inspection.</p></div></div></div><div className="grid gap-4 md:grid-cols-3"><div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"><ClipboardCheck className="h-5 w-5 text-blue-600" /><h2 className="mt-4 text-sm font-semibold text-zinc-900 dark:text-white">Pre-arrival</h2><p className="mt-1 text-xs leading-5 text-zinc-500">Cleanliness, access, utilities, safety equipment and guest instructions.</p></div><div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"><CheckCircle2 className="h-5 w-5 text-emerald-600" /><h2 className="mt-4 text-sm font-semibold text-zinc-900 dark:text-white">Post-cleaning</h2><p className="mt-1 text-xs leading-5 text-zinc-500">Approve or reject a completed turnover before a unit is ready.</p></div><div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"><ShieldCheck className="h-5 w-5 text-amber-600" /><h2 className="mt-4 text-sm font-semibold text-zinc-900 dark:text-white">Damage review</h2><p className="mt-1 text-xs leading-5 text-zinc-500">Record evidence and authorisation before any deposit decision.</p></div></div></div></ShortletPageShell>;
}

