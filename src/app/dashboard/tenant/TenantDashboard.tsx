import { useTranslations, useLocale } from 'next-intl';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight, CalendarDays, Check, ChevronRight, CreditCard,
  Download, FileText, Heart, House, KeyRound, MapPin, Plus, ReceiptText,
  Search, Wrench, type LucideIcon } from 'lucide-react';
import { humanizePaymentType, localDate, localDay, money } from '@/lib/tenant-payments';
import type { TenantOverview } from './overview';
import styles from './dashboard.module.css';
import AnimatedContent from '@/components/react-bits/AnimatedContent';
import BlurText from '@/components/react-bits/BlurText';

const paymentsPath = '/dashboard/tenant/payments';
const maintenancePath = '/dashboard/tenant/maintenance';
const shortStatus: Record<string, string> = {
  in_escrow: 'In escrow',
  commission_held: 'Confirmed',
  released: 'Confirmed',
};

function Welcome({ displayName, now, lease }: TenantOverview) {
  const copyText = useTranslations();

  const firstName = displayName.trim().split(/\s+/)[0];
  const date = now.toLocaleDateString(useLocale() + '-NG', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Lagos',
  });
  return (
    <AnimatedContent className={styles.welcome} distance={24} duration={0.65} blur={6}>
      <div>
        <time dateTime={localDay(now.toISOString())}><CalendarDays size={15} />{date}</time>
        <h1>
          {copyText('dashboard.welcomeBack')}{' '}
          <BlurText text={firstName} as="span" delay={60} duration={0.45} direction="top" blur={7} distance={14} />
        </h1>
        <p>
          {lease === undefined ? copyText('dashboard.weCouldnTLoadYourLeaseDetails')
            : lease ? copyText('dashboard.hereSWhatSHappeningWithYourTenancy')
            : copyText('dashboard.noActiveLeaseYetFindAHomeOrCheckYourAgreements')}
        </p>
        <div className={styles.actions}>
          <Link className={styles.primary} href={lease ? paymentsPath : '/dashboard/tenant/search'}>
            {lease ? <><CreditCard size={16} /> {copyText('dashboard.managePayments')}</> : <><Search size={16} /> {copyText('dashboard.browseListings')}</>}
          </Link>
          <Link className={styles.link} href={lease ? maintenancePath + '/new' : '/dashboard/tenant/agreements'}>
            {lease ? copyText('dashboard.requestARepair') : copyText('navigation.myAgreements')} <ArrowRight size={15} />
          </Link>
        </div>
      </div>
    </AnimatedContent>
  );
}

function Summary({ saved, applications, reservations, requests }: TenantOverview) {
  const copyText = useTranslations();
  const regionTag = useLocale() + '-NG';

  const stats: { label: string; value?: number; href: string; icon: LucideIcon }[] = [
    { label: copyText('navigation.savedProperties'), value: saved, href: '/dashboard/tenant/saved', icon: Heart },
    { label: copyText('navigation.applications'), value: applications, href: '/dashboard/tenant/applications', icon: FileText },
    { label: copyText('navigation.reservations'), value: reservations, href: '/dashboard/tenant/reservations', icon: CalendarDays },
    { label: copyText('dashboard.openRequests'), value: requests, href: maintenancePath, icon: Wrench },
  ];
  return (
    <nav className={styles.summary} aria-label={copyText('dashboard.tenancyOverview')}>
      {stats.map(({ href, icon: Icon, label, value }) => (
        <Link href={href} key={href} className={styles.stat}>
          <span className={styles.icon}><Icon size={21} /></span>
          <span className={styles.statCopy}>
            {label}
            {value === undefined ? <small>{copyText('common.unavailable')}</small> : <strong>{value.toLocaleString(regionTag)}</strong>}
          </span>
          <ArrowUpRight aria-hidden size={16} />
        </Link>
      ))}
    </nav>
  );
}

function CurrentLease({ lease, now }: { lease: NonNullable<TenantOverview['lease']>; now: Date }) {
  const copyText = useTranslations();
  const region = useLocale() + '-NG';

  const annual = copyText('overview.annualRent');
  const monthly = copyText('overview.monthlyRent');
  const periods: Record<string, string> = {
    year: annual, yearly: annual, annually: annual, month: monthly, monthly,
    quarterly: copyText('overview.quarterlyRent'), weekly: copyText('overview.weeklyRent'),
  };
  const period = periods[lease.period || ''];
  const days = Math.ceil((Date.parse(lease.end) - now.getTime()) / 86400000);
  return (
    <section aria-label={copyText('overview.currentLease')} className={styles.lease}>
      {lease.image && <img src={lease.image} alt="" />}
      <div className={styles.property}>
        <span className={styles.active}>
          <KeyRound size={14} /> {copyText('overview.activeLease', { count: days })}
        </span>
        <h2>{lease.title}</h2>
        <p><MapPin size={14} />{lease.address}</p>
      </div>
      <div className={styles.term}>
        <div>
          <span>{period || copyText('navigation.rent')}</span>
          <strong>{lease.rent === null ? copyText('dashboard.seeAgreement') : money(lease.rent, lease.currency, region)}</strong>
        </div>
        <progress aria-label={copyText('overview.leaseElapsed')} value={lease.elapsed} max={100} />
        <div><span>{copyText('common.from')} {localDate(lease.start, region)}</span><span>{copyText('common.to')} {localDate(lease.end, region)}</span></div>
      </div>
      <div className={styles.leaseLinks}>
        <Link href={`/dashboard/tenant/agreements/${lease.id}`} className={styles.link}>{copyText('dashboard.viewAgreement')} <ChevronRight size={15} /></Link>
        {lease.pdfUrl && <a href={lease.pdfUrl} target="_blank" rel="noopener noreferrer" className={styles.link}>
          <Download size={14} /> {copyText('overview.openPDF')}
        </a>}
      </div>
    </section>
  );
}

