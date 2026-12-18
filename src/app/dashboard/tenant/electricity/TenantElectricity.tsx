'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import {
  ArrowRight, BadgeCheck, Check, ChevronDown, CircleAlert, Copy, House,
  LockKeyhole, Plus, RefreshCw, Search, Zap,
} from 'lucide-react';
import {
  canVend, formattedDate, locationLabel, purchaseKey, readableStatus, readingQualityLabel,
  remitaDiscoOptions, startPurchase, validatePrepaidMeter, verifyPurchase,
  type ElectricityMeter, type Overview, type PaymentResult,
} from '@/components/electricity/client';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { PurchaseHistory, PurchaseRow, resultMessage } from './Purchases';
import styles from './electricity.module.css';

type MeterFilters = {
  filteredMeters: ElectricityMeter[];
  query: string;
  search: (value: string) => void;
  status: string;
  filter: (value: string) => void;
  options: ReactNode;
};

type Props = MeterFilters & {
  overview: Overview | null;
  loading: boolean;
  error: string;
  syncedAt: Date | null;
  reload: () => Promise<void>;
  notice: string;
  notify: (text: string) => void;
  registration: ReactNode;
  requests: ReactNode;
  openRequest: () => void;
  closeRequest: () => void;
};

function eligible(meter: ElectricityMeter) {
  return canVend(meter) && meter.registrationStatus === 'active';
}

