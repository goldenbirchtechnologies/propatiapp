import { useState } from 'react';
import { Check, Clock3, Copy, EyeOff, ReceiptText, Ticket, X } from 'lucide-react';
import {
  checkVend, formattedDate, readableStatus, retrieveToken, verifyPurchase,
  type ElectricityTransaction, type PaymentResult,
} from '@/components/electricity/client';
import styles from './electricity.module.css';

type Reload = () => Promise<void>;

export function resultMessage(result: PaymentResult) {
  if (result.paymentStatus === 'failed') return 'Payment failed. Check your payment details before trying again.';
  if (result.paymentStatus === 'refunded' || result.paymentStatus === 'reversed') {
    return 'Payment ' + result.paymentStatus + '.';
  }
  if (result.paymentStatus !== 'paid') return 'Payment pending. Check its status before paying again.';
  if (result.tokenDeliveryStatus === 'delivered') return 'Your electricity token is ready';
  if (result.vendingStatus === 'failed') return 'Payment received, but vending failed. Check with Remita before paying again.';
  if (result.vendingStatus === 'successful') return 'Purchase confirmed. Check with Remita for your token.';
  return 'Payment received. Remita is still confirming your purchase. Please don’t pay again.';
}

function tokenStatus(status: string) {
  if (status === 'retrieval_required') return 'Awaiting retrieval';
  if (status === 'not_available') return 'Unavailable';
  return readableStatus(status);
}

export function PurchaseRow({ transaction, reload, featured }: {
  transaction: ElectricityTransaction;
  reload: Reload;
  featured?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [token, setToken] = useState('');
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [copied, setCopied] = useState(false);
  const { id, paymentStatus, vendingStatus, tokenDeliveryStatus, meter } = transaction;
  const paid = paymentStatus === 'paid';
  const ready = paid && tokenDeliveryStatus === 'delivered';
  const pending = paymentStatus === 'created' || paymentStatus === 'awaiting_payment';
  const reference = transaction.paymentReference || transaction.reference;
  const canVerify = pending && reference.startsWith('ELECTRICITY_');
  const label = ready ? 'Retrieve token' : paid ? 'Check Remita' : canVerify ? 'Check payment' : '';
  const Icon = ready ? Ticket : paid || pending ? Clock3 : X;
  const amount = new Intl.NumberFormat('en-NG', {
    style: 'currency', currency: transaction.currency, minimumFractionDigits: 0,
  }).format(Number(transaction.amount));

  async function act() {
    setBusy(true);
    setError('');
    setFeedback('');
    try {
      if (ready) {
        setToken(await retrieveToken(id));
      } else {
        const result = paid ? await checkVend(id) : await verifyPurchase(reference);
        setFeedback(resultMessage(result));
        await reload();
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'We couldn’t check this purchase. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    setError('');
    try {
      await navigator.clipboard.writeText(token);
      setCopied(true);
    } catch {
      setError('Select the token and copy it manually.');
    }
  }

  return (
    <article className={featured ? styles.receipt : styles.row}>
      {featured && <h2 role="status">{resultMessage(transaction)}</h2>}
      <div className={styles.transaction}>
        <div className={styles.purchase}>
          <span data-ready={ready}><Icon size={18} aria-hidden /></span>
          <div>
            <strong>{amount}</strong>
            <p>Meter {meter.meterNumber}</p>
            <time dateTime={transaction.createdAt}>{formattedDate(transaction.createdAt)}</time>
          </div>
        </div>
        <div className={styles.statuses}>
          <strong data-ready={ready}>Token {tokenStatus(tokenDeliveryStatus).toLowerCase()}</strong>
          <p>{pending ? 'Payment pending' : paid ? 'Paid' : 'Payment ' + paymentStatus}
            {' · Vending '}{vendingStatus === 'reconciliation_required' ? 'needs confirmation' : vendingStatus.replaceAll('_', ' ')}</p>
          <details>
            <summary>Reference</summary>
            <code>{transaction.reference}</code>
          </details>
        </div>
        {label && !(ready && token) && <button className={styles.outline} disabled={busy} onClick={act}>
          {busy ? ready ? 'Retrieving…' : 'Checking…' : label}
        </button>}
      </div>
      {ready && token && <div className={styles.token}>
        <div><strong>Electricity token</strong><code>{token}</code></div>
        <div>
          <button className={styles.outline} onClick={copy} aria-label="Copy token">
            {copied ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
            {copied ? 'Token copied' : 'Copy token'}
          </button>
          <span className="sr-only" role="status">{copied ? 'Copied to clipboard' : ''}</span>
          <button className={styles.textAction} onClick={() => { setToken(''); setCopied(false); setError(''); }}>
            <EyeOff size={16} aria-hidden />Hide token
          </button>
        </div>
      </div>}
      {feedback && !featured && <p role="status">{feedback}</p>}
      {error && <p role="alert" className={styles.error}>{error}</p>}
    </article>
  );
}

export function PurchaseHistory({ transactions, featuredId, reload }: {
  transactions: ElectricityTransaction[];
  featuredId?: string;
  reload: Reload;
}) {
  const [count, setCount] = useState(5);
  const rows = transactions.filter(item => item.id !== featuredId);
  if (featuredId && !rows.length) return null;
  return <section id="electricity-history" className={styles.history} aria-labelledby="history-title" tabIndex={-1}>
    <h2 id="history-title">{featuredId ? 'Other purchases' : 'Purchase history'}</h2>
    {!rows.length && <div className={styles.empty}>
      <ReceiptText size={24} aria-hidden />
      <div><h3>No purchases yet</h3><p>Your payments and prepaid tokens will appear here.</p></div>
    </div>}
    {rows.slice(0, count).map(item => <PurchaseRow key={item.id} transaction={item} reload={reload} />)}
    {rows.length > count && <button className={styles.textAction} onClick={() => setCount(count + 5)}>Show more purchases</button>}
  </section>;
}
