'use client';

import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import { Building2, Check, Plus, User, Users, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { LandlordProfileValues, LegalEntityType } from '@/lib/landlord-profile/types';
import { SubSection, TextField } from '../_components/parts';

const ENTITY_OPTIONS: Array<{
  value: LegalEntityType;
  title: string;
  description: string;
  icon: ReactNode;
}> = [
  {
    value: 'individual',
    title: 'Individual',
    description: 'The property is held in your personal name.',
    icon: <User className="h-4 w-4" aria-hidden />,
  },
  {
    value: 'joint',
    title: 'Joint owners',
    description: 'Two or more people hold the property together.',
    icon: <Users className="h-4 w-4" aria-hidden />,
  },
  {
    value: 'company',
    title: 'Company',
    description: 'A registered company or corporate entity owns it.',
    icon: <Building2 className="h-4 w-4" aria-hidden />,
  },
];

export function SectionLegalOwnership({
  values,
  onChange,
}: {
  values: LandlordProfileValues;
  onChange: (patch: Partial<LandlordProfileValues>) => void;
}) {
  const copyText = useTranslations();

  const owners = values.coOwners;
  const update = (i: number, patch: Partial<(typeof owners)[number]>) =>
    onChange({
      coOwners: owners.map((o, j) => (j === i ? { ...o, ...patch, status: undefined } : o)),
    });
  const share =
    10000 - owners.reduce((n, o) => n + Math.round(Number(o.ownershipPercent || 0) * 100), 0);
  return (
    <div className="space-y-5">
      <div>
        <p className="mb-2 text-sm font-medium text-zinc-700 dark:text-zinc-300">
          How is the property held?
        </p>
        <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Legal entity type">
          {ENTITY_OPTIONS.map((option) => {
            const selected = values.legalEntityType === option.value;
            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => onChange({ legalEntityType: option.value })}
                className={cn(
                  'relative flex flex-col items-start rounded-lg border p-3 text-left transition-colors',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  selected
                    ? 'border-primary/50 bg-primary/[0.06] dark:border-primary/40 dark:bg-primary/10'
                    : 'border-zinc-200 bg-white hover:border-zinc-300 dark:border-white/[0.08] dark:bg-zinc-900/40 dark:hover:border-white/20'
                )}
              >
                <span
                  className={cn(
                    'inline-flex h-7 w-7 items-center justify-center rounded-md',
                    selected
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-zinc-100 text-zinc-500 dark:bg-white/[0.06] dark:text-zinc-400'
                  )}
                >
                  {option.icon}
                </span>
                <span className="mt-2 block text-sm font-semibold text-zinc-900 dark:text-white">
                  {option.title}
                </span>
                <span className="mt-0.5 block text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                  {option.description}
                </span>
                {selected && (
                  <Check
                    className="absolute right-2.5 top-2.5 h-3.5 w-3.5 text-primary"
                    aria-hidden
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          id="legalName"
          label={
            values.legalEntityType === 'company'
              ? 'Registered legal name'
              : values.legalEntityType === 'joint'
                ? 'Legal name on title'
                : copyText('account.fullLegalName')
          }
          className="sm:col-span-2"
          value={values.legalName}
          onChange={(value) => onChange({ legalName: value })}
          placeholder="As it appears on the title document"
          required
          autoComplete="name"
        />
      </div>

      {values.legalEntityType === 'joint' && (
        <SubSection
          title="Co-owners"
          description="Use each co-owner’s PropatiBox email. They can accept in their dashboard and complete their own identity check."
        >
          <div className="space-y-4">
            {owners.map((owner, i) => (
              <div key={i} className="grid gap-3 rounded-xl border p-4 sm:grid-cols-2">
                <div className="flex items-center justify-between text-sm font-medium sm:col-span-2">
                  <span>
                    Co-owner {i + 1} · {owner.status?.replaceAll('_', ' ') ?? copyText('account.new')}
                  </span>
                  <Button
                    variant="ghost"
                    type="button"
                    aria-label={'Remove co-owner ' + (i + 1)}
                    onClick={() => onChange({ coOwners: owners.filter((_, j) => j !== i) })}
                  >
                    <X size={16} />
                  </Button>
                </div>
                <TextField
                  id={'ownerName' + i}
                  required
                  label={copyText('common.fullName')}
                  value={owner.fullName}
                  onChange={(fullName) => update(i, { fullName })}
                />
                <TextField
                  id={'ownerShare' + i}
                  required
                  label="Ownership (%)"
                  inputMode="decimal"
                  value={owner.ownershipPercent}
                  onChange={(ownershipPercent) => update(i, { ownershipPercent })}
                />
                <TextField
                  id={'ownerEmail' + i}
                  required
                  type="email"
                  className="sm:col-span-2"
                  label="Account email"
                  value={owner.email}
                  onChange={(email) => update(i, { email })}
                />
              </div>
            ))}
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-medium">
              <Button
                type="button"
                variant="outline"
                disabled={owners.length >= 20}
                onClick={() =>
                  onChange({
                    coOwners: [...owners, { fullName: '', email: '', ownershipPercent: '' }],
                  })
                }
              >
                <Plus size={16} /> Add co-owner
              </Button>
              <span>
                {share > 0 ? 'Your share ' + share / 100 + '%' : 'Check ownership shares'}
              </span>
            </div>
          </div>
        </SubSection>
      )}

      {values.legalEntityType === 'company' && (
        <SubSection
          title="Company details"
          description="The registered entity and the person authorised to act for it."
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              id="companyName"
              label="Company name"
              value={values.companyName}
              onChange={(value) => onChange({ companyName: value })}
              placeholder="Propati Holdings Ltd"
              required
              autoComplete="organization"
            />
            <TextField
              id="companyRegistrationNumber"
              label="RC number"
              value={values.companyRegistrationNumber}
              onChange={(value) => onChange({ companyRegistrationNumber: value })}
              placeholder="RC 1234567"
              required
            />
            <TextField
              id="companyAddress"
              required
              label="Registered company address"
              className="sm:col-span-2"
              value={values.companyAddress}
              onChange={(value) => onChange({ companyAddress: value })}
              placeholder="Registered office as filed with the CAC"
            />
            <TextField
              id="representativeName"
              required
              label="Authorised representative"
              value={values.representativeName}
              onChange={(value) => onChange({ representativeName: value })}
              placeholder="Director or authorised signatory"
            />
            <TextField
              id="representativePhone"
              required
              label="Representative phone"
              type="tel"
              value={values.representativePhone}
              onChange={(value) => onChange({ representativePhone: value })}
              placeholder="+234 801 234 5678"
              inputMode="tel"
            />
            <TextField
              id="representativeEmail"
              required
              label="Representative email"
              type="email"
              className="sm:col-span-2"
              value={values.representativeEmail}
              onChange={(value) => onChange({ representativeEmail: value })}
              placeholder="director@company.com"
              inputMode="email"
            />
          </div>
        </SubSection>
      )}

      {!values.legalEntityType && (
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Choose an entity type to reveal the details we need for your ownership record.
        </p>
      )}
    </div>
  );
}
