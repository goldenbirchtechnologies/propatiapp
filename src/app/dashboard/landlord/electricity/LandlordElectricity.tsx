'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import {
  Activity,
  AlertTriangle,
  BadgeCheck,
  Cable,
  ChevronRight,
  Gauge,
  Inbox,
  Plus,
  Receipt,
  RefreshCw,
  Zap,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { ElectricityMeter, Overview as MeterOverview } from '@/components/electricity/ElectricityWorkspace';
import { PageHead, Panel, SearchBox, Status, s } from '../_portfolio/Workspace';
import { count } from '../_portfolio/model';
import { Blank, Picker, Sheet, d } from '../_people/Directory';
import { Problem, o } from '../_operations/Overview';
import styles from './electricity.module.css';

type Props = {
  summary?: MeterOverview['summary'];
  services?: MeterOverview['services'];
  limited?: boolean;
  loading: boolean;
  error: string;
  notice: string;
  syncedAt?: Date | null;
  reload: () => void;
  open: () => void;
  close: () => void;
  saving: boolean;
  registration: ReactNode;
  query: string;
  search: (q: string) => void;
  status: string;
  filter: (s: string) => void;
  options: ReactNode;
  meters: ReactNode[];
  attentionMeters: ElectricityMeter[];
  pendingRequests: number;
  requests: ReactNode;
  purchases: ReactNode;
  buy?: () => void;
};

