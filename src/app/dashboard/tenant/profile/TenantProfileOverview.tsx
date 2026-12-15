'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight, CalendarDays, Check, ChevronRight, CircleAlert, CircleCheck, Copy,
  Eye, Fingerprint, LockKeyhole, MapPin, PencilLine, Phone, ShieldCheck,
} from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import type { TenantSectionResult } from '@/lib/tenant-profile/completion';
import type { TenantProfileData } from './TenantProfileClient';
import { editPath, sectionInfo, VERIFICATION_PATH } from './profileSections';
import styles from './profile.module.css';

type ProfileProps = { data: TenantProfileData };

function Avatar({ name, url }: { name: string; url: string | null }) {
  const [failed, setFailed] = useState(false);
  const words = name.trim().split(/\s+/);
  const initials = (words[0][0] || '') + (words.length > 1 ? words[words.length - 1][0] : '');
  return (
    <span className={styles.avatar} aria-hidden="true">
      {url && !failed
        ? <img src={url} alt="" onError={() => setFailed(true)} />
        : initials.toUpperCase() || 'T'}
    </span>
  );
}

function LandlordPreview({ data: { account, preferences } }: ProfileProps) {
  const copyText = useTranslations();

  const { preferredState, preferredBedrooms, maxMonthlyBudget, preferredMoveInDate } = preferences;
  const bedrooms = preferredBedrooms === '0' ? 'Studio' : preferredBedrooms;
  const budget = maxMonthlyBudget && Number(maxMonthlyBudget).toLocaleString('en-NG', {
    style: 'currency', currency: 'NGN', maximumFractionDigits: 0,
  });
  const moveIn = preferredMoveInDate && new Date(preferredMoveInDate).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
  });

  return (
    <Dialog>
      <DialogTrigger className={styles.secondary}>
        <Eye size={17} aria-hidden /> Landlord preview
      </DialogTrigger>
      <DialogContent className={styles.preview}>
        <DialogTitle>Landlord preview</DialogTitle>
        <DialogDescription>
          This sample shows how your rental preferences could appear in an application.
        </DialogDescription>
        <div className={styles.previewName}>
          <Avatar name={account.fullName} url={null} />
          <strong>{account.fullName}</strong>
        </div>
        <dl className={styles.facts}>
          <div><dt>Preferred area</dt><dd>{preferredState || copyText('common.notProvided')}</dd></div>
          <div><dt>{copyText('common.bedrooms')}</dt><dd>{bedrooms || copyText('common.notProvided')}</dd></div>
          <div><dt>Monthly budget</dt><dd>{budget || copyText('common.notProvided')}</dd></div>
          <div><dt>Move-in date</dt><dd>{moveIn || copyText('common.notProvided')}</dd></div>
        </dl>
        <div className={styles.privacy}>
          <LockKeyhole size={16} aria-hidden />
          <p>Opening this preview shares nothing. Review each application before submitting documents or guarantor details.</p>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ProfileBanner({ data: { account, personal, address } }: ProfileProps) {
  const joined = new Date(account.createdAt).toLocaleDateString('en-GB', {
    month: 'short', year: 'numeric', timeZone: 'UTC',
  });
  const location = [...new Set([address.city, personal.stateOfResidence].filter(Boolean))].join(', ');
  return (
    <section className={styles.banner} aria-labelledby="profile-name">
      <Avatar key={account.avatarUrl} name={account.fullName} url={account.avatarUrl} />
      <div className={styles.identity}>
        <div className={styles.nameLine}>
          <h2 id="profile-name">{account.fullName}</h2>
          <span className={styles.accountState} data-active={account.isActive}>
            {account.isActive ? 'Active account' : 'Inactive account'}
          </span>
        </div>
        <p>{account.email}</p>
        <div className={styles.meta}>
          {location && <span><MapPin size={15} aria-hidden />{location}</span>}
          <span><CalendarDays size={15} aria-hidden />Member since {joined}</span>
        </div>
      </div>
    </section>
  );
}

function ProfileRow({ item }: { item: TenantSectionResult }) {
  const copyText = useTranslations();

  const { label, description, icon: Icon } = sectionInfo[item.sectionId];
  return (
    <li>
      <Link className={styles.row} href={editPath(item.sectionId)}>
        <span className={styles.icon}><Icon size={19} aria-hidden /></span>
        <span className={styles.rowText}>
          <strong>{label}</strong>
          <span>{item.done ? description : `Needed — ${item.missing.join(', ')}`}</span>
        </span>
        <span className={item.done ? styles.done : styles.pending}>
          {item.done ? <CircleCheck size={15} aria-hidden /> : <CircleAlert size={15} aria-hidden />}
          {item.done ? copyText('common.complete') : 'Incomplete'}
        </span>
        <ChevronRight className={styles.chevron} size={17} aria-hidden />
      </Link>
    </li>
  );
}

function Completion({ data: { completion } }: ProfileProps) {
  const copyText = useTranslations();

  const { sections, completedCount, percent } = completion;
  const next = sections.find((item) => !item.done);
  return (
    <section className={styles.progress} aria-labelledby="progress-title">
      <div className={styles.progressHeader}>
        <div className={styles.ring} role="progressbar" aria-labelledby="progress-title"
          aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
          <svg viewBox="0 0 88 88" aria-hidden="true">
            <circle cx="44" cy="44" r="39" />
            <circle cx="44" cy="44" r="39" pathLength="100" strokeDasharray={`${percent} 100`}
              strokeLinecap={percent ? 'round' : 'butt'} transform="rotate(-90 44 44)" />
          </svg>
          {percent}%
        </div>
        <div>
          <h2 id="progress-title">{copyText('workspace.profileCompletion')}</h2>
          <p>{completedCount} of {sections.length} sections complete</p>
        </div>
      </div>
      {next ? (
        <Link href={editPath(next.sectionId)} className={styles.continue}
          aria-label={`Continue profile with ${sectionInfo[next.sectionId].label}`}>
          Continue profile <ArrowRight size={16} aria-hidden />
        </Link>
      ) : <p className={styles.finished}><CircleCheck size={16} aria-hidden />All sections complete</p>}
    </section>
  );
}

function AccountDetails({ data: { account, verification } }: ProfileProps) {
  const copyText = useTranslations();

  const [feedback, setFeedback] = useState('');
  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(''), 3000);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  async function copyId() {
    try {
      await navigator.clipboard.writeText(account.id);
      setFeedback('Account ID copied');
    } catch {
      setFeedback('Select the account ID to copy it manually.');
    }
  }

  return (
    <section className={styles.account} aria-labelledby="account-title">
      <h2 id="account-title">Account details</h2>
      <dl className={styles.facts}>
        <div>
          <dt><Fingerprint size={16} aria-hidden />Account ID</dt>
          <dd className={styles.accountId}>
            <code title={account.id}>{account.id}</code>
            <button type="button" onClick={copyId} title="Copy account ID" aria-label="Copy account ID">
              {feedback === 'Account ID copied' ? <Check size={15} /> : <Copy size={15} />}
            </button>
          </dd>
        </div>
        <div>
          <dt><Phone size={16} aria-hidden />{copyText('common.phone')}</dt>
          <dd>{account.phone || <Link href={editPath('verification')}>Add phone</Link>}</dd>
        </div>
        <div>
          <dt><ShieldCheck size={16} aria-hidden />{copyText('common.identity')}</dt>
          <dd>{verification.idVerified ? copyText('common.verified') : copyText('common.notVerified')}</dd>
        </div>
      </dl>
      <p role="status" className={styles.feedback}>{feedback}</p>
      <Link className={styles.verify} href={VERIFICATION_PATH}>
        {copyText('navigation.verificationCentre')} <ArrowRight size={15} aria-hidden />
      </Link>
    </section>
  );
}

