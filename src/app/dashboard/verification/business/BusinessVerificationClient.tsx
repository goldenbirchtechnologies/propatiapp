'use client';

import { useEffect, useMemo, useState } from 'react';
import DojahWidgetClient from '@/components/verification/DojahWidgetClient';
import { Button } from '@/components/ui/button';

type Entity = {
  entityType: 'business_profile' | 'organisation' | 'legal_subject';
  entityId: string;
  name?: string | null;
  registrationNumber?: string | null;
  verified: boolean;
  verifiedAt?: string | null;
};

export default function BusinessVerificationClient() {
  const [entities, setEntities] = useState<Entity[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [result, setResult] = useState<{ status?: string; matchScore?: number | null; companyName?: string | null } | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selected = useMemo(() => entities.find((item) => item.entityId === selectedId), [entities, selectedId]);

  useEffect(() => {
    fetch('/api/verification/business')
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok || !body.success) throw new Error(body.error || 'Could not load businesses');
        setEntities(body.data.entities || []);
        if (body.data.entities?.[0]) {
          setSelectedId(body.data.entities[0].entityId);
          setRegistrationNumber(body.data.entities[0].registrationNumber || '');
          setCompanyName(body.data.entities[0].name || '');
        }
      })
      .catch((reason) => setError(reason instanceof Error ? reason.message : 'Could not load businesses'))
      .finally(() => setLoading(false));
  }, []);

  const chooseEntity = (entityId: string) => {
    const entity = entities.find((item) => item.entityId === entityId);
    setSelectedId(entityId);
    setRegistrationNumber(entity?.registrationNumber || '');
    setCompanyName(entity?.name || '');
    setResult(null);
  };

  const verify = async () => {
    if (!selected) return;
    setSubmitting(true);
    setError(null);
    try {
      const response = await fetch('/api/verification/business', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entityType: selected.entityType, entityId: selected.entityId, registrationNumber, companyName }),
      });
      const body = await response.json();
      if (!response.ok || !body.success) throw new Error(body.message || body.error || 'Business verification failed');
      setResult(body.data);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Business verification failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-border bg-card p-6">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">Company verification</p>
        <h1 className="mt-2 text-2xl font-semibold">Verify CAC details with Dojah</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Propati compares your registration number and business name with the registry response. The provider record is checked in memory; we keep only the result, match score, and an audit hash.
        </p>
        {loading ? <p className="mt-6 text-sm text-muted-foreground">Loading your business records…</p> : null}
        {!loading && entities.length === 0 ? <p className="mt-6 text-sm text-muted-foreground">No business record is linked to this account yet. Add the CAC/RC number in your business profile first.</p> : null}
        {entities.length > 0 ? (
          <div className="mt-6 space-y-4">
            <label className="block text-sm font-medium">Business record
              <select className="mt-2 block w-full rounded-lg border border-border bg-background px-3 py-2" value={selectedId} onChange={(event) => chooseEntity(event.target.value)}>
                {entities.map((entity) => <option key={`${entity.entityType}-${entity.entityId}`} value={entity.entityId}>{entity.name || entity.registrationNumber || entity.entityId}</option>)}
              </select>
            </label>
            <div className="grid gap-4 md:grid-cols-2">
              <label className="block text-sm font-medium">CAC / RC number
                <input className="mt-2 block w-full rounded-lg border border-border bg-background px-3 py-2" value={registrationNumber} onChange={(event) => setRegistrationNumber(event.target.value)} />
              </label>
              <label className="block text-sm font-medium">Registered business name
                <input className="mt-2 block w-full rounded-lg border border-border bg-background px-3 py-2" value={companyName} onChange={(event) => setCompanyName(event.target.value)} />
              </label>
            </div>
            <Button type="button" onClick={verify} disabled={submitting || !registrationNumber}>{submitting ? 'Checking registry…' : 'Verify business'}</Button>
          </div>
        ) : null}
        {result ? <p className="mt-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm">Result: {result.status?.replace('_', ' ')}{result.matchScore != null ? ` · ${result.matchScore}% match` : ''}{result.companyName ? ` · ${result.companyName}` : ''}</p> : null}
        {error ? <p className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-700 dark:text-red-300">{error}</p> : null}
      </div>

      <div className="rounded-2xl border border-border bg-card p-6">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">Tax credential</p>
        <h2 className="mt-2 text-xl font-semibold">Verify TIN through Dojah</h2>
        <p className="mt-2 text-sm text-muted-foreground">Use the provider flow when stamp-duty assessment or a payment rail requires TIN. Propati does not ask you to type the number into a profile form.</p>
        <div className="mt-5"><DojahWidgetClient metadata={{ purpose: 'tax' }} triggerLabel="Verify tax identity" /></div>
      </div>
    </div>
  );
}
