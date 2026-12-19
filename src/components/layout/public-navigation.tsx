'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { discoveryForType, getPortalForPath, PORTALS } from '@/lib/portal-registry';
import { categories, propertyTypes, type Category } from '@/components/properties/marketplace';
import type messages from '../../../messages/en.json';

type Label = keyof typeof messages.navigation;
type Destination = { label: Label; href: string; art: string };

export const discovery: Destination[] = [
  { label: 'buy', href: categories.buy.path, art: 'buy' },
  { label: 'rent', href: categories.rent.path, art: 'rent' },
  { label: 'shortlets', href: categories['short-let'].path, art: 'shortlets' },
  { label: 'commercial', href: categories.commercial.path, art: 'commercial' },
  { label: 'land', href: categories.land.path, art: 'land' },
];

export const directory: { title: Label; links: Destination[] }[] = [
  {
    title: 'discover',
    links: [
      { label: 'allProperties', href: categories.all.path, art: 'map' },
      ...discovery,
      { label: 'findAnAgent', href: '/find-agent', art: 'agent' },
    ],
  },
  {
    title: 'toolsAndTrust',
    links: [
      { label: 'compareProperties', href: '/compare', art: 'compare' },
      { label: 'mortgageCalculators', href: '/mortgage-calculator', art: 'calculator' },
      { label: 'propertyVerification', href: '/verification', art: 'verification' },
      { label: 'digitalAgreements', href: '/agreements', art: 'agreement' },
      { label: 'howItWorks', href: '/how-it-works', art: 'map' },
      { label: 'pricing', href: '/pricing', art: 'calculator' },
    ],
  },
  {
    title: 'company',
    links: [
      { label: 'aboutPropatibox', href: '/about-us', art: 'buy' },
      { label: 'partnerWithUs', href: PORTALS.partners.entryPath, art: 'partner' },
      { label: 'press', href: '/press', art: 'agreement' },
      { label: 'careers', href: '/careers', art: 'agent' },
      { label: 'contactUs', href: '/contact-us', art: 'map' },
    ],
  },
];

type Detail = { id: string; href?: string };
const ReportListing = createContext<(detail?: Detail) => void>(() => {});
const ActiveDestination = createContext<string>('');

export function listingDestination(from: string | null, listingType?: string, propertyType?: string) {
  // A known search category keeps the tab in place while the listing request is pending.
  if (!listingType) {
    const category = from && Object.hasOwn(categories, from) ? from as Category : null;
    return category ? categories[category].path : undefined;
  }
  if ((from === 'land' || from === 'commercial') && propertyTypes(from).includes(propertyType ?? '')) {
    return categories[from].path;
  }
  return discoveryForType(listingType)?.entryPath;
}

export function useListingDestination(id: string, from: string | null, type?: string, propertyType?: string) {
  const report = useContext(ReportListing);
  const href = listingDestination(from, type, propertyType);
  useEffect(() => {
    if (!id) return;
    report({ id, href });
    return () => report();
  }, [report, id, href]);
}

export function publicDestination(path: string, detail?: Detail) {
  const listing = /^\/(?:listings|saved)\/([^/]+)\/?$/.exec(path);
  if (listing) return detail?.id === listing[1] ? detail.href ?? path : path;
  if (path === '/properties' || path.startsWith('/properties/')) {
    if (path !== '/properties/buy' && path !== '/properties/rent') return path;
  }
  if (path.startsWith('/agents/')) return '/find-agent';
  return getPortalForPath(path)?.entryPath ?? path;
}

export function PublicNavigation({ children }: { children: ReactNode }) {
  const [detail, report] = useState<Detail>();
  const active = publicDestination(usePathname(), detail);
  return (
    <ReportListing.Provider value={report}>
      <ActiveDestination.Provider value={active}>{children}</ActiveDestination.Provider>
    </ReportListing.Provider>
  );
}

export const usePublicDestination = () => useContext(ActiveDestination);
