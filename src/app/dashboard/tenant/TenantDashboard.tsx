import Link from 'next/link';
import { ArrowRight, ArrowUpRight, CalendarDays, Check, ChevronRight, CreditCard,
  Download, FileText, Heart, House, KeyRound, MapPin, Plus, ReceiptText,
  Search, Wrench, type LucideIcon } from 'lucide-react';
import { humanizePaymentType, localDate, localDay, money } from '@/lib/tenant-payments';
import type { TenantOverview } from './overview';
import styles from './dashboard.module.css';

const paymentsPath = '/dashboard/tenant/payments';
const maintenancePath = '/dashboard/tenant/maintenance';
const shortStatus: Record<string, string> = {
  in_escrow: 'In escrow',
  commission_held: 'Confirmed',
  released: 'Confirmed',
};

function Welcome({ displayName, now, lease }: TenantOverview) {
  const firstName = displayName.trim().split(/\s+/)[0];
  const date = now.toLocaleDateString('en-GB', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Lagos',
  });
  return (
    <header className={styles.welcome}>
      <div>
        <time dateTime={localDay(now.toISOString())}><CalendarDays size={15} />{date}</time>
        <h1>Welcome back, <span>{firstName}</span></h1>
        <p>
          {lease === undefined ? 'We couldn’t load your lease details.'
            : lease ? 'Here’s what’s happening with your tenancy.'
            : 'No active lease yet. Find a home or check your agreements.'}
        </p>
        <div className={styles.actions}>
          <Link className={styles.primary} href={lease ? paymentsPath : '/dashboard/tenant/search'}>
            {lease ? <><CreditCard size={16} /> Manage payments</> : <><Search size={16} /> Browse listings</>}
          </Link>
          <Link className={styles.link} href={lease ? maintenancePath + '/new' : '/dashboard/tenant/agreements'}>
            {lease ? 'Request a repair' : 'My agreements'} <ArrowRight size={15} />
          </Link>
        </div>
      </div>
    </header>
  );
}

function Summary({ saved, applications, reservations, requests }: TenantOverview) {
  const stats: { label: string; value?: number; href: string; icon: LucideIcon }[] = [
    { label: 'Saved properties', value: saved, href: '/dashboard/tenant/saved', icon: Heart },
    { label: 'Applications', value: applications, href: '/dashboard/tenant/applications', icon: FileText },
    { label: 'Reservations', value: reservations, href: '/dashboard/tenant/reservations', icon: CalendarDays },
    { label: 'Open requests', value: requests, href: maintenancePath, icon: Wrench },
  ];
  return (
    <nav className={styles.summary} aria-label="Tenancy overview">
      {stats.map(({ href, icon: Icon, label, value }) => (
        <Link href={href} key={href} className={styles.stat}>
          <span className={styles.icon}><Icon size={21} /></span>
          <span className={styles.statCopy}>
            {label}
            {value === undefined ? <small>Unavailable</small> : <strong>{value.toLocaleString('en-NG')}</strong>}
          </span>
          <ArrowUpRight aria-hidden size={16} />
        </Link>
      ))}
    </nav>
  );
}

function CurrentLease({ lease, now }: { lease: NonNullable<TenantOverview['lease']>; now: Date }) {
  const periods: Record<string, string> = {
    year: 'Annual', yearly: 'Annual', annually: 'Annual', month: 'Monthly', monthly: 'Monthly',
    quarterly: 'Quarterly', weekly: 'Weekly',
  };
  const period = periods[lease.period || ''];
  const days = Math.ceil((Date.parse(lease.end) - now.getTime()) / 86400000);
  return (
    <section aria-label="Current lease" className={styles.lease}>
      {lease.image && <img src={lease.image} alt="" />}
      <div className={styles.property}>
        <span className={styles.active}>
          <KeyRound size={14} /> Active lease · {days === 1 ? '1 day left' : `${days} days left`}
        </span>
        <h2>{lease.title}</h2>
        <p><MapPin size={14} />{lease.address}</p>
      </div>
      <div className={styles.term}>
        <div>
          <span>{period ? `${period} rent` : 'Rent'}</span>
          <strong>{lease.rent === null ? 'See agreement' : money(lease.rent, lease.currency)}</strong>
        </div>
        <progress aria-label="Lease elapsed" value={lease.elapsed} max={100} />
        <div><span>From {localDate(lease.start)}</span><span>To {localDate(lease.end)}</span></div>
      </div>
      <div className={styles.leaseLinks}>
        <Link href={`/dashboard/tenant/agreements/${lease.id}`} className={styles.link}>View agreement <ChevronRight size={15} /></Link>
        {lease.pdfUrl && <a href={lease.pdfUrl} target="_blank" rel="noopener noreferrer" className={styles.link}>
          <Download size={14} /> Open PDF
        </a>}
      </div>
    </section>
  );
}

