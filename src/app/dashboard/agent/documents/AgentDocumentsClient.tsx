'use client';

import { useEffect, useState } from 'react';
import { Download, FileText, LockKeyhole, UploadCloud } from 'lucide-react';
import { toast } from '@/hooks/use-toast';

type DocumentRow = { id: string; listingId: string | null; type: string; version: number; name: string; url: string; mimeType: string | null; sizeBytes: string | number | null; createdAt: string; listing: { id: string; title: string; address: string } | null };

export default function AgentDocumentsClient() {
  const [documents, setDocuments] = useState<DocumentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/dashboard/agent/documents');
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to load documents');
      setDocuments(result.documents || []);
    } catch (error) { toast({ title: 'Could not load documents', description: error instanceof Error ? error.message : 'Try again.', variant: 'destructive' }); } finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);

  const upload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const body = new FormData(); body.append('file', file); body.append('type', 'other');
      const response = await fetch('/api/documents', { method: 'POST', body });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Upload failed');
      toast({ title: 'Document uploaded', description: 'Your private document is now available in this workspace.' });
      await load();
    } catch (error) { toast({ title: 'Upload failed', description: error instanceof Error ? error.message : 'Try again.', variant: 'destructive' }); } finally { setUploading(false); event.target.value = ''; }
  };

  return <div className="space-y-8"><header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-400">Property operations</p><h1 className="mt-2 text-3xl font-semibold tracking-tight text-zinc-950 dark:text-white">Property documents</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-600 dark:text-zinc-400">Access only the documents your active assignments permit. Owner-controlled records stay private and are never copied into your account.</p></div><label className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white transition hover:bg-emerald-700 active:scale-[.98]"><UploadCloud className="h-4 w-4" />{uploading ? 'Uploading…' : 'Upload private document'}<input type="file" className="sr-only" accept=".pdf,.png,.jpg,.jpeg" onChange={upload} disabled={uploading} /></label></header><div className="grid gap-4 sm:grid-cols-3"><div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"><p className="text-xs font-medium text-zinc-500">Available records</p><p className="mt-2 text-3xl font-semibold text-zinc-950 dark:text-white">{documents.length}</p></div><div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"><p className="text-xs font-medium text-zinc-500">Assigned property records</p><p className="mt-2 text-3xl font-semibold text-zinc-950 dark:text-white">{documents.filter((document) => document.listingId).length}</p></div><div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-900"><p className="text-xs font-medium text-zinc-500">Privacy</p><p className="mt-2 flex items-center gap-2 text-sm font-semibold text-zinc-950 dark:text-white"><LockKeyhole className="h-4 w-4 text-emerald-600" />Access controlled</p></div></div><section className="overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"><div className="border-b border-zinc-200 px-5 py-4 dark:border-zinc-800"><h2 className="font-semibold text-zinc-950 dark:text-white">Document register</h2></div>{loading ? <div className="p-10 text-center text-sm text-zinc-500">Loading permitted documents…</div> : documents.length === 0 ? <div className="p-10 text-center"><FileText className="mx-auto h-8 w-8 text-zinc-400" /><p className="mt-3 font-medium text-zinc-950 dark:text-white">No documents available</p><p className="mt-1 text-sm text-zinc-500">When an owner grants document access, permitted records will appear here.</p></div> : <div className="divide-y divide-zinc-100 dark:divide-zinc-800">{documents.map((document) => <div key={document.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"><div className="flex min-w-0 items-center gap-3"><div className="rounded-xl bg-emerald-50 p-2.5 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400"><FileText className="h-5 w-5" /></div><div className="min-w-0"><p className="truncate text-sm font-semibold text-zinc-950 dark:text-white">{document.name}</p><p className="mt-1 truncate text-xs text-zinc-500">{document.listing?.title || 'My private document'} · v{document.version} · {new Date(document.createdAt).toLocaleDateString('en-NG')}</p></div></div><a href={document.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-700 hover:underline dark:text-emerald-400"><Download className="h-4 w-4" />Open securely</a></div>)}</div>}</section></div>;
}
