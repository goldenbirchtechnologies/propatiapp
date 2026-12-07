'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useActiveOrganization } from '@/contexts/ActiveOrganizationContext';
import { Button } from '@/components/ui/button';
import {
  Feedback,
  Field,
  inputClass,
  LoadState,
  request,
  ROOT,
  Section,
  SettingsPage,
  Status,
  useSettingsOrganization,
  useUnsavedChanges,
} from '@/components/estate-settings/shared';

export default function OrganizationSettingsPage() {
  const query = useSettingsOrganization();
  const cache = useQueryClient();
  const { organizations, setOrganization } = useActiveOrganization();
  const profile = useQuery({
    queryKey: ['estate-settings', 'profile'],
    queryFn: async () => (await request<{ data: { id: string } }>('/api/users/me/profile')).data,
  });
  const [draft, setDraft] = useState({ name: '', billingEmail: '', address: '', cacNumber: '' });
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [failed, setFailed] = useState(false);
  const org = query.data;
  const saved = {
    name: org?.name || '',
    billingEmail: org?.billingEmail || '',
    address: org?.address || '',
    cacNumber: org?.cacNumber || '',
  };
  useEffect(() => {
    if (org)
      setDraft({
        name: org.name,
        billingEmail: org.billingEmail || '',
        address: org.address || '',
        cacNumber: org.cacNumber || '',
      });
  }, [org]);
  const dirty = !!org && JSON.stringify(draft) !== JSON.stringify(saved);
  const canEdit = !!org && (org.ownerId === profile.data?.id || org.userRole === 'manager');
  const nameError =
    draft.name.trim().length < 2 ? 'Enter an organization name with at least 2 characters.' : '';
  const emailError =
    draft.billingEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.billingEmail)
      ? 'Enter a valid billing email.'
      : '';
  useUnsavedChanges(dirty);
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!org || !canEdit || !dirty || nameError || emailError) return;
    setSaving(true);
    setFailed(false);
    setFeedback('');
    try {
      const result = await request<{ data: typeof org }>(`/api/orgs/${org.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...draft,
          name: draft.name.trim(),
          billingEmail: draft.billingEmail.trim() || null,
        }),
      });
      cache.setQueryData(['estate-settings', 'organization', org.id], { ...org, ...result.data });
      setDraft({ name: result.data.name, billingEmail: result.data.billingEmail || '', address: result.data.address || '', cacNumber: result.data.cacNumber || '' });
      if (query.selected) setOrganization({ ...query.selected, name: draft.name.trim() });
      setFeedback('Organization details saved.');
    } catch (error) {
      setFailed(true);
      setFeedback(error instanceof Error ? error.message : 'Could not save organization details.');
    } finally {
      setSaving(false);
    }
  };
  return (
    <SettingsPage
      title="Organization Settings"
      description="Manage the shared details of your estate management organization."
      action={
        <Button asChild variant="outline">
          <Link href={`${ROOT}/profile#organization`}>Back to profile</Link>
        </Button>
      }
    >
      {organizations.length > 1 && (
        <Field htmlFor="settings-org" label="Organization">
          <select
            id="settings-org"
            className={`${inputClass} max-w-md`}
            value={query.selected?.id || ''}
            onChange={(e) => {
              if (dirty && !window.confirm('Discard unsaved changes and switch organization?'))
                return;
              const next = organizations.find((item) => item.id === e.target.value);
              if (next) {
                setOrganization(next);
                setFeedback('');
              }
            }}
          >
            {Array.from(new Map(organizations.map((item) => [item.id, item])).values()).map(
              (item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              )
            )}
          </select>
        </Field>
      )}
      <LoadState loading={query.isFetching && !org} error={query.error} retry={query.refetch} />
      {!query.selected && (
        <Section title="Link your organization">
          <p className="text-sm text-muted-foreground">
            Create an organization to manage its business details and team.
          </p>
          <Button asChild className="mt-4">
            <Link href={`${ROOT}/organizations/new`}>Create organization</Link>
          </Button>
        </Section>
      )}
      {org && (
        <Section
          title="Business details"
          description={
            canEdit
              ? 'These details are shared with your organization. Changes save to the selected organization.'
              : 'Only an organization owner or manager can edit these details.'
          }
        >
          <div className="mb-6">
            <Status value={org.verified ? 'verified' : 'Not verified'} />
          </div>
          <form onSubmit={save} className="space-y-6">
            <fieldset disabled={!canEdit || saving} className="grid gap-5 sm:grid-cols-2">
              <Field htmlFor="org-name" label="Organization name *" error={nameError}>
                <input
                  id="org-name"
                  required
                  maxLength={100}
                  className={inputClass}
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                />
              </Field>
              <Field htmlFor="org-billing-email" label="Billing email" error={emailError}>
                <input
                  id="org-billing-email"
                  type="email"
                  className={inputClass}
                  value={draft.billingEmail}
                  onChange={(e) => setDraft({ ...draft, billingEmail: e.target.value })}
                />
              </Field>
              <Field htmlFor="org-cac" label="CAC registration number">
                <input
                  id="org-cac"
                  maxLength={100}
                  className={inputClass}
                  value={draft.cacNumber}
                  onChange={(e) => setDraft({ ...draft, cacNumber: e.target.value })}
                />
              </Field>
              <Field htmlFor="org-address" label="Business address / office location">
                <textarea
                  id="org-address"
                  autoComplete="street-address"
                  rows={3}
                  className={inputClass}
                  value={draft.address}
                  onChange={(e) => setDraft({ ...draft, address: e.target.value })}
                />
              </Field>
            </fieldset>
            <p className="text-xs leading-5 text-muted-foreground">
              Separate legal names, trading names, and organization types are not currently
              recorded. Updating these details does not submit a verification request.
            </p>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
              <Feedback
                message={feedback || (dirty ? 'You have unsaved changes.' : '')}
                error={failed}
              />
              {canEdit && (
                <Button type="submit" disabled={!dirty || !!nameError || !!emailError || saving}>
                  {saving ? 'Saving…' : 'Save organization details'}
                </Button>
              )}
            </div>
          </form>
        </Section>
      )}
      {org && (
        <Section
          title="Team and verification"
          description="Organization access is separate from your personal sign-in security."
        >
          <div className="flex flex-wrap gap-3">
            <Button asChild variant="outline">
              <Link href={`${ROOT}/invite-property-manager`}>Manage team access</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={`${ROOT}/verification`}>View verification</Link>
            </Button>
          </div>
        </Section>
      )}
    </SettingsPage>
  );
}
