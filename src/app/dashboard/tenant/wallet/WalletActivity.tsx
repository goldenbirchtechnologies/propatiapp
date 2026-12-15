'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, ChevronLeft, ChevronRight, RefreshCw, Search, SearchX } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { localDate } from '@/lib/tenant-payments';
import {
  canCheckStatus, formatMoney, PAGE_SIZE, transactionStatuses, transactionTypes,
  type ActivityPage, type WalletEntry,
} from '@/lib/tenant-wallet';
import styles from './wallet.module.css';

function EmptyWallet() {
  const copyText = useTranslations();

  return (
    <div className={styles.empty}>
      <svg viewBox="0 0 168 116" width="156" height="108" fill="none" aria-hidden>
        <ellipse cx="84" cy="105" rx="61" ry="5.5" fill="#75b89e" opacity=".22" />
        <circle cx="84" cy="57" r="52" fill="#82dcb1" opacity=".15" />
        <g strokeLinecap="round" strokeLinejoin="round">
          <path d="M39 51q-1-9 8-12l66-13q8-2 9 7v45H39Z" fill="#124e42" />
          <g transform="rotate(-21 72 40)">
            <rect x="47" y="16" width="56" height="51" rx="4" fill="#9ae2bc" stroke="#18765d" strokeWidth="2" />
            <path d="M52 58V27q7 0 7-6h32q0 6 7 6v30" stroke="#45aa7e" strokeWidth="2" />
            <circle cx="75" cy="39" r="11" fill="#44a97e" />
          </g>
          <path d="m65 52 25-38q2-3 6-1l32 20q3 2 1 5l-22 30Z" fill="#effff2" stroke="#227b61" strokeWidth="2" />
          <path d="m85 36 10-15 26 16-10 15" fill="#bcead0" />
          <path d="M39 45q1 6 10 6h70q7 0 7 8v35q0 9-9 9H49q-10 0-10-10Z" fill="#13725d" stroke="#0c594a" strokeWidth="2" />
          <path d="M45 59h72v37H45z" stroke="#73cfaa" strokeDasharray="3 4" opacity=".65" />
          <path d="M104 67h24q3 0 3 3v14q0 3-3 3h-24a10 10 0 0 1 0-20Z" fill="#83d8ae" stroke="#0c594a" strokeWidth="2" />
          <circle cx="105" cy="77" r="3.5" fill="#0c594a" />
          <circle cx="42" cy="87" r="18" fill="#ffdc8b" stroke="#c48623" strokeWidth="2" />
          <circle cx="42" cy="87" r="14" stroke="#dfa742" strokeWidth="1.5" />
          <path d="M37 95V79l10 16V79M34 85h16m-16 4h16" stroke="#935b12" strokeWidth="2.15" />
          <path d="M23 37v10m-5-5h10m114 14v7m-3.5-3.5h7" stroke="#41ad89" strokeWidth="2.5" />
          <path d="M131 12v10m-5-5h10" stroke="#efb451" strokeWidth="2.5" />
        </g>
      </svg>
      <h3>{copyText('workflow.emptyTransactions')}</h3>
      <p>Make your first deposit to start using your wallet.</p>
    </div>
  );
}

function Entry({ item, onCheck }: { item: WalletEntry; onCheck: (reference: string) => void }) {
  const copyText = useTranslations();

  const [open, setOpen] = useState(false);
  const inbound = item.direction === 'in';
  const Icon = inbound || (!item.direction && item.type === 'deposit') ? ArrowDownLeft
    : item.direction === 'out' || item.type === 'withdrawal' ? ArrowUpRight : ArrowLeftRight;
  const title = item.description || transactionTypes[item.type];
  const amount = formatMoney(item.amount, item.currency);
  const date = localDate(item.createdAt);
  const time = new Date(item.createdAt).toLocaleTimeString('en-GB', {
    hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Lagos',
  });
  return (
    <li>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <button type="button" className={styles.entry}>
            <span className={inbound ? styles.incoming : styles.outgoing}><Icon size={18} /></span>
            <span className={styles.description}>
              <strong>{title}</strong>
              <time dateTime={item.createdAt}>{date} · {time} WAT</time>
            </span>
            <span className={styles.status} data-status={item.status}>{transactionStatuses[item.status]}</span>
            <strong className={styles.value} data-credit={inbound}>
              {inbound ? '+' : item.direction === 'out' ? '−' : ''}{amount}
            </strong>
            <ChevronRight size={16} />
          </button>
        </DialogTrigger>
        <DialogContent className={styles.modal}>
          <DialogHeader>
            <DialogTitle>Transaction details</DialogTitle>
            <DialogDescription>{title}</DialogDescription>
          </DialogHeader>
          <dl className={styles.details}>
            <div><dt>{copyText('common.amount')}</dt><dd>{amount}</dd></div>
            <div><dt>{copyText('common.status')}</dt><dd>{transactionStatuses[item.status]}</dd></div>
            <div><dt>{copyText('common.type')}</dt><dd>{transactionTypes[item.type]}</dd></div>
            <div><dt>Wallet fee</dt><dd>{formatMoney(item.fee, item.currency)}</dd></div>
            <div><dt>{copyText('common.date')}</dt><dd>{date} · {time} WAT</dd></div>
            <div><dt>{copyText('common.channel')}</dt><dd>{item.channel === 'paystack' ? 'Paystack' : item.channel?.replaceAll('_', ' ') || copyText('common.notRecorded')}</dd></div>
            <div><dt>{item.reference ? copyText('common.reference') : 'Transaction ID'}</dt><dd><code>{item.reference || item.id}</code></dd></div>
          </dl>
          {item.status === 'pending' && canCheckStatus(item.reference) && (
            <button type="button" className={styles.primary} onClick={() => { setOpen(false); onCheck(item.reference!); }}>
              <RefreshCw size={15} /> {copyText('operations.checkStatus')}
            </button>
          )}
        </DialogContent>
      </Dialog>
    </li>
  );
}

