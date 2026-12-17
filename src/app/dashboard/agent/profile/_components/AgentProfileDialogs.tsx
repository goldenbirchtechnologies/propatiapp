'use client';

import { useTranslations } from 'next-intl';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Plus, X } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import type {
  AgentOnboardingDetails,
  AgentType,
} from '@/lib/onboarding/agent-details';
import type { AgentProfileData, AgentProfileEditor } from './profile-types';

type SaveHandler = (message: string) => void;

function errorMessage(payload: unknown, fallback: string) {
  if (payload && typeof payload === 'object' && 'error' in payload) {
    const error = (payload as { error?: unknown }).error;
    if (typeof error === 'string' && error.trim()) return error;
  }
  return fallback;
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  hint,
  optional,
  type = 'text',
  required,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  hint?: string;
  optional?: boolean;
  type?: 'text' | 'email' | 'tel' | 'number';
  required?: boolean;
}) {
  const copyText = useTranslations();

  return (
    <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200">
      <span>
        {label}
        {required ? <span className="ml-1 text-rose-600 dark:text-rose-400">*</span> : null}
        {optional ? <span className="ml-2 text-xs font-normal text-zinc-500">{copyText('common.optional')}</span> : null}
      </span>
      <input
        type={type}
        required={required}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1.5 h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-950 outline-none transition placeholder:text-zinc-500 focus:border-[var(--sovereign)] focus:ring-2 focus:ring-[var(--sovereign-ring-soft)] dark:border-zinc-700 dark:bg-zinc-950 dark:text-white dark:placeholder:text-zinc-400"
      />
      {hint ? <span className="mt-1.5 block text-xs leading-5 text-zinc-500">{hint}</span> : null}
    </label>
  );
}

function SelectField({
  label,
  value,
  onChange,
  children,
  hint,
  required,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: React.ReactNode;
  hint?: string;
  required?: boolean;
}) {
  return (
    <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200">
      <span>
        {label}
        {required ? <span className="ml-1 text-rose-600 dark:text-rose-400">*</span> : null}
      </span>
      <select
        required={required}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1.5 h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-950 outline-none focus:border-[var(--sovereign)] focus:ring-2 focus:ring-[var(--sovereign-ring-soft)] dark:border-zinc-700 dark:bg-zinc-950 dark:text-white"
      >
        {children}
      </select>
      {hint ? <span className="mt-1.5 block text-xs leading-5 text-zinc-500">{hint}</span> : null}
    </label>
  );
}

function TextAreaField({
  label,
  value,
  onChange,
  rows = 4,
  maxLength,
  hint,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  rows?: number;
  maxLength?: number;
  hint?: string;
}) {
  return (
    <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200">
      {label}
      <textarea
        value={value}
        rows={rows}
        maxLength={maxLength}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1.5 w-full resize-y rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-sm leading-6 text-zinc-950 outline-none transition placeholder:text-zinc-500 focus:border-[var(--sovereign)] focus:ring-2 focus:ring-[var(--sovereign-ring-soft)] dark:border-zinc-700 dark:bg-zinc-950 dark:text-white dark:placeholder:text-zinc-400"
      />
      <span className="mt-1.5 flex justify-between gap-3 text-xs leading-5 text-zinc-500">
        <span>{hint}</span>
        {maxLength ? (
          <span className="shrink-0 tabular-nums">
            {value.length}/{maxLength}
          </span>
        ) : null}
      </span>
    </label>
  );
}