function RecentPayments({ finance }: Pick<TenantOverview, 'finance'>) {
  return (
    <section aria-labelledby="recent-payments" className={styles.payments}>
      <div className={styles.sectionHeading}>
        <h2 id="recent-payments">Recent payments</h2>
        <Link href={paymentsPath} className={styles.link}>View all <ArrowRight size={15} /></Link>
      </div>
      {!finance || !finance.recent.length ? (
        <div className={styles.empty}>
          <span className={styles.icon}><ReceiptText size={23} /></span>
          <h3>{finance ? 'No payments yet' : 'Payment history unavailable'}</h3>
          <p>{finance ? 'Your recent transactions will appear here.' : 'Open payments to try again.'}</p>
        </div>
      ) : (
        <div className={styles.ledger}>
          <div className={styles.columns} aria-hidden="true">
            <span>Transaction</span><span>Date</span><span>Amount</span><span>Status</span>
          </div>
          <ul>
            {finance.recent.map((payment) => {
              const Icon = payment.type === 'short_let' ? CalendarDays : payment.type === 'rent' ? House : ReceiptText;
              return (
                <li key={payment.id}>
                  <Link href={`${paymentsPath}?transaction=${encodeURIComponent(payment.id)}`} className={styles.row}>
                    <span className={styles.description}>
                      <span className={styles.icon}><Icon size={17} /></span>
                      <span>
                        <strong>{humanizePaymentType(payment.type)}</strong>
                        <small title={payment.property}>{payment.property}</small>
                      </span>
                    </span>
                    <time dateTime={payment.createdAt}>{localDate(payment.createdAt)}</time>
                    <strong>{money(payment.amountKobo, payment.currency)}</strong>
                    <span className={styles.status} data-status={payment.status}>
                      {shortStatus[payment.status] || humanizePaymentType(payment.status)}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}

function NextPayment({ finance, now, lease }: TenantOverview) {
  const invoice = finance?.next;
  const next = invoice ? {
    amount: money(invoice.amountKobo, invoice.currency),
    label: humanizePaymentType(invoice.type),
    date: invoice.dueDate,
    href: '/dashboard/tenant/invoices',
    action: 'Review invoice',
  } : lease?.instalment ? {
    amount: money(lease.instalment.amount, lease.currency),
    label: 'Scheduled rent',
    date: lease.instalment.date,
    href: `/dashboard/tenant/agreements/${lease.id}`,
    action: 'View schedule',
  } : null;
  const overdue = next && localDay(next.date) < localDay(now.toISOString());
  return (
    <section aria-labelledby="next-payment" className={styles.next} data-due={!!finance && !!next}>
      <div className={styles.sectionHeading}>
        <h2 id="next-payment"><CreditCard size={19} /> Next payment</h2>
        <Link href={paymentsPath} aria-label="All payments" className={styles.link}><ArrowUpRight size={18} /></Link>
      </div>
      {!finance ? <p>We couldn’t load your invoices.</p> : next ? (
        <>
          <h3>{next.amount}</h3>
          <p data-overdue={!!overdue}>
            {next.label} · {overdue ? 'Overdue since' : 'Due'} {localDate(next.date)}
          </p>
          <Link className={styles.primary} href={next.href}>
            {next.action} <ArrowRight size={15} />
          </Link>
        </>
      ) : (
        <>
          <div className={styles.clear}>
            <span><Check size={18} /></span>
            <div><h3>No outstanding invoices</h3><p>Your next invoice will appear here.</p></div>
          </div>
          <Link href={paymentsPath} className={styles.link}>Manage payments <ArrowRight size={15} /></Link>
        </>
      )}
    </section>
  );
}

function Maintenance({ tickets }: Pick<TenantOverview, 'tickets'>) {
  return (
    <section className={styles.maintenance} aria-labelledby="maintenance">
      <div className={styles.sectionHeading}>
        <h2 id="maintenance"><Wrench size={18} /> Maintenance</h2>
        <Link href={maintenancePath} className={styles.link} aria-label="View maintenance requests"><ArrowUpRight size={18} /></Link>
      </div>
      {!tickets ? <p>We couldn’t load your requests.</p> : tickets.length ? (
        <ul>
          {tickets.map((ticket) => (
            <li key={ticket.id}>
              <Link href={`${maintenancePath}/${ticket.id}`}>
                <span>
                  <strong>{ticket.title}</strong>
                  <small>{humanizePaymentType(ticket.status)} · {ticket.priority} priority</small>
                </span>
                <ChevronRight size={16} />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div>
          <h3>No open requests</h3>
          <p>Report a repair and track its progress here.</p>
        </div>
      )}
      <Link className={styles.outline} href={`${maintenancePath}/new`}><Plus size={16} /> New request</Link>
    </section>
  );
}

export default function TenantDashboard({ data }: { data: TenantOverview }) {
  return (
    <div className={styles.dashboard}>
      <Welcome {...data} />
      {data.lease && <CurrentLease lease={data.lease} now={data.now} />}
      <Summary {...data} />
      <div className={styles.grid}>
        <div className={styles.activity}>
          <RecentPayments finance={data.finance} />
          {data.finance?.recent.length === 0 && (
            <nav className={styles.shortcuts} aria-label="Quick actions">
              <h2>Quick actions</h2>
              <div>
                <Link href="/dashboard/tenant/wallet"><CreditCard /> Wallet</Link>
                <Link href="/dashboard/tenant/documents"><FileText /> Documents</Link>
                <Link href="/dashboard/tenant/receipts"><ReceiptText /> Receipts</Link>
                <Link href="/dashboard/tenant/screening"><CalendarDays /> Screening</Link>
              </div>
            </nav>
          )}
        </div>
        <div className={styles.side}>
          <NextPayment {...data} />
          <Maintenance tickets={data.tickets} />
        </div>
      </div>
    </div>
  );
}
