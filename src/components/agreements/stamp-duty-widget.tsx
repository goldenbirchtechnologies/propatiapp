'use client';

import { useEffect, useState } from 'react';
import { ArrowUpRight, Download, RefreshCw, FileText } from 'lucide-react';
import { SuccessCheck } from '@/components/ui/success-check';
import type { dutyQuote } from '@/lib/stamp-duty-service';

type Quote = Awaited<ReturnType<typeof dutyQuote>>;
const money = new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN' });
const states: Record<string, string> = {
  due: 'Ready for assessment',
  assessment_pending: 'Rev360 assessment requested',
  assessment_ready: 'Assessment recorded',
  pending: 'Creating reference',
  payment_pending: 'Awaiting payment',
  payment_failed: 'Payment incomplete',
  paid: 'Payment verified',
  issued: 'Certificate attached',
  exempt: 'No duty calculated',
  exempt_confirmed: 'Exemption recorded',
  adjudication_pending: 'Exemption adjudication pending',
  review: 'Review required',
};
const action =
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-emerald-700/25 px-3 py-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-500/10 disabled:opacity-50 dark:text-emerald-300';

export function StampDutyWidget({ agreementId }: { agreementId: string }) {
  const [q, setQuote] = useState<Quote>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);
  const [note, setNote] = useState('');
  const query = '?agreementId=' + encodeURIComponent(agreementId);
  const download = '/api/stamp-duty/download' + query;
  async function run(op = 'quote', form?: FormData, signal?: AbortSignal) {
    setBusy(true);
    setError('');
    setNote('');
    try {
      const res = await fetch(
        '/api/stamp-duty/' + (op === 'simulate' ? 'verify' : op) + (op === 'quote' ? query : ''),
        op === 'quote'
          ? { signal, cache: 'no-store' }
          : {
              method: 'POST',
              headers: form ? {} : { 'Content-Type': 'application/json' },
              body:
                form ??
                JSON.stringify({
                  agreementId,
                  rrr: q?.rrr,
                  hash: q?.hash,
                  amount: q?.amount,
                  simulate: op === 'simulate',
                }),
            }
      );
      const body = await res.json();
      if (!res.ok) throw Error(body.error || 'Unable to update stamp duty.');
      if (signal?.aborted) return;
      setQuote(body.data);
      if (op === 'verify' && body.data.status === 'payment_pending')
        setNote('The gateway has not confirmed payment yet. If you have paid, check again later.');
    } catch (e) {
      if (!signal?.aborted) setError(e instanceof Error ? e.message : 'Unable to load stamp duty.');
    } finally {
      if (!signal?.aborted) setBusy(false);
    }
  }
  useEffect(() => {
    const c = new AbortController();
    setQuote(undefined);
    void run('quote', undefined, c.signal);
    return () => c.abort();
  }, [agreementId]);

  return (
    <section
      id="stamp-duty"
      aria-label="Stamp duty"
      aria-busy={busy}
      className="min-w-0 space-y-4 rounded-xl border border-zinc-200 bg-white p-4 text-sm text-zinc-900 dark:border-white/10 dark:bg-zinc-900 dark:text-white sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {q && !q.issue && (q.status === 'paid' || q.status === 'issued') ? (
            <SuccessCheck key={q.status} size={20} className="text-emerald-700 dark:text-emerald-400" />
          ) : (
            <FileText size={20} aria-hidden="true" />
          )}
          <h2 className="font-semibold">Stamp duty</h2>
          {q && (
            <span
              role="status"
              className="rounded-md bg-zinc-100 px-2 py-1 text-xs font-medium dark:bg-white/10"
            >
              {q.issue ? 'Review required' : (states[q.status] ?? q.status)}
            </span>
          )}
        </div>
        <button type="button" className={action} disabled={busy} onClick={() => run()}>
          <RefreshCw size={14} />
          {busy ? 'Updating…' : 'Refresh status'}
        </button>
      </div>
      {error && (
        <div role="alert" className="text-red-700 dark:text-red-300">
          {error} Refresh status before retrying.
        </div>
      )}
      {q && (
        <>
          {q.mode && q.mode !== 'live' && (
            <div className="rounded-md bg-amber-500/10 px-3 py-2 text-amber-900 dark:text-amber-300">
              Test mode · No tax is paid. Sample documents have no legal effect.
            </div>
          )}
          <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
            {[
              ['Duty', money.format(q.amount)],
              [
                q.basis === 'annual_rent' ? 'Annual rent' : 'Total consideration',
                money.format(q.taxableAmount) + ' × ' + Number((q.rate * 100).toFixed(4)) + '%',
              ],
              ['Authority', (q.authority === 'FIRS' ? 'NRS' : q.authority) + ' · ' + q.state],
              [
                q.number ? 'Certificate' : q.assessmentReference ? 'Rev360 assessment' : 'Payer',
                q.number || q.assessmentReference || q.payer || 'Statutory liable party',
              ],
            ].map(([k, v]) => (
              <div key={k} className="min-w-0">
                <dt className="text-xs text-zinc-500 dark:text-zinc-400">{k}</dt>
                <dd className="mt-1 break-words font-semibold tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
          {q.issue ? (
            <p>{q.issue}</p>
          ) : q.proof ? (
            <div className="flex flex-wrap gap-2">
              <a className={action} href={download}>
                <Download size={16} />
                Download stamped signed PDF
              </a>
              <a className={action} href={download + '&view=1'} target="_blank" rel="noreferrer">
                Preview stamped PDF <ArrowUpRight size={15} />
              </a>
              <a className={action} href={download + '&file=certificate'}>
                Download certificate
              </a>
              <a
                className={action}
                href={'/api/stamp-duty/verify/' + q.proof}
                target="_blank"
                rel="noreferrer"
              >
                Verify record
              </a>
            </div>
          ) : q.canAttach ? (
            <form
              className="grid gap-3 border-t pt-3"
              onSubmit={(event) => {
                event.preventDefault();
                void run('certificate', new FormData(event.currentTarget));
              }}
            >
              <input type="hidden" name="agreementId" value={agreementId} />
              <input type="hidden" name="rrr" value={q.rrr || ''} />
              <p>Attach the official NRS Rev360 certificate after the assessment has been settled through its wallet or supported gateway.</p>
              <label>
                Authority certificate or exemption reference
                <input className="mt-1 block w-full rounded-md border bg-transparent p-2" name="number" required maxLength={80} />
              </label>
              <label>
                Official authority PDF (up to 5 MB)
                <input className="mt-1 block max-w-full" name="file" type="file" accept="application/pdf" required />
              </label>
              <label>
                <input name="confirmed" type="checkbox" value="yes" required /> I verified this document with the authority and matched the payer ({q.payer}), agreement, assessment reference and amount.
              </label>
              <button className={action} disabled={busy}>Attach verified authority certificate</button>
            </form>
          ) : q.status === 'paid' ? (
            <>
              <p>
                Payment confirmed. The stamped PDF will appear once the authority certificate is
                attached. No further payment is needed.
              </p>
              {q.canFinish && (
                <button className={action} disabled={busy} onClick={() => run('verify')}>
                  Retry sample PDF
                </button>
              )}
              {q.canAttach && (
                <form
                  className="grid gap-3 border-t pt-3"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void run('certificate', new FormData(event.currentTarget));
                  }}
                >
                  <input type="hidden" name="agreementId" value={agreementId} />
                  <input type="hidden" name="rrr" value={q.rrr || ''} />
                  <label>
                    Authority certificate number
                    <input
                      className="mt-1 block w-full rounded-md border bg-transparent p-2"
                      name="number"
                      required
                      maxLength={80}
                    />
                  </label>
                  <label>
                    Original authority PDF (up to 5 MB)
                    <input
                      className="mt-1 block max-w-full"
                      name="file"
                      type="file"
                      accept="application/pdf"
                      required
                    />
                  </label>
                  <label>
                    <input name="confirmed" type="checkbox" value="yes" required /> I verified this
                    certificate with the authority and matched the payer ({q.payer}), agreement, RRR
                    and amount.
                  </label>
                  <button className={action} disabled={busy}>
                    Attach verified certificate
                  </button>
                </form>
              )}
            </>
          ) : q.amount > 0 ? (
            <>
              <p>
                {q.canPay
                  ? q.assessmentReference
                    ? 'Settle the official NRS Rev360 assessment via its wallet or the gateway shown on the assessment. Remita is only a payment rail where the assessment offers it.'
                    : 'Open NRS Rev360 to file the executed agreement and generate the official assessment. PropatiBox will not create a standalone Remita bill.'
                  : 'The principal parties can arrange payment. Refresh to check progress.'}
              </p>
              <div className="flex flex-wrap gap-2">
                {q.canRequestAssessment && (
                  <button className={action} disabled={busy} onClick={() => run('initiate')}>
                    Start NRS Rev360 assessment
                  </button>
                )}
                {q.assessmentUrl && <a className={action} href={q.assessmentUrl} target="_blank" rel="noreferrer">Open Rev360 <ArrowUpRight size={15} /></a>}
                {q.assessmentReference && <button className={action} type="button" onClick={async () => { try { await navigator.clipboard.writeText(q.assessmentReference!); setNote('Assessment reference copied.'); } catch { setNote('Select and copy the assessment reference above.'); } }}>Copy assessment reference</button>}
                {q.paymentUrl && q.rrr && (
                  <button
                    className={action}
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(q.rrr!);
                        setNote('Reference copied.');
                      } catch {
                        setNote('Select and copy the reference above.');
                      }
                    }}
                  >
                    Copy RRR
                  </button>
                )}
                {q.paymentUrl && (
                  <a className={action} href={q.paymentUrl} target="_blank" rel="noreferrer">
                    Settle via Remita <ArrowUpRight size={15} />
                  </a>
                )}
                {q.mode === 'sandbox' && q.canPay && q.rrr && (
                  <button className={action} disabled={busy} onClick={() => run('simulate')}>
                    Simulate payment
                  </button>
                )}
                {q.canVerify && (
                  <button className={action} disabled={busy} onClick={() => run('verify')}>
                    Check payment
                  </button>
                )}
              </div>
              {q.canRecordAssessment && (q.status === 'assessment_pending' || q.status === 'assessment_ready') && (
                <form
                  className="grid gap-3 border-t pt-3"
                  onSubmit={async (event) => {
                    event.preventDefault();
                    setBusy(true);
                    setError('');
                    const form = new FormData(event.currentTarget);
                    try {
                      const response = await fetch('/api/stamp-duty/assessment', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ agreementId, assessmentReference: String(form.get('assessmentReference') || ''), rrr: String(form.get('rrr') || '') || undefined }) });
                      const result = await response.json();
                      if (!response.ok) throw Error(result.error || 'Could not record the Rev360 assessment.');
                      setQuote(result.data);
                      setNote('Official assessment recorded. Settle it through the authority wallet or offered gateway.');
                    } catch (e) { setError(e instanceof Error ? e.message : 'Could not record the assessment.'); } finally { setBusy(false); }
                  }}
                >
                  <label>Official NRS Rev360 assessment reference<input className="mt-1 block w-full rounded-md border bg-transparent p-2" name="assessmentReference" required maxLength={80} /></label>
                  <label>Remita RRR, only if Rev360 offered Remita for this assessment<input className="mt-1 block w-full rounded-md border bg-transparent p-2" name="rrr" inputMode="numeric" maxLength={12} /></label>
                  <button className={action} disabled={busy}>Save assessment reference</button>
                </form>
              )}
              {note && <p role="status">{note}</p>}
            </>
          ) : (
            <>
              <p>No stamp duty is calculated under the configured threshold. The executed agreement still retains its signature and evidence trail.</p>
              {q.exemptionReason && <p className="text-xs text-zinc-600 dark:text-zinc-400">{q.exemptionReason}</p>}
              {q.adjudicationReference && <p>Adjudication reference: <strong>{q.adjudicationReference}</strong></p>}
              {q.status === 'adjudication_pending' && !q.canConfirmAdjudication && <p>Optional exemption adjudication is awaiting authority confirmation.</p>}
              {q.canRequestAdjudication && <button className={action} disabled={busy} onClick={async () => { setBusy(true); try { const res = await fetch('/api/stamp-duty/adjudication', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ agreementId }) }); const body = await res.json(); if (!res.ok) throw Error(body.error || 'Unable to request adjudication.'); setQuote(body.data); setNote('Optional NRS Rev360 exemption adjudication requested.'); } catch (e) { setError(e instanceof Error ? e.message : 'Unable to request adjudication.'); } finally { setBusy(false); } }}>Request optional exemption adjudication</button>}
              {q.canConfirmAdjudication && (
                <form
                  className="grid gap-3 border-t pt-3"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void run('adjudication', new FormData(event.currentTarget));
                  }}
                >
                  <input type="hidden" name="agreementId" value={agreementId} />
                  <label>
                    Official exemption or nominal-stamp reference
                    <input className="mt-1 block w-full rounded-md border bg-transparent p-2" name="reference" required maxLength={80} />
                  </label>
                  <label>
                    Authority adjudication PDF (optional, up to 5 MB)
                    <input className="mt-1 block max-w-full" name="file" type="file" accept="application/pdf" />
                  </label>
                  <button className={action} disabled={busy}>Confirm exemption adjudication</button>
                </form>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
