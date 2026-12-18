'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Activity, AlertTriangle, Check, Clipboard, Gauge, RefreshCw, Search, Settings2, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import AgentElectricity from '@/app/dashboard/agent/electricity/AgentElectricity';
import EstateManagerElectricity from '@/app/dashboard/estate-manager/electricity/EstateManagerElectricity';
import { paymentMessage } from '@/app/dashboard/estate-manager/electricity/portfolio';
import LandlordElectricity from '@/app/dashboard/landlord/electricity/LandlordElectricity';
import TenantElectricity from '@/app/dashboard/tenant/electricity/TenantElectricity';
import landlordElectricityStyles from '@/app/dashboard/landlord/electricity/electricity.module.css';
import {
  canVend, checkVend, formattedDate, locationLabel, purchaseKey, readableStatus, readingQualityLabel,
  recordReading, remitaDiscoOptions, retrieveToken, reviewRequest, startPurchase, validatePrepaidMeter, verifyPurchase,
  type ElectricityMeter, type ElectricityTransaction, type Overview,
} from './client';

export type { ElectricityMeter, Overview } from './client';

type Role = 'tenant' | 'landlord' | 'agent' | 'estate_manager' | 'admin';
type Provider = {
  id: string | null;
  code: string;
  name: string;
  status: string;
  environment: string;
  integrationNotes: string | null;
  lastHealthcheckAt: string | null;
  lastSuccessfulCallAt: string | null;
  capabilities: Array<{ capability: string; enabled: boolean }>;
};

