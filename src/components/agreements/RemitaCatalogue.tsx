'use client';

import { useState } from 'react';
import type { discoverRemita } from '@/lib/remita/discovery';

type Report = Awaited<ReturnType<typeof discoverRemita>>;

export function RemitaCatalogue() {
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<Report>();
  const [error, setError] = useState('');
  async function run() {
    setBusy(true);
    setError('');
    setReport(undefined);
    try {
      const res = await fetch('/api/admin/remita/discover', { method: 'POST', cache: 'no-store' });
      const body = await res.json();
      if (body.stampDuty && body.electricity) setReport(body);
      else setError('Catalogue lookup is unavailable. Check your admin access and demo settings.');
    } catch {
      setError('Unable to load the Remita catalogues. Please try again.');
    } finally {
      setBusy(false);
    }
  }
  const duty = report?.stampDuty,
    power = report?.electricity;
  return (
    <section
      className="space-y-3 rounded-lg border border-zinc-200 p-4 text-sm dark:border-white/10"
      aria-busy={busy}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold">RemitaConnect demo</h2>
          <p className="text-zinc-600 dark:text-zinc-400">
            Look up stamp duty and electricity products. This check creates no invoice or charge.
          </p>
        </div>
        <button
          type="button"
          onClick={run}
          disabled={busy}
          className="rounded-lg border px-3 py-2 font-medium disabled:opacity-60"
        >
          {busy ? 'Checking…' : 'Check catalogues'}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      <div aria-live="polite" className="grid gap-4 md:grid-cols-2">
        {duty && (
          <div className="space-y-2">
            <h3 className="font-semibold">Stamp duty</h3>
            {duty.ok ? (
              <>
                <p>
                  {duty.data.catalogueSize} billers returned. {duty.data.billers.length} tax and
                  revenue billers checked.
                </p>
                {!!duty.data.failures.length && (
                  <p>Incomplete results · {duty.data.failures.length} lookups failed.</p>
                )}
                {!duty.data.billers.some((b) => b.services.length) && (
                  <p>No stamp duty product identified in the returned results.</p>
                )}
                {duty.data.billers.map((b) => (
                  <details key={b.billerId}>
                    <summary className="cursor-pointer">
                      {b.name} · {b.billerId} ({b.services.length} matches)
                    </summary>
                    {b.services.map((p) => (
                      <p key={p.id} className="ml-4 break-words py-1">
                        {p.name} · Product ID <code>{p.id}</code>
                        {p.requiredFields.length
                          ? ' · Requires ' + p.requiredFields.join(', ')
                          : ''}
                      </p>
                    ))}
                  </details>
                ))}
              </>
            ) : (
              <p>
                {duty.error.message}
                {'gatewayStatus' in duty.error && duty.error.gatewayStatus
                  ? ` (Remita status ${duty.error.gatewayStatus})`
                  : ''}
                {duty.error.httpStatus ? ` (HTTP ${duty.error.httpStatus})` : ''}
              </p>
            )}
          </div>
        )}
        {power && (
          <div className="space-y-2">
            <h3 className="font-semibold">Electricity</h3>
            {power.ok ? (
              <>
                <p>{power.data.providers.length} providers checked. Vending stays disabled.</p>
                {!!power.data.failures.length && (
                  <p>Incomplete results · {power.data.failures.length} lookups failed.</p>
                )}
                {power.data.providers.map((p) => (
                  <details key={p.code}>
                    <summary className="cursor-pointer">
                      {p.name} · {p.code}
                    </summary>
                    {p.products.map((x) => (
                      <p key={x.code} className="ml-4 py-1">
                        {x.name} · Product code <code>{x.code}</code>
                      </p>
                    ))}
                  </details>
                ))}
              </>
            ) : (
              <p>
                {power.error.message}
                {'gatewayStatus' in power.error && power.error.gatewayStatus
                  ? ` (Remita status ${power.error.gatewayStatus})`
                  : ''}
                {power.error.httpStatus ? ` (HTTP ${power.error.httpStatus})` : ''}
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
