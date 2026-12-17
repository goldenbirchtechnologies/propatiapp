'use client';

import { StampDutyWidget } from '@/components/agreements/stamp-duty-widget';
import '@fontsource/dancing-script/latin-400.css';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSignature,
  PenLine,
  Plus,
  RefreshCw,
  Type,
  Upload,
  X,
} from 'lucide-react';
import Link from 'next/link';
import {
  consentText,
  normalizeName,
  type Placement,
  type SigningState,
  type SignMethod,
} from '@/lib/agreements/signing';
import { workflowLabel } from '@/lib/agreements/workflow';
import type { AgreementWorkflowStatus } from '@/lib/agreements/catalog';
import styles from './signing.module.css';

const labels: Record<string, string> = {
  submit_review: 'Submit for review',
  approve: 'Approve document',
  issue: 'Invite signers',
  send_reminder: 'Remind invited signers',
};
const modes = [
  ['type', 'Type name', Type],
  ['upload', 'Upload', Upload],
  ['draw', 'Draw', PenLine],
] as const;
const message = (e: unknown) => (e instanceof Error ? e.message : 'Please try again.');
const box = (f: Placement) => ({
  left: f.x * 100 + '%',
  top: f.y * 100 + '%',
  width: f.width * 100 + '%',
  height: f.height * 100 + '%',
});
type Extra = { role: string; email: string };

export function SigningRoom({ id, back }: { id: string; back: string }) {
  const api = '/api/agreements/' + encodeURIComponent(id);
  const [record, setRecord] = useState<SigningState>();
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);
  const [notice, setNotice] = useState('');
  useEffect(() => {
    const task = new AbortController();
    setRecord(undefined);
    setError('');
    fetch(api + '/sign', { cache: 'no-store', signal: task.signal })
      .then(async (r) => {
        const value = await r.json();
        if (!r.ok) throw new Error(value.error);
        if (!task.signal.aborted) setRecord(value);
      })
      .catch((e) => {
        if (!task.signal.aborted) setError(message(e));
      });
    return () => task.abort();
  }, [api, version]);
  const refresh = (text = '') => {
    setNotice(text);
    setVersion((v) => v + 1);
  };
  return (
    <main className={styles.room}>
      <div className={styles.row}>
        <Link href={back}>
          <ArrowLeft size={16} /> Agreements
        </Link>
        <button onClick={() => refresh()}>
          <RefreshCw size={15} /> Refresh
        </button>
      </div>
      {notice && (
        <p className={styles.success} role="status">
          {notice}
        </p>
      )}
      {error ? (
        <div role="alert" className={styles.panel}>
          {error}
          {error.includes('older agreement') && (
            <a href={api + '/pdf'}>Download existing signed PDF</a>
          )}
        </div>
      ) : record ? (
        <>
          {record.complete && <StampDutyWidget agreementId={id} />}
          <Workspace key={version} data={record} api={api} refresh={refresh} />
        </>
      ) : (
        <div className={styles.panel} role="status">
          Preparing agreement…
        </div>
      )}
    </main>
  );
}

