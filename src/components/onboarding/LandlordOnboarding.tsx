'use client';

import { useStaticLabel } from '@/i18n/labels';
import { useTranslations } from 'next-intl';
import { LocaleSwitcher } from '@/components/features/localization/locale-switcher';
import { useEffect, useState } from 'react';
import { useEntrance } from '@/hooks/useEntrance';
import * as Dialog from '@radix-ui/react-dialog';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  House,
  Loader2,
  X,
} from 'lucide-react';
import { SectionLegalOwnership } from '@/app/dashboard/landlord/profile/_sections/SectionLegalOwnership';
import { SectionContactAddress } from '@/app/dashboard/landlord/profile/_sections/SectionContactAddress';
import { SectionTaxCompliance } from '@/app/dashboard/landlord/profile/_sections/SectionTaxCompliance';
import { SectionIdentityDocuments } from '@/app/dashboard/landlord/profile/_sections/SectionIdentityDocuments';
import { SectionFinancialMandate } from '@/app/dashboard/landlord/profile/_sections/SectionFinancialMandate';
import IdentityStep from '@/app/onboarding/steps/IdentityStep';
import RoleReadinessStep from '@/app/onboarding/steps/RoleReadinessStep';
import LandlordSettlementStep from '@/app/onboarding/steps/LandlordSettlementStep';
import { buildPayload, validateSection } from '@/lib/landlord-profile/form';
import type {
  LandlordProfileValues,
  LandlordSectionId,
  LandlordWorkspace,
} from '@/lib/landlord-profile/types';
import type { OnboardingStepState } from '@/lib/onboarding/status';
import LandlordReview, { type Declaration } from './LandlordReview';
import { cn } from '@/lib/utils';

const profileUrl = '/api/landlord/owner-profile';
const sections: Partial<
  Record<OnboardingStepState['id'], LandlordSectionId | 'personal' | 'address'>
> = {
  landlordProfile: 'legal',
  landlordPersonal: 'personal',
  location: 'address',
  landlordTax: 'tax',
  identity: 'documents',
  landlordSettlement: 'financial',
};

async function request<T>(fallback: string, url: string, method = 'GET', payload?: unknown): Promise<T> {
  const response = await fetch(url, {
    method,
    cache: 'no-store',
    ...(payload
      ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }
      : {}),
  });
  const json = await response.json().catch(() => null);
  if (!response.ok || !json?.success) {
    throw new Error(
      json?.message ||
        json?.details?.[0]?.message ||
        json?.error ||
        fallback
    );
  }
  return json.data;
}

type Props = {
  onExit: (steps?: OnboardingStepState[]) => void;
};

const secondary =
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-3 text-sm font-medium text-zinc-600 transition-colors hover:bg-zinc-100 focus-visible:outline-emerald-600 disabled:opacity-50 dark:text-zinc-300 dark:hover:bg-white/10';
const primary =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-emerald-800 px-4 text-sm font-semibold text-emerald-50 transition-colors hover:bg-emerald-900 focus-visible:outline-emerald-600 disabled:opacity-60 dark:bg-emerald-300 dark:text-emerald-950 dark:hover:bg-emerald-200';

