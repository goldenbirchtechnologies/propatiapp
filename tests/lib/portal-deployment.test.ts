import { describe, expect, it } from 'vitest';
import { readdirSync } from 'node:fs';
import { sep } from 'node:path';
import { checkBuild, smokeOrigin, smokePortals, type BuildInputs } from '../../scripts/portal-deployment';
import { getPublicPortals, PORTAL_ORIGIN } from '@/lib/portal-registry';
import sitemap from '@/app/sitemap';
import robots from '@/app/robots';
import vercel from '../../vercel.json';

const urls = sitemap().map(item => item.url);
const canonical = (path: string) => new URL(path, PORTAL_ORIGIN).href;

// Vitest also runs before a local build. Derive fixture routes from App Router sources.
function buildFixture(): BuildInputs {
  const routes: Record<string, string> = {
    '/robots.txt/route': '/robots.txt', '/sitemap.xml/route': '/sitemap.xml',
  };
  for (const file of readdirSync('src/app', { recursive: true, encoding: 'utf8' })) {
    const path = '/' + file.split(sep).join('/');
    if (!/\/(page|route)\.tsx?$/.test(path)) continue;
    const key = path.replace(/\.tsx?$/, '');
    routes[key] = key.replace(/\/\([^)]+\)/g, '').replace(/\/(page|route)$/, '') || '/';
  }
  return {
    routes, sourceEntries: ['/dashboard/workspaces/page', '/api/listings/route'],
    pages: {
      '/(public)/homes/page': ['common.js', 'homes.js', 'common.js', 'style.css'],
      '/(public)/rentals/page': ['common.js', 'rentals.js'],
    },
    sitemap: urls, crons: vercel.crons.map(job => ({ ...job })), rewrites: [],
    assetBytes: file => file === 'common.js' ? 80 : 20,
  };
}

describe('single application deployment', () => {
  it('reports each portal once and measures exactly the JS shared by the two entries', () => {
    const input = buildFixture();
    input.rewrites.push({ source: '/telemetry/:path*', destination: 'https://vendor.example/:path*' });
    const report = checkBuild(input);
    expect(report.errors).toEqual([]);
    expect(report.inventory.map(row => row.portal)).toHaveLength(10);
    expect(urls).toContain(canonical('/partners'));
    expect(report.javascript).toEqual({
      homes: { files: 2, bytes: 100 }, rentals: { files: 2, bytes: 100 }, shared: { files: 1, bytes: 80 },
    });
  });

  it('publishes only canonical public URLs and keeps the pilot, aliases and private paths out', () => {
    expect(urls).toEqual(expect.arrayContaining(['/', '/homes', '/rentals', '/properties'].map(canonical)));
    expect(new Set(urls).size).toBe(urls.length);
    for (const value of urls) {
      expect(new URL(value).origin).toBe(PORTAL_ORIGIN);
      expect(new URL(value).pathname).not.toMatch(/^\/(dashboard|api|sign-|properties\/)/);
    }
    expect(robots().sitemap).toBe(canonical('/sitemap.xml'));
    expect(robots().rules).toMatchObject([{ userAgent: '*', disallow: expect.arrayContaining(['/dashboard', '/api/']) }]);
  });

  it('detects a lost dynamic category page, protected routes and missing client assets', () => {
    const input = buildFixture();
    delete input.routes['/(public)/properties/[category]/page'];
    delete input.routes['/dashboard/workspaces/page'];
    delete input.routes['/api/webhook/paystack/route'];
    delete input.pages['/(public)/homes/page'];
    expect(checkBuild(input).errors).toEqual(expect.arrayContaining([
      'Missing portal page: /properties/rent', 'Missing portal page: /properties/buy',
      'Missing portal page: /properties/short-let', 'Missing from build: /dashboard/workspaces/page',
      'Missing shared route: /api/webhook/paystack', 'Missing page JavaScript: /homes',
    ]));
  });

  it('rejects a second cron schedule, missing scheduler, external routing and private sitemap entries', () => {
    const input = buildFixture();
    input.crons = [input.crons[0], input.crons[0]];
    input.sitemap = [canonical('/dashboard'), 'https://preview.example/homes'];
    input.rewrites.push({ source: '/homes/:path*', destination: 'https://other.example/:path*' });
    const errors = checkBuild(input).errors;
    expect(errors.filter(item => item.includes('Expected one schedule'))).toHaveLength(2);
    expect(errors).toContain('Invalid public sitemap entry: /dashboard');
    expect(errors).toContain('Invalid public sitemap entry: /homes');
    expect(errors).toContain('Active portal missing from sitemap: /rentals');
    expect(errors).toContain('External rewrite overlaps application routes: /homes/:path*');
  });
});

