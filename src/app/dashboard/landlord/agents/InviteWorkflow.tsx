'use client';

import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { Check, ChevronRight, Send } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { apiEndpoints } from '@/lib/api';
import {
  AGENT_ADDITIONAL_PERMISSIONS,
  AGENT_PERMISSION_PRESETS,
  AGENT_SCOPE_DEFINITIONS,
  agentPermissionLabel,
} from '@/lib/agent-permissions';
import { Facts, s } from '../_portfolio/Workspace';
import { count } from '../_portfolio/model';
import { Sheet, d } from '../_people/Directory';

export interface PropertyItem {
  id: string;
  title: string;
  address: string;
  area: string;
  state: string;
  listingIds?: string[];
  propertyIds?: string[];
}

type Role = 'Agent' | 'Property Manager' | 'Owner Co-Manager';
const permissionOptions = [
  ...AGENT_SCOPE_DEFINITIONS.map((scope) => [scope.id, scope.label, scope.description] as const),
  ...AGENT_ADDITIONAL_PERMISSIONS.map(
    (permission) => [permission.id, permission.label, permission.description] as const
  ),
] as const;
const rolePresets: Record<Role, string[]> = {
  Agent: [...AGENT_PERMISSION_PRESETS.Agent],
  'Property Manager': [...AGENT_PERMISSION_PRESETS['Property Manager']],
  'Owner Co-Manager': [...AGENT_PERMISSION_PRESETS['Owner Co-Manager']],
};

const steps = ['Contact', 'Permissions', 'Properties', 'Review'];
const roles: Role[] = ['Agent', 'Property Manager', 'Owner Co-Manager'];
const toggle = (list: string[], id: string) =>
  list.includes(id) ? list.filter((v) => v !== id) : [...list, id];

export function scopeIds(properties: PropertyItem[], selected: string[]) {
  const chosen = properties.filter((p) => selected.includes(p.id));
  return {
    listingIds: chosen.flatMap((p) => p.listingIds ?? []),
    propertyIds: chosen.flatMap((p) => p.propertyIds ?? []),
  };
}

export function PropertyChoices({
  properties,
  selected,
  onChange,
}: {
  properties: PropertyItem[];
  selected: string[];
  onChange: (ids: string[]) => void;
}) {
  const copyText = useTranslations();

  const [query, setQuery] = useState('');
  const matching = properties.filter((p) =>
    [p.title, p.address, p.area, p.state]
      .join(' ')
      .toLowerCase()
      .includes(query.trim().toLowerCase())
  );
  return (
    <div className={d.form}>
      <label>
        {copyText('navigation.searchProperties')}
        <input
          value={query}
          placeholder="Name or address"
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <div className={d.scroll}>
        <div className={d.options}>
          {matching.map((p) => (
            <label className={d.choice} key={p.id}>
              <input
                type="checkbox"
                checked={selected.includes(p.id)}
                onChange={() => onChange(toggle(selected, p.id))}
              />
              <span>
                <strong>{p.title}</strong>
                <small>{p.address}</small>
              </span>
            </label>
          ))}
        </div>
        {!matching.length && (
          <p className={s.copy}>
            {properties.length
              ? copyText('discovery.noPropertiesMatchYourSearch')
              : 'Add a property to assign it to an agent.'}
          </p>
        )}
      </div>
      <small>{count(selected.length, 'property', 'properties')} selected</small>
    </div>
  );
}

