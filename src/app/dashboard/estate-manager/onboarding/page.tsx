'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Circle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import OnboardingWizard, { type OnboardingStatus } from '@/app/onboarding/OnboardingWizard';
import {
  LoadState,
  request,
  Section,
  SettingsPage,
  Status,
} from '@/components/estate-settings/shared';

export default function OnboardingPage() {
  const [open, setOpen] = useState(false);
  const query = useQuery({
    queryKey: ['estate-settings', 'onboarding'],
    queryFn: async () => (await request<{ data: OnboardingStatus }>('/api/onboarding/status')).data,
  });
  const status = query.data;
  const completed = status?.steps.filter((step) => step.done).length || 0;
  const finish = () => {
    setOpen(false);
    void query.refetch();
  };
  return (
    <SettingsPage
      title="Onboarding"
      description="Complete your estate management workspace setup. This checklist is separate from your personal profile completeness."
    >
      <LoadState loading={query.isPending} error={query.error} retry={query.refetch} />
      {status &&
        (open ? (
          <OnboardingWizard
            initialStatus={status}
            variant="modal"
            onExit={finish}
            onComplete={finish}
          />
        ) : (
          <Section
            title="Workspace setup"
            description="Your saved setup requirements and current progress."
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <p className="text-sm font-medium">
                {completed} of {status.steps.length} requirements complete
              </p>
              <Status value={status.status} />
            </div>
            <progress
              className="my-5 h-2 w-full accent-primary"
              aria-label="Workspace setup"
              value={completed}
              max={status.steps.length || 1}
            />
            <ol className="divide-y divide-border">
              {status.steps.map((step) => (
                <li key={step.id} className="flex items-start gap-3 py-5">
                  {step.done ? (
                    <CheckCircle2
                      aria-label="Complete"
                      className="mt-0.5 h-5 w-5 shrink-0 text-primary"
                    />
                  ) : (
                    <Circle
                      aria-label="Outstanding"
                      className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground"
                    />
                  )}
                  <div>
                    <p className="text-sm font-semibold">
                      {step.title}
                      {step.skipped && !step.done ? ' · Deferred' : ''}
                    </p>
                    <p className="mt-1 text-sm leading-6 text-muted-foreground">
                      {step.description}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
            {status.blocked && (
              <p role="status" className="mt-3 text-sm text-muted-foreground">
                Some requirements need attention before setup can be completed. Open setup to review
                the next step.
              </p>
            )}
            {status.status !== 'completed' && (
              <Button className="mt-6" onClick={() => setOpen(true)}>
                {completed ? 'Continue setup' : 'Start setup'}
              </Button>
            )}
          </Section>
        ))}
    </SettingsPage>
  );
}
