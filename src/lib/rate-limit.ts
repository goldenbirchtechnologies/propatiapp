import { kv } from '@vercel/kv';

interface RateLimitRecord {
  count: number;
  resetTime: number;
}

const rateLimitStore = new Map<string, RateLimitRecord>();
const cleanupTimer = setInterval(() => {
  const now = Date.now();
  for (const [key, record] of rateLimitStore.entries()) {
    if (record.resetTime < now) rateLimitStore.delete(key);
  }
}, 5 * 60 * 1000);
cleanupTimer.unref?.();

export interface RateLimiterConfig {
  windowMs: number;
  max: number;
}

export interface RateLimitResult {
  success: boolean;
  limit: number;
  remaining: number;
  reset: number;
  response?: Response;
}

export function createRateLimiter(config: RateLimiterConfig) {
  return {
    async limit(key: string): Promise<RateLimitResult> {
      const now = Date.now();
      const record = rateLimitStore.get(key);

      if (!record || record.resetTime < now) {
        rateLimitStore.set(key, { count: 1, resetTime: now + config.windowMs });
        return { success: true, limit: config.max, remaining: config.max - 1, reset: now + config.windowMs };
      }

      if (record.count >= config.max) {
        return { success: false, limit: config.max, remaining: 0, reset: record.resetTime };
      }

      record.count++;
      return { success: true, limit: config.max, remaining: config.max - record.count, reset: record.resetTime };
    },
  };
}

export type RateLimiterDriver = 'memory' | 'vercel_kv';

export function createRateLimiterVercelKV(config: RateLimiterConfig) {
  const redisKey = (key: string) => `propati:rate-limit:${config.windowMs}:${config.max}:${key}`;
  const failClosed = (reset = Date.now() + config.windowMs): RateLimitResult => ({
    success: false,
    limit: config.max,
    remaining: 0,
    reset,
  });

  return {
    async limit(key: string): Promise<RateLimitResult> {
      const now = Date.now();
      try {
        // INCR is atomic in Redis. The first request establishes the window;
        // subsequent requests only increment the existing counter.
        const keyName = redisKey(key);
        const count = Number(await kv.incr(keyName));
        let ttl = Number(await kv.ttl(keyName));
        if (count === 1 || ttl < 0) {
          await kv.expire(keyName, Math.ceil(config.windowMs / 1000));
          ttl = Math.ceil(config.windowMs / 1000);
        }
        const reset = now + Math.max(ttl, 1) * 1000;

        if (count > config.max) return failClosed(reset);
        return {
          success: true,
          limit: config.max,
          remaining: Math.max(config.max - count, 0),
          reset,
        };
      } catch (error) {
        console.error('[rate-limit] Vercel KV request failed:', error);
        // Never silently fall back to per-instance memory in production.
        if (process.env.NODE_ENV === 'production') return failClosed();
        return { success: true, limit: config.max, remaining: config.max - 1, reset: now + config.windowMs };
      }
    },
  };
}

function createUnavailableRateLimiter(config: RateLimiterConfig) {
  return {
    async limit(): Promise<RateLimitResult> {
      return { success: false, limit: config.max, remaining: 0, reset: Date.now() + config.windowMs };
    },
  };
}

function createConfiguredRateLimiter(config: RateLimiterConfig) {
  const driver = process.env.RATE_LIMIT_DRIVER as RateLimiterDriver | undefined;
  const hasKv = Boolean(process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN);

  if (driver === 'vercel_kv' || hasKv) return createRateLimiterVercelKV(config);
  if (process.env.NODE_ENV === 'production') {
    console.error('[rate-limit] Production KV is not configured; rejecting rate-limited requests.');
    return createUnavailableRateLimiter(config);
  }
  return createRateLimiter(config);
}

export const apiRateLimiter = createConfiguredRateLimiter({ windowMs: 60 * 1000, max: 100 });
export const authRateLimiter = createConfiguredRateLimiter({ windowMs: 60 * 1000, max: 10 });
export const webhookRateLimiter = createConfiguredRateLimiter({ windowMs: 60 * 1000, max: 50 });

export async function withRateLimit(
  request: Request,
  limiter: ReturnType<typeof createRateLimiter> = apiRateLimiter,
): Promise<RateLimitResult> {
  const ip = (
    request.headers.get('x-real-ip') ||
    request.headers.get('x-forwarded-for')?.split(',')[0] ||
    'anonymous'
  ).trim();
  // Keep independent API surfaces from consuming one another's quota. A
  // listing search should not start returning 429 just because the same
  // browser also refreshed contact or agent-directory data.
  let pathname = 'unknown';
  try {
    pathname = new URL(request.url).pathname;
  } catch {
    // Request.url is normally absolute, but retain a safe fallback for tests.
  }
  return limiter.limit(`${pathname}:${ip}`);
}

export function getRateLimitHeaders(result: RateLimitResult): HeadersInit {
  return {
    'X-RateLimit-Limit': result.limit.toString(),
    'X-RateLimit-Remaining': result.remaining.toString(),
    'X-RateLimit-Reset': Math.ceil(result.reset / 1000).toString(),
  };
}
