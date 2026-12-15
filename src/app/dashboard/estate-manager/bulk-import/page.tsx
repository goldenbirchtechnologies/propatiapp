'use client';

import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Building2, DoorOpen, FileSpreadsheet, Download, UploadCloud, Check } from 'lucide-react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ESTATE_MANAGER_NAVIGATION } from '@/lib/navigation';
import { useActiveOrganizationId } from '@/contexts/ActiveOrganizationContext';
import { fieldClass, primaryButtonClass, secondaryButtonClass } from '@/components/estate-portfolio/primitives';

type Kind = 'buildings' | 'units';
type RowError = { row: number; messages: string[] };
const fields: Record<Kind, { key: string; label: string; required?: boolean }[]> = {
  buildings: [{ key: 'name', label: 'Building name', required: true }, { key: 'category', label: 'Property type' }, { key: 'streetAddress', label: 'Street address' }, { key: 'city', label: 'City' }, { key: 'state', label: 'State' }, { key: 'floors', label: 'Floors' }, { key: 'expectedUnits', label: 'Expected units' }],
  units: [{ key: 'buildingReference', label: 'Building reference', required: true }, { key: 'unitNumber', label: 'Unit number', required: true }, { key: 'type', label: 'Unit type' }, { key: 'floor', label: 'Floor' }, { key: 'bedrooms', label: 'Bedrooms' }, { key: 'bathrooms', label: 'Bathrooms' }, { key: 'rent', label: 'Rent' }],
};
function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a'); link.href = url; link.download = name; link.click(); URL.revokeObjectURL(url);
}
function csv(value: string) { return `"${value.replace(/"/g, '""')}"`; }

