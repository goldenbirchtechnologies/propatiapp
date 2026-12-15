"use client";

import * as Sentry from "@sentry/nextjs";
import Link from "next/link";
import { useEffect } from "react";
import { AlertTriangle, Home, RefreshCw } from "lucide-react";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="en">
      <body className="flex min-h-screen items-center justify-center bg-black p-6 antialiased">
        <main className="w-full max-w-md text-center">
          <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl border border-red-500/20 bg-red-500/10">
            <AlertTriangle size={28} className="text-red-400" />
          </div>

          <h1 className="mb-2 text-2xl font-bold text-white">Something went wrong</h1>
          <p className="mb-6 text-sm text-zinc-500">Please reload the page or return home.</p>

          {error?.digest && (
            <p className="mb-6 font-mono text-xs text-zinc-500">Reference: {error.digest}</p>
          )}

          <div className="flex flex-col justify-center gap-3 sm:flex-row">
            <button type="button" onClick={reset} className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-emerald-500">
              <RefreshCw size={14} />
              Reload
            </button>
            <Link href="/" className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/[0.08] px-5 py-2.5 text-sm text-zinc-300 hover:border-zinc-600 hover:text-white">
              <Home size={14} />
              Back home
            </Link>
          </div>
        </main>
      </body>
    </html>
  );
}