export default function InviteWorkflow({
  properties,
  onClose,
  onSent,
}: {
  properties: PropertyItem[];
  onClose: () => void;
  onSent: () => void;
}) {
  const copyText = useTranslations();

  const [step, setStep] = useState(0);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<Role>('Agent');
  const [permissions, setPermissions] = useState(rolePresets.Agent);
  const [scope, setScope] = useState<'all' | 'specific'>('all');
  const [selection, setSelection] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const custom =
    permissions.length !== rolePresets[role].length ||
    permissions.some((p) => !rolePresets[role].includes(p));
  function go(index: number) {
    setError('');
    setStep(index);
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (sending) return;
    if (step === 1 && !permissions.length) {
      setError('Choose at least one permission.');
      return;
    }
    if (step === 2 && scope === 'specific' && !selection.length) {
      setError('Choose at least one property.');
      return;
    }
    if (step < 3) {
      go(step + 1);
      return;
    }
    setSending(true);
    setError('');
    try {
      await apiEndpoints.agentInvites.create({
        email: email.trim(),
        permissions,
        scope,
        ...scopeIds(properties, scope === 'specific' ? selection : []),
      });
      toast({ title: 'Invitation sent to ' + email.trim() + '.' });
      onSent();
    } catch {
      setError('Could not send this invitation. Check the email address and try again.');
    } finally {
      setSending(false);
    }
  }
  return (
    <Sheet
      wide
      title="Invite an agent"
      description={
        [
          'Enter the email address that should receive this invitation.',
          'Choose a starting role and adjust what the agent can do.',
          'Choose which properties this agent can manage.',
          'Check the details before sending the invitation.',
        ][step]
      }
      onClose={onClose}
      busy={sending}
    >
      <nav className={d.steps} aria-label="Invitation steps">
        {steps.map((title, i) => (
          <button
            key={title}
            disabled={i > step || sending}
            aria-current={i === step ? 'step' : undefined}
            onClick={() => go(i)}
          >
            <span>{i < step ? <Check size={14} /> : i + 1}</span>
            {title}
          </button>
        ))}
      </nav>
      <form className={d.form} onSubmit={submit}>
        {step === 0 && (
          <>
            <label>
              Agent email
              <input
                type="email"
                required
                placeholder="agent@agency.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <div className={s.pair}>
              <label>
                Full name (optional)
                <input value={name} onChange={(e) => setName(e.target.value)} />
              </label>
              <label>
                Phone number (optional)
                <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
              </label>
            </div>
            <p className={d.note}>
              Name and phone appear only in your preview. The agent confirms their details when they
              register.
            </p>
          </>
        )}
        {step === 1 && (
          <>
            <div className={d.options}>
              {roles.map((value, i) => (
                <button
                  type="button"
                  key={value}
                  className={d.choice}
                  aria-pressed={role === value}
                  onClick={() => {
                    setRole(value);
                    setPermissions(rolePresets[value]);
                  }}
                >
                  <span>
                    <strong>{value === 'Agent' ? 'Commercial agent' : value}</strong>
                    <small>
                      {['Listings and viewings', 'Operations and reporting', 'Full team access'][i]}
                    </small>
                  </span>
                </button>
              ))}
            </div>
            <div className={s.inline}>
              <strong>{copyText('operations.permissions')}</strong>
              <small>{permissions.length} selected</small>
            </div>
            <div className={d.scroll}>
              <div className={d.options}>
                {permissionOptions.map(([id, title, detail]) => (
                  <label key={id} className={d.choice}>
                    <input
                      type="checkbox"
                      checked={permissions.includes(id)}
                      onChange={() => setPermissions(toggle(permissions, id))}
                    />
                    <span>
                      <strong>{title}</strong>
                      <small>{detail}</small>
                    </span>
                  </label>
                ))}
              </div>
            </div>
          </>
        )}
        {step === 2 && (
          <>
            <div className={d.options}>
              <button
                type="button"
                className={d.choice}
                aria-pressed={scope === 'all'}
                onClick={() => setScope('all')}
              >
                All current properties
              </button>
              <button
                type="button"
                className={d.choice}
                aria-pressed={scope === 'specific'}
                onClick={() => setScope('specific')}
              >
                {copyText('discovery.selectedProperties')}
              </button>
            </div>
            {scope === 'specific' ? (
              <PropertyChoices
                properties={properties}
                selected={selection}
                onChange={setSelection}
              />
            ) : (
              <p className={d.note}>
                This includes every property in your portfolio when the agent accepts.
              </p>
            )}
          </>
        )}
        {step === 3 && (
          <>
            <Facts
              items={[
                ['Agent email', email],
                ['Name', name || '—'],
                ['Phone', phone || '—'],
                [
                  'Access level',
                  custom ? 'Custom access' : role === 'Agent' ? 'Commercial agent' : role,
                ],
                [
                  'Properties',
                  scope === 'all'
                    ? 'All current properties'
                    : properties
                        .filter((p) => selection.includes(p.id))
                        .map((p) => p.title)
                        .join(', '),
                ],
              ]}
            />
            <div className={d.note}>
              <strong>{count(permissions.length, 'permission')}</strong>
              <p>{permissions.map(agentPermissionLabel).join(' · ')}</p>
            </div>
          </>
        )}
        {error && (
          <p role="alert" className={d.error}>
            {error}
          </p>
        )}
        <div className={d.end}>
          <button
            type="button"
            className={s.btn}
            disabled={sending}
            onClick={() => (step ? go(step - 1) : onClose())}
          >
            {step ? copyText('common.back') : copyText('common.cancel')}
          </button>
          <button type="submit" className={s.primary} disabled={sending}>
            {step < 3 ? (
              <>
                {copyText('common.continue')} <ChevronRight size={16} />
              </>
            ) : (
              <>
                <Send size={16} />
                {sending ? copyText('common.sending') : 'Send invitation'}
              </>
            )}
          </button>
        </div>
      </form>
    </Sheet>
  );
}
