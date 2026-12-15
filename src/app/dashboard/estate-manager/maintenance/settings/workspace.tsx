'use client';

import { useTranslations, useLocale } from 'next-intl';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Check, Settings2, History, LockKeyhole, ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import MaintenanceSectionFrame, { Empty } from '../MaintenanceSectionFrame';

type Setting = {
  id: string;
  name: string;
  maintenanceApprovalThreshold: string | number;
  canManageSettings: boolean;
};

export default function MaintenanceSettingsWorkspace() {
  const copyText = useTranslations();
  const regionTag = useLocale() + '-NG';

  const qc = useQueryClient();
  const { toast } = useToast();
  const [values, setValues] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState<string | null>(null);
  const query = useQuery({
    queryKey: ['maintenance-settings'],
    queryFn: async () => {
      const response = await fetch('/api/maintenance/settings', { cache: 'no-store' });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || 'Settings could not be loaded');
      return json.data as Setting[];
    },
  });
  const records = query.data ?? [];
  const save = async (setting: Setting) => {
    setSaving(setting.id);
    try {
      const response = await fetch('/api/maintenance/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orgId: setting.id, maintenanceApprovalThreshold: Number(values[setting.id]) }),
      });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || 'Please try again');
      await qc.invalidateQueries({ queryKey: ['maintenance-settings'] });
      await qc.invalidateQueries({ queryKey: ['maintenance-create-options'] });
      toast({ title: 'Approval limit updated' });
    } catch (error) {
      toast({
        title: 'Approval limit not saved',
        description: error instanceof Error ? error.message : 'Please try again',
        variant: 'destructive',
      });
    } finally {
      setSaving(null);
    }
  };

  return (
    <MaintenanceSectionFrame
      title="Maintenance settings"
      description="Set the repair estimate that triggers landlord approval for each organisation."
    >
      {query.isError ? (
        <div role="alert" className="mm-failure">
          {query.error.message}
          <Button variant="outline" onClick={() => query.refetch()}>
            {copyText('common.retry')}
          </Button>
        </div>
      ) : query.isLoading ? (
        <div className="h-32 animate-pulse rounded-lg bg-muted" />
      ) : records.length ? (
        <div className="mm-split">
          <section className="mm-panel">
            <header className="mm-head">
              <h2>Approval limits</h2>
            </header>
            {records.map((setting) => {
              const value = values[setting.id] ?? String(setting.maintenanceApprovalThreshold);
              const changed = Number(value) !== Number(setting.maintenanceApprovalThreshold);
              return (
                <form
                  key={setting.id}
                  className="mm-limit"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void save(setting);
                  }}
                >
                  <div className="mm-row">
                    <span className="mm-icon">
                      <Building2 size={19} aria-hidden />
                    </span>
                    <div>
                      <h3>{setting.name}</h3>
                      <p>
                        Current limit · ₦
                        {Number(setting.maintenanceApprovalThreshold).toLocaleString(regionTag)}
                      </p>
                    </div>
                  </div>
                  {setting.canManageSettings ? (
                    <div className="mm-row">
                      <label>
                        Approval limit (₦)
                        <Input
                          type="number"
                          inputMode="decimal"
                          required
                          min="0"
                          max="1000000000"
                          step="0.01"
                          disabled={saving === setting.id}
                          value={value}
                          onChange={(event) =>
                            setValues((current) => ({ ...current, [setting.id]: event.target.value }))
                          }
                        />
                      </label>
                      <Button type="submit" disabled={!!saving || !value || !changed}>
                        {saving === setting.id ? (
                          copyText('common.saving')
                        ) : (
                          <>
                            <Check aria-hidden />
                            Save limit
                          </>
                        )}
                      </Button>
                    </div>
                  ) : (
                    <p className="flex items-center gap-2">
                      <LockKeyhole size={15} aria-hidden />
                      Only the organisation owner can change this limit.
                    </p>
                  )}
                </form>
              );
            })}
          </section>
          <aside className="mm-guide">
            <h2>
              <History size={19} aria-hidden />
              How approval works
            </h2>
            <p>
              Estimates above the limit go to the landlord for approval. With a ₦0 limit, every positive
              estimate requires approval unless emergency authorisation applies.
            </p>
            <p>Each work order keeps a history of approvals and emergency authorisations.</p>
            <Link
              className="mm-link"
              href="/dashboard/estate-manager/maintenance/work-orders?status=awaiting_approval"
            >
              Review pending orders <ArrowRight size={15} aria-hidden />
            </Link>
          </aside>
        </div>
      ) : (
        <section className="mm-panel">
          <Empty
            icon={Settings2}
            title="No approval limits available"
            description="Your account has no organisations with maintenance settings."
          />
        </section>
      )}
    </MaintenanceSectionFrame>
  );
}