function RecentPayments({ finance }: Pick<TenantOverview, 'finance'>) {
  const copyText = useTranslations();
  const region = useLocale() + '-NG';

  return (
    <section aria-labelledby="recent-payments" className={styles.payments}>
      <div className={styles.sectionHeading}>
        <h2 id="recent-payments">{copyText('dashboard.recentPayments')}</h2>
        <Link href={paymentsPath} className={styles.link}>{copyText('common.viewAll')} <ArrowRight size={15} /></Link>
      </div>
      {!finance || !finance.recent.length ? (
        <div className={styles.empty}>
          <span className={styles.icon}><ReceiptText size={23} /></span>
          <h3>{finance ? copyText('dashboard.noPaymentsYet') : copyText('dashboard.paymentHistoryUnavailable')}</h3>
          <p>{finance ? copyText('dashboard.yourRecentTransactionsWillAppearHere') : copyText('dashboard.openPaymentsToTryAgain')}</p>
        </div>
      ) : (
        <div className={styles.ledger}>
          <div className={styles.columns} aria-hidden="true">
            <span>{copyText('common.transaction')}</span><span>{copyText('common.date')}</span><span>{copyText('common.amount')}</span><span>{copyText('common.status')}</span>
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
                    <time dateTime={payment.createdAt}>{localDate(payment.createdAt, region)}</time>
                    <strong>{money(payment.amountKobo, payment.currency, region)}</strong>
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
  const copyText = useTranslations();
  const region = useLocale() + '-NG';

  const invoice = finance?.next;
  const next = invoice ? {
    amount: money(invoice.amountKobo, invoice.currency, region),
    label: humanizePaymentType(invoice.type),
    date: invoice.dueDate,
    href: '/dashboard/tenant/invoices',
    action: copyText('overview.invoice'),
  } : lease?.instalment ? {
    amount: money(lease.instalment.amount, lease.currency, region),
    label: copyText('overview.scheduledRent'),
    date: lease.instalment.date,
    href: `/dashboard/tenant/agreements/${lease.id}`,
    action: copyText('overview.schedule'),
  } : null;
  const overdue = next && localDay(next.date) < localDay(now.toISOString());
  return (
    <section aria-labelledby="next-payment" className={styles.next} data-due={!!finance && !!next}>
      <div className={styles.sectionHeading}>
        <h2 id="next-payment"><CreditCard size={19} /> {copyText('dashboard.nextPayment')}</h2>
        <Link href={paymentsPath} aria-label={copyText('overview.allPayments')} className={styles.link}><ArrowUpRight size={18} /></Link>
      </div>
      {!finance ? <p>{copyText('dashboard.weCouldnTLoadYourInvoices')}</p> : next ? (
        <>
          <h3>{next.amount}</h3>
          <p data-overdue={!!overdue}>
            {next.label} · {overdue ? copyText('dashboard.overdueSince') : copyText('common.due')} {localDate(next.date, region)}
          </p>
          <Link className={styles.primary} href={next.href}>
            {next.action} <ArrowRight size={15} />
          </Link>
        </>
      ) : (
        <>
          <div className={styles.clear}>
            <span><Check size={18} /></span>
            <div><h3>{copyText('dashboard.noOutstandingInvoices')}</h3><p>{copyText('dashboard.yourNextInvoiceWillAppearHere')}</p></div>
          </div>
          <Link href={paymentsPath} className={styles.link}>{copyText('dashboard.managePayments')} <ArrowRight size={15} /></Link>
        </>
      )}
    </section>
  );
}

function Maintenance({ tickets }: Pick<TenantOverview, 'tickets'>) {
  const copyText = useTranslations();

  return (
    <section className={styles.maintenance} aria-labelledby="maintenance">
      <div className={styles.sectionHeading}>
        <h2 id="maintenance"><Wrench size={18} /> {copyText('navigation.maintenance')}</h2>
        <Link href={maintenancePath} className={styles.link} aria-label={copyText('overview.viewMaintenanceRequests')}><ArrowUpRight size={18} /></Link>
      </div>
      {!tickets ? <p>{copyText('dashboard.weCouldnTLoadYourRequests')}</p> : tickets.length ? (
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
          <h3>{copyText('dashboard.noOpenRequests')}</h3>
          <p>{copyText('dashboard.reportARepairAndTrackItsProgressHere')}</p>
        </div>
      )}
      <Link className={styles.outline} href={`${maintenancePath}/new`}><Plus size={16} /> {copyText('navigation.newRequest')}</Link>
    </section>
  );
}

export default function TenantDashboard({ data }: { data: TenantOverview }) {
  const copyText = useTranslations();

  return (
    <div className={styles.dashboard}>
      <Welcome {...data} />
      {data.lease && <CurrentLease lease={data.lease} now={data.now} />}
      <Summary {...data} />
      <div className={styles.grid}>
        <div className={styles.activity}>
          <RecentPayments finance={data.finance} />
          {data.finance?.recent.length === 0 && (
            <nav className={styles.shortcuts} aria-label={copyText('dashboard.quickActions')}>
              <h2>{copyText('dashboard.quickActions')}</h2>
              <div>
                <Link href="/dashboard/tenant/wallet"><CreditCard /> {copyText('navigation.wallet')}</Link>
                <Link href="/dashboard/tenant/documents"><FileText /> {copyText('navigation.documents')}</Link>
                <Link href="/dashboard/tenant/receipts"><ReceiptText /> {copyText('navigation.receipts')}</Link>
                <Link href="/dashboard/tenant/screening"><CalendarDays /> {copyText('navigation.screening')}</Link>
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