function StatusPill({ label, tone = 'neutral' }: { label: string; tone?: 'neutral' | 'warning' | 'good' | 'bad' }) {
  const toneClass = {
    neutral: 'border-zinc-200 bg-zinc-50 text-zinc-700 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-300',
    warning: 'border-amber-300/50 bg-amber-50 text-amber-800 dark:border-amber-400/20 dark:bg-amber-500/10 dark:text-amber-200',
    good: 'border-emerald-300/50 bg-emerald-50 text-emerald-800 dark:border-emerald-400/20 dark:bg-emerald-500/10 dark:text-emerald-200',
    bad: 'border-red-300/50 bg-red-50 text-red-800 dark:border-red-400/20 dark:bg-red-500/10 dark:text-red-200',
  }[tone];
  return <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium ${toneClass}`}>{label}</span>;
}

export default function ElectricityWorkspace({ role }: { role: Role }) {
  const copyText = useTranslations();

  const [overview, setOverview] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [syncedAt, setSyncedAt] = useState<Date | null>(null);
  const loadId = useRef(0);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');
  const [tokenBusy, setTokenBusy] = useState<string | null>(null);
  const [tokenResult, setTokenResult] = useState<Record<string, string>>({});
  const [reviewingRequestId, setReviewingRequestId] = useState<string | null>(null);
  const isRequestRole = role === 'tenant' || role === 'agent';
  const canManage = role === 'landlord' || role === 'estate_manager' || role === 'admin';

  const load = useCallback(async () => {
    const id = ++loadId.current;
    setLoading(true);
    setLoadError('');
    try {
      const response = await fetch('/api/electricity', { cache: 'no-store' });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || 'Unable to load electricity information');
      if (id !== loadId.current) return;
      setOverview(json.data as Overview);
      setSyncedAt(new Date());
    } catch (error) {
      if (id !== loadId.current) return;
      setLoadError(error instanceof Error ? error.message : 'Unable to load electricity information');
    } finally {
      if (id === loadId.current) setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (role === 'tenant') return;
    const reference = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('reference');
    if (!reference?.startsWith('ELECTRICITY_')) return;
    window.history.replaceState({}, '', window.location.pathname);
    void verifyPurchase(reference)
      .then(async (result) => {
        setNotice(role === 'estate_manager' ? paymentMessage(result) : result.vendingStatus === 'successful' ? 'Payment confirmed and electricity token delivered.' : 'Payment confirmed. Vending is being reconciled; refresh shortly.');
        await load();
      })
      .catch((error) => setNotice(error instanceof Error ? error.message : 'Unable to verify electricity payment'));
  }, [load, role]);

  const filteredMeters = useMemo(() => (overview?.meters ?? []).filter((meter) => {
    const haystack = `${meter.meterNumber} ${meter.disco ?? ''} ${meter.brand ?? ''} ${meter.model ?? ''} ${locationLabel(meter)}`.toLowerCase();
    return haystack.includes(query.toLowerCase()) && (statusFilter === 'all' || meter.verificationStatus === statusFilter || meter.monitoringStatus === statusFilter || meter.connectivityStatus === statusFilter);
  }), [overview, query, statusFilter]);

  async function submitMeter(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setFormError('');
    setNotice('');
    const form = new FormData(event.currentTarget);
    const locationToken = String(form.get('location') ?? '');
    const [locationKind, locationId] = locationToken.split(':', 2);
    const location = locationKind && locationId ? { [locationKind]: locationId } : undefined;
    const payload = {
      meterNumber: String(form.get('meterNumber') ?? ''),
      meterType: String(form.get('meterType') ?? 'unknown'),
      disco: String(form.get('disco') ?? ''),
      brand: String(form.get('brand') ?? ''),
      model: String(form.get('model') ?? ''),
      serialNumber: String(form.get('serialNumber') ?? ''),
      purpose: String(form.get('purpose') ?? ''),
      isShared: form.get('isShared') === 'on',
      requestOnly: isRequestRole,
      location,
      reason: String(form.get('reason') ?? ''),
    };
    try {
      const response = await fetch('/api/electricity', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || 'Unable to save meter details');
      setFormOpen(false);
      setNotice(isRequestRole ? 'Meter registration request submitted.' : role === 'estate_manager'
        ? 'Meter registered. Provider verification is pending.' : json.data.notice);
      await load();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Unable to save meter details');
    } finally {
      setSaving(false);
    }
  }

  if (role === 'estate_manager') {
    return (
      <EstateManagerElectricity
        overview={overview} loading={loading} error={loadError} syncedAt={syncedAt}
        reload={load} notice={notice} notify={setNotice}
        registration={{
          open: formOpen, saving, error: formError, submit: submitMeter,
          show: () => { setFormError(''); setNotice(''); setFormOpen(true); },
          close: () => setFormOpen(false),
        }}
      />
    );
  }

  async function revealToken(transactionId: string) {
    setTokenBusy(transactionId);
    setNotice('');
    try {
      const token = await retrieveToken(transactionId);
      setTokenResult((current) => ({ ...current, [transactionId]: token }));
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Token retrieval is unavailable');
    } finally {
      setTokenBusy(null);
    }
  }

  async function copyToken(token: string) {
    try {
      await navigator.clipboard.writeText(token);
      setNotice('Token copied to clipboard.');
    } catch {
      setNotice('Select and copy the token from the transaction row.');
    }
  }

  async function reconcileTransaction(transactionId: string) {
    setNotice('');
    try {
      const result = await checkVend(transactionId);
      setNotice(result.vendingStatus === 'successful' ? 'Remita has confirmed the electricity vend.' : 'Remita has not returned a final result yet. Do not start another purchase.');
      await load();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Unable to reconcile transaction');
    }
  }

  async function reviewMeterRequest(id: string, status: 'approved' | 'rejected') {
    setReviewingRequestId(id);
    setNotice('');
    try {
      await reviewRequest(id, status);
      setNotice(status === 'approved' ? 'Meter record added as unverified.' : 'Meter request rejected.');
      await load();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Unable to review request');
    } finally {
      setReviewingRequestId(null);
    }
  }

  const roleSummary = role === 'agent'
    ? 'Meter onboarding and operational details for properties assigned to you.'
    : role === 'admin'
      ? 'Provider configuration, platform meter records, and operational transaction status.'
      : 'Meter inventory and service status within properties you are authorised to manage.';

  const registration = formOpen && (
    <form onSubmit={submitMeter} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <div className="sm:col-span-2 lg:col-span-3">
        <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">Meter details</h3>
        <p className="mt-1 text-xs leading-5 text-zinc-500 dark:text-zinc-400">Use the number exactly as it appears on the meter or electricity bill.</p>
      </div>
      <Field label="Meter number" required><Input name="meterNumber" minLength={4} maxLength={40} autoComplete="off" required /></Field>
      {!isRequestRole && <Field label="Meter type"><select name="meterType" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"><option value="unknown">Not confirmed</option><option value="prepaid">Prepaid</option><option value="postpaid">Postpaid</option></select><span className="text-xs font-normal text-zinc-500">Prepaid meters can be validated for vending.</span></Field>}
      <Field label="DisCo (optional)"><Input name="disco" maxLength={80} placeholder="Enter as printed on the bill" /><span className="text-xs font-normal text-zinc-500">Required for provider validation when it is known.</span></Field>
      {!isRequestRole && <>
        <Field label="Brand (optional)"><Input name="brand" maxLength={80} /></Field>
        <Field label="Model (optional)"><Input name="model" maxLength={80} /></Field>
        <Field label="Serial number (optional)"><Input name="serialNumber" maxLength={80} /></Field>
      </>}
      <div className="sm:col-span-2 lg:col-span-3">
        <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">Property assignment</h3>
        <p className="mt-1 text-xs leading-5 text-zinc-500 dark:text-zinc-400">Link the meter to the property, unit, or common area where it is managed.</p>
      </div>
      {!isRequestRole && <>
        <Field label="Property, unit, or common area" required>
          <select name="location" required className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
            <option value="">Choose a location</option>
            {(overview?.locations ?? []).map((location) => <option key={`${location.kind}-${location.id}`} value={`${location.kind === 'listing' ? 'listingId' : `${location.kind}Id`}:${location.id}`}>{location.label}</option>)}
          </select>
        </Field>
        <Field label="Purpose (optional)"><Input name="purpose" maxLength={120} placeholder="For example, common area lighting" /><span className="text-xs font-normal text-zinc-500">A short note helps explain why the meter is monitored.</span></Field>
        <label className="flex items-start gap-2 self-end pb-2 text-sm font-medium text-zinc-700 dark:text-zinc-300"><input type="checkbox" name="isShared" className="mt-0.5 h-4 w-4 rounded border-zinc-300 accent-emerald-700" /><span>Shared or common-area meter<span className="mt-1 block text-xs font-normal text-zinc-500">Use this for meters serving more than one unit.</span></span></label>
      </>}
      {role === 'tenant' && <Field label="Your current unit" required>
        <select name="location" required className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
          <option value="">Choose your current unit</option>
          {(overview?.locations ?? []).map((location) => <option key={`${location.kind}-${location.id}`} value={`${location.kind === 'listing' ? 'listingId' : `${location.kind}Id`}:${location.id}`}>{location.label}</option>)}
        </select>
      </Field>}
      {role === 'agent' && <Field label="Assigned property or unit" required>
        <select name="location" required className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
          <option value="">Choose an assigned location</option>
          {(overview?.locations ?? []).map((location) => <option key={`${location.kind}-${location.id}`} value={`${location.kind === 'listing' ? 'listingId' : `${location.kind}Id`}:${location.id}`}>{location.label}</option>)}
        </select>
      </Field>}
      {isRequestRole && <Field label="Reason or correction needed"><Input name="reason" maxLength={500} placeholder="Optional note for the property manager" /></Field>}
      {formError && <p role="alert" className="text-sm text-red-700 sm:col-span-2 lg:col-span-3">{formError}</p>}
      {canManage && overview?.locations.length === 0 && <p className="text-sm text-amber-800 sm:col-span-2 lg:col-span-3 dark:text-amber-200">No managed properties or units are available to select.</p>}
      {role === 'tenant' && overview?.locations.length === 0 && <p className="text-sm text-amber-800 sm:col-span-2 lg:col-span-3 dark:text-amber-200">No active unit is linked to your account. Contact the property manager to update your tenancy before submitting a meter request.</p>}
      {role === 'agent' && overview?.locations.length === 0 && <p className="text-sm text-amber-800 sm:col-span-2 lg:col-span-3 dark:text-amber-200">No assigned units with electricity management access are available.</p>}
      <div className="flex gap-2 sm:col-span-2 lg:col-span-3">
        <Button type="submit" disabled={saving || (canManage && !overview?.locations.length) || (isRequestRole && !overview?.locations.length)} specular>{saving ? copyText('common.saving') : isRequestRole ? copyText('workflow.submit') : 'Save meter record'}</Button>
        <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>{copyText('common.cancel')}</Button>
      </div>
    </form>
  );
  const requests = role === 'landlord'
    ? <LandlordRequestQueue requests={overview?.requests ?? []} canManage={canManage} reviewingRequestId={reviewingRequestId} onReview={reviewMeterRequest} />
    : overview?.requests.length ? <div className="mt-4 space-y-3">{overview.requests.map((item) => <div key={item.id} className="border-t border-zinc-100 pt-3 dark:border-white/10"><div className="flex items-start justify-between gap-3"><div><p className="font-mono text-sm text-zinc-900 dark:text-white">{item.meterNumber}{item.disco ? ` · ${item.disco}` : ''}</p><p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">{formattedDate(item.createdAt)}{canManage && item.requestedBy ? ` · ${item.requestedBy.fullName}` : ''}</p>{item.reason && <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">{item.reason}</p>}</div><StatusPill label={readableStatus(item.status)} tone={item.status === 'rejected' ? 'bad' : item.status === 'completed' ? 'good' : 'warning'} /></div>{canManage && item.status === 'pending' && <div className="mt-3 flex flex-wrap gap-2"><Button size="sm" variant="outline" disabled={reviewingRequestId === item.id || !item.unitId} onClick={() => void reviewMeterRequest(item.id, 'approved')}>{reviewingRequestId === item.id ? copyText('common.saving') : 'Add as unverified meter'}</Button><Button size="sm" variant="ghost" disabled={reviewingRequestId === item.id} onClick={() => void reviewMeterRequest(item.id, 'rejected')}>{copyText('common.reject')}</Button>{!item.unitId && <p className="basis-full text-xs text-amber-700 dark:text-amber-300">No active unit is linked. Administrator review is required.</p>}</div>}</div>)}</div> : <p className="mt-4 text-sm text-zinc-500 dark:text-zinc-400">No open requests.</p>;
  const purchases = <div id="electricity-purchase" className={`scroll-mt-6 ${role === 'landlord' ? 'landlord-purchase-stack' : ''}`}><ElectricityPurchaseForm overview={overview} available={overview?.services.vendingAvailable ?? false} onMessage={setNotice} /><section className="mt-4 overflow-hidden rounded-lg border border-zinc-200 dark:border-white/10">{!overview?.transactions.length ? <p className="px-5 py-8 text-sm text-zinc-500 dark:text-zinc-400">No electricity purchase records are available.</p> : <div className="divide-y divide-zinc-200 dark:divide-white/10">{overview.transactions.map((transaction) => <TransactionRow key={transaction.id} transaction={transaction} token={tokenResult[transaction.id]} busy={tokenBusy === transaction.id} onReveal={() => void revealToken(transaction.id)} onCopy={() => void copyToken(tokenResult[transaction.id])} onReconcile={() => void reconcileTransaction(transaction.id)} />)}</div>}</section></div>;
  const options = <><option value="all">{copyText('common.allStatuses')}</option><option value="verified">{copyText('common.verified')}</option><option value="pending">Pending verification</option><option value="active">Monitoring active</option><option value="offline">Offline</option><option value="failed">{copyText('common.failed')}</option></>;
  if (role === 'tenant') {
    return (
      <TenantElectricity
        overview={overview} loading={loading} error={loadError} syncedAt={syncedAt}
        reload={load} notice={notice} notify={setNotice}
        registration={registration} requests={requests}
        openRequest={() => { setFormError(''); setNotice(''); setFormOpen(true); }}
        closeRequest={() => setFormOpen(false)}
        filteredMeters={filteredMeters} query={query} search={setQuery}
        status={statusFilter} filter={setStatusFilter} options={options}
      />
    );
  }

  const meterRows = filteredMeters.map((meter) => <MeterRow key={meter.id} meter={meter} canSeeReadings={role === 'admin' || role === 'landlord'} landlordVariant={role === 'landlord'} canManage={canManage} onReadingSaved={() => { setNotice('Manual reading recorded and labelled.'); void load(); }} onMeterValidated={() => { setNotice('Meter verified with Remita.'); void load(); }} />);
  const attentionMeters = (overview?.meters ?? []).filter((meter) => meter.verificationStatus !== 'verified' || meter.connectivityStatus === 'offline' || meter.connectivityStatus === 'delayed' || !meter.disco || !meter.lastSuccessfulReading);
  const pendingRequests = (overview?.requests ?? []).filter((request) => request.status === 'pending').length;
  const scrollToPurchase = () => document.getElementById('electricity-purchase')?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  if (role === 'agent') {
    return (
      <AgentElectricity
        overview={overview} loading={loading} error={loadError} notice={notice} reload={load}
        open={() => { setFormError(''); setNotice(''); setFormOpen(true); }}
        saving={saving} registration={registration}
        query={query} search={setQuery} status={statusFilter} filter={setStatusFilter}
        meters={meterRows} requests={requests} purchases={purchases} options={options} buy={scrollToPurchase}
      />
    );
  }

  if (role === 'landlord') {
    return (
      <LandlordElectricity
        summary={overview?.summary} services={overview?.services} limited={overview?.limited}
        loading={loading} error={loadError} notice={notice} reload={load}
        syncedAt={syncedAt} attentionMeters={attentionMeters} pendingRequests={pendingRequests}
        open={() => { setFormError(''); setFormOpen(true); }}
        close={() => setFormOpen(false)} saving={saving} registration={registration}
        query={query} search={setQuery} status={statusFilter} filter={setStatusFilter}
        meters={meterRows} requests={requests} purchases={purchases} options={options} buy={scrollToPurchase}
      />
    );
  }

  const serviceAvailability = (
      <section aria-label="Electricity service availability" className="grid gap-3 md:grid-cols-2">
        <ServiceStatus title="Electricity vending" available={overview?.services.vendingAvailable ?? false} detail={overview?.services.vendingAvailable ? 'An authorised vending provider is connected.' : 'Purchases are unavailable until an authorised vending provider and payment flow are connected.'} />
        <ServiceStatus title="Remote meter monitoring" available={overview?.services.monitoringAvailable ?? false} detail={overview?.services.monitoringAvailable ? 'A supported monitoring adapter is connected.' : 'Live balance, connectivity, and consumption data are not available yet.'} />
      </section>
  );

  return (
    <div className="mx-auto w-full max-w-7xl space-y-7 px-4 pb-10 pt-6 sm:px-6 lg:px-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="mb-2 inline-flex items-center gap-2 text-sm font-medium text-zinc-500 dark:text-zinc-400">
            <Zap className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
            {copyText('navigation.propertyServices')}
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white sm:text-3xl">{copyText('navigation.electricity')}</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-600 dark:text-zinc-400">{roleSummary}</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => void load()} disabled={loading}>
            <RefreshCw className={`mr-2 h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            {copyText('common.refresh')}
          </Button>
          <Button variant="outline" onClick={scrollToPurchase}>
            <Zap className="mr-2 h-4 w-4" />
            Buy electricity
          </Button>
          {(canManage || isRequestRole) && (
            <Button onClick={() => { setFormError(''); setFormOpen((open) => !open); }}>
              {isRequestRole ? 'Request meter record' : 'Register meter'}
            </Button>
          )}
        </div>
      </header>

      {serviceAvailability}
      {notice && <div role="status" className="rounded-lg border border-emerald-300/50 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:border-emerald-400/20 dark:bg-emerald-500/10 dark:text-emerald-100">{notice}</div>}
      {loadError && <div role="alert" className="flex flex-col gap-3 rounded-lg border border-red-300/60 bg-red-50 p-4 text-sm text-red-900 sm:flex-row sm:items-center sm:justify-between dark:border-red-400/20 dark:bg-red-500/10 dark:text-red-100"><span>{loadError}</span><Button variant="outline" onClick={() => void load()}>{copyText('common.tryAgain')}</Button></div>}

      {formOpen && (
        <section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-white/10 dark:bg-zinc-900">
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <h2 className="font-semibold text-zinc-950 dark:text-white">{isRequestRole ? 'Request meter registration' : 'Register a meter'}</h2>
              <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">Details are stored as an unverified platform record until a provider confirms them.</p>
            </div>
            <button type="button" className="text-sm text-zinc-500 hover:text-zinc-950 dark:hover:text-white" onClick={() => setFormOpen(false)}>{copyText('common.close')}</button>
          </div>
          {registration}
        </section>
      )}

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Meter overview">
        <Metric icon={<Gauge className="h-4 w-4" />} label="Registered meters" value={overview?.summary.meterCount} loading={loading} />
        <Metric icon={<Check className="h-4 w-4" />} label="Provider verified" value={overview?.summary.verifiedCount} loading={loading} />
        <Metric icon={<Activity className="h-4 w-4" />} label="Monitoring active" value={overview?.summary.monitoredCount} loading={loading} />
        <Metric icon={<AlertTriangle className="h-4 w-4" />} label={copyText('common.needsAttention')} value={overview?.summary.attentionCount} loading={loading} />
      </section>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(300px,0.8fr)]">
        <section id="electricity-meters" className="scroll-mt-6 overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-white/10 dark:bg-zinc-900">
          <div className="flex flex-col gap-3 border-b border-zinc-200 p-4 dark:border-white/10 sm:flex-row sm:items-center sm:justify-between">
            <div><h2 className="font-semibold text-zinc-950 dark:text-white">{copyText('operations.meterRegister')}</h2><p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">{overview?.limited ? 'Showing the latest 200 records.' : 'Shared platform records, filtered to your access.'}</p></div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <label className="relative"><span className="sr-only">Search meters</span><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" /><Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search meters" className="pl-9 sm:w-48" /></label>
              <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Filter meter status" className="h-10 rounded-md border border-input bg-background px-3 text-sm">
                {options}
              </select>
            </div>
          </div>
          {loading ? <div className="space-y-3 p-5" aria-busy="true">{[1, 2, 3].map((row) => <div key={row} className="h-16 animate-pulse rounded-lg bg-zinc-100 dark:bg-white/[0.04]" />)}</div>
            : filteredMeters.length === 0 ? <div className="px-6 py-12 text-center"><Gauge className="mx-auto h-8 w-8 text-zinc-400" /><h3 className="mt-3 font-medium text-zinc-950 dark:text-white">{overview?.meters.length ? 'No meters match these filters' : 'No meter records yet'}</h3><p className="mx-auto mt-1 max-w-md text-sm text-zinc-500 dark:text-zinc-400">{overview?.meters.length ? copyText('operations.tryADifferentSearchOrStatus') : 'Registered meter details will appear here. Monitoring data and purchases are shown only when verified provider records exist.'}</p></div>
              : <div className="divide-y divide-zinc-200 dark:divide-white/10">
                {meterRows}
              </div>}
        </section>

        <div className="space-y-5">
          <section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-white/10 dark:bg-zinc-900">
            <h2 className="font-semibold text-zinc-950 dark:text-white">Monitoring coverage</h2>
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">Vending and remote monitoring are enabled separately.</p>
            <div className="mt-4 divide-y divide-zinc-200 dark:divide-white/10">
              <div className="flex items-start gap-3 py-3"><span className="rounded-lg bg-zinc-100 p-2 text-zinc-700 dark:bg-white/[0.06] dark:text-zinc-300"><Zap className="h-4 w-4" /></span><div><p className="text-sm font-medium text-zinc-900 dark:text-white">Prepaid vending</p><p className="mt-1 text-xs leading-5 text-zinc-500 dark:text-zinc-400">{overview?.services.vendingAvailable ? 'A provider is connected.' : 'Unavailable. No vending provider is connected.'}</p></div></div>
              <div className="flex items-start gap-3 py-3"><span className="rounded-lg bg-zinc-100 p-2 text-zinc-700 dark:bg-white/[0.06] dark:text-zinc-300"><Activity className="h-4 w-4" /></span><div><p className="text-sm font-medium text-zinc-900 dark:text-white">Smart meter monitoring</p><p className="mt-1 text-xs leading-5 text-zinc-500 dark:text-zinc-400">{overview?.services.monitoringAvailable ? 'A monitoring provider is connected.' : 'Unavailable. Meter number lookup does not provide remote readings.'}</p></div></div>
              <div className="flex items-start gap-3 py-3"><span className="rounded-lg bg-zinc-100 p-2 text-zinc-700 dark:bg-white/[0.06] dark:text-zinc-300"><Settings2 className="h-4 w-4" /></span><div><p className="text-sm font-medium text-zinc-900 dark:text-white">Provider data</p><p className="mt-1 text-xs leading-5 text-zinc-500 dark:text-zinc-400">No live balances, usage values, or tariffs are estimated or generated.</p></div></div>
            </div>
          </section>

          <section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-white/10 dark:bg-zinc-900">
            <h2 className="font-semibold text-zinc-950 dark:text-white">{copyText('operations.meterRequests')}</h2>
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">Registration and correction requests.</p>
                {requests}
          </section>
        </div>
      </div>

      <section className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-white/10 dark:bg-zinc-900">
        <div className="border-b border-zinc-200 p-4 dark:border-white/10"><h2 className="font-semibold text-zinc-950 dark:text-white">{copyText('operations.electricityPurchases')}</h2><p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">Payment, vending, and token delivery have separate statuses.</p></div>
                {purchases}
      </section>

      {role === 'admin' && <ProviderConfiguration />}
    </div>
  );
}

