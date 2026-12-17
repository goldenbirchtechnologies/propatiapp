import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import {
  getBusinessVerificationStatus,
  listAccessibleBusinessEntities,
  verifyBusinessWithDojah,
  type BusinessEntityType,
} from '@/lib/business-verification';

export const runtime = 'nodejs';

const entityTypes = new Set<BusinessEntityType>(['business_profile', 'organisation', 'legal_subject']);

export async function GET(request: NextRequest) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;
  const entityType = request.nextUrl.searchParams.get('entityType') as BusinessEntityType | null;
  const entityId = request.nextUrl.searchParams.get('entityId');

  try {
    if (entityType && entityId) {
      if (!entityTypes.has(entityType)) return NextResponse.json({ success: false, error: 'Invalid business entity type' }, { status: 400 });
      const verification = await getBusinessVerificationStatus({ userId: user.id, role: user.role, entityType, entityId });
      return NextResponse.json({ success: true, data: { verification } });
    }
    const entities = await listAccessibleBusinessEntities(user.id, user.role);
    return NextResponse.json({ success: true, data: { entities } });
  } catch (error) {
    if (error instanceof Error && error.message === 'BUSINESS_ENTITY_NOT_FOUND') {
      return NextResponse.json({ success: false, error: 'Business entity not found' }, { status: 404 });
    }
    console.error('Business verification status error:', error);
    return NextResponse.json({ success: false, error: 'Could not load business verification status' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const body = await request.json();
    const entityType = body?.entityType as BusinessEntityType;
    const entityId = typeof body?.entityId === 'string' ? body.entityId.trim() : '';
    if (!entityTypes.has(entityType) || !entityId) {
      return NextResponse.json({ success: false, error: 'entityType and entityId are required' }, { status: 400 });
    }

    const result = await verifyBusinessWithDojah({
      userId: user.id,
      role: user.role,
      entityType,
      entityId,
      registrationNumber: typeof body?.registrationNumber === 'string' ? body.registrationNumber : undefined,
      companyName: typeof body?.companyName === 'string' ? body.companyName : undefined,
      contactEmail: typeof body?.contactEmail === 'string' ? body.contactEmail : undefined,
      contactPhone: typeof body?.contactPhone === 'string' ? body.contactPhone : undefined,
      address: typeof body?.address === 'string' ? body.address : undefined,
    });
    return NextResponse.json({ success: true, data: result });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === 'BUSINESS_ENTITY_NOT_FOUND') return NextResponse.json({ success: false, error: 'Business entity not found' }, { status: 404 });
      if (error.message === 'CAC_RC_NUMBER_REQUIRED') return NextResponse.json({ success: false, error: 'A CAC or RC number is required' }, { status: 400 });
      if (error.message.includes('Dojah CAC lookup is not configured')) return NextResponse.json({ success: false, error: 'DOJAH_CAC_NOT_CONFIGURED', message: error.message }, { status: 503 });
    }
    console.error('Business verification error:', error);
    return NextResponse.json({ success: false, error: 'Business verification could not be completed' }, { status: 502 });
  }
}