export default function TenantElectricity({
  overview, loading, error, syncedAt, reload, notice, notify, registration, requests,
  openRequest, closeRequest, ...filters
}: Props) {
  const t = useTranslations();
  const [selectedId, setSelectedId] = useState('');
  const [checking, setChecking] = useState(false);
  const [payment, setPayment] = useState<PaymentResult>();
  const [retryReference, setRetryReference] = useState('');
  const [verifyError, setVerifyError] = useState('');

  const checkPayment = useCallback(async (reference: string) => {
    setChecking(true);
    setVerifyError('');
    try {
      const result = await verifyPurchase(reference);
      setPayment(result);
      await reload();
    } catch (cause) {
      setRetryReference(reference);
      setVerifyError(cause instanceof Error ? cause.message : 'We couldn’t check your payment.');
    } finally {
      setChecking(false);
    }
  }, [reload]);

  useEffect(() => {
    const reference = new URLSearchParams(window.location.search).get('reference');
    if (!reference?.startsWith('ELECTRICITY_')) return;
    window.history.replaceState(window.history.state, '', window.location.pathname);
    void checkPayment(reference);
  }, [checkPayment]);

  const meters = overview?.meters ?? [];
  const verified = meters.filter(eligible);
  const receipt = overview?.transactions.find(item => item.id === payment?.id);
  const meter = meters.find(item => item.id === selectedId)
    ?? meters.find(item => item.meterNumber === receipt?.meter.meterNumber)
    ?? verified[0] ?? meters[0];
  const hasTokens = overview?.transactions.some(item =>
    item.id !== receipt?.id && item.paymentStatus === 'paid' && item.tokenDeliveryStatus === 'delivered');
  const location = meter ? locationLabel(meter)
    : overview?.locations.length === 1 ? overview.locations[0].label : undefined;

  return (
    <main id="main-content" className={styles.page}>
      <header className={styles.header}>
        <div>
          <h1>{t('navigation.electricity')}</h1>
          <p>Buy prepaid power or {hasTokens
            ? <a href="#electricity-history">find a previous token</a>
            : 'check your meter details'}.</p>
        </div>
        <div className={styles.sync}>
          {syncedAt && <span>Last synced <time dateTime={syncedAt.toISOString()}>
            {syncedAt.toLocaleTimeString('en-NG', { hour: 'numeric', minute: '2-digit' })}
          </time></span>}
          <button type="button" className={styles.outline} disabled={loading || checking} onClick={reload}>
            <RefreshCw size={15} aria-hidden className={loading ? 'animate-spin' : ''} />
            {t('common.refresh')}
          </button>
        </div>
        {location && <p className={styles.address}><House size={15} aria-hidden />{location}</p>}
      </header>

      {error && <div role="alert" className={styles.warning}>
        <CircleAlert size={18} aria-hidden />
        <span>{error}{overview && ' Showing the last synced details.'}</span>
        <button className={styles.outline} onClick={reload}>{t('common.tryAgain')}</button>
      </div>}
      {notice && <p role="status" className={styles.message}><Check size={17} aria-hidden />{notice}</p>}
      {checking && <p role="status" className={styles.message}>Checking your payment with Paystack…</p>}
      {verifyError && <div role="alert" className={styles.warning}>
        <span>{verifyError} Check the status before paying again.</span>
        <button className={styles.outline} onClick={() => checkPayment(retryReference)}>Check payment</button>
      </div>}
      {!checking && payment && (receipt
        ? <PurchaseRow key={receipt.id} transaction={receipt} reload={reload} featured />
        : <p role="status" className={styles.message}>{resultMessage(payment)}</p>)}

      {!overview && loading && <Skeleton />}
      {overview && <>
        <div className={styles.columns}>
          {meter ? <>
            <section id="electricity-purchase" className={styles.panel} aria-labelledby="purchase-title">
              <h2 id="purchase-title" className={styles.buyHeading}>
                <span><Zap size={20} fill="currentColor" aria-hidden /></span>Buy prepaid electricity
              </h2>
              {verified.length > 0 && overview.services.vendingAvailable && (
                <label className={styles.field}>
                  Verified meter
                  <select value={eligible(meter) ? meter.id : ''} onChange={event => setSelectedId(event.target.value)}>
                    {!eligible(meter) && <option disabled value="">Choose a verified meter</option>}
                    {verified.map(item => <option key={item.id} value={item.id}>
                      {[item.meterNumber, item.disco, verified.length > 1 && locationLabel(item)].filter(Boolean).join(' · ')}
                    </option>)}
                  </select>
                </label>
              )}
              <TopUp key={meter.id} meter={meter} available={overview.services.vendingAvailable}
                disabled={checking || loading || Boolean(verifyError || error)} reload={reload}
                validated={() => { notify('Meter verified with Remita.'); void reload(); }} />
            </section>
            <section id="electricity-meters" className={styles.meter} aria-label="Your meter">
              <div className={styles.meterHead}>
                <div className={styles.between}>
                  <h2>Your meter</h2>
                  {meters.length > 1 && <MeterPicker {...filters} limited={overview.limited} choose={setSelectedId} />}
                </div>
                <MeterNumber key={meter.id} meter={meter} />
              </div>
              <MeterDetails meter={meter} />
              <button className={styles.request} onClick={openRequest}>
                <Plus size={16} aria-hidden />Request meter record
              </button>
            </section>
          </> : <Setup overview={overview} openRequest={openRequest} />}
        </div>
        {overview.requests.length > 0 && <details className={styles.requests}>
          <summary>{t('operations.meterRequests')} ({overview.requests.length})<ChevronDown size={16} aria-hidden /></summary>
          {requests}
        </details>}
        <PurchaseHistory transactions={overview.transactions} featuredId={receipt?.id} reload={reload} />
      </>}

      <Dialog open={Boolean(registration)} onOpenChange={open => { if (!open) closeRequest(); }}>
        <DialogContent className={styles.dialog}>
          <DialogHeader>
            <DialogTitle>Request meter record</DialogTitle>
            <DialogDescription>Send a registration or correction request to your property manager.</DialogDescription>
          </DialogHeader>
          {registration}
        </DialogContent>
      </Dialog>
    </main>
  );
}

