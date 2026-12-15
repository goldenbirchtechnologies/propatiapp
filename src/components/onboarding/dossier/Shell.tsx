'use client';

import { useStaticLabel } from '@/i18n/labels';
import { useEntrance } from '@/hooks/useEntrance';
import { useTranslations } from 'next-intl';
import { LocaleSwitcher } from '@/components/features/localization/locale-switcher';
import * as React from 'react';
import { ArrowLeft, ArrowRight, Check, Lock, ShieldCheck } from 'lucide-react';
import { cn } from '@/lib/utils';
import PropatiBoxLogo from '@/components/brand/PropatiBoxLogo';
import { DButton, DPill } from './primitives';
import { ROLE_META } from './role-meta';

/**
 * The onboarding dossier shell.
 *
 * Mirrors the Stitch "Sovereign Estate" flow layout: a brand bar, a hero that
 * names the dossier, a horizontal step pipeline, then a two-column body where
 * the open step card sits beside a sticky summary rail. Every role shares this
 * frame so the four flows read as one product; the rail and the pipeline
 * vocabulary are what make each role feel distinct.
 */

export interface ShellStep {
  id: string;
  title: string;
  done: boolean;
  skippable?: boolean;
}

export interface DossierShellProps {
  role: string;
  steps: ShellStep[];
  activeIndex: number;
  /** Highest step index the user may jump to from the pipeline. */
  maxReachableIndex: number;
  onSelectStep: (index: number) => void;
  onExit: () => void;
  rail: React.ReactNode;
  children: React.ReactNode;
  /**
   * `page` is the standalone `/onboarding` canvas; `modal` drops the
   * full-viewport frame so the same shell can sit inside the dashboard overlay.
   */
  variant?: 'page' | 'modal';
  saveState?: 'saved' | 'saving' | 'error';
}

export function DossierShell({
  role,
  steps,
  activeIndex,
  maxReachableIndex,
  onSelectStep,
  onExit,
  rail,
  children,
  variant = 'page',
  saveState = 'saved',
}: DossierShellProps) {
  const copyText = useTranslations();
  const localLabel = useStaticLabel();

  const meta = ROLE_META[role];
  const total = steps.length;
  const weights = meta?.stepWeights ?? {};
  const totalWeight = steps.reduce((sum, step) => sum + (weights[step.id] ?? 1), 0);
  const completedWeight = steps.reduce(
    (sum, step) => sum + (step.done ? (weights[step.id] ?? 1) : 0),
    0
  );
  const progress = totalWeight === 0 ? 0 : Math.round((completedWeight / totalWeight) * 100);
  const isModal = variant === 'modal';
  const stepRef = useEntrance<HTMLDivElement>('step', activeIndex);

  return (
    <div className={isModal ? 'dossier-theme' : 'dossier-theme min-h-screen'}>
      {/* ── Brand bar ─────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-30 border-b border-[var(--outline-variant)]/40 bg-[var(--bg)]/90 backdrop-blur-md">
        <div
          className={cn(
            'mx-auto flex w-full max-w-[1240px] items-center justify-between gap-4 px-5 md:px-8',
            isModal ? 'h-14' : 'h-16'
          )}
        >
          <div className="flex min-w-0 items-center gap-3">
            <PropatiBoxLogo size="sm" href={null} />
            <div className="min-w-0 border-l border-[var(--outline-variant)]/60 pl-3">
              <p className="dossier-eyebrow truncate text-[var(--on-surface-variant)]">
                {copyText('setupSteps.roleIntake', { role: localLabel(meta?.label) ?? copyText('navigation.account') })}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden sm:inline-flex">
              <StepCounter index={activeIndex} total={total} progress={progress} />
            </span>
            <LocaleSwitcher />
            <SaveState state={saveState} />
            <DButton variant="ghost" size="sm" onClick={onExit} className="h-8">
              {copyText('onboarding.saveAndExit')}
            </DButton>
          </div>
        </div>
        {/* Hairline progress meter — the only progress affordance above the fold. */}
        <div aria-hidden className="h-[2px] w-full bg-[var(--surface-container-high)]">
          <div
            className="h-full origin-left bg-[var(--accent)] motion-safe:transition-transform motion-safe:duration-200"
            style={{ transform: `scaleX(${progress / 100})` }}
          />
        </div>
      </header>

      <div
        className={cn(
          'mx-auto w-full max-w-[1240px] px-5 md:px-8',
          isModal ? 'pb-8 pt-5 md:pt-6' : 'pb-16 pt-8 md:pt-10'
        )}
      >
        {/* ── Hero ────────────────────────────────────────────────────── */}
        <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
          <div className="min-w-0 max-w-[62ch]">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <DPill tone="mint">{localLabel(meta?.label) ?? copyText('navigation.account')}</DPill>
              <DPill tone="danger">
                <ShieldCheck className="h-3 w-3" /> {copyText('setupSteps.intake')}
              </DPill>
            </div>
            <h1
              className={cn(
                'font-semibold leading-[1.2] tracking-[-0.015em] text-[var(--on-surface)]',
                isModal ? 'text-[22px]' : 'text-[28px] md:text-[32px] md:tracking-[-0.01em]'
              )}
            >
              {localLabel(meta?.title) ?? copyText('setupSteps.accountOnboarding')}
            </h1>
            {isModal ? null : (
              <p className="mt-2 text-[14px] leading-[1.55] text-[var(--on-surface-variant)]">
                {localLabel(meta?.subtitle)}
              </p>
            )}
          </div>
          <div className="sm:hidden">
            <StepCounter index={activeIndex} total={total} progress={progress} />
          </div>
        </div>

        {/* ── Pipeline ────────────────────────────────────────────────── */}
        <StepPipeline
          role={role}
          steps={steps}
          activeIndex={activeIndex}
          maxReachableIndex={maxReachableIndex}
          onSelectStep={onSelectStep}
        />

        {/* ── Body ────────────────────────────────────────────────────── */}
        <div className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_312px]">
          <div ref={stepRef} className="min-w-0">{children}</div>
          <aside className="lg:sticky lg:top-[88px]">{rail}</aside>
        </div>
      </div>
    </div>
  );
}

