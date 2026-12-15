'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { SectionPanel, SaveBar, TextField, TextAreaField, type SaveState } from '../_components/parts';

export interface ContactValues {
  fullName: string;
  phone: string | null;
  /** The same address the "Where you live now" section writes. */
  addressLine1: string | null;
  city: string | null;
  profileBio: string | null;
}

/**
 * Split save: the account fields go through PATCH /api/users/me/profile, the
 * address through the tenant-profile route. `onSave` does both so the section
 * still presents as one form with one button.
 */
export function SectionContact({
  values: initial,
  phoneVerified,
  state,
  error,
  onSave,
}: {
  values: ContactValues;
  phoneVerified: boolean;
  state: SaveState;
  error?: string;
  onSave: (values: ContactValues) => void;
}) {
  const copyText = useTranslations();

  const [values, setValues] = useState<ContactValues>(initial);
  const savedPhone = Boolean(initial.phone) && values.phone?.trim() === initial.phone;
  const verified = phoneVerified && savedPhone;
  const set = <K extends keyof ContactValues>(key: K, value: ContactValues[K]) =>
    setValues((v) => ({ ...v, [key]: value }));

  return (
    <SectionPanel
      index={10}
      title="Contact details"
      description="How landlords and our support team reach you."
      footer={<SaveBar state={state} error={error} onSave={() => onSave(values)} />}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          id="fullName"
          label={copyText('common.fullName')}
          value={values.fullName}
          onChange={(v) => set('fullName', v)}
          required
        />
        <div className="space-y-1.5">
          <TextField
            id="phone"
            label={copyText('common.phoneNumber')}
            type="tel"
            value={values.phone ?? ''}
            placeholder="+234 801 234 5678"
            onChange={(v) => set('phone', v || null)}
            hint={
              verified
                ? 'Changing this number requires a new verification.'
                : savedPhone ? undefined : 'Save your number before verifying it.'
            }
          />
          {verified && (
            <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">
              {copyText('operations.phoneVerified')}
            </Badge>
          )}
          {savedPhone && !verified && (
            <Link href="/dashboard/tenant?onboarding=1" className="inline-block text-xs font-semibold text-primary underline underline-offset-2">
              Verify phone in onboarding
            </Link>
          )}
        </div>
        <TextField
          id="contactAddressLine1"
          label={copyText('common.address')}
          className="sm:col-span-2"
          value={values.addressLine1 ?? ''}
          placeholder="12 Bode Thomas Street"
          onChange={(v) => set('addressLine1', v || null)}
        />
        <TextField
          id="contactCity"
          label={copyText('common.city')}
          value={values.city ?? ''}
          placeholder="Surulere"
          onChange={(v) => set('city', v || null)}
        />
        <TextAreaField
          id="profileBio"
          label="About you"
          className="sm:col-span-2"
          rows={3}
          value={values.profileBio ?? ''}
          placeholder="I work in banking, have lived in Lagos for six years, and pay rent on time."
          hint="A few lines landlords read before they reply. Optional."
          onChange={(v) => set('profileBio', v || null)}
        />
      </div>
    </SectionPanel>
  );
}
