'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useActiveOrganization } from '@/contexts/ActiveOrganizationContext';
import { ArrowLeft, Building2, ChevronRight, Users, BadgeCheck, CreditCard, Save } from 'lucide-react';
import { WorkspaceHeading } from '../EstateWorkspace';
import {
  Feedback,
  Field,
  inputClass,
  LoadState,
  request,
  ROOT,
  Status,
  useSettingsOrganization,
  useUnsavedChanges,
} from '@/components/estate-settings/shared';

export default function OrganizationSettingsPage() {
  const copyText = useTranslations();

  const query = useSettingsOrganization();
  const cache = useQueryClient();
  const { organizations, setOrganization } = useActiveOrganization();
  const choices = Array.from(new Map(organizations.map((item) => [item.id, item])).values());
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
      setDraft({
        name: result.data.name,
        billingEmail: result.data.billingEmail || '',
        address: result.data.address || '',
        cacNumber: result.data.cacNumber || '',
      });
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
    <div className="em-work">
      <WorkspaceHeading
        title="Organization settings"
        description="Manage the business details and billing contact your team shares."
      >
        <Link className="ew-button" href={`${ROOT}/profile#organization`}>
          <ArrowLeft size={16} />
          Back to profile
        </Link>
      </WorkspaceHeading>
      {choices.length > 1 && (
        <Field htmlFor="settings-org" label={copyText('navigation.organization')}>
          <select
            id="settings-org"
            className={`${inputClass} max-w-md`}
            value={query.selected?.id || ''}
            disabled={saving}
            onChange={(event) => {
              if (dirty && !window.confirm('Discard unsaved changes and switch organization?')) return;
              const next = choices.find((item) => item.id === event.target.value);
              if (next) {
                setOrganization(next);
                setFeedback('');
                setFailed(false);
              }
            }}
          >
            {choices.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </Field>
      )}
      <LoadState loading={query.isFetching && !org} error={query.error} retry={query.refetch} />
      {!query.selected && (
        <section className="ew-panel ew-pad space-y-4">
          <h2>Link your organization</h2>
          <p>Create an organization to manage its business details and team.</p>
          <Link className="ew-button ew-primary" href={`${ROOT}/organizations/new`}>
            {copyText('workspace.createOrganization')}
          </Link>
        </section>
      )}
      {org && (
        <div className="ew-split">
          <section className="ew-panel">
            <header className="ew-section-head">
              <h2>Business details</h2>
              {!canEdit && !profile.isPending && <span className="ew-tag">Read only</span>}
            </header>
            <form onSubmit={save}>
              <fieldset disabled={!canEdit || saving} className="ew-fields ew-pad">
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
                <Field htmlFor="org-cac" label={copyText('workspace.cacRegistrationNumber')}>
                  <input
                    id="org-cac"
                    placeholder="Registration number"
                    maxLength={100}
                    className={inputClass}
                    value={draft.cacNumber}
                    onChange={(e) => setDraft({ ...draft, cacNumber: e.target.value })}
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
                <Field htmlFor="org-address" label="Office address">
                  <textarea
                    id="org-address"
                    placeholder="Street, city and state"
                    autoComplete="street-address"
                    rows={2}
                    className={inputClass}
                    value={draft.address}
                    onChange={(e) => setDraft({ ...draft, address: e.target.value })}
                  />
                </Field>
              </fieldset>
              <p className="ew-note">
                {canEdit
                  ? 'Saving changes does not submit a verification request.'
                  : 'Only an organization owner or manager can edit these details.'}
              </p>
              <div className="ew-section-head border-t">
                <Feedback
                  message={dirty && !failed ? 'You have unsaved changes.' : feedback}
                  error={failed}
                />
                {canEdit && (
                  <div className="em-actions">
                    {dirty && (
                      <button
                        className="ew-button"
                        type="button"
                        disabled={saving}
                        onClick={() => {
                          setDraft(saved);
                          setFeedback('');
                          setFailed(false);
                        }}
                      >
                        Discard
                      </button>
                    )}
                    <button
                      className="ew-button ew-primary"
                      type="submit"
                      disabled={!dirty || !!nameError || !!emailError || saving}
                    >
                      <Save size={16} />
                      {saving ? copyText('common.saving') : 'Save changes'}
                    </button>
                  </div>
                )}
              </div>
            </form>
          </section>
          <aside className="ew-panel">
            <div className="ew-identity">
              <Building2 size={24} />
              <h2>{org.name}</h2>
              <Status value={org.verified ? 'verified' : 'Not verified'} />
            </div>
            <Link className="ew-row" href={`${ROOT}/invite-property-manager`}>
              <Users size={18} />
              <span>Invite a team member</span>
              <ChevronRight size={16} />
            </Link>
            <Link className="ew-row" href={`${ROOT}/verification`}>
              <BadgeCheck size={18} />
              <span>View verification</span>
              <ChevronRight size={16} />
            </Link>
            <Link className="ew-row" href={`${ROOT}/subscription`}>
              <CreditCard size={18} />
              <span>{copyText('sections.subscription')}</span>
              <ChevronRight size={16} />
            </Link>
          </aside>
        </div>
      )}
    </div>
  );
}
