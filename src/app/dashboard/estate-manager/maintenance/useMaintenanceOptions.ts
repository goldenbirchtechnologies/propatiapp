import { useQuery } from '@tanstack/react-query';

type MaintenanceOptions = {
  properties: { id: string; orgId: string; title: string; area: string | null }[];
  organisations: { id: string; name: string }[];
};

export function useMaintenanceOptions(enabled = true) {
  return useQuery({
    queryKey: ['maintenance-create-options'],
    enabled,
    queryFn: async (): Promise<MaintenanceOptions> => {
      const response = await fetch('/api/maintenance/options', { cache: 'no-store' });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || 'Maintenance options could not be loaded');
      return json.data;
    },
  });
}
