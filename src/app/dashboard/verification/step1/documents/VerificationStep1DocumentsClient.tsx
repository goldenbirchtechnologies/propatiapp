'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { SuccessCheck } from '@/components/ui/success-check';
import { UploadProgress, useDocumentUpload } from '@/components/verification/document-upload';
import { Badge } from '@/components/ui/badge';
import {
  Upload,
  Loader2,
  AlertCircle,
  ShieldCheck,
} from 'lucide-react';
import Link from 'next/link';
import { toast } from 'sonner';

type DocumentType = 'ownership' | 'photos' | 'utility';

type Props = {
  listingId: string;
  verificationId: string | null;
  documents: Array<{
    id: string;
    documentType: string;
    url: string;
    fileName: string | null;
    uploadedAt: Date;
  }>;
  currentStatus: string | null;
  overallStatus: string | null;
};

const REQUIRED_PROPERTY_DOCS: DocumentType[] = ['ownership', 'photos', 'utility'];

const docLabels: Record<DocumentType, string> = {
  ownership: 'Certificate of Occupancy / Deed of Assignment',
  photos: 'Property Photos',
  utility: 'Utility Bill / Tax Receipt',
};

function Step1DocumentsClient(props: Props) {
  const copyText = useTranslations();

  const [uploading, setUploading] = useState<DocumentType | null>(null);
  const { fraction, uploadDocument } = useDocumentUpload();
  const [documents, setDocuments] = useState(props.documents);

  const counts = documents.reduce<Record<string, number>>((acc, doc) => {
    acc[doc.documentType] = (acc[doc.documentType] || 0) + 1;
    return acc;
  }, {});

  const progress = Math.min(
    100,
    Math.round(
      (REQUIRED_PROPERTY_DOCS.filter((type) => (counts[type] || 0) > 0).length /
        REQUIRED_PROPERTY_DOCS.length) *
        100
    )
  );

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>, type: DocumentType) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(type);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('documentType', type);
      formData.append('listingId', props.listingId);

      const document = await uploadDocument<{
        id: string; type: DocumentType; url: string; fileName: string | null; uploadedAt: string;
      }>('/api/verification/upload-document', formData);
      setDocuments((prev) => [
        {
          id: document.id,
          documentType: document.type,
          url: document.url,
          fileName: document.fileName,
          uploadedAt: new Date(document.uploadedAt),
        },
        ...prev,
      ]);
      toast.success(`${docLabels[type]} uploaded`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(null);
      e.target.value = '';
    }
  };

  const submitLayer1 = async () => {
    if (!props.verificationId) {
      toast.error('Verification record not ready yet');
      return;
    }
    try {
      const res = await fetch('/api/verification/layer1', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ listingId: props.listingId, docUrl: documents[0]?.url || '' }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Submission failed');
      }

      toast.success('Layer 1 submitted for review');
      setTimeout(() => {
        window.location.href = `/dashboard/verification/submitted?listingId=${props.listingId}&layer=1`;
      }, 800);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Submission failed');
    }
  };

  const isReadOnly = props.currentStatus === 'pending' && props.overallStatus !== 'not_started' && props.overallStatus !== 'rejected';

  return (
    <div className="space-y-6">
      <div className="glass-card">
        <div className="px-6 py-5 border-b border-zinc-200 dark:border-white/[0.08] flex flex-row items-center justify-between">
          <div>
            <h3 className="text-lg font-semibold text-zinc-900 dark:text-white">Progress</h3>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 dark:text-zinc-400 mt-1">
              {REQUIRED_PROPERTY_DOCS.length} document categories required
            </p>
          </div>
          <span className="text-2xl font-bold">{progress}%</span>
        </div>
        <div className="p-6">
          <Progress value={progress} aria-label={copyText('workflow.progress')} className="h-3" />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {REQUIRED_PROPERTY_DOCS.map((type) => {
          const hasDoc = (counts[type] || 0) > 0;
          return (
            <div  key={type} className={"glass-card " + (hasDoc ? 'border-success/30' : 'border-dashed')}>
              <div className="px-6 py-5 border-b border-zinc-200 dark:border-white/[0.08] flex flex-row items-center justify-between space-y-0 pb-2">
                <div className="flex items-center gap-2">
                  {hasDoc ? (
                    <SuccessCheck className="h-5 w-5 text-[#006c49]" />
                  ) : (
                    <AlertCircle className="h-5 w-5 text-zinc-600 dark:text-zinc-400 dark:text-zinc-400" />
                  )}
                  <h3 className="text-lg font-semibold text-zinc-900 dark:text-white text-base">{docLabels[type]}</h3>
                </div>
                <Badge variant={hasDoc ? 'default' : 'outline'}>{hasDoc ? copyText('workspace.uploaded') : copyText('workspace.required')}</Badge>
              </div>
              <div className="p-6">
                <p className="text-sm text-zinc-600 dark:text-zinc-400 dark:text-zinc-400 mb-3">
                  {hasDoc ? 'Document uploaded and ready for review' : 'Please upload this document to continue'}
                </p>
                {!isReadOnly && (
                  <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground cursor-pointer hover:opacity-90 transition-opacity focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2">
                    <Upload className="h-4 w-4" />
                    <span className="text-sm font-medium">{copyText('onboarding.upload')}</span>
                    <input
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg"
                      className="sr-only"
                      aria-label={copyText('onboarding.upload') + ' ' + docLabels[type]}
                      disabled={uploading !== null}
                      onChange={(e) => handleUpload(e, type)}
                    />
                  </label>
                )}
                {uploading === type && <UploadProgress fraction={fraction} />}
              </div>
            </div>
          );
        })}
      </div>

      <div className="glass-card border-primary/20 bg-primary/5">
        <div className="p-6 flex items-start gap-4">
          <ShieldCheck className="h-6 w-6 text-[#006c49] shrink-0 mt-0.5" />
          <div className="flex-1">
            <h3 className="font-semibold text-zinc-900 dark:text-white">Identity is verified with Dojah</h3>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              Do not upload a government ID here. The secure Dojah widget collects and checks identity evidence in Layer 2.
            </p>
            <Link
              href={`/dashboard/verification/step2/identity?listingId=${encodeURIComponent(props.listingId)}`}
              className="mt-3 inline-flex text-sm font-medium text-[#006c49] underline underline-offset-4"
            >
              Open Dojah identity verification
            </Link>
          </div>
        </div>
      </div>

      <div className="flex justify-between items-center pt-4 border-t">
        <p className="text-sm text-zinc-600 dark:text-zinc-400 dark:text-zinc-400">
          {currentStatusLabel(props.currentStatus)}
        </p>
        <Button
          onClick={submitLayer1}
          disabled={
            uploading !== null ||
            !REQUIRED_PROPERTY_DOCS.every((type) => (counts[type] || 0) > 0)
          }
          className="min-w-[160px]"
        >
          {uploading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
          {copyText('workspace.submitForReview')}
        </Button>
      </div>
    </div>
  );
}

function currentStatusLabel(status: string | null) {
  if (!status) return 'Not submitted yet';
  return status.charAt(0).toUpperCase() + status.slice(1);
}

export default Step1DocumentsClient;
