'use client';

import { useTranslations } from 'next-intl';
import { useEntrance } from '@/hooks/useEntrance';
import { LocaleSwitcher } from '@/components/features/localization/locale-switcher';
import * as React from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  BriefcaseBusiness,
  Building2,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock3,
  FileCheck2,
  ImagePlus,
  Languages,
  Loader2,
  LockKeyhole,
  MapPin,
  ShieldCheck,
  Trash2,
  UploadCloud,
  UserCheck,
  UserRound,
  WalletCards,
  X,
} from 'lucide-react';
import type { OnboardingStatus } from '@/app/onboarding/OnboardingWizard';
import PropatiBoxLogo from '@/components/brand/PropatiBoxLogo';
import DojahWidgetClient from '@/components/verification/DojahWidgetClient';
import {
  bankNameForCode,
  SettlementAccountNote,
  useAccountResolution,
  useBankDirectory,
} from '@/app/onboarding/steps/_settlement';
import {
  agentTypeLabel,
  emptyAgentOnboardingDetails,
  type AgentDetailsSection,
  type AgentOnboardingDetails,
  type AgentType,
} from '@/lib/onboarding/agent-details';
import { cn } from '@/lib/utils';

interface AgentExperienceData {
  details: AgentOnboardingDetails;
  profile: {
    legalName: string;
    businessPhone: string;
    corporateEmail: string;
    homeAddress: string;
    avatarUrl: string | null;
    profileBio: string;
  };
  license: {
    board: string;
    licenseNumber: string;
    isAgency: boolean;
    agencyName: string;
    agencyRegistrationNumber: string;
    indemnityPolicyNumber: string;
    indemnityExpiryDate: string;
    codeOfConductConsent: boolean;
  };
  territory: {
    operationalTerritories: string[];
    focusAreas: string[];
    activeListingsCount: number | null;
  };
  services: string[];
  settlement: {
    bankName: string;
    accountName: string;
    hasAccountNumber: boolean;
    commissionSplitPercent: number | null;
    subscriptionTier: string;
    primaryDeviceOs: string;
    crmNotes: string;
  };
  applicationReference: string | null;
}

interface PayoutDraft {
  bankCode: string;
  bankName: string;
  accountName: string;
  accountNumber: string;
  beneficiaryName: string;
  commissionSplitPercent: string;
  primaryDeviceOs: 'ios' | 'android' | 'both';
  crmNotes: string;
}

interface CountryOption {
  code: string;
  name: string;
}

interface JurisdictionOption {
  id: string;
  name: string;
  code: string;
}

interface SubmissionResult {
  applicationReference: string | null;
  verifiedIdentity: boolean;
  payoutDeferred: boolean;
}

type SaveState = 'saved' | 'saving' | 'unsaved' | 'error';

const STEPS = [
  {
    key: 'profile',
    number: '01',
    label: 'Personal Profile & Contact',
    shortLabel: 'Profile',
    icon: UserRound,
  },
  {
    key: 'business',
    number: '02',
    label: 'Agent Type & Business',
    shortLabel: 'Business',
    icon: BriefcaseBusiness,
  },
  {
    key: 'location',
    number: '03',
    label: 'Operating Location',
    shortLabel: 'Location',
    icon: MapPin,
  },
  {
    key: 'services',
    number: '04',
    label: 'Services & Expertise',
    shortLabel: 'Services',
    icon: Building2,
  },
  {
    key: 'verification',
    number: '05',
    label: 'Identity & Verification',
    shortLabel: 'Verification',
    icon: ShieldCheck,
  },
  {
    key: 'payout',
    number: '06',
    label: 'Commission & Payout',
    shortLabel: 'Payout',
    icon: WalletCards,
  },
  {
    key: 'review',
    number: '07',
    label: 'Review & Activate',
    shortLabel: 'Review',
    icon: BadgeCheck,
  },
] as const;

const SERVICE_OPTIONS = [
  {
    value: 'Property Sales',
    description: 'Represent sellers and buyers through a sale.',
  },
  {
    value: 'Property Purchases',
    description: 'Source and assess property for buyers.',
  },
  {
    value: 'Residential Rentals',
    description: 'Match tenants with homes to rent.',
  },
  {
    value: 'Commercial Rentals',
    description: 'Place commercial tenants in business premises.',
  },
  {
    value: 'Property Leasing',
    description: 'Manage leases and lease negotiations.',
  },
  {
    value: 'Property Management',
    description: 'Coordinate ongoing property operations.',
  },
  {
    value: 'Short-let Management',
    description: 'Operate furnished short-stay units.',
  },
  {
    value: 'Land Sales',
    description: 'Facilitate land acquisition and disposal.',
  },
  {
    value: 'Property Development Marketing',
    description: 'Market new developments and off-plan units.',
  },
] as const;

const SPECIALIZATION_OPTIONS = [
  'Apartments',
  'Residential Houses',
  'Commercial Properties',
  'Land and Plots',
  'Luxury Properties',
  'New Developments',
  'Industrial Properties',
] as const;

const TERRITORY_FOCUS = [
  'Residential Sales',
  'Residential Lettings',
  'Commercial Lettings',
  'Luxury Estates',
  'Land Sales',
  'Short-let Management',
  'Property Management',
] as const;

const CAPABILITY_OPTIONS = [
  'Client sourcing',
  'Property inspections',
  'Rental negotiations',
  'Sales facilitation',
  'Tenant screening',
  'Owner reporting',
] as const;

const LAGOS_LGAS = [
  'Agege',
  'Ajeromi-Ifelodun',
  'Alimosho',
  'Amuwo-Odofin',
  'Apapa',
  'Badagry',
  'Epe',
  'Eti-Osa',
  'Ibeju-Lekki',
  'Ifako-Ijaiye',
  'Ikeja',
  'Ikorodu',
  'Kosofe',
  'Lagos Island',
  'Lagos Mainland',
  'Mushin',
  'Ojo',
  'Oshodi-Isolo',
  'Shomolu',
  'Surulere',
] as const;

const PAYOUT_OPTIONS = [
  {
    value: 'individual',
    title: 'Individual payout',
    description: 'Settle the agent commission to the verified beneficiary account.',
  },
  {
    value: 'brokerage_managed',
    title: 'Brokerage-managed',
    description: 'Use a brokerage recipient only when a confirmed relationship exists.',
  },
  {
    value: 'agreed_split',
    title: 'Agreed commission split',
    description: 'Record an agreed split without inventing a percentage.',
  },
] as const;

function initialPayout(settlement: AgentExperienceData['settlement']): PayoutDraft {
  return {
    bankCode: '',
    bankName: settlement.bankName,
    accountName: settlement.accountName,
    accountNumber: '',
    beneficiaryName: settlement.accountName,
    commissionSplitPercent:
      settlement.commissionSplitPercent == null
        ? ''
        : String(settlement.commissionSplitPercent),
    primaryDeviceOs:
      settlement.primaryDeviceOs === 'ios' || settlement.primaryDeviceOs === 'both'
        ? settlement.primaryDeviceOs
        : 'android',
    crmNotes: settlement.crmNotes,
  };
}

function serverStepDone(status: OnboardingStatus, id: string) {
  return status.steps.find((step) => step.id === id)?.done ?? false;
}

function serverStepSkipped(status: OnboardingStatus, id: string) {
  return status.steps.find((step) => step.id === id)?.skipped ?? false;
}

function profileIssues(draft: AgentOnboardingDetails, phoneVerified: boolean) {
  const issues: string[] = [];
  if (draft.profile.legalName.trim().length < 2) issues.push('Enter your full legal name.');
  if (!draft.profile.displayName.trim()) issues.push('Add the name clients should see.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.profile.corporateEmail.trim())) {
    issues.push('Enter a valid primary email address.');
  }
  if (!/^\+?[0-9\s-]{10,15}$/.test(draft.profile.businessPhone.trim())) {
    issues.push('Enter a valid primary phone number.');
  }
  if (!phoneVerified) issues.push('Verify your primary phone number.');
  return issues;
}

function businessIssues(draft: AgentOnboardingDetails) {
  const business = draft.business;
  const issues: string[] = [];
  if (!business.agentType) {
    issues.push('Choose the role that best describes your professional work.');
    return issues;
  }
  if (business.agentType === 'affiliated') {
    if (!business.brokerageName.trim()) issues.push('Enter your agency or brokerage name.');
    if (!business.branch.trim()) issues.push('Enter your branch or office.');
    if (!business.position.trim()) issues.push('Enter your position at the brokerage.');
    if (!business.brokerageContact.trim()) issues.push('Add a brokerage contact.');
  }
  if (business.agentType === 'broker') {
    if (!business.registeredName.trim()) issues.push('Enter the registered business name.');
    if (!business.businessStructure) issues.push('Choose the business structure.');
    if (!business.registrationStatus) issues.push('Choose the business registration status.');
    if (!business.officeAddress.trim()) issues.push('Enter the registered office address.');
    if (!business.authorizedRepresentative.trim()) {
      issues.push('Add the authorized representative.');
    }
    if (business.registrationStatus === 'registered' && !business.cacNumber.trim()) {
      issues.push('Enter the CAC registration number.');
    }
  }
  return issues;
}

function locationIssues(draft: AgentOnboardingDetails) {
  const operating = draft.operating;
  const issues: string[] = [];
  if (!operating.countryCode) issues.push('Choose a country.');
  if (!operating.jurisdictionId) issues.push('Choose your primary state.');
  if (!operating.lga.trim()) issues.push('Choose or enter your primary LGA.');
  if (!operating.city.trim()) issues.push('Enter your primary city or neighbourhood.');
  if (operating.operationalTerritories.length === 0) {
    issues.push('Keep at least one operating territory.');
  }
  if (operating.focusAreas.length === 0) issues.push('Choose at least one property focus.');
  if (!operating.arrangement) issues.push('Choose your operating arrangement.');
  return issues;
}

function serviceIssues(draft: AgentOnboardingDetails) {
  const services = draft.services;
  const issues: string[] = [];
  if (services.services.length === 0) issues.push('Select at least one real estate service.');
  if (services.specializations.length === 0) issues.push('Select at least one specialization.');
  if (!services.primaryExpertise.trim()) issues.push('Describe your primary area of expertise.');
  return issues;
}

function verificationIssues(
  draft: AgentOnboardingDetails,
  identityVerified: boolean,
) {
  const verification = draft.verification;
  const business = draft.business;
  const issues: string[] = [];
  if (!identityVerified) issues.push('Complete the secure identity verification.');
  if (!verification.identityConsent) issues.push('Consent to identity verification.');
  if (!verification.codeOfConductConsent) {
    issues.push('Accept the professional code of conduct.');
  }
  if (
    verification.professionalBody.trim() ||
    verification.membershipNumber.trim() ||
    verification.membershipExpiry.trim()
  ) {
    if (!verification.professionalBody.trim()) issues.push('Enter the professional body.');
    if (!verification.membershipNumber.trim()) {
      issues.push('Enter the membership or registration number.');
    }
    if (!verification.membershipExpiry.trim()) {
      issues.push('Enter the credential expiry date.');
    }
  }
  if (
    business.agentType === 'broker' &&
    business.registrationStatus === 'registered' &&
    verification.businessDocumentIds.length === 0
  ) {
    issues.push('Upload the registered business document.');
  }
  return issues;
}

function payoutIssues(
  payout: PayoutDraft,
  deferred: boolean,
  alreadySaved: boolean,
) {
  if (deferred || alreadySaved) return [];
  const issues: string[] = [];
  if (!payout.bankCode) issues.push('Choose a bank.');
  if (!/^\d{10,12}$/.test(payout.accountNumber)) issues.push('Enter a valid NUBAN.');
  if (!payout.accountName.trim()) issues.push('Enter the verified account name.');
  return issues;
}

function reviewIssues(
  draft: AgentOnboardingDetails,
  status: OnboardingStatus,
  phoneVerified: boolean,
  payoutDeferred: boolean,
) {
  const issues = [
    ...profileIssues(draft, phoneVerified),
    ...businessIssues(draft),
    ...locationIssues(draft),
    ...serviceIssues(draft),
    ...verificationIssues(draft, status.facts?.idVerified ?? false),
  ];
  if (
    !serverStepDone(status, 'agentSettlement') &&
    !payoutDeferred &&
    !serverStepSkipped(status, 'agentSettlement')
  ) {
    issues.push('Configure a payout account or choose to set it up later.');
  }
  if (!draft.review.termsAccepted) issues.push('Accept the onboarding terms.');
  if (!draft.review.declarationsAccepted) issues.push('Confirm the agent declaration.');
  return [...new Set(issues)];
}

function stageComplete(
  index: number,
  status: OnboardingStatus,
  draft: AgentOnboardingDetails,
  payoutDeferred: boolean,
) {
  const phoneVerified = status.facts?.phoneVerified ?? false;
  if (index === 0) {
    return (
      serverStepDone(status, 'agentProfile') &&
      phoneVerified &&
      profileIssues(draft, phoneVerified).length === 0
    );
  }
  if (index === 1) return businessIssues(draft).length === 0;
  if (index === 2) {
    return (
      serverStepDone(status, 'location') &&
      serverStepDone(status, 'agentTerritory') &&
      locationIssues(draft).length === 0
    );
  }
  if (index === 3) {
    return serverStepDone(status, 'agentServices') && serviceIssues(draft).length === 0;
  }
  if (index === 4) {
    return (
      serverStepDone(status, 'identity') &&
      serverStepDone(status, 'agentLicense') &&
      verificationIssues(draft, status.facts?.idVerified ?? false).length === 0
    );
  }
  if (index === 5) {
    return (
      serverStepDone(status, 'agentSettlement') ||
      serverStepSkipped(status, 'agentSettlement') ||
      payoutDeferred
    );
  }
  return Boolean(draft.review.applicationReference);
}

function firstIncompleteStage(
  status: OnboardingStatus,
  draft: AgentOnboardingDetails,
  payoutDeferred: boolean,
) {
  const index = STEPS.findIndex(
    (_, stepIndex) => !stageComplete(stepIndex, status, draft, payoutDeferred),
  );
  return index < 0 ? STEPS.length - 1 : index;
}

async function readJson(response: Response) {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      body?.message || body?.error || 'The request could not be completed.',
    );
  }
  return body;
}

