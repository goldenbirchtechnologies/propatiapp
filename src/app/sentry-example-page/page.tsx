"use client";

import * as Sentry from "@sentry/nextjs";
import { useState } from "react";

export default function SentryExamplePage() {
  const [sent, setSent] = useState(false);

  function sendTestError() {
    Sentry.captureException(new Error("PropatiBox Sentry test error"));
    setSent(true);
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center gap-6 px-6 py-16">
      <div className="space-y-3">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-muted-foreground">
          Observability
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">Sentry test page</h1>
        <p className="text-muted-foreground">
          Use this page to confirm that the browser Sentry integration can capture
          and deliver an exception.
        </p>
      </div>

      <div className="rounded-lg border bg-card p-6 shadow-sm">
        <button
          type="button"
          onClick={sendTestError}
          className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
        >
          Send test error
        </button>
        {sent ? (
          <p className="mt-4 text-sm text-muted-foreground">
            Test error captured. Check the Sentry project for the event.
          </p>
        ) : null}
      </div>
    </main>
  );
}