/* ── Step counter ─────────────────────────────────────────────────────── */

function StepCounter({
  index,
  total,
  progress,
}: {
  index: number;
  total: number;
  progress: number;
}) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full bg-[var(--surface-container-low)] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--on-surface-variant)]">
      <span className="dossier-mono text-[var(--on-surface)]">
        {String(index + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
      </span>
      <span aria-hidden className="h-3 w-px bg-[var(--outline-variant)]" />
      <span className="dossier-mono">{progress}%</span>
    </span>
  );
}

function SaveState({ state }: { state: 'saved' | 'saving' | 'error' }) {
  const copyText = useTranslations();
  const copy = state === 'saving' ? copyText('common.saving') : state === 'error' ? copyText('setupSteps.saveFailed') : copyText('common.saved');
  const tone = state === 'error' ? 'text-[#ba1a1a]' : 'text-[var(--on-surface-variant)]';
  return (
    <span className={cn('hidden items-center gap-1 text-[11px] font-medium sm:inline-flex', tone)} aria-live="polite">
      <span aria-hidden className={cn('h-1.5 w-1.5 rounded-full', state === 'error' ? 'bg-[#ba1a1a]' : state === 'saving' ? 'bg-amber-500' : 'bg-[var(--accent)]')} />
      {copy}
    </span>
  );
}

/* ── Pipeline ─────────────────────────────────────────────────────────── */

function StepPipeline({
  role,
  steps,
  activeIndex,
  maxReachableIndex,
  onSelectStep,
}: {
  role: string;
  steps: ShellStep[];
  activeIndex: number;
  maxReachableIndex: number;
  onSelectStep: (index: number) => void;
}) {
  const copyText = useTranslations();

  const localLabel = useStaticLabel();
  const labels = ROLE_META[role]?.stepLabels ?? {};

  return (
    <nav aria-label={copyText('setupSteps.onboardingSteps')} className="mt-6">
      <ol className="custom-scrollbar -mx-1 flex items-center gap-1 overflow-x-auto px-1 pb-1">
        {steps.map((step, i) => {
          const active = i === activeIndex;
          const reachable = i <= maxReachableIndex;
          const label = localLabel(labels[step.id] ?? step.title)!;

          return (
            <li key={step.id} className="flex shrink-0 items-center">
              <button
                type="button"
                onClick={() => reachable && onSelectStep(i)}
                disabled={!reachable}
                aria-current={active ? 'step' : undefined}
                className={cn(
                  'group flex items-center gap-2 rounded-[8px] px-2.5 py-2 transition-colors',
                  active
                    ? 'bg-[rgba(0,108,73,0.1)]'
                    : reachable
                      ? 'hover:bg-[var(--surface-container-low)]'
                      : 'cursor-not-allowed opacity-55'
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    'grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-bold',
                    step.done
                      ? 'bg-[var(--accent)] text-white'
                      : active
                        ? 'bg-[var(--primary-container)] text-white'
                        : 'bg-[var(--surface-container-high)] text-[var(--on-surface-variant)]'
                  )}
                >
                  {step.done ? (
                    <Check className="h-3.5 w-3.5" strokeWidth={3} />
                  ) : reachable ? (
                    i + 1
                  ) : (
                    <Lock className="h-3 w-3" />
                  )}
                </span>
                <span
                  className={cn(
                    'whitespace-nowrap text-[12px] leading-4',
                    active
                      ? 'font-semibold text-[var(--accent)]'
                      : 'font-medium text-[var(--on-surface-variant)]'
                  )}
                >
                  {label}
                </span>
              </button>

              {i < steps.length - 1 ? (
                <span
                  aria-hidden
                  className={cn(
                    'mx-0.5 h-px w-4 shrink-0',
                    steps[i].done ? 'bg-[var(--primary-container)]' : 'bg-[var(--outline-variant)]'
                  )}
                />
              ) : null}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/* ── Card footer nav ──────────────────────────────────────────────────── */

export function DossierNav({
  onBack,
  onNext,
  backDisabled,
  busy,
  isLast,
  blocked,
}: {
  onBack: () => void;
  onNext: () => void;
  backDisabled: boolean;
  busy: boolean;
  isLast: boolean;
  blocked: boolean;
}) {
  const copyText = useTranslations();

  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
      <DButton variant="ghost" size="md" onClick={onBack} disabled={backDisabled || busy}>
        <ArrowLeft className="h-4 w-4" /> {copyText('common.back')}
      </DButton>

      <div className="flex items-center gap-2">
        {blocked ? (
          <span className="hidden items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#93000a] sm:inline-flex">
            <Lock className="h-3 w-3" /> {copyText('setupSteps.skippedStepBlocking')}
          </span>
        ) : null}
        <DButton size="md" onClick={onNext} disabled={busy}>
          {isLast ? copyText('setupSteps.completeOnboarding') : copyText('common.continue')}
          {!busy ? <ArrowRight className="h-4 w-4" /> : null}
        </DButton>
      </div>
    </div>
  );
}
