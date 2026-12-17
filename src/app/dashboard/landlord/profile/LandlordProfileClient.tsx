'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { ArrowRight, FileCheck2, Landmark } from 'lucide-react';
import { PageHead, s } from '../_portfolio/Workspace';
import ui from '../_workspace.module.css';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  LANDLORD_SECTIONS,
  type LandlordProfileValues,
  type LandlordSectionId,
  type LandlordWorkspace,
} from '@/lib/landlord-profile/types';
import { buildPayload, validateSection } from '@/lib/landlord-profile/form';
import { SectionRail, type LandlordRailItem } from './_components/SectionRail';
import { OwnerSummaryPanel } from './_components/OwnerSummaryPanel';
import { ActionBar, SectionPanel, type SaveState } from './_components/parts';
import { SectionLegalOwnership } from './_sections/SectionLegalOwnership';
import { SectionContactAddress } from './_sections/SectionContactAddress';
import { SectionTaxCompliance } from './_sections/SectionTaxCompliance';
import { SectionIdentityDocuments } from './_sections/SectionIdentityDocuments';
import { SectionFinancialMandate } from './_sections/SectionFinancialMandate';

const SECTION_COPY: Record<LandlordSectionId, { title: string; description: string }> = {
  legal: {
    title: 'Legal ownership',
    description:
      'The entity that holds the property and the people authorised to act for it. This is the record we check against title documents.',
  },
  contact: {
    title: 'Contact & address',
    description:
      'Where we send notices, statements, and legal correspondence. Phone verification is optional.',
  },
  tax: {
    title: 'Tax & compliance',
    description:
      'Your tax identity and the jurisdiction that receives stamp duty and other statutory remittances.',
  },
  documents: {
    title: 'Identity & documents',
    description:
      'Complete identity verification with Dojah, then upload the evidence behind your ownership record. Supporting files are private and reviewed.',
  },
  financial: {
    title: 'Financial mandate',
    description:
      'Your verified payout account, your own management fee, and the platform fee schedule that applies to rent collection.',
  },
};

const sameProfile = (a: LandlordProfileValues, b: LandlordProfileValues): boolean =>
  JSON.stringify(a) === JSON.stringify(b);

const displayName = (account: LandlordWorkspace['account']): string =>
  account.fullName?.trim() || account.email.split('@')[0] || 'Landlord';

