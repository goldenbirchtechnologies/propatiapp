'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { MessageSquare } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';

export function ContactOwner({
  agentId,
  ownerId,
  ownerName,
  listingId,
  propertyId,
  disabledReason,
}: {
  agentId: string;
  ownerId: string | null;
  ownerName?: string | null;
  listingId?: string | null;
  propertyId?: string | null;
  disabledReason?: string;
}) {
  const copyText = useTranslations();

  const router = useRouter();
  const { toast } = useToast();
  const [sending, setSending] = useState(false);

  if (disabledReason || !ownerId) {
    return (
      <div className="text-xs text-zinc-500">
        <Button variant="outline" size="sm" disabled title={disabledReason ?? 'Owner contact is unavailable'}>
          <MessageSquare className="mr-2 h-4 w-4" /> {copyText('operations.contactOwner')}
        </Button>
        <p className="mt-1 text-[11px]">{disabledReason ?? 'Owner contact is unavailable'}</p>
      </div>
    );
  }

  const start = async () => {
    setSending(true);
    try {
      const response = await fetch('/api/conversations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          participants: [
            { userId: agentId, role: 'agent' },
            { userId: ownerId, role: 'landlord' },
          ],
          subject: ownerName ? `Property management — ${ownerName}` : 'Property management',
          listingId: listingId || undefined,
          propertyId: propertyId || undefined,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'Could not start the conversation');
      toast({ title: 'Conversation opened' });
      router.push('/dashboard/agent/messages');
    } catch (error) {
      toast({ title: error instanceof Error ? error.message : 'Could not start the conversation', variant: 'destructive' });
    } finally {
      setSending(false);
    }
  };

  return (
    <Button size="sm" onClick={start} disabled={sending}>
      <MessageSquare className="mr-2 h-4 w-4" /> {sending ? copyText('workflow.opening') : copyText('operations.contactOwner')}
    </Button>
  );
}
