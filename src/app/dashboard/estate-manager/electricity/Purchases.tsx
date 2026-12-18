import { useState, type FormEvent } from 'react';
import { Clock3, Copy, EyeOff, ReceiptText, Ticket, X, Zap } from 'lucide-react';
import {
  canVend, checkVend, formattedDate, purchaseKey, readableStatus, retrieveToken, startPurchase,
  type ElectricityTransaction as Transaction, type Overview,
} from '@/components/electricity/client';
import { hierarchy, paymentMessage, purchaseLocation } from './portfolio';
import { PowerSheet, FormActions } from './MeterForms';
import s from './power.module.css';

export function PurchaseSheet({ data, close, notify, setup }: {
  data: Overview; close: () => void; notify: (text: string) => void; setup: () => void;
}) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [id, setId] = useState('');
  const meters = data.meters.filter(meter => canVend(meter) && meter.registrationStatus === 'active');
  const chosen = meters.find(meter => meter.id === id);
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
        notify('This payment is already in progress. Check Electricity purchases before paying again.');
        close();
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to start electricity payment.');
      setBusy(false);
    }
  }

  return (
    <PowerSheet title="Buy electricity" description="Prepaid electricity for a verified meter." close={close} busy={busy}>
      {!data.services.vendingAvailable ? <div className={s.details}>
        <h3>Prepaid vending unavailable</h3>
        <p>Purchases will resume when a provider connects. You can still retrieve delivered tokens in Electricity purchases.</p>
        <button className={s.outline} onClick={close}>Close</button>
      </div> : !meters.length ? <div className={s.details}>
        <h3>No eligible prepaid meters</h3>
        <p>Register a prepaid meter and validate it with Remita. Only active meters with vending available can receive tokens.</p>
        <button className={s.outline} onClick={setup}>Go to meter register</button>
      </div> : <form onSubmit={pay}>
        <fieldset disabled={busy}>
          <legend>Purchase details</legend>
          <label>Verified meter *
            <select required value={id} onChange={event => setId(event.target.value)}>
              <option value="">Choose meter</option>
              {meters.map(m => <option value={m.id} key={m.id}>{[m.meterNumber, m.disco, ...hierarchy(m)].filter(Boolean).join(' · ')}</option>)}
            </select>
          </label>
          {chosen && <p>{hierarchy(chosen).join(' · ')}</p>}
          <label>Amount (₦) *<input type="number" inputMode="numeric" min="500" max="10000000" step="1" name="amount" defaultValue="500" required /></label>
          <p>Pay through Paystack. Remita will issue the token after payment. Check any pending purchase before paying again.</p>
        </fieldset>
        <FormActions close={close} busy={busy} disabled={!chosen} error={error} action={busy ? 'Starting…' : 'Pay and vend'} />
      </form>}
    </PowerSheet>
  );
}

type Reload = () => Promise<void>;

function Purchase({ item, location, reload }: { item: Transaction; location: string; reload: Reload }) {
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const { paymentStatus, vendingStatus, tokenDeliveryStatus } = item;
  const paid = paymentStatus === 'paid';
  const ready = paid && tokenDeliveryStatus === 'delivered';
  const failed = paymentStatus === 'failed' || vendingStatus === 'failed';
  const reconcile = paid && !ready;
  const Icon = failed ? X : ready ? Ticket : Clock3;
  const amount = new Intl.NumberFormat('en-NG', {
    style: 'currency', currency: item.currency, minimumFractionDigits: 0,
  }).format(Number(item.amount));

  async function check() {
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
    try {
      await navigator.clipboard.writeText(token);
      setMessage('Token copied to clipboard.');
    } catch {
      setError('Select the token and copy it manually.');
    }
  }
  return (
    <article className={s.purchase}>
      <div className={s.transaction}>
        <div className={s.amount}>
          <span className={s.badge} data-tone={failed ? 'error' : ready ? 'good' : 'warning'}><Icon size={18} aria-hidden /></span>
          <div><h3>{amount}</h3><time dateTime={item.createdAt}>{formattedDate(item.createdAt)}</time></div>
        </div>
        <div><strong>Meter {item.meter.meterNumber}</strong><p>{location || 'Location unavailable'}</p></div>
        <div>
          <strong data-tone={failed ? 'error' : ready ? 'good' : 'warning'}>
            {paid ? 'Paid' : 'Payment ' + readableStatus(paymentStatus).toLowerCase()}
            {' · Vending '}{readableStatus(vendingStatus).toLowerCase()}
          </strong>
          <p>Token {readableStatus(tokenDeliveryStatus).toLowerCase()}</p>
        </div>
        {ready && !token && <button className={s.outline} disabled={busy} onClick={check}>{busy ? 'Retrieving…' : 'Retrieve token'}</button>}
        {reconcile && <button className={s.outline} disabled={busy} onClick={check}>{busy ? 'Checking…' : 'Check Remita'}</button>}
      </div>
      <p className={s.reference}>Reference · {item.reference}</p>
      {ready && token && <div className={s.token}>
        <code>{token}</code>
        <button className={s.outline} onClick={copy}><Copy size={15} aria-hidden />Copy token</button>
        <button className={s.link} onClick={() => { setToken(''); setMessage(''); setError(''); }}><EyeOff size={15} aria-hidden />Hide token</button>
      </div>}
      {message && <p className={s.feedback} role="status">{message}</p>}
      {error && <p className={s.error} role="alert">{error}</p>}
    </article>
  );
}

export function Purchases({ data, reload, buy }: { data: Overview; reload: Reload; buy: () => void }) {
  const [count, setCount] = useState(5);
  return (
    <section className={s.purchases} id="electricity-purchase" aria-labelledby="purchases-title">
      <header className={s.split}>
        <h2 id="purchases-title">Electricity purchases</h2>
        <button className={s.link} onClick={buy}><Zap size={15} aria-hidden />Buy electricity</button>
      </header>
      {!data.transactions.length && <div className={s.empty}>
        <ReceiptText size={24} aria-hidden /><h3>No purchases yet</h3><p>Your payments and token deliveries will appear here.</p>
      </div>}
      {data.transactions.slice(0, count).map(item => <Purchase item={item} key={item.id} reload={reload}
        location={purchaseLocation(data.meters, item.meter.meterNumber)} />)}
      {data.transactions.length > count && <button className={s.more} onClick={() => setCount(count + 5)}>Show more purchases</button>}
    </section>
  );
}