export default function EstateManagerBulkImportPage() {
  const copyText = useTranslations();

  const { orgId, loading } = useActiveOrganizationId();
  const params = useSearchParams();
  const [kind, setKind] = useState<Kind>(params.get('type') === 'units' ? 'units' : 'buildings');
  const [dragging, setDragging] = useState(false);
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<string[][]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [fileName, setFileName] = useState('');
  const [errors, setErrors] = useState<RowError[]>([]);
  const [reviewed, setReviewed] = useState(false);
  const [reviewId, setReviewId] = useState('');
  const [created, setCreated] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const step = created !== null ? 4 : reviewed ? 3 : headers.length ? 2 : 1;
  const mappedRows = useMemo(() => rows.map((row) => Object.fromEntries(fields[kind].map(({ key }) => [key, mapping[key] === undefined || mapping[key] === '' ? '' : row[Number(mapping[key])] || '']))), [rows, mapping, kind]);
  function reset() { setHeaders([]); setRows([]); setMapping({}); setFileName(''); setErrors([]); setReviewed(false); setReviewId(''); setCreated(null); setError(''); }
  async function upload(file?: File) {
    if (!file || !orgId) return;
    reset(); setBusy(true);
    try {
      const data = new FormData(); data.set('file', file);
      const response = await fetch(`/api/orgs/${orgId}/property-import/parse`, { method: 'POST', body: data });
      const result = await response.json(); if (!response.ok) throw new Error(result.error);
      setHeaders(result.headers); setRows(result.rows); setFileName(file.name);
      const initial: Record<string, string> = {};
      for (const field of fields[kind]) {
        const index = result.headers.findIndex((header: string) => header.toLowerCase().replace(/[^a-z0-9]/g, '') === field.key.toLowerCase());
        if (index >= 0) initial[field.key] = String(index);
      }
      setMapping(initial);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not read file.'); } finally { setBusy(false); }
  }
  async function submit(commit: boolean) {
    if (!orgId) return;
    setBusy(true); setError('');
    try {
      const response = await fetch(`/api/orgs/${orgId}/property-import`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind, rows: mappedRows, commit, fileName, reviewId }) });
      const result = await response.json(); if (!response.ok) throw new Error(result.error);
      setErrors(result.errors); setReviewed(result.valid); if (!commit) setReviewId(result.reviewId || '');
      if (commit && result.valid) setCreated(result.created);
    } catch (e) { setError(e instanceof Error ? e.message : 'Import failed.'); setReviewed(false); } finally { setBusy(false); }
  }
  const missing = fields[kind].some((field) => field.required && (mapping[field.key] === undefined || mapping[field.key] === ''));
  return <DashboardShell navigation={ESTATE_MANAGER_NAVIGATION} userRole="estate_manager" userName="Manager">
    <main className="em-import space-y-5">
      <header className="em-heading">
        <div><h1>{copyText('navigation.bulkImport')}</h1><p>Add buildings or units from a spreadsheet.</p></div>
        <ol className="em-steps">
          {['Upload', 'Review', 'Import'].map((label, i) => (
            <li key={label} aria-current={step === i+1 ? 'step' : undefined} data-done={step > i+1}>
              <span>{step > i+1 ? <Check size={14} /> : i+1}</span>{label}
            </li>
          ))}
        </ol>
      </header>
      {!orgId && !loading ? <p role="alert" className="text-sm">Select an organisation to import records.</p> : <>
        {created === null && <div className="em-upload">
          <section>
            <h2>What are you importing?</h2>
            <div className="my-5 grid grid-cols-2 gap-3">
              {(['buildings', 'units'] as const).map(type =>
                <button type="button" key={type} aria-pressed={kind === type} disabled={busy} onClick={() => {
                  if (kind !== type) { reset(); setKind(type); }
                }}>
                  {type === 'buildings' ? <Building2 size={19} /> : <DoorOpen size={19} />}
                  {type === 'buildings' ? copyText('navigation.buildings') : copyText('common.units')}
                  {kind === type && <Check size={16} className="ml-auto" />}
                </button>)}
            </div>
            <label className="em-drop" data-dragging={dragging}
              onDragOver={e => { e.preventDefault(); if (!busy && orgId) setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={e => { e.preventDefault(); setDragging(false); if (!busy) void upload(e.dataTransfer.files[0]); }}>
              <UploadCloud size={36} strokeWidth={1.5} />
              <strong>{busy ? copyText('operations.processing') : fileName || 'Drop your spreadsheet here'}</strong>
              <span>CSV or XLSX · Up to 2 MB and 500 rows</span>
              <span className={primaryButtonClass}>{fileName ? 'Replace file' : 'Choose a file'}</span>
              <input className="sr-only" aria-label="Choose a file" type="file" accept=".csv,.xlsx" disabled={busy || !orgId} onChange={e => { void upload(e.target.files?.[0]); e.target.value = ''; }} />
            </label>
          </section>
          <aside>
            <FileSpreadsheet size={26} className="text-primary" />
            <h2 className="mt-4">Prepare your file</h2>
            <p>{kind === 'units' ? 'Include a unit number and the building reference from the Buildings tab for each row.' : 'Use one row per building. Each building needs a name.'}</p>
            <button type="button" className={secondaryButtonClass} onClick={() => download(`${kind}-template.csv`, `${fields[kind].map(f => f.key).join(',')}\n`)}><Download size={16} /> Download template</button>
            <h3>Template columns</h3>
            <div className="flex flex-wrap gap-1.5">{fields[kind].map(f => <span key={f.key}>{f.label}{f.required && ' *'}</span>)}</div>
            <p>* Required</p>
          </aside>
        </div>}
        {error && <p role="alert" className="rounded border border-red-500/30 bg-red-500/5 p-3 text-sm text-red-700">{error}</p>}
        {created !== null ? <section className="rounded-lg border border-border bg-card p-5"><h2 className="font-semibold">Import complete</h2><p className="mt-2 text-sm">{created} {kind} added.</p><button className={`${secondaryButtonClass} mt-4`} onClick={reset}>Import another file</button></section> : headers.length > 0 && <>
          <section className="space-y-4 rounded-lg border border-border bg-card p-5"><h2 className="font-semibold">Map columns</h2><p className="text-sm text-muted-foreground">{fileName} · {rows.length} rows</p><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{fields[kind].map((field) => <label key={field.key} className="text-sm font-medium">{field.label}{field.required ? ' *' : ''}<select disabled={busy} className={`${fieldClass} mt-1`} value={mapping[field.key] ?? ''} onChange={(e) => { setMapping({ ...mapping, [field.key]: e.target.value }); setReviewed(false); setErrors([]); }}><option value="">Not mapped</option>{headers.map((header, index) => <option key={index} value={String(index)}>{header}</option>)}</select></label>)}</div></section>
          <section className="rounded-lg border border-border bg-card"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-5"><div><h2 className="font-semibold">Preview and validation</h2><p className="mt-1 text-sm text-muted-foreground">Review the rows and validation results before importing.</p></div><button className={secondaryButtonClass} disabled={busy || missing} onClick={() => void submit(false)}>Validate file</button></div><div className="max-h-[32rem] overflow-auto"><table className="w-full min-w-max text-left text-sm"><thead className="bg-muted/50"><tr><th className="p-3">Row</th>{fields[kind].map((f) => <th key={f.key} className="p-3">{f.label}</th>)}<th className="p-3">Validation</th></tr></thead><tbody>{mappedRows.map((row, i) => <tr key={i} className="border-t border-border"><td className="p-3">{i + 2}</td>{fields[kind].map((f) => <td key={f.key} className="p-3">{row[f.key] || '—'}</td>)}<td className={`max-w-xs p-3 ${errors[i]?.messages.length ? 'text-destructive' : reviewed ? 'text-primary' : ''}`}>{errors[i]?.messages.join(' ') || (reviewed || errors.length ? 'Valid' : 'Not checked')}</td></tr>)}</tbody></table></div></section>
          {errors.some((e) => e.messages.length > 0) && <div role="alert" className="text-sm text-red-700">{errors.filter((e) => e.messages.length).length} rows need correction. <button className="underline" onClick={() => download('import-errors.csv', `row,errors\n${errors.filter((e) => e.messages.length).map((e) => `${e.row},${csv(e.messages.join(' '))}`).join('\n')}\n`)}>Download error report</button></div>}
          <div className="flex flex-wrap items-center justify-end gap-3"><span className="text-sm text-muted-foreground">{reviewed ? 'Validation passed. Review the preview before importing.' : 'Validate the file to continue.'}</span><button disabled={!reviewed || busy} onClick={() => void submit(true)} className={primaryButtonClass}>{busy ? 'Working...' : `Import ${rows.length} ${kind}`}</button></div>
        </>}
      </>}
    </main>
  </DashboardShell>;
}
