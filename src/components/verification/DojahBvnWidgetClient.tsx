'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { DCallout, DCheckboxRow } from '@/components/onboarding/dossier/primitives';
import { ShieldCheck } from 'lucide-react';

type WidgetType = 'verification' | 'identification' | 'liveness' | 'custom';

type Props = {
  triggerLabel?: string;
  onComplete?: (result: { success: boolean; error?: string }) => void;
};

type ConnectConstructor = new (options: Record<string, unknown>) => {
  setup: () => void;
  open: () => void;
};

export default function DojahBvnWidgetClient({ triggerLabel = 'Verify BVN with Dojah', onComplete }: Props) {
  const [status, setStatus] = useState<'idle' | 'launching' | 'open' | 'waiting' | 'completed' | 'failed'>('idle');
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scriptReady, setScriptReady] = useState(false);
  const connectRef = useRef<{ setup: () => void; open: () => void } | null>(null);
  const statusRef = useRef(status);
  const referenceRef = useRef<string | null>(null);
  const appId = process.env.NEXT_PUBLIC_DOJAH_APP_ID;
  const publicKey = process.env.NEXT_PUBLIC_DOJAH_PUBLIC_KEY;

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    const w = window as unknown as Record<string, unknown>;
    if (w.Connect || w.Dojah) {
      setScriptReady(true);
      return;
    }
    const selector = 'script[src="https://widget.dojah.io/widget.js"]';
    const existing = document.querySelector(selector) as HTMLScriptElement | null;
    if (existing) {
      const onLoad = () => setScriptReady(true);
      if ((existing as HTMLScriptElement & { _dojahLoaded?: boolean })._dojahLoaded) onLoad();
      existing.addEventListener('load', onLoad);
      return () => existing.removeEventListener('load', onLoad);
    }
    const script = document.createElement('script');
    script.src = 'https://widget.dojah.io/widget.js';
    script.async = true;
    script.addEventListener('load', () => {
      (script as HTMLScriptElement & { _dojahLoaded?: boolean })._dojahLoaded = true;
      setScriptReady(true);
    });
    script.addEventListener('error', () => setError('Failed to load Dojah widget — check network/CSP.'));
    document.body.appendChild(script);
  }, []);

  async function waitForWebhookResult() {
    setStatus('waiting');
    for (let attempt = 0; attempt < 20; attempt += 1) {
      await new Promise((resolve) => window.setTimeout(resolve, 1500));
      const response = await fetch('/api/verification/dojah/bvn/status', { cache: 'no-store' });
      const payload = (await response.json().catch(() => null)) as {
        data?: { status?: string; failureReason?: string | null };
      } | null;
      const current = payload?.data?.status;
      if (current === 'approved') {
        setStatus('completed');
        onComplete?.({ success: true });
        return;
      }
      if (current === 'rejected') {
        const message = payload?.data?.failureReason || 'Dojah did not approve the BVN verification.';
        setError(message);
        setStatus('failed');
        onComplete?.({ success: false, error: message });
        return;
      }
    }
    const message = 'BVN verification was submitted. Wait a moment, then try the Paystack action again.';
    setError(message);
    setStatus('failed');
    onComplete?.({ success: false, error: message });
  }

  async function launch() {
    if (!consent) {
      setError('Please consent before starting BVN verification.');
      return;
    }
    setError(null);
    setStatus('launching');
    try {
      const response = await fetch('/api/verification/dojah/bvn/initiate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const result = (await response.json().catch(() => null)) as {
        success?: boolean;
        data?: { alreadyVerified?: boolean; referenceId?: string; widgetId?: string; type?: WidgetType };
        message?: string;
        error?: string;
      } | null;
      if (!response.ok || !result?.success) throw new Error(result?.message || result?.error || 'Could not start BVN verification.');
      if (result.data?.alreadyVerified) {
        setStatus('completed');
        onComplete?.({ success: true });
        return;
      }
      if (!result.data?.referenceId || !result.data.widgetId) throw new Error('Dojah BVN widget is not fully configured.');
      referenceRef.current = result.data.referenceId;
      const w = window as unknown as Record<string, unknown>;
      const Connect = (w.Connect || w.Dojah) as ConnectConstructor | undefined;
      if (!Connect || !appId || !publicKey) throw new Error('Dojah widget is not available. Refresh and try again.');
      const instance = new Connect({
        app_id: appId,
        p_key: publicKey,
        type: result.data.type || 'identification',
        reference_id: result.data.referenceId,
        widget_id: result.data.widgetId,
        metadata: { purpose: 'paystack_bvn', reference_id: result.data.referenceId },
        config: { widget_id: result.data.widgetId },
        embed: false,
        onSuccess: () => { void waitForWebhookResult(); },
        onError: (widgetError: Record<string, unknown>) => {
          const message = typeof widgetError?.message === 'string' ? widgetError.message : 'Dojah BVN verification failed.';
          setError(message);
          setStatus('failed');
          onComplete?.({ success: false, error: message });
        },
        onClose: () => {
          if (statusRef.current !== 'waiting' && statusRef.current !== 'completed') setStatus('idle');
        },
      });
      connectRef.current = instance;
      instance.setup();
      instance.open();
      setStatus('open');
    } catch (launchError) {
      const message = launchError instanceof Error ? launchError.message : 'Could not start BVN verification.';
      setError(message);
      setStatus('failed');
      onComplete?.({ success: false, error: message });
    }
  }

  return (
    <div className="space-y-3">
      <DCallout icon={<ShieldCheck className="h-4 w-4" />} title="Standalone BVN verification" tone="neutral">
        PropatiBox does not ask you to type or upload your BVN. Dojah verifies it in its hosted widget;
        the app keeps only the verification proof and uses the number server-side if Paystack requires it.
      </DCallout>
      <DCheckboxRow id="dojah-bvn-consent" checked={consent} onCheckedChange={setConsent}>
        I consent to Dojah verifying my BVN for Paystack account validation.
      </DCheckboxRow>
      {error ? <p className="rounded-lg border border-red-500/20 bg-red-500/10 p-2 text-xs text-red-400">{error}</p> : null}
      {status !== 'open' && status !== 'completed' ? (
        <Button type="button" onClick={launch} disabled={!scriptReady || !consent || status === 'launching' || status === 'waiting'}>
          {status === 'launching' ? 'Launching…' : status === 'waiting' ? 'Waiting for Dojah…' : triggerLabel}
        </Button>
      ) : null}
      {status === 'open' ? <p className="rounded-lg border border-border bg-muted p-3 text-xs text-muted-foreground">Complete BVN verification in the Dojah popup.</p> : null}
      {status === 'completed' ? <p className="rounded-lg border border-primary/20 bg-primary/10 p-3 text-xs text-primary">BVN verified. You can continue with Paystack.</p> : null}
    </div>
  );
}
