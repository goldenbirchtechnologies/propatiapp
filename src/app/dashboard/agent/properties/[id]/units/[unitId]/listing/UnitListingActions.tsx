'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ExternalLink, Pause, Plus, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';

export function UnitListingActions({
  propertyId,
  unitId,
  listingId,
  listingStatus,
  canCreate,
  canPublish,
  createBlockedReason,
}: {
  propertyId: string;
  unitId: string;
  listingId: string | null;
  listingStatus: string | null;
  canCreate: boolean;
  canPublish: boolean;
  createBlockedReason?: string;
}) {
  const copyText = useTranslations();

  const router = useRouter();
  const { toast } = useToast();
  const [busy, setBusy] = useState<string | null>(null);

  const run = async (action: 'create' | 'publish' | 'pause') => {
    setBusy(action);
    try {
      const response = await fetch(`/api/dashboard/agent/properties/${propertyId}/units/${unitId}/listing`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'Could not update the listing');
      toast({ title: action === 'create' ? 'Listing drafted' : action === 'publish' ? 'Listing published' : 'Listing paused' });
      router.refresh();
    } catch (error) {
      toast({ title: error instanceof Error ? error.message : 'Could not update the listing', variant: 'destructive' });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {!listingId && canCreate && (
        <Button specular size="sm" onClick={() => run('create')} disabled={busy !== null || Boolean(createBlockedReason)} title={createBlockedReason}>
          <Plus className="mr-2 h-4 w-4" /> {busy === 'create' ? copyText('common.creating') : copyText('common.createListing')}
        </Button>
      )}
      {!listingId && !canCreate && (
        <p className="text-xs text-zinc-500">Creating listings is not included in your mandate.</p>
      )}
      {listingId && listingStatus !== 'active' && canPublish && (
        <Button specular size="sm" onClick={() => run('publish')} disabled={busy !== null}>
          <Send className="mr-2 h-4 w-4" /> {busy === 'publish' ? 'Publishing…' : copyText('operations.publishListing')}
        </Button>
      )}
      {listingId && listingStatus === 'active' && canPublish && (
        <Button size="sm" variant="outline" onClick={() => run('pause')} disabled={busy !== null}>
          <Pause className="mr-2 h-4 w-4" /> {busy === 'pause' ? 'Pausing…' : 'Pause listing'}
        </Button>
      )}
      {listingId && listingStatus === 'active' && (
        <Link href={`/listings/${listingId}`} target="_blank" className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-200 px-3.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50 dark:border-[#27272a] dark:text-zinc-200 dark:hover:bg-zinc-900">
          View marketplace listing <ExternalLink className="h-3.5 w-3.5" />
        </Link>
      )}
    </div>
  );
}
