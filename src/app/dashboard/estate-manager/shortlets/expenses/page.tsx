import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { ShortletPageShell } from '@/components/shortlets/ShortletPageShell';
import { AlertTriangle, ReceiptText } from 'lucide-react';

export const dynamic = 'force-dynamic';

export default async function ShortletExpensesPage() {
  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'estate_manager' && user.role !== 'admin') redirect(getRoleRedirectPath(user.role));
  return <ShortletPageShell active="expenses" title="Expenses" description="Keep shortlet operating costs distinct from long-term rent collection and reservation income." ><div className="rounded-xl border border-amber-200 bg-amber-50/70 p-6 dark:border-amber-500/20 dark:bg-amber-500/5"><div className="flex gap-3"><AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-amber-300" /><div><h2 className="text-base font-semibold text-amber-950 dark:text-amber-100">Expense records are not yet connected</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-amber-900/75 dark:text-amber-200/70">The existing system has shared financial records but no shortlet expense entity with category, property, unit, evidence, approval and reconciliation state. Add that record before allowing managers to post expenses or calculate owner settlements.</p><div className="mt-5 flex items-center gap-2 text-xs font-semibold text-amber-900 dark:text-amber-100"><ReceiptText className="h-4 w-4" /> No expense totals are fabricated on this page.</div></div></div></div></ShortletPageShell>;
}

