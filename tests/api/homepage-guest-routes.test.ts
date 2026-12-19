import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { NextRequest, type NextFetchEvent } from 'next/server';

describe('homepage tools without Clerk', () => {
  let middleware: typeof import('@/middleware').middleware;
  beforeAll(async () => {
    vi.stubEnv('NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY', '');
    vi.stubEnv('CLERK_SECRET_KEY', '');
    vi.stubEnv('AUTH_BYPASS', 'false');
    ({ middleware } = await import('@/middleware'));
  });
  afterAll(() => {
    vi.unstubAllEnvs();
  });

  function visit(path: string, method = 'GET') {
    const request = new NextRequest(new URL(path, 'https://example.test'), { method });
    return middleware(request, {} as NextFetchEvent);
  }

  it.each([
    '/find-agent?territory=Yaba&service=Residential+Rentals',
    '/agents/example-123',
    '/api/public/agents?limit=1',
    '/api/comparison?ids=first,second',
  ])('allows a guest to read %s', async (path) => {
    const response = await visit(path);
    expect(response.headers.get('x-middleware-next')).toBe('1');
  });

  it.each([
    ['GET', '/dashboard'],
    ['GET', '/saved'],
    ['POST', '/api/comparison'],
    ['POST', '/api/comparison/share'],
    ['POST', '/agents/example-123'],
    ['GET', '/agents/example-123/private'],
  ])('keeps %s %s behind sign-in', async (method, path) => {
    const response = await visit(path, method);
    expect(response.headers.get('location')).toBe('https://example.test/sign-in');
  });
});
