import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getFormatter, getTranslations } from 'next-intl/server';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ADMIN_NAVIGATION } from '@/lib/navigation';
import { getCurrentUser, getRoleRedirectPath } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { schedulePartnerEmails } from '@/lib/partner-email';
import { industrySchema, statuses, statusSchema, validGoal } from '@/lib/partners';
import { StatusForm } from './status-form';

const pageSize = 20;

export default async function AdminPartnersPage({ searchParams }: {
  searchParams: Promise<{ status?: string; page?: string; reference?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect('/sign-in?redirect_url=/dashboard/admin/partners');
  if (user.role !== 'admin') redirect(getRoleRedirectPath(user.role));
  schedulePartnerEmails();

  const query = await searchParams;
  const status = statusSchema.safeParse(query.status).data;
  const reference = typeof query.reference === 'string' ? query.reference.trim().toUpperCase().slice(0, 32) : '';
  const page = Math.max(1, Math.min(Number.parseInt(query.page ?? '', 10) || 1, 100000));
  const [rows, t, format] = await Promise.all([
    prisma.partnerRequest.findMany({
      where: { status, reference: reference || undefined },
      orderBy: [{ createdAt: 'desc' }, { reference: 'asc' }],
      take: pageSize + 1, skip: (page - 1) * pageSize,
    }),
    getTranslations(), getFormatter(),
  ]);
  const pageLink = (next: number) => '?' + new URLSearchParams({
    status: status ?? '', reference, page: String(next),
  });
  return (
    <DashboardShell navigation={ADMIN_NAVIGATION} userRole="admin" userName={user.fullName} userAvatar={user.avatarUrl ?? undefined}>
      <div className="mx-auto max-w-6xl space-y-6 p-4 text-sm text-foreground md:p-8">
        <h1 className="text-2xl font-semibold">{t('navigation.partnerRequests')}</h1>
        <form className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1">{t('common.status')}
            <select name="status" defaultValue={status ?? ''} className="rounded-lg border-border bg-background">
              <option value="">{t('common.allStatuses')}</option>
              {statuses.map(option => <option key={option} value={option}>{t(`partners.${option}`)}</option>)}
            </select>
          </label>
          <label className="grid gap-1">{t('common.reference')}
            <input name="reference" defaultValue={reference} maxLength={32} className="rounded-lg border-border bg-background" />
          </label>
          <button className="rounded-lg bg-emerald-800 px-4 py-2.5 font-semibold text-white hover:bg-emerald-900">{t('common.filters')}</button>
          <Link href="/dashboard/admin/partners" className="py-2.5 underline">{t('common.clearFilters')}</Link>
        </form>
        {!rows.length && <p role="status">{t('partners.empty')}</p>}
        <ul className="divide-y divide-border border-y border-border">
          {rows.slice(0, pageSize).map(row => {
            const industry = industrySchema.safeParse(row.industry).data;
            return (
              <li key={row.reference} className="grid items-start gap-4 py-5 [overflow-wrap:anywhere] lg:grid-cols-[1fr_1.1fr_auto]">
                <div className="space-y-1">
                  <h2 className="text-base font-semibold">{row.name}</h2>
                  {row.company && <p>{row.company}</p>}
                  <a className="block underline" href={`mailto:${encodeURIComponent(row.email)}?subject=${row.reference}`}>{row.email}</a>
                  <p className="text-muted-foreground">{row.reference} · {format.dateTime(row.createdAt, { dateStyle: 'medium' })}</p>
                </div>
                <div className="space-y-1">
                  <strong>{industry && validGoal(industry, row.goal) ? t(`partners.${row.goal}`) : row.goal}</strong>
                  <p>{industry ? t(`partners.${industry}`) : row.industry} · {row.location}</p>
                  {row.message && <p className="whitespace-pre-wrap text-muted-foreground">{row.message}</p>}
                </div>
                <StatusForm key={row.status} reference={row.reference} current={row.status} />
              </li>
            );
          })}
        </ul>
        <nav className="flex gap-6 underline">
          {page > 1 && <Link href={pageLink(page - 1)}>{t('common.previousPage')}</Link>}
          {rows.length > pageSize && <Link href={pageLink(page + 1)}>{t('common.nextPage')}</Link>}
        </nav>
      </div>
    </DashboardShell>
  );
}
