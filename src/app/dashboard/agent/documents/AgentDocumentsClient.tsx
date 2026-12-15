'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState, useRef } from 'react';
import {
  FolderOpen,
  FileText,
  LockKeyhole,
  UploadCloud,
  Building2,
  ExternalLink,
  Files,
} from 'lucide-react';
import { toast } from '@/hooks/use-toast';

import {
  AgentPageHeader,
  AgentSummary,
  AgentStatCard,
  Blank,
  ClearResults,
  LoadingRows,
  LoadError,
  ops,
  ToolbarSearch,
  ToolbarSelect,
} from '../_lib/operations';

type DocumentRow = {
  id: string;
  listingId: string | null;
  type: string;
  version: number;
  name: string;
  url: string;
  mimeType: string | null;
  sizeBytes: string | number | null;
  createdAt: string;
  listing: { id: string; title: string; address: string } | null;
};

export default function AgentDocumentsClient() {
  const copyText = useTranslations();

  const [documents, setDocuments] = useState<DocumentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);

  const picker = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState('all');
  const [error, setError] = useState('');
  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/dashboard/agent/documents');
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to load documents');
      setDocuments(result.documents || []);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not load documents.');
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    void load();
  }, []);

  const upload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const body = new FormData();
      body.append('file', file);
      body.append('type', 'other');
      const response = await fetch('/api/documents', { method: 'POST', body });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Upload failed');
      toast({
        title: 'Document uploaded',
        description: 'Your private document is now available in this workspace.',
      });
      setQuery('');
      setScope('all');
      await load();
    } catch (error) {
      toast({
        title: 'Upload failed',
        description: error instanceof Error ? error.message : 'Try again.',
        variant: 'destructive',
      });
    } finally {
      setUploading(false);
      event.target.value = '';
    }
  };

  const linked = documents.filter((doc) => doc.listingId);
  const visible = documents.filter((doc) => {
    if (scope !== 'all' && Boolean(doc.listingId) !== (scope === 'property')) return false;
    return [doc.name, doc.listing?.title, doc.listing?.address]
      .join(' ')
      .toLowerCase()
      .includes(query.trim().toLowerCase());
  });
  const count = (n: number) => (loading || error ? '—' : n);
  return (
    <div className={ops.page}>
      <AgentPageHeader
        title={copyText('navigation.documents')}
        description="Your private uploads and the files owners share with you."
        actions={
          <>
            <input
              hidden
              ref={picker}
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp"
              onChange={upload}
              disabled={uploading}
            />
            <button
              className={ops.primary}
              disabled={uploading || loading}
              onClick={() => picker.current?.click()}
            >
              <UploadCloud />
              {uploading ? copyText('workspace.uploading') : 'Upload private file'}
            </button>
          </>
        }
      />
      <AgentSummary label="Document summary">
        <AgentStatCard label="All files" value={count(documents.length)} icon={<Files />} />
        <AgentStatCard
          label="Private files"
          value={count(documents.length - linked.length)}
          icon={<LockKeyhole />}
        />
        <AgentStatCard label="Property files" value={count(linked.length)} icon={<FolderOpen />} />
        <AgentStatCard
          label="Properties with files"
          value={count(new Set(linked.map((doc) => doc.listingId)).size)}
          icon={<Building2 />}
        />
      </AgentSummary>
      <section className={ops.panel} aria-label="Document library">
        {loading ? (
          <LoadingRows />
        ) : error ? (
          <LoadError message={error} retry={load} />
        ) : !documents.length ? (
          <Blank title="No files yet" icon={FolderOpen}>
            Upload a private PDF or image. Files shared through an active assignment will also
            appear here.
          </Blank>
        ) : (
          <>
            <div className={ops.tools}>
              <ToolbarSearch
                value={query}
                onChange={setQuery}
                placeholder="Search files or properties"
              />
              <ToolbarSelect
                ariaLabel="File access"
                value={scope}
                onChange={setScope}
                options={[
                  { value: 'all', label: 'All files' },
                  { value: 'private', label: 'Private files' },
                  { value: 'property', label: 'Property files' },
                ]}
              />
            </div>
            {!visible.length ? (
              <ClearResults
                reset={() => {
                  setScope('all');
                  setQuery('');
                }}
              />
            ) : (
              visible.map((doc) => {
                const pdf = doc.mimeType === 'application/pdf' || /\.pdf$/i.test(doc.name);
                return (
                  <article className={ops.row} key={doc.id}>
                    <div className="flex items-start gap-3">
                      <span
                        className={
                          pdf
                            ? 'shrink-0 rounded-lg bg-rose-50 p-2.5 text-rose-700 dark:bg-rose-400/10 dark:text-rose-300'
                            : ops.badge
                        }
                      >
                        <FileText size={20} />
                      </span>
                      <div>
                        <h3>{doc.name}</h3>
                        <p>
                          {doc.listing?.title || (doc.listingId ? 'Property file' : 'Private file')}{' '}
                          · Version {doc.version} ·{' '}
                          {new Date(doc.createdAt).toLocaleDateString('en-NG', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </p>
                      </div>
                    </div>
                    <a
                      href={doc.url}
                      target="_blank"
                      rel="noreferrer"
                      className={ops.secondary}
                      aria-label={'Open ' + doc.name + ' in a new tab'}
                    >
                      Open file <ExternalLink />
                    </a>
                  </article>
                );
              })
            )}
            <div className={ops.footer}>
              <span>
                {visible.length} of {documents.length} files
              </span>
              <span className="inline-flex items-center gap-2">
                <LockKeyhole size={14} /> Private uploads are separate from property files.
              </span>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
