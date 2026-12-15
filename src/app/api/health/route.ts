import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const DATABASE_TIMEOUT_MS = 2_000;

export async function GET() {
  try {
    await Promise.race([
      prisma.$queryRaw`SELECT 1`,
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('database health check timed out')), DATABASE_TIMEOUT_MS)),
    ]);

    return NextResponse.json(
      { status: 'ok', services: { database: 'ok' } },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    console.error('[health] database check failed:', error);
    return NextResponse.json(
      { status: 'degraded', services: { database: 'unavailable' } },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