function ChipEditor({
  label,
  description,
  values,
  onChange,
  placeholder,
}: {
  label: string;
  description?: string;
  values: string[];
  onChange: (values: string[]) => void;
  placeholder: string;
}) {
  const copyText = useTranslations();

  const [draft, setDraft] = useState('');

  function add() {
    const next = draft.trim();
    if (!next || values.some((value) => value.toLowerCase() === next.toLowerCase())) return;
    onChange([...values, next]);
    setDraft('');
  }

  return (
    <fieldset>
      <legend className="text-sm font-medium text-zinc-800 dark:text-zinc-200">{label}</legend>
      {description ? (
        <p className="mt-1 text-xs leading-5 text-zinc-500">{description}</p>
      ) : null}
      {values.length > 0 ? (
        <div className="mt-2.5 flex flex-wrap gap-2">
          {values.map((value) => (
            <span
              key={value}
              className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-zinc-50 py-1 pl-2.5 pr-1 text-xs font-medium text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
            >
              {value}
              <button
                type="button"
                aria-label={copyText('workflow.remove', { value: value })}
                onClick={() => onChange(values.filter((item) => item !== value))}
                className="grid size-6 place-items-center rounded text-zinc-500 hover:bg-zinc-200 hover:text-zinc-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sovereign)] dark:hover:bg-zinc-700 dark:hover:text-white"
              >
                <X className="size-3.5" />
              </button>
            </span>
          ))}
        </div>
      ) : (
        <p className="mt-2.5 text-xs text-zinc-500">Nothing added yet.</p>
      )}
      <div className="mt-2.5 flex gap-2">
        <input
          value={draft}
          placeholder={placeholder}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              add();
            }
          }}
          className="h-9 min-w-0 flex-1 rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-950 outline-none placeholder:text-zinc-500 focus:border-[var(--sovereign)] focus:ring-2 focus:ring-[var(--sovereign-ring-soft)] dark:border-zinc-700 dark:bg-zinc-950 dark:text-white"
        />
        <Button type="button" variant="outline" size="sm" onClick={add} disabled={!draft.trim()}>
          <Plus className="size-3.5" />
          {copyText('workspace.add')}
        </Button>
      </div>
    </fieldset>
  );
}

function DialogMessage({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm leading-5 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200"
    >
      {message}
    </p>
  );
}