function scrollToTarget(target: string) {
  document.getElementById(target)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function issueLabels(meter: ElectricityMeter) {
  const issues: string[] = [];
  if (meter.verificationStatus === 'failed') issues.push('Verification failed');
  else if (meter.verificationStatus !== 'verified') issues.push('Verification pending');
  if (meter.connectivityStatus === 'offline') issues.push('Offline');
  else if (meter.connectivityStatus === 'delayed') issues.push('Delayed connection');
  if (!meter.disco) issues.push('DisCo missing');
  if (!meter.lastSuccessfulReading) issues.push('Reading unavailable');
  return issues;
}

function syncedLabel(value?: Date | null) {
  if (!value) return 'Not synced yet';
  return new Intl.DateTimeFormat('en-NG', { timeStyle: 'short' }).format(value);
}

export default function LandlordElectricity({
  summary,
  services,
  limited,
  loading,
  error,
  notice,
  syncedAt,
  reload,
  open,
  close,
  saving,
  registration,
  query,
  search,
  status,
  filter,
  options,
  meters,
  attentionMeters,
  pendingRequests,
  requests,
  purchases,
  buy = () => undefined,
}: Props) {
  const copyText = useTranslations();
  const attentionCount = summary?.attentionCount ?? 0;
  const meterCount = summary?.meterCount ?? 0;
  const verifiedCount = summary?.verifiedCount ?? 0;
  const monitoredCount = summary?.monitoredCount ?? 0;

  const register = (
    <button className={s.primary} onClick={open} disabled={loading || !summary}>
      <Plus size={16} />
      Register meter
    </button>
  );

  return (
    <div className={`${s.workspace} ${o.page} ${styles.page}`}>
      <PageHead
        title={copyText('navigation.electricity')}
        description="Monitor meters, provider access, readings, and electricity activity across your properties."
        actions={
          <>
            <span className={styles.sync} aria-live="polite">
              Last synced <strong>{syncedLabel(syncedAt)}</strong>
            </span>
            <button className={s.btn} onClick={reload} disabled={loading}>
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
              {copyText('common.refresh')}
            </button>
            <button className={s.btn} onClick={buy} disabled={loading}>
              <Zap size={16} />
              Buy electricity
            </button>
            {register}
          </>
        }
      />

      {notice && (
        <p role="status" className={`${o.notice} ${styles.notice}`}>
          {notice}
        </p>
      )}
      {error && <Problem retry={reload}>{error}</Problem>}

      {loading ? (
        <LoadingState />
      ) : (
        services && (
          <>
            <section className={styles.health} aria-label="Portfolio electricity health">
              <HealthMetric
                className={styles.healthLead}
                icon={Gauge}
                label="Total meters"
                value={meterCount}
                note={meterCount ? 'Registered across your managed properties.' : 'Register your first meter to start monitoring the portfolio.'}
              />
              <HealthMetric
                icon={BadgeCheck}
                label="Verified meters"
                value={verifiedCount}
                note={`${verifiedCount} of ${meterCount} ${meterCount === 1 ? 'meter is' : 'meters are'} validated with the provider.`}
              />
              <HealthMetric
                icon={Activity}
                label="Monitoring active"
                value={monitoredCount}
                note={monitoredCount ? 'Remote monitoring is enabled on these records.' : 'No meter is currently reporting through a monitoring provider.'}
              />
              <HealthMetric
                className={attentionCount ? styles.healthAttention : undefined}
                icon={AlertTriangle}
                label="Needs attention"
                value={attentionCount}
                note={attentionCount ? 'Review flagged meter or request records below.' : 'No flagged meter states are reported right now.'}
              />
            </section>

            {(attentionMeters.length > 0 || pendingRequests > 0) && (
              <section className={styles.attention} aria-labelledby="electricity-attention-title">
                <div className={styles.attentionHeader}>
                  <div>
                    <h2 id="electricity-attention-title"><AlertTriangle size={18} /> Needs attention</h2>
                    <p>Resolve the records that could block validation, readings, or tenant requests.</p>
                  </div>
                  <span className={styles.attentionCount}>{attentionMeters.length + pendingRequests} open items</span>
                </div>
                <div className={styles.attentionGrid}>
                  {attentionMeters.slice(0, 5).map((meter) => (
                    <button
                      type="button"
                      className={styles.attentionItem}
                      key={meter.id}
                      onClick={() => scrollToTarget(`electricity-meter-${meter.id}`)}
                    >
                      <span className={styles.attentionIcon}><Gauge size={15} /></span>
                      <span className={styles.attentionText}>
                        <strong>{meter.meterNumber}</strong>
                        <small>{issueLabels(meter).slice(0, 2).join(' · ') || 'Review meter status'}</small>
                      </span>
                      <ChevronRight size={15} aria-hidden />
                    </button>
                  ))}
                  {pendingRequests > 0 && (
                    <button type="button" className={styles.attentionItem} onClick={() => scrollToTarget('electricity-requests')}>
                      <span className={styles.attentionIcon}><Inbox size={15} /></span>
                      <span className={styles.attentionText}>
                        <strong>{pendingRequests} pending {pendingRequests === 1 ? 'request' : 'requests'}</strong>
                        <small>Review tenant or agent meter requests</small>
                      </span>
                      <ChevronRight size={15} aria-hidden />
                    </button>
                  )}
                </div>
                {attentionMeters.length > 5 && <p className={styles.attentionMore}>Showing the first 5 flagged meters. Use the register below to review the rest.</p>}
              </section>
            )}

            <section id="electricity-meters" className={`${d.directory} ${styles.register}`}>
              <div className={styles.sectionHeader}>
                <div className={o.title}>
                  <h2>{copyText('operations.meterRegister')}</h2>
                  <p>{limited ? 'Showing the latest 200 records.' : 'The operational record for every meter linked to your properties.'}</p>
                </div>
                <small>{count(meters.length, 'meter')}</small>
              </div>
              <div className={d.toolbar}>
                <SearchBox
                  query={query}
                  setQuery={search}
                  placeholder="Search meter, property, unit, brand, or provider"
                />
                <Picker label="Meter status" value={status} onChange={filter}>
                  {options}
                </Picker>
              </div>
              {meters.length ? (
                meters
              ) : (
                <Blank
                  icon={Gauge}
                  title="No registered meters"
                  detail="Add a meter number and link it to a property or unit to start recording readings."
                  reset={
                    query || status !== 'all'
                      ? () => {
                          search('');
                          filter('all');
                        }
                      : undefined
                  }
                >
                  {register}
                </Blank>
              )}
            </section>

            <div className={styles.supportGrid}>
              <Panel title="Provider connections" icon={Cable} className={styles.supportPanel}>
                <div className={styles.serviceList}>
                  <ServiceRow
                    icon={Zap}
                    title="Prepaid vending"
                    connected={services.vendingAvailable}
                    detail={services.vendingAvailable ? 'Purchases and token delivery are available.' : 'Purchases are unavailable until a vending provider is connected.'}
                  />
                  <ServiceRow
                    icon={Activity}
                    title="Remote monitoring"
                    connected={services.monitoringAvailable}
                    detail={services.monitoringAvailable ? 'Connectivity and readings depend on each meter.' : 'Manual readings remain available when remote monitoring is unavailable.'}
                  />
                </div>
              </Panel>
              <Panel title={copyText('operations.meterRequests')} icon={Inbox} className={`${styles.supportPanel} ${styles.requestPanel}`}>
                <p className={s.copy}>Review tenant and agent requests before adding an unverified meter record.</p>
                {requests}
              </Panel>
            </div>

            <Panel title={copyText('operations.electricityPurchases')} icon={Receipt} className={styles.purchasePanel}>
              <p className={s.copy}>Payment, vending, and token delivery are tracked separately. Pending results should be reconciled before another purchase.</p>
              {purchases}
            </Panel>
          </>
        )
      )}

      {registration && (
        <Sheet
          title="Register a meter"
          description="Add the meter details and property assignment. The record stays unverified until the provider confirms it."
          onClose={close}
          busy={saving}
          wide
        >
          <div className={o.register}>{registration}</div>
        </Sheet>
      )}
    </div>
  );
}

function HealthMetric({
  className,
  icon: Icon,
  label,
  value,
  note,
}: {
  className?: string;
  icon: LucideIcon;
  label: string;
  value: number;
  note: string;
}) {
  return (
    <div className={`${styles.healthItem} ${className ?? ''}`}>
      <div className={styles.healthLabel}><Icon size={16} aria-hidden />{label}</div>
      <strong className={styles.healthValue}>{value}</strong>
      <p className={styles.healthNote}>{note}</p>
    </div>
  );
}

function ServiceRow({
  icon: Icon,
  title,
  connected,
  detail,
}: {
  icon: LucideIcon;
  title: string;
  connected: boolean;
  detail: string;
}) {
  const copyText = useTranslations();

  return (
    <div className={styles.serviceRow}>
      <span className={styles.serviceIcon}><Icon size={16} aria-hidden /></span>
      <div>
        <strong>{title}</strong>
        <small>{detail}</small>
      </div>
      <Status value={connected ? 'active' : 'maintenance'} text={connected ? copyText('operations.connected') : 'Unavailable'} />
    </div>
  );
}

function LoadingState() {
  return (
    <div className={styles.loadingState} aria-busy="true" role="status">
      <span className="sr-only">Loading electricity workspace</span>
      <div className={styles.loadingBlock} />
      <div className={`${styles.loadingBlock} ${styles.loadingBlockLarge}`} />
      <div className={styles.loadingBlock} />
    </div>
  );
}
