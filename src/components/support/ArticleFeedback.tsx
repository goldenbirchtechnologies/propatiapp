'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';

export default function ArticleFeedback({ slug }: { slug: string }) {
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const send = async (helpful: boolean) => {
    setBusy(true);
    try { await fetch(`/api/support/articles/${slug}/feedback`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ helpful }) }); } finally { setBusy(false); setSent(true); }
  };
  if (sent) return <p className="text-sm font-medium text-primary">Thanks for the feedback.</p>;
  return <div className="flex flex-wrap items-center gap-3"><span className="text-sm text-muted-foreground">Was this article helpful?</span><Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => send(true)}>Yes</Button><Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => send(false)}>Not yet</Button></div>;
}
