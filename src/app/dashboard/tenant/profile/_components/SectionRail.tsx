'use client';

import { useTranslations } from 'next-intl';
import { CircleAlert, CircleCheck } from 'lucide-react';
import type { TenantSectionId, TenantSectionSummary } from '@/lib/tenant-profile/completion';
import { sectionInfo, selectedSection } from '../profileSections';
import styles from '../profile.module.css';

interface SectionRailProps {
  completion: TenantSectionSummary;
  activeId: TenantSectionId;
  onSelect: (id: TenantSectionId) => void;
}

export function SectionRail({ completion, activeId, onSelect }: SectionRailProps) {
  const copyText = useTranslations();

  const { completedCount, sections, percent } = completion;
  return (
    <nav aria-label={copyText('discovery.profileSections')} className={styles.rail}>
      <div className={styles.railHeader}>
        <p><strong>{copyText('workspace.profileCompletion')}</strong><span>{completedCount} of {sections.length}</span></p>
        <progress aria-label={copyText('workspace.profileCompletion')} max={100} value={percent} />
      </div>
      <ol>
        {sections.map(({ sectionId, done }) => {
          const { label, icon: Icon } = sectionInfo[sectionId];
          const Status = done ? CircleCheck : CircleAlert;
          return (
            <li key={sectionId}>
              <button
                type="button"
                onClick={() => onSelect(sectionId)}
                aria-current={activeId === sectionId ? 'step' : undefined}
              >
                <Icon size={17} aria-hidden />
                {label}
                <span className="sr-only">{done ? copyText('common.complete') : 'Incomplete'}</span>
                <Status size={15} aria-hidden className={done ? styles.done : styles.pending} />
              </button>
            </li>
          );
        })}
      </ol>
      <select
        aria-label="Choose a profile section"
        value={activeId}
        onChange={(e) => onSelect(selectedSection(e.target.value))}
      >
        {sections.map(({ sectionId, done }) => (
          <option key={sectionId} value={sectionId}>
            {sectionInfo[sectionId].label}{done ? '' : ' (incomplete)'}
          </option>
        ))}
      </select>
    </nav>
  );
}
