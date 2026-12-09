import { NextRequest, NextResponse } from 'next/server';
import { Prisma, type LandlordDisbursement } from '@prisma/client';
import crypto from 'crypto';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { approvalLimitKobo, calculateSettlement, DisbursementError, ensureCustodyCapacity, matchesExistingRequest, naira, publicDisbursement, publicSource, requiresApproval, sourceDetails, toKobo } from '@/lib/landlord-disbursements';

export const dynamic = 'force-dynamic';
const fail = (error: unknown) => {
  if (error instanceof DisbursementError) return NextResponse.json({ error: error.message }, { status: error.status });
  console.error('Disbursement error', error);
  return NextResponse.json({ error: 'The transaction could not be completed. No wallet transfer was recorded.' }, { status: 500 });
};
async function atomic<T>(work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try { return await prisma.$transaction(work, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 15000 }); }
    catch (error) { if ((error as { code?: string }).code !== 'P2034' || attempt === 2) throw error; }
  }
  throw new DisbursementError('Please retry the transaction.');
}
async function lock(tx: Prisma.TransactionClient, sourceId: string, managerId: string, landlordId: string) {
  await tx.$queryRaw`SELECT id FROM transactions WHERE id = ${sourceId} FOR UPDATE`;
  await tx.$queryRaw`SELECT id FROM wallets WHERE id IN (${managerId}, ${landlordId}) ORDER BY id FOR UPDATE`;
}
async function settle(tx: Prisma.TransactionClient, row: LandlordDisbursement) {
  const manager = await tx.wallet.findUniqueOrThrow({ where: { userId: row.managerId } });
  const landlord = await tx.wallet.findUniqueOrThrow({ where: { id: row.destinationWalletId } });
  if (manager.isLocked || landlord.isLocked || landlord.userId !== row.landlordId) throw new DisbursementError('A settlement wallet is unavailable.');
  const managerClosing = manager.balance.minus(naira(row.netKobo));
  const reservedClosing = manager.reservedBalance.minus(naira(row.grossKobo)).plus(naira(row.whtKobo));
  if (reservedClosing.lt(0) || managerClosing.lt(reservedClosing)) throw new DisbursementError('Custody funds are insufficient after reservations.');
  const landlordClosing = landlord.balance.plus(naira(row.netKobo));
  const meta = { flow: 'manager_disbursement', disbursementId: row.id, sourceId: row.sourceId,
    grossKobo: row.grossKobo.toString(), retainerKobo: row.retainerKobo.toString(), whtKobo: row.whtKobo.toString(), netKobo: row.netKobo.toString(),
    taxBaseKobo: row.taxBaseKobo?.toString(), taxRuleVersion: row.taxRuleVersion,
    retainerDestination: 'manager_wallet', whtDestination: 'manager_wallet_reserved_for_remittance', initiatedById: row.initiatedById, approvedById: row.approvedById };
  await tx.landlordDisbursement.update({ where: { id: row.id }, data: { status: 'processing' } });
  await tx.wallet.update({ where: { id: manager.id }, data: { balance: managerClosing, reservedBalance: reservedClosing, version: { increment: 1 } } });
  const out = await tx.walletTransaction.create({ data: { walletId: manager.id, userId: manager.userId, reference: `${row.reference}-OUT`, type: 'transfer', status: 'success', amount: naira(row.netKobo), channel: 'internal_wallet', openingBalance: manager.balance, closingBalance: managerClosing, description: row.narrative, meta } });
  await tx.wallet.update({ where: { id: landlord.id }, data: { balance: landlordClosing, version: { increment: 1 } } });
  const incoming = await tx.walletTransaction.create({ data: { walletId: landlord.id, userId: landlord.userId, reference: `${row.reference}-IN`, type: 'deposit', status: 'success', amount: naira(row.netKobo), channel: 'internal_wallet', openingBalance: landlord.balance, closingBalance: landlordClosing, description: row.narrative, meta } });
  const completed = await tx.landlordDisbursement.update({ where: { id: row.id }, data: { status: 'successful', processedAt: new Date(), managerEntryId: out.id, landlordEntryId: incoming.id } });
  const source = await tx.transaction.findUniqueOrThrow({ where: { id: row.sourceId }, select: { payeeAmount: true } });
  const allocated = await tx.landlordDisbursement.aggregate({ where: { sourceId: row.sourceId, status: 'successful' }, _sum: { grossKobo: true } });
  if (source.payeeAmount && allocated._sum.grossKobo === source.payeeAmount) await tx.transaction.update({ where: { id: row.sourceId }, data: { status: 'released' } });
  return completed;
}