function TopUp({ meter, available, disabled, validated, reload }: {
  meter: ElectricityMeter;
  available: boolean;
  disabled: boolean;
  validated: () => void;
  reload: Props['reload'];
}) {
  const [disco, setDisco] = useState(meter.disco || '');
  const [amount, setAmount] = useState('500');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState<{ amount: string; key: string }>();
  const valid = /^\d+$/.test(amount) && Number(amount) >= 500 && Number(amount) <= 10_000_000;

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || disabled) return;
    setError('');
    setBusy(true);
    try {
      if (meter.verificationStatus !== 'verified') {
        await validatePrepaidMeter(meter.id, disco);
        validated();
      } else if (eligible(meter) && valid) {
        // Reuse the key if a network failure left the outcome of this attempt unknown.
        const key = attempt?.amount === amount ? attempt.key : purchaseKey();
        setAttempt({ amount, key });
        const url = await startPurchase(meter.id, amount, key);
        if (url) {
          window.location.assign(url);
          return;
        }
        setError('This payment is already in progress. Check your purchase history before paying again.');
        await reload();
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'We couldn’t complete this request. Try again.');
    }
    setBusy(false);
  }

  const unavailable = !available ? 'Electricity purchases are temporarily unavailable. You can still request a meter record or retrieve a previous token.'
    : meter.registrationStatus !== 'active' ? 'This meter isn’t active. Ask your property manager to check the record.'
    : meter.meterType === 'postpaid' ? 'This is a postpaid meter. Choose a prepaid meter or request a correction.'
    : meter.verificationStatus === 'verified' && !meter.vendingAvailable ? 'Purchases are unavailable for this meter. Check back later or choose another verified meter.'
    : '';

  if (unavailable) return <div className={styles.unavailable}>
    <h3>Top-up unavailable</h3><p>{unavailable}</p>
  </div>;

  const verify = meter.verificationStatus !== 'verified';
  return (
    <form className={styles.form} onSubmit={submit}>
      {verify ? <>
        <div>
          <h3>Validate your meter</h3>
          <p>Confirm meter {meter.meterNumber} with Remita before buying electricity.</p>
        </div>
        {!meter.disco && <label className={styles.field}>
          Distribution company (DisCo)
          <select required value={disco} onChange={event => setDisco(event.target.value)}>
            <option value="">Select DisCo</option>
            {remitaDiscoOptions.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
          </select>
        </label>}
      </> : <div>
        <label className={styles.field}>
          <span className={styles.between}>Amount <small>Min. ₦500</small></span>
          <span className={styles.amount}>
            <span aria-hidden>₦</span>
            <input required inputMode="numeric" aria-label="Amount in naira" autoComplete="off"
              placeholder="0" value={amount} disabled={busy} aria-invalid={!valid}
              aria-describedby={!valid ? 'amount-error' : undefined}
              onChange={event => { setAmount(event.target.value); setError(''); }} />
          </span>
        </label>
        <div className={styles.presets} role="group" aria-label="Quick amounts">
          {[500, 1000, 2000, 5000].map(value => (
            <button key={value} type="button" aria-pressed={Number(amount) === value} disabled={busy}
              onClick={() => { setAmount(String(value)); setError(''); }}>
              ₦{value.toLocaleString('en-NG')}
            </button>
          ))}
        </div>
        {!valid && <p className={styles.error} id="amount-error">Enter a whole naira amount from ₦500 to ₦10,000,000.</p>}
      </div>}
      {error && <p role="alert" className={styles.error}>{error}</p>}
      <div>
        <Button className={styles.primary} type="submit" disabled={busy || disabled || (verify ? !disco : !valid)}>
          {verify ? busy ? 'Validating…' : 'Validate meter' : busy ? 'Starting payment…' : 'Pay and get token'}
          <ArrowRight size={17} aria-hidden />
        </Button>
        <p className={styles.secure}><LockKeyhole size={14} aria-hidden />
          {verify ? 'Remita checks the meter number with your DisCo.'
            : 'Pay securely with Paystack. Your token appears once Remita confirms the purchase.'}
        </p>
      </div>
    </form>
  );
}

function MeterNumber({ meter }: { meter: ElectricityMeter }) {
  const [copied, setCopied] = useState<'yes' | 'no'>();
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(undefined), 3500);
    return () => clearTimeout(timer);
  }, [copied]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(meter.meterNumber);
      setCopied('yes');
    } catch {
      setCopied('no');
    }
  }
  return <>
    <div className={styles.number}>
      <strong>{meter.meterNumber}</strong>
      <button onClick={copy} aria-label="Copy meter number" title="Copy meter number">
        {copied === 'yes' ? <Check size={17} /> : <Copy size={17} />}
      </button>
    </div>
    <div className={styles.kind}>
      {meter.meterType === 'unknown' ? 'Type unconfirmed' : readableStatus(meter.meterType)}
      {meter.isShared && ' · Shared'}
      <span data-good={meter.verificationStatus === 'verified'}>
        {meter.verificationStatus === 'verified' && <BadgeCheck size={15} aria-hidden />}
        {meter.verificationStatus === 'verified' ? 'Verified' : 'Verification ' + meter.verificationStatus}
      </span>
    </div>
    <span role="status">{copied === 'yes' ? 'Meter number copied' : copied === 'no' ? 'Select the meter number to copy it manually.' : ''}</span>
  </>;
}

