import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { connectDemoConfigured } from '@/lib/remita/connect';
import { discoverRemita } from '@/lib/remita/discovery';

// On demand only. Rendering a dashboard must never trigger a gateway call.
export async function POST(request: NextRequest) {
  const auth = await withAuth(request, ['admin']);
  if (auth instanceof NextResponse) return auth;
  if (!connectDemoConfigured())
    return NextResponse.json(
      { error: 'RemitaConnect demo discovery is disabled.' },
      { status: 503 }
    );
  const report = await discoverRemita();
  return NextResponse.json(report, {
    status: report.stampDuty.ok || report.electricity.ok ? 200 : 502,
    headers: { 'Cache-Control': 'private, no-store' },
  });
}
