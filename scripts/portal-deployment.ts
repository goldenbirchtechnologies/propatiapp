import { getPublicPortals, PORTALS, PORTAL_ORIGIN, type PortalDefinition } from '../src/lib/portal-registry';
import sitemap from '../src/app/sitemap';

// This describes the current single deployment. A missing shared handler or a
// second scheduler must be reviewed before moving traffic to another project.
const sharedRoutes = [
  '/robots.txt', '/sitemap.xml', '/listings/[id]', '/dashboard', '/dashboard/workspaces',
  '/sign-in/[[...sign-in]]', '/sign-up/[[...sign-up]]', '/api/auth/me', '/api/health',
  '/api/listings', '/api/listings/[id]', '/api/applications', '/api/bookings',
  '/api/agreements', '/api/conversations', '/api/payments/initiate', '/api/payments/verify/[reference]',
  '/dashboard/[role]/payments/callback', '/api/webhook/clerk', '/api/auth/clerk-webhook',
  '/api/webhook/paystack', '/api/webhooks/paystack-subscriptions', '/api/webhook/remita',
  '/api/verification/dojah/webhook',
];

export type BuildInputs = {
  routes: Record<string, string>;
  pages: Record<string, string[]>;
  sourceEntries: string[];
  sitemap: string[];
  crons: { path: string; schedule: string }[];
  rewrites: { source: string; destination: string }[];
  assetBytes: (path: string) => number;
};

export function checkBuild(input: BuildInputs) {
  const errors: string[] = [];
  const routes = new Set(Object.values(input.routes));
  const pages = new Map(Object.entries(input.routes)
    .filter(([key]) => key.endsWith('/page')).map(([key, path]) => [path, key]));

  for (const entry of input.sourceEntries) {
    if (!Object.hasOwn(input.routes, entry)) errors.push('Missing from build: ' + entry);
  }
  for (const route of sharedRoutes) {
    if (!routes.has(route)) errors.push('Missing shared route: ' + route);
  }

  const jobs = input.crons.map(job => job.path);
  for (const job of new Set(['/api/cron/subscriptions', '/api/cron/paystack-reconcile', ...jobs])) {
    if (!routes.has(job) || !job.startsWith('/api/cron/')) errors.push('Missing cron handler: ' + job);
    if (jobs.filter(path => path === job).length !== 1) errors.push('Expected one schedule: ' + job);
  }
  const owners = new Map<string, string>();
  const portals: PortalDefinition[] = Object.values(PORTALS);
  const inventory = portals.map(portal => {
    const entry = portal.entryPath;
    const paths = entry ? [entry, ...portal.aliases ?? []] : [];
    for (const path of paths) {
      if (owners.has(path)) errors.push('Duplicate portal path: ' + path);
      owners.set(path, portal.id);
      // Only the existing category page can stand in for a literal portal URL.
      const pattern = /^\/properties\/[^/]+$/.test(path) ? '/properties/[category]' : path;
      if (!pages.has(path) && !pages.has(pattern)) errors.push('Missing portal page: ' + path);
    }
    if (portal.public && !entry) errors.push('Missing public entry: ' + portal.id);
    if (entry && portal.public && portal.status === 'active' &&
        !input.sitemap.includes(new URL(entry, PORTAL_ORIGIN).href)) {
      errors.push('Active portal missing from sitemap: ' + entry);
    }
    return { portal: portal.id, status: portal.status, entry, domains: portal.domains.join(', ') };
  });

  // A new namespace such as /telemetry can proxy to a vendor without moving a portal.
  // Review catch-all patterns and any external destination under an existing route.
  const roots = new Set([...routes, ...owners.keys()].map(path => path.split('/')[1]));
  for (const { source, destination } of input.rewrites) {
    if (destination.startsWith('/') && !destination.startsWith('//')) continue;
    const root = source.split('/')[1];
    if (!/^[\w.-]+$/.test(root) || roots.has(root)) {
      errors.push('External rewrite overlaps application routes: ' + source);
    }
  }

  if (new Set(input.sitemap).size !== input.sitemap.length) errors.push('Duplicate sitemap entry');
  for (const url of input.sitemap) {
    const { origin, pathname, search, hash } = new URL(url);
    const file = pages.get(pathname);
    if (origin !== PORTAL_ORIGIN || search || hash || !file?.startsWith('/(public)/')) {
      errors.push('Invalid public sitemap entry: ' + pathname);
    }
  }

  function chunks(path: string) {
    const key = pages.get(path);
    const files = new Set((key ? input.pages[key] ?? [] : []).filter(file => file.endsWith('.js')));
    if (!files.size) errors.push('Missing page JavaScript: ' + path);
    return files;
  }
  const homes = chunks(PORTALS.homes.entryPath);
  const rentals = chunks(PORTALS.rentals.entryPath);
  const shared = new Set([...homes].filter(file => rentals.has(file)));
  const measure = (files: Set<string>) => ({
    files: files.size,
    bytes: [...files].reduce((sum, file) => sum + input.assetBytes(file), 0),
  });
  return {
    errors, routes: routes.size, entries: input.sourceEntries.length, inventory,
    javascript: { homes: measure(homes), rentals: measure(rentals), shared: measure(shared) },
  };
}