function mergeLoadedData(
  data: AgentExperienceData,
  status: OnboardingStatus,
): AgentOnboardingDetails {
  const details: AgentOnboardingDetails = JSON.parse(JSON.stringify(data.details));

  details.profile.legalName = details.profile.legalName || data.profile.legalName;
  details.profile.businessPhone =
    details.profile.businessPhone || data.profile.businessPhone || status.facts?.phone || '';
  details.profile.corporateEmail =
    details.profile.corporateEmail || data.profile.corporateEmail || status.facts?.email || '';
  details.profile.biography = details.profile.biography || data.profile.profileBio || '';

  details.operating.countryCode =
    details.operating.countryCode || status.facts?.countryCode || 'NG';
  details.operating.stateName =
    details.operating.stateName || status.facts?.jurisdictionName || '';
  details.operating.city = details.operating.city || status.facts?.city || '';
  details.operating.operationalTerritories =
    details.operating.operationalTerritories.length > 0
      ? details.operating.operationalTerritories
      : data.territory.operationalTerritories;
  details.operating.focusAreas =
    details.operating.focusAreas.length > 0
      ? details.operating.focusAreas
      : data.territory.focusAreas;

  details.services.services =
    details.services.services.length > 0 ? details.services.services : data.services;

  details.verification.board = details.verification.board || data.license.board;
  details.verification.licenseNumber =
    details.verification.licenseNumber || data.license.licenseNumber;
  details.verification.codeOfConductConsent =
    details.verification.codeOfConductConsent || data.license.codeOfConductConsent;

  details.review.applicationReference =
    details.review.applicationReference || data.applicationReference || '';

  return details;
}