function MeterDetails({ meter }: { meter: ElectricityMeter }) {
  const reading = meter.latestReading;
  const discoName = remitaDiscoOptions.find(([key]) => key === meter.disco?.toLowerCase())?.[1];
  return <dl className={styles.facts}>
    <div><dt>Location</dt><dd>{locationLabel(meter)}</dd></div>
    <div><dt>DisCo</dt><dd>{discoName || meter.disco || 'Not provided'}</dd></div>
    <div><dt>Connection</dt><dd>{meter.connectivityStatus === 'unknown' ? 'Not reported' : readableStatus(meter.connectivityStatus)}</dd></div>
    <div><dt>Monitoring</dt><dd>{readableStatus(meter.monitoringStatus)}</dd></div>
    <div>
      <dt>Latest reading</dt>
      <dd>{reading ? <>
        {reading.value.toLocaleString('en-NG', { maximumFractionDigits: 3 })} {reading.unit}
        <small>{readableStatus(reading.readingType)} · {readingQualityLabel[reading.quality] || readableStatus(reading.quality)} · {reading.source}</small>
        <small>{formattedDate(reading.readingAt)}</small>
      </> : 'Unavailable'}</dd>
    </div>
    <div><dt>Last contact</dt><dd>{formattedDate(meter.lastCommunicationAt)}</dd></div>
    {(meter.brand || meter.model || meter.purpose) && <div><dt>Details</dt>
      <dd>{[meter.brand, meter.model, meter.purpose].filter(Boolean).join(' · ')}</dd>
    </div>}
  </dl>;
}

function MeterPicker({ filteredMeters, query, search, status, filter, options, choose, limited }: MeterFilters & {
  choose: (id: string) => void; limited: boolean;
}) {
  const [open, setOpen] = useState(false);
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger className={styles.textAction}>Switch meter <ChevronDown size={15} aria-hidden /></DialogTrigger>
    <DialogContent className={styles.dialog}>
      <DialogHeader>
        <DialogTitle>Switch meter</DialogTitle>
        <DialogDescription>{limited ? 'Showing your latest 200 meters.' : 'Choose a meter to see its details and purchase options.'}</DialogDescription>
      </DialogHeader>
      <div className={styles.filters}>
        <label><Search size={16} aria-hidden /><input aria-label="Search meters" placeholder="Search meters" value={query} onChange={event => search(event.target.value)} /></label>
        <select aria-label="Filter meter status" value={status} onChange={event => filter(event.target.value)}>{options}</select>
      </div>
      {filteredMeters.length === 0 && <p>No matching meters. Try another number or status.</p>}
      {filteredMeters.map(item => (
        <button key={item.id} className={styles.choose} onClick={() => { choose(item.id); setOpen(false); }}>
          <strong>{item.meterNumber} · {readableStatus(item.verificationStatus)}</strong>
          <span>{locationLabel(item)}{item.disco && ' · ' + item.disco}</span>
        </button>
      ))}
    </DialogContent>
  </Dialog>;
}

function Setup({ overview, openRequest }: { overview: Overview; openRequest: () => void }) {
  const pending = overview.requests.some(item => item.status === 'pending');
  const hasUnit = overview.locations.length > 0;
  return <section id="electricity-meters" className={styles.setup} aria-labelledby="setup-title">
    <div>
      <h2 id="setup-title">Buy prepaid electricity</h2>
      <p>{pending ? 'Your meter request is awaiting review. You can validate the meter once it’s linked.'
        : hasUnit ? 'Link your home’s meter to buy power and keep your tokens in one place.'
        : 'No active unit is linked. Ask your property manager to update your tenancy before requesting a meter.'}</p>
      {!overview.services.vendingAvailable && <p>Purchases are temporarily unavailable. Meter requests are still open for active units.</p>}
      <Button className={styles.primary} disabled={!hasUnit} onClick={openRequest}>
        <Plus size={17} aria-hidden />Request meter record
      </Button>
    </div>
    <ol>
      <li><strong>Register meter</strong>Send your meter number to your property manager.</li>
      <li><strong>Validate meter</strong>Confirm your meter and DisCo with Remita.</li>
      <li><strong>Buy electricity</strong>Choose an amount, pay and retrieve your token.</li>
    </ol>
  </section>;
}

function Skeleton() {
  return <div className={styles.skeleton} aria-busy="true" role="status">
    <span className="sr-only">Loading your meters and purchases…</span>
    <div className={styles.columns}>
      <div className={styles.panel}><i /><i /><i /><i /></div>
      <div className={styles.panel}><i /><i /><i /></div>
    </div>
    <div className={styles.panel}><i /><i /></div>
  </div>;
}