export default function LandlordOnboarding({ onExit }: Props) {
  const copyText = useTranslations();
  const localLabel = useStaticLabel();

  const [workspace, setWorkspace] = useState<LandlordWorkspace>();
  const [draft, setDraft] = useState<LandlordProfileValues>();
  const [index, setIndex] = useState(0);
  const [replaceBank, setReplaceBank] = useState(false);
  const [consent, setConsent] = useState<Declaration>({
    accurate: false,
    terms: false,
    privacy: false,
  });
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<number | 'exit' | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const steps = workspace?.onboarding.steps ?? [];
  const active = steps[index];
  const body = useEntrance<HTMLDivElement>('step', active ? index : null);
  const done = steps.filter((step) => step.done).length;
  const section = sections[active?.id];
  const review = active?.id === 'landlordReview';
  const incomplete = steps.findIndex((s) => !s.done && s.id !== 'landlordReview');
  const needsBank =
    section === 'financial' && (!workspace?.onboarding.settlementSaved || replaceBank);
  const form = needsBank
    ? 'landlord-settlement'
    : active?.id === 'landlordPortfolio'
      ? 'landlord-portfolio'
      : undefined;

  useEffect(() => {
    let cancelled = false;
    request<LandlordWorkspace>(copyText('setup.couldNotUpdateYourProfilePleaseTryAgain'), profileUrl)
      .then((data) => {
        if (cancelled) return;
        setWorkspace(data);
        setDraft(data.profile);
        const first = data.onboarding.steps.findIndex((step) => !step.done);
        setIndex(first < 0 ? data.onboarding.steps.length - 1 : first);
      })
      .catch(() => {
        if (!cancelled) setError(copyText('setup.weCouldnTLoadYourLandlordProfilePleaseTry'));
      });
    return () => {
      cancelled = true;
    };
  }, [retry]);

  useEffect(() => {
    setConsent({ accurate: false, terms: false, privacy: false });
    setReplaceBank(false);
    body.current?.scrollTo(0, 0);
    body.current?.focus({ preventScroll: true });
  }, [active?.id, body]);

  function navigate(target: number | 'exit', discard = false) {
    if (busy || target === index) return;
    if (dirty && !discard) {
      setPending(target);
      return;
    }
    if (target === 'exit') return onExit(workspace?.onboarding.steps);
    setPending(null);
    setDirty(false);
    setError('');
    setDraft(workspace?.profile);
    setIndex(target);
  }

  function markDirty() {
    setDirty(true);
    setError('');
    setPending(null);
  }

  function change(patch: Partial<LandlordProfileValues>) {
    markDirty();
    setDraft((current) => current && { ...current, ...patch });
  }

  async function refresh() {
    const next = await request<LandlordWorkspace>(copyText('setup.couldNotUpdateYourProfilePleaseTryAgain'), profileUrl);
    setWorkspace(next);
    setError('');
    return next;
  }

  async function uploadPhoto(file: File) {
    setBusy(true);
    setError('');
    try {
      const data = new FormData();
      data.append('file', file);
      const response = await fetch('/api/onboarding/landlord/photo', {
        method: 'POST',
        body: data,
      });
      const result = await response.json();
      if (!result.success) throw new Error(result.error);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : copyText('setup.couldNotUploadYourPhoto'));
    } finally {
      setBusy(false);
    }
  }

  async function save(payload?: unknown) {
    if (busy || !workspace || !draft) return;
    setError('');
    setPending(null);
    setBusy(true);
    try {
      if (review) {
        if (active.done) return onExit(steps);
        if (incomplete >= 0) {
          setIndex(incomplete);
          return;
        }
        if (!Object.values(consent).every(Boolean))
          throw new Error(copyText('setup.confirmAllThreeStatementsToSubmitYourProfile'));
        await request(copyText('setup.couldNotUpdateYourProfilePleaseTryAgain'), '/api/onboarding/complete', 'POST', {
          ...consent,
          revision: workspace.onboarding.revision,
        });
        await refresh();
        body.current?.scrollTo(0, 0);
        return;
      }
      let next = workspace;
      if (section && section !== 'documents') {
        const validation = validateSection(section, draft, workspace.documents, workspace.account.idVerified);
        if (validation) throw new Error(validation);
        if (dirty || !active.done) {
          next = await request<LandlordWorkspace>(copyText('setup.couldNotUpdateYourProfilePleaseTryAgain'),
            profileUrl,
            'PATCH',
            buildPayload(section, draft)
          );
          setWorkspace(next);
          setDraft(next.profile);
        }
      }
      if (form && payload && (dirty || !active.done || replaceBank)) {
        const endpoint = needsBank ? 'settlement' : 'portfolio';
        await request(copyText('setup.couldNotUpdateYourProfilePleaseTryAgain'), '/api/onboarding/landlord/' + endpoint, 'POST', payload);
        next = await refresh();
        setDirty(false);
        setReplaceBank(false);
      } else if (section === 'documents') {
        next = await refresh();
      }
      const updated = next.onboarding.steps;
      if (!updated[index].done) {
        const missing = [
          ...(next.completion.sections.find((entry) => entry.sectionId === section)?.missing ?? []),
        ];
        if (section === 'legal' && next.onboarding.state === 'action_required')
          missing.push('Update the ownership details or declined co-owner');
        if (
          section === 'documents' &&
          !next.onboarding.identityVerified &&
          !next.onboarding.identityPending
        )
          missing.unshift('Identity verification');
        throw new Error(
          missing.length
            ? 'Still needed — ' + missing.join(', ')
            : copyText('setup.checkTheRequiredFieldsInThisSection')
        );
      }
      setDirty(false);
      setDraft(next.profile);
      const first = updated.findIndex((step) => !step.done);
      if (first === -1) return setIndex(updated.length - 1);
      const following = updated.findIndex((step, position) => position > index && !step.done);
      setIndex(following < 0 || updated[following].id === 'landlordReview' ? first : following);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : copyText('setup.couldNotSaveThisSectionPleaseTryAgain')
      );
    } finally {
      setBusy(false);
    }
  }

  async function deferIdentity() {
    setBusy(true);
    try {
      if (!active.skipped) await request(copyText('setup.couldNotUpdateYourProfilePleaseTryAgain'), '/api/onboarding/skip', 'POST', { step: 'identity' });
      const next = await refresh();
      const remaining = next.onboarding.steps.findIndex(
        (step) => !step.done && step.id !== 'identity' && step.id !== 'landlordReview'
      );
      if (remaining < 0) return onExit(next.onboarding.steps);
      setIndex(remaining);
      setDraft(next.profile);
    } catch {
      setError(copyText('setup.couldNotSaveYourProgressTryAgain'));
    } finally {
      setBusy(false);
    }
  }

  // Dojah mounts its own interactive popup outside the dialog portal.
  return (
    <Dialog.Root
      open
      modal={false}
      onOpenChange={(open) => {
        if (!open) navigate('exit');
      }}
    >
      <Dialog.Portal>
        <div className="fixed inset-0 z-50 bg-emerald-950/40 backdrop-blur-sm dark:bg-black/70" />
        <Dialog.Content
          aria-modal="true"
          aria-describedby={undefined}
          onInteractOutside={(event) => event.preventDefault()}
          className="fixed inset-0 z-50 m-auto flex h-[100dvh] w-full max-w-[65rem] flex-col overflow-hidden bg-white text-zinc-950 shadow-2xl sm:h-[min(46rem,calc(100dvh-3rem))] sm:w-[calc(100vw-3rem)] sm:rounded-2xl md:flex-row dark:bg-zinc-900 dark:text-white"
        >
          <Dialog.Title className="sr-only">{copyText('setup.setUpYourLandlordProfile')}</Dialog.Title>
          <button
            className={cn(secondary, 'absolute right-3 top-3 z-10 px-2.5')}
            disabled={busy}
            onClick={() => navigate('exit')}
            aria-label={copyText('setup.closeLandlordSetup')}
          >
            <X size={19} />
          </button>
          {workspace && draft && active ? (
            <>
              <aside className="flex shrink-0 flex-col border-b border-emerald-950/10 bg-[#f2f7f4] px-5 py-4 md:w-[16rem] md:overflow-y-auto md:border-b-0 md:border-r md:py-8 lg:w-[18rem] lg:px-7 dark:border-white/10 dark:bg-emerald-950/25">
                <div className="flex items-center gap-2.5">
                  <span className="grid size-9 place-items-center rounded-xl bg-emerald-900 text-emerald-50">
                    <House size={19} />
                  </span>
                  <span className="text-base font-semibold tracking-tight">{copyText('onboarding.landlordSetup')}</span>
                </div>
                <LocaleSwitcher />
                <div className="mt-4 flex items-center justify-between gap-3 text-xs tabular-nums text-zinc-600 md:mt-9 dark:text-zinc-300">
                  <span>
                    {copyText('setup.completedSteps', { done, total: steps.length })}
                  </span>
                  <span className="font-semibold text-emerald-800 dark:text-emerald-300">
                    {Math.round((done * 100) / steps.length)}%
                  </span>
                </div>
                <div className="mt-2 flex gap-1" aria-hidden>
                  {steps.map((step) => (
                    <span
                      key={step.id}
                      className={cn(
                        'h-1 flex-1 rounded-full motion-safe:transition-colors motion-safe:duration-200',
                        step.done
                          ? 'bg-emerald-700 dark:bg-emerald-300'
                          : 'bg-emerald-950/10 dark:bg-white/15'
                      )}
                    />
                  ))}
                </div>
                <nav className="mt-7 hidden space-y-1.5 md:block" aria-label={copyText('setup.setupSections')}>
                  {steps.map((step, position) => (
                    <button
                      key={step.id}
                      aria-current={position === index ? 'step' : undefined}
                      disabled={busy}
                      onClick={() => navigate(position)}
                      className={cn(
                        'flex min-h-12 w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left text-sm font-medium transition-colors focus-visible:outline-emerald-600',
                        position === index
                          ? 'bg-white font-semibold text-emerald-900 shadow-sm ring-1 ring-emerald-900/10 dark:bg-white/10 dark:text-emerald-200'
                          : 'text-zinc-600 hover:bg-emerald-900/5 dark:text-zinc-300 dark:hover:bg-white/5'
                      )}
                    >
                      <span
                        className={cn(
                          'grid size-7 shrink-0 place-items-center rounded-full text-xs tabular-nums',
                          step.done || position === index
                            ? 'bg-emerald-800 text-emerald-50'
                            : 'border border-zinc-300 dark:border-zinc-600'
                        )}
                      >
                        {step.done ? (
                          <>
                            <Check size={15} />
                            <span className="sr-only">{copyText('common.complete')}</span>
                          </>
                        ) : (
                          position + 1
                        )}
                      </span>
                      <span>
                        {localLabel(step.title)}
                        {step.skipped && <small className="block font-normal">{copyText('setup.deferred')}</small>}
                      </span>
                    </button>
                  ))}
                </nav>
                <div className="relative mt-3 md:hidden">
                  <select
                    aria-label={copyText('setup.setupSection')}
                    disabled={busy}
                    value={index}
                    onChange={(event) => navigate(Number(event.target.value))}
                    className="h-10 w-full appearance-none rounded-lg border border-zinc-200 bg-white px-3 pr-9 text-sm font-semibold dark:border-white/10 dark:bg-zinc-900"
                  >
                    {steps.map((step, i) => (
                      <option key={step.id} value={i}>
                        {i + 1}. {localLabel(step.title)}
                        {step.done ? ' ✓' : ''}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={16} className="pointer-events-none absolute right-3 top-3" />
                </div>
                <div className="mt-auto hidden min-w-0 pt-8 md:block">
                  <p className="truncate text-sm font-semibold">{workspace.account.fullName}</p>
                  <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                    {workspace.account.email}
                  </p>
                </div>
              </aside>
              <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                <div
                  ref={body}
                  tabIndex={-1}
                  aria-label={localLabel(active.title)}
                  role="region"
                  className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-6 focus-visible:!outline-none sm:p-8 lg:p-10"
                >
                  <header className="mb-6">
                    <p className="hidden text-xs font-semibold tracking-wide text-emerald-800 md:block dark:text-emerald-300">
                      {copyText('setup.currentStep', { step: index + 1, total: steps.length })}
                    </p>
                    <h2 className="text-2xl font-semibold tracking-tight md:mt-2 md:text-[1.75rem]">
                      {localLabel(active.title)}
                    </h2>
                    <p className="mt-2 max-w-prose text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                      {active.description}
                    </p>
                  </header>
                  <fieldset
                    key={active.id}
                    disabled={busy}
                    className="min-w-0 space-y-5 [&_[data-slot=select-trigger]]:w-full [&_[data-slot=select-trigger]]:min-h-10 [&_input:not([type=checkbox])]:min-h-10"
                    onChangeCapture={(event) => {
                      if (
                        !review &&
                        section !== 'documents' &&
                        !(event.target instanceof HTMLInputElement && event.target.type === 'file')
                      )
                        markDirty();
                    }}
                  >
                    {section === 'legal' && workspace.onboarding.ownershipNote && (
                      <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
                        {workspace.onboarding.ownershipNote}
                      </p>
                    )}
                    {section === 'legal' && (
                      <SectionLegalOwnership values={draft} onChange={change} />
                    )}
                    {review && (
                      <LandlordReview
                        workspace={workspace}
                        edit={navigate}
                        consent={consent}
                        onConsent={setConsent}
                      />
                    )}
                    {section === 'personal' && (
                      <div className="flex flex-wrap items-center gap-4">
                        <div
                          aria-hidden
                          className="grid size-14 place-items-center rounded-full bg-emerald-100 bg-cover bg-center font-semibold text-emerald-900"
                          style={
                            workspace.account.avatarUrl
                              ? { backgroundImage: 'url("' + workspace.account.avatarUrl + '")' }
                              : {}
                          }
                        >
                          {!workspace.account.avatarUrl && draft.fullName.slice(0, 1)}
                        </div>
                        <div>
                          <label className="cursor-pointer text-sm font-semibold text-emerald-800 focus-within:underline dark:text-emerald-300">
                            {workspace.account.avatarUrl ? copyText('setup.changePhotoOrLogo') : copyText('setup.uploadPhotoOrLogo')}
                            <input
                              className="sr-only"
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                e.target.value = '';
                                if (file) void uploadPhoto(file);
                              }}
                            />
                          </label>
                          <p className="text-xs text-muted-foreground">
                            {copyText('setup.optionalJPGPNGOrWebPUpTo8MB')}
                          </p>
                        </div>
                      </div>
                    )}
                    {(section === 'personal' || section === 'address') && (
                      <SectionContactAddress
                        part={section}
                        values={draft}
                        savedPhone={workspace.account.phone ?? ''}
                        phoneVerified={workspace.account.phoneVerified}
                        onChange={change}
                      />
                    )}
                    {section === 'tax' && <SectionTaxCompliance values={draft} onChange={change} />}
                    {section === 'documents' && (
                      <SectionIdentityDocuments
                        profile={draft}
                        account={workspace.account}
                        documents={workspace.documents}
                        onRefresh={async () => {
                          await refresh();
                        }}
                        identityCheck={
                          workspace.onboarding.identityPending ? (
                            <p className="text-sm font-medium">
                              {copyText('setup.identityCheckPendingYouCanContinueWithYourSubmission')}
                            </p>
                          ) : workspace.onboarding.identityVerified ? (
                            <p className="flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                              <CheckCircle2 size={18} /> {copyText('common.identityVerified')}
                            </p>
                          ) : (
                            <IdentityStep
                              facts={{ idVerified: false }}
                              role="landlord"
                              onSaved={async () => {
                                await refresh();
                              }}
                            />
                          )
                        }
                      />
                    )}
                    {active.id === 'landlordPortfolio' && (
                      <RoleReadinessStep
                        stepId="landlordPortfolio"
                        portfolio={workspace.portfolio}
                        onSubmit={save}
                        onDirty={markDirty}
                        onError={setError}
                      />
                    )}
                    {section === 'financial' && (
                      <>
                        {workspace.onboarding.settlementSaved && (
                          <button
                            type="button"
                            className={secondary}
                            onClick={() => setReplaceBank(!replaceBank)}
                          >
                            {replaceBank
                              ? copyText('setup.keepSavedBankAccount')
                              : copyText('setup.updateBankAccountRentPreferences')}
                          </button>
                        )}
                        <SectionFinancialMandate
                          onboarding
                          profile={draft}
                          settlement={workspace.settlement}
                          fees={workspace.platformFees}
                          onChange={change}
                          payoutForm={
                            needsBank && (
                              <LandlordSettlementStep
                                fees={workspace.platformFees}
                                defaults={workspace.rentDefaults}
                                onSubmit={save}
                                onError={setError}
                              />
                            )
                          }
                        />
                      </>
                    )}
                  </fieldset>
                </div>
                <footer className="border-t border-zinc-200 bg-white px-4 py-4 sm:px-8 lg:px-10 dark:border-white/10 dark:bg-zinc-900">
                  {error && (
                    <p role="alert" className="mb-3 text-sm text-red-700 dark:text-red-300">
                      {error}
                    </p>
                  )}
                  {pending !== null ? (
                    <div role="alert" className="flex flex-wrap items-center gap-2">
                      <span className="mr-auto text-sm font-medium">{copyText('setup.discardUnsavedChanges')}</span>
                      <button className={secondary} onClick={() => setPending(null)}>
                        {copyText('operations.keepEditing')}
                      </button>
                      <button
                        className={cn(secondary, 'text-red-700 dark:text-red-300')}
                        onClick={() => navigate(pending, true)}
                      >
                        {copyText('setup.discardChanges')}
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        className={cn(secondary, '-ml-2')}
                        disabled={busy}
                        onClick={() => navigate(index === 0 ? 'exit' : index - 1)}
                      >
                        <ArrowLeft size={16} />
                        {index === 0 ? copyText('setup.exit') : copyText('common.back')}
                      </button>
                      <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
                        {section === 'documents' && !active.done && (
                          <button className={secondary} disabled={busy} onClick={deferIdentity}>
                            {copyText('setup.finishLater')}
                          </button>
                        )}
                        <button
                          className={primary}
                          disabled={busy}
                          type={form ? 'submit' : 'button'}
                          form={form}
                          onClick={form ? undefined : () => void save()}
                        >
                          {busy ? (
                            <>
                              <Loader2 className="size-4 animate-spin" /> {copyText('common.saving')}
                            </>
                          ) : (
                            <>
                              {review
                                ? active.done
                                  ? copyText('setup.goToDashboard')
                                  : incomplete >= 0
                                    ? copyText('setup.finishMissingSteps')
                                    : copyText('setup.submitProfile')
                                : section === 'documents' || (active.done && !dirty)
                                  ? copyText('common.continue')
                                  : copyText('setup.saveContinue')}
                              <ArrowRight size={16} />
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                </footer>
              </div>
            </>
          ) : (
            <div className="m-auto max-w-sm p-6 text-center">
              {error ? (
                <>
                  <p role="alert" className="mb-4 text-sm">
                    {error}
                  </p>
                  <button
                    className={primary}
                    onClick={() => {
                      setError('');
                      setRetry(retry + 1);
                    }}
                  >
                    {copyText('common.retry')}
                  </button>
                </>
              ) : (
                <p role="status" className="flex items-center gap-2 text-sm">
                  <Loader2 className="size-4 animate-spin" /> {copyText('setup.loadingYourProfile')}
                </p>
              )}
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
