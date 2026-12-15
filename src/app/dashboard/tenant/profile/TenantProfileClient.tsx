'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, CircleAlert } from 'lucide-react';
import { editPath, PROFILE_PATH, selectedSection } from './profileSections';
import styles from './profile.module.css';
import { toast } from 'sonner';
import { SectionRail } from './_components/SectionRail';
import type { SaveState } from './_components/parts';
import type { TenantSectionId, TenantSectionSummary } from '@/lib/tenant-profile/completion';

import { SectionPersonal, type PersonalValues } from './_sections/SectionPersonal';
import { SectionIdentity } from './_sections/SectionIdentity';
import { SectionEmployment, type EmploymentValues } from './_sections/SectionEmployment';
import { SectionFinancial, type FinancialValues } from './_sections/SectionFinancial';
import { SectionGuarantor, type GuarantorValues } from './_sections/SectionGuarantor';
import { SectionNextOfKin, type NextOfKinValues } from './_sections/SectionNextOfKin';
import { SectionAddressHistory, type AddressEntry } from './_sections/SectionAddressHistory';
import { SectionEmergencyContacts, type ContactEntry } from './_sections/SectionEmergencyContacts';
import { SectionPreferences, type PreferencesValues } from './_sections/SectionPreferences';
import { SectionContact, type ContactValues } from './_sections/SectionContact';

export interface TenantProfileData {
  account: {
    id: string;
    isActive: boolean;
    fullName: string;
    email: string;
    phone: string | null;
    avatarUrl: string | null;
    idType: string | null;
    createdAt: string;
  };
  verification: {
    idVerified: boolean;
    ninVerified: boolean;
    phoneVerified: boolean;
    incomeVerified: boolean;
  };
  personal: PersonalValues;
  employment: EmploymentValues;
  financial: FinancialValues;
  guarantor: GuarantorValues;
  nextOfKin: NextOfKinValues;
  address: { addressLine1: string | null; city: string | null };
  profileBio: string | null;
  addresses: AddressEntry[];
  emergencyContacts: ContactEntry[];
  preferences: PreferencesValues;
  completion: TenantSectionSummary;
}

/** Which API section each rail section writes to. Identity is read-only. */
type ApiSection =
  | 'personal'
  | 'address'
  | 'nextOfKin'
  | 'employment'
  | 'financial'
  | 'guarantor'
  | 'preferences'
  | 'addressHistory'
  | 'emergencyContacts';

