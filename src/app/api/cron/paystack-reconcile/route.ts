import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { reconcileWalletPayments } from '@/lib/wallet-payments';
import {
  reconcilePendingAgentWithdrawals,
  reconcileRecentAgentWithdrawals,
} from '@/lib/agent-withdrawals';
import {
  reconcilePendingEscrowTransfers,
  reconcileRecentEscrowTransfers,
} from '@/lib/escrow-release';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function secureEqual(left: string, right: string) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function isAuthorized(request: NextRequest) {
  const configured = process.env.CRON_SECRET;
  if (!configured) return false;
  const bearer = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  const querySecret = request.nextUrl.searchParams.get('secret');
  return [bearer, querySecret].some(
    (candidate) => Boolean(candidate && secureEqual(candidate, configured)),
  );
}

export async function GET(request: NextRequest) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const [withdrawals, recentSettlements, escrowTransfers, recentEscrowTransfers, walletPayments] = await Promise.all([
      reconcilePendingAgentWithdrawals(40),
      reconcileRecentAgentWithdrawals(25),
      reconcilePendingEscrowTransfers(40),
      reconcileRecentEscrowTransfers(25),
      reconcileWalletPayments(),
    ]);

    return NextResponse.json({
      success: true,
      withdrawals,
      recentSettlements,
      escrowTransfers,
      recentEscrowTransfers,
      walletPayments,
    });
  } catch (error) {
    console.error('[cron/paystack-reconcile] failed:', error);
    return NextResponse.json(
      {
        success: false,
        error: 'Paystack reconciliation failed.',
      },
      { status: 500 },
    );
  }
}
