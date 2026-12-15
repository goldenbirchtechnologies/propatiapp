'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, UserMinus } from 'lucide-react';
import { toast } from '@/hooks/use-toast';

export function RevokeTeamMemberButton({
  propertyId,
  assignmentId,
  agentName,
}: {
  propertyId: string;
  assignmentId: string;
  agentName: string;
}) {
  const copyText = useTranslations();

  const router = useRouter();
  const [removing, setRemoving] = useState(false);

  const remove = async () => {
    if (!window.confirm(`Remove ${agentName} from this property team?`)) return;
    setRemoving(true);
    try {
      const response = await fetch(
        `/api/dashboard/agent/properties/${propertyId}/team/${assignmentId}`,
        { method: 'DELETE' },
      );
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.error || 'Could not remove the team member');
      }
      toast({ title: 'Team member removed' });
      router.refresh();
    } catch (error) {
      toast({
        title: 'Could not remove team member',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setRemoving(false);
    }
  };

  return (
    <button
      type="button"
      onClick={remove}
      disabled={removing}
      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-red-200 px-2.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-500/30 dark:text-red-300 dark:hover:bg-red-500/10"
    >
      {removing ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : (
        <UserMinus className="h-3.5 w-3.5" />
      )}
      {copyText('common.remove')}
    </button>
  );
}