const base = 'https://preview.example';
const script = '/_next/static/chunks/main-456.js';
const style = '/_next/static/css/789.css';
function reply(url: URL) {
  const path = url.pathname;
  if (path === script) return new Response('void 0', { headers: { 'content-type': 'application/javascript' } });
  if (path === style) return new Response('body{}', { headers: { 'content-type': 'text/css; charset=utf-8' } });
  if (path === '/robots.txt') return new Response('Sitemap: ' + canonical('/sitemap.xml'));
  if (path === '/sitemap.xml') return new Response('<urlset>' + urls.map(item => '<url><loc>' + item + '</loc></url>').join('') + '</urlset>');
  if (path === '/dashboard/workspaces') return Response.redirect(base + '/sign-in?redirect_url=/dashboard/workspaces', 307);
  if (path === '/api/health') return Response.json({ status: 'ok', services: { database: 'ok' } });
  if (path === '/api/orgs') return Response.json({}, { status: 401 });
  if (path === '/api/listings') return Response.json({ listings: [{ listingType: url.searchParams.get('listingType') }] });
  const destination = path === '/properties/buy' ? '/homes' : path === '/properties/rent' ? '/rentals' : path;
  const assets = path === '/' ? '<script src="' + script + '"></script><link rel="stylesheet" href="' + style + '"/>' : '';
  return new Response('<link rel="canonical" href="' + canonical(destination) + '"/>' + assets);
}

describe('anonymous release checks', () => {
  it('only sends same-origin credential-free GETs and accepts filtered results', async () => {
    const results = await smokePortals(base, async (input, options) => {
      const url = new URL(String(input));
      expect(url.origin).toBe(base);
      expect(options).toMatchObject({ method: 'GET', credentials: 'omit', redirect: 'manual' });
      expect(url.pathname).not.toMatch(/webhook|cron|payments|callback/);
      return reply(url);
    });
    expect(results.filter(item => !item.passed)).toEqual([]);
    expect(results.map(item => item.path)).toEqual(expect.arrayContaining([script, style]));
    expect(results.map(item => item.path)).toEqual(expect.arrayContaining(urls.map(url => new URL(url).pathname)));
    for (const portal of getPublicPortals()) {
      expect(results.map(item => item.path)).toContain(portal.entryPath);
    }
  });

  it('reports failures without exposing the response or stopping after a failed check', async () => {
    const results = await smokePortals(base, async input => {
      const url = new URL(String(input));
      switch (url.pathname) {
        case script: return new Response('missing', { status: 404 });
        case style: return new Response('<html></html>', { headers: { 'content-type': 'text/html' } });
        case '/homes': return new Response('<link rel="canonical" href="https://preview.example/homes">');
        case '/rentals': throw new Error('private diagnostic');
        case '/sitemap.xml': return new Response((await reply(url).text()).replace(
          '</urlset>', '<url><loc>https://propati.ng/dashboard</loc></url></urlset>',
        ));
        case '/dashboard/workspaces': return Response.redirect('https://other.example/sign-in', 307);
        case '/api/orgs': return Response.json({ private: true });
        case '/api/health': return Response.json({ status: 'degraded' }, { status: 503 });
        case '/api/listings': return url.searchParams.get('listingType') === 'rent'
          ? Response.json({ listings: [{ listingType: 'sale' }] }) : new Response('private', { status: 429 });
        default: return reply(url);
      }
    });
    expect(results.filter(item => !item.passed).map(item => item.path)).toEqual([
      '/homes', '/rentals', '/sitemap.xml', '/dashboard/workspaces', '/api/orgs', '/api/health',
      '/api/listings?listingType=sale&limit=1', '/api/listings?listingType=rent&limit=1', script, style,
    ]);
    expect(JSON.stringify(results)).not.toContain('private');
  });

  it.each(['http://outside.example', 'https://name:secret@example.com', 'https://example.com/private',
    'https://example.com/?token=x', 'file:///tmp', 'https://example.com/#token'])('rejects unsafe target %s', url => {
    expect(() => smokeOrigin(url)).toThrow();
  });
  it('permits an explicit local preview', () => {
    expect(smokeOrigin('http://localhost:3135/')).toBe('http://localhost:3135');
  });
});
