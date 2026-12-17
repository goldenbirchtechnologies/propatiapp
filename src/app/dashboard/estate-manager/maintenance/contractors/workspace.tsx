'use client';

import { useTranslations, useLocale } from 'next-intl';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BadgeCheck, Building2, Plus, RefreshCw, ShieldCheck, HardHat } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { useMaintenanceOptions } from '../useMaintenanceOptions';
import MaintenanceSectionFrame, { Editor, Empty } from '../MaintenanceSectionFrame';

type Contractor = {
  id: string;
  orgId: string;
  businessName: string;
  contactName: string | null;
  email: string | null;
  phone: string | null;
  serviceCategories: string[];
  serviceAreas: string[];
  availability: string | null;
  certifications: string[];
  insuranceExpiresAt: string | null;
  verifiedAt: string | null;
  active: boolean;
  canVerify: boolean;
};
const control = 'h-9 rounded-md border border-input bg-white px-3 text-sm dark:bg-zinc-900';
const categories = ['plumbing', 'electrical', 'structural', 'security', 'cleaning', 'other'];

export default function ContractorsWorkspace() {
  const copyText = useTranslations();
  const regionTag = useLocale() + '-NG';

  const qc = useQueryClient();
  const { toast } = useToast();
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [orgId, setOrgId] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [contactName, setContactName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [serviceCategories, setServiceCategories] = useState<string[]>([]);
  const [serviceAreas, setServiceAreas] = useState('');
  const [certifications, setCertifications] = useState('');
  const [insuranceExpiresAt, setInsuranceExpiresAt] = useState('');
  const options = useMaintenanceOptions(showForm);
  const query = useQuery({
    queryKey: ['maintenance-contractors-directory'],
    queryFn: async () => {
      const response = await fetch('/api/maintenance/contractors?all=1', { cache: 'no-store' });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || 'Contractors could not be loaded');
      return json.data as Contractor[];
    },
  });

  const create = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const response = await fetch('/api/maintenance/contractors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orgId,
          businessName,
          contactName: contactName || null,
          email: email || null,
          phone: phone || null,
          serviceCategories,
          serviceAreas: serviceAreas
            .split(',')
            .map((value) => value.trim())
            .filter(Boolean),
          certifications: certifications
            .split(',')
            .map((value) => value.trim())
            .filter(Boolean),
          insuranceExpiresAt: insuranceExpiresAt ? new Date(insuranceExpiresAt).toISOString() : null,
        }),
      });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || 'Contractor could not be saved');
      await qc.invalidateQueries({ queryKey: ['maintenance-contractors-directory'] });
      await qc.invalidateQueries({ queryKey: ['maintenance-contractors'] });
      setShowForm(false);
      setBusinessName('');
      setContactName('');
      setEmail('');
      setPhone('');
      setServiceAreas('');
      setCertifications('');
      setInsuranceExpiresAt('');
      setServiceCategories([]);
      toast({
        title: 'Contractor added',
        description: 'The profile is pending verification before work-order assignment.',
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Contractor could not be saved');
    } finally {
      setSaving(false);
    }
  };

  const update = async (item: Contractor, data: Record<string, unknown>) => {
    const response = await fetch(`/api/maintenance/contractors/${item.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    const json = await response.json();
    if (!response.ok) {
      toast({
        title: 'Contractor not updated',
        description: json.error || 'Please try again',
        variant: 'destructive',
      });
      return;
    }
    await qc.invalidateQueries({ queryKey: ['maintenance-contractors-directory'] });
    await qc.invalidateQueries({ queryKey: ['maintenance-contractors'] });
    toast({ title: 'Contractor profile updated' });
  };

  return (
    <MaintenanceSectionFrame
      title="Contractors"
      description="Only active, verified contractors can receive work orders."
      actions={
        <Button
          onClick={() => {
            setError('');
            setShowForm(true);
          }}
        >
          <Plus aria-hidden />
          Add contractor
        </Button>
      }
    >
      <Editor
        open={showForm}
        onClose={() => setShowForm(false)}
        title="Add contractor"
        description="Add the service provider’s contact details and areas of expertise."
      >
        <form onSubmit={create} className="grid gap-4 sm:grid-cols-2">
          {options.isError && (
            <p role="alert" className="mm-failure sm:col-span-2">
              {options.error.message}
              <Button type="button" variant="outline" onClick={() => options.refetch()}>
                {copyText('common.retry')}
              </Button>
            </p>
          )}
          {options.data?.organisations.length === 0 && (
            <p className="sm:col-span-2 text-sm">No organisations are available for your account.</p>
          )}
          <label className="space-y-1 text-xs font-medium sm:col-span-2">
            Management organisation
            <select
              className={cn(control, 'block w-full')}
              required
              value={orgId}
              onChange={(event) => setOrgId(event.target.value)}
            >
              <option value="">Select an organisation</option>
              {(options.data?.organisations ?? []).map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-xs font-medium">
            Business / contractor name
            <Input
              required
              minLength={2}
              maxLength={180}
              value={businessName}
              onChange={(event) => setBusinessName(event.target.value)}
            />
          </label>
          <label className="space-y-1 text-xs font-medium">
            Contact person
            <Input
              maxLength={120}
              value={contactName}
              onChange={(event) => setContactName(event.target.value)}
            />
          </label>
          <label className="space-y-1 text-xs font-medium">
            {copyText('common.email')}
            <Input type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
          </label>
          <label className="space-y-1 text-xs font-medium">
            {copyText('common.phone')}
            <Input
              type="tel"
              maxLength={40}
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
            />
          </label>
          <fieldset className="space-y-2 sm:col-span-2">
            <legend className="text-xs font-medium">Service categories</legend>
            <div className="flex flex-wrap gap-3">
              {categories.map((category) => (
                <label key={category} className="inline-flex items-center gap-1.5 text-xs capitalize">
                  <input
                    type="checkbox"
                    checked={serviceCategories.includes(category)}
                    onChange={(event) =>
                      setServiceCategories((current) =>
                        event.target.checked
                          ? [...current, category]
                          : current.filter((value) => value !== category),
                      )
                    }
                  />
                  {category}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="space-y-1 text-xs font-medium">
            Service areas <span className="font-normal text-muted-foreground">(comma separated)</span>
            <Input
              value={serviceAreas}
              onChange={(event) => setServiceAreas(event.target.value)}
              placeholder="Lekki, Ikeja"
            />
          </label>
          <label className="space-y-1 text-xs font-medium">
            Certifications <span className="font-normal text-muted-foreground">(comma separated)</span>
            <Input
              value={certifications}
              onChange={(event) => setCertifications(event.target.value)}
              placeholder="Electrical safety certificate"
            />
          </label>
          <label className="space-y-1 text-xs font-medium">
            Insurance expiry
            <Input
              type="date"
              value={insuranceExpiresAt}
              onChange={(event) => setInsuranceExpiresAt(event.target.value)}
            />
          </label>
          {error && (
            <p role="alert" className="text-sm text-rose-700 sm:col-span-2">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="outline" onClick={() => setShowForm(false)}>
              {copyText('common.cancel')}
            </Button>
            <Button type="submit" disabled={saving || !orgId} specular>
              {saving ? copyText('common.saving') : 'Add profile'}
            </Button>
          </div>
        </form>
      </Editor>
      <section className="mm-panel">
        <header className="mm-head">
          <h2>Contractor directory {query.data && <span className="mm-count">{query.data.length}</span>}</h2>
          {query.data?.length ? (
            <span className="text-xs text-muted-foreground">
              {query.data.filter((item) => item.active && item.verifiedAt).length} available for assignment
            </span>
          ) : null}
        </header>
        {query.isError ? (
          <div role="alert" className="mm-failure">
            {query.error.message}
            <Button size="sm" variant="outline" className="ml-3" onClick={() => query.refetch()}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              {copyText('common.retry')}
            </Button>
          </div>
        ) : query.isLoading ? (
          <div className="h-36 animate-pulse bg-muted" />
        ) : query.data?.length ? (
          <div className="mm-directory">
            {query.data.map((item) => (
              <article key={item.id}>
                <header className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="mm-icon">
                      <Building2 className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <h3>
                        {item.businessName}
                        {!item.active && ' · Inactive'}
                      </h3>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {item.contactName ?? 'Contact not recorded'}
                        {item.phone ? ` · ${item.phone}` : ''}
                      </p>
                    </div>
                  </div>
                  <span
                    className={cn(
                      'inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[10px] font-semibold',
                      item.verifiedAt
                        ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200'
                        : 'bg-amber-50 text-amber-900 dark:bg-amber-500/10 dark:text-amber-200',
                    )}
                  >
                    {item.verifiedAt ? (
                      <>
                        <BadgeCheck className="h-3 w-3" aria-hidden="true" />
                        {copyText('common.verified')}
                      </>
                    ) : (
                      'Pending verification'
                    )}
                  </span>
                </header>
                {item.email && (
                  <a
                    className="mt-2 block truncate text-xs text-primary hover:underline"
                    href={`mailto:${item.email}`}
                  >
                    {item.email}
                  </a>
                )}
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {item.serviceCategories.map((category) => (
                    <span
                      key={category}
                      className="rounded bg-zinc-100 px-2 py-1 text-[10px] capitalize dark:bg-zinc-800"
                    >
                      {category}
                    </span>
                  ))}
                  {item.serviceCategories.length === 0 && (
                    <span className="text-[10px] text-muted-foreground">{copyText('common.allCategories')}</span>
                  )}
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  Service areas: {item.serviceAreas.join(', ') || copyText('common.notRecorded')}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Certifications: {item.certifications.join(', ') || copyText('common.notRecorded')} · Insurance:{' '}
                  {item.insuranceExpiresAt
                    ? new Date(item.insuranceExpiresAt).toLocaleDateString(regionTag)
                    : copyText('common.notRecorded')}
                </p>
                <footer className="mt-4 flex flex-wrap justify-end gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
                  {item.canVerify && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={!!item.verifiedAt}
                      onClick={() => void update(item, { verified: true })}
                    >
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      {copyText('authentication.verify')}
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void update(item, { active: !item.active })}
                  >
                    {item.active ? 'Deactivate' : 'Reactivate'}
                  </Button>
                </footer>
              </article>
            ))}
          </div>
        ) : (
          <Empty
            icon={HardHat}
            title="No contractors yet"
            description="Add your first service provider, then verify their profile before assigning a repair."
          >
            <Button
              variant="outline"
              onClick={() => {
                setError('');
                setShowForm(true);
              }}
            >
              <Plus aria-hidden />
              Add contractor
            </Button>
          </Empty>
        )}
      </section>
    </MaintenanceSectionFrame>
  );
}