export default function TenantProfileClient({ data: initial }: { data: TenantProfileData }) {
  const copyText = useTranslations();

  const router = useRouter();
  const params = useSearchParams();
  const activeId = selectedSection(params.get('section'));
  const [completion, setCompletion] = useState(initial.completion);
  const [states, setStates] = useState<Record<string, SaveState>>({});
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const active = completion.sections.find((section) => section.sectionId === activeId);
  const panel = useRef<HTMLDivElement>(null);
  const saving = Object.values(states).includes('saving');

  useEffect(() => setCompletion(initial.completion), [initial.completion]);

  useEffect(() => {
    const content = panel.current?.closest('.content-area');
    if (content) content.scrollTop = 0;
  }, [activeId]);

  function selectSection(id: TenantSectionId) {
    // Updating the URL locally keeps the other section forms and their drafts mounted.
    window.history.replaceState(null, '', editPath(id));
  }

  function markChanged() {
    const key = activeId === 'verification' ? 'contact' : activeId;
    if (states[key] !== 'dirty') setStates((previous) => ({ ...previous, [key]: 'dirty' }));
  }

  async function saveSection(section: ApiSection, data: unknown, contact?: ContactValues) {
    const key = contact ? 'contact' : section;
    setStates((previous) => ({ ...previous, [key]: 'saving' }));
    try {
      // Save the phone first. The address response will then include its current verification state.
      if (contact) {
        if (!contact.fullName.trim()) throw new Error('Enter your full name.');
        const account = await fetch('/api/users/me/profile', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fullName: contact.fullName.trim(),
            phone: contact.phone,
            profileBio: contact.profileBio,
          }),
        });
        if (!account.ok) {
          const result = await account.json().catch(() => ({}));
          throw new Error(result?.details?.[0]?.message || result?.error || 'Could not save your contact details.');
        }
      }
      const response = await fetch('/api/users/me/tenant-profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ section, data }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        const detail = result?.details?.[0];
        const row = typeof detail?.path?.[0] === 'number' ? `Entry ${detail.path[0] + 1} — ` : '';
        throw new Error(row + (detail?.message || result?.error || 'Could not save this section.'));
      }
      if (result?.data?.completion) setCompletion(result.data.completion);
      setStates((previous) => ({ ...previous, [key]: 'saved' }));
      toast.success('Changes saved');
      router.refresh();
    } catch (error) {
      setStates((previous) => ({ ...previous, [key]: 'error' }));
      setErrors((previous) => ({
        ...previous, [key]: error instanceof Error ? error.message : 'Could not save this section.',
      }));
      if (contact) router.refresh();
    }
  }

  /** Numbers come off the wire as strings in form state; the API wants numbers. */
  const num = (value: string): number | null => {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : null;
  };

  return (
    <div className={styles.page}>
      <Link className={styles.back} href={PROFILE_PATH}><ArrowLeft size={16} aria-hidden /> Back to my profile</Link>
      <header className={styles.heading}>
        <div>
          <h1>{copyText('navigation.editProfile')}</h1>
          <p>Save each section before leaving the editor.</p>
        </div>
      </header>
      <div className={styles.editor}>
        <SectionRail activeId={activeId} completion={completion} onSelect={selectSection} />
        <div ref={panel} className="min-w-0">
          <fieldset className="min-w-0" disabled={saving} onChange={markChanged}>
            <div hidden={activeId !== 'personal'}>
              <SectionPersonal
                values={initial.personal}
                state={states.personal ?? 'idle'}
                error={errors.personal}
                onSave={(v) =>
                  saveSection('personal', {
                    dateOfBirth: v.dateOfBirth ? new Date(v.dateOfBirth) : null,
                    gender: v.gender,
                    nationality: v.nationality,
                    stateOfResidence: v.stateOfResidence,
                    lga: v.lga,
                    maritalStatus: v.maritalStatus,
                  })
                }
              />
            </div>

            <div hidden={activeId !== 'identity'}>
              <SectionIdentity
                idType={initial.account.idType}
                idVerified={initial.verification.idVerified}
                ninVerified={initial.verification.ninVerified}
                incomeVerified={initial.verification.incomeVerified}
              />
            </div>

            <div hidden={activeId !== 'employment'}>
              <SectionEmployment
                values={initial.employment}
                state={states.employment ?? 'idle'}
                error={errors.employment}
                onSave={(v) =>
                  saveSection('employment', {
                    employmentStatus: v.employmentStatus,
                    employmentType: v.employmentType,
                    employerName: v.employerName,
                    jobTitle: v.jobTitle,
                    yearsInEmployment: v.yearsInEmployment,
                    yearlyIncome: num(v.yearlyIncome),
                  })
                }
              />
            </div>

            <div hidden={activeId !== 'financial'}>
              <SectionFinancial
                values={initial.financial}
                state={states.financial ?? 'idle'}
                error={errors.financial}
                onSave={(v) => saveSection('financial', v)}
              />
            </div>

            <div hidden={activeId !== 'guarantor'}>
              <SectionGuarantor
                values={initial.guarantor}
                state={states.guarantor ?? 'idle'}
                error={errors.guarantor}
                onSave={(v) => saveSection('guarantor', v)}
              />
            </div>

            <div hidden={activeId !== 'nextOfKin'}>
              <SectionNextOfKin
                values={initial.nextOfKin}
                state={states.nextOfKin ?? 'idle'}
                error={errors.nextOfKin}
                onSave={(v) => saveSection('nextOfKin', v)}
              />
            </div>

            <div hidden={activeId !== 'addressHistory'}>
              <SectionAddressHistory
                values={initial.addresses}
                state={states.addressHistory ?? 'idle'}
                error={errors.addressHistory}
                onSave={(v) =>
                  saveSection(
                    'addressHistory',
                    v.map((row) => ({
                      ...row,
                      addressLine2: row.addressLine2 || null,
                      state: row.state || null,
                      moveInDate: row.moveInDate ? new Date(row.moveInDate) : null,
                      moveOutDate: row.moveOutDate ? new Date(row.moveOutDate) : null,
                    })),
                  )
                }
              />
            </div>

            <div hidden={activeId !== 'emergencyContacts'}>
              <SectionEmergencyContacts
                values={initial.emergencyContacts}
                state={states.emergencyContacts ?? 'idle'}
                error={errors.emergencyContacts}
                onSave={(v) => saveSection('emergencyContacts', v)}
              />
            </div>

            <div hidden={activeId !== 'preferences'}>
              <SectionPreferences
                values={initial.preferences}
                state={states.preferences ?? 'idle'}
                error={errors.preferences}
                onSave={(v) =>
                  saveSection('preferences', {
                    preferredState: v.preferredState,
                    preferredBedrooms: num(v.preferredBedrooms),
                    maxMonthlyBudget: num(v.maxMonthlyBudget),
                    preferredMoveInDate: v.preferredMoveInDate ? new Date(v.preferredMoveInDate) : null,
                    pendingLeaseDuration: v.pendingLeaseDuration,
                    occupants: num(v.occupants),
                    hasPets: v.hasPets,
                    petsDetail: v.petsDetail,
                  })
                }
              />
            </div>

            <div hidden={activeId !== 'verification'}>
              <SectionContact
                values={{
                  fullName: initial.account.fullName,
                  phone: initial.account.phone,
                  addressLine1: initial.address.addressLine1,
                  city: initial.address.city,
                  profileBio: initial.profileBio,
                }}
                phoneVerified={initial.verification.phoneVerified}
                state={states.contact ?? 'idle'}
                error={errors.contact}
                onSave={(v) => saveSection('address', { addressLine1: v.addressLine1, city: v.city }, v)}
              />
            </div>
          </fieldset>
          {active && !active.done && (
            <p className={styles.missing}><CircleAlert size={16} aria-hidden />Still needed — {active.missing.join(', ')}</p>
          )}
        </div>
      </div>
    </div>
  );
}
