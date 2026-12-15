'use client';

import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';

export function UploadEstateDocument({ propertyId, listingId }: { propertyId: string; listingId: string }) {
  const copyText = useTranslations();

  const router = useRouter();
  const { toast } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const upload = async (file: File) => {
    setUploading(true);
    try {
      const body = new FormData();
      body.append('file', file);
      body.append('type', 'other');
      body.append('listingId', listingId);
      const response = await fetch(`/api/dashboard/agent/properties/${propertyId}/documents`, { method: 'POST', body });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'Upload failed');
      toast({ title: 'Document uploaded' });
      router.refresh();
    } catch (error) {
      toast({ title: error instanceof Error ? error.message : 'Upload failed', variant: 'destructive' });
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void upload(file);
        }}
      />
      <Button size="sm" variant="outline" disabled={uploading} onClick={() => inputRef.current?.click()}>
        <Upload className="mr-2 h-4 w-4" /> {uploading ? copyText('workspace.uploading') : copyText('onboarding.uploadDocument')}
      </Button>
    </>
  );
}
