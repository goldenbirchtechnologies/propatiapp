import { useEffect, useState } from 'react';
import { useActiveOrganization } from '@/contexts/ActiveOrganizationContext';

export function useFinanceData<T>(from: string, to: string, view: 'statement' | 'revenue') {
  const { organization, loading } = useActiveOrganization();
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState<{ key: string; data?: T; error?: string }>();
  const key = new URLSearchParams({ orgId: organization?.id ?? '', from, to, view }).toString();
  useEffect(() => {
    if (!organization || !from || !to || from > to) return;
    const controller = new AbortController();
    setResult(undefined);
    async function load() {
      try {
        const response = await fetch('/api/dashboard/estate-manager/financials?' + key, {
          cache: 'no-store',
          signal: controller.signal,
        });
        if (response.status === 403)
          throw new Error('You do not have permission to view these records.');
        if (!response.ok) throw new Error('Could not load financial records.');
        const data = await response.json();
        if (data.noOrg) throw new Error('Select an organization to view these records.');
        if (!controller.signal.aborted) setResult({ key, data });
      } catch (error) {
        if (!controller.signal.aborted)
          setResult({
            key,
            error: error instanceof Error ? error.message : 'Could not load financial records.',
          });
      }
    }
    load();
    return () => controller.abort();
  }, [organization, from, to, key, version]);
  const current = result?.key === key ? result : undefined;
  return {
    organization,
    data: current?.data,
    error: current?.error,
    loading: loading || !current,
    retry: () => setVersion((v) => v + 1),
  };
}
