'use client';

import axios from 'axios';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Progress } from '@/components/ui/progress';

type UploadResponse<T> = { success: true; document: T } | { success: false; error?: string };

export function useDocumentUpload() {
  const [fraction, setFraction] = useState<number>();

  async function uploadDocument<T>(url: string, body: FormData) {
    setFraction(undefined);
    const { data, status } = await axios.post<UploadResponse<T>>(url, body, {
      onUploadProgress: ({ progress }) => setFraction(progress),
      validateStatus: () => true,
    });
    if (!data?.success) throw new Error(data?.error || 'Upload failed');
    if (status < 200 || status >= 300 || !data.document) throw new Error('Upload failed');
    return data.document;
  }

  return { fraction, uploadDocument };
}

export function UploadProgress({ fraction }: { fraction?: number }) {
  const t = useTranslations();
  // A completed request body still needs to be accepted and saved by the server.
  const processing = fraction === 1;
  const percent = fraction === undefined || processing ? null : Math.floor(fraction * 100);
  const label = processing ? t('common.processing') : t('workspace.uploading');

  return (
    <div className="mt-3 space-y-1.5">
      <div className="flex justify-between text-xs font-medium tabular-nums">
        <span role="status">{label}</span>
        {percent !== null && <span aria-hidden="true">{percent}%</span>}
      </div>
      <Progress value={percent} aria-label={label} />
    </div>
  );
}
