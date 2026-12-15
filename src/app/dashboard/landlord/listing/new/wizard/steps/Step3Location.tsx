'use client';

import { useTranslations } from 'next-intl';
import { useState, useMemo } from 'react';
import dynamic from 'next/dynamic';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Search, Navigation, MapPin } from 'lucide-react';
import type { Location } from '../types';

// Leaflet references `window` at module-evaluation time. Importing it from this
// module made the whole wizard page throw "window is not defined" during server
// rendering, so the map is loaded client-side only.
const Step3Map = dynamic(() => import('./Step3Map'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-zinc-100 dark:bg-white/[0.04]">
      <span className="text-xs text-zinc-500">Loading map…</span>
    </div>
  ),
});

const DEFAULT_CENTER: [number, number] = [6.5244, 3.3792];
const DEFAULT_ZOOM = 13;

async function geocode(query: string): Promise<{ lat: number; lng: number; display_name: string } | null> {
  if (!query.trim()) return null;
  const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=1`;
  const res = await fetch(url, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) return null;
  const data = (await res.json()) as Array<{ lat: string; lon: string; display_name: string }>;
  if (!data[0]) return null;
  return { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon), display_name: data[0].display_name };
}

export interface Step3Props {
  value?: Partial<Location>;
  onChange: (value: Partial<Location>) => void;
}

export default function Step3Location({ value, onChange }: Step3Props) {
  const copyText = useTranslations();

  const [address, setAddress] = useState(value?.formatted_address ?? '');
  const [lat, setLat] = useState(value?.coordinates?.lat?.toString() ?? '');
  const [lng, setLng] = useState(value?.coordinates?.lng?.toString() ?? '');
  const [precise, setPrecise] = useState(value?.show_precise_location ?? true);
  const [search, setSearch] = useState('');
  const [searching, setSearching] = useState(false);

  const latNum = useMemo(() => (lat ? parseFloat(lat) : NaN), [lat]);
  const lngNum = useMemo(() => (lng ? parseFloat(lng) : NaN), [lng]);

  const sync = (patch: Partial<Location>) => {
    onChange({ ...value, ...patch });
  };

  const handlePick = (pickedLat: number, pickedLng: number) => {
    setLat(String(pickedLat));
    setLng(String(pickedLng));
    sync({ coordinates: { lat: pickedLat, lng: pickedLng } as Location['coordinates'] });
  };

  const handleSearch = async () => {
    setSearching(true);
    try {
      const result = await geocode(search);
      if (!result) return;
      setLat(String(result.lat));
      setLng(String(result.lng));
      setAddress(result.display_name);
      sync({
        formatted_address: result.display_name,
        coordinates: { lat: result.lat, lng: result.lng } as Location['coordinates'],
      });
    } finally {
      setSearching(false);
    }
  };

  const center: [number, number] = Number.isFinite(latNum) && Number.isFinite(lngNum)
    ? [latNum, lngNum]
    : DEFAULT_CENTER;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <span className="text-xs font-bold text-primary dark:text-[#4edea3]">Step 03 / Location</span>
        <h2 className="text-2xl font-bold text-zinc-900 dark:text-white">Capacity Matrix & Lagos GIS Coordinates / Location</h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">Add the property address and map location.</p>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-white/[0.08] rounded-xl overflow-hidden">
          <div className="relative h-80">
            <Step3Map center={center} zoom={DEFAULT_ZOOM} onPick={handlePick} />
          </div>
          <div className="p-4 space-y-4 border-t border-zinc-200 dark:border-white/[0.08]">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-zinc-600 dark:text-zinc-400" />
                <Input value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleSearch()} placeholder="Search address in Lagos..." className="pl-9" />
              </div>
              <Button onClick={handleSearch} disabled={searching} className="bg-primary hover:bg-[var(--sovereign-hover)] text-white">
                {searching ? 'Searching...' : copyText('navigation.search')}
              </Button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label htmlFor="address" className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Formatted address</Label>
                <Input id="address" value={address} onChange={(e) => { setAddress(e.target.value); sync({ formatted_address: e.target.value }); }} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label htmlFor="lat" className="text-xs font-medium text-zinc-600 dark:text-zinc-400">{copyText('operations.latitude')}</Label>
                  <Input id="lat" value={lat} onChange={(e) => { setLat(e.target.value); const n = parseFloat(e.target.value); if (Number.isFinite(n)) sync({ coordinates: { lat: n, lng: lngNum } as Location['coordinates'] }); }} />
                </div>
                <div>
                  <Label htmlFor="lng" className="text-xs font-medium text-zinc-600 dark:text-zinc-400">{copyText('operations.longitude')}</Label>
                  <Input id="lng" value={lng} onChange={(e) => { setLng(e.target.value); const n = parseFloat(e.target.value); if (Number.isFinite(n)) sync({ coordinates: { lat: latNum, lng: n } as Location['coordinates'] }); }} />
                </div>
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm text-zinc-600 dark:text-zinc-400">
              <input type="checkbox" checked={precise} onChange={(e) => { setPrecise(e.target.checked); sync({ show_precise_location: e.target.checked }); }} className="accent-primary" />
              Show precise location to guests
            </label>
          </div>
        </div>
        <div className="lg:col-span-5 flex flex-col gap-4">
          <div className="p-5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-white/[0.08] rounded-xl">
            <div className="flex items-center gap-2 mb-3">
              <MapPin className="size-4 text-primary" />
              <span className="text-sm font-semibold text-zinc-900 dark:text-white">Lagos GIS Cadastral Pin</span>
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="p-3 bg-zinc-50 dark:bg-white/[0.04] rounded-lg">
                <span className="text-xs text-zinc-600 dark:text-zinc-400 block">CADASTRAL ZONE</span>
                <span className="font-medium text-zinc-900 dark:text-white">Lekki Corridor Commercial/Res B</span>
              </div>
              <div className="p-3 bg-zinc-50 dark:bg-white/[0.04] rounded-lg">
                <span className="text-xs text-zinc-600 dark:text-zinc-400 block">FLOOD RISK INDEX</span>
                <span className="font-medium text-primary">Zone A (Elevated +2.4m)</span>
              </div>
            </div>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-3">Coordinates locked to Lagos State Land Bureau cadastre.</p>
          </div>
          <div className="p-5 bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/[0.08] rounded-xl">
            <Navigation className="size-4 text-primary mb-2" />
            <p className="text-xs text-zinc-600 dark:text-zinc-400">Click on the map or drag the marker to set coordinates. Use search to geocode an address.</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function validate(data: unknown): string[] {
  const d = data as Partial<Location> | undefined;
  const errors: string[] = [];
  if (!d?.formatted_address?.trim()) errors.push('Address is required');
  if (typeof d?.coordinates?.lat !== 'number') errors.push('Latitude is required');
  if (typeof d?.coordinates?.lng !== 'number') errors.push('Longitude is required');
  return errors;
}

export function getData(): Partial<Location> {
  return {};
}
