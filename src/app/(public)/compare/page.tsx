'use client';

import { useStaticLabel } from '@/i18n/labels';
import { useTranslations, useLocale } from 'next-intl';
import * as React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowDownToLine, ArrowUpRight, Bookmark, CalendarDays, Check, Copy, MoreHorizontal, Plus, Share2, Trash2, X } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { ComparisonGrid } from './comparison-grid';
import { comparisonSections } from './comparison-data';
import { ListingPicker } from './listing-picker';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { SECTION_NAMES, humanise, money, statusLabel, type ComparisonListing, type ComparisonSection } from '@/lib/comparison';
import { compareHref, MAX_COMPARE_LISTINGS, normalizeCompareIds, readCompareIds, writeCompareIds } from '@/lib/compare-selection';

type Modal = 'add' | 'clear' | 'evidence' | 'inspection' | 'export' | 'share' | 'due' | null;
const field = 'h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-white';
function Verify({ status }: { status: ComparisonListing['verification']['status'] }) { const tone = status === 'verified' ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200' : status === 'failed' ? 'bg-rose-50 text-rose-800 dark:bg-rose-950 dark:text-rose-200' : status === 'pending' ? 'bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-200' : 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'; return <span className={`rounded-md px-2 py-1 text-xs font-medium ${tone}`}>{statusLabel(status)}</span>; }
function Fallback() { return <div className="space-y-4 py-8" aria-busy="true"><div className="h-56 animate-pulse rounded-xl bg-zinc-200 dark:bg-zinc-800"/><div className="h-96 animate-pulse rounded-xl bg-zinc-200 dark:bg-zinc-800"/></div>; }
export default function ComparePage() { return <React.Suspense fallback={<Fallback/>}><Workspace/></React.Suspense>; }