function ServiceStatus({ title, available, detail }: { title: string; available: boolean; detail: string }) {
  const copyText = useTranslations();

  return <div className="flex gap-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-white/10 dark:bg-zinc-900">
    <div className={`mt-0.5 h-2.5 w-2.5 shrink-0 rounded-full ${available ? 'bg-emerald-600' : 'bg-amber-500'}`} aria-hidden="true" />
    <div><div className="flex flex-wrap items-center gap-2"><h2 className="text-sm font-semibold text-zinc-950 dark:text-white">{title}</h2><StatusPill label={available ? copyText('operations.connected') : copyText('workflow.disconnected')} tone={available ? 'good' : 'warning'} /></div><p className="mt-1 text-sm leading-5 text-zinc-600 dark:text-zinc-400">{detail}</p></div>
  </div>;
}

function Metric({ icon, label, value, loading }: { icon: React.ReactNode; label: string; value?: number; loading: boolean }) {
  return <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-white/10 dark:bg-zinc-900"><div className="flex items-center gap-2 text-zinc-500 dark:text-zinc-400">{icon}<span className="text-sm">{label}</span></div><p className="mt-3 text-2xl font-semibold tabular-nums text-zinc-950 dark:text-white">{loading ? <span className="inline-block h-7 w-12 animate-pulse rounded bg-zinc-100 dark:bg-white/[0.06]" /> : value ?? 0}</p></div>;
}