export default function TenantProfileOverview({ data }: ProfileProps) {
  const copyText = useTranslations();

  const [showIncomplete, setShowIncomplete] = useState(false);
  const { sections } = data.completion;
  const incomplete = sections.filter((section) => !section.done);
  const filtered = showIncomplete && incomplete.length > 0;

  return (
    <div className={styles.page}>
      <header className={styles.heading}>
        <div>
          <h1>{copyText('navigation.myProfile')}</h1>
          <p>Manage the details you use for rental applications.</p>
        </div>
        <div className={styles.actions}>
          <LandlordPreview data={data} />
          <Link href={editPath('personal')} className={styles.primary}>
            <PencilLine size={16} aria-hidden /> {copyText('navigation.editProfile')}
          </Link>
        </div>
      </header>
      <ProfileBanner data={data} />
      <div className={styles.columns}>
        <section className={styles.directory} aria-labelledby="sections-title">
          <div className={styles.directoryHeader}>
            <h2 id="sections-title">Profile information</h2>
            {incomplete.length > 0 && (
              <div className={styles.filter} role="group" aria-label="Filter sections">
                <button type="button" aria-pressed={!filtered} onClick={() => setShowIncomplete(false)}>{copyText('common.all')}</button>
                <button type="button" aria-pressed={filtered} onClick={() => setShowIncomplete(true)}>
                  Incomplete <span>{incomplete.length}</span>
                </button>
              </div>
            )}
          </div>
          <ul>
            {(filtered ? incomplete : sections).map((item) => <ProfileRow key={item.sectionId} item={item} />)}
          </ul>
        </section>
        <aside className={styles.side} aria-label="Profile status">
          <Completion data={data} />
          <AccountDetails data={data} />
          <div className={styles.privacy}>
            <LockKeyhole size={16} aria-hidden />
            <p>Use the landlord preview to check your rental details before you apply. Your account ID stays private.</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
