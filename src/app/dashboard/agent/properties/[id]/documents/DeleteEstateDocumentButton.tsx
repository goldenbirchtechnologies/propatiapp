'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Trash2 } from 'lucide-react';
import { toast } from '@/hooks/use-toast';

export function DeleteEstateDocumentButton({
  propertyId,
  documentId,
  documentName,
}: {
  propertyId: string;
  documentId: string;
  documentName: string;
}) {
  const copyText = useTranslations();

  const router = useRouter();
  const [deleting, setDeleting] = useState(false);

  const remove = async () => {
    if (!window.confirm(`Remove “${documentName}” from this property?`)) return;
    setDeleting(true);
    try {
      const response = await fetch(
        `/api/dashboard/agent/properties/${propertyId}/documents`,
        {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ documentId }),
        },
      );
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.error || 'Could not remove the document');
      }
      toast({ title: 'Document removed' });
      router.refresh();
    } catch (error) {
      toast({
        title: 'Could not remove document',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <button
      type="button"
      onClick={remove}
      disabled={deleting}
      className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:underline disabled:opacity-50 dark:text-red-300"
    >
      {deleting ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : (
        <Trash2 className="h-3.5 w-3.5" />
      )}
      {copyText('common.remove')}
    </button>
  );
}