function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return <label className="block space-y-1.5 text-sm font-medium text-zinc-800 dark:text-zinc-200"><span>{label}{required && <span aria-hidden="true"> *</span>}</span>{children}</label>;
}

function LandlordRequestQueue({
  requests,
  canManage,
  reviewingRequestId,
  onReview,
}: {
  requests: Overview['requests'];
  canManage: boolean;
  reviewingRequestId: string | null;
  onReview: (id: string, status: 'approved' | 'rejected') => void;
}) {
  const copyText = useTranslations();

  if (!requests.length) {
    return <div id="electricity-requests" className={`landlord-request-queue ${landlordElectricityStyles.requestQueue}`}><p className="mt-4 text-sm text-zinc-500 dark:text-zinc-400">No meter requests are waiting for review.</p></div>;
  }

  return (
    <div id="electricity-requests" className={`landlord-request-queue ${landlordElectricityStyles.requestQueue}`}>
      {requests.map((item) => (
        <article key={item.id} className={landlordElectricityStyles.requestItem}>
          <div className={landlordElectricityStyles.requestIdentity}>
            <div>
              <strong>{item.meterNumber}{item.disco ? ` · ${item.disco}` : ''}</strong>
              <small>{formattedDate(item.createdAt)}{item.requestedBy ? ` · ${item.requestedBy.fullName}` : ''}</small>
            </div>
            <StatusPill label={readableStatus(item.status)} tone={item.status === 'rejected' ? 'bad' : item.status === 'completed' ? 'good' : 'warning'} />
          </div>
          <p className={landlordElectricityStyles.requestDetail}>{item.unitId ? 'Active unit association available.' : 'No active unit association.'}{item.reason ? ` ${item.reason}` : ''}</p>
          {canManage && item.status === 'pending' && (
            <div className={landlordElectricityStyles.requestActions}>
              <Button size="sm" variant="outline" disabled={reviewingRequestId === item.id || !item.unitId} onClick={() => onReview(item.id, 'approved')}>
                {reviewingRequestId === item.id ? copyText('common.saving') : 'Add as unverified meter'}
              </Button>
              <Button size="sm" variant="ghost" disabled={reviewingRequestId === item.id} onClick={() => onReview(item.id, 'rejected')}>
                {copyText('common.reject')}
              </Button>
              {!item.unitId && <span className={landlordElectricityStyles.requestHint}>Approval is disabled until an active unit is linked.</span>}
            </div>
          )}
        </article>
      ))}
    </div>
  );
}

