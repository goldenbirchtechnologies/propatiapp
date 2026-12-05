'use client';

import Link from 'next/link';
import { AlertCircle, ArrowLeft, RotateCcw } from 'lucide-react';

import { Button } from '@/components/ui/button';

export default function AgentProfileError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-2xl items-center px-4 py-16 sm:px-6">
      <div className="w-full rounded-[var(--radius-card)] border border-border bg-card p-8 text-center">
        <AlertCircle className="mx-auto size-9 text-destructive" aria-hidden />
        <h1 className="mt-4 text-2xl font-semibold text-foreground">
          This profile could not be loaded
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">
          The agent directory is temporarily unavailable. Try loading the profile again.
        </p>
        <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
          <Button type="button" onClick={reset} className="h-10">
            <RotateCcw className="size-4" aria-hidden />
            Try again
          </Button>
          <Button asChild variant="outline" className="h-10">
            <Link href="/find-agent">
              <ArrowLeft className="size-4" aria-hidden />
              Back to directory
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
