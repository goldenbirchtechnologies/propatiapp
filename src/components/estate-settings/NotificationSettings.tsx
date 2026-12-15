'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Feedback, LoadState, request, Section } from './shared';

type EventKey =
  | 'maintenance'
  | 'rent_due'
  | 'payment'
  | 'message'
  | 'agreement'
  | 'screening'
  | 'verification'
  | 'system';
type Channel = 'email' | 'sms' | 'whatsapp' | 'inapp';
interface Preferences {
  email: boolean;
  sms: boolean;
  whatsapp: boolean;
  inapp: boolean;
  types: Record<EventKey, boolean>;
}
const defaults: Preferences = {
  email: true,
  sms: true,
  whatsapp: false,
  inapp: true,
  types: {
    maintenance: true,
    rent_due: true,
    payment: true,
    message: true,
    agreement: true,
    screening: true,
    verification: true,
    system: true,
  },
};
const groups: { title: string; events: { key: EventKey; label: string; description: string }[] }[] =
  [
    {
      title: 'Property operations',
      events: [
        {
          key: 'maintenance',
          label: 'Maintenance',
          description: 'Maintenance requests and ticket updates.',
        },
      ],
    },
    {
      title: 'Financial notifications',
      events: [
        {
          key: 'rent_due',
          label: 'Rent due reminders',
          description: 'Upcoming and outstanding rent reminders.',
        },
        {
          key: 'payment',
          label: 'Payments',
          description: 'Payment confirmations and transaction updates.',
        },
      ],
    },
    {
      title: 'Tenant management',
      events: [
        { key: 'message', label: 'Messages', description: 'New messages and conversations.' },
        {
          key: 'agreement',
          label: 'Tenancy agreements',
          description: 'Agreement and signing updates.',
        },
        {
          key: 'screening',
          label: 'Tenant screening',
          description: 'Screening progress and results.',
        },
      ],
    },
    {
      title: 'Account updates',
      events: [
        {
          key: 'verification',
          label: 'Verification updates',
          description: 'Changes to verification requests.',
        },
        {
          key: 'system',
          label: 'System notifications',
          description: 'General account and platform updates.',
        },
      ],
    },
  ];

export default function NotificationSettings({
  email,
  phone,
  phoneVerified,
  onDirtyChange,
}: {
  email: string;
  phone: string | null;
  phoneVerified: boolean;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const copyText = useTranslations();

  const cache = useQueryClient();
  const query = useQuery({
    queryKey: ['estate-settings', 'notifications'],
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const { data } = await request<{ data: Partial<Preferences> }>(
        '/api/users/notification-preferences'
      );
      return { ...defaults, ...data, types: { ...defaults.types, ...data.types } };
    },
  });
  const [draft, setDraft] = useState<Preferences | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (query.data) setDraft(query.data);
  }, [query.data]);
  const dirty = !!draft && JSON.stringify(draft) !== JSON.stringify(query.data);
  useEffect(() => {
    onDirtyChange(dirty);
    return () => onDirtyChange(false);
  }, [dirty, onDirtyChange]);
  const save = async () => {
    setSaving(true);
    setFeedback('');
    setFailed(false);
    try {
      const result = await request<{ data: Preferences }>('/api/users/notification-preferences', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft),
      });
      cache.setQueryData(['estate-settings', 'notifications'], result.data);
      setFeedback('Notification preferences saved.');
    } catch (error) {
      setFailed(true);
      setFeedback(error instanceof Error ? error.message : 'Could not save preferences.');
    } finally {
      setSaving(false);
    }
  };
  if (query.isPending || query.error || !draft)
    return <LoadState loading={query.isPending} error={query.error} retry={query.refetch} />;
  const channels: { key: Channel; label: string; detail: string; unavailable?: boolean }[] = [
    {
      key: 'email',
      label: 'Email',
      detail: email ? `Connected: ${email}` : 'Add an email in account settings.',
      unavailable: !email,
    },
    {
      key: 'sms',
      label: 'SMS',
      detail: phone
        ? `${phone} · ${phoneVerified ? 'Phone verified' : 'Phone not verified'}. Delivery depends on provider availability.`
        : 'Add a phone number in Personal Details.',
      unavailable: !phone,
    },
    {
      key: 'whatsapp',
      label: 'WhatsApp',
      detail: phone
        ? `Uses ${phone}. WhatsApp connection status is not available.`
        : 'Add a phone number in Personal Details.',
      unavailable: !phone,
    },
    { key: 'inapp', label: 'In-app', detail: 'Connected to your workspace notification inbox.' },
  ];
  return (
    <Section
      title={copyText('navigation.notifications')}
      description="Choose delivery channels, then the events you want to hear about. Enabled events use your available channels."
    >
      <fieldset disabled={saving} className="space-y-8">
        <div>
          <h3 className="text-sm font-semibold">Delivery channels</h3>
          <div className="mt-2 divide-y divide-border">
            {channels.map((channel) => (
              <div key={channel.key} className="flex items-center justify-between gap-5 py-4">
                <div className="min-w-0">
                  <label htmlFor={`channel-${channel.key}`} className="text-sm font-medium">
                    {channel.label}
                  </label>
                  <p className="mt-1 break-words text-xs leading-5 text-muted-foreground">
                    {channel.detail}
                  </p>
                </div>
                <Switch
                  id={`channel-${channel.key}`}
                  checked={draft[channel.key]}
                  disabled={saving || channel.unavailable}
                  onCheckedChange={(checked) => {
                    setFeedback('');
                    setDraft({ ...draft, [channel.key]: checked });
                  }}
                />
              </div>
            ))}
          </div>
        </div>
        {groups.map((group) => (
          <div key={group.title}>
            <h3 className="text-sm font-semibold">{group.title}</h3>
            <div className="mt-2 divide-y divide-border">
              {group.events.map((event) => (
                <div key={event.key} className="flex items-center justify-between gap-5 py-4">
                  <div>
                    <label htmlFor={`event-${event.key}`} className="text-sm font-medium">
                      {event.label}
                    </label>
                    <p className="mt-1 text-xs leading-5 text-muted-foreground">
                      {event.description}
                    </p>
                  </div>
                  <Switch
                    id={`event-${event.key}`}
                    checked={draft.types[event.key]}
                    disabled={saving}
                    onCheckedChange={(checked) => {
                      setFeedback('');
                      setDraft({ ...draft, types: { ...draft.types, [event.key]: checked } });
                    }}
                  />
                </div>
              ))}
            </div>
          </div>
        ))}
      </fieldset>
      <p className="mt-5 rounded-lg bg-muted p-3 text-xs leading-5 text-muted-foreground">
        Report schedules, quiet hours, and separate inspection or tenant onboarding preferences are
        not currently available. Authentication and recovery messages are managed by your sign-in
        provider.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
        <Feedback
          message={feedback || (dirty ? 'You have unsaved preferences.' : '')}
          error={failed}
        />
        <Button disabled={!dirty || saving} onClick={save}>
          {saving ? copyText('common.saving') : 'Save preferences'}
        </Button>
      </div>
    </Section>
  );
}