export default function AgentOnboardingExperience({
  initialStatus,
  onExit,
  onComplete,
}: {
  initialStatus: OnboardingStatus;
  onExit: () => void;
  onComplete: () => void;
}) {
  const copyText = useTranslations();

  const [status, setStatus] = React.useState(initialStatus);
  const [data, setData] = React.useState<AgentExperienceData | null>(null);
  const [draft, setDraft] = React.useState<AgentOnboardingDetails>(
    emptyAgentOnboardingDetails,
  );
  const draftRef = React.useRef(draft);
  const [stepIndex, setStepIndex] = React.useState(0);
  const stepRef = useEntrance<HTMLDivElement>('step', data ? stepIndex : null);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [saveState, setSaveState] = React.useState<SaveState>('saved');
  const [savedAt, setSavedAt] = React.useState<Date | null>(null);
  const [savingStep, setSavingStep] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [attempted, setAttempted] = React.useState(false);
  const [exitConfirmOpen, setExitConfirmOpen] = React.useState(false);
  const [submitted, setSubmitted] = React.useState<SubmissionResult | null>(null);
  const autosaveTimer = React.useRef<number | null>(null);
  const saveSequence = React.useRef(0);
  const sectionRef = React.useRef<AgentDetailsSection>('profile');

  const [payout, setPayout] = React.useState<PayoutDraft>(() =>
    initialPayout({
      bankName: '',
      accountName: '',
      hasAccountNumber: false,
      commissionSplitPercent: null,
      subscriptionTier: '',
      primaryDeviceOs: 'android',
      crmNotes: '',
    }),
  );
  const [payoutDeferred, setPayoutDeferred] = React.useState(false);
  const [phoneFlow, setPhoneFlow] = React.useState<'idle' | 'code' | 'verifying'>('idle');
  const [phoneCode, setPhoneCode] = React.useState('');
  const [phoneBusy, setPhoneBusy] = React.useState(false);
  const [phoneError, setPhoneError] = React.useState<string | null>(null);
  const [identityBusy, setIdentityBusy] = React.useState(false);
  const [identityError, setIdentityError] = React.useState<string | null>(null);
  const [photoBusy, setPhotoBusy] = React.useState(false);
  const [documentBusy, setDocumentBusy] = React.useState<string | null>(null);
  const [documentError, setDocumentError] = React.useState<string | null>(null);
  const [countries, setCountries] = React.useState<CountryOption[]>([]);
  const [jurisdictions, setJurisdictions] = React.useState<JurisdictionOption[]>([]);
  const [locationsLoading, setLocationsLoading] = React.useState(true);
  const [languageDraft, setLanguageDraft] = React.useState('');
  const [additionalTerritory, setAdditionalTerritory] = React.useState('');

  const { banks, loading: banksLoading, error: banksError } = useBankDirectory();
  const { preview, checking } = useAccountResolution(payout.accountNumber, payout.bankCode, {
    onResolved: (accountName) => {
      setPayout((current) => ({
        ...current,
        accountName: current.accountName || accountName,
        beneficiaryName: current.beneficiaryName || accountName,
      }));
    },
  });

  const loadDetails = React.useCallback(async () => {
    const response = await fetch('/api/onboarding/agent/details', {
      cache: 'no-store',
    });
    const body = await readJson(response);
    const nextData = body.data as AgentExperienceData;
    const merged = mergeLoadedData(nextData, initialStatus);
    setData(nextData);
    setDraft(merged);
    draftRef.current = merged;
    setPayout(initialPayout(nextData.settlement));
    setStepIndex(firstIncompleteStage(initialStatus, merged, false));
  }, [initialStatus]);

  React.useEffect(() => {
    let active = true;
    loadDetails()
      .catch((error) => {
        if (active) {
          setLoadError(
            error instanceof Error ? error.message : 'Could not load your agent workspace.',
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [loadDetails]);

  React.useEffect(() => {
    let active = true;
    fetch('/api/onboarding/location/options')
      .then((response) => readJson(response))
      .then((body) => {
        if (active) setCountries(body.data?.countries ?? []);
      })
      .catch(() => {
        if (active) setCountries([{ code: 'NG', name: 'Nigeria' }]);
      })
      .finally(() => {
        if (active) setLocationsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const countryCode = draft.operating.countryCode;
  React.useEffect(() => {
    if (!countryCode) {
      setJurisdictions([]);
      return;
    }
    let active = true;
    setLocationsLoading(true);
    fetch(`/api/onboarding/location/options?countryCode=${countryCode}`)
      .then((response) => readJson(response))
      .then((body) => {
        if (!active) return;
        const options = (body.data?.jurisdictions ?? []) as JurisdictionOption[];
        setJurisdictions(options);
        setDraft((current) => {
          const matching = options.find(
            (option) =>
              option.id === current.operating.jurisdictionId ||
              option.name.toLowerCase() === current.operating.stateName.toLowerCase(),
          );
          if (!matching || current.operating.jurisdictionId) return current;
          const next = {
            ...current,
            operating: {
              ...current.operating,
              jurisdictionId: matching.id,
              stateName: matching.name,
            },
          };
          draftRef.current = next;
          return next;
        });
      })
      .catch(() => {
        if (active) setJurisdictions([]);
      })
      .finally(() => {
        if (active) setLocationsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [countryCode]);

  const refreshStatus = React.useCallback(async () => {
    const response = await fetch('/api/onboarding/status', { cache: 'no-store' });
    const body = await readJson(response);
    const next = body.data as OnboardingStatus;
    setStatus(next);
    return next;
  }, []);

  React.useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (saveState === 'unsaved' || saveState === 'saving' || saveState === 'error') {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [saveState]);

  const requestExit = React.useCallback(() => {
    if (saveState === 'saving') return;
    if (saveState === 'unsaved' || saveState === 'error') {
      setExitConfirmOpen(true);
      return;
    }
    onExit();
  }, [onExit, saveState]);

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (exitConfirmOpen) {
        setExitConfirmOpen(false);
        return;
      }
      requestExit();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [exitConfirmOpen, requestExit]);

  const persistSection = React.useCallback(
    async (
      section: AgentDetailsSection,
      nextDraft = draftRef.current,
      options?: { quiet?: boolean },
    ) => {
      const sequence = ++saveSequence.current;
      setSaveState('saving');
      try {
        const response = await fetch('/api/onboarding/agent/details', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ section, data: nextDraft[section] }),
        });
        const body = await readJson(response);
        if (sequence === saveSequence.current) {
          setSaveState('saved');
          setSavedAt(new Date());
          if (!options?.quiet) setNotice(null);
        }
        if (body.data?.details) {
          setData((current) =>
            current
              ? {
                  ...current,
                  details: body.data.details as AgentOnboardingDetails,
                }
              : current,
          );
        }
        return true;
      } catch (error) {
        if (sequence === saveSequence.current) {
          setSaveState('error');
          setNotice(error instanceof Error ? error.message : 'Draft save failed.');
        }
        return false;
      }
    },
    [],
  );

  const patchSection = React.useCallback(
    <K extends AgentDetailsSection>(
      section: K,
      values: Partial<AgentOnboardingDetails[K]>,
    ) => {
      sectionRef.current = section;
      const next = {
        ...draftRef.current,
        [section]: {
          ...draftRef.current[section],
          ...values,
        },
      } as AgentOnboardingDetails;
      draftRef.current = next;
      setDraft(next);
      setSaveState('unsaved');

      if (autosaveTimer.current != null) window.clearTimeout(autosaveTimer.current);
      autosaveTimer.current = window.setTimeout(() => {
        void persistSection(section, next, { quiet: true });
      }, 900);
    },
    [persistSection],
  );

  const saveAndLeave = React.useCallback(async () => {
    if (autosaveTimer.current != null) window.clearTimeout(autosaveTimer.current);
    const saved = await persistSection(sectionRef.current, draftRef.current);
    if (saved) {
      setExitConfirmOpen(false);
      onExit();
    }
  }, [onExit, persistSection]);

  const primaryPhoneVerified = status.facts?.phoneVerified ?? false;
  const currentIssues = React.useMemo(() => {
    if (stepIndex === 0) return profileIssues(draft, primaryPhoneVerified);
    if (stepIndex === 1) return businessIssues(draft);
    if (stepIndex === 2) return locationIssues(draft);
    if (stepIndex === 3) return serviceIssues(draft);
    if (stepIndex === 4) {
      return verificationIssues(draft, status.facts?.idVerified ?? false);
    }
    if (stepIndex === 5) {
      return payoutIssues(
        payout,
        payoutDeferred,
        serverStepDone(status, 'agentSettlement') ||
          serverStepSkipped(status, 'agentSettlement'),
      );
    }
    return reviewIssues(draft, status, primaryPhoneVerified, payoutDeferred);
  }, [draft, payout, payoutDeferred, primaryPhoneVerified, status, stepIndex]);

  const canLeaveCurrentStep = currentIssues.length === 0;

  async function verifyPhone() {
    setPhoneError(null);
    if (!/^\+?[0-9\s-]{10,15}$/.test(draft.profile.businessPhone)) {
      setPhoneError('Enter a valid phone number first.');
      return;
    }
    setPhoneBusy(true);
    try {
      if (phoneFlow === 'idle') {
        await readJson(
          await fetch('/api/onboarding/contact', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ phone: draft.profile.businessPhone }),
          }),
        );
        setPhoneFlow('code');
      } else {
        if (!/^\d{6}$/.test(phoneCode)) {
          throw new Error('Enter the six-digit code.');
        }
        await readJson(
          await fetch('/api/onboarding/phone/verify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code: phoneCode }),
          }),
        );
        setPhoneFlow('verifying');
        await refreshStatus();
        setPhoneFlow('idle');
        setPhoneCode('');
      }
    } catch (error) {
      setPhoneError(error instanceof Error ? error.message : 'Phone verification failed.');
    } finally {
      setPhoneBusy(false);
    }
  }

  async function uploadPhoto(file: File) {
    setPhotoBusy(true);
    setNotice(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const body = await readJson(
        await fetch('/api/onboarding/agent/photo', {
          method: 'POST',
          body: formData,
        }),
      );
      setData((current) =>
        current
          ? { ...current, profile: { ...current.profile, avatarUrl: body.data.url } }
          : current,
      );
      patchSection('profile', { photoPublicId: body.data.publicId });
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Photo upload failed.');
    } finally {
      setPhotoBusy(false);
    }
  }

  async function removePhoto() {
    setPhotoBusy(true);
    try {
      await readJson(
        await fetch('/api/onboarding/agent/photo', { method: 'DELETE' }),
      );
      setData((current) =>
        current
          ? { ...current, profile: { ...current.profile, avatarUrl: null } }
          : current,
      );
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not remove the photograph.');
    } finally {
      setPhotoBusy(false);
    }
  }

  async function uploadVerificationDocument(
    file: File,
    kind: 'businessDocumentIds' | 'professionalDocumentIds',
  ) {
    setDocumentBusy(kind);
    setDocumentError(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('type', 'verification');
      const body = await readJson(
        await fetch('/api/documents', { method: 'POST', body: formData }),
      );
      const current = draftRef.current.verification[kind];
      patchSection('verification', {
        [kind]: [...current, body.document.id],
      });
    } catch (error) {
      setDocumentError(
        error instanceof Error ? error.message : 'The document could not be uploaded.',
      );
    } finally {
      setDocumentBusy(null);
    }
  }

  async function pollIdentity() {
    setIdentityBusy(true);
    setIdentityError(null);
    try {
      for (let attempt = 0; attempt < 10; attempt += 1) {
        const response = await fetch('/api/verification/dojah/status', {
          cache: 'no-store',
        });
        const body = await response.json().catch(() => ({}));
        const state = body?.data?.status;
        if (state === 'approved') {
          await refreshStatus();
          return;
        }
        if (state === 'rejected') {
          throw new Error(
            'Verification was not approved. Retry with a clear document and good lighting.',
          );
        }
        await new Promise((resolve) => window.setTimeout(resolve, 1500));
      }
      throw new Error('Verification is still processing. Check this step again shortly.');
    } catch (error) {
      setIdentityError(
        error instanceof Error ? error.message : 'Could not refresh identity status.',
      );
    } finally {
      setIdentityBusy(false);
    }
  }

  async function saveCoreStep(index: number) {
    if (index === 0) {
      await readJson(
        await fetch('/api/onboarding/agent/profile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            legalName: draft.profile.legalName.trim(),
            businessPhone: draft.profile.businessPhone.trim(),
            corporateEmail: draft.profile.corporateEmail.trim() || undefined,
          }),
        }),
      );
    }

    if (index === 2) {
      await readJson(
        await fetch('/api/onboarding/location', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            countryCode: draft.operating.countryCode,
            jurisdictionId: draft.operating.jurisdictionId,
            city: draft.operating.city.trim(),
            addressLine1: draft.operating.addressLine1.trim() || undefined,
            addressLine2: draft.operating.addressLine2.trim() || undefined,
          }),
        }),
      );
      await readJson(
        await fetch('/api/onboarding/agent/territory', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            operationalTerritories: draft.operating.operationalTerritories,
            focusAreas: draft.operating.focusAreas,
            activeListingsCount: data?.territory.activeListingsCount ?? undefined,
          }),
        }),
      );
    }

    if (index === 3) {
      await readJson(
        await fetch('/api/onboarding/agent/services', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ services: draft.services.services }),
        }),
      );
    }

    if (index === 4) {
      const business = draft.business;
      await readJson(
        await fetch('/api/onboarding/agent/license', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            board: draft.verification.board.trim() || undefined,
            licenseNumber: draft.verification.licenseNumber.trim() || undefined,
            isAgency: business.agentType === 'affiliated' || business.agentType === 'broker',
            agencyName:
              business.agentType === 'affiliated'
                ? business.brokerageName.trim() || undefined
                : business.registeredName.trim() || undefined,
            agencyRegistrationNumber:
              business.brokerageRegistration.trim() ||
              business.cacNumber.trim() ||
              undefined,
            codeOfConductConsent: true,
          }),
        }),
      );
    }

    if (index === 5 && !payoutDeferred) {
      await readJson(
        await fetch('/api/onboarding/agent/settlement', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            bankName: bankNameForCode(banks, payout.bankCode) || payout.bankName,
            bankCode: payout.bankCode,
            accountName: payout.accountName,
            accountNumber: payout.accountNumber,
            commissionSplitPercent: payout.commissionSplitPercent
              ? Number(payout.commissionSplitPercent)
              : undefined,
            primaryDeviceOs: payout.primaryDeviceOs,
            crmNotes: payout.crmNotes || undefined,
          }),
        }),
      );
    }

    if (index === 5 && payoutDeferred) {
      await readJson(
        await fetch('/api/onboarding/skip', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ step: 'agentSettlement' }),
        }),
      );
    }
  }

  async function submitProfile() {
    setNotice(null);
    if (currentIssues.length > 0) {
      setAttempted(true);
      setNotice('Complete the outstanding requirements before submitting your profile.');
      return;
    }

    setSavingStep(true);
    try {
      await persistSection('review', draftRef.current);
      const body = await readJson(
        await fetch('/api/onboarding/complete', { method: 'POST' }),
      );
      await refreshStatus();
      setSubmitted({
        applicationReference:
          body.data?.applicationReference ||
          draftRef.current.review.applicationReference ||
          null,
        verifiedIdentity: status.facts?.idVerified ?? false,
        payoutDeferred:
          payoutDeferred ||
          serverStepSkipped(status, 'agentSettlement'),
      });
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not submit your profile.');
    } finally {
      setSavingStep(false);
    }
  }

  async function continueStep() {
    setAttempted(true);
    if (currentIssues.length > 0) {
      setNotice(currentIssues[0]);
      return;
    }

    setSavingStep(true);
    setNotice(null);
    if (autosaveTimer.current != null) window.clearTimeout(autosaveTimer.current);
    try {
      const section = STEPS[stepIndex].key;
      const sectionKey =
        section === 'location'
          ? 'operating'
          : section === 'payout'
            ? 'payout'
            : section;
      const saved = await persistSection(
        sectionKey as AgentDetailsSection,
        draftRef.current,
        { quiet: true },
      );
      if (!saved) throw new Error('Your draft could not be saved.');
      await saveCoreStep(stepIndex);
      await refreshStatus();
      setSaveState('saved');
      setSavedAt(new Date());
      setAttempted(false);
      setStepIndex((current) => Math.min(current + 1, STEPS.length - 1));
      window.requestAnimationFrame(() => {
        document.querySelector('[data-agent-onboarding-scroll]')?.scrollTo({
          top: 0,
          behavior: 'smooth',
        });
      });
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'This step could not be saved.');
    } finally {
      setSavingStep(false);
    }
  }

  function goBack() {
    setNotice(null);
    setAttempted(false);
    setStepIndex((current) => Math.max(0, current - 1));
  }

  if (loading) {
    return (
      <div className="dossier-theme flex min-h-[70dvh] items-center justify-center bg-[var(--surface-container-lowest)]">
        <div className="flex items-center gap-3 text-sm font-medium text-[var(--on-surface-variant)]">
          <Loader2 className="h-5 w-5 animate-spin text-[var(--accent)]" />
          Preparing your workspace setup…
        </div>
      </div>
    );
  }

  if (loadError || !data) {
    return (
      <div className="dossier-theme flex min-h-[70dvh] items-center justify-center bg-[var(--surface-container-lowest)] px-6">
        <div className="max-w-md text-center">
          <AlertCircle className="mx-auto h-8 w-8 text-[#ba1a1a]" />
          <h2 className="mt-4 text-xl font-semibold text-[var(--on-surface)]">
            We couldn&apos;t load your workspace setup
          </h2>
          <p className="mt-2 text-sm leading-6 text-[var(--on-surface-variant)]">
            {loadError}
          </p>
          <div className="mt-5 flex justify-center gap-2">
            <Button variant="secondary" onClick={onExit}>
              {copyText('common.close')}
            </Button>
            <Button
              onClick={() => {
                setLoading(true);
                setLoadError(null);
                loadDetails()
                  .catch((error) =>
                    setLoadError(
                      error instanceof Error ? error.message : 'Could not load your workspace.',
                    ),
                  )
                  .finally(() => setLoading(false));
              }}
            >
              {copyText('common.tryAgain')}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (submitted) {
    return (
      <SubmissionConfirmation
        reference={submitted.applicationReference}
        verifiedIdentity={submitted.verifiedIdentity}
        payoutDeferred={submitted.payoutDeferred}
        onContinue={onComplete}
      />
    );
  }

  const completedCount = STEPS.filter((_, index) =>
    stageComplete(index, status, draft, payoutDeferred),
  ).length;
  const reviewLocked =
    !serverStepDone(status, 'agentProfile') ||
    !serverStepDone(status, 'location') ||
    !serverStepDone(status, 'identity') ||
    !serverStepDone(status, 'agentLicense') ||
    !serverStepDone(status, 'agentTerritory') ||
    !serverStepDone(status, 'agentServices');
  const currentStep = STEPS[stepIndex];
  const currentStepIsLast = stepIndex === STEPS.length - 1;
  const accountNamePreview = preview?.resolvedName || payout.accountName;

  return (
    <div className="dossier-theme flex h-full min-h-0 flex-col overflow-hidden bg-[var(--surface-container-lowest)] text-[var(--on-surface)]">
      <header className="shrink-0 border-b border-[var(--border)] bg-[var(--surface-container-lowest)]">
        <div className="flex h-14 items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <PropatiBoxLogo size="sm" href={null} />
            <span className="hidden h-4 w-px bg-[var(--border)] sm:block" />
            <p className="hidden truncate text-xs font-medium text-[var(--on-surface-variant)] sm:block">
              {copyText('onboarding.agentWorkspaceSetup')}
            </p>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2">
            <LocaleSwitcher />
            <AutosaveIndicator state={saveState} savedAt={savedAt} />
            <StepCount current={stepIndex + 1} total={STEPS.length} />
            <button
              type="button"
              onClick={saveAndLeave}
              disabled={saveState === 'saving'}
              className="hidden h-9 rounded-lg px-3 text-sm font-semibold text-[var(--on-surface-variant)] transition-colors hover:bg-[var(--surface-container-low)] hover:text-[var(--on-surface)] disabled:opacity-50 sm:inline-flex sm:items-center"
            >
              {copyText('onboarding.saveAndExit')}
            </button>
            <button
              type="button"
              onClick={requestExit}
              aria-label="Close agent workspace setup"
              className="grid h-9 w-9 place-items-center rounded-lg text-[var(--on-surface-variant)] transition-colors hover:bg-[var(--surface-container-low)] hover:text-[var(--on-surface)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2 border-t border-[var(--border)]/70 px-4 py-4 sm:px-6 sm:py-5">
          <div className="min-w-0 max-w-[72ch]">
            <h1 className="text-[22px] font-semibold tracking-[-0.025em] sm:text-[25px]">
              Set Up Your Agent Workspace
            </h1>
            <p className="mt-1 text-sm leading-5 text-[var(--on-surface-variant)]">
              Complete your professional profile and account setup to start managing your real
              estate activities on Propatibox.
            </p>
          </div>
          <p className="shrink-0 text-xs font-medium text-[var(--on-surface-variant)]">
            {completedCount} of {STEPS.length} stages complete
          </p>
        </div>
      </header>

      <div className="min-h-0 flex-1 lg:grid lg:grid-cols-[286px_minmax(0,1fr)]">
        <aside className="shrink-0 border-b border-[var(--border)] bg-[var(--surface-container-low)] lg:min-h-0 lg:overflow-y-auto lg:border-b-0 lg:border-r">
          <div className="px-3 py-3 lg:px-5 lg:py-6">
            <DesktopJourney
              stepIndex={stepIndex}
              status={status}
              draft={draft}
              payoutDeferred={payoutDeferred}
              reviewLocked={reviewLocked}
              onSelect={setStepIndex}
            />
            <MobileJourney
              stepIndex={stepIndex}
              status={status}
              draft={draft}
              payoutDeferred={payoutDeferred}
              reviewLocked={reviewLocked}
              onSelect={setStepIndex}
            />
            <div className="mt-6 hidden rounded-xl border border-[var(--border)] bg-[var(--surface-container-lowest)] p-4 lg:block">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <ShieldCheck className="h-4 w-4 text-[var(--accent)]" />
                Secure setup
              </div>
              <p className="mt-2 text-xs leading-5 text-[var(--on-surface-variant)]">
                Identity checks are completed by Dojah. Payout accounts are resolved by Paystack
                before commission becomes eligible.
              </p>
            </div>
          </div>
        </aside>

        <div className="flex min-h-0 min-w-0 flex-col">
          <main
            data-agent-onboarding-scroll
            className="agent-onboarding-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain"
          >
            <div ref={stepRef} key={currentStep.key} className="mx-auto w-full max-w-[820px] px-4 py-6 sm:px-7 sm:py-8">
              {stepIndex === 0 ? (
                <ProfileStep
                  draft={draft}
                  patch={patchSection}
                  avatarUrl={data.profile.avatarUrl}
                  photoBusy={photoBusy}
                  phoneVerified={primaryPhoneVerified}
                  phoneFlow={phoneFlow}
                  phoneBusy={phoneBusy}
                  phoneCode={phoneCode}
                  phoneError={phoneError}
                  attempted={attempted}
                  languageDraft={languageDraft}
                  setLanguageDraft={setLanguageDraft}
                  onUploadPhoto={uploadPhoto}
                  onRemovePhoto={removePhoto}
                  onVerifyPhone={verifyPhone}
                  setPhoneCode={setPhoneCode}
                />
              ) : null}
              {stepIndex === 1 ? (
                <BusinessStep draft={draft} patch={patchSection} attempted={attempted} />
              ) : null}
              {stepIndex === 2 ? (
                <LocationStep
                  draft={draft}
                  patch={patchSection}
                  status={status}
                  countries={countries}
                  jurisdictions={jurisdictions}
                  loading={locationsLoading}
                  additionalTerritory={additionalTerritory}
                  setAdditionalTerritory={setAdditionalTerritory}
                  attempted={attempted}
                />
              ) : null}
              {stepIndex === 3 ? (
                <ServicesStep draft={draft} patch={patchSection} attempted={attempted} />
              ) : null}
              {stepIndex === 4 ? (
                <VerificationStep
                  draft={draft}
                  patch={patchSection}
                  status={status}
                  attempted={attempted}
                  identityBusy={identityBusy}
                  identityError={identityError}
                  onIdentityComplete={pollIdentity}
                  documentBusy={documentBusy}
                  documentError={documentError}
                  onDocumentUpload={uploadVerificationDocument}
                />
              ) : null}
              {stepIndex === 5 ? (
                <PayoutStep
                  draft={draft}
                  patch={patchSection}
                  payout={payout}
                  setPayout={setPayout}
                  payoutDeferred={payoutDeferred}
                  setPayoutDeferred={setPayoutDeferred}
                  banks={banks}
                  banksLoading={banksLoading}
                  banksError={banksError}
                  preview={preview}
                  checking={checking}
                  status={status}
                  attempted={attempted}
                  accountNamePreview={accountNamePreview}
                />
              ) : null}
              {stepIndex === 6 ? (
                <ReviewStep
                  draft={draft}
                  patch={patchSection}
                  status={status}
                  data={data}
                  payout={payout}
                  payoutDeferred={payoutDeferred}
                  phoneVerified={primaryPhoneVerified}
                  attempted={attempted}
                  onEdit={setStepIndex}
                />
              ) : null}
            </div>
          </main>

          <footer className="shrink-0 border-t border-[var(--border)] bg-[var(--surface-container-lowest)] px-4 py-3 sm:px-6">
            <div className="mx-auto flex w-full max-w-[820px] flex-wrap items-center justify-between gap-3">
              <Button
                variant="secondary"
                onClick={goBack}
                disabled={stepIndex === 0 || savingStep}
                className="min-w-[88px]"
              >
                <ArrowLeft className="h-4 w-4" />
                {copyText('common.back')}
              </Button>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  onClick={saveAndLeave}
                  disabled={savingStep || saveState === 'saving'}
                  className="hidden min-w-[104px] sm:inline-flex"
                >
                  {copyText('onboarding.saveAndExit')}
                </Button>
                <Button
                  onClick={currentStepIsLast ? submitProfile : continueStep}
                  disabled={
                    savingStep ||
                    (currentStepIsLast
                      ? currentIssues.length > 0
                      : !canLeaveCurrentStep || phoneFlow !== 'idle')
                  }
                  className="min-w-[132px]"
                >
                  {savingStep ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  {currentStepIsLast ? 'Submit Agent Profile' : copyText('common.continue')}
                  {!savingStep ? <ArrowRight className="h-4 w-4" /> : null}
                </Button>
              </div>
            </div>
            {attempted && currentIssues.length > 0 ? (
              <p className="mx-auto mt-2 max-w-[820px] text-xs font-medium text-[#b42318]">
                {currentIssues[0]}
              </p>
            ) : notice ? (
              <p className="mx-auto mt-2 max-w-[820px] text-xs font-medium text-[#b42318]">
                {notice}
              </p>
            ) : null}
          </footer>
        </div>
      </div>

      {exitConfirmOpen ? (
        <div className="absolute inset-0 z-20 grid place-items-center bg-black/35 p-4">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="agent-exit-title"
            className="w-full max-w-sm rounded-2xl bg-[var(--surface-container-lowest)] p-5 shadow-[0_20px_50px_-15px_rgba(0,0,0,0.4)]"
          >
            <h2 id="agent-exit-title" className="text-base font-semibold">
              Save your changes before leaving?
            </h2>
            <p className="mt-2 text-sm leading-6 text-[var(--on-surface-variant)]">
              Your latest edits have not finished saving. Save and exit to keep this progress.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setExitConfirmOpen(false)}>
                {copyText('operations.keepEditing')}
              </Button>
              <Button onClick={saveAndLeave} disabled={saveState === 'saving'}>
                {copyText('onboarding.saveAndExit')}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function DesktopJourney({
  stepIndex,
  status,
  draft,
  payoutDeferred,
  reviewLocked,
  onSelect,
}: {
  stepIndex: number;
  status: OnboardingStatus;
  draft: AgentOnboardingDetails;
  payoutDeferred: boolean;
  reviewLocked: boolean;
  onSelect: (index: number) => void;
}) {
  const copyText = useTranslations();

  return (
    <nav aria-label="Workspace setup stages" className="hidden lg:block">
      <p className="px-2 text-xs font-semibold text-[var(--on-surface-variant)]">
        Workspace setup
      </p>
      <ol className="mt-4">
        {STEPS.map((step, index) => {
          const done = stageComplete(index, status, draft, payoutDeferred);
          const current = index === stepIndex;
          const locked = step.key === 'review' && reviewLocked;
          const Icon = step.icon;
          return (
            <li key={step.key} className="relative pb-2 last:pb-0">
              {index < STEPS.length - 1 ? (
                <span
                  aria-hidden
                  className={cn(
                    'absolute left-[21px] top-11 h-[calc(100%-22px)] w-px',
                    done ? 'bg-[var(--accent)]' : 'bg-[var(--border)]',
                  )}
                />
              ) : null}
              <button
                type="button"
                onClick={() => !locked && onSelect(index)}
                disabled={locked}
                aria-current={current ? 'step' : undefined}
                className={cn(
                  'relative flex w-full items-start gap-3 rounded-xl px-2 py-3 text-left transition-colors',
                  current
                    ? 'bg-[var(--surface-container-lowest)]'
                    : 'hover:bg-[var(--surface-container-lowest)]/70',
                  locked ? 'cursor-not-allowed opacity-55' : '',
                )}
              >
                <span
                  className={cn(
                    'relative z-10 grid h-10 w-10 shrink-0 place-items-center rounded-full border text-xs font-semibold',
                    done
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                      : current
                        ? 'border-[var(--accent)] bg-[var(--surface-container-lowest)] text-[var(--accent)]'
                        : 'border-[var(--border)] bg-[var(--surface-container-lowest)] text-[var(--on-surface-variant)]',
                  )}
                >
                  {done ? (
                    <Check className="h-4 w-4" strokeWidth={3} />
                  ) : locked ? (
                    <LockKeyhole className="h-4 w-4" />
                  ) : (
                    <Icon className="h-4 w-4" />
                  )}
                </span>
                <span className="min-w-0 pt-0.5">
                  <span className="block text-[10px] font-semibold uppercase tracking-[0.05em] text-[var(--on-surface-variant)]">
                    {step.number}
                  </span>
                  <span
                    className={cn(
                      'mt-0.5 block text-sm font-semibold leading-[18px]',
                      current ? 'text-[var(--on-surface)]' : 'text-[var(--on-surface-variant)]',
                    )}
                  >
                    {step.label}
                  </span>
                  <span className="mt-1 block text-[11px] font-medium text-[var(--on-surface-variant)]">
                    {done
                      ? copyText('common.complete')
                      : current
                        ? copyText('common.inProgress')
                        : locked
                          ? 'Complete earlier stages'
                          : copyText('common.notStarted')}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function MobileJourney({
  stepIndex,
  status,
  draft,
  payoutDeferred,
  reviewLocked,
  onSelect,
}: {
  stepIndex: number;
  status: OnboardingStatus;
  draft: AgentOnboardingDetails;
  payoutDeferred: boolean;
  reviewLocked: boolean;
  onSelect: (index: number) => void;
}) {
  return (
    <nav aria-label="Workspace setup stages" className="lg:hidden">
      <div className="flex gap-2 overflow-x-auto pb-1">
        {STEPS.map((step, index) => {
          const done = stageComplete(index, status, draft, payoutDeferred);
          const current = index === stepIndex;
          const locked = step.key === 'review' && reviewLocked;
          return (
            <button
              key={step.key}
              type="button"
              onClick={() => !locked && onSelect(index)}
              disabled={locked}
              aria-current={current ? 'step' : undefined}
              className={cn(
                'flex shrink-0 items-center gap-2 rounded-full border px-3 py-2 text-xs font-semibold',
                current
                  ? 'border-[var(--accent)] bg-[var(--surface-container-lowest)] text-[var(--accent)]'
                  : 'border-[var(--border)] bg-[var(--surface-container-lowest)] text-[var(--on-surface-variant)]',
                locked && 'opacity-50',
              )}
            >
              <span
                className={cn(
                  'grid h-5 w-5 place-items-center rounded-full text-[10px]',
                  done
                    ? 'bg-[var(--accent)] text-white'
                    : 'bg-[var(--surface-container-low)]',
                )}
              >
                {done ? <Check className="h-3 w-3" /> : locked ? <LockKeyhole className="h-3 w-3" /> : step.number}
              </span>
              {step.shortLabel}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

function ProfileStep({
  draft,
  patch,
  avatarUrl,
  photoBusy,
  phoneVerified,
  phoneFlow,
  phoneBusy,
  phoneCode,
  phoneError,
  attempted,
  languageDraft,
  setLanguageDraft,
  onUploadPhoto,
  onRemovePhoto,
  onVerifyPhone,
  setPhoneCode,
}: {
  draft: AgentOnboardingDetails;
  patch: <K extends AgentDetailsSection>(
    section: K,
    values: Partial<AgentOnboardingDetails[K]>,
  ) => void;
  avatarUrl: string | null;
  photoBusy: boolean;
  phoneVerified: boolean;
  phoneFlow: 'idle' | 'code' | 'verifying';
  phoneBusy: boolean;
  phoneCode: string;
  phoneError: string | null;
  attempted: boolean;
  languageDraft: string;
  setLanguageDraft: React.Dispatch<React.SetStateAction<string>>;
  onUploadPhoto: (file: File) => void;
  onRemovePhoto: () => void;
  onVerifyPhone: () => void;
  setPhoneCode: React.Dispatch<React.SetStateAction<string>>;
}) {
  const copyText = useTranslations();

  const issues = profileIssues(draft, phoneVerified);
  const hasIssue = (fragment: string) =>
    attempted && issues.some((issue) => issue.toLowerCase().includes(fragment));
  const fileRef = React.useRef<HTMLInputElement>(null);

  return (
    <StepFrame
      title="Personal profile and contact"
      description="Introduce yourself to clients and keep the contact details on your agent profile current."
    >
      <FormSection title="Profile photograph" description="Use a clear, professional headshot.">
        <div className="flex flex-col gap-4 rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface-container-low)] p-4 sm:flex-row sm:items-center">
          <div className="grid h-24 w-24 shrink-0 place-items-center overflow-hidden rounded-2xl bg-[var(--surface-container)]">
            {avatarUrl ? (
              <img src={avatarUrl} alt="Agent profile" className="h-full w-full object-cover" />
            ) : (
              <UserRound className="h-8 w-8 text-[var(--on-surface-variant)]" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">Profile photograph</p>
            <p className="mt-1 text-xs leading-5 text-[var(--on-surface-variant)]">
              JPG, PNG or WebP. Maximum 8 MB. The image is used on your professional profile.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) onUploadPhoto(file);
                  event.target.value = '';
                }}
              />
              <Button
                type="button"
                variant="secondary"
                onClick={() => fileRef.current?.click()}
                disabled={photoBusy}
              >
                {photoBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : avatarUrl ? (
                  <ImagePlus className="h-4 w-4" />
                ) : (
                  <UploadCloud className="h-4 w-4" />
                )}
                {avatarUrl ? 'Replace photo' : 'Upload photo'}
              </Button>
              {avatarUrl ? (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={onRemovePhoto}
                  disabled={photoBusy}
                >
                  <Trash2 className="h-4 w-4" />
                  {copyText('common.remove')}
                </Button>
              ) : null}
            </div>
          </div>
        </div>
      </FormSection>

      <FormSection
        title="Personal and professional identity"
        description="Your legal name is used for verification. Your display name and title appear on client-facing surfaces."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label={copyText('account.fullLegalName')}
            required
            error={hasIssue('legal name') ? 'Enter your full legal name.' : undefined}
          >
            <TextInput
              value={draft.profile.legalName}
              onChange={(event) =>
                patch('profile', { legalName: event.currentTarget.value })
              }
              autoComplete="name"
              placeholder="Your name exactly as it appears on your identification"
              invalid={hasIssue('legal name')}
            />
          </Field>
          <Field
            label="Professional display name"
            required
            error={hasIssue('name clients') ? 'Add the name clients should see.' : undefined}
          >
            <TextInput
              value={draft.profile.displayName}
              onChange={(event) =>
                patch('profile', { displayName: event.currentTarget.value })
              }
              placeholder="e.g. Tunde Balogun"
              invalid={hasIssue('name clients')}
            />
          </Field>
          <Field label={copyText('operations.professionalTitle')}>
            <TextInput
              value={draft.profile.professionalTitle}
              onChange={(event) =>
                patch('profile', { professionalTitle: event.currentTarget.value })
              }
              placeholder="e.g. Senior Property Advisor"
            />
          </Field>
          <Field label={copyText('operations.yearsOfExperience')}>
            <TextInput
              type="number"
              min={0}
              max={80}
              inputMode="numeric"
              value={draft.profile.yearsExperience ?? ''}
              onChange={(event) =>
                patch('profile', {
                  yearsExperience:
                    event.currentTarget.value === ''
                      ? undefined
                      : Number(event.currentTarget.value),
                })
              }
              placeholder="e.g. 6"
            />
          </Field>
        </div>
      </FormSection>

      <FormSection
        title="Contact details"
        description="These details are used for account updates, client enquiries and secure notifications."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Primary email address"
            required
            error={hasIssue('email') ? 'Enter a valid email address.' : undefined}
          >
            <TextInput
              type="email"
              value={draft.profile.corporateEmail}
              onChange={(event) =>
                patch('profile', { corporateEmail: event.currentTarget.value })
              }
              autoComplete="email"
              placeholder="you@example.com"
              invalid={hasIssue('email')}
            />
          </Field>
          <Field
            label="Primary phone number"
            required
            error={hasIssue('phone') ? 'Enter a valid phone number.' : undefined}
          >
            <div className="flex gap-2">
              <TextInput
                type="tel"
                value={draft.profile.businessPhone}
                onChange={(event) =>
                  patch('profile', { businessPhone: event.currentTarget.value })
                }
                autoComplete="tel"
                placeholder="+234 801 234 5678"
                invalid={hasIssue('phone')}
              />
              <span
                className={cn(
                  'inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold',
                  phoneVerified
                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300'
                    : 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300',
                )}
              >
                {phoneVerified ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Clock3 className="h-3.5 w-3.5" />}
                {phoneVerified ? copyText('common.verified') : copyText('operations.unverified')}
              </span>
            </div>
          </Field>
          <Field label="WhatsApp number" hint="Only add this if it differs from your primary phone.">
            <TextInput
              type="tel"
              value={draft.profile.whatsappNumber}
              onChange={(event) =>
                patch('profile', { whatsappNumber: event.currentTarget.value })
              }
              placeholder="+234 802 345 6789"
            />
          </Field>
        </div>

        {!phoneVerified ? (
          <div className="mt-4 rounded-xl bg-[var(--surface-container-low)] p-4">
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">Verify your primary number</p>
                <p className="mt-1 text-xs leading-5 text-[var(--on-surface-variant)]">
                  A six-digit code confirms that account updates and client enquiries reach you.
                </p>
                {phoneFlow === 'code' ? (
                  <div className="mt-3 flex max-w-sm gap-2">
                    <TextInput
                      value={phoneCode}
                      onChange={(event) =>
                        setPhoneCode(event.currentTarget.value.replace(/\D/g, '').slice(0, 6))
                      }
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      placeholder="Enter 6-digit code"
                    />
                    <Button type="button" onClick={onVerifyPhone} disabled={phoneBusy}>
                      {phoneBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                      {copyText('authentication.verify')}
                    </Button>
                  </div>
                ) : (
                  <Button
                    type="button"
                    variant="secondary"
                    className="mt-3"
                    onClick={onVerifyPhone}
                    disabled={phoneBusy}
                  >
                    {phoneBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                    {phoneFlow === 'verifying' ? 'Confirming…' : 'Send verification code'}
                  </Button>
                )}
                {phoneError ? (
                  <p className="mt-2 text-xs font-medium text-[#b42318]">{phoneError}</p>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}
      </FormSection>

      <FormSection
        title="Professional bio"
        description="Give clients a concise picture of your experience and the property work you do."
      >
        <Field
          label="Biography"
          hint={`${draft.profile.biography.length}/600 characters`}
        >
          <textarea
            value={draft.profile.biography}
            onChange={(event) =>
              patch('profile', {
                biography: event.currentTarget.value.slice(0, 600),
              })
            }
            rows={5}
            placeholder="Describe your experience, local market knowledge and the clients you work best with."
            className={inputClass(false, 'min-h-[132px] resize-y py-3')}
          />
        </Field>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Languages spoken">
            <div className="flex gap-2">
              <TextInput
                value={languageDraft}
                onChange={(event) => setLanguageDraft(event.currentTarget.value)}
                placeholder="e.g. English"
                onKeyDown={(event) => {
                  if (event.key !== 'Enter') return;
                  event.preventDefault();
                  const value = languageDraft.trim();
                  if (!value || draft.profile.languages.includes(value)) return;
                  patch('profile', {
                    languages: [...draft.profile.languages, value],
                  });
                  setLanguageDraft('');
                }}
              />
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  const value = languageDraft.trim();
                  if (!value || draft.profile.languages.includes(value)) return;
                  patch('profile', {
                    languages: [...draft.profile.languages, value],
                  });
                  setLanguageDraft('');
                }}
              >
                {copyText('workspace.add')}
              </Button>
            </div>
            {draft.profile.languages.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-2">
                {draft.profile.languages.map((language) => (
                  <span
                    key={language}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-container-low)] px-2.5 py-1 text-xs font-medium"
                  >
                    <Languages className="h-3 w-3 text-[var(--accent)]" />
                    {language}
                    <button
                      type="button"
                      aria-label={copyText('workflow.remove', { value: language })}
                      onClick={() =>
                        patch('profile', {
                          languages: draft.profile.languages.filter(
                            (item) => item !== language,
                          ),
                        })
                      }
                      className="text-[var(--on-surface-variant)] hover:text-[var(--on-surface)]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            ) : null}
          </Field>
        </div>
      </FormSection>
    </StepFrame>
  );
}

function BusinessStep({
  draft,
  patch,
  attempted,
}: {
  draft: AgentOnboardingDetails;
  patch: <K extends AgentDetailsSection>(
    section: K,
    values: Partial<AgentOnboardingDetails[K]>,
  ) => void;
  attempted: boolean;
}) {
  const copyText = useTranslations();

  const business = draft.business;
  const issues = businessIssues(draft);
  const hasIssue = (fragment: string) =>
    attempted && issues.some((issue) => issue.toLowerCase().includes(fragment));

  const agentTypes: Array<{
    value: AgentType;
    title: string;
    description: string;
    icon: React.ElementType;
  }> = [
    {
      value: 'independent',
      title: 'Independent Real Estate Agent',
      description: 'I operate independently and manage my own real estate activities.',
      icon: UserCheck,
    },
    {
      value: 'affiliated',
      title: 'Agency-Affiliated Agent',
      description: 'I work under an established real estate agency or brokerage.',
      icon: Building2,
    },
    {
      value: 'broker',
      title: 'Broker / Agency Owner',
      description: 'I own, manage or represent a registered real estate brokerage.',
      icon: BriefcaseBusiness,
    },
  ];

  return (
    <StepFrame
      title="Agent type and business information"
      description="Your professional role determines which business and affiliation details we ask for."
    >
      <FormSection
        title="What best describes your professional role?"
        description="Choose one. You can update this later as your brokerage relationship changes."
      >
        <div className="grid gap-3">
          {agentTypes.map((option) => {
            const selected = business.agentType === option.value;
            const Icon = option.icon;
            return (
              <button
                key={option.value}
                type="button"
                onClick={() =>
                  patch('business', {
                    agentType: option.value,
                  })
                }
                aria-pressed={selected}
                className={cn(
                  'flex items-start gap-3 rounded-xl border p-4 text-left transition-colors',
                  selected
                    ? 'border-[var(--accent)] bg-[var(--surface-container-low)]'
                    : 'border-[var(--border)] bg-[var(--surface-container-lowest)] hover:border-[var(--accent)]/50',
                )}
              >
                <span
                  className={cn(
                    'grid h-10 w-10 shrink-0 place-items-center rounded-xl',
                    selected
                      ? 'bg-[var(--accent)] text-white'
                      : 'bg-[var(--surface-container-low)] text-[var(--on-surface-variant)]',
                  )}
                >
                  <Icon className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{option.title}</span>
                  <span className="mt-1 block text-xs leading-5 text-[var(--on-surface-variant)]">
                    {option.description}
                  </span>
                </span>
                <span
                  className={cn(
                    'mt-1 grid h-5 w-5 shrink-0 place-items-center rounded-full border',
                    selected
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                      : 'border-[var(--border)]',
                  )}
                >
                  {selected ? <Check className="h-3 w-3" strokeWidth={3} /> : null}
                </span>
              </button>
            );
          })}
        </div>
        {attempted && !business.agentType ? (
          <InlineError>Choose the role that best describes your professional work.</InlineError>
        ) : null}
      </FormSection>

      {business.agentType === 'independent' ? (
        <FormSection
          title="Independent operating details"
          description="Add a trading name or business contact only where it applies to your work."
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Business or trading name">
              <TextInput
                value={business.tradingName}
                onChange={(event) =>
                  patch('business', { tradingName: event.currentTarget.value })
                }
                placeholder={copyText('common.optional')}
              />
            </Field>
            <Field label="Business registration status">
              <Select
                value={business.registrationStatus ?? ''}
                onChange={(event) =>
                  patch('business', {
                    registrationStatus:
                      (event.currentTarget.value as
                        | 'registered'
                        | 'not_registered'
                        | 'in_progress') || undefined,
                  })
                }
              >
                <option value="">Select status</option>
                <option value="registered">{copyText('workflow.registered')}</option>
                <option value="not_registered">{copyText('operations.notRegistered')}</option>
                <option value="in_progress">{copyText('operations.registrationInProgress')}</option>
              </Select>
            </Field>
            <Field label={copyText('workspace.businessPhone')}>
              <TextInput
                type="tel"
                value={business.businessPhone}
                onChange={(event) =>
                  patch('business', { businessPhone: event.currentTarget.value })
                }
                placeholder={copyText('common.optional')}
              />
            </Field>
            <Field label={copyText('workflow.businessEmail')}>
              <TextInput
                type="email"
                value={business.businessEmail}
                onChange={(event) =>
                  patch('business', { businessEmail: event.currentTarget.value })
                }
                placeholder={copyText('common.optional')}
              />
            </Field>
          </div>
        </FormSection>
      ) : null}

      {business.agentType === 'affiliated' ? (
        <FormSection
          title="Brokerage relationship"
          description="Tell us where you work and the role you hold. A brokerage relationship is not treated as verified until it is confirmed."
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Agency or brokerage name"
              required
              error={
                hasIssue('brokerage name')
                  ? 'Enter your agency or brokerage name.'
                  : undefined
              }
            >
              <TextInput
                value={business.brokerageName}
                onChange={(event) =>
                  patch('business', { brokerageName: event.currentTarget.value })
                }
                placeholder="Registered brokerage name"
                invalid={hasIssue('brokerage name')}
              />
            </Field>
            <Field label="Agency registration details">
              <TextInput
                value={business.brokerageRegistration}
                onChange={(event) =>
                  patch('business', {
                    brokerageRegistration: event.currentTarget.value,
                  })
                }
                placeholder="CAC or professional registration, where applicable"
              />
            </Field>
            <Field
              label="Branch or office"
              required
              error={hasIssue('branch') ? 'Enter your branch or office.' : undefined}
            >
              <TextInput
                value={business.branch}
                onChange={(event) =>
                  patch('business', { branch: event.currentTarget.value })
                }
                placeholder="e.g. Lekki branch"
                invalid={hasIssue('branch')}
              />
            </Field>
            <Field
              label="Your position"
              required
              error={hasIssue('position') ? 'Enter your position.' : undefined}
            >
              <TextInput
                value={business.position}
                onChange={(event) =>
                  patch('business', { position: event.currentTarget.value })
                }
                placeholder="e.g. Sales Associate"
                invalid={hasIssue('position')}
              />
            </Field>
            <Field
              label="Brokerage contact"
              required
              error={hasIssue('brokerage contact') ? 'Add a brokerage contact.' : undefined}
            >
              <TextInput
                value={business.brokerageContact}
                onChange={(event) =>
                  patch('business', { brokerageContact: event.currentTarget.value })
                }
                placeholder="Phone, email or office contact"
                invalid={hasIssue('brokerage contact')}
              />
            </Field>
            <Field label="Affiliation confirmation">
              <Select
                value={business.invitationStatus ?? 'not_connected'}
                onChange={(event) =>
                  patch('business', {
                    invitationStatus: event.currentTarget.value as
                      | 'not_connected'
                      | 'requested'
                      | 'confirmed',
                  })
                }
              >
                <option value="not_connected">I have not connected the brokerage</option>
                <option value="requested">Affiliation request sent</option>
                <option value="confirmed">Brokerage relationship confirmed</option>
              </Select>
            </Field>
          </div>
          <div className="mt-4 flex items-start gap-3 rounded-xl bg-[var(--surface-container-low)] p-3.5 text-xs leading-5 text-[var(--on-surface-variant)]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
            A brokerage relationship grants access only after the brokerage confirms the affiliation
            on Propatibox.
          </div>
        </FormSection>
      ) : null}

      {business.agentType === 'broker' ? (
        <FormSection
          title="Registered brokerage details"
          description="Company details apply only to brokerage owners and are kept separate from personal identity."
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label={copyText('operations.registeredBusinessName')}
              required
              error={
                hasIssue('registered business name')
                  ? 'Enter the registered business name.'
                  : undefined
              }
            >
              <TextInput
                value={business.registeredName}
                onChange={(event) =>
                  patch('business', { registeredName: event.currentTarget.value })
                }
                placeholder="As registered"
                invalid={hasIssue('registered business name')}
              />
            </Field>
            <Field
              label={copyText('workspace.cacRegistrationNumber')}
              required={business.registrationStatus === 'registered'}
              error={hasIssue('cac registration') ? 'Enter the CAC number.' : undefined}
            >
              <TextInput
                value={business.cacNumber}
                onChange={(event) =>
                  patch('business', { cacNumber: event.currentTarget.value })
                }
                placeholder="RC 1234567"
                invalid={hasIssue('cac registration')}
              />
            </Field>
            <Field
              label={copyText('operations.businessStructure')}
              required
              error={
                hasIssue('business structure') ? 'Choose the business structure.' : undefined
              }
            >
              <Select
                value={business.businessStructure ?? ''}
                onChange={(event) =>
                  patch('business', {
                    businessStructure:
                      (event.currentTarget.value as
                        | 'sole_proprietor'
                        | 'partnership'
                        | 'limited_company'
                        | 'other') || undefined,
                  })
                }
              >
                <option value="">Select structure</option>
                <option value="sole_proprietor">Sole proprietor</option>
                <option value="partnership">{copyText('operations.partnership')}</option>
                <option value="limited_company">{copyText('operations.limitedCompany')}</option>
                <option value="other">{copyText('common.other')}</option>
              </Select>
            </Field>
            <Field
              label="Registration status"
              required
              error={hasIssue('registration status') ? 'Choose registration status.' : undefined}
            >
              <Select
                value={business.registrationStatus ?? ''}
                onChange={(event) =>
                  patch('business', {
                    registrationStatus:
                      (event.currentTarget.value as
                        | 'registered'
                        | 'not_registered'
                        | 'in_progress') || undefined,
                  })
                }
              >
                <option value="">Select status</option>
                <option value="registered">{copyText('workflow.registered')}</option>
                <option value="in_progress">{copyText('operations.registrationInProgress')}</option>
                <option value="not_registered">{copyText('operations.notRegistered')}</option>
              </Select>
            </Field>
            <Field
              label="Registered office address"
              required
              error={hasIssue('office address') ? 'Enter the office address.' : undefined}
            >
              <TextInput
                value={business.officeAddress}
                onChange={(event) =>
                  patch('business', { officeAddress: event.currentTarget.value })
                }
                placeholder="Street, city, state"
                invalid={hasIssue('office address')}
              />
            </Field>
            <Field
              label={copyText('workflow.representative')}
              required
              error={
                hasIssue('authorized representative')
                  ? 'Add the authorized representative.'
                  : undefined
              }
            >
              <TextInput
                value={business.authorizedRepresentative}
                onChange={(event) =>
                  patch('business', {
                    authorizedRepresentative: event.currentTarget.value,
                  })
                }
                placeholder={copyText('common.fullName')}
                invalid={hasIssue('authorized representative')}
              />
            </Field>
            <Field label={copyText('workspace.businessPhone')}>
              <TextInput
                type="tel"
                value={business.businessPhone}
                onChange={(event) =>
                  patch('business', { businessPhone: event.currentTarget.value })
                }
                placeholder="Business contact number"
              />
            </Field>
            <Field label={copyText('workflow.businessEmail')}>
              <TextInput
                type="email"
                value={business.businessEmail}
                onChange={(event) =>
                  patch('business', { businessEmail: event.currentTarget.value })
                }
                placeholder="Office email"
              />
            </Field>
          </div>
        </FormSection>
      ) : null}
    </StepFrame>
  );
}

function LocationStep({
  draft,
  patch,
  status,
  countries,
  jurisdictions,
  loading,
  additionalTerritory,
  setAdditionalTerritory,
  attempted,
}: {
  draft: AgentOnboardingDetails;
  patch: <K extends AgentDetailsSection>(
    section: K,
    values: Partial<AgentOnboardingDetails[K]>,
  ) => void;
  status: OnboardingStatus;
  countries: CountryOption[];
  jurisdictions: JurisdictionOption[];
  loading: boolean;
  additionalTerritory: string;
  setAdditionalTerritory: React.Dispatch<React.SetStateAction<string>>;
  attempted: boolean;
}) {
  const copyText = useTranslations();

  const operating = draft.operating;
  const issues = locationIssues(draft);
  const hasIssue = (fragment: string) =>
    attempted && issues.some((issue) => issue.toLowerCase().includes(fragment));
  const isLagos = operating.stateName.toLowerCase() === 'lagos';
  const extraOptions = jurisdictions.filter(
    (jurisdiction) =>
      jurisdiction.id !== operating.jurisdictionId &&
      !operating.additionalStates.includes(jurisdiction.name),
  );

  function changeState(value: string) {
    const selected = jurisdictions.find((jurisdiction) => jurisdiction.id === value);
    const changing = selected?.id !== operating.jurisdictionId;
    patch('operating', {
      jurisdictionId: value,
      stateName: selected?.name ?? '',
      ...(changing ? { lga: '', city: '' } : {}),
      operationalTerritories: selected
        ? [
            selected.name,
            ...operating.additionalStates.filter((state) => state !== selected.name),
          ]
        : operating.additionalStates,
    });
  }

  return (
    <StepFrame
      title="Operating location and territory"
      description="Tell us where you actively conduct real estate work. This is separate from any private residential address."
    >
      <FormSection
        title={copyText('operations.primaryOperatingLocation')}
        description="This location sets the primary jurisdiction shown on your agent profile."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label={copyText('common.country')}
            required
            error={hasIssue('country') ? 'Choose a country.' : undefined}
          >
            <Select
              value={operating.countryCode}
              onChange={(event) => {
                patch('operating', {
                  countryCode: event.currentTarget.value,
                  jurisdictionId: '',
                  stateName: '',
                  lga: '',
                  city: '',
                  operationalTerritories: [],
                });
              }}
              invalid={hasIssue('country')}
            >
              <option value="">Select country</option>
              {countries.map((country) => (
                <option key={country.code} value={country.code}>
                  {country.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="Primary state"
            required
            error={hasIssue('primary state') ? 'Choose your primary state.' : undefined}
          >
            <Select
              value={operating.jurisdictionId}
              onChange={(event) => changeState(event.currentTarget.value)}
              disabled={!operating.countryCode || loading}
              invalid={hasIssue('primary state')}
            >
              <option value="">{loading ? 'Loading states…' : copyText('operations.selectState')}</option>
              {jurisdictions.map((jurisdiction) => (
                <option key={jurisdiction.id} value={jurisdiction.id}>
                  {jurisdiction.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="Primary LGA"
            required
            error={hasIssue('lga') ? 'Choose or enter your LGA.' : undefined}
          >
            {isLagos ? (
              <Select
                value={operating.lga}
                onChange={(event) =>
                  patch('operating', { lga: event.currentTarget.value })
                }
                invalid={hasIssue('lga')}
              >
                <option value="">Select LGA</option>
                {LAGOS_LGAS.map((lga) => (
                  <option key={lga} value={lga}>
                    {lga}
                  </option>
                ))}
              </Select>
            ) : (
              <TextInput
                value={operating.lga}
                onChange={(event) =>
                  patch('operating', { lga: event.currentTarget.value })
                }
                placeholder="Enter local government area"
                invalid={hasIssue('lga')}
              />
            )}
          </Field>
          <Field
            label="Primary city or neighbourhood"
            required
            error={hasIssue('city') ? 'Enter your city or neighbourhood.' : undefined}
          >
            <TextInput
              value={operating.city}
              onChange={(event) =>
                patch('operating', { city: event.currentTarget.value })
              }
              placeholder="e.g. Lekki"
              invalid={hasIssue('city')}
            />
          </Field>
          <Field label={copyText('workflow.address')} className="sm:col-span-2">
            <TextInput
              value={operating.addressLine1}
              onChange={(event) =>
                patch('operating', { addressLine1: event.currentTarget.value })
              }
              placeholder="Business address, where applicable"
            />
          </Field>
          <Field
            label="Operating arrangement"
            required
            error={hasIssue('operating arrangement') ? 'Choose an arrangement.' : undefined}
            className="sm:col-span-2"
          >
            <div className="grid gap-2 sm:grid-cols-3">
              {[
                ['physical', 'Physical office'],
                ['remote', 'Remote'],
                ['both', 'Office and remote'],
              ].map(([value, label]) => (
                <ChoiceButton
                  key={value}
                  selected={operating.arrangement === value}
                  onClick={() =>
                    patch('operating', {
                      arrangement: value as 'physical' | 'remote' | 'both',
                    })
                  }
                >
                  {label}
                </ChoiceButton>
              ))}
            </div>
          </Field>
        </div>
        <p className="mt-3 text-xs leading-5 text-[var(--on-surface-variant)]">
          Private residential addresses are not shown publicly. Use your business or service area
          here.
        </p>
      </FormSection>

      <FormSection
        title="Additional service territories"
        description="Add other states where you actively accept mandates, where permitted."
      >
        <div className="flex flex-wrap gap-2">
          {operating.additionalStates.map((state) => (
            <span
              key={state}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-container-low)] px-3 py-1.5 text-xs font-medium"
            >
              {state}
              <button
                type="button"
                aria-label={copyText('workflow.remove', { value: state })}
                onClick={() => {
                  const nextStates = operating.additionalStates.filter(
                    (item) => item !== state,
                  );
                  patch('operating', {
                    additionalStates: nextStates,
                    operationalTerritories: operating.operationalTerritories.filter(
                      (item) => item !== state,
                    ),
                  });
                }}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
          <div className="flex min-w-[240px] flex-1 gap-2">
            <Select
              value={additionalTerritory}
              onChange={(event) => setAdditionalTerritory(event.currentTarget.value)}
            >
              <option value="">Add another state</option>
              {extraOptions.map((jurisdiction) => (
                <option key={jurisdiction.id} value={jurisdiction.name}>
                  {jurisdiction.name}
                </option>
              ))}
            </Select>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                const value = additionalTerritory.trim();
                if (!value) return;
                patch('operating', {
                  additionalStates: [...operating.additionalStates, value],
                  operationalTerritories: [
                    ...operating.operationalTerritories,
                    value,
                  ],
                });
                setAdditionalTerritory('');
              }}
            >
              {copyText('workspace.add')}
            </Button>
          </div>
        </div>
      </FormSection>

      <FormSection
        title={copyText('discovery.propertyFocus')}
        description="These choices describe the property work you actively take on in your service area."
      >
        <ToggleGrid
          options={TERRITORY_FOCUS}
          selected={operating.focusAreas}
          onToggle={(value) =>
            patch('operating', {
              focusAreas: toggleValue(operating.focusAreas, value),
            })
          }
        />
        {attempted && operating.focusAreas.length === 0 ? (
          <InlineError>Choose at least one property focus.</InlineError>
        ) : null}
        <div className="mt-4 flex items-center gap-2 text-xs text-[var(--on-surface-variant)]">
          <MapPin className="h-3.5 w-3.5" />
          {status.facts?.jurisdictionName
            ? `Current saved jurisdiction: ${status.facts.jurisdictionName}`
            : 'No jurisdiction has been saved yet.'}
        </div>
      </FormSection>
    </StepFrame>
  );
}

function ServicesStep({
  draft,
  patch,
  attempted,
}: {
  draft: AgentOnboardingDetails;
  patch: <K extends AgentDetailsSection>(
    section: K,
    values: Partial<AgentOnboardingDetails[K]>,
  ) => void;
  attempted: boolean;
}) {
  const copyText = useTranslations();

  const services = draft.services;
  const issues = serviceIssues(draft);
  const hasIssue = (fragment: string) =>
    attempted && issues.some((issue) => issue.toLowerCase().includes(fragment));

  return (
    <StepFrame
      title="Services and professional expertise"
      description="Choose what clients can request from your profile and the property areas where you work best."
    >
      <FormSection
        title="What real estate services do you provide?"
        description="Select every service you can deliver. These determine the requests your agent workspace can support."
      >
        <div className="grid gap-2 sm:grid-cols-2">
          {SERVICE_OPTIONS.map((option) => {
            const selected = services.services.includes(option.value);
            return (
              <button
                key={option.value}
                type="button"
                onClick={() =>
                  patch('services', {
                    services: toggleValue(services.services, option.value),
                  })
                }
                aria-pressed={selected}
                className={cn(
                  'flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors',
                  selected
                    ? 'border-[var(--accent)] bg-[var(--surface-container-low)]'
                    : 'border-[var(--border)] hover:border-[var(--accent)]/50',
                )}
              >
                <span
                  className={cn(
                    'mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md border',
                    selected
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                      : 'border-[var(--border)]',
                  )}
                >
                  {selected ? <Check className="h-3 w-3" strokeWidth={3} /> : null}
                </span>
                <span>
                  <span className="block text-sm font-semibold">{option.value}</span>
                  <span className="mt-0.5 block text-xs leading-5 text-[var(--on-surface-variant)]">
                    {option.description}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
        {hasIssue('service') ? <InlineError>Select at least one service.</InlineError> : null}
      </FormSection>

      <FormSection
        title={copyText('operations.propertySpecializations')}
        description="Select the property types you are prepared to represent."
      >
        <ToggleGrid
          options={SPECIALIZATION_OPTIONS}
          selected={services.specializations}
          onToggle={(value) =>
            patch('services', {
              specializations: toggleValue(services.specializations, value),
            })
          }
        />
        {hasIssue('specialization') ? (
          <InlineError>Select at least one specialization.</InlineError>
        ) : null}
      </FormSection>

      <FormSection
        title="Professional focus"
        description="A little context helps match the right client enquiries to your profile."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Primary area of expertise"
            required
            error={hasIssue('primary area') ? 'Describe your area of expertise.' : undefined}
          >
            <TextInput
              value={services.primaryExpertise}
              onChange={(event) =>
                patch('services', { primaryExpertise: event.currentTarget.value })
              }
              placeholder="e.g. Prime residential lettings"
              invalid={hasIssue('primary area')}
            />
          </Field>
          <Field label={copyText('operations.experienceRange')}>
            <Select
              value={services.experienceRange ?? ''}
              onChange={(event) =>
                patch('services', {
                  experienceRange:
                    (event.currentTarget.value as
                      | '0-2'
                      | '3-5'
                      | '6-10'
                      | '11-20'
                      | '20+') || undefined,
                })
              }
            >
              <option value="">Select experience</option>
              <option value="0-2">0–2 years</option>
              <option value="3-5">3–5 years</option>
              <option value="6-10">6–10 years</option>
              <option value="11-20">11–20 years</option>
              <option value="20+">More than 20 years</option>
            </Select>
          </Field>
          <Field label="Preferred client category">
            <Select
              value={services.clientCategory ?? ''}
              onChange={(event) =>
                patch('services', {
                  clientCategory:
                    (event.currentTarget.value as
                      | 'individuals'
                      | 'families'
                      | 'investors'
                      | 'businesses'
                      | 'mixed') || undefined,
                })
              }
            >
              <option value="">Select clients</option>
              <option value="individuals">Individuals</option>
              <option value="families">Families</option>
              <option value="investors">Investors</option>
              <option value="businesses">Businesses</option>
              <option value="mixed">Mixed client base</option>
            </Select>
          </Field>
          <Field label="Property market segment">
            <Select
              value={services.marketSegment ?? ''}
              onChange={(event) =>
                patch('services', {
                  marketSegment:
                    (event.currentTarget.value as
                      | 'affordable'
                      | 'mid_market'
                      | 'premium'
                      | 'luxury'
                      | 'mixed') || undefined,
                })
              }
            >
              <option value="">Select segment</option>
              <option value="affordable">Affordable</option>
              <option value="mid_market">Mid-market</option>
              <option value="premium">Premium</option>
              <option value="luxury">Luxury</option>
              <option value="mixed">Multiple segments</option>
            </Select>
          </Field>
        </div>
        <Field label="Additional capabilities" className="mt-4">
          <ToggleGrid
            options={CAPABILITY_OPTIONS}
            selected={services.capabilities}
            onToggle={(value) =>
              patch('services', {
                capabilities: toggleValue(services.capabilities, value),
              })
            }
          />
        </Field>
      </FormSection>
    </StepFrame>
  );
}

function VerificationStep({
  draft,
  patch,
  status,
  attempted,
  identityBusy,
  identityError,
  onIdentityComplete,
  documentBusy,
  documentError,
  onDocumentUpload,
}: {
  draft: AgentOnboardingDetails;
  patch: <K extends AgentDetailsSection>(
    section: K,
    values: Partial<AgentOnboardingDetails[K]>,
  ) => void;
  status: OnboardingStatus;
  attempted: boolean;
  identityBusy: boolean;
  identityError: string | null;
  onIdentityComplete: () => void;
  documentBusy: string | null;
  documentError: string | null;
  onDocumentUpload: (
    file: File,
    kind: 'businessDocumentIds' | 'professionalDocumentIds',
  ) => void;
}) {
  const copyText = useTranslations();

  const verification = draft.verification;
  const business = draft.business;
  const identityVerified = status.facts?.idVerified ?? false;
  const businessFileRef = React.useRef<HTMLInputElement>(null);
  const professionalFileRef = React.useRef<HTMLInputElement>(null);

  return (
    <StepFrame
      title="Identity and professional verification"
      description="Identity, business registration and professional credentials are separate checks. Submitting the form does not automatically verify any of them."
    >
      <FormSection
        title="Personal identity verification"
        description="Dojah securely collects the government-issued identity document. Propatibox receives the verification result, not a raw identity number."
      >
        <div className="flex flex-col gap-4 rounded-xl bg-[var(--surface-container-low)] p-4 sm:flex-row sm:items-start">
          <span
            className={cn(
              'grid h-10 w-10 shrink-0 place-items-center rounded-full',
              identityVerified
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300'
                : 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300',
            )}
          >
            {identityVerified ? (
              <CheckCircle2 className="h-5 w-5" />
            ) : (
              <ShieldCheck className="h-5 w-5" />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-semibold">Government-issued identity</p>
              <StatusBadge tone={identityVerified ? 'success' : 'pending'}>
                {identityVerified ? copyText('common.verified') : copyText('account.verificationRequired')}
              </StatusBadge>
            </div>
            <p className="mt-1 text-xs leading-5 text-[var(--on-surface-variant)]">
              Identity documents are handled by the provider and are not displayed in ordinary
              profile summaries.
            </p>
            {!identityVerified ? (
              <div className="mt-3">
                <DojahWidgetClient
                  type="identification"
                  widgetId={process.env.NEXT_PUBLIC_DOJAH_AGENT_WIDGET_ID}
                  metadata={{
                    purpose: 'agent_onboarding_identity',
                    role: 'agent',
                    liveness: 'optional',
                  }}
                  triggerLabel={identityBusy ? 'Confirming verification…' : 'Verify securely with Dojah'}
                  onComplete={(result) => {
                    if (result.success) void onIdentityComplete();
                  }}
                />
                {identityBusy ? (
                  <p className="mt-2 flex items-center gap-2 text-xs text-[var(--on-surface-variant)]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Checking the provider result…
                  </p>
                ) : null}
                {identityError ? <InlineError>{identityError}</InlineError> : null}
              </div>
            ) : null}
          </div>
        </div>
        <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--border)] p-3.5">
          <input
            type="checkbox"
            checked={Boolean(verification.identityConsent)}
            onChange={(event) =>
              patch('verification', { identityConsent: event.currentTarget.checked })
            }
            className="mt-0.5 h-4 w-4 rounded accent-[var(--primary)]"
          />
          <span className="text-xs leading-5 text-[var(--on-surface-variant)]">
            I consent to identity verification for account safety, fraud prevention and the access
            level appropriate to my agent account.
          </span>
        </label>
        {attempted && !identityVerified ? (
          <InlineError>Complete the secure identity verification.</InlineError>
        ) : null}
      </FormSection>

      {business.agentType === 'affiliated' || business.agentType === 'broker' ? (
        <FormSection
          title={copyText('onboarding.businessVerification')}
          description={
            business.agentType === 'broker'
              ? 'A registered brokerage requires evidence of its registration and authorized representative.'
              : 'Business verification applies only to the brokerage relationship you provided in stage two.'
          }
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <SummaryLine
              label={business.agentType === 'broker' ? 'Registered name' : 'Brokerage'}
              value={
                business.agentType === 'broker'
                  ? business.registeredName || 'Not provided'
                  : business.brokerageName || 'Not provided'
              }
            />
            <SummaryLine
              label={copyText('operations.registration')}
              value={
                business.cacNumber ||
                business.brokerageRegistration ||
                'Condition not applicable or not provided'
              }
            />
          </div>
          {business.agentType === 'broker' &&
          business.registrationStatus === 'registered' ? (
            <div className="mt-4">
              <UploadDocument
                id="agent-business-document"
                title="Business registration document"
                description="PDF, JPG or PNG. Maximum 10 MB."
                uploadedCount={verification.businessDocumentIds.length}
                busy={documentBusy === 'businessDocumentIds'}
                inputRef={businessFileRef}
                required
                onSelect={(file) =>
                  onDocumentUpload(file, 'businessDocumentIds')
                }
              />
            </div>
          ) : null}
        </FormSection>
      ) : null}

      <FormSection
        title="Professional accreditation"
        description="Add a professional membership only if one applies to your work. Membership, business registration and statutory licensing are distinct."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Professional body">
            <TextInput
              value={verification.professionalBody}
              onChange={(event) =>
                patch('verification', {
                  professionalBody: event.currentTarget.value,
                })
              }
              placeholder="e.g. NIESV, REDAN or other body"
            />
          </Field>
          <Field label="Registration or membership number">
            <TextInput
              value={verification.membershipNumber}
              onChange={(event) =>
                patch('verification', {
                  membershipNumber: event.currentTarget.value,
                })
              }
              placeholder="Membership number"
            />
          </Field>
          <Field label={copyText('workspace.expiryDate')}>
            <TextInput
              type="date"
              value={verification.membershipExpiry}
              onChange={(event) =>
                patch('verification', {
                  membershipExpiry: event.currentTarget.value,
                })
              }
            />
          </Field>
        </div>
        <div className="mt-4">
          <UploadDocument
            id="agent-professional-document"
            title="Credential evidence"
            description="Optional unless the membership body requires supporting evidence."
            uploadedCount={verification.professionalDocumentIds.length}
            busy={documentBusy === 'professionalDocumentIds'}
            inputRef={professionalFileRef}
            onSelect={(file) =>
              onDocumentUpload(file, 'professionalDocumentIds')
            }
          />
        </div>
      </FormSection>

      <FormSection
        title="Regulatory compliance"
        description="Add a jurisdiction-specific licence or permit only where the applicable rules require one."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Regulatory body">
            <TextInput
              value={verification.regulatoryBody}
              onChange={(event) =>
                patch('verification', {
                  regulatoryBody: event.currentTarget.value,
                })
              }
              placeholder="Applicable authority"
            />
          </Field>
          <Field label="Licence or permit number">
            <TextInput
              value={verification.regulatoryNumber}
              onChange={(event) =>
                patch('verification', {
                  regulatoryNumber: event.currentTarget.value,
                })
              }
              placeholder="Only where applicable"
            />
          </Field>
        </div>
        {documentError ? <InlineError>{documentError}</InlineError> : null}
      </FormSection>

      <FormSection title="Professional declaration">
        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--border)] p-3.5">
          <input
            type="checkbox"
            checked={Boolean(verification.codeOfConductConsent)}
            onChange={(event) =>
              patch('verification', {
                codeOfConductConsent: event.currentTarget.checked,
              })
            }
            className="mt-0.5 h-4 w-4 rounded accent-[var(--primary)]"
          />
          <span className="text-xs leading-5 text-[var(--on-surface-variant)]">
            I agree to provide accurate information, follow fair-housing and professional conduct
            standards, and complete any verification condition that applies to my role or
            jurisdiction.
          </span>
        </label>
        {attempted && !verification.codeOfConductConsent ? (
          <InlineError>Accept the professional code of conduct.</InlineError>
        ) : null}
      </FormSection>
    </StepFrame>
  );
}

function PayoutStep({
  draft,
  patch,
  payout,
  setPayout,
  payoutDeferred,
  setPayoutDeferred,
  banks,
  banksLoading,
  banksError,
  preview,
  checking,
  status,
  attempted,
  accountNamePreview,
}: {
  draft: AgentOnboardingDetails;
  patch: <K extends AgentDetailsSection>(
    section: K,
    values: Partial<AgentOnboardingDetails[K]>,
  ) => void;
  payout: PayoutDraft;
  setPayout: React.Dispatch<React.SetStateAction<PayoutDraft>>;
  payoutDeferred: boolean;
  setPayoutDeferred: React.Dispatch<React.SetStateAction<boolean>>;
  banks: Array<{ code: string; name: string }>;
  banksLoading: boolean;
  banksError: string | null;
  preview: ReturnType<typeof useAccountResolution>['preview'];
  checking: boolean;
  status: OnboardingStatus;
  attempted: boolean;
  accountNamePreview: string;
}) {
  const copyText = useTranslations();

  const issues = payoutIssues(
    payout,
    payoutDeferred,
    serverStepDone(status, 'agentSettlement'),
  );
  const hasIssue = (fragment: string) =>
    attempted && issues.some((issue) => issue.toLowerCase().includes(fragment));
  const alreadySaved = serverStepDone(status, 'agentSettlement');
  const affiliated = draft.business.agentType === 'affiliated';

  return (
    <StepFrame
      title="Commission and payout setup"
      description="Payout eligibility requires a verified beneficiary account. You may defer this stage, but commission processing remains locked until it is complete."
    >
      {alreadySaved ? (
        <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/20">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-300" />
          <div>
            <p className="text-sm font-semibold">Payout account saved</p>
            <p className="mt-1 text-xs leading-5 text-[var(--on-surface-variant)]">
              {status.facts?.fullName
                ? `A beneficiary account is on file for ${status.facts.fullName.split(' ')[0]}.`
                : 'A beneficiary account is on file.'}{' '}
              Account details are masked and encrypted.
            </p>
          </div>
        </div>
      ) : null}

      <FormSection
        title="Payout arrangement"
        description="Choose how commission should be settled. Brokerage-managed payout is available only where a confirmed brokerage relationship exists."
      >
        <div className="grid gap-2">
          {PAYOUT_OPTIONS.map((option) => {
            const unavailable =
              option.value === 'brokerage_managed' && !affiliated;
            const selected = draft.payout.payoutPreference === option.value;
            return (
              <button
                key={option.value}
                type="button"
                disabled={unavailable}
                onClick={() =>
                  patch('payout', {
                    payoutPreference: option.value as
                      | 'individual'
                      | 'brokerage_managed'
                      | 'agreed_split',
                  })
                }
                className={cn(
                  'flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors',
                  selected
                    ? 'border-[var(--accent)] bg-[var(--surface-container-low)]'
                    : 'border-[var(--border)]',
                  unavailable && 'cursor-not-allowed opacity-45',
                )}
              >
                <span
                  className={cn(
                    'mt-1 grid h-4 w-4 shrink-0 place-items-center rounded-full border',
                    selected
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                      : 'border-[var(--border)]',
                  )}
                >
                  {selected ? <Check className="h-2.5 w-2.5" strokeWidth={3} /> : null}
                </span>
                <span>
                  <span className="block text-sm font-semibold">{option.title}</span>
                  <span className="mt-0.5 block text-xs leading-5 text-[var(--on-surface-variant)]">
                    {option.description}
                    {unavailable ? ' Connect a brokerage before choosing this option.' : ''}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </FormSection>

      <FormSection
        title="Verified beneficiary account"
        description="Paystack resolves the account name before it can be used for commission."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label={copyText('common.bank')}
            required
            error={hasIssue('bank') ? 'Choose a bank.' : undefined}
            hint={banksError ?? undefined}
          >
            <Select
              value={payout.bankCode}
              onChange={(event) => {
                const code = event.currentTarget.value;
                setPayout((current) => ({
                  ...current,
                  bankCode: code,
                  bankName: bankNameForCode(banks, code),
                }));
              }}
              disabled={banksLoading || !banks.length}
              invalid={hasIssue('bank')}
            >
              <option value="">
                {banksLoading ? copyText('workspace.loadingBanks') : copyText('workflow.bank')}
              </option>
              {banks.map((bank) => (
                <option key={bank.code} value={bank.code}>
                  {bank.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label={copyText('common.accountNumber')}
            required
            error={hasIssue('nuban') ? 'Enter a valid NUBAN.' : undefined}
            hint="10–12 digits. Stored encrypted after verification."
          >
            <TextInput
              value={payout.accountNumber}
              onChange={(event) =>
                setPayout((current) => ({
                  ...current,
                  accountNumber: event.currentTarget.value
                    .replace(/\D/g, '')
                    .slice(0, 12),
                }))
              }
              inputMode="numeric"
              placeholder="0123456789"
              invalid={hasIssue('nuban')}
            />
          </Field>
          <Field
            label="Verified account name"
            required
            error={hasIssue('account name') ? 'Enter the account name.' : undefined}
          >
            <TextInput
              value={payout.accountName}
              onChange={(event) =>
                setPayout((current) => ({
                  ...current,
                  accountName: event.currentTarget.value,
                }))
              }
              placeholder={accountNamePreview || 'Resolved from the bank record'}
              invalid={hasIssue('account name')}
            />
          </Field>
          <Field label="Beneficiary name">
            <TextInput
              value={payout.beneficiaryName}
              onChange={(event) =>
                setPayout((current) => ({
                  ...current,
                  beneficiaryName: event.currentTarget.value,
                }))
              }
              placeholder="Person or business receiving settlement"
            />
          </Field>
          {draft.payout.payoutPreference === 'agreed_split' ? (
            <Field
              label="Commission split"
              hint="Optional. Do not enter a percentage until it has been agreed with the brokerage."
            >
              <TextInput
                type="number"
                min={0}
                max={100}
                value={payout.commissionSplitPercent}
                onChange={(event) =>
                  setPayout((current) => ({
                    ...current,
                    commissionSplitPercent: event.currentTarget.value,
                  }))
                }
                placeholder="Agreed percentage"
              />
            </Field>
          ) : null}
          <Field label="Commission arrangement note">
            <TextInput
              value={draft.payout.commissionArrangement}
              onChange={(event) =>
                patch('payout', {
                  commissionArrangement: event.currentTarget.value,
                })
              }
              placeholder="Only add an arrangement already agreed by both parties"
            />
          </Field>
        </div>
        <SettlementAccountNote preview={preview} checking={checking} />
      </FormSection>

      <div className="rounded-xl border border-[var(--border)] p-4">
        <label className="flex cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            checked={payoutDeferred}
            onChange={(event) => {
              setPayoutDeferred(event.currentTarget.checked);
              patch('payout', { deferred: event.currentTarget.checked });
            }}
            className="mt-0.5 h-4 w-4 rounded accent-[var(--primary)]"
          />
          <span>
            <span className="block text-sm font-semibold">Set up payout later</span>
            <span className="mt-1 block text-xs leading-5 text-[var(--on-surface-variant)]">
              Your basic agent workspace remains available. Commission payouts stay locked until the
              beneficiary account is verified.
            </span>
          </span>
        </label>
      </div>
    </StepFrame>
  );
}

function ReviewStep({
  draft,
  patch,
  status,
  data,
  payout,
  payoutDeferred,
  phoneVerified,
  attempted,
  onEdit,
}: {
  draft: AgentOnboardingDetails;
  patch: <K extends AgentDetailsSection>(
    section: K,
    values: Partial<AgentOnboardingDetails[K]>,
  ) => void;
  status: OnboardingStatus;
  data: AgentExperienceData;
  payout: PayoutDraft;
  payoutDeferred: boolean;
  phoneVerified: boolean;
  attempted: boolean;
  onEdit: (index: number) => void;
}) {
  const copyText = useTranslations();

  const issues = reviewIssues(draft, status, phoneVerified, payoutDeferred);
  const identityVerified = status.facts?.idVerified ?? false;
  const payoutSaved = serverStepDone(status, 'agentSettlement');
  const business = draft.business;

  return (
    <StepFrame
      title="Review and submit your agent profile"
      description="Check each section before submitting. Verification and approval are tracked separately from profile completion."
    >
      {issues.length > 0 ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-900/60 dark:bg-amber-950/20">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />
            <div>
              <p className="text-sm font-semibold">
                {issues.length} requirement{issues.length === 1 ? '' : 's'} still need attention
              </p>
              <ul className="mt-2 space-y-1 text-xs leading-5 text-[var(--on-surface-variant)]">
                {issues.slice(0, 6).map((issue) => (
                  <li key={issue} className="flex gap-2">
                    <span aria-hidden>•</span>
                    <span>{issue}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/20">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-300" />
          <div>
            <p className="text-sm font-semibold">Ready to submit</p>
            <p className="mt-1 text-xs leading-5 text-[var(--on-surface-variant)]">
              Your applicable onboarding requirements are complete. Verification badges remain
              separate and may still require processing.
            </p>
          </div>
        </div>
      )}

      <div className="space-y-3">
        <ReviewSection
          title="Personal profile"
          editIndex={0}
          onEdit={onEdit}
          rows={[
            ['Legal name', draft.profile.legalName || 'Not provided'],
            ['Display name', draft.profile.displayName || 'Not provided'],
            ['Professional title', draft.profile.professionalTitle || 'Not provided'],
            ['Contact email', draft.profile.corporateEmail || 'Not provided'],
            [
              'Primary phone',
              `${draft.profile.businessPhone || 'Not provided'}${
                phoneVerified ? ' · Verified' : ' · Unverified'
              }`,
            ],
          ]}
        />
        <ReviewSection
          title="Agent type and business"
          editIndex={1}
          onEdit={onEdit}
          rows={[
            ['Professional role', agentTypeLabel(business.agentType)],
            [
              business.agentType === 'broker' ? 'Registered business' : 'Brokerage or trading name',
              business.agentType === 'broker'
                ? business.registeredName || 'Not provided'
                : business.agentType === 'affiliated'
                  ? business.brokerageName || 'Not provided'
                  : business.tradingName || 'Not applicable',
            ],
            [
              'Registration',
              business.cacNumber ||
                business.brokerageRegistration ||
                'Not applicable or not provided',
            ],
          ]}
        />
        <ReviewSection
          title="Operating locations"
          editIndex={2}
          onEdit={onEdit}
          rows={[
            [
              'Primary location',
              [draft.operating.city, draft.operating.lga, draft.operating.stateName]
                .filter(Boolean)
                .join(', ') || 'Not provided',
            ],
            [
              'Additional territories',
              draft.operating.additionalStates.join(', ') || 'None',
            ],
            [
              'Operating arrangement',
              draft.operating.arrangement
                ? {
                    physical: 'Physical office',
                    remote: 'Remote',
                    both: 'Office and remote',
                  }[draft.operating.arrangement]
                : 'Not provided',
            ],
          ]}
        />
        <ReviewSection
          title="Services and specializations"
          editIndex={3}
          onEdit={onEdit}
          rows={[
            ['Services', draft.services.services.join(', ') || 'Not provided'],
            [
              'Specializations',
              draft.services.specializations.join(', ') || 'Not provided',
            ],
            ['Primary expertise', draft.services.primaryExpertise || 'Not provided'],
          ]}
        />
        <ReviewSection
          title={copyText('navigation.verification')}
          editIndex={4}
          onEdit={onEdit}
          rows={[
            [
              'Personal identity',
              identityVerified ? 'Verified' : 'Verification pending or incomplete',
            ],
            [
              'Professional accreditation',
              draft.verification.professionalBody
                ? `${draft.verification.professionalBody} · Submitted`
                : 'Not applicable',
            ],
            [
              'Business verification',
              business.agentType === 'broker' || business.agentType === 'affiliated'
                ? draft.verification.businessDocumentIds.length > 0
                  ? 'Document submitted for review'
                  : 'No document submitted'
                : 'Not applicable',
            ],
          ]}
        />
        <ReviewSection
          title="Payout details"
          editIndex={5}
          onEdit={onEdit}
          rows={[
            [
              'Payout arrangement',
              payoutDeferred || serverStepSkipped(status, 'agentSettlement')
                ? 'Deferred'
                : draft.payout.payoutPreference
                  ? {
                      individual: 'Individual payout',
                      brokerage_managed: 'Brokerage-managed',
                      agreed_split: 'Agreed commission split',
                    }[draft.payout.payoutPreference]
                  : 'Not selected',
            ],
            [
              'Beneficiary',
              payoutDeferred || serverStepSkipped(status, 'agentSettlement')
                ? 'Set up later'
                : payoutSaved
                  ? `${payout.bankName || data.settlement.bankName || 'Verified account'} · Account details masked`
                  : 'Not verified',
            ],
          ]}
        />
      </div>

      <FormSection title="Terms and declaration">
        <div className="space-y-2">
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--border)] p-3.5">
            <input
              type="checkbox"
              checked={Boolean(draft.review.termsAccepted)}
              onChange={(event) =>
                patch('review', { termsAccepted: event.currentTarget.checked })
              }
              className="mt-0.5 h-4 w-4 rounded accent-[var(--primary)]"
            />
            <span className="text-xs leading-5 text-[var(--on-surface-variant)]">
              I accept the Propatibox agent terms and understand that profile completion does not
              guarantee verification or feature access.
            </span>
          </label>
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--border)] p-3.5">
            <input
              type="checkbox"
              checked={Boolean(draft.review.declarationsAccepted)}
              onChange={(event) =>
                patch('review', {
                  declarationsAccepted: event.currentTarget.checked,
                })
              }
              className="mt-0.5 h-4 w-4 rounded accent-[var(--primary)]"
            />
            <span className="text-xs leading-5 text-[var(--on-surface-variant)]">
              I declare that the information and documents I have provided are accurate and
              belong to me or the business I am authorized to represent.
            </span>
          </label>
        </div>
        {attempted && issues.length > 0 ? (
          <InlineError>{issues[0]}</InlineError>
        ) : null}
      </FormSection>
    </StepFrame>
  );
}

function SubmissionConfirmation({
  reference,
  verifiedIdentity,
  payoutDeferred,
  onContinue,
}: {
  reference: string | null;
  verifiedIdentity: boolean;
  payoutDeferred: boolean;
  onContinue: () => void;
}) {
  const copyText = useTranslations();

  return (
    <div className="dossier-theme flex min-h-[70dvh] items-center justify-center bg-[var(--surface-container-lowest)] px-5 py-10">
      <div className="w-full max-w-[580px]">
        <div className="grid h-14 w-14 place-items-center rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
          <CheckCircle2 className="h-7 w-7" />
        </div>
        <StatusBadge tone="success" className="mt-5">
          Profile submitted
        </StatusBadge>
        <h1 className="mt-3 text-[26px] font-semibold tracking-[-0.03em]">
          Your agent workspace is set up
        </h1>
        <p className="mt-2 max-w-[58ch] text-sm leading-6 text-[var(--on-surface-variant)]">
          Your profile has been submitted successfully. This confirms receipt only; verification
          badges and approval-dependent features are handled separately.
        </p>

        <div className="mt-6 divide-y divide-[var(--border)] rounded-xl border border-[var(--border)]">
          <div className="flex items-center justify-between gap-4 px-4 py-3.5">
            <span className="text-xs font-medium text-[var(--on-surface-variant)]">
              Application reference
            </span>
            <span className="font-mono text-sm font-semibold tracking-[0.03em]">
              {reference || 'Recorded in your dashboard'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-4 px-4 py-3.5">
            <span className="text-xs font-medium text-[var(--on-surface-variant)]">
              {copyText('common.identity')}
            </span>
            <StatusBadge tone={verifiedIdentity ? 'success' : 'pending'}>
              {verifiedIdentity ? copyText('common.verified') : copyText('common.pendingReview')}
            </StatusBadge>
          </div>
          <div className="flex items-center justify-between gap-4 px-4 py-3.5">
            <span className="text-xs font-medium text-[var(--on-surface-variant)]">
              Payout setup
            </span>
            <StatusBadge tone={payoutDeferred ? 'pending' : 'success'}>
              {payoutDeferred ? 'Deferred' : 'Configured'}
            </StatusBadge>
          </div>
        </div>

        <p className="mt-4 text-xs leading-5 text-[var(--on-surface-variant)]">
          Next step: return to your dashboard. Any verification that still requires review will be
          shown separately from your basic workspace access.
        </p>
        <Button onClick={onContinue} className="mt-6">
          Return to dashboard
          <ArrowRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

function StepFrame({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="max-w-[68ch]">
        <h2 className="text-[21px] font-semibold tracking-[-0.02em]" style={{ textWrap: 'balance' }}>
          {title}
        </h2>
        <p className="mt-2 text-sm leading-6 text-[var(--on-surface-variant)]">
          {description}
        </p>
      </div>
      <div className="mt-7 space-y-7">{children}</div>
    </div>
  );
}

function FormSection({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="border-t border-[var(--border)] pt-6 first:border-t-0 first:pt-0">
      <div className="mb-4">
        <h3 className="text-sm font-semibold">{title}</h3>
        {description ? (
          <p className="mt-1 max-w-[68ch] text-xs leading-5 text-[var(--on-surface-variant)]">
            {description}
          </p>
        ) : null}
      </div>
      {children}
    </section>
  );
}

function Field({
  label,
  required,
  error,
  hint,
  children,
  className,
}: {
  label: string;
  required?: boolean;
  error?: string;
  hint?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={cn('block min-w-0', className)}>
      <span className="mb-1.5 flex items-center gap-1 text-xs font-semibold text-[var(--on-surface)]">
        {label}
        {required ? <span className="text-[#b42318]">*</span> : null}
      </span>
      {children}
      {error ? (
        <span className="mt-1.5 block text-[11px] font-medium text-[#b42318]">{error}</span>
      ) : hint ? (
        <span className="mt-1.5 block text-[11px] leading-4 text-[var(--on-surface-variant)]">
          {hint}
        </span>
      ) : null}
    </label>
  );
}

function inputClass(invalid?: boolean, extra?: string) {
  return cn(
    'block h-10 w-full rounded-lg border bg-[var(--surface-container-lowest)] px-3 text-sm text-[var(--on-surface)] outline-none transition-colors',
    'placeholder:text-[var(--on-surface-variant)] hover:border-[var(--accent)]/60',
    'focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/15',
    invalid ? 'border-[#d92d20]' : 'border-[var(--border)]',
    extra,
  );
}

function TextInput({
  invalid,
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }) {
  return <input className={inputClass(invalid, className)} {...props} />;
}

function Select({
  invalid,
  className,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean }) {
  return (
    <select className={inputClass(invalid, cn('cursor-pointer pr-8', className))} {...props}>
      {children}
    </select>
  );
}

function Button({
  children,
  variant = 'primary',
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost';
}) {
  return (
    <button
      className={cn(
        'inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors',
        'disabled:cursor-not-allowed disabled:opacity-45',
        variant === 'primary' &&
          'bg-[#087a59] text-white hover:bg-[#066247] focus-visible:ring-[#087a59]',
        variant === 'secondary' &&
          'border border-[var(--border)] bg-[var(--surface-container-lowest)] text-[var(--on-surface)] hover:bg-[var(--surface-container-low)]',
        variant === 'ghost' &&
          'text-[var(--on-surface-variant)] hover:bg-[var(--surface-container-low)] hover:text-[var(--on-surface)]',
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

function ChoiceButton({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        'rounded-lg border px-3 py-2.5 text-xs font-semibold transition-colors',
        selected
          ? 'border-[var(--accent)] bg-[var(--surface-container-low)] text-[var(--accent)]'
          : 'border-[var(--border)] text-[var(--on-surface-variant)] hover:border-[var(--accent)]/50',
      )}
    >
      {children}
    </button>
  );
}

function ToggleGrid({
  options,
  selected,
  onToggle,
}: {
  options: readonly string[];
  selected: string[];
  onToggle: (value: string) => void;
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {options.map((option) => {
        const active = selected.includes(option);
        return (
          <button
            key={option}
            type="button"
            onClick={() => onToggle(option)}
            aria-pressed={active}
            className={cn(
              'flex items-center gap-2 rounded-lg border px-3 py-2.5 text-left text-xs font-semibold transition-colors',
              active
                ? 'border-[var(--accent)] bg-[var(--surface-container-low)] text-[var(--on-surface)]'
                : 'border-[var(--border)] text-[var(--on-surface-variant)] hover:border-[var(--accent)]/50',
            )}
          >
            <span
              className={cn(
                'grid h-4 w-4 shrink-0 place-items-center rounded border',
                active
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                  : 'border-[var(--border)]',
              )}
            >
              {active ? <Check className="h-2.5 w-2.5" strokeWidth={3} /> : null}
            </span>
            {option}
          </button>
        );
      })}
    </div>
  );
}

function UploadDocument({
  id,
  title,
  description,
  uploadedCount,
  busy,
  inputRef,
  required,
  onSelect,
}: {
  id: string;
  title: string;
  description: string;
  uploadedCount: number;
  busy: boolean;
  inputRef: React.RefObject<HTMLInputElement>;
  required?: boolean;
  onSelect: (file: File) => void;
}) {
  const copyText = useTranslations();

  return (
    <div className="rounded-xl border border-dashed border-[var(--border)] p-3.5">
      <input
        ref={inputRef}
        id={id}
        type="file"
        accept="application/pdf,image/jpeg,image/png"
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onSelect(file);
          event.target.value = '';
        }}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <FileCheck2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
          <div>
            <p className="text-xs font-semibold">
              {title}
              {required ? <span className="ml-1 text-[#b42318]">*</span> : null}
            </p>
            <p className="mt-1 text-[11px] leading-4 text-[var(--on-surface-variant)]">
              {description}
              {uploadedCount > 0
                ? ` ${uploadedCount} document${uploadedCount === 1 ? '' : 's'} uploaded.`
                : ''}
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="secondary"
          className="h-9"
          onClick={() => inputRef.current?.click()}
          disabled={busy}
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <UploadCloud className="h-4 w-4" />}
          {uploadedCount > 0 ? 'Add another' : copyText('onboarding.upload')}
        </Button>
      </div>
    </div>
  );
}

function SummaryLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-[var(--surface-container-low)] px-3 py-2.5">
      <p className="text-[10px] font-semibold uppercase tracking-[0.04em] text-[var(--on-surface-variant)]">
        {label}
      </p>
      <p className="mt-1 text-xs font-medium">{value}</p>
    </div>
  );
}

function ReviewSection({
  title,
  rows,
  editIndex,
  onEdit,
}: {
  title: string;
  rows: Array<[string, string]>;
  editIndex: number;
  onEdit: (index: number) => void;
}) {
  const copyText = useTranslations();

  return (
    <section className="rounded-xl border border-[var(--border)]">
      <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] px-4 py-3">
        <h3 className="text-sm font-semibold">{title}</h3>
        <button
          type="button"
          onClick={() => onEdit(editIndex)}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent)] hover:underline"
        >
          {copyText('common.edit')}
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
      <dl className="divide-y divide-[var(--border)]">
        {rows.map(([label, value]) => (
          <div
            key={label}
            className="grid gap-1 px-4 py-3 sm:grid-cols-[180px_minmax(0,1fr)] sm:gap-4"
          >
            <dt className="text-xs text-[var(--on-surface-variant)]">{label}</dt>
            <dd className="text-xs font-medium leading-5">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function StatusBadge({
  tone,
  children,
  className,
}: {
  tone: 'success' | 'pending' | 'neutral';
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.04em]',
        tone === 'success' &&
          'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300',
        tone === 'pending' &&
          'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300',
        tone === 'neutral' &&
          'bg-[var(--surface-container-low)] text-[var(--on-surface-variant)]',
        className,
      )}
    >
      {children}
    </span>
  );
}

function InlineError({ children }: { children: React.ReactNode }) {
  return (
    <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-[#b42318]">
      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
      {children}
    </p>
  );
}

function AutosaveIndicator({
  state,
  savedAt,
}: {
  state: SaveState;
  savedAt: Date | null;
}) {
  const copy =
    state === 'saving'
      ? 'Saving…'
      : state === 'unsaved'
        ? 'Unsaved changes'
        : state === 'error'
          ? 'Save failed'
          : savedAt
            ? `Saved ${savedAt.toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              })}`
            : 'Saved';
  return (
    <span
      className={cn(
        'hidden items-center gap-1.5 text-[11px] font-medium sm:inline-flex',
        state === 'error' ? 'text-[#b42318]' : 'text-[var(--on-surface-variant)]',
      )}
      aria-live="polite"
    >
      <span
        className={cn(
          'h-1.5 w-1.5 rounded-full',
          state === 'saving'
            ? 'animate-pulse bg-amber-500'
            : state === 'unsaved'
              ? 'bg-amber-500'
              : state === 'error'
                ? 'bg-[#d92d20]'
                : 'bg-emerald-600',
        )}
      />
      {copy}
    </span>
  );
}

function StepCount({ current, total }: { current: number; total: number }) {
  return (
    <span className="inline-flex h-8 items-center gap-1 rounded-full border border-[var(--border)] px-2.5 font-mono text-[11px] font-semibold text-[var(--on-surface-variant)]">
      <span className="text-[var(--on-surface)]">{String(current).padStart(2, '0')}</span>
      <span aria-hidden>of</span>
      <span>{String(total).padStart(2, '0')}</span>
    </span>
  );
}

function toggleValue(values: string[], value: string) {
  return values.includes(value)
    ? values.filter((item) => item !== value)
    : [...values, value];
}