function AccountAvatar({ account }: { account: LandlordWorkspace['account'] }) {
  const name = displayName(account);
  return account.avatarUrl ? (
    <img
      src={account.avatarUrl}
      alt={name}
      className="h-16 w-16 rounded-2xl object-cover ring-1 ring-black/5 dark:ring-white/10 shrink-0"
    />
  ) : (
    <div
      className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 text-xl font-semibold text-primary ring-1 ring-primary/15 dark:bg-primary/15 shrink-0"
      aria-label={`${name} avatar`}
    >
      {name
        .split(/\s+/)
        .map((part) => part[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()}
    </div>
  );
}

export default function LandlordProfileClient({ data }: { data: LandlordWorkspace }) {
  const copyText = useTranslations();

  const [workspace, setWorkspace] = useState<LandlordWorkspace>(data);
  const [saved, setSaved] = useState<LandlordProfileValues>(data.profile);
  const [draft, setDraft] = useState<LandlordProfileValues>(data.profile);
  const [activeId, setActiveId] = useState<LandlordSectionId>('legal');
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [saveError, setSaveError] = useState<string | undefined>();
  const [pendingNav, setPendingNav] = useState<LandlordSectionId | null>(null);
  const mainRef = useRef<HTMLDivElement | null>(null);

  const dirty = useMemo(() => !sameProfile(draft, saved), [draft, saved]);

  const railItems: LandlordRailItem[] = useMemo(
    () =>
      LANDLORD_SECTIONS.map((section) => {
        const status = workspace.completion.sections.find(
          (entry) => entry.sectionId === section.id,
        );
        return {
          sectionId: section.id,
          index: section.index,
          label: section.label,
          done: status?.done ?? false,
          missing: status?.missing ?? [],
        };
      }),
    [workspace.completion.sections],
  );

  const updateDraft = useCallback((patch: Partial<LandlordProfileValues>) => {
    setDraft((previous) => ({ ...previous, ...patch }));
    setSaveState((previous) => (previous === 'saving' ? previous : 'dirty'));
    setSaveError(undefined);
  }, []);

  const applyNav = useCallback((id: LandlordSectionId, profile: LandlordProfileValues) => {
    setActiveId(id);
    setDraft(profile);
    setSaveState('idle');
    setSaveError(undefined);
    mainRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const requestNav = useCallback(
    (id: LandlordSectionId) => {
      if (id === activeId) return;
      if (dirty) {
        setPendingNav(id);
        return;
      }
      applyNav(id, saved);
    },
    [activeId, applyNav, dirty, saved],
  );

  const refreshWorkspace = useCallback(
    async (options?: { resetDraft?: boolean }): Promise<LandlordWorkspace | null> => {
      try {
        const response = await fetch('/api/landlord/owner-profile', { cache: 'no-store' });
        const json = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(json?.error || 'Could not refresh the owner record');
        }
        const next = json.data as LandlordWorkspace;
        setWorkspace(next);
        setSaved(next.profile);
        if (options?.resetDraft !== false) setDraft(next.profile);
        return next;
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Could not refresh the owner record');
        return null;
      }
    },
    [],
  );

  const saveCurrent = useCallback(async (): Promise<LandlordWorkspace | null> => {
    const validation = validateSection(activeId, draft, workspace.documents, workspace.account.idVerified);
    if (validation) {
      setSaveState('error');
      setSaveError(validation);
      return null;
    }

    const payload = buildPayload(activeId, draft);
    if (Object.keys(payload).length === 0) {
      setSaveState('idle');
      return workspace;
    }

    setSaveState('saving');
    setSaveError(undefined);

    try {
      const response = await fetch('/api/landlord/owner-profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await response.json().catch(() => ({}));

      if (!response.ok) {
        const detail =
          json?.message ||
          json?.details?.[0]?.message ||
          json?.error ||
          'Could not save this section';
        throw new Error(detail);
      }

      const next = json.data as LandlordWorkspace;
      setWorkspace(next);
      setSaved(next.profile);
      setDraft(next.profile);
      setSaveState('saved');
      toast.success('Owner profile saved');
      setTimeout(() => {
        setSaveState((state) => (state === 'saved' ? 'idle' : state));
      }, 2500);
      return next;
    } catch (error) {
      setSaveState('error');
      setSaveError(error instanceof Error ? error.message : 'Could not save this section');
      return null;
    }
  }, [activeId, draft, workspace]);

  const handleSave = useCallback(() => {
    void saveCurrent();
  }, [saveCurrent]);

  const handleContinue = useCallback(async () => {
    const validation = validateSection(activeId, draft, workspace.documents, workspace.account.idVerified);
    if (validation) {
      setSaveState('error');
      setSaveError(validation);
      toast.error(validation);
      return;
    }

    let profile = saved;
    if (dirty || (activeId === 'contact' && !railItems.find((item) => item.sectionId === 'contact')?.done)) {
      const result = await saveCurrent();
      if (!result) return;
      profile = result.profile;
    }

    const index = LANDLORD_SECTIONS.findIndex((section) => section.id === activeId);
    if (index >= 0 && index < LANDLORD_SECTIONS.length - 1) {
      applyNav(LANDLORD_SECTIONS[index + 1].id, profile);
    } else {
      toast.success('Owner record is up to date');
    }
  }, [activeId, applyNav, dirty, draft, saveCurrent, saved, workspace.documents, workspace.account.idVerified, railItems]);

  const handleBack = useCallback(() => {
    const index = LANDLORD_SECTIONS.findIndex((section) => section.id === activeId);
    if (index > 0) requestNav(LANDLORD_SECTIONS[index - 1].id);
  }, [activeId, requestNav]);

  const activeIndex = LANDLORD_SECTIONS.findIndex((section) => section.id === activeId);
  const activeMeta = SECTION_COPY[activeId];
  const isFirst = activeIndex <= 0;
  const isLast = activeIndex === LANDLORD_SECTIONS.length - 1;
  const accountName = displayName(workspace.account);
  const verifiedDocuments = workspace.documents.filter(
    (document) => document.status === 'verified',
  ).length;
  const settlementLabel =
    workspace.settlement.state === 'verified'
      ? 'Verified'
      : workspace.settlement.state === 'pending'
        ? 'In review'
        : 'Not linked';

  return (
    <main className={s.workspace + ' ' + ui.formPage}>
      <PageHead
        title="Profile & compliance"
        description="Manage ownership details, identity documents and your payout account."
        actions={
          !workspace.onboarding.completed ? (
            <Link className={s.btn} href="/dashboard/landlord?onboarding=1">
              {workspace.onboarding.remaining?'Resume onboarding · '+workspace.onboarding.remaining+' left':copyText('onboarding.viewSubmission')} <ArrowRight size={15} />
            </Link>
          ) : (
            <Link className={s.btn} href="/dashboard/landlord">
              {copyText('navigation.dashboard')} <ArrowRight size={15} />
            </Link>
          )
        }
      />
      <section className={s.panel + ' ' + ui.account} aria-label="Landlord account">
        <AccountAvatar account={workspace.account} />
        <div className={s.grow}>
          <h2>{accountName}</h2>
          <small>{workspace.account.email}</small>
        </div>
        <button className={ui.accountAction} onClick={() => requestNav('documents')}>
          <FileCheck2 size={19} />
          <span>
            {copyText('navigation.documents')}
            <strong>
              {workspace.documents.length} uploaded · {verifiedDocuments} verified
            </strong>
          </span>
          <ArrowRight size={15} />
        </button>
        <button className={ui.accountAction} onClick={() => requestNav('financial')}>
          <Landmark size={19} />
          <span>
            {copyText('workspace.payoutAccount')}<strong>{settlementLabel}</strong>
          </span>
          <ArrowRight size={15} />
        </button>
      </section>
      <div className={ui.profile}>
        <SectionRail
          items={railItems}
          activeId={activeId}
          onSelect={requestNav}
          percent={workspace.completion.percent}
          completedCount={workspace.completion.completedCount}
        />

        <div className="min-w-0 scroll-mt-24" ref={mainRef}>
          <SectionPanel
            index={activeIndex + 1}
            title={activeMeta.title}
            description={activeMeta.description}
            footer={
              <ActionBar
                state={saveState}
                dirty={dirty}
                error={saveError}
                onBack={handleBack}
                onSave={handleSave}
                onContinue={() => void handleContinue()}
                isFirst={isFirst}
                isLast={isLast}
              />
            }
          >
            {activeId === 'legal' && (
              <SectionLegalOwnership values={draft} onChange={updateDraft} />
            )}

            {activeId === 'contact' && (
              <SectionContactAddress
                values={draft}
                savedPhone={workspace.account.phone ?? ''}
                phoneVerified={workspace.account.phoneVerified}
                onChange={updateDraft}
                onPhoneVerified={() => {
                  void refreshWorkspace({ resetDraft: false });
                }}
              />
            )}

            {activeId === 'tax' && <SectionTaxCompliance values={draft} onChange={updateDraft} />}

            {activeId === 'documents' && (
              <SectionIdentityDocuments
                profile={draft}
                documents={workspace.documents}
                account={workspace.account}
                onRefresh={async () => {
                  await refreshWorkspace();
                }}
              />
            )}

            {activeId === 'financial' && (
              <SectionFinancialMandate
                profile={draft}
                settlement={workspace.settlement}
                fees={workspace.platformFees}
                onChange={updateDraft}
              />
            )}
          </SectionPanel>

          <p className="mt-3 px-1 text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
            Sections are marked complete only from stored records. Uploaded documents enter review
            before they are counted as verified.
          </p>
        </div>

        <details className={ui.records}>
          <summary>Ownership record, bank details and fees</summary>
          <OwnerSummaryPanel
            profile={draft}
            settlement={workspace.settlement}
            documents={workspace.documents}
            completion={workspace.completion}
            fees={workspace.platformFees}
            onGoToSection={requestNav}
          />
        </details>
      </div>
      <AlertDialog
        open={pendingNav !== null}
        onOpenChange={(open) => {
          if (!open) setPendingNav(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard unsaved changes?</AlertDialogTitle>
            <AlertDialogDescription>
              You have edits in this section that have not been saved. Moving to another section
              will discard them.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{copyText('operations.keepEditing')}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                const target = pendingNav;
                setPendingNav(null);
                if (target) applyNav(target, saved);
              }}
            >
              Discard and continue
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  );
}