export async function GET(request: NextRequest) {
  const auth = await withAuth(request, ['estate_manager', 'admin']);
  if (auth instanceof NextResponse) return auth;
  const url = new URL(request.url);
  try {
    if (url.searchParams.get('view') === 'history' || (url.searchParams.get('view') === 'approvals' && auth.user.role === 'admin')) {
      const approvals = url.searchParams.get('view') === 'approvals';
      const page = Math.max(1, Math.min(100000, Math.floor(Number(url.searchParams.get('page')) || 1)));
      const status = url.searchParams.get('status') || undefined;
      const q = (url.searchParams.get('q') || '').trim().slice(0, 100);
      const [users, transactions] = q ? await Promise.all([
        prisma.user.findMany({ where: { fullName: { contains: q, mode: 'insensitive' } }, select: { id: true }, take: 50 }),
        prisma.transaction.findMany({ where: { OR: [{ reference: { contains: q, mode: 'insensitive' } }, { listing: { title: { contains: q, mode: 'insensitive' } } }] }, select: { id: true }, take: 50 }),
      ]) : [[], []];
      const where: Prisma.LandlordDisbursementWhereInput = { ...(approvals ? {} : { managerId: auth.user.id }),
        ...(status ? { status } : approvals ? { status: 'awaiting_approval' } : {}),
        ...(q ? { OR: [{ reference: { contains: q, mode: 'insensitive' } }, { narrative: { contains: q, mode: 'insensitive' } }, { landlordId: { in: users.map(x => x.id) } }, { sourceId: { in: transactions.map(x => x.id) } }] } : {}) };
      const [rows, total] = await prisma.$transaction([
        prisma.landlordDisbursement.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * 20, take: 20 }),
        prisma.landlordDisbursement.count({ where }),
      ]);
      const [sources, landlords, initiators, approvers, entries] = await Promise.all([
        prisma.transaction.findMany({ where: { id: { in: rows.map(x => x.sourceId) } }, select: { id: true, reference: true, listing: { select: { title: true } }, property: { select: { name: true } } } }),
        prisma.user.findMany({ where: { id: { in: rows.map(x => x.landlordId) } }, select: { id: true, fullName: true } }),
        prisma.user.findMany({ where: { id: { in: rows.map(x => x.initiatedById) } }, select: { id: true, fullName: true } }),
        prisma.user.findMany({ where: { id: { in: rows.map(x => x.approvedById).filter((x): x is string => !!x) } }, select: { id: true, fullName: true } }),
        prisma.walletTransaction.findMany({ where: { OR: [
          { id: { in: rows.flatMap(x => [x.managerEntryId, x.landlordEntryId]).filter((x): x is string => !!x) } },
          { reference: { in: rows.filter(x => x.status === 'reversed').flatMap(x => [`${x.reference}-REV-OUT`, `${x.reference}-REV-IN`]) } },
        ] }, select: { id: true, reference: true, amount: true, status: true, openingBalance: true, closingBalance: true } }),
      ]);
      return NextResponse.json({ items: rows.map(row => {
        const out = entries.find(x => x.id === row.managerEntryId);
        const incoming = entries.find(x => x.id === row.landlordEntryId);
        const expected = naira(row.netKobo);
        const originalMatched = row.status === 'successful' || row.status === 'reversed'
          ? !!out && !!incoming && out.status === 'success' && incoming.status === 'success'
            && out.amount.equals(expected) && incoming.amount.equals(expected)
            && out.openingBalance.minus(out.closingBalance).equals(expected)
            && incoming.closingBalance.minus(incoming.openingBalance).equals(expected)
          : null;
        const reversalOut = entries.find(x => x.reference === `${row.reference}-REV-OUT`);
        const reversalIn = entries.find(x => x.reference === `${row.reference}-REV-IN`);
        const reconciled = row.status === 'reversed' ? !!originalMatched && !!reversalOut && !!reversalIn
          && reversalOut.status === 'success' && reversalIn.status === 'success'
          && reversalOut.amount.equals(expected) && reversalIn.amount.equals(expected)
          && reversalOut.openingBalance.minus(reversalOut.closingBalance).equals(expected)
          && reversalIn.closingBalance.minus(reversalIn.openingBalance).equals(expected)
          : originalMatched;
        return { ...publicDisbursement(row), reconciled, sourceReference: sources.find(x => x.id === row.sourceId)?.reference ?? row.sourceId,
        property: sources.find(x => x.id === row.sourceId)?.property?.name ?? sources.find(x => x.id === row.sourceId)?.listing?.title ?? 'Property',
        landlordName: landlords.find(x => x.id === row.landlordId)?.fullName ?? 'Landlord',
        initiatedByName: initiators.find(x => x.id === row.initiatedById)?.fullName ?? 'User',
        approvedByName: approvers.find(x => x.id === row.approvedById)?.fullName ?? null };
      }), total, page, pages: Math.ceil(total / 20) });
    }
    const [wallet, pending] = await Promise.all([
      prisma.wallet.findUnique({ where: { userId: auth.user.id } }),
      prisma.landlordDisbursement.aggregate({ where: { managerId: auth.user.id, status: 'awaiting_approval' }, _sum: { grossKobo: true } }),
    ]);
    const sourceQuery = (url.searchParams.get('q') || '').trim().slice(0, 100);
    const sources = await prisma.transaction.findMany({ where: { type: 'rent', status: 'in_escrow', AND: [
      { OR: [
        { paystackData: { path: ['metadata', 'managedById'], equals: auth.user.id } },
        { paystackData: { path: ['managedById'], equals: auth.user.id } },
      ] },
      ...(sourceQuery ? [{ OR: [
        { id: { contains: sourceQuery, mode: 'insensitive' as const } },
        { reference: { contains: sourceQuery, mode: 'insensitive' as const } },
        { paystackRef: { contains: sourceQuery, mode: 'insensitive' as const } },
        { listing: { title: { contains: sourceQuery, mode: 'insensitive' as const } } },
        { property: { name: { contains: sourceQuery, mode: 'insensitive' as const } } },
        { payee: { fullName: { contains: sourceQuery, mode: 'insensitive' as const } } },
      ] }] : []),
    ] }, select: { id: true }, orderBy: { createdAt: 'desc' }, take: 25 });
    const items = await Promise.all(sources.map(async source => publicSource(await sourceDetails(prisma, auth.user.id, source.id))));
    const selected = url.searchParams.get('source');
    if (selected && !items.some(x => x.id === selected || x.reference === selected)) {
      const source = await prisma.transaction.findFirst({ where: { OR: [{ id: selected }, { reference: selected }, { paystackRef: selected }] }, select: { id: true } });
      if (!source) throw new DisbursementError('The requested collection reference is invalid or unavailable.', 404);
      items.unshift(publicSource(await sourceDetails(prisma, auth.user.id, source.id)));
    }
    return NextResponse.json({ items, wallet: wallet ? { balance: wallet.balance.toString(), reserved: wallet.reservedBalance.toString(), available: wallet.balance.minus(wallet.reservedBalance).toString(), pendingKobo: (pending._sum.grossKobo ?? BigInt(0)).toString(), locked: wallet.isLocked, currency: wallet.currency, refreshedAt: new Date().toISOString() } : null,
      approvalLimitKobo: approvalLimitKobo().toString(), initiatedBy: auth.user.fullName });
  } catch (error) {
    if (error instanceof DisbursementError) return fail(error);
    console.error('Disbursement data load failed', error);
    return NextResponse.json({ error: 'Could not load disbursement data. Please refresh and try again.' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const auth = await withAuth(request, ['estate_manager', 'admin']);
  if (auth instanceof NextResponse) return auth;
  let requestKey = '';
  let requested: { sourceId: string; grossKobo: bigint; narrative: string; purpose: string; internalNotes: string } | null = null;
  try {
    const body = await request.json();
    const sourceId = String(body.sourceId || '');
    const key = String(body.idempotencyKey || '');
    requestKey = key;
    const narrative = String(body.narrative || '').trim();
    const purpose = String(body.purpose || '').trim();
    const notes = String(body.internalNotes || '').trim();
    const grossKobo = toKobo(body.amount);
    requested = { sourceId, grossKobo, narrative, purpose, internalNotes: notes };
    if (body.action === 'preview') {
      const details = await sourceDetails(prisma, auth.user.id, sourceId);
      const split = calculateSettlement(details, grossKobo);
      return NextResponse.json({ split: Object.fromEntries(Object.entries(split).map(([name, value]) => [name, value.toString()])) });
    }
    if (!/^[a-f0-9-]{36}$/.test(key) || !sourceId || !narrative || narrative.length > 240 || purpose.length > 120 || notes.length > 1000) throw new DisbursementError('Complete the source and remittance details.');
    const existing = await prisma.landlordDisbursement.findUnique({ where: { idempotencyKey: key } });
    if (existing) {
      if (!matchesExistingRequest(existing, { initiatedById: auth.user.id, ...requested })) throw new DisbursementError('This request key was already used for another transaction.', 409);
      return NextResponse.json({ item: publicDisbursement(existing) });
    }
    const result = await atomic(async tx => {
      const source = await tx.transaction.findUnique({ where: { id: sourceId }, select: { payeeId: true } });
      const manager = await tx.wallet.findUnique({ where: { userId: auth.user.id } });
      const landlord = source ? await tx.wallet.findUnique({ where: { userId: source.payeeId } }) : null;
      if (!source || !manager || !landlord) throw new DisbursementError('The source or settlement wallet is unavailable.');
      await lock(tx, sourceId, manager.id, landlord.id);
      const details = await sourceDetails(tx, auth.user.id, sourceId);
      const calculated = calculateSettlement(details, grossKobo);
      const split = { grossKobo: calculated.grossKobo, retainerKobo: calculated.retainerKobo, whtKobo: calculated.whtKobo, netKobo: calculated.netKobo };
      const current = await tx.wallet.findUniqueOrThrow({ where: { id: manager.id } });
      ensureCustodyCapacity(current, grossKobo);
      const auto = !requiresApproval(auth.user.role, grossKobo);
      const row = await tx.landlordDisbursement.create({ data: { reference: `LDT-${Date.now()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
        idempotencyKey: key, sourceId, managerId: auth.user.id, landlordId: details.source.payeeId,
        destinationWalletId: landlord.id, status: auto ? 'approved' : 'awaiting_approval', ...split,
        retainerType: details.retainerType!, retainerValue: details.retainerValue!, whtRate: details.whtRate!, taxBase: details.taxBase,
        taxBaseKobo: calculated.taxBaseKobo, taxRuleVersion: details.assessment!.ruleVersion,
        whtExemption: details.assessment!.exemption, narrative,
        purpose: purpose || null, internalNotes: notes || null, initiatedById: auth.user.id,
        approvedById: auto ? auth.user.id : null, approvedAt: auto ? new Date() : null } });
      await tx.wallet.update({ where: { id: manager.id }, data: { reservedBalance: { increment: naira(grossKobo) }, version: { increment: 1 } } });
      return auto ? settle(tx, row) : row;
    });
    return NextResponse.json({ item: publicDisbursement(result) }, { status: 201 });
  } catch (error) {
    if ((error as { code?: string }).code === 'P2002' && requestKey) {
      const existing = await prisma.landlordDisbursement.findUnique({ where: { idempotencyKey: requestKey } });
      if (existing && requested && matchesExistingRequest(existing, { initiatedById: auth.user.id, ...requested })) return NextResponse.json({ item: publicDisbursement(existing) });
    }
    return fail(error);
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await withAuth(request, ['admin']);
  if (auth instanceof NextResponse) return auth;
  try {
    const body = await request.json();
    const id = String(body.id || '');
    const action = String(body.action || '');
    if (!id || !['approve', 'reject', 'reverse'].includes(action)) throw new DisbursementError('Invalid approval action.');
    const result = await atomic(async tx => {
      const row = await tx.landlordDisbursement.findUnique({ where: { id } });
      if (!row) throw new DisbursementError('Disbursement not found.', 404);
      const manager = await tx.wallet.findUnique({ where: { userId: row.managerId } });
      if (!manager) throw new DisbursementError('Custody wallet is unavailable.');
      await lock(tx, row.sourceId, manager.id, row.destinationWalletId);
      const current = await tx.landlordDisbursement.findUniqueOrThrow({ where: { id } });
      if (action === 'approve') {
        if (current.status !== 'awaiting_approval') throw new DisbursementError('This request is no longer awaiting approval.', 409);
        if (current.initiatedById === auth.user.id) throw new DisbursementError('The initiating user cannot approve this request.', 403);
        const details = await sourceDetails(tx, current.managerId, current.sourceId);
        if (details.reasons.some(reason => !reason.includes('No eligible collection balance'))) throw new DisbursementError(details.reasons[0]);
        const approved = await tx.landlordDisbursement.update({ where: { id }, data: { status: 'approved', approvedById: auth.user.id, approvedAt: new Date() } });
        return settle(tx, approved);
      }
      if (action === 'reject') {
        if (current.status !== 'awaiting_approval') throw new DisbursementError('Only pending requests can be rejected.', 409);
        const reserved = await tx.wallet.findUniqueOrThrow({ where: { id: manager.id } });
        if (reserved.reservedBalance.lt(naira(current.grossKobo))) throw new DisbursementError('The reservation must be reconciled before rejection.');
        await tx.wallet.update({ where: { id: manager.id }, data: { reservedBalance: { decrement: naira(current.grossKobo) }, version: { increment: 1 } } });
        return tx.landlordDisbursement.update({ where: { id }, data: { status: 'failed', failedReason: String(body.reason || 'Rejected by approver').slice(0, 300), approvedById: auth.user.id } });
      }
      if (current.status !== 'successful') throw new DisbursementError('Only successful transfers can be reversed.', 409);
      const landlord = await tx.wallet.findUniqueOrThrow({ where: { id: current.destinationWalletId } });
      const refreshed = await tx.wallet.findUniqueOrThrow({ where: { id: manager.id } });
      if (landlord.isLocked || refreshed.isLocked) throw new DisbursementError('A wallet is locked; resolve the hold before reversing.');
      const net = naira(current.netKobo);
      if (landlord.balance.minus(landlord.reservedBalance).lt(net) || refreshed.reservedBalance.lt(naira(current.whtKobo))) throw new DisbursementError('Wallet balances no longer permit a safe reversal.');
      const landlordClosing = landlord.balance.minus(net);
      const managerClosing = refreshed.balance.plus(net);
      await tx.wallet.update({ where: { id: landlord.id }, data: { balance: landlordClosing, version: { increment: 1 } } });
      await tx.wallet.update({ where: { id: manager.id }, data: { balance: managerClosing, reservedBalance: { decrement: naira(current.whtKobo) }, version: { increment: 1 } } });
      await tx.walletTransaction.create({ data: { walletId: landlord.id, userId: landlord.userId, reference: `${current.reference}-REV-OUT`, type: 'refund', status: 'success', amount: net, channel: 'internal_wallet', openingBalance: landlord.balance, closingBalance: landlordClosing, description: `Reversal of ${current.reference}`, meta: { flow: 'manager_disbursement_reversal', disbursementId: id, approvedById: auth.user.id } } });
      await tx.walletTransaction.create({ data: { walletId: manager.id, userId: manager.userId, reference: `${current.reference}-REV-IN`, type: 'refund', status: 'success', amount: net, channel: 'internal_wallet', openingBalance: refreshed.balance, closingBalance: managerClosing, description: `Reversal of ${current.reference}`, meta: { flow: 'manager_disbursement_reversal', disbursementId: id, approvedById: auth.user.id } } });
      const reversed = await tx.landlordDisbursement.update({ where: { id }, data: { status: 'reversed', failedReason: String(body.reason || 'Reversed by administrator').slice(0, 300) } });
      await tx.transaction.updateMany({ where: { id: current.sourceId, status: 'released' }, data: { status: 'in_escrow' } });
      return reversed;
    });
    return NextResponse.json({ item: publicDisbursement(result) });
  } catch (error) { return fail(error); }
}
