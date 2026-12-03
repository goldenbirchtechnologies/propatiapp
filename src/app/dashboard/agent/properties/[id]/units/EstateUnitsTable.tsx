'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Home, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { EmptyState } from '@/components/ui/empty-state';
import { cn } from '@/lib/utils';
import { formatNaira, type WorkspaceUnit } from '@/lib/agent-workspace';

const ALL = 'all';

function occupancyTone(unit: WorkspaceUnit) {
  return unit.occupancy === 'OCCUPIED'
    ? 'bg-emerald-500/10 text-emerald-700 border-emerald-500/30 dark:text-emerald-300'
    : 'bg-blue-500/10 text-blue-700 border-blue-500/30 dark:text-blue-300';
}

function listingTone(unit: WorkspaceUnit) {
  if (unit.isListed) return 'bg-emerald-500/10 text-emerald-700 border-emerald-500/30 dark:text-emerald-300';
  if (unit.listingStatus) return 'bg-amber-500/10 text-amber-700 border-amber-500/30 dark:text-amber-300';
  return 'bg-zinc-100 text-zinc-600 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700';
}

export default function EstateUnitsTable({ estateId, units }: { estateId: string; units: WorkspaceUnit[] }) {
  const [query, setQuery] = useState('');
  const [availability, setAvailability] = useState(ALL);
  const [listing, setListing] = useState(ALL);
  const [access, setAccess] = useState(ALL);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return units.filter((unit) => {
      if (needle && ![unit.ref, unit.name, unit.type].filter(Boolean).join(' ').toLowerCase().includes(needle)) return false;
      if (availability !== ALL && unit.occupancy.toLowerCase() !== availability) return false;
      if (listing === 'listed' && !unit.isListed) return false;
      if (listing === 'unlisted' && unit.isListed) return false;
      if (access === 'managed' && !unit.managed) return false;
      if (access === 'restricted' && unit.managed) return false;
      return true;
    });
  }, [units, query, availability, listing, access]);

  const clear = () => { setQuery(''); setAvailability(ALL); setListing(ALL); setAccess(ALL); };
  const hasFilters = Boolean(query) || availability !== ALL || listing !== ALL || access !== ALL;

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 rounded-xl border border-zinc-200 bg-white p-3 dark:border-[#27272a] dark:bg-[#121214] sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search units by reference, name or type..." className="h-9 pl-9" />
        </div>
        <select value={availability} onChange={(event) => setAvailability(event.target.value)} className="h-9 rounded-lg border border-zinc-200 bg-white px-2.5 text-sm dark:border-[#27272a] dark:bg-[#121214] dark:text-zinc-200">
          <option value={ALL}>Availability: All</option>
          <option value="vacant">Vacant</option>
          <option value="occupied">Occupied</option>
        </select>
        <select value={listing} onChange={(event) => setListing(event.target.value)} className="h-9 rounded-lg border border-zinc-200 bg-white px-2.5 text-sm dark:border-[#27272a] dark:bg-[#121214] dark:text-zinc-200">
          <option value={ALL}>Listing: All</option>
          <option value="listed">Listed</option>
          <option value="unlisted">Unlisted</option>
        </select>
        <select value={access} onChange={(event) => setAccess(event.target.value)} className="h-9 rounded-lg border border-zinc-200 bg-white px-2.5 text-sm dark:border-[#27272a] dark:bg-[#121214] dark:text-zinc-200">
          <option value={ALL}>Access: All</option>
          <option value="managed">Manageable</option>
          <option value="restricted">Restricted</option>
        </select>
        {hasFilters && <Button variant="ghost" size="sm" onClick={clear}>Clear</Button>}
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon={Home} variant="bordered" title="No units match" description="Adjust the filters to see the units registered on this estate." action={<Button variant="outline" size="sm" onClick={clear}>Clear filters</Button>} />
      ) : (
        <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-[#27272a] dark:bg-[#121214]">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-sm">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50 text-left text-[11px] uppercase tracking-wide text-zinc-500 dark:border-[#27272a] dark:bg-zinc-900/50">
                  <th className="px-4 py-3 font-medium">Unit</th>
                  <th className="px-4 py-3 font-medium">Type</th>
                  <th className="px-4 py-3 font-medium">Floor</th>
                  <th className="px-4 py-3 font-medium">Rent</th>
                  <th className="px-4 py-3 font-medium">Occupancy</th>
                  <th className="px-4 py-3 font-medium">Listing</th>
                  <th className="px-4 py-3 font-medium">Access</th>
                  <th className="px-4 py-3 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((unit) => (
                  <tr key={unit.id} className="border-b border-zinc-100 last:border-0 dark:border-zinc-800/60">
                    <td className="px-4 py-3">
                      <p className="font-medium text-zinc-900 dark:text-zinc-100">{unit.ref}</p>
                      <p className="text-xs text-zinc-500">{unit.name}</p>
                    </td>
                    <td className="px-4 py-3 text-zinc-600 dark:text-zinc-300">{unit.type.replaceAll('_', ' ')}</td>
                    <td className="px-4 py-3 text-zinc-600 dark:text-zinc-300">{unit.floor ?? '—'}</td>
                    <td className="px-4 py-3 text-zinc-600 dark:text-zinc-300">{formatNaira(unit.rent)}{unit.pricePeriod ? <span className="text-xs text-zinc-400"> /{unit.pricePeriod}</span> : null}</td>
                    <td className="px-4 py-3">
                      <span className={cn('inline-flex h-5 items-center rounded-full border px-2 text-[11px] font-medium capitalize', occupancyTone(unit))}>{unit.occupancy.toLowerCase()}</span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={cn('inline-flex h-5 items-center rounded-full border px-2 text-[11px] font-medium capitalize', listingTone(unit))}>
                        {unit.isListed ? 'listed' : unit.listingStatus?.replaceAll('_', ' ') ?? 'not listed'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={cn('text-xs font-medium', unit.managed ? 'text-zinc-600 dark:text-zinc-300' : 'text-amber-700 dark:text-amber-300')}>
                        {unit.managed ? 'Manageable' : 'Restricted'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link href={`/dashboard/agent/properties/${estateId}/units/${unit.id}/overview`} className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-300">
                        Open unit <ArrowUpRight className="h-3.5 w-3.5" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
