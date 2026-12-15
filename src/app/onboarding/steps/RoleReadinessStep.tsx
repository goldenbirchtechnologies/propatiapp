'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { BriefcaseBusiness, Building2, ClipboardCheck } from 'lucide-react';
import {
  DCallout,
  DField,
  DGrid,
  DInput,
  DToggleChip,
} from '@/components/onboarding/dossier/primitives';
import { StepActions } from './_shared';
import type { LandlordWorkspace } from '@/lib/landlord-profile/types';
import type { StepProps } from './types';

const CONFIG = {
  landlordPortfolio: {
    endpoint: '/api/onboarding/landlord/portfolio',
    icon: Building2,
    title: 'Portfolio readiness',
    intro:
      'This prepares your owner workspace. It does not publish a property or mark ownership as verified.',
    groups: [
      {
        key: 'portfolioCategories',
        label: 'Property categories',
        options: ['Residential', 'Commercial', 'Land', 'Short-let', 'Office', 'Shop', 'Warehouse'],
      },
      {
        key: 'services',
        label: 'Services you need',
        options: [
          'Listing and marketing',
          'Tenant sourcing',
          'Rent collection',
          'Property management',
          'Maintenance coordination',
        ],
      },
    ],
  },
  agentServices: {
    endpoint: '/api/onboarding/agent/services',
    icon: BriefcaseBusiness,
    title: 'Services offered',
    intro:
      'Choose what clients can request from your profile. Credentials and approvals remain separate verification states.',
    groups: [
      {
        key: 'services',
        label: 'Services',
        options: [
          'Property sourcing',
          'Property marketing',
          'Tenant sourcing',
          'Property inspection',
          'Rental negotiations',
          'Sales facilitation',
          'Property management',
          'Client representation',
        ],
      },
    ],
  },
  estateCapabilities: {
    endpoint: '/api/onboarding/estate/capabilities',
    icon: ClipboardCheck,
    title: 'Management capabilities',
    intro:
      'Describe your operating scope. Property access still requires an owner invitation or other authorization workflow.',
    groups: [
      {
        key: 'capabilities',
        label: 'Capabilities',
        options: [
          'Tenant management',
          'Rent tracking',
          'Property maintenance',
          'Inspection',
          'Lease administration',
          'Property operations',
          'Owner reporting',
          'Vendor coordination',
          'Vacancy management',
        ],
      },
    ],
  },
} as const;

type ReadinessStep = keyof typeof CONFIG;

type ReadinessProps =
  | StepProps
  | {
      stepId: 'landlordPortfolio';
      portfolio: LandlordWorkspace['portfolio'];
      onSubmit: (payload: LandlordWorkspace['portfolio']) => Promise<void>;
      onDirty: () => void;
      onError: (message: string) => void;
    };

