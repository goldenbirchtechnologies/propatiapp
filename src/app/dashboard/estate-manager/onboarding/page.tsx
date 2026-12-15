'use client';

import { useStaticLabel } from '@/i18n/labels';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Building2, CheckCircle2, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import EstateManagerOnboardingModal from '@/components/onboarding/estate-manager/EstateManagerOnboardingModal';
import type { EstateManagerOnboardingSnapshot } from '@/lib/estate-manager/onboarding';
import { LoadState, request, Section, SettingsPage } from '@/components/estate-settings/shared';

export default function EstateManagerOnboardingPage() {
  const copyText = useTranslations();
  const localLabel = useStaticLabel();

  const [open, setOpen] = useState(true);
  const query = useQuery({
    queryKey: ['estate-manager', 'business-onboarding'],
    queryFn: async () =>
      (await request<{ data: EstateManagerOnboardingSnapshot }>('/api/onboarding/estate-manager')).data,
  });
  const snapshot = query.data;
  const verification = snapshot?.verification;

  return (
    <SettingsPage
      title={copyText('onboarding.businessVerification')}
      description={copyText('setup.verifyTheEstateManagementBusinessSeparatelyFromYourPersonal')}
      action={
        <Button onClick={() => setOpen(true)} disabled={!snapshot} className="gap-2">
          {copyText('setup.openApplication')} <ArrowRight className="h-4 w-4" />
        </Button>
      }
    >
      <LoadState loading={query.isPending} error={query.error} retry={query.refetch} />
      {snapshot ? (
        <Section title={copyText('setup.estateManagerApplication')} description={copyText('setup.yourSavedInformationIsTheSourceOfTruthFor')}>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-border bg-background p-4">
              <div className="flex items-center gap-2 text-sm font-semibold"><Building2 className="h-4 w-4 text-primary" /> {copyText('onboarding.applicationProgress')}</div>
              <p className="mt-3 text-3xl font-semibold tabular-nums">{snapshot.progress}%</p>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${snapshot.progress}%` }} /></div>
            </div>
            <div className="rounded-xl border border-border bg-background p-4">
              <div className="flex items-center gap-2 text-sm font-semibold"><ShieldCheck className="h-4 w-4 text-primary" /> {copyText('setup.reviewStatus')}</div>
              <p className="mt-3 text-lg font-semibold capitalize">{localLabel(verification?.status?.replaceAll('_', ' ')) || (snapshot.progress ? copyText('common.draft') : copyText('common.notStarted'))}</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">{copyText('setup.businessReviewIsSeparateFromWorkspaceActivation')}</p>
            </div>
            <div className="rounded-xl border border-border bg-background p-4">
              <div className="flex items-center gap-2 text-sm font-semibold"><CheckCircle2 className="h-4 w-4 text-primary" /> {copyText('setup.savedStages')}</div>
              <p className="mt-3 text-lg font-semibold">{copyText('setup.countOf6Complete', { count: snapshot.stages.filter((stage) => stage.complete).length })}</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">{copyText('setup.returnToTheApplicationToEditAnEarlierStage')}</p>
            </div>
          </div>
          {verification?.adminNotes ? <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-400/20 dark:bg-amber-400/10 dark:text-amber-100"><p className="font-semibold">{copyText('setup.reviewTeamNote')}</p><p className="mt-1 leading-6">{verification.adminNotes}</p></div> : null}
        </Section>
      ) : null}
      {snapshot ? <EstateManagerOnboardingModal open={open} initialSnapshot={snapshot} onOpenChange={setOpen} /> : null}
    </SettingsPage>
  );
}
