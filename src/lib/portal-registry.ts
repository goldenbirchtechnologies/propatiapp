/**
 * Product surfaces in the PropatiBox ecosystem.
 *
 * This registry is intentionally route-based for the first migration stage.
 * It lets the application describe portal intent without creating duplicate
 * Next.js applications or moving existing routes before their boundaries are
 * proven.
 */

/** SEO origin only. Navigation stays relative on previews and local worktrees. */
export const PORTAL_ORIGIN = 'https://propati.ng';

export type PortalId =
  | 'main'
  | 'homes'
  | 'rentals'
  | 'shortlets'
  | 'partners'
  | 'management'
  | 'finance'
  | 'legal'
  | 'services'
  | 'ai';

/** Client-safe metadata. Domain services stay in server imports. */
export type ServiceDomain =
  | 'properties' | 'listings' | 'rentals' | 'shortlets' | 'management'
  | 'payments' | 'legal' | 'services' | 'messaging';

export type PortalKind = 'main' | 'marketplace' | 'operations' | 'module' | 'assistant';
export type PortalStatus = 'active' | 'pilot' | 'planned';
export type PortalAudience = 'public' | 'tenant' | 'landlord' | 'agent' | 'estate_manager' | 'admin';

export type PortalDefinition = {
  id: PortalId;
  label: string;
  description: string;
  kind: PortalKind;
  status: PortalStatus;
  public: boolean;
  /** Existing route that currently represents the portal's entry point. */
  entryPath: string | null;
  aliases?: readonly string[];
  domains: readonly ServiceDomain[];
  category?: 'buy' | 'rent' | 'short-let';
  listingType?: 'sale' | 'rent' | 'short_let';
  audiences: readonly PortalAudience[];
};

export const PORTAL_ORDER: readonly PortalId[] = [
  'main',
  'homes',
  'rentals',
  'shortlets',
  'partners',
  'management',
  'finance',
  'legal',
  'services',
  'ai',
];

export const PORTALS = {
  main: {
    id: 'main',
    domains: ['listings'],
    label: 'PropatiBox',
    description: 'The connected property ecosystem.',
    kind: 'main',
    status: 'active',
    public: true,
    entryPath: '/',
    audiences: ['public'],
  },
  homes: {
    id: 'homes',
    domains: ['properties', 'listings', 'messaging'],
    listingType: 'sale',
    label: 'Homes',
    description: 'Browse properties for sale across Nigeria and compare homes by location, price and size.',
    kind: 'marketplace',
    status: 'active',
    public: true,
    entryPath: '/homes',
    aliases: ['/properties/buy', '/properties'],
    category: 'buy',
    audiences: ['public', 'tenant', 'landlord', 'agent'],
  },
  rentals: {
    id: 'rentals',
    domains: ['listings', 'rentals', 'messaging'],
    listingType: 'rent',
    label: 'Rentals',
    description: 'Find homes for rent in Nigeria, compare rents and check property verification.',
    kind: 'marketplace',
    status: 'active',
    public: true,
    entryPath: '/rentals',
    aliases: ['/properties/rent'],
    category: 'rent',
    audiences: ['public', 'tenant', 'landlord', 'agent', 'estate_manager'],
  },
  shortlets: {
    id: 'shortlets',
    domains: ['listings', 'shortlets', 'messaging'],
    category: 'short-let',
    listingType: 'short_let',
    label: 'Shortlets',
    description: 'Discover and operate short-stay properties.',
    kind: 'marketplace',
    status: 'pilot',
    public: true,
    entryPath: '/properties/short-let',
    audiences: ['public', 'tenant', 'landlord', 'agent', 'estate_manager'],
  },
  partners: {
    id: 'partners',
    domains: ['services', 'messaging'],
    label: 'Partners',
    description: 'Explore business partnerships, submit a request and track its progress.',
    kind: 'module',
    status: 'active',
    public: true,
    entryPath: '/partners',
    audiences: ['public', 'agent', 'landlord', 'estate_manager'],
  },
  management: {
    id: 'management',
    domains: ['management', 'properties', 'rentals', 'services', 'messaging'],
    label: 'Management',
    description: 'Operate properties, buildings, units and estates.',
    kind: 'operations',
    status: 'active',
    public: false,
    entryPath: '/dashboard/estate-manager/portfolio',
    audiences: ['estate_manager'],
  },
  finance: {
    id: 'finance',
    domains: ['payments'],
    label: 'Finance',
    description: 'Manage property payments, records and reporting.',
    kind: 'module',
    status: 'active',
    public: false,
    entryPath: null,
    audiences: ['tenant', 'landlord', 'agent', 'estate_manager', 'admin'],
  },
  legal: {
    id: 'legal',
    domains: ['legal'],
    label: 'Legal',
    description: 'Create, sign and securely access property documents.',
    kind: 'module',
    status: 'active',
    public: false,
    entryPath: null,
    audiences: ['tenant', 'landlord', 'agent', 'estate_manager', 'admin'],
  },
  services: {
    id: 'services',
    domains: ['services'],
    label: 'Services',
    description: 'Coordinate maintenance, utilities and property services.',
    kind: 'module',
    status: 'active',
    public: false,
    entryPath: null,
    audiences: ['tenant', 'landlord', 'agent', 'estate_manager', 'admin'],
  },
  ai: {
    id: 'ai',
    domains: [],
    label: 'AI',
    description: 'Property intelligence and workflow assistance.',
    kind: 'assistant',
    status: 'planned',
    public: false,
    entryPath: null,
    audiences: ['tenant', 'landlord', 'agent', 'estate_manager', 'admin'],
  },
} as const satisfies Record<PortalId, PortalDefinition>;

export const DISCOVERY_PORTALS = {
  [PORTALS.homes.category]: PORTALS.homes,
  [PORTALS.rentals.category]: PORTALS.rentals,
  [PORTALS.shortlets.category]: PORTALS.shortlets,
} as const;

export function discoveryForType(listingType: string) {
  return Object.values(DISCOVERY_PORTALS).find(portal => portal.listingType === listingType);
}

export function getPortal(id: string | null | undefined): PortalDefinition | undefined {
  if (!id || !Object.prototype.hasOwnProperty.call(PORTALS, id)) return undefined;
  return PORTALS[id as PortalId];
}

export function getPublicPortals(): PortalDefinition[] {
  return PORTAL_ORDER.map((id) => PORTALS[id]).filter((portal) => portal.public);
}

export function getActivePortals(): PortalDefinition[] {
  return PORTAL_ORDER.map((id) => PORTALS[id]).filter((portal) => portal.status === 'active');
}

const routes = PORTAL_ORDER.flatMap((id) => {
  const portal: PortalDefinition = PORTALS[id];
  if (!portal.entryPath) return [];
  return [portal.entryPath, ...(portal.aliases ?? [])].map(path => ({ path, portal }));
}).sort((a, b) => b.path.length - a.path.length);

/** Route classification is for navigation only, never for authorization. */
export function getPortalForPath(pathname: string): PortalDefinition | undefined {
  return routes.find(({ path }) =>
    pathname === path || (path !== '/' && pathname.startsWith(`${path}/`)),
  )?.portal;
}