function MeterRow({ meter, canSeeReadings, landlordVariant = false, canManage, onReadingSaved, onMeterValidated }: { meter: ElectricityMeter; canSeeReadings: boolean; landlordVariant?: boolean; canManage: boolean; onReadingSaved: () => void; onMeterValidated: () => void }) {
  const copyText = useTranslations();

  const [entryOpen, setEntryOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [validating, setValidating] = useState(false);
  const [disco, setDisco] = useState(meter.disco || '');
  const verificationTone = meter.verificationStatus === 'verified' ? 'good' : meter.verificationStatus === 'failed' ? 'bad' : 'warning';
  const communicationStatus = meter.connectivityStatus === 'offline' ? 'Offline' : meter.connectivityStatus === 'delayed' ? 'Delayed' : meter.connectivityStatus === 'online' ? 'Online' : 'Not reported';
  async function submitReading(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError('');
    const form = new FormData(event.currentTarget);
    try {
      await recordReading(meter.id, form);
      setEntryOpen(false);
      onReadingSaved();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to record reading');
    } finally { setSaving(false); }
  }
  async function validateMeter() {
    setValidating(true);
    setError('');
    try {
      await validatePrepaidMeter(meter.id, disco);
      onMeterValidated();
    } catch (validationError) {
      setError(validationError instanceof Error ? validationError.message : 'Unable to validate meter');
    } finally { setValidating(false); }
  }

  if (landlordVariant) {
    const verificationTone = meter.verificationStatus === 'verified' ? 'good' : meter.verificationStatus === 'failed' ? 'bad' : 'warning';
    const monitoringTone = ['active', 'connected', 'available'].includes(meter.monitoringStatus) ? 'good' : 'warning';
    const connectionTone = meter.connectivityStatus === 'online' ? 'good' : meter.connectivityStatus === 'offline' ? 'bad' : meter.connectivityStatus === 'delayed' ? 'warning' : 'neutral';
    const reading = meter.latestReading;
    const property = meter.unit
      ? `${meter.unit.buildingName ? `${meter.unit.buildingName} · ` : ''}${meter.unit.unitNumber}`
      : meter.building
        ? `${meter.building.name} · common area`
        : meter.property?.name || meter.listing?.title || meter.listing?.address || 'Property not linked';

    return (
      <article id={`electricity-meter-${meter.id}`} className="landlord-meter-row">
        <div className="landlord-meter-header">
          <div className="min-w-0">
            <div className="landlord-meter-title">
              <h3 className="landlord-meter-number">{meter.meterNumber}</h3>
              {meter.isShared && <StatusPill label="Shared" />}
              {meter.purpose && <span className="text-xs text-zinc-500 dark:text-zinc-400">{meter.purpose}</span>}
            </div>
            <p className="landlord-meter-property"><strong>{property}</strong>{meter.disco ? ` · ${meter.disco}` : ' · DisCo not provided'}</p>
          </div>
          <div className="landlord-meter-badges">
            <StatusPill label={readableStatus(meter.verificationStatus)} tone={verificationTone} />
            <StatusPill label={readableStatus(meter.connectivityStatus)} tone={connectionTone} />
          </div>
        </div>

        <div className="landlord-meter-facts">
          <div className="landlord-meter-fact"><small>DisCo</small><strong>{meter.disco || 'Not provided'}</strong></div>
          <div className="landlord-meter-fact"><small>Meter type</small><strong>{readableStatus(meter.meterType)}</strong></div>
          <div className="landlord-meter-fact"><small>Monitoring</small><span><StatusPill label={readableStatus(meter.monitoringStatus)} tone={monitoringTone} /></span></div>
          <div className="landlord-meter-fact"><small>Connection</small><span><StatusPill label={communicationStatus} tone={connectionTone} /></span></div>
          <div className="landlord-meter-fact"><small>Latest reading</small><strong>{reading ? `${reading.value.toLocaleString()} ${reading.unit}` : 'Not reported'}</strong>{reading ? <small>{readingQualityLabel[reading.quality] ?? readableStatus(reading.quality)} · {formattedDate(reading.readingAt)}</small> : meter.lastSuccessfulReading ? <small>Last successful sync · {formattedDate(meter.lastSuccessfulReading)}</small> : <small>Awaiting a reading</small>}</div>
        </div>

        {!meter.disco && (
          <div className="max-w-xs">
            <Field label="DisCo required for vending">
              <select value={disco} onChange={(event) => setDisco(event.target.value)} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
                <option value="">Select DisCo</option>
                {remitaDiscoOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </Field>
          </div>
        )}

        <div className="landlord-meter-actions">
          <Button size="sm" variant="outline" disabled={validating || meter.verificationStatus === 'verified' || (!meter.disco && !disco)} onClick={() => void validateMeter()}>
            {validating ? 'Validating…' : meter.verificationStatus === 'verified' ? 'Meter verified' : 'Validate with Remita'}
          </Button>
          {canManage && <Button size="sm" onClick={() => { setError(''); setEntryOpen((open) => !open); }}>{entryOpen ? copyText('common.close') : 'Record reading'}</Button>}
        </div>
        {error && <p role="alert" className="landlord-meter-error">{error}</p>}
        {entryOpen && canManage && <form onSubmit={submitReading} className="landlord-reading-form sm:grid-cols-3">
          <Field label="Reading (kWh)" required><Input type="number" name="value" min="0" max="1000000000" step="0.001" required /></Field>
          <Field label="Reading purpose" required><select name="type" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"><option value="manual">Manual observation</option><option value="opening">Move-in opening reading</option><option value="closing">Move-out closing reading</option></select></Field>
          <Field label={copyText('operations.notesOptional')}><Input name="note" maxLength={500} /></Field>
          <p className="landlord-reading-note sm:col-span-3">This entry is labelled manual. A move-out closing reading ends the current tenant assignment.</p>
          <div className="sm:col-span-3"><Button type="submit" size="sm" disabled={saving}>{saving ? copyText('common.saving') : 'Save reading'}</Button></div>
        </form>}
      </article>
    );
  }

  return <article className="grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start sm:p-5">
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-2"><h3 className="font-mono text-sm font-semibold tracking-wide text-zinc-950 dark:text-white">{meter.meterNumber}</h3><StatusPill label={readableStatus(meter.verificationStatus)} tone={verificationTone} />{meter.isShared && <StatusPill label="Shared" />}</div>
      <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{locationLabel(meter)}{meter.disco ? ` · ${meter.disco}` : ''}</p>
      <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">{[readableStatus(meter.meterType), meter.brand, meter.model].filter(Boolean).join(' · ')}{meter.purpose ? ` · ${meter.purpose}` : ''}</p>
    </div>
    <div className="grid grid-cols-2 gap-x-5 gap-y-2 text-sm sm:min-w-48 sm:grid-cols-1 sm:text-right">
      <div><span className="text-xs text-zinc-500 dark:text-zinc-400">Monitoring</span><p className="font-medium text-zinc-800 dark:text-zinc-200">{readableStatus(meter.monitoringStatus)}</p></div>
      <div><span className="text-xs text-zinc-500 dark:text-zinc-400">Connection</span><p className="font-medium text-zinc-800 dark:text-zinc-200">{communicationStatus}</p></div>
      {canSeeReadings && meter.latestReading && <div className="col-span-2 sm:col-span-1"><span className="text-xs text-zinc-500 dark:text-zinc-400">{readableStatus(meter.latestReading.readingType)}</span><p className="font-medium tabular-nums text-zinc-900 dark:text-white">{meter.latestReading.value.toLocaleString()} {meter.latestReading.unit}</p><p className="text-xs text-zinc-500 dark:text-zinc-400">{readingQualityLabel[meter.latestReading.quality] ?? readableStatus(meter.latestReading.quality)} · {meter.latestReading.source} · {formattedDate(meter.latestReading.readingAt)}</p></div>}
      {canSeeReadings && !meter.latestReading && <div className="col-span-2 sm:col-span-1"><span className="text-xs text-zinc-500 dark:text-zinc-400">Latest reading</span><p className="font-medium text-zinc-700 dark:text-zinc-300">{copyText('common.unavailable')}</p></div>}
      {!meter.disco && <Field label="DisCo required for vending"><select value={disco} onChange={(event) => setDisco(event.target.value)} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"><option value="">Select DisCo</option>{remitaDiscoOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>}
      <div className="col-span-2 flex flex-wrap gap-2 sm:col-span-1 sm:justify-end"><Button size="sm" variant="outline" disabled={validating || meter.verificationStatus === 'verified' || (!meter.disco && !disco)} onClick={() => void validateMeter()}>{validating ? 'Validating…' : meter.verificationStatus === 'verified' ? 'Meter verified' : 'Validate with Remita'}</Button>{canManage && <Button size="sm" variant="outline" onClick={() => { setError(''); setEntryOpen((open) => !open); }}>{entryOpen ? copyText('common.close') : 'Record reading'}</Button>}</div>
      {error && <p role="alert" className="col-span-2 text-sm text-red-700 dark:text-red-300">{error}</p>}
    </div>
    {entryOpen && canManage && <form onSubmit={submitReading} className="grid gap-3 rounded-lg bg-zinc-50 p-3 sm:col-span-2 sm:grid-cols-3 dark:bg-white/[0.03]">
      <Field label="Reading (kWh)" required><Input type="number" name="value" min="0" max="1000000000" step="0.001" required /></Field>
      <Field label="Reading purpose" required><select name="type" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"><option value="manual">Manual observation</option><option value="opening">Move-in opening reading</option><option value="closing">Move-out closing reading</option></select></Field>
      <Field label={copyText('operations.notesOptional')}><Input name="note" maxLength={500} /></Field>
      <p className="text-xs leading-5 text-zinc-500 sm:col-span-3 dark:text-zinc-400">This entry is labelled manual. A move-out closing reading ends the current tenant assignment.</p>
      <div className="sm:col-span-3"><Button type="submit" size="sm" disabled={saving}>{saving ? copyText('common.saving') : 'Save reading'}</Button></div>
    </form>}
  </article>;
}

function ElectricityPurchaseForm({ overview, available, onMessage }: { overview: Overview | null; available: boolean; onMessage: (message: string) => void }) {
  const [meterId, setMeterId] = useState('');
  const [amount, setAmount] = useState('500');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const meters = (overview?.meters ?? []).filter(canVend);
  const scrollToMeters = () => document.getElementById('electricity-meters')?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const url = await startPurchase(meterId, amount, purchaseKey());
      if (url) window.location.assign(url);
      else onMessage('This electricity payment is already in progress. Check the purchase history.');
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Unable to start electricity payment');
    } finally {
      setSaving(false);
    }
  }

  if (!overview) {
    return <section aria-busy="true" className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-white/10 dark:bg-zinc-900"><div className="h-5 w-48 animate-pulse rounded bg-zinc-100 dark:bg-white/[0.06]" /><div className="mt-3 h-4 max-w-xl animate-pulse rounded bg-zinc-100 dark:bg-white/[0.06]" /></section>;
  }

  if (!available) {
    return <section className="rounded-xl border border-amber-200 bg-amber-50/70 p-5 dark:border-amber-400/20 dark:bg-amber-500/[0.06]"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-amber-800 dark:text-amber-200">Electricity top-up</p><h3 className="mt-2 text-lg font-semibold text-zinc-950 dark:text-white">Buying is not available yet</h3><p className="mt-1 max-w-2xl text-sm leading-6 text-zinc-600 dark:text-zinc-400">The vending connection is offline in this environment. You can still register your meter and return here when the provider is connected.</p></div><StatusPill label="Unavailable" tone="warning" /></div></section>;
  }

  if (!meters.length) {
    return <section className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-5 dark:border-emerald-400/20 dark:bg-emerald-500/[0.06]"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-800 dark:text-emerald-200">Electricity top-up</p><h3 className="mt-2 text-lg font-semibold text-zinc-950 dark:text-white">Buy prepaid electricity</h3><p className="mt-1 max-w-2xl text-sm leading-6 text-zinc-600 dark:text-zinc-400">Your meter must be registered and verified before you can pay and receive a token.</p></div><StatusPill label="Setup required" tone="warning" /></div><div className="mt-5 grid gap-3 sm:grid-cols-3"><SetupStep number="01" title="Register your meter" description="Add the meter number and its DisCo." /><SetupStep number="02" title="Validate with Remita" description="Use the validation action on the meter record." /><SetupStep number="03" title="Pay and receive your token" description="Choose the verified meter and amount here." /></div><Button type="button" variant="outline" className="mt-5" onClick={scrollToMeters}>Go to meter setup</Button></section>;
  }

  return <section className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-5 dark:border-emerald-400/20 dark:bg-emerald-500/[0.06]"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-800 dark:text-emerald-200">Electricity top-up</p><h3 className="mt-2 text-lg font-semibold text-zinc-950 dark:text-white">Buy prepaid electricity</h3><p className="mt-1 max-w-2xl text-sm leading-6 text-zinc-600 dark:text-zinc-400">Pay securely, then Remita validates and vends the token. A pending result is reconciled before any retry.</p></div><StatusPill label="Ready" tone="good" /></div><form onSubmit={submit} className="mt-5 grid gap-3 sm:grid-cols-[minmax(0,1fr)_10rem_auto] sm:items-end"><Field label="Verified meter" required><select value={meterId} onChange={(event) => setMeterId(event.target.value)} required className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"><option value="">Choose meter</option>{meters.map((meter) => <option key={meter.id} value={meter.id}>{meter.meterNumber}{meter.disco ? ` · ${meter.disco}` : ''}</option>)}</select></Field><Field label="Amount (₦)" required><Input value={amount} onChange={(event) => setAmount(event.target.value)} type="number" min="500" step="1" required /></Field><Button type="submit" disabled={saving}>{saving ? 'Starting…' : 'Pay and vend'}</Button></form>{error && <p role="alert" className="mt-3 text-sm text-red-700 dark:text-red-300">{error}</p>}</section>;
}

function SetupStep({ number, title, description }: { number: string; title: string; description: string }) {
  return <div className="rounded-lg border border-emerald-200/80 bg-white/70 p-3 dark:border-emerald-400/20 dark:bg-zinc-900/40"><span className="text-xs font-semibold text-emerald-800 dark:text-emerald-200">{number}</span><p className="mt-2 text-sm font-medium text-zinc-900 dark:text-white">{title}</p><p className="mt-1 text-xs leading-5 text-zinc-600 dark:text-zinc-400">{description}</p></div>;
}

function TransactionRow({ transaction, token, busy, onReveal, onCopy, onReconcile }: { transaction: ElectricityTransaction; token?: string; busy: boolean; onReveal: () => void; onCopy: () => void; onReconcile: () => void }) {
  const copyText = useTranslations();
  const canReconcile = transaction.paymentStatus === 'paid' && transaction.vendingStatus !== 'successful';

  return <div className="grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:p-5">
    <div><div className="flex flex-wrap items-center gap-2"><span className="font-mono text-sm text-zinc-900 dark:text-white">{transaction.reference}</span><StatusPill label={`Payment ${readableStatus(transaction.paymentStatus)}`} tone={transaction.paymentStatus === 'paid' ? 'good' : transaction.paymentStatus === 'failed' ? 'bad' : 'warning'} /></div><p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">Meter {transaction.meter.meterNumber} · {formattedDate(transaction.createdAt)}</p><p className="mt-1 text-sm text-zinc-700 dark:text-zinc-300">Vending: {readableStatus(transaction.vendingStatus)} · Token: {readableStatus(transaction.tokenDeliveryStatus)}</p>{token && <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-zinc-50 p-2 dark:bg-white/[0.04]"><code className="break-all text-sm text-zinc-900 dark:text-white">{token}</code><Button variant="outline" size="sm" onClick={onCopy}><Clipboard className="mr-1.5 h-3.5 w-3.5" />{copyText('workflow.copy')}</Button></div>}</div>
    <div className="flex flex-wrap items-center gap-3 sm:justify-end"><p className="font-semibold tabular-nums text-zinc-950 dark:text-white">{transaction.currency} {Number(transaction.amount).toLocaleString()}</p>{transaction.tokenDeliveryStatus === 'delivered' && !token && <Button variant="outline" size="sm" disabled={busy} onClick={onReveal}>{busy ? 'Retrieving…' : 'Retrieve token'}</Button>}{canReconcile && <Button variant="outline" size="sm" onClick={onReconcile}>Check Remita</Button>}</div>
  </div>;
}