const defaults = { q: '', type: '', status: '', month: '', page: 1 };

export default function WalletActivity({ initial, onRefresh, refreshing, onCheck }: {
  initial: ActivityPage;
  onRefresh: () => void;
  refreshing: boolean;
  onCheck: (reference: string) => void;
}) {
  const copyText = useTranslations();

  const [filters, setFilters] = useState(defaults);
  const [matches, setMatches] = useState<ActivityPage | null>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(false);
  const { q, type, status, month, page } = filters;
  const filtered = !!(q || type || status || month);
  const change = (update: Partial<typeof defaults>) => setFilters(current => ({ ...current, page: 1, ...update }));

  useEffect(() => {
    setFailed(false);
    setMatches(null);
    if (!filtered && page === 1) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const controller = new AbortController();
    const params = new URLSearchParams({ q, type, status, month, page: String(page) });
    const timer = setTimeout(async () => {
      try {
        const response = await fetch('/api/wallet/tenant/activity?' + params, { cache: 'no-store', signal: controller.signal });
        if (!response.ok) throw new Error();
        const data = await response.json() as ActivityPage;
        if (!controller.signal.aborted) setMatches(data);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, q ? 250 : 0);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [q, type, status, month, page, filtered, initial]);

  const { items, total } = matches ?? initial;
  return (
    <section className={styles.activity} aria-labelledby="activity-title">
      <div className={styles.sectionHeading}>
        <h2 id="activity-title">Transaction history</h2>
        <button type="button" className={styles.textButton} disabled={refreshing} onClick={onRefresh}>
          <RefreshCw size={15} className={refreshing ? 'motion-safe:animate-spin' : ''} />
          {refreshing ? 'Refreshing…' : copyText('common.refresh')}
        </button>
      </div>
      {initial.total === 0 ? <EmptyWallet /> : (
        <>
          <div className={styles.filters}>
            <label>
              <Search size={17} />
              <input type="search" aria-label="Search wallet activity" placeholder={copyText('operations.searchTransactions')} maxLength={120}
                value={q} onChange={event => change({ q: event.target.value })} />
            </label>
            <select aria-label={copyText('workflow.transaction')} value={type} onChange={event => change({ type: event.target.value })}>
              <option value="">{copyText('common.allTypes')}</option>
              {Object.entries(transactionTypes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
            <select aria-label="Transaction status" value={status} onChange={event => change({ status: event.target.value })}>
              <option value="">{copyText('common.allStatuses')}</option>
              {Object.entries(transactionStatuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
            <label className={styles.month}>
              {!month && <span aria-hidden>{copyText('operations.allMonths')}</span>}
              <input type="month" aria-label="Transaction month" value={month} onChange={event => change({ month: event.target.value })} />
            </label>
            {filtered && <button type="button" className={styles.textButton} onClick={() => setFilters(defaults)}>{copyText('common.clearFilters')}</button>}
          </div>
          {loading ? <p role="status" className={styles.empty}>Searching transactions…</p>
            : failed ? <p role="alert" className={styles.empty}>We couldn’t load transactions. Use Refresh to try again.</p>
            : !items.length ? (
              <div className={styles.empty} role="status">
                <SearchX size={26} />
                <h3>No matching transactions</h3>
                <p>Try another search or clear the filters.</p>
              </div>
            ) : (
              <ul>{items.map(item => <Entry key={item.id} item={item} onCheck={onCheck} />)}</ul>
            )}
          {!loading && !failed && total > PAGE_SIZE && (
            <div className={styles.pages}>
              <span>{(page - 1) * PAGE_SIZE + 1}–{Math.min(total, page * PAGE_SIZE)} of {total}</span>
              <button disabled={page === 1} onClick={() => change({ page: page - 1 })} type="button"><ChevronLeft size={16} /> {copyText('common.previous')}</button>
              <button disabled={page * PAGE_SIZE >= total} onClick={() => change({ page: page + 1 })} type="button">{copyText('common.next')} <ChevronRight size={16} /></button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