function Workspace({
  data,
  api,
  refresh,
}: {
  data: SigningState;
  api: string;
  refresh: (s: string) => void;
}) {
  const mine = data.signers.findIndex((s) => s.mine);
  const self = data.signers[mine];
  const sheet = data.fields[0]?.page;
  const [page, setPage] = useState(1);
  const [pdf, setPdf] = useState<PDFDocumentProxy>();
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<SignMethod>('type');
  const [name, setName] = useState(self?.name ?? '');
  const [image, setImage] = useState('');
  const [consent, setConsent] = useState(false);
  const [challengeId, setChallengeId] = useState('');
  const [verificationId, setVerificationId] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [verificationMessage, setVerificationMessage] = useState('');
  const [verificationBusy, setVerificationBusy] = useState(false);
  const [additional, setAdditional] = useState<Extra[]>(
    data.signers.slice(2).map((s) => ({ role: s.role, email: s.email || '' }))
  );
  const [sequential, setSequential] = useState(data.sequential);
  const [positions, setPositions] = useState<(Placement | null)[]>(
    data.fields.map((f) => f.extra ?? null)
  );
  const [placing, setPlacing] = useState<number | null>(null);
  const [dirty, setDirty] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const pad = useRef<HTMLCanvasElement>(null);
  const pen = useRef<number | null>(null);
  const upload = useRef(0);
  const preview = api + '/pdf?preview=1&hash=' + encodeURIComponent(data.hash);
  const filled = data.signers.filter((s) => s.signedAt).length;
  const signature = mode === 'type' ? name.trim() : image;
  const valid =
    !!signature &&
    (mode !== 'type' || normalizeName(signature) === normalizeName(self?.name || ''));
  const go = (n: number) => {
    if (n !== page) {
      setReady(false);
      setPage(n);
    }
  };
  const clear = useCallback(() => {
    upload.current++;
    setConsent(false);
    setChallengeId('');
    setVerificationId('');
    setVerificationCode('');
    setVerificationMessage('');
    setImage('');
    setError('');
    pad.current?.getContext('2d')?.clearRect(0, 0, 900, 330);
  }, []);
  useEffect(() => {
    let cancelled = false;
    let job: import('pdfjs-dist').PDFDocumentLoadingTask | undefined;
    const controller = new AbortController();
    async function load() {
      const lib = await import('pdfjs-dist');
      if (cancelled) return;
      lib.GlobalWorkerOptions.workerSrc = new URL(
        'pdfjs-dist/build/pdf.worker.min.mjs',
        import.meta.url
      ).toString();
      const res = await fetch(preview, { cache: 'no-store', signal: controller.signal });
      if (!res.ok) throw new Error((await res.json()).error);
      const bytes = await res.arrayBuffer();
      if (cancelled) return;
      job = lib.getDocument({ data: bytes, isEvalSupported: false, enableXfa: false });
      const doc = await job.promise;
      if (!cancelled) setPdf(doc);
    }
    load().catch((e) => {
      if (!cancelled) setError(message(e));
    });
    return () => {
      cancelled = true;
      controller.abort();
      void job?.destroy();
    };
  }, [preview]);
  useEffect(() => {
    if (!pdf) return;
    let stopped = false;
    let job: import('pdfjs-dist').RenderTask | undefined;
    pdf
      .getPage(page)
      .then(async (p) => {
        if (stopped || !canvas.current) return;
        const target = canvas.current;
        const base = p.getViewport({ scale: 1 });
        const viewport = p.getViewport({ scale: Math.min(1550 / base.width, 2400 / base.height) });
        target.width = Math.ceil(viewport.width);
        target.height = Math.ceil(viewport.height);
        job = p.render({ canvasContext: target.getContext('2d')!, viewport });
        await job.promise;
        if (!stopped) setReady(true);
      })
      .catch((e) => {
        if (!stopped) setError(message(e));
      });
    return () => {
      stopped = true;
      job?.cancel();
    };
  }, [pdf, page]);

  async function send(action: string) {
    if (busy) return;
    setBusy(true);
    setError('');
    const config = action === 'save',
      signing = action === 'sign';
    const body = signing
      ? { hash: data.hash, signature, method: mode, consentGiven: consent, verificationId }
      : config
        ? { hash: data.hash, additional, positions, sequential }
        : { action, hash: data.hash };
    try {
      const r = await fetch(api + (signing || config ? '/sign' : '/workflow'), {
        method: config ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const result = await r.json();
      if (!r.ok) throw new Error(result.error || 'Please refresh and try again.');
      refresh(
        signing
          ? 'Your signature was recorded.'
          : config
            ? 'Signing details saved.'
            : action === 'send_reminder'
              ? 'Reminder sent.'
              : 'Agreement updated.'
      );
    } catch (e) {
      setError(message(e));
      setBusy(false);
    }
  }
  async function requestVerification() {
    if (verificationBusy) return;
    setVerificationBusy(true);
    setError('');
    try {
      const response = await fetch(api + '/sign/verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hash: data.hash }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not send a verification code.');
      setChallengeId(result.data.challengeId);
      setVerificationMessage(
        `Code sent by ${result.data.channel} to ${result.data.destination}.${result.data.devCode ? ` Development code: ${result.data.devCode}` : ''}`
      );
    } catch (e) {
      setError(message(e));
    } finally {
      setVerificationBusy(false);
    }
  }
  async function confirmVerification() {
    if (verificationBusy || !challengeId || verificationCode.length !== 6) return;
    setVerificationBusy(true);
    setError('');
    try {
      const response = await fetch(api + '/sign/verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hash: data.hash, challengeId, code: verificationCode }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'That code could not be verified.');
      setVerificationId(result.data.verificationId);
      setVerificationMessage('Identity verified for this exact agreement version.');
    } catch (e) {
      setError(message(e));
    } finally {
      setVerificationBusy(false);
    }
  }
  function choose(file?: File) {
    clear();
    if (!file) return;
    if (!['image/png', 'image/jpeg'].includes(file.type) || file.size > 2097152 || !file.size) {
      setError('Choose a PNG or JPG up to 2 MB.');
      return;
    }
    const reader = new FileReader(),
      token = upload.current;
    reader.onerror = () => setError('Could not open this image.');
    reader.onload = () => {
      if (upload.current === token) {
        setConsent(false);
        setImage(String(reader.result));
      }
    };
    reader.readAsDataURL(file);
  }
  function place(x: number, y: number) {
    if (placing === null || page >= sheet) return;
    const target = canvas.current!;
    const width = 0.28,
      height = Math.min(0.18, Math.max(0.045, ((width * target.width) / target.height) * 0.34));
    const next = positions.slice();
    next[placing] = {
      page,
      x: Math.max(0, Math.min(x - width / 2, 1 - width)),
      y: Math.max(0, Math.min(y - height / 2, 1 - height)),
      width,
      height,
    };
    setPositions(next);
    setDirty(true);
    setPlacing(null);
  }
  function point(e: React.PointerEvent<HTMLCanvasElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    return [
      ((e.clientX - r.left) * 900) / r.width,
      ((e.clientY - r.top) * 330) / r.height,
    ] as const;
  }
  function pager() {
    return (
      <div className={styles.row}>
        <button
          disabled={!pdf || page <= 1}
          aria-label="Previous page"
          onClick={() => go(page - 1)}
        >
          <ChevronLeft size={17} />
        </button>
        <span>
          Page {page} of {pdf?.numPages ?? '…'}
        </span>
        <button
          disabled={!pdf || page >= pdf.numPages}
          aria-label="Next page"
          onClick={() => go(page + 1)}
        >
          <ChevronRight size={17} />
        </button>
        <button disabled={!pdf} onClick={() => go(page === sheet ? 1 : sheet)}>
          {page === sheet ? 'First page' : 'Signatures'}
        </button>
      </div>
    );
  }
  return (
    <>
      <header className={styles.row}>
        <div>
          <p>
            {data.source} · {workflowLabel(data.status as AgreementWorkflowStatus)}
          </p>
          <h1>{data.title}</h1>
        </div>
        {data.complete ? (
          <div className={styles.row}>
            <a className={styles.primary} href={api + '/pdf'}>
              <Download size={17} /> Download signed PDF
            </a>
            <a className={styles.primary} href={api + '/section-84-certificate'}>
              <FileSignature size={17} /> Export evidence certificate
            </a>
          </div>
        ) : (
          <a href={preview} target="_blank" rel="noreferrer">
            Open PDF in new tab
          </a>
        )}
      </header>
      <div className={styles.layout}>
        <section className={styles.viewer} aria-label="Agreement preview">
          {pager()}
          {!ready && <p role="status">{error ? 'Preview unavailable' : 'Rendering PDF…'}</p>}
          <div className={styles.page} hidden={!ready}>
            <canvas ref={canvas} aria-label={'Agreement page ' + page} />
            {data.fields.map((field, i) =>
              [field, positions[i]].map((pos, j) => {
                if (!pos || pos.page !== page || data.signers[i].signedAt) return null;
                const active = data.canSign && i === mine;
                return (
                  <div
                    key={i + '-' + j}
                    style={box(pos)}
                    className={active ? styles.active : styles.field}
                  >
                    {active && signature ? (
                      mode === 'type' ? (
                        <span
                          style={{
                            fontSize: Math.min(15, 150 / Math.max(1, signature.length)) + 'cqw',
                          }}
                        >
                          {signature}
                        </span>
                      ) : (
                        <img alt="Signature preview" src={image} />
                      )
                    ) : (
                      <small>{active ? 'Sign here' : data.signers[i].role}</small>
                    )}
                  </div>
                );
              })
            )}
            {placing !== null && page < sheet && (
              <button
                className={styles.place}
                aria-label="Place signature here"
                onClick={(e) => {
                  const r = e.currentTarget.getBoundingClientRect();
                  place(
                    e.detail ? (e.clientX - r.left) / r.width : 0.5,
                    e.detail ? (e.clientY - r.top) / r.height : 0.5
                  );
                }}
              />
            )}
          </div>
          {ready && pager()}
        </section>
        <aside className={styles.panel}>
          <div className={styles.row}>
            <h2>Signatures</h2>
            <strong>
              {filled} of {data.signers.length}
            </strong>
          </div>
          <p>{data.sequential ? 'In signing order' : 'Any signing order'}</p>
          {data.signers.map((s, i) => (
            <div className={styles.person} key={i}>
              <div>
                <strong>
                  {s.name || s.role}
                  {s.mine ? ' · You' : ''}
                </strong>
                <p>{s.role}</p>
              </div>
              <div>
                {s.signedAt ? (
                  <>
                    <Check size={15} /> Signed
                    <p>{new Date(s.signedAt).toLocaleDateString('en-GB')}</p>
                  </>
                ) : s.invited ? (
                  'Invited'
                ) : (
                  'Waiting'
                )}
              </div>
            </div>
          ))}
          {data.canConfigure && (
            <details open={dirty || undefined}>
              <summary>Signers and placement</summary>
              <div className={styles.stack}>
                <label>
                  <input
                    type="checkbox"
                    checked={sequential}
                    onChange={(e) => {
                      setSequential(e.target.checked);
                      setDirty(true);
                    }}
                  />{' '}
                  Invite in order
                </label>
                {additional.map((p, i) => (
                  <div className={styles.stack} key={i}>
                    <label>
                      Role
                      <input
                        type="text"
                        value={p.role}
                        onChange={(e) => {
                          setAdditional(
                            additional.map((v, n) => (n === i ? { ...v, role: e.target.value } : v))
                          );
                          setDirty(true);
                        }}
                      />
                    </label>
                    <label>
                      PropatiBox account email
                      <input
                        type="email"
                        value={p.email}
                        onChange={(e) => {
                          setAdditional(
                            additional.map((v, n) =>
                              n === i ? { ...v, email: e.target.value } : v
                            )
                          );
                          setDirty(true);
                        }}
                      />
                    </label>
                    <button
                      onClick={() => {
                        setAdditional(additional.filter((_, n) => i !== n));
                        setPositions(positions.filter((_, n) => n !== i + 2));
                        setDirty(true);
                        setPlacing(null);
                      }}
                    >
                      <X size={14} /> Remove signer
                    </button>
                  </div>
                ))}
                {additional.length < 6 && (
                  <button
                    onClick={() => {
                      setAdditional([...additional, { role: 'Guarantor', email: '' }]);
                      setPositions([...positions, null]);
                      setDirty(true);
                    }}
                  >
                    <Plus size={14} /> Add signer
                  </button>
                )}
                <p>
                  Everyone signs the attached signature sheet. To also sign a specific line, select
                  a party and click the line on the PDF.
                </p>
                {data.signers.map((s, i) => (
                  <div key={i} className={styles.row}>
                    <button
                      disabled={dirty && additional.length !== data.signers.length - 2}
                      aria-pressed={placing === i}
                      onClick={() => {
                        if (page >= sheet) go(1);
                        setPlacing(placing === i ? null : i);
                      }}
                    >
                      {placing === i ? 'Cancel placement' : s.name}{' '}
                      {positions[i] ? ' · p. ' + positions[i]?.page : ''}
                    </button>
                    {positions[i] && (
                      <button
                        aria-label="Remove placement"
                        onClick={() => {
                          setPositions(positions.map((p, n) => (i === n ? null : p)));
                          setDirty(true);
                        }}
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>
                ))}
                <button
                  className={styles.primary}
                  disabled={!dirty || busy || !ready}
                  onClick={() => send('save')}
                >
                  Save signing details
                </button>
              </div>
            </details>
          )}
          {data.canSign && (
            <div className={styles.stack}>
              <h2>Add your signature</h2>
              <div className={styles.methods}>
                {modes.map(([key, title, Icon]) => (
                  <button
                    key={key}
                    aria-pressed={mode === key}
                    onClick={() => {
                      clear();
                      setMode(key);
                      go(sheet);
                    }}
                  >
                    <Icon size={17} />
                    {title}
                  </button>
                ))}
              </div>
              {mode === 'type' ? (
                <label>
                  Full name
                  <input
                    autoComplete="off"
                    type="text"
                    value={name}
                    maxLength={160}
                    onChange={(e) => {
                      setName(e.target.value);
                      setConsent(false);
                    }}
                  />
                  {!valid && <p>Enter {self.name} as shown above.</p>}
                </label>
              ) : mode === 'upload' ? (
                <label>
                  Signature image · PNG or JPG, up to 2 MB
                  <input
                    type="file"
                    accept="image/jpeg,image/png"
                    onChange={(e) => choose(e.target.files?.[0])}
                  />
                </label>
              ) : (
                <>
                  <canvas
                    className={styles.pad}
                    aria-label="Draw signature"
                    width={900}
                    height={330}
                    ref={pad}
                    onPointerDown={(e) => {
                      if (pen.current !== null || e.button !== 0) return;
                      pen.current = e.pointerId;
                      e.currentTarget.setPointerCapture(e.pointerId);
                      setConsent(false);
                      const ctx = e.currentTarget.getContext('2d')!;
                      ctx.beginPath();
                      ctx.lineWidth = 6;
                      ctx.lineCap = 'round';
                      ctx.strokeStyle = '#18386c';
                      ctx.moveTo(...point(e));
                    }}
                    onPointerMove={(e) => {
                      if (pen.current === e.pointerId) {
                        const ctx = e.currentTarget.getContext('2d')!;
                        ctx.lineTo(...point(e));
                        ctx.stroke();
                      }
                    }}
                    onLostPointerCapture={(e) => {
                      pen.current = null;
                      setImage(e.currentTarget.toDataURL());
                      setConsent(false);
                    }}
                  />
                  <button onClick={clear}>Clear drawing</button>
                </>
              )}
              {page !== sheet ? (
                <button className={styles.primary} onClick={() => go(sheet)}>
                  <FileSignature size={16} /> Preview on signature line
                </button>
              ) : (
                <>
                  <label className={styles.check}>
                    <input
                      type="checkbox"
                      checked={consent}
                      onChange={(e) => setConsent(e.target.checked)}
                    />
                    {consentText}
                  </label>
                  {data.verificationRequired && !verificationId && (
                    <div className={styles.stack}>
                      <button
                        type="button"
                        className={styles.primary}
                        disabled={verificationBusy || !consent || !valid || !ready}
                        onClick={() => void requestVerification()}
                      >
                        {verificationBusy ? 'Sending…' : challengeId ? 'Resend verification code' : 'Verify identity to sign'}
                      </button>
                      {challengeId && (
                        <>
                          <label>
                            One-time verification code
                            <input
                              inputMode="numeric"
                              autoComplete="one-time-code"
                              maxLength={6}
                              value={verificationCode}
                              onChange={(event) => setVerificationCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                            />
                          </label>
                          <button
                            type="button"
                            className={styles.primary}
                            disabled={verificationBusy || verificationCode.length !== 6}
                            onClick={() => void confirmVerification()}
                          >
                            {verificationBusy ? 'Checking…' : 'Confirm code'}
                          </button>
                        </>
                      )}
                      {verificationMessage && <p role="status">{verificationMessage}</p>}
                    </div>
                  )}
                  {verificationId && <p role="status">{verificationMessage}</p>}
                  <button
                    className={styles.primary}
                    disabled={!consent || !valid || !ready || busy || !verificationId}
                    onClick={() => send('sign')}
                  >
                    <PenLine size={16} />
                    {busy ? 'Signing…' : 'Sign agreement'}
                  </button>
                </>
              )}
            </div>
          )}
          {data.actions.map((a) => (
            <button
              key={a}
              className={styles.primary}
              disabled={busy || dirty || !ready}
              onClick={() => send(a)}
            >
              {busy ? 'Saving…' : labels[a]}
            </button>
          ))}
          {!data.actions.length && !data.canSign && !data.complete && (
            <p>
              {self?.signedAt ? 'Your signature is recorded. ' : ''}Waiting for the next party to
              act.
            </p>
          )}
          {error && (
            <p role="alert" className={styles.error}>
              {error}
            </p>
          )}
        </aside>
      </div>
    </>
  );
}
