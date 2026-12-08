'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Building2, CheckCircle2, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import EstateManagerOnboardingModal from '@/components/onboarding/estate-manager/EstateManagerOnboardingModal';
import type { EstateManagerOnboardingSnapshot } from '@/lib/estate-manager/onboarding';
import { LoadState, request, Section, SettingsPage } from '@/components/estate-settings/shared';

export default function EstateManagerOnboardingPage() {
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
      title="Business verification"
      description="Verify the estate management business separately from your personal profile and operational workspace setup."
      action={
        <Button onClick={() => setOpen(true)} disabled={!snapshot} className="gap-2">
          Open application <ArrowRight className="h-4 w-4" />
        </Button>
      }
    >
      <LoadState loading={query.isPending} error={query.error} retry={query.refetch} />
      {snapshot ? (
        <Section title="Estate manager application" description="Your saved information is the source of truth for this checklist. Nothing is marked verified until the review team approves it.">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-border bg-background p-4">
              <div className="flex items-center gap-2 text-sm font-semibold"><Building2 className="h-4 w-4 text-primary" /> Application progress</div>
              <p className="mt-3 text-3xl font-semibold tabular-nums">{snapshot.progress}%</p>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${snapshot.progress}%` }} /></div>
            </div>
            <div className="rounded-xl border border-border bg-background p-4">
              <div className="flex items-center gap-2 text-sm font-semibold"><ShieldCheck className="h-4 w-4 text-primary" /> Review status</div>
              <p className="mt-3 text-lg font-semibold capitalize">{verification?.status?.replaceAll('_', ' ') || (snapshot.progress ? 'Draft' : 'Not started')}</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">Business review is separate from workspace activation.</p>
            </div>
            <div className="rounded-xl border border-border bg-background p-4">
              <div className="flex items-center gap-2 text-sm font-semibold"><CheckCircle2 className="h-4 w-4 text-primary" /> Saved stages</div>
              <p className="mt-3 text-lg font-semibold">{snapshot.stages.filter((stage) => stage.complete).length} of 6 complete</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">Return to the application to edit an earlier stage without losing progress.</p>
            </div>
          </div>
          {verification?.adminNotes ? <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-400/20 dark:bg-amber-400/10 dark:text-amber-100"><p className="font-semibold">Review team note</p><p className="mt-1 leading-6">{verification.adminNotes}</p></div> : null}
        </Section>
      ) : null}
      {snapshot ? <EstateManagerOnboardingModal open={open} initialSnapshot={snapshot} onOpenChange={setOpen} /> : null}
    </SettingsPage>
  );
}