/** Read-only, anonymous checks. Never follow a redirect, replay a callback or print response bodies. */
export function smokeOrigin(value: string) {
  const url = new URL(value);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.username || url.password || url.pathname !== '/' || url.search || url.hash ||
    (url.protocol !== 'https:' && !(local && url.protocol === 'http:'))) {
    throw new Error('Use an HTTPS origin or an HTTP loopback origin without credentials, path or query.');
  }
  return url.origin;
}

export async function smokePortals(value: string, request: typeof fetch = fetch) {
  const origin = smokeOrigin(value);
  const probes = new Map<string, (response: Response) => Promise<boolean> | boolean>();
  const absolute = (path: string) => new URL(path, PORTAL_ORIGIN).href;
  const expectedUrls = new Set(sitemap().map(entry => entry.url));
  const canonicals = new Map([...expectedUrls].map(url => [new URL(url).pathname, url]));
  const assets = new Map<string, RegExp>();
  for (const portal of getPublicPortals()) {
    if (!portal.entryPath) continue;
    for (const path of [portal.entryPath, ...portal.aliases ?? []]) {
      // /properties is already the canonical, all-market search in the sitemap.
      if (!canonicals.has(path)) canonicals.set(path, absolute(portal.entryPath));
    }
  }
  for (const [path, canonical] of canonicals) {
    probes.set(path, async response => {
      if (response.status !== 200) return false;
      const html = await response.text();
      // A standalone server can return complete HTML while its static directory is missing.
      // Sample one built script and stylesheet. Only request fixed, same-site asset paths.
      if (path === PORTALS.main.entryPath) {
        const js = html.match(/\bsrc="(\/_next\/static\/chunks\/[\w-]+\.js)(?:\?[^"]*)?"/)?.[1];
        const css = html.match(/\bhref="(\/_next\/static\/css\/[\w-]+\.css)(?:\?[^"]*)?"/)?.[1];
        if (!js || !css) return false;
        assets.set(js, /^(?:application|text)\/javascript\b/i);
        assets.set(css, /^text\/css\b/i);
      }
      const links = html.match(/<link\b[^>]*\brel="canonical"[^>]*>/gi) ?? [];
      const href = links[0]?.match(/\bhref="([^"]+)"/i)?.[1];
      return links.length === 1 && !!href && new URL(href).href === canonical &&
        !html.includes('id="__next_error__"');
    });
  }
  probes.set('/robots.txt', async response =>
    response.status === 200 && (await response.text()).includes('Sitemap: ' + absolute('/sitemap.xml')));
  probes.set('/sitemap.xml', async response => {
    if (response.status !== 200) return false;
    const xml = await response.text();
    const urls = Array.from(xml.matchAll(/<loc>([^<]+)<\/loc>/g), match => match[1].trim());
    return urls.length === expectedUrls.size && new Set(urls).size === urls.length &&
      urls.every(url => expectedUrls.has(url));
  });
  probes.set('/dashboard/workspaces', response => {
    const location = response.headers.get('location');
    if (!location || response.status < 300 || response.status >= 400) return false;
    const target = new URL(location, origin);
    return target.origin === origin && target.pathname === '/sign-in' &&
      !response.headers.get('set-cookie')?.includes('propati-estate=');
  });
  probes.set('/api/orgs', response => response.status === 401);
  probes.set('/api/health', async response => {
    if (response.status !== 200) return false;
    const data = await response.json();
    return data?.status === 'ok' && data?.services?.database === 'ok';
  });
  for (const { listingType } of [PORTALS.homes, PORTALS.rentals]) {
    probes.set('/api/listings?listingType=' + listingType + '&limit=1', async response => {
      if (response.status !== 200) return false;
      const data = await response.json();
      return Array.isArray(data?.listings) && data.listings.length <= 1 &&
        data.listings.every((row: { listingType?: string }) => row.listingType === listingType);
    });
  }

  const results: { path: string; status: number; passed: boolean }[] = [];
  async function probe(path: string, validate: (response: Response) => Promise<boolean> | boolean) {
    let status = 0;
    let passed = false;
    try {
      const response = await request(origin + path, {
        method: 'GET', credentials: 'omit', redirect: 'manual', signal: AbortSignal.timeout(15000),
      });
      status = response.status;
      passed = await validate(response);
      if (!response.bodyUsed) await response.body?.cancel();
    } catch {
      // Report the failing route only, including on a timeout or malformed body.
    }
    results.push({ path, status, passed });
  }
  for (const [path, validate] of probes) await probe(path, validate);
  for (const [path, mime] of assets) {
    await probe(path, async response => response.status === 200 &&
      mime.test(response.headers.get('content-type') ?? '') && (await response.arrayBuffer()).byteLength > 0);
  }
  return results;
}