function Workspace() {
  const copyText = useTranslations();
  const localLabel = useStaticLabel();
  const locale = useLocale() + '-NG';
  const dateText = (v: string | null | undefined) => v ? new Date(v).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' }) : copyText('common.notProvided');

  const router = useRouter(); const query = useSearchParams(); const raw = query.get('ids') || ''; const token = query.get('share');
  const [ids, setIds] = React.useState<string[]>([]); const [listings, setListings] = React.useState<ComparisonListing[]>([]); const [loading, setLoading] = React.useState(true); const [error, setError] = React.useState('');
  const [modal, setModal] = React.useState<Modal>(null); const [selected, setSelected] = React.useState<ComparisonListing | null>(null);
  const [updatedAt, setUpdatedAt] = React.useState<string | null>(null); const [notice, setNotice] = React.useState(''); const [saved, setSaved] = React.useState(false); const [busy, setBusy] = React.useState(false);
  const [inspectionDate, setInspectionDate] = React.useState(''); const [inspectionTime, setInspectionTime] = React.useState('morning'); const [inspectionType, setInspectionType] = React.useState('in_person'); const [inspectionContact, setInspectionContact] = React.useState(''); const [attendees, setAttendees] = React.useState(1); const [instructions, setInstructions] = React.useState(''); const [unavailable, setUnavailable] = React.useState<string[]>([]); const [booking, setBooking] = React.useState<{ id: string; date: string; timeSlot: string; status: string } | null>(null);
  const [exportIds, setExportIds] = React.useState<string[]>([]); const [exportSections, setExportSections] = React.useState<ComparisonSection[]>([...SECTION_NAMES]); const [exportPhotos, setExportPhotos] = React.useState(true); const [exportDiffs, setExportDiffs] = React.useState(false);
  const [shareExpiry, setShareExpiry] = React.useState(''); const [share, setShare] = React.useState<{ id: string; url: string } | null>(null); const [service, setService] = React.useState('title_search'); const [requestId, setRequestId] = React.useState('');
  const [rescheduling, setRescheduling] = React.useState(false);
  const [priorRequests, setPriorRequests] = React.useState<{ id: string; listingId: string; service: string; status: string; quoteAmount: string | number | null; estimatedDays: number | null; requiredDocuments: string[] | null; responseNote: string | null }[]>([]);
  const [existingShares, setExistingShares] = React.useState<{ id: string; createdAt: string; expiresAt: string | null; revokedAt: string | null }[]>([]);
  const [unavailableIds, setUnavailableIds] = React.useState<string[]>([]);

  const [retry, setRetry] = React.useState(0);
  const idsKey = ids.join(',');
  React.useEffect(() => {
    const controller = new AbortController();
    const next = token ? [] : raw ? normalizeCompareIds(raw.split(',')) : readCompareIds();
    setIds(next);
    setError('');
    setUnavailableIds([]);
    setUpdatedAt(null);
    setShare(null);
    if (!token && !raw && next.length) {
      router.replace(compareHref(next));
      return;
    }
    if (!token && !next.length) {
      setListings([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const params = token ? new URLSearchParams({ share: token }) : new URLSearchParams({ ids: next.join(',') });
    fetch('/api/comparison?' + params, { signal: controller.signal })
      .then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || copyText('discovery.couldNotLoadComparison'));
        if (controller.signal.aborted) return;
        const loaded: ComparisonListing[] = data.listings;
        const unavailable: string[] = data.unavailableIds || [];
        setListings(loaded);
        setUnavailableIds(unavailable);
        setUpdatedAt(data.updatedAt);
        if (token) setIds([...loaded.map(l => l.id), ...unavailable]);
        else writeCompareIds(next);
      })
      .catch(reason => {
        if (!controller.signal.aborted) {
          setListings([]);
          setError(reason.message || copyText('discovery.couldNotLoadComparison'));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [raw, token, router, retry]);

  React.useEffect(() => {
    try {
      setSaved(!!idsKey && localStorage.getItem('propatibox:saved-comparison') === idsKey);
    } catch {
      setSaved(false);
    }
  }, [idsKey]);

  function saveComparison() {
    try {
      localStorage.setItem('propatibox:saved-comparison', idsKey);
      setSaved(true);
    } catch {
      setNotice(copyText('listingActions.allowBrowserStorageToSaveThisComparison'));
    }
  }

  React.useEffect(() => { if (modal !== 'inspection' || !selected || !inspectionDate) return; fetch(`/api/inspection-bookings?listingId=${encodeURIComponent(selected.id)}&date=${inspectionDate}`).then(r => r.ok ? r.json() : Promise.reject()).then(d => setUnavailable(d.unavailableSlots || [])).catch(() => setUnavailable([])); }, [modal, selected, inspectionDate]);
  React.useEffect(() => { if (modal !== 'due') return; fetch('/api/comparison/due-diligence').then(r => r.ok ? r.json() : Promise.reject()).then(d => setPriorRequests(d.requests || [])).catch(() => setPriorRequests([])); }, [modal, requestId]);
  React.useEffect(() => { if (modal !== 'share') return; fetch('/api/comparison/shares').then(r => r.ok ? r.json() : Promise.reject()).then(d => setExistingShares(d.shares || [])).catch(() => setExistingShares([])); }, [modal, share]);

  function changeIds(next: string[]) {
    setNotice('');
    const normalized = writeCompareIds(next);
    router.push(compareHref(normalized));
  }

  function addListings(extra: string[]) {
    changeIds([...ids, ...extra]);
    setModal(null);
  }

  const sections = comparisonSections(listings);
  const canAdd = ids.length < MAX_COMPARE_LISTINGS;
  const [actionId, setActionId] = React.useState('');
  const focusNextSteps = React.useRef(false);
  const target = listings.find(l => l.id === actionId) ?? listings[0];
  const canInspect = target && ['rent', 'sale'].includes(target.listingType);

  function open(which: Modal, listing?: ComparisonListing) { setSelected(listing || null); setNotice(''); setModal(which); if (which === 'export') setExportIds(listings.map(item => item.id)); if (which === 'inspection') { setBooking(null); setRescheduling(false); } if (which === 'due') setRequestId(''); }

  async function inspect(e: React.FormEvent) { e.preventDefault(); if (!selected) return; setBusy(true); setNotice(''); try { const notes = [`Contact: ${inspectionContact}`, `Attendees: ${attendees}`, instructions].filter(Boolean).join('\n'); const r = await fetch(rescheduling && booking ? `/api/inspection-bookings/${booking.id}` : '/api/inspection-bookings', { method: rescheduling && booking ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ listingId: selected.id, date: inspectionDate, timeSlot: inspectionTime, inspectionType, notes }) }); const d = await r.json(); if (!r.ok) throw new Error(d.error || copyText('workflow.failed')); setBooking(d.booking); setRescheduling(false); setNotice(copyText('publicInfo.inspection')); } catch (e) { setNotice(e instanceof Error ? e.message : copyText('workflow.failed')); } finally { setBusy(false); } }
  async function cancelBooking() { if (!booking || !window.confirm(copyText('publicInfo.cancel'))) return; setBusy(true); try { const r = await fetch(`/api/inspection-bookings/${booking.id}`, { method: 'DELETE' }); if (!r.ok) throw new Error(copyText('discovery.couldNotCancelInspection')); setBooking({ ...booking, status: 'cancelled' }); setNotice(copyText('listingActions.inspectionRequestCancelled')); } catch (e) { setNotice(e instanceof Error ? e.message : copyText('listingActions.couldNotCancelInspection')); } finally { setBusy(false); } }
  async function exportReport() { setBusy(true); setNotice(''); try { const r = await fetch('/api/comparison/export', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: exportIds, sections: exportSections, differencesOnly: exportDiffs, includePhotos: exportPhotos }) }); if (!r.ok) { const d = await r.json(); throw new Error(d.error || copyText('discovery.exportFailed')); } const url = URL.createObjectURL(await r.blob()); const a = document.createElement('a'); a.href = url; a.download = 'propatibox-comparison.pdf'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); setModal(null); setNotice(copyText('listingActions.pdfReportDownloaded')); } catch (e) { setNotice(e instanceof Error ? e.message : copyText('listingActions.exportFailed')); } finally { setBusy(false); } }
  async function createShare() { setBusy(true); setNotice(''); try { const r = await fetch('/api/comparison/shares', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids, expiresAt: shareExpiry || null }) }); const d = await r.json(); if (!r.ok) throw new Error(d.error || copyText('discovery.couldNotCreateLink')); setShare(d.share); setNotice(copyText('publicInfo.shared')); } catch (e) { setNotice(e instanceof Error ? e.message : copyText('discovery.couldNotCreateLink')); } finally { setBusy(false); } }
  async function revokeShare(id?: string) { const target = id || share?.id; if (!target) return; setBusy(true); try { const r = await fetch(`/api/comparison/shares?id=${encodeURIComponent(target)}`, { method: 'DELETE' }); if (!r.ok) throw new Error(copyText('discovery.couldNotRevokeLink')); if (share?.id === target) setShare(null); setExistingShares(current => current.map(item => item.id === target ? { ...item, revokedAt: new Date().toISOString() } : item)); setNotice(copyText('publicInfo.revoked')); } catch (e) { setNotice(e instanceof Error ? e.message : copyText('discovery.couldNotRevokeLink')); } finally { setBusy(false); } }
  async function due(e: React.FormEvent) { e.preventDefault(); if (!selected) return; setBusy(true); setNotice(''); try { const r = await fetch('/api/comparison/due-diligence', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ listingId: selected.id, service }) }); const d = await r.json(); if (!r.ok) throw new Error(d.error || copyText('workflow.failed')); setRequestId(d.request.id); setNotice(copyText('publicInfo.submitted')); } catch (e) { setNotice(e instanceof Error ? e.message : copyText('workflow.failed')); } finally { setBusy(false); } }

  return (
    <div className="marketplace-page bg-card text-foreground">
      <div className="mx-auto w-full max-w-[1360px] px-4 pb-14 pt-6 sm:px-6 sm:pt-9 lg:px-8">
        <header className="mb-7 flex flex-wrap items-center justify-between gap-x-6 gap-y-4 sm:mb-9">
          <div>
            <h1 className="text-[1.75rem] font-semibold leading-tight tracking-[-0.045em] sm:text-[2.25rem]">{copyText('navigation.compareProperties')}</h1>
            <p className="mt-1.5 text-sm leading-5 text-muted-foreground">
              {loading ? copyText('discovery.loadingComparison') : token ? copyText('discovery.sharedComparisonReadOnly')
                : ids.length ? ids.length + ' of ' + MAX_COMPARE_LISTINGS + ' selected'
                : copyText('discovery.chooseUpToFourPropertiesToComparePricesFeatures')}
              {!loading && updatedAt && <> {copyText('discovery.updated')} {dateText(updatedAt)}</>}
              {!token && saved && copyText('discovery.savedInThisBrowser')}
            </p>
          </div>
          {!token && !loading && listings.length > 0 && (
            <div className="flex flex-wrap items-center gap-1 max-[365px]:gap-0 sm:gap-2">
              <Button variant="ghost" className="px-2 text-foreground hover:bg-muted" onClick={saveComparison} aria-label={saved ? copyText('discovery.savedInThisBrowser2') : copyText('discovery.saveComparison')}>
                {saved ? <Check /> : <Bookmark />}<span className={canAdd ? 'max-[510px]:sr-only' : 'max-[365px]:sr-only'}>{saved ? copyText('common.saved') : copyText('common.save')}</span>
              </Button>
              <Button variant="ghost" className="px-2 text-foreground hover:bg-muted" onClick={() => open('export')} aria-label={copyText('discovery.exportPDF')}>
                <ArrowDownToLine /><span className={canAdd ? 'max-[510px]:sr-only' : undefined}>{copyText('discovery.exportPDF')}</span>
              </Button>
              <Button variant={canAdd ? 'ghost' : 'default'} className={canAdd ? 'px-2 text-foreground hover:bg-muted' : 'px-4'} onClick={() => open('share')} aria-label={copyText('propertyTools.shareComparison')}>
                <Share2 /><span className={canAdd ? 'max-[510px]:sr-only' : undefined}>{copyText('common.share')}</span>
              </Button>
              {canAdd && <Button specular onClick={() => open('add')}><Plus /> {copyText('common.addProperty')}</Button>}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="icon" variant="ghost" className="text-foreground hover:bg-muted" aria-label={copyText('discovery.moreActions')}><MoreHorizontal /></Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  className="w-52 rounded-xl border border-border bg-card p-1.5 dark:bg-card"
                  onCloseAutoFocus={event => {
                    if (!focusNextSteps.current) return;
                    event.preventDefault();
                    focusNextSteps.current = false;
                    const section = document.getElementById('next-steps');
                    section?.focus({ preventScroll: true });
                    section?.scrollIntoView({ block: 'start' });
                  }}
                >
                  <DropdownMenuItem onSelect={() => { focusNextSteps.current = true; }}><CalendarDays />{copyText('discovery.nextSteps')}</DropdownMenuItem>
                  <DropdownMenuItem variant="destructive" onSelect={() => open('clear')}><Trash2 />{copyText('discovery.clearComparison')}</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          )}
        </header>

        {notice && !modal && (
          <div role="status" className="mb-5 flex items-center justify-between gap-3 rounded-lg bg-muted px-4 py-2 text-sm">
            {notice}<button aria-label={copyText('workspace.dismissMessage')} onClick={() => setNotice('')}><X className="size-4" /></button>
          </div>
        )}
        {unavailableIds.length > 0 && (
          <div role="status" className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
            <span>{unavailableIds.length === 1 ? copyText('discovery.oneListingIs') : unavailableIds.length + ' listings are'} {copyText('discovery.noLongerPubliclyAvailable')}</span>
            {!token && <Button size="sm" variant="outline" onClick={() => changeIds(ids.filter(id => !unavailableIds.includes(id)))}>{copyText('discovery.removeUnavailable')}</Button>}
          </div>
        )}
        {loading ? <Fallback /> : error ? (
          <div role="alert" className="rounded-xl bg-muted p-6 text-center">
            <p>{error}</p>
            <div className="mt-4 flex flex-wrap justify-center gap-3">
              <Button onClick={() => setRetry(v => v + 1)}>{copyText('common.tryAgain')}</Button>
              <Button asChild variant="outline"><Link href={token ? '/compare' : '/listings'}>{token ? copyText('discovery.myComparison') : copyText('dashboard.browseListings')}</Link></Button>
            </div>
          </div>
        ) : listings.length === 0 ? (
          !token && canAdd ? (
            <section aria-label={copyText('discovery.chooseProperties')}>
              <ListingPicker ids={ids} onAdd={addListings} />
            </section>
          ) : <Link className="text-sm font-semibold text-primary" href="/listings">{copyText('discovery.browseAvailableListings')}</Link>
        ) : (
          <>
            <ComparisonGrid
              listings={listings}
              onAdd={!token && canAdd ? () => open('add') : undefined}
              onRemove={token ? undefined : id => changeIds(ids.filter(value => value !== id))}
              onEvidence={listing => open('evidence', listing)}
            />
            <section id="next-steps" tabIndex={-1} className="mt-10 scroll-mt-28 rounded-xl bg-muted p-5 sm:p-6">
              <h2 className="text-xl font-semibold tracking-tight">{copyText('discovery.nextSteps')}</h2>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <select aria-label={copyText('discovery.propertyForNextSteps')} className="h-10 w-full min-w-0 max-w-full flex-1 basis-64 truncate rounded-lg border border-border bg-card pl-3 pr-8 text-sm" value={target.id} onChange={event => setActionId(event.target.value)}>
                  {listings.map(l => <option value={l.id} key={l.id}>{l.title}</option>)}
                </select>
                {canInspect && <Button specular variant="outline" size="lg" className="bg-card hover:bg-muted" onClick={() => open('inspection', target)}><CalendarDays /> {copyText('common.scheduleInspection')}</Button>}
                <Button specular variant="outline" size="lg" className="bg-card hover:bg-muted" onClick={() => open('due', target)}>{copyText('propertyTools.requestDueDiligence')}</Button>
                <Button asChild size="lg"><Link href={'/listings/' + target.id}>{copyText('common.viewListing')} <ArrowUpRight /></Link></Button>
              </div>
              <p className="mt-3 text-xs leading-5 text-muted-foreground">{copyText('propertyTools.forTitleSearchesAndOtherDueDiligenceServicesFees')}</p>
            </section>
          </>
        )}
      </div>
      <Dialog open={modal === 'add'} onOpenChange={v => !v && setModal(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{copyText('discovery.addProperties')}</DialogTitle>
            <DialogDescription>{copyText('discovery.selectUpTo')} {MAX_COMPARE_LISTINGS - ids.length} {copyText('discovery.moreFromTheAvailableListings')}</DialogDescription>
          </DialogHeader>
          <ListingPicker ids={ids} onAdd={addListings} onCancel={() => setModal(null)} />
        </DialogContent>
      </Dialog>
  <Dialog open={modal === 'clear'} onOpenChange={v => !v && setModal(null)}><DialogContent><DialogHeader><DialogTitle>{copyText('discovery.clearComparison2')}</DialogTitle><DialogDescription>{copyText('discovery.thisRemovesSelectedPropertiesFromThisBrowsersWorkingComparison')}</DialogDescription></DialogHeader><DialogFooter><Button variant="outline" onClick={() => setModal(null)}>{copyText('discovery.keepComparison')}</Button><Button variant="destructive" onClick={() => { changeIds([]); setModal(null); setNotice(copyText('listingActions.comparisonCleared')); }}>{copyText('discovery.clearComparison')}</Button></DialogFooter></DialogContent></Dialog>
  <Dialog open={modal === 'evidence'} onOpenChange={v => !v && setModal(null)}><DialogContent className="max-w-xl"><DialogHeader><DialogTitle>{copyText('propertyTools.verificationDetails')}</DialogTitle><DialogDescription>{selected?.title} {copyText('propertyTools.propertyAndDocumentEvidence')}</DialogDescription></DialogHeader>{selected && <div className="space-y-4 text-sm"><div className="flex items-center justify-between"><span>{copyText('discovery.overallVerification')}</span><Verify status={selected.verification.status}/></div><dl className="grid grid-cols-2 gap-3 border-y border-zinc-200 py-4 dark:border-zinc-800"><div><dt className="text-zinc-600 dark:text-zinc-400">{copyText('propertyTools.titleReview')}</dt><dd>{statusLabel(selected.verification.titleStatus)}</dd></div><div><dt className="text-zinc-600 dark:text-zinc-400">{copyText('discovery.identityMatch')}</dt><dd>{statusLabel(selected.verification.identityStatus)}</dd></div><div><dt className="text-zinc-600 dark:text-zinc-400">{copyText('discovery.physicalInspection')}</dt><dd>{statusLabel(selected.verification.inspectionStatus)}</dd></div><div><dt className="text-zinc-600 dark:text-zinc-400">{copyText('propertyTools.lastReview')}</dt><dd>{dateText(selected.verification.reviewedAt)}</dd></div></dl><div><h3 className="font-semibold">{copyText('propertyTools.accessibleDocumentReferences')}</h3>{selected.verification.documents.length ? <ul className="mt-2 space-y-2">{selected.verification.documents.map(d => <li key={d.id} className="rounded-lg bg-zinc-50 p-3 dark:bg-zinc-800"><p className="font-medium">{d.name}</p><p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">{humanise(d.type)} {copyText('propertyTools.uploaded')} {dateText(d.uploadedAt)} · {statusLabel(d.status)} {copyText('propertyTools.source')} {d.source || copyText('common.notProvided')}</p>{d.publicUrl && <a href={d.publicUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-xs font-medium text-emerald-700 underline dark:text-emerald-300">{copyText('propertyTools.viewDocument')}</a>}</li>)}</ul> : <p className="mt-2 text-zinc-600 dark:text-zinc-400">{copyText('propertyTools.noDocumentReferencesAreAccessibleToThisViewerPrivate')}</p>}</div><p className="text-xs text-zinc-600 dark:text-zinc-400">{copyText('propertyTools.anUploadedDocumentIsNotProofOfLegalVerification')}</p></div>}</DialogContent></Dialog>
  <Dialog open={modal === 'inspection'} onOpenChange={v => !v && setModal(null)}><DialogContent><DialogHeader><DialogTitle>{copyText('propertyTools.requestAnInspection')}</DialogTitle><DialogDescription>{copyText('propertyTools.bookingIsPendingUntilTheRepresentativeConfirmsItNo')}</DialogDescription></DialogHeader>{booking && !rescheduling ? <div className="space-y-3 text-sm"><p role="status" className="font-medium text-emerald-800">{copyText('propertyTools.requestSubmitted')}</p><p>{copyText('workspace.referenceCaption')} <strong>{booking.id}</strong></p><p>{selected?.title} · {booking.date} · {humanise(booking.timeSlot)}</p><p>{copyText('workspace.statusCaption')} {humanise(booking.status)}</p>{booking.status !== 'cancelled' && <div className="flex gap-2"><Button variant="outline" disabled={busy} onClick={() => { setInspectionDate(booking.date); setInspectionTime(booking.timeSlot); setRescheduling(true); }}>{copyText('discovery.reschedule')}</Button><Button variant="outline" disabled={busy} onClick={cancelBooking}>{copyText('propertyTools.cancelBooking')}</Button></div>}{notice && <p role="status">{notice}</p>}<Button onClick={() => setModal(null)}>{copyText('workspace.done')}</Button></div> : <form onSubmit={inspect} className="space-y-3"><label className="block text-sm">{copyText('common.property')}<select className={`${field} mt-1`} disabled={rescheduling} value={selected?.id || ''} onChange={e => setSelected(listings.find(l => l.id === e.target.value) || null)}>{listings.filter(l => ['rent','sale'].includes(l.listingType)).map(l => <option key={l.id} value={l.id}>{l.title}</option>)}</select></label><label className="block text-sm">{copyText('workspace.inspectionType')}<select className={`${field} mt-1`} value={inspectionType} onChange={e => setInspectionType(e.target.value)}><option value="in_person">{copyText('propertyTools.physical')}</option><option value="virtual">{copyText('operations.virtual')}</option></select></label><label className="block text-sm">{copyText('propertyTools.preferredDate')}<input required className={`${field} mt-1`} type="date" min={new Date(Date.now() + 86400000).toISOString().slice(0,10)} value={inspectionDate} onChange={e => setInspectionDate(e.target.value)}/></label><label className="block text-sm">{copyText('propertyTools.timeSlot')}<select className={`${field} mt-1`} value={inspectionTime} onChange={e => setInspectionTime(e.target.value)}>{['morning','afternoon','evening'].map(x => <option key={x} value={x} disabled={unavailable.includes(x)}>{humanise(x)}{unavailable.includes(x) ? copyText('discovery.unavailable') : ''}</option>)}</select></label><label className="block text-sm">{copyText('propertyTools.contactNameAndPhoneOrEmail')}<input required className={`${field} mt-1`} value={inspectionContact} onChange={e => setInspectionContact(e.target.value)}/></label><label className="block text-sm">{copyText('propertyTools.attendees')}<input required className={`${field} mt-1`} type="number" min="1" max="20" value={attendees} onChange={e => setAttendees(Number(e.target.value))}/></label><label className="block text-sm">{copyText('propertyTools.additionalInstructions')}<textarea className={`${field} mt-1 h-20 py-2`} maxLength={700} value={instructions} onChange={e => setInstructions(e.target.value)}/></label>{notice && <p role="alert" className="text-sm text-rose-700">{notice}</p>}<DialogFooter><Button type="button" variant="outline" onClick={() => setModal(null)}>{copyText('common.cancel')}</Button><Button type="submit" disabled={busy || unavailable.includes(inspectionTime) || !selected}>{busy ? copyText('common.submitting') : rescheduling ? copyText('propertyTools.requestNewTime') : copyText('propertyTools.requestInspection')}</Button></DialogFooter></form>}</DialogContent></Dialog>
  <Dialog open={modal === 'export'} onOpenChange={v => !v && setModal(null)}><DialogContent><DialogHeader><DialogTitle>{copyText('discovery.exportComparisonReport')}</DialogTitle><DialogDescription>{copyText('discovery.choosePropertiesAndCategoriesForAPrintablePDF')}</DialogDescription></DialogHeader><div className="space-y-4 text-sm"><div><p className="mb-2 font-medium">{copyText('navigation.properties')}</p>{listings.map(l => <label key={l.id} className="mb-1 flex items-center gap-2"><input type="checkbox" checked={exportIds.includes(l.id)} onChange={e => setExportIds(c => e.target.checked ? [...c, l.id] : c.filter(x => x !== l.id))}/>{l.title}</label>)}</div><div><p className="mb-2 font-medium">{copyText('discovery.categories')}</p><div className="grid gap-1 sm:grid-cols-2">{sections.map(s => <label key={s} className="flex items-center gap-2"><input type="checkbox" checked={exportSections.includes(s)} onChange={e => setExportSections(c => e.target.checked ? [...c, s] : c.filter(x => x !== s))}/>{localLabel(s)}</label>)}</div></div><label className="flex items-center gap-2"><input type="checkbox" checked={exportDiffs} onChange={e => setExportDiffs(e.target.checked)}/>{copyText('discovery.differencesOnly')}</label><label className="flex items-center gap-2"><input type="checkbox" checked={exportPhotos} onChange={e => setExportPhotos(e.target.checked)}/>{copyText('discovery.includePhotographsWhenAvailable')}</label>{notice && <p role="alert" className="text-rose-700">{notice}</p>}</div><DialogFooter><Button variant="outline" onClick={() => setModal(null)}>{copyText('common.cancel')}</Button><Button disabled={busy || !exportIds.length || !exportSections.length} onClick={exportReport}>{busy ? copyText('discovery.generating') : copyText('common.downloadPdf')}</Button></DialogFooter></DialogContent></Dialog>
  <Dialog open={modal === 'share'} onOpenChange={v => !v && setModal(null)}><DialogContent><DialogHeader><DialogTitle>{copyText('propertyTools.shareComparison')}</DialogTitle><DialogDescription>{copyText('propertyTools.createsAReadOnlyLinkToPublicListingData')}</DialogDescription></DialogHeader><label className="text-sm">{copyText('propertyTools.optionalExpiryDate')}<input className={`${field} mt-1`} type="date" min={new Date(Date.now() + 86400000).toISOString().slice(0,10)} value={shareExpiry} onChange={e => setShareExpiry(e.target.value)}/></label>{share && <div className="space-y-2"><input className={field} readOnly value={share.url} aria-label={copyText('propertyTools.shareableURL')}/><div className="flex gap-2"><Button variant="outline" onClick={async () => { try { await navigator.clipboard.writeText(share.url); setNotice(copyText('listingActions.linkCopied')); } catch { setNotice(copyText('listingActions.copyThisURLFromTheFieldAbove')); } }}><Copy/> {copyText('workflow.copyLink')}</Button><Button variant="outline" onClick={() => revokeShare()} disabled={busy}>{copyText('workflow.revoke')}</Button></div></div>}{notice && <p role="status" className="text-sm">{notice}</p>}{existingShares.length > 0 && <div className="border-t border-zinc-200 pt-3 text-sm dark:border-zinc-800"><h3 className="font-semibold">{copyText('propertyTools.yourSharedLinks')}</h3><ul className="mt-2 max-h-36 space-y-2 overflow-y-auto">{existingShares.map(item => <li key={item.id} className="flex items-center justify-between gap-2"><span>{dateText(item.createdAt)} · {item.revokedAt ? copyText('propertyTools.revoked') : item.expiresAt && new Date(item.expiresAt) <= new Date() ? copyText('common.expired') : copyText('common.active')}</span>{!item.revokedAt && (!item.expiresAt || new Date(item.expiresAt) > new Date()) && <button className="text-rose-700 underline dark:text-rose-300" onClick={() => revokeShare(item.id)}>{copyText('propertyTools.revoke')}</button>}</li>)}</ul></div>}<DialogFooter><Button variant="outline" onClick={() => setModal(null)}>{copyText('common.close')}</Button><Button onClick={createShare} disabled={busy || !ids.length}>{busy ? copyText('common.creating') : copyText('propertyTools.createLink')}</Button></DialogFooter></DialogContent></Dialog>
  <Dialog open={modal === 'due'} onOpenChange={v => !v && setModal(null)}><DialogContent><DialogHeader><DialogTitle>{copyText('propertyTools.requestDueDiligence')}</DialogTitle><DialogDescription>{copyText('propertyTools.requiredDocumentsFeeAndProcessingTimeAreConfirmedAfter')}</DialogDescription></DialogHeader>{requestId ? <div className="space-y-3 text-sm"><p role="status">{copyText('propertyTools.requestReference')} <strong>{requestId}</strong></p><p>{copyText('propertyTools.statusAwaitingReviewAndQuote')}</p><Button onClick={() => setModal(null)}>{copyText('workspace.done')}</Button></div> : <form onSubmit={due} className="space-y-4"><label className="block text-sm">{copyText('common.property')}<select className={`${field} mt-1`} value={selected?.id || ''} onChange={e => setSelected(listings.find(l => l.id === e.target.value) || null)}>{listings.map(l => <option key={l.id} value={l.id}>{l.title}</option>)}</select></label><label className="block text-sm">{copyText('propertyTools.service')}<select className={`${field} mt-1`} value={service} onChange={e => setService(e.target.value)}><option value="title_search">{copyText('propertyTools.professionalTitleSearch')}</option><option value="survey">{copyText('propertyTools.independentLandSurvey')}</option><option value="structural">{copyText('alertTerms.structural')}</option><option value="deed_review">{copyText('alertTerms.deed_review')}</option></select></label><p className="text-xs text-zinc-600 dark:text-zinc-400">{copyText('propertyTools.theseAreSeparateServicesTheTeamWillIdentifyRequired')}</p>{notice && <p role="alert" className="text-sm text-rose-700">{notice}</p>}<DialogFooter><Button variant="outline" type="button" onClick={() => setModal(null)}>{copyText('common.cancel')}</Button><Button type="submit" disabled={busy || !selected}>{busy ? copyText('common.submitting') : copyText('workflow.submit')}</Button></DialogFooter></form>}{priorRequests.length > 0 && <div className="border-t border-zinc-200 pt-3 text-sm dark:border-zinc-800"><h3 className="font-semibold">{copyText('propertyTools.yourRecentRequests')}</h3><ul className="mt-2 max-h-40 space-y-2 overflow-y-auto">{priorRequests.slice(0, 10).map(r => <li key={r.id} className="rounded-lg bg-zinc-50 p-2 dark:bg-zinc-800"><strong>{r.id}</strong> · {r.service.replace(/_/g, ' ')} · {r.status.replace(/_/g, ' ')}{r.quoteAmount != null && <span> {copyText('propertyTools.quote')} {money(Number(r.quoteAmount))}</span>}{r.estimatedDays && <span> · {copyText('common.daysCount', { count: r.estimatedDays })}</span>}{r.responseNote && <p>{r.responseNote}</p>}{Array.isArray(r.requiredDocuments) && r.requiredDocuments.length > 0 && <p>{copyText('propertyTools.documents')} {r.requiredDocuments.join(', ')}</p>}</li>)}</ul></div>}</DialogContent></Dialog>
    </div>
  );
}