function ProfessionalDialog({
  open,
  onOpenChange,
  user,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: AgentProfileData;
  onSaved: SaveHandler;
}) {
  const copyText = useTranslations();

  const router = useRouter();
  const details = user.onboardingDetails;
  const currentAreas = useMemo(
    () =>
      Array.isArray(user.agentAreas)
        ? user.agentAreas.filter((value): value is string => typeof value === 'string')
        : [],
    [user.agentAreas],
  );
  const [fullName, setFullName] = useState(user.fullName);
  const [displayName, setDisplayName] = useState(
    details.profile.displayName || user.fullName,
  );
  const [title, setTitle] = useState(details.profile.professionalTitle);
  const [experience, setExperience] = useState(
    details.profile.yearsExperience != null
      ? String(details.profile.yearsExperience)
      : '',
  );
  const [biography, setBiography] = useState(
    details.profile.biography || user.agentBio || user.profileBio || '',
  );
  const [languages, setLanguages] = useState(details.profile.languages);
  const [areas, setAreas] = useState(currentAreas);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFullName(user.fullName);
    setDisplayName(details.profile.displayName || user.fullName);
    setTitle(details.profile.professionalTitle);
    setExperience(
      details.profile.yearsExperience != null
        ? String(details.profile.yearsExperience)
        : '',
    );
    setBiography(details.profile.biography || user.agentBio || user.profileBio || '');
    setLanguages(details.profile.languages);
    setAreas(currentAreas);
    setError(null);
  }, [open, user, details, currentAreas]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!fullName.trim()) {
      setError('Enter your legal name.');
      return;
    }
    if (!title.trim()) {
      setError('Add a professional title so clients know how to describe your role.');
      return;
    }

    setSaving(true);
    try {
      const response = await fetch('/api/onboarding/agent/details', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          section: 'profile',
          data: {
            displayName: displayName.trim(),
            professionalTitle: title.trim(),
            yearsExperience: experience ? Number(experience) : undefined,
            languages,
            biography: biography.trim(),
          },
        }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(errorMessage(payload, 'Professional details could not be saved.'));
      }

      const userResponse = await fetch('/api/users/me/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: fullName.trim(),
          agentBio: biography.trim(),
          agentAreas: areas,
        }),
      });
      if (!userResponse.ok) {
        const userPayload = await userResponse.json().catch(() => null);
        throw new Error(
          errorMessage(
            userPayload,
            'Your professional details were saved, but your account name could not be updated.',
          ),
        );
      }

      onOpenChange(false);
      onSaved('Professional profile updated.');
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Professional details could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Edit professional profile</DialogTitle>
          <DialogDescription>
            These details help clients understand your experience and the areas you serve.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Legal name" value={fullName} onChange={setFullName} required />
            <Field
              label="Display name"
              value={displayName}
              onChange={setDisplayName}
              hint="Shown on your profile."
            />
            <Field
              label={copyText('operations.professionalTitle')}
              value={title}
              onChange={setTitle}
              placeholder="e.g. Senior property adviser"
              required
            />
            <Field
              label={copyText('operations.yearsOfExperience')}
              type="number"
              value={experience}
              onChange={setExperience}
              optional
            />
          </div>
          <TextAreaField
            label="Professional biography"
            value={biography}
            onChange={setBiography}
            maxLength={600}
            hint="Describe your market knowledge and the clients you support."
          />
          <ChipEditor
            label="Languages"
            description="Add the languages you use with clients."
            values={languages}
            onChange={setLanguages}
            placeholder="e.g. English"
          />
          <ChipEditor
            label="Areas of expertise"
            description="High-level areas that are not already covered by service territories."
            values={areas}
            onChange={setAreas}
            placeholder="e.g. Lekki rentals"
          />
          <DialogMessage message={error} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {copyText('common.cancel')}
            </Button>
            <Button specular type="submit" disabled={saving}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : null}
              {saving ? copyText('common.saving') : copyText('common.saveChanges')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function BusinessDialog({
  open,
  onOpenChange,
  user,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: AgentProfileData;
  onSaved: SaveHandler;
}) {
  const copyText = useTranslations();

  const router = useRouter();
  const initial = user.onboardingDetails.business;
  const [form, setForm] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(user.onboardingDetails.business);
    setError(null);
  }, [open, user]);

  function update<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!form.agentType) {
      setError('Choose the relationship that best describes how you work.');
      return;
    }
    if (form.agentType === 'affiliated' && !form.brokerageName?.trim()) {
      setError('Add the agency or brokerage you are affiliated with.');
      return;
    }
    if (
      form.agentType === 'broker' &&
      !form.registeredName?.trim() &&
      !form.tradingName?.trim()
    ) {
      setError('Add your registered or trading business name.');
      return;
    }
    if (form.agentType === 'independent' && !form.tradingName?.trim()) {
      setError('Add the business name clients should see.');
      return;
    }

    setSaving(true);
    try {
      const response = await fetch('/api/onboarding/agent/details', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          section: 'business',
          data: form,
        }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(errorMessage(payload, 'Business details could not be saved.'));
      }
      onOpenChange(false);
      onSaved('Business and affiliation updated.');
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Business details could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Edit business and affiliation</DialogTitle>
          <DialogDescription>
            Enter only the details that apply to your working relationship. Business verification
            is reviewed separately.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-5">
          <SelectField
            label="How you work"
            value={form.agentType ?? ''}
            onChange={(value) =>
              update('agentType', value ? (value as AgentType) : undefined)
            }
            required
          >
            <option value="">Select a relationship</option>
            <option value="independent">Independent agent</option>
            <option value="affiliated">Agency-affiliated agent</option>
            <option value="broker">Broker / agency owner</option>
          </SelectField>

          {form.agentType === 'affiliated' ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Agency or brokerage"
                value={form.brokerageName}
                onChange={(value) => update('brokerageName', value)}
                required
              />
              <Field
                label="Agency registration number"
                value={form.brokerageRegistration}
                onChange={(value) => update('brokerageRegistration', value)}
                optional
              />
              <Field
                label="Branch or office"
                value={form.branch}
                onChange={(value) => update('branch', value)}
                optional
              />
              <Field
                label="Your position"
                value={form.position}
                onChange={(value) => update('position', value)}
                optional
              />
              <Field
                label="Agency contact"
                value={form.brokerageContact}
                onChange={(value) => update('brokerageContact', value)}
                optional
              />
              <Field
                label={copyText('workflow.address')}
                value={form.officeAddress}
                onChange={(value) => update('officeAddress', value)}
                optional
              />
            </div>
          ) : null}

          {form.agentType === 'broker' ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label={copyText('operations.registeredBusinessName')}
                value={form.registeredName}
                onChange={(value) => update('registeredName', value)}
              />
              <Field
                label="Trading name"
                value={form.tradingName}
                onChange={(value) => update('tradingName', value)}
                optional
              />
              <Field
                label="CAC number"
                value={form.cacNumber}
                onChange={(value) => update('cacNumber', value)}
                optional
              />
              <SelectField
                label={copyText('operations.businessStructure')}
                value={form.businessStructure ?? ''}
                onChange={(value) =>
                  update(
                    'businessStructure',
                    value as AgentOnboardingDetails['business']['businessStructure'],
                  )
                }
              >
                <option value="">Select a structure</option>
                <option value="sole_proprietor">Sole proprietor</option>
                <option value="partnership">{copyText('operations.partnership')}</option>
                <option value="limited_company">{copyText('operations.limitedCompany')}</option>
                <option value="other">{copyText('common.other')}</option>
              </SelectField>
              <Field
                label={copyText('workflow.representative')}
                value={form.authorizedRepresentative}
                onChange={(value) => update('authorizedRepresentative', value)}
                optional
              />
              <Field
                label={copyText('workflow.address')}
                value={form.officeAddress}
                onChange={(value) => update('officeAddress', value)}
                optional
              />
            </div>
          ) : null}

          {form.agentType === 'independent' ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Business name"
                value={form.tradingName}
                onChange={(value) => update('tradingName', value)}
                required
              />
              <SelectField
                label="Registration status"
                value={form.registrationStatus ?? ''}
                onChange={(value) =>
                  update(
                    'registrationStatus',
                    value as AgentOnboardingDetails['business']['registrationStatus'],
                  )
                }
              >
                <option value="">Select a status</option>
                <option value="registered">{copyText('workflow.registered')}</option>
                <option value="in_progress">{copyText('operations.registrationInProgress')}</option>
                <option value="not_registered">{copyText('operations.notRegistered')}</option>
              </SelectField>
              <Field
                label="Business address"
                value={form.officeAddress}
                onChange={(value) => update('officeAddress', value)}
                optional
              />
              <Field
                label={copyText('workflow.representative')}
                value={form.authorizedRepresentative}
                onChange={(value) => update('authorizedRepresentative', value)}
                optional
              />
            </div>
          ) : null}

          {form.agentType ? (
            <div className="grid gap-4 border-t border-zinc-200 pt-5 sm:grid-cols-2 dark:border-zinc-800">
              <Field
                label={copyText('workspace.businessPhone')}
                type="tel"
                value={form.businessPhone}
                onChange={(value) => update('businessPhone', value)}
                optional
              />
              <Field
                label={copyText('workflow.businessEmail')}
                type="email"
                value={form.businessEmail}
                onChange={(value) => update('businessEmail', value)}
                optional
              />
            </div>
          ) : null}

          <DialogMessage message={error} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {copyText('common.cancel')}
            </Button>
            <Button specular type="submit" disabled={saving}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : null}
              {saving ? copyText('common.saving') : 'Save business details'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CoverageDialog({
  open,
  onOpenChange,
  user,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: AgentProfileData;
  onSaved: SaveHandler;
}) {
  const copyText = useTranslations();

  const router = useRouter();
  const details = user.onboardingDetails;
  const [stateName, setStateName] = useState(details.operating.stateName);
  const [city, setCity] = useState(details.operating.city);
  const [lga, setLga] = useState(details.operating.lga);
  const [additionalStates, setAdditionalStates] = useState(details.operating.additionalStates);
  const [territories, setTerritories] = useState(details.operating.operationalTerritories);
  const [focusAreas, setFocusAreas] = useState(details.operating.focusAreas);
  const [services, setServices] = useState(details.services.services);
  const [specializations, setSpecializations] = useState(details.services.specializations);
  const [primaryExpertise, setPrimaryExpertise] = useState(details.services.primaryExpertise);
  const [experienceRange, setExperienceRange] = useState(details.services.experienceRange ?? '');
  const [clientCategory, setClientCategory] = useState(details.services.clientCategory ?? '');
  const [marketSegment, setMarketSegment] = useState(details.services.marketSegment ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setStateName(details.operating.stateName);
    setCity(details.operating.city);
    setLga(details.operating.lga);
    setAdditionalStates(details.operating.additionalStates);
    setTerritories(details.operating.operationalTerritories);
    setFocusAreas(details.operating.focusAreas);
    setServices(details.services.services);
    setSpecializations(details.services.specializations);
    setPrimaryExpertise(details.services.primaryExpertise);
    setExperienceRange(details.services.experienceRange ?? '');
    setClientCategory(details.services.clientCategory ?? '');
    setMarketSegment(details.services.marketSegment ?? '');
    setError(null);
  }, [open, details]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!stateName.trim() && !city.trim() && !territories.length) {
      setError('Add your primary operating location or at least one service territory.');
      return;
    }

    setSaving(true);
    try {
      const response = await fetch('/api/onboarding/agent/details', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sections: [
            {
              section: 'operating',
              data: {
                ...details.operating,
                stateName: stateName.trim(),
                city: city.trim(),
                lga: lga.trim(),
                additionalStates,
                operationalTerritories: territories,
                focusAreas,
              },
            },
            {
              section: 'services',
              data: {
                ...details.services,
                services,
                specializations,
                primaryExpertise: primaryExpertise.trim(),
                experienceRange: experienceRange || undefined,
                clientCategory: clientCategory || undefined,
                marketSegment: marketSegment || undefined,
              },
            },
          ],
        }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(errorMessage(payload, 'Coverage and services could not be saved.'));
      }
      onOpenChange(false);
      onSaved('Coverage, services and expertise updated.');
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Coverage and services could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Edit coverage and services</DialogTitle>
          <DialogDescription>
            Keep your primary location separate from the wider territories where you work.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-6">
          <section className="space-y-4" aria-labelledby="coverage-location-heading">
            <div>
              <h3
                id="coverage-location-heading"
                className="text-sm font-semibold text-zinc-950 dark:text-white"
              >
                {copyText('operations.primaryOperatingLocation')}
              </h3>
              <p className="mt-1 text-xs leading-5 text-zinc-500">
                This is your main market, not the full list of areas you serve.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label={copyText('common.state')} value={stateName} onChange={setStateName} />
              <Field label={copyText('common.city')} value={city} onChange={setCity} />
              <Field label="LGA" value={lga} onChange={setLga} optional />
            </div>
          </section>
          <div className="grid gap-6 border-t border-zinc-200 pt-5 sm:grid-cols-2 dark:border-zinc-800">
            <ChipEditor
              label="Additional service territories"
              values={territories}
              onChange={setTerritories}
              placeholder="e.g. Ikoyi"
            />
            <ChipEditor
              label="Additional states"
              values={additionalStates}
              onChange={setAdditionalStates}
              placeholder="e.g. Ogun"
            />
            <ChipEditor
              label={copyText('discovery.servicesOffered')}
              values={services}
              onChange={setServices}
              placeholder="e.g. Property sales"
            />
            <ChipEditor
              label={copyText('operations.propertySpecializations')}
              values={specializations}
              onChange={setSpecializations}
              placeholder="e.g. Residential"
            />
            <ChipEditor
              label="Local property focus"
              values={focusAreas}
              onChange={setFocusAreas}
              placeholder="e.g. Gated estates"
            />
          </div>
          <section className="space-y-4 border-t border-zinc-200 pt-5 dark:border-zinc-800">
            <div>
              <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">
                Client and market preferences
              </h3>
              <p className="mt-1 text-xs leading-5 text-zinc-500">
                These selections refine how clients understand your practice.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Primary expertise"
                value={primaryExpertise}
                onChange={setPrimaryExpertise}
                optional
              />
              <SelectField
                label={copyText('operations.experienceRange')}
                value={experienceRange}
                onChange={setExperienceRange}
              >
                <option value="">{copyText('common.notSpecified')}</option>
                <option value="0-2">0–2 years</option>
                <option value="3-5">3–5 years</option>
                <option value="6-10">6–10 years</option>
                <option value="11-20">11–20 years</option>
                <option value="20+">More than 20 years</option>
              </SelectField>
              <SelectField
                label="Preferred clients"
                value={clientCategory}
                onChange={setClientCategory}
              >
                <option value="">{copyText('common.notSpecified')}</option>
                <option value="individuals">Individuals</option>
                <option value="families">Families</option>
                <option value="investors">Investors</option>
                <option value="businesses">Businesses</option>
                <option value="mixed">Mixed client base</option>
              </SelectField>
              <SelectField
                label="Market segment"
                value={marketSegment}
                onChange={setMarketSegment}
              >
                <option value="">{copyText('common.notSpecified')}</option>
                <option value="affordable">Affordable</option>
                <option value="mid_market">Mid-market</option>
                <option value="premium">Premium</option>
                <option value="luxury">Luxury</option>
                <option value="mixed">Mixed</option>
              </SelectField>
            </div>
          </section>
          <DialogMessage message={error} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {copyText('common.cancel')}
            </Button>
            <Button specular type="submit" disabled={saving}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : null}
              {saving ? copyText('common.saving') : 'Save coverage'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function SettlementDialog({
  open,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: SaveHandler;
}) {
  const copyText = useTranslations();

  const router = useRouter();
  const [banks, setBanks] = useState<{ code: string; name: string }[]>([]);
  const [loadingBanks, setLoadingBanks] = useState(false);
  const [bankCode, setBankCode] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountName, setAccountName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setBankCode('');
    setBankName('');
    setAccountName('');
    setAccountNumber('');
    setLoadingBanks(true);
    fetch('/api/paystack/banks', { cache: 'no-store' })
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok) throw new Error(errorMessage(payload, 'Banks could not be loaded.'));
        setBanks(payload.data ?? []);
      })
      .catch((cause) => {
        setError(cause instanceof Error ? cause.message : 'Banks could not be loaded.');
      })
      .finally(() => setLoadingBanks(false));
  }, [open]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!/^\d{10,12}$/.test(accountNumber)) {
      setError('Enter a valid 10–12 digit NUBAN.');
      return;
    }
    setSaving(true);
    try {
      const response = await fetch('/api/onboarding/agent/settlement', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bankCode,
          bankName,
          accountName: accountName.trim(),
          accountNumber,
          commissionSplitPercent: 0,
        }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(
          errorMessage(payload, 'The settlement account could not be submitted.'),
        );
      }
      onOpenChange(false);
      onSaved(
        payload?.data?.settlement?.state === 'verified'
          ? 'Settlement account verified.'
          : 'Settlement account submitted. Payouts stay on hold until verification clears.',
      );
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The settlement account could not be submitted.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Configure settlement</DialogTitle>
          <DialogDescription>
            Paystack resolves the account and PropatiBox verifies the name on the server. This is
            separate from profile approval.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <SelectField
            label={copyText('common.bank')}
            value={bankCode}
            onChange={(value) => {
              setBankCode(value);
              setBankName(banks.find((bank) => bank.code === value)?.name ?? '');
            }}
            required
          >
            <option value="">{loadingBanks ? copyText('workspace.loadingBanks') : copyText('workflow.bank')}</option>
            {banks.map((bank) => (
              <option key={bank.code} value={bank.code}>
                {bank.name}
              </option>
            ))}
          </SelectField>
          <Field
            label={copyText('common.accountNumber')}
            value={accountNumber}
            onChange={(value) => setAccountNumber(value.replace(/\D/g, '').slice(0, 12))}
            hint="The account must resolve to the identity verified for your account."
            required
          />
          <Field
            label={copyText('common.accountName')}
            value={accountName}
            onChange={setAccountName}
            required
          />
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs leading-5 text-amber-900 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-200">
            A submitted account remains pending until the bank and identity checks pass. No payout
            starts from this form.
          </div>
          <DialogMessage message={error} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {copyText('common.cancel')}
            </Button>
            <Button specular type="submit" disabled={saving || loadingBanks}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : null}
              {saving ? copyText('common.submitting') : 'Save settlement account'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function AgentProfileDialogs({
  editor,
  onEditorChange,
  user,
  onSaved,
}: {
  editor: AgentProfileEditor | null;
  onEditorChange: (editor: AgentProfileEditor | null) => void;
  user: AgentProfileData;
  onSaved: SaveHandler;
}) {
  return (
    <>
      <ProfessionalDialog
        open={editor === 'professional'}
        onOpenChange={(open) => onEditorChange(open ? 'professional' : null)}
        user={user}
        onSaved={onSaved}
      />
      <BusinessDialog
        open={editor === 'business'}
        onOpenChange={(open) => onEditorChange(open ? 'business' : null)}
        user={user}
        onSaved={onSaved}
      />
      <CoverageDialog
        open={editor === 'coverage'}
        onOpenChange={(open) => onEditorChange(open ? 'coverage' : null)}
        user={user}
        onSaved={onSaved}
      />
      <SettlementDialog
        open={editor === 'settlement'}
        onOpenChange={(open) => onEditorChange(open ? 'settlement' : null)}
        onSaved={onSaved}
      />
    </>
  );
}
