'use client';

import { useStaticLabel } from '@/i18n/labels';
import { useTranslations } from 'next-intl';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  CheckCircle2,
  ChevronUp,
  Circle,
  ShieldCheck,
  X,
} from 'lucide-react';
import OnboardingWizard, {
  type OnboardingStatus,
} from '@/app/onboarding/OnboardingWizard';
import { stateLabels } from './LandlordReview';
import LandlordOnboarding from './LandlordOnboarding';
import AgentOnboardingExperience from '@/components/onboarding/agent/AgentOnboardingExperience';
import EstateManagerOnboardingModal from '@/components/onboarding/estate-manager/EstateManagerOnboardingModal';
import type { EstateManagerOnboardingSnapshot } from '@/lib/estate-manager/onboarding';
import { accountKeys } from '@/hooks/useAccountSettings';
import { usersKeys } from '@/hooks/useUsers';
import { cn } from '@/lib/utils';

export function OnboardingOverlay({ inline = false }: { inline?: boolean } = {}) {
  return <Suspense fallback={null}><DashboardOnboarding inline={inline} /></Suspense>;
}

function DashboardOnboarding({ inline }: { inline: boolean }) {
  const copyText = useTranslations();
  const localLabel = useStaticLabel();

  const requested = useSearchParams().get('onboarding') === '1';
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const rootRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<OnboardingStatus | null>(null);
  const [ready, setReady] = useState(false);
  const [checklistOpen, setChecklistOpen] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [estateManagerModalOpen, setEstateManagerModalOpen] = useState(false);
  const [estateManagerSnapshot, setEstateManagerSnapshot] = useState<EstateManagerOnboardingSnapshot | null>(null);
  const [forced, setForced] = useState(false);
  const [businessReminderDismissed, setBusinessReminderDismissed] = useState(false);
  const [indicatorDismissed, setIndicatorDismissed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/onboarding/status', { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : null))
      .then((json) => {
        if (!cancelled) setStatus((json?.data as OnboardingStatus) ?? null);
      })
      .catch(() => {
        // A status failure must never lock the dashboard.
        if (!cancelled) setStatus(null);
      })
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (status?.role !== 'estate_manager') return;
    let cancelled = false;
    fetch('/api/onboarding/estate-manager', { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : null))
      .then((json) => {
        if (!cancelled) setEstateManagerSnapshot((json?.data as EstateManagerOnboardingSnapshot) ?? null);
      })
      .catch(() => {
        if (!cancelled) setEstateManagerSnapshot(null);
      });
    return () => {
      cancelled = true;
    };
  }, [status?.role]);

  useEffect(() => {
    if (!status?.role || typeof window === 'undefined') return;
    setIndicatorDismissed(window.localStorage.getItem(`propati:onboarding-dismissed:${status.role}`) === 'true');
  }, [status?.role]);

  useEffect(() => {
    if (!requested || !status) {
      return;
    }
    if (status.role === 'estate_manager') {
      router.replace('/dashboard/estate-manager/onboarding');
      return;
    }
    setForced(true);
    setWizardOpen(true);
  }, [requested, router, status]);

  const closeWizard = useCallback(() => {
    setWizardOpen(false);
    setChecklistOpen(false);
    if (!forced) return;
    const url = new URL(window.location.href);
    url.searchParams.delete('onboarding');
    window.history.replaceState({}, '', `${url.pathname}${url.search}`);
    setForced(false);
  }, [forced]);

  const openWizard = useCallback(() => {
    setChecklistOpen(false);
    if (status?.role === 'estate_manager') {
      setEstateManagerModalOpen(true);
      return;
    }
    setWizardOpen(true);
  }, [status?.role]);

  useEffect(() => {
    if (!wizardOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [wizardOpen]);

  useEffect(() => {
    if (!wizardOpen && !checklistOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      // The agent experience owns its close confirmation because it can have
      // unsaved draft state. Letting this global handler close it would bypass
      // that safety check.
      if (status?.role === 'agent' || (wizardOpen && status?.role === 'landlord')) return;
      if (wizardOpen) {
        closeWizard();
      } else {
        setChecklistOpen(false);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [checklistOpen, closeWizard, status?.role, wizardOpen]);

  useEffect(() => {
    if (!checklistOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setChecklistOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [checklistOpen]);

  const handleComplete = useCallback(() => {
    setStatus((current) =>
      current
        ? {
            ...current,
            status: 'completed',
            required: false,
            canComplete: true,
            steps: current.steps.map((step) => ({ ...step, done: true })),
          }
        : current,
    );
    setWizardOpen(false);
    setChecklistOpen(false);
    if (forced) {
      const url = new URL(window.location.href);
      url.searchParams.delete('onboarding');
      window.history.replaceState({}, '', `${url.pathname}${url.search}`);
      setForced(false);
    }
    queryClient.invalidateQueries({ queryKey: accountKeys.all });
    queryClient.invalidateQueries({ queryKey: usersKeys.all });
    router.refresh();
  }, [forced, queryClient, router]);

  if (!ready || !status) return null;

  if (status.role === 'estate_manager') {
    const onBusinessApplicationPage = /^\/dashboard\/estate-manager\/onboarding(\/|$)/.test(pathname || '');
    const onFinancialTransactionPage = /^\/dashboard\/estate-manager\/disbursements(\/|$)/.test(pathname || '');
    const needsBusinessApplication = Boolean(
      estateManagerSnapshot &&
        (estateManagerSnapshot.progress < 100 || estateManagerSnapshot.verification?.status !== 'approved'),
    );

    const inAccountArea = pathname === '/dashboard/estate-manager' || /^\/dashboard\/estate-manager\/(profile|verification)(\/|$)/.test(pathname || '');
    if (!inAccountArea || businessReminderDismissed || onBusinessApplicationPage || onFinancialTransactionPage || !estateManagerSnapshot || !needsBusinessApplication) return null;

    return (
      <>
        <section aria-label={copyText('setup.businessVerificationReminder')} className="em-reminder mb-5 flex flex-wrap items-center gap-4 rounded-lg border border-border bg-card p-4">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">{copyText('setup.businessVerificationValueComplete', { value: estateManagerSnapshot.progress })}</p>
            <span className="sr-only">{estateManagerSnapshot.stages.filter((stage) => !stage.complete).map((stage) => localLabel(stage.shortTitle)).join(' · ') || copyText('setup.yourApplicationIsAwaitingReview')}</span>
            <progress aria-label={copyText('setup.businessVerificationProgress')} value={estateManagerSnapshot.progress} max={100} className="mt-2 h-1.5 w-full max-w-sm accent-emerald-700" />
          </div>
          <button
            type="button"
            onClick={() => setEstateManagerModalOpen(true)}
            aria-label={copyText('setup.openBusinessVerificationValueComplete', { value: estateManagerSnapshot.progress })}
            className="ml-auto flex h-9 items-center gap-2 rounded-full border border-zinc-200 bg-white px-2.5 text-xs font-semibold text-zinc-700 shadow-sm transition-colors hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800 dark:focus-visible:ring-offset-zinc-950"
          >
            <span className="relative flex h-6 w-6 items-center justify-center rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-amber-500 ring-2 ring-white dark:ring-zinc-900" />
            </span>
            <span>{copyText('setup.continueVerification')}</span>
            <ChevronUp className="h-3.5 w-3.5 text-zinc-400" />
          </button>
          <button type="button" aria-label={copyText('setup.dismissVerificationReminder')} onClick={() => setBusinessReminderDismissed(true)} className="rounded-md p-2 text-muted-foreground hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"><X className="h-4 w-4" /></button>
        </section>
        <EstateManagerOnboardingModal
          open={estateManagerModalOpen}
          initialSnapshot={estateManagerSnapshot}
          onOpenChange={setEstateManagerModalOpen}
        />
      </>
    );
  }

  const completedSteps = status.steps.filter((step) => step.done);
  const remainingSteps = status.steps.filter((step) => !step.done);
  const totalSteps = status.steps.length;
  const progress = totalSteps === 0 ? 100 : Math.round((completedSteps.length / totalSteps) * 100);
  const shouldShowIndicator =
    !/^\/dashboard\/estate-manager\/(profile|verification|onboarding|subscription|organizations|invite-property-manager)(\/|$)/.test(pathname || '') &&
    status.status !== 'completed' && totalSteps > 0 && (remainingSteps.length > 0 || status.required || status.role==='landlord');

  if (wizardOpen && status.role === 'landlord') {
    return (
      <LandlordOnboarding
        onExit={(steps) => {
          closeWizard();
          if (steps) {
            setStatus({ ...status, steps });
            fetch('/api/onboarding/status', { cache: 'no-store' })
              .then((response) => response.json())
              .then((json) => { if (json.success) setStatus(json.data); })
              .catch(() => { /* Keep the last saved steps if refresh fails. */ });
            router.refresh();
          }
        }}
      />
    );
  }

  if (wizardOpen) {
    return (
      <div
        className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-8 lg:p-12"
        role="dialog"
        aria-modal="true"
        aria-label={
          status.role === 'agent'
            ? copyText('setup.setUpYourAgentWorkspace')
            : copyText('setup.completeYourOnboardingReport')
        }
      >
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-black/50 backdrop-blur-[6px] dark:bg-black/70"
        />
        <div
          className={cn(
            'relative z-10 flex w-full flex-col overflow-hidden rounded-2xl bg-[var(--bg)] shadow-[0_28px_80px_-24px_rgba(0,0,0,0.55)]',
            status.role === 'agent'
              ? 'h-[calc(100dvh-1.5rem)] max-w-[1200px] sm:h-[min(880px,calc(100dvh-4rem))]'
              : 'max-h-[calc(100dvh-1.5rem)] border border-[var(--outline-variant)] ring-1 ring-black/10 sm:max-h-[84vh] sm:max-w-[1000px]',
          )}
        >
          {status.role === 'agent' ? (
            <AgentOnboardingExperience
              initialStatus={status}
              onExit={closeWizard}
              onComplete={handleComplete}
            />
          ) : (
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
              <OnboardingWizard
                initialStatus={status}
                variant="modal"
                onExit={closeWizard}
                onComplete={handleComplete}
              />
            </div>
          )}
        </div>
      </div>
    );
  }

  if (!shouldShowIndicator || (inline && indicatorDismissed)) return null;

  return (
    <div
      ref={rootRef}
      className={inline ? 'relative mx-auto mb-6 max-w-[1320px] print:hidden' : 'fixed bottom-20 right-3 z-40 lg:bottom-4 lg:right-4'}
    >
      {checklistOpen && (
        <section
          id="onboarding-checklist"
          aria-label={copyText('setup.onboardingChecklist')}
          className="mb-2 w-[min(21rem,calc(100vw-1.5rem))] overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-[0_12px_32px_-16px_rgba(0,0,0,0.3)] dark:border-zinc-700 dark:bg-zinc-900"
        >
          <div className="border-b border-zinc-100 px-4 py-3 dark:border-zinc-800">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-zinc-950 dark:text-white">
                  {copyText('setup.onboardingChecklist')}
                </p>
                <p className="mt-0.5 text-xs capitalize text-zinc-500 dark:text-zinc-400">
                  {copyText('setup.roleWorkspace', { role: localLabel(status.role.replaceAll('_', ' '))! })}
                </p>
              </div>
              <span className="text-xs font-semibold tabular-nums text-zinc-600 dark:text-zinc-300">
                {completedSteps.length}/{totalSteps}
              </span>
            </div>
            <div
              className="mt-3 h-1.5 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress}
              aria-label={copyText('setup.valueOfOnboardingComplete', { value: progress })}
            >
              <div
                className="h-full origin-left rounded-full bg-emerald-700 motion-safe:transition-transform motion-safe:duration-200 dark:bg-emerald-400"
                style={{ transform: `scaleX(${progress / 100})` }}
              />
            </div>
          </div>

          <div className="max-h-[min(24rem,52vh)] overflow-y-auto px-4 py-3">
            {completedSteps.length > 0 && (
              <details className="group mb-3">
                <summary className="cursor-pointer list-none rounded-md text-xs font-semibold text-zinc-600 hover:text-zinc-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:text-zinc-400 dark:hover:text-white">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-300" />
                    {copyText('setup.completedCount', { count: completedSteps.length })}
                    <ArrowRight className="h-3 w-3 transition-transform group-open:rotate-90" />
                  </span>
                </summary>
                <ul className="mt-2 space-y-1.5 pl-5">
                  {completedSteps.map((step) => (
                    <li
                      key={step.id}
                      className="flex items-start gap-2 text-xs leading-5 text-zinc-500 dark:text-zinc-400"
                    >
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-emerald-300" />
                      <span>{localLabel(step.title)}</span>
                    </li>
                  ))}
                </ul>
              </details>
            )}

            <p className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
              {copyText('setup.remainingCount', { count: remainingSteps.length })}
            </p>
            <ul className="mt-2 space-y-2">
              {remainingSteps.map((step) => (
                <li
                  key={step.id}
                  className="flex items-start gap-2 text-xs leading-5 text-zinc-700 dark:text-zinc-300"
                >
                  <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-400" />
                  <span>
                    <span className="font-medium text-zinc-900 dark:text-white">
                      {localLabel(step.title)}
                    </span>
                    {step.skipped && (
                      <span className="ml-1 text-amber-700 dark:text-amber-300">
                        {copyText('setup.deferred2')}
                      </span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="border-t border-zinc-100 p-3 dark:border-zinc-800">
            <button
              type="button"
              onClick={openWizard}
              className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 px-3 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-zinc-900"
            >
              {status.role === 'landlord' && !remainingSteps.length ? copyText('onboarding.viewSubmission') : copyText('onboarding.continueOnboarding')}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </section>
      )}

      {inline && <button type="button" className="float-right ml-2 rounded-lg p-2 text-muted-foreground hover:bg-muted" aria-label={copyText('setup.dismissOnboardingReminder')} onClick={() => { setIndicatorDismissed(true); if (status?.role) window.localStorage.setItem(`propati:onboarding-dismissed:${status.role}`, 'true'); }}><X size={16} /></button>}
      <button
        type="button"
        onClick={() => setChecklistOpen((current) => !current)}
        aria-expanded={checklistOpen}
        aria-controls="onboarding-checklist"
        className="ml-auto flex h-9 items-center gap-2 rounded-full border border-zinc-200 bg-white px-2.5 text-xs font-semibold text-zinc-700 shadow-sm transition-colors hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800 dark:focus-visible:ring-offset-zinc-950"
      >
        <span className="relative flex h-6 w-6 items-center justify-center rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
          <ShieldCheck className="h-3.5 w-3.5" />
          <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-amber-500 ring-2 ring-white dark:ring-zinc-900" />
        </span>
        <span>
          {status.landlordState && status.landlordState!=='draft'?localLabel(stateLabels[status.landlordState]):copyText('setup.progress', { done: completedSteps.length, total: totalSteps })}
        </span>
        <ChevronUp
          className={cn(
            'h-3.5 w-3.5 text-zinc-400 transition-transform duration-150',
            checklistOpen && 'rotate-180',
          )}
        />
      </button>
    </div>
  );
}
