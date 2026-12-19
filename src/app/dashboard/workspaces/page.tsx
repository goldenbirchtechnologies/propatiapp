import { redirect } from 'next/navigation';
import { ArrowLeft, ArrowRight, ArrowUpRight, Building2, Check, ChevronRight } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import PropatiBoxLogo from '@/components/brand/PropatiBoxLogo';
import { getCurrentUser, getRoleRedirectPath } from '@/lib/auth';
import { workspaceChoices } from '@/lib/workspace-context';
import { workspaceOverview } from '@/lib/workspace-overview';
import { validWorkspaceId, workspaceHref, workspacePath } from '@/lib/workspace-selection';
import { enterEstate } from './actions';

export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  const t = await getTranslations('workspaces');
  return { title: t('switch'), robots: { index: false, follow: false } };
}

type Query = { orgId?: string | string[]; unavailable?: string };

export default async function WorkspacesPage({ searchParams }: { searchParams: Promise<Query> }) {
  const { orgId, unavailable } = await searchParams;
  const user = await getCurrentUser();
  if (!user) {
    const returnTo = validWorkspaceId(orgId) ? workspaceHref(orgId) : workspacePath;
    redirect('/sign-in?redirect_url=' + encodeURIComponent(returnTo));
  }
  const t = await getTranslations('workspaces');
  const dashboard = getRoleRedirectPath(user.role);
  const choices = await workspaceChoices(user.id);
  const selected = validWorkspaceId(orgId) && choices.some(item => item.id === orgId)
    ? await workspaceOverview(user, orgId) : null;
  const failed = !!unavailable || (orgId !== undefined && !selected);
  const metrics = selected ? (Object.keys(selected.metrics) as (keyof typeof selected.metrics)[])
    .filter(key => selected.metrics[key] !== null) : [];

  return (
    <main id="main-content" className="min-h-dvh bg-background text-foreground">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-5 sm:px-8">
          <PropatiBoxLogo size="sm" />
          {failed && user.role === 'estate_manager' ? (
            <form action={enterEstate.bind(null, user.id, null)}>
              <button className="text-sm font-medium text-primary hover:underline">{t('reset')}</button>
            </form>
          ) : (
            <a href={dashboard} className="inline-flex items-center gap-2 text-sm font-medium hover:underline">
              <ArrowLeft size={16} aria-hidden />{t('dashboard')}
            </a>
          )}
        </div>
      </header>
      <div className="mx-auto grid max-w-6xl gap-8 px-5 py-10 sm:px-8 lg:grid-cols-[19rem_minmax(0,1fr)] lg:gap-16 lg:py-16">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t('switch')}</h1>
          <p className="mt-1 truncate text-sm text-muted-foreground">{user.fullName}</p>
          <nav aria-label={t('switch')} className="mt-6 space-y-1">
            {choices.map(item => {
              const current = item.id === selected?.id;
              const Icon = current ? Check : ChevronRight;
              return (
                <a key={item.id} href={workspaceHref(item.id)} aria-current={current ? 'page' : undefined}
                  className="flex items-center gap-3 rounded-xl px-3 py-3 hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary aria-[current=page]:bg-primary/10 aria-[current=page]:text-primary">
                  <Building2 size={19} className="shrink-0" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <strong className="block break-words text-sm font-medium">{item.name}</strong>
                    <span className="text-xs text-muted-foreground">{t(item.seat)}</span>
                  </span>
                  <Icon size={17} className="shrink-0" aria-hidden />
                </a>
              );
            })}
          </nav>
        </div>
        <section className="min-w-0 border-t border-border pt-7 lg:border-l lg:border-t-0 lg:pl-12 lg:pt-0">
          {failed && <p role="alert" className="mb-6 text-sm font-medium text-destructive">{t('unavailable')}</p>}
          {!selected ? (
            <>
              <h2 className="text-xl font-semibold">{choices.length ? t('choose') : t('empty')}</h2>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">{t('description')}</p>
            </>
          ) : (
            <>
              <p className="text-sm font-medium text-muted-foreground">{t(selected.seat)}</p>
              <h2 className="mt-1 break-words text-3xl font-semibold tracking-tight">{selected.name}</h2>
              {selected.canOpenEstate && (
                <form action={enterEstate.bind(null, user.id, selected.id)} className="mt-5">
                  <button className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90">
                    {t('open')} <ArrowRight size={16} aria-hidden />
                  </button>
                </form>
              )}
              {metrics.length ? (
                <dl className="mt-8 grid grid-cols-2 gap-x-5 gap-y-6 border-y border-border py-6">
                  {metrics.map(key => (
                    <div key={key}>
                      <dt className="text-sm text-muted-foreground">{t(key)}</dt>
                      <dd className="mt-1 text-2xl font-semibold tabular-nums">{selected.metrics[key]}</dd>
                    </div>
                  ))}
                </dl>
              ) : <p className="mt-6 text-sm text-muted-foreground">{t('limited')}</p>}
              {selected.properties.length > 0 && (
                <div className="mt-8">
                  <h3 className="text-base font-semibold">{t('recent')}</h3>
                  <ul className="mt-2 divide-y divide-border text-sm">
                    {selected.properties.map(item => (
                      <li key={item.id} className="break-words py-3">
                        {item.published && validWorkspaceId(item.id) ? (
                          <a href={'/listings/' + item.id} className="flex items-center justify-between gap-4 hover:underline">
                            {item.title}<ArrowUpRight size={16} className="shrink-0 text-primary" aria-hidden />
                          </a>
                        ) : item.title}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </main>
  );
}
