import { discoveryForType, DISCOVERY_PORTALS } from '@/lib/portal-registry';
import { getPublicListingActions, type PublicListingAction } from '@/lib/listing-actions';
import { buildSearchParams, categories, readFilters, type Category } from './marketplace';

/** Pass search state, never an arbitrary return URL, a workspace ID or a requested role. */
export function searchContext(category: Category, params: URLSearchParams, tenant = false) {
  const filters = readFilters(params, category);
  const requestedSort = params.get('sort') ?? '';
  const sort = ['price_asc', 'price_desc', 'newest'].includes(requestedSort) ? requestedSort : 'recommended';
  const context = buildSearchParams(filters, sort);
  const page = Number(params.get('page'));
  if (Number.isSafeInteger(page) && page > 1) context.set('page', String(page));
  context.set('from', category);
  if (tenant) context.set('workspace', 'tenant');
  return context;
}

export function listingPath(id: string, context?: URLSearchParams) {
  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(id)) return '/properties';
  return '/listings/' + id + (context?.size ? '?' + context : '');
}

export function listingOrigin(listingType: string, params: URLSearchParams) {
  const portal = discoveryForType(listingType);
  const from = params.get('from');
  const category = from && Object.hasOwn(categories, from) ? from as Category : undefined;
  if (!category || (Object.hasOwn(DISCOVERY_PORTALS, category) && portal?.category !== category)) {
    return { href: portal?.entryPath ?? '/properties', context: new URLSearchParams(), portal };
  }
  const tenant = params.get('workspace') === 'tenant';
  const context = searchContext(category, params, tenant);
  const query = new URLSearchParams(context);
  query.delete('from');
  query.delete('workspace');
  if (tenant && category !== 'all') query.set('category', category);
  const path = tenant ? '/dashboard/tenant/search' : categories[category].path;
  return { href: path + (query.size ? '?' + query : ''), context, portal };
}

export function listingIntent(type: string, intent: string | null): PublicListingAction | undefined {
  const { primary, secondary } = getPublicListingActions(type);
  if (intent === 'rental-application' && type !== 'rent') return;
  return [primary, ...secondary].find(item => item.action === intent)?.action;
}