export default function RoleReadinessStep(props: ReadinessProps) {
  const copyText = useTranslations();

  const { stepId } = props;
  const portfolio = 'portfolio' in props ? props.portfolio : null;
  const config = CONFIG[stepId as ReadinessStep];
  const [selected, setSelected] = useState<Record<string, string[]>>(
    portfolio
      ? {
          portfolioCategories: portfolio.portfolioCategories,
          services: portfolio.services,
        }
      : {}
  );
  const [ownsProperties, setOwnsProperties] = useState<string>(
    portfolio?.ownsProperties == null ? '' : portfolio.ownsProperties ? 'yes' : 'no'
  );
  const [propertyCount, setPropertyCount] = useState(String(portfolio?.propertyCount ?? ''));
  const [managementType, setManagementType] = useState('');
  const [managesOnBehalf, setManagesOnBehalf] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggle(key: string, option: string) {
    setSelected((current) => {
      const values = current[key] ?? [];
      return {
        ...current,
        [key]: values.includes(option) ? values.filter((v) => v !== option) : [...values, option],
      };
    });
    setSaved(false);
  }

  async function save() {
    if ('portfolio' in props) {
      if (!ownsProperties) return props.onError('Choose whether you currently own property.');
      if (!selected.portfolioCategories.length)
        return props.onError('Choose at least one property category.');
      if (!selected.services.length) return props.onError('Choose at least one service.');
      return props.onSubmit({
        ownsProperties: ownsProperties === 'yes',
        propertyCount:
          ownsProperties === 'no' ? 0 : propertyCount === '' ? null : Number(propertyCount),
        portfolioCategories: selected.portfolioCategories,
        services: selected.services,
      });
    }
    setSaving(true);
    setError(null);
    try {
      const response = await fetch(config.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...selected,
          ownsProperties: ownsProperties === '' ? undefined : ownsProperties === 'yes',
          propertyCount: propertyCount === '' ? undefined : Number(propertyCount),
          managementType: managementType || undefined,
          managesOnBehalf: managesOnBehalf === '' ? undefined : managesOnBehalf === 'yes',
        }),
      });
      const json = await response.json().catch(() => null);
      if (!response.ok) throw new Error(json?.error ?? copyText('workflow.saveFailed'));
      setSaved(true);
      await props.onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : copyText('workflow.saveFailed'));
    } finally {
      setSaving(false);
    }
  }

  const Icon = config.icon;
  return (
    <form
      id={portfolio ? 'landlord-portfolio' : undefined}
      onClick={(e) => {
        if ('onDirty' in props && (e.target as Element).closest('button')) props.onDirty();
      }}
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <DCallout icon={<Icon className="h-4 w-4" />} title={config.title} className="mb-5">
        {config.intro}
      </DCallout>
      {stepId === 'landlordPortfolio' ? (
        <DGrid cols={2} className="mb-5">
          <DField label="Do you currently own property?" required>
            <div className="flex flex-wrap gap-2">
              <DToggleChip
                active={ownsProperties === 'yes'}
                onClick={() => setOwnsProperties('yes')}
              >
                {copyText('common.yes')}
              </DToggleChip>
              <DToggleChip active={ownsProperties === 'no'} onClick={() => setOwnsProperties('no')}>
                {copyText('support.notYet')}
              </DToggleChip>
            </div>
          </DField>
          <DField label="Number of properties" note="Optional">
            <DInput
              type="number"
              min="0"
              disabled={ownsProperties === 'no'}
              value={ownsProperties === 'no' ? '0' : propertyCount}
              onChange={(e) => setPropertyCount(e.target.value)}
              placeholder="3"
            />
          </DField>
        </DGrid>
      ) : null}
      {stepId === 'estateCapabilities' ? (
        <DGrid cols={2} className="mb-5">
          <DField label="Management structure" required>
            <DInput
              value={managementType}
              onChange={(e) => setManagementType(e.target.value)}
              placeholder="Independent manager or company"
            />
          </DField>
          <DField label="Do you manage for property owners?" required>
            <div className="flex flex-wrap gap-2">
              <DToggleChip
                active={managesOnBehalf === 'yes'}
                onClick={() => setManagesOnBehalf('yes')}
              >
                {copyText('common.yes')}
              </DToggleChip>
              <DToggleChip
                active={managesOnBehalf === 'no'}
                onClick={() => setManagesOnBehalf('no')}
              >
                {copyText('common.no')}
              </DToggleChip>
            </div>
          </DField>
        </DGrid>
      ) : null}
      <div className="space-y-5">
        {config.groups.map((group) => (
          <DField key={group.key} label={group.label} required>
            <div className="flex flex-wrap gap-2">
              {group.options.map((option) => (
                <DToggleChip
                  key={option}
                  active={(selected[group.key] ?? []).includes(option)}
                  onClick={() => toggle(group.key, option)}
                >
                  {option}
                </DToggleChip>
              ))}
            </div>
          </DField>
        ))}
      </div>
      {!portfolio && (
        <StepActions
          saving={saving}
          error={error}
          saved={saved}
          label={`Save ${config.title.toLowerCase()}`}
        />
      )}
    </form>
  );
}
