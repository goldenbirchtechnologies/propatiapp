import { useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { Check, Clipboard, Clock3, EyeOff, ReceiptText, Ticket, X } from 'lucide-react';
import {
  canVend, checkVend, formattedDate, purchaseKey, readableStatus, retrieveToken, startPurchase,
  type ElectricityTransaction as Transaction, type Overview,
} from '@/components/electricity/client';
import { hierarchy, paymentMessage, purchaseLocation } from '@/components/electricity/portfolio';
import { d, Sheet } from '../_people/Directory';
import { s } from '../_portfolio/Workspace';
import { FormActions } from './MeterForms';
import c from './electricity.module.css';

export function PurchaseSheet({ data, notify, close, setup }: {
  data: Overview; notify: (message: string) => void; close: () => void; setup: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [id, setId] = useState('');
  const eligible = data.meters.filter(meter => meter.registrationStatus === 'active' && canVend(meter));
  const chosen = eligible.find(meter => meter.id === id);

  async function pay(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!chosen || busy) return;
    setBusy(true);
    setError('');
    try {
      const amount = String(new FormData(event.currentTarget).get('amount'));
      const url = await startPurchase(chosen.id, amount, purchaseKey());
      if (url) window.location.assign(url);
      else {
        notify('Payment already in progress. Check Electricity purchases before paying again.');
        close();
      }
    } catch (cause) {
      setBusy(false);
      setError(cause instanceof Error ? cause.message : 'Unable to start payment.');
    }
  }
  return <Sheet formFocusFallback="electricity-buy" title="Buy electricity" description="Choose a verified prepaid meter for this purchase." busy={busy} onClose={close}>
    {!data.services.vendingAvailable ? <>
      <h3>Prepaid vending unavailable</h3>
      <p>You can still retrieve delivered tokens in Electricity purchases.</p>
      <button className={s.btn} onClick={close}>Close</button>
    </> : !eligible.length ? <>
      <h3>No eligible prepaid meters</h3>
      <p>Register and validate a prepaid meter with Remita. Purchases require an active meter with vending available.</p>
      <button className={s.btn} onClick={setup}>Go to meter register</button>
    </> : <form onSubmit={pay} className={`${d.form} ${c.form}`}>
      <fieldset disabled={busy}>
        <label>Verified meter *
          <select required value={id} onChange={event => setId(event.target.value)}>
            <option value="">Choose meter</option>
            {eligible.map(meter => <option key={meter.id} value={meter.id}>
              {[meter.meterNumber, meter.disco, ...hierarchy(meter)].filter(Boolean).join(' · ')}
            </option>)}
          </select>
          {chosen && <small>{hierarchy(chosen).join(' · ')}</small>}
        </label>
        <label>Amount (₦) *
          <input required type="number" inputMode="numeric" min="500" max="10000000" step="1" defaultValue="500" name="amount" />
        </label>
        <p>Pay through Paystack for a Remita token. Check any pending purchase before paying again.</p>
      </fieldset>
      <FormActions busy={busy} disabled={!chosen} error={error} close={close} action={busy ? 'Starting…' : 'Pay and vend'} />
    </form>}
  </Sheet>;
}

type Reload = () => Promise<void>;

function Purchase({ item, location, reload }: { item: Transaction; location: string; reload: Reload }) {
  const [busy, setBusy] = useState(false);
  const [token, setToken] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const { paymentStatus, vendingStatus, tokenDeliveryStatus } = item;
  const paid = paymentStatus === 'paid';
  const ready = tokenDeliveryStatus === 'delivered';
  const reconcile = paid && !ready;
  const failed = paymentStatus === 'failed' || vendingStatus === 'failed';
  const pending = reconcile || paymentStatus === 'created' || paymentStatus === 'awaiting_payment';
  const Icon = failed ? X : ready ? Check : pending ? Clock3 : ReceiptText;
  const amount = new Intl.NumberFormat('en-NG', { style: 'currency', currency: item.currency, minimumFractionDigits: 0 }).format(Number(item.amount));
  async function check() {
    if (busy) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      if (ready) setToken(await retrieveToken(item.id));
      else if (reconcile) {
        const result = await checkVend(item.id);
        if (result.vendingStatus === 'failed') setError(paymentMessage(result));
        else setMessage(paymentMessage(result));
        await reload();
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to check this purchase.');
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    setError('');
    setMessage('');
    try {
      await navigator.clipboard.writeText(token);
      setMessage('Token copied to clipboard.');
    } catch {
      setError('Select the token and copy it manually.');
    }
  }

  return <article className={c.transaction} data-pending={pending} aria-label={'Purchase ' + item.reference}>
    <div className={c.order}>
      <span data-tone={failed ? 'error' : pending ? 'warn' : ready ? 'good' : undefined}><Icon size={16} /></span>
      <div>
        <h3>{amount}</h3>
        <time dateTime={item.createdAt}>{formattedDate(item.createdAt)}</time>
      </div>
    </div>
    <div className={c.reference}>
      <strong>Meter {item.meter.meterNumber}</strong>
      {location && <small>{location}</small>}
      <small>Ref. <code>{item.reference}</code></small>
    </div>
    <dl className={c.progress}>
      <div><dt>Payment</dt><dd data-tone={paid ? 'good' : paymentStatus === 'failed' ? 'error' : pending ? 'warn' : undefined}>{readableStatus(paymentStatus)}</dd></div>
      <div><dt>Vending</dt><dd data-tone={vendingStatus === 'failed' ? 'error' : vendingStatus === 'successful' ? 'good' : reconcile ? 'warn' : undefined}>{readableStatus(vendingStatus)}</dd></div>
      <div><dt>Token</dt><dd data-tone={ready ? 'good' : reconcile ? 'warn' : undefined}>{readableStatus(tokenDeliveryStatus)}</dd></div>
    </dl>
    <div className={c.rowActions}>
      {ready && !token && <button disabled={busy} className={s.btn} onClick={check}>
        <Ticket size={15} />{busy ? 'Retrieving…' : 'Retrieve token'}
      </button>}
      {reconcile && <button disabled={busy} className={s.btn} onClick={check}>{busy ? 'Checking…' : 'Check Remita'}</button>}
    </div>
    {ready && token && <div className={c.token}>
      <code>{token}</code>
      <button className={s.btn} onClick={copy}><Clipboard size={15} />Copy token</button>
      <button className={s.link} onClick={() => { setToken(''); setError(''); setMessage(''); }}><EyeOff size={15} />Hide token</button>
    </div>}
    {message && <p role="status" className={c.success}>{message}</p>}
    {error && <p role="alert" className={c.error}>{error}</p>}
  </article>;
}

export function Purchases({ data, reload }: { data: Overview; reload: Reload }) {
  const t = useTranslations();
  const [limit, setLimit] = useState(5);
  const { transactions } = data;
  return <section aria-labelledby="purchases-title" className={`${c.panel} ${c.purchases}`}>
    <header className={c.head}>
      <h2 id="purchases-title"><ReceiptText size={18} />{t('operations.electricityPurchases')}</h2>
      {transactions.length > 0 && <span>Check pending purchases before paying again.</span>}
    </header>
    {transactions.length === 0 && <div className={c.empty}>
      <ReceiptText size={22} /><h3>No purchases yet</h3>
      <p>Your payments, vending updates and delivered tokens will appear here.</p>
    </div>}
    {transactions.slice(0, limit).map(item => <Purchase key={item.id} item={item} reload={reload}
      location={purchaseLocation(data.meters, item.meter.meterNumber)} />)}
    {transactions.length > limit && <button className={c.more} onClick={() => setLimit(limit + 5)}>Show more purchases ({transactions.length - limit})</button>}
  </section>;
}