function ProviderConfiguration() {
  const copyText = useTranslations();

  const [providers, setProviders] = useState<Provider[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  const loadProviders = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/admin/electricity/providers', { cache: 'no-store' });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || 'Unable to load provider configuration');
      setProviders(json.data as Provider[]);
      setError('');
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load provider configuration');
    } finally { setLoading(false); }
  }, []);
  useEffect(() => { void loadProviders(); }, [loadProviders]);

  async function createProvider(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage('');
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch('/api/admin/electricity/providers', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: form.get('code'), name: form.get('name'), integrationNotes: form.get('integrationNotes') }),
      });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || 'Unable to save provider');
      event.currentTarget.reset();
      setMessage('Provider saved in disconnected state. Capabilities remain disabled.');
      await loadProviders();
    } catch (saveError) {
      setMessage(saveError instanceof Error ? saveError.message : 'Unable to save provider');
    } finally { setSaving(false); }
  }

  return <section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-white/10 dark:bg-zinc-900">
    <div className="mb-5"><div className="flex items-center gap-2"><Settings2 className="h-4 w-4 text-zinc-500" /><h2 className="font-semibold text-zinc-950 dark:text-white">Provider administration</h2></div><p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">Vending and monitoring capabilities must be confirmed separately. Credentials belong in server-side secret storage.</p></div>
    {error && <p role="alert" className="mb-3 text-sm text-red-700 dark:text-red-300">{error}</p>}
    {message && <p role="status" className="mb-3 text-sm text-zinc-700 dark:text-zinc-300">{message}</p>}
    <div className="grid gap-3 lg:grid-cols-2">
      {loading ? <div className="h-24 animate-pulse rounded-lg bg-zinc-100 dark:bg-white/[0.04]" /> : providers.map((provider) => <article key={provider.code} className="rounded-lg border border-zinc-200 p-4 dark:border-white/10"><div className="flex items-center justify-between gap-3"><div><h3 className="font-medium text-zinc-950 dark:text-white">{provider.name}</h3><p className="mt-0.5 font-mono text-xs text-zinc-500 dark:text-zinc-400">{provider.code}</p></div><StatusPill label={readableStatus(provider.status)} tone={provider.status === 'connected' ? 'good' : 'warning'} /></div><p className="mt-3 text-sm text-zinc-600 dark:text-zinc-400">{provider.integrationNotes || 'No verified provider capabilities configured.'}</p><p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">{provider.capabilities.filter((capability) => capability.enabled).length ? provider.capabilities.filter((capability) => capability.enabled).map((capability) => readableStatus(capability.capability)).join(' · ') : 'No capabilities enabled'}</p></article>)}
    </div>
    <form onSubmit={createProvider} className="mt-5 grid gap-3 rounded-lg bg-zinc-50 p-4 dark:bg-white/[0.03] sm:grid-cols-2">
      <Field label="Provider code"><Input name="code" placeholder="provider_code" required pattern="[A-Za-z0-9_-]+" maxLength={40} /></Field>
      <Field label="Provider name"><Input name="name" placeholder="Provider name" required maxLength={100} /></Field>
      <div className="sm:col-span-2"><Field label="Integration status notes"><Input name="integrationNotes" placeholder="Documentation, support, and activation notes" maxLength={2000} /></Field></div>
      <div className="sm:col-span-2"><Button type="submit" disabled={saving}>{saving ? copyText('common.saving') : 'Add disconnected provider'}</Button></div>
    </form>
  </section>;
}
