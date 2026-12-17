import { prisma } from '@/lib/prisma';
import {
  assessStampDuty,
  leaseTermMonths,
  resolveAuthority,
  resolveInstrument,
  resolvePayerIdentity,
  type StampDutyAssessment,
  type AuthorityConfig,
  type PayerIdentity,
} from '@/lib/stamp-duty';
import { getVerifiedPayerIdentity } from '@/lib/verified-identity';
import { hasVerifiedCredentialForParty } from '@/lib/credential-broker';

export interface AgreementStampDutyContext {
  agreement: {
    id: string;
    type: string;
    status: string;
    landlordId: string;
    tenantId: string;
    rentAmount: unknown;
    startDate: Date | null;
    endDate: Date | null;
    jurisdictionState: string | null;
    listing: { address: string; area: string; state: string; listingType: string | null };
    landlord: { id: string; fullName: string; email: string; phone: string | null };
    tenant: { id: string; fullName: string; email: string; phone: string | null };
  };
  assessment: StampDutyAssessment;
  authority: AuthorityConfig;
  payer: PayerIdentity;
  /** Payer for each side, so either party can settle the duty. */
  payers: { landlord: PayerIdentity; tenant: PayerIdentity };
  /** Whether each side's payer name came from a verified identity. */
  identityVerified: { landlord: boolean; tenant: boolean };
  /** Official NRS/ISDS assessment requires TIN readiness for each party. */
  taxIdVerified: { landlord: boolean; tenant: boolean };
  /** The liable party named on a lease or conveyance. */
  liableSide: 'tenant' | 'landlord';
  /** True when either contracting party is a verified corporate entity. */
  corporateParty: boolean;
  propertyAddress: string;
  alreadyStamped: boolean;
  existingStatus: string | null;
  existingRrr: string | null;
}

/**
 * Load an agreement and assess the stamp duty payable on it: instrument,
 * basis, rate, taxable amount, collecting authority and who is named on the
 * certificate.
 *
 * Returns null when the agreement does not exist.
 */
export async function loadStampDutyContext(
  agreementId: string
): Promise<AgreementStampDutyContext | null> {
  const agreement = await prisma.agreement.findUnique({
    where: { id: agreementId },
    select: {
      id: true,
      type: true,
      status: true,
      landlordId: true,
      tenantId: true,
      rentAmount: true,
      rentPeriod: true,
      startDate: true,
      endDate: true,
      jurisdictionState: true,
      listing: { select: { address: true, area: true, state: true, listingType: true } },
      landlord: {
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
          businessProfiles: {
            select: { companyName: true, rcNumber: true, verified: true },
            take: 1,
          },
        },
      },
      tenant: {
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
          businessProfiles: {
            select: { companyName: true, rcNumber: true, verified: true },
            take: 1,
          },
        },
      },
      stampDuty: { select: { status: true, remitaRrr: true } },
    },
  });

  if (!agreement) return null;

  const state = agreement.jurisdictionState?.trim() || agreement.listing.state;
  const listingType = agreement.listing.listingType;

  // The certificate names a person, so the name on it should be the one the
  // identity provider confirmed — not whatever was typed into the profile.
  // Unverified participants fall back to their profile details unchanged.
  const [landlordIdentity, tenantIdentity] = await Promise.all([
    getVerifiedPayerIdentity(agreement.landlordId),
    getVerifiedPayerIdentity(agreement.tenantId),
  ]);
  const [landlordTaxId, tenantTaxId] = await Promise.all([
    hasVerifiedCredentialForParty(agreement.landlordId, 'tin'),
    hasVerifiedCredentialForParty(agreement.tenantId, 'tin'),
  ]);

  const landlordPerson = withVerifiedIdentity(agreement.landlord, landlordIdentity);
  const tenantPerson = withVerifiedIdentity(agreement.tenant, tenantIdentity);

  const landlordPayer = resolvePayerIdentity({
    person: landlordPerson,
    businessProfile: agreement.landlord.businessProfiles[0] ?? null,
    agreementType: agreement.type,
    listingType,
  });
  const tenantPayer = resolvePayerIdentity({
    person: tenantPerson,
    businessProfile: agreement.tenant.businessProfiles[0] ?? null,
    agreementType: agreement.type,
    listingType,
  });

  // The lessee/transferee is the statutory payer. The other party may fund
  // the payment, but that must not change the liable name on the assessment.
  const payer = tenantPayer;

  const instrument = resolveInstrument({
    agreementType: agreement.type,
    payerType: payer.type,
    listingType,
  });

  const months = leaseTermMonths(agreement.startDate, agreement.endDate);
  const amount = Number(agreement.rentAmount ?? 0);
  const period = agreement.rentPeriod?.trim().toLowerCase() || 'annually';
  const factors: Record<string, number> = {
    monthly: 12,
    quarterly: 4,
    annually: 1,
    yearly: 1,
    annual: 1,
    weekly: 52,
    nightly: 365,
    daily: 365,
  };
  const nights =
    agreement.startDate && agreement.endDate
      ? Math.ceil((agreement.endDate.getTime() - agreement.startDate.getTime()) / 86400000)
      : 0;
  const annualRent = agreement.type === 'sale' ? amount : amount * (factors[period] ?? 0);
  const total =
    agreement.type === 'sale'
      ? amount
      : agreement.type === 'short_let' && ['nightly', 'daily'].includes(period)
        ? amount * Math.max(0, nights)
        : undefined;

  const assessment = assessStampDuty({
    instrument,
    annualRent,
    leaseTermMonths: months,
    total,
  });

  // The authority follows the parties to the instrument, not the person who
  // advances the payment. A company/individual instrument is administered by
  // NRS; an individual-to-individual instrument is handled by the relevant
  // state revenue service.
  const corporateParty = landlordPayer.type === 'corporate' || tenantPayer.type === 'corporate';
  const authority = resolveAuthority(state, corporateParty);

  return {
    agreement: {
      id: agreement.id,
      type: agreement.type,
      status: agreement.status,
      landlordId: agreement.landlordId,
      tenantId: agreement.tenantId,
      rentAmount: agreement.rentAmount,
      startDate: agreement.startDate,
      endDate: agreement.endDate,
      jurisdictionState: state ?? null,
      listing: agreement.listing,
      landlord: {
        id: agreement.landlord.id,
        fullName: landlordPerson.fullName,
        email: landlordPerson.email,
        phone: landlordPerson.phone,
      },
      tenant: {
        id: agreement.tenant.id,
        fullName: tenantPerson.fullName,
        email: tenantPerson.email,
        phone: tenantPerson.phone,
      },
    },
    assessment,
    authority,
    payer,
    payers: { landlord: landlordPayer, tenant: tenantPayer },
    liableSide: agreement.type === 'sale' ? 'tenant' : 'tenant',
    corporateParty,
    identityVerified: {
      landlord: Boolean(landlordIdentity?.verified),
      tenant: Boolean(tenantIdentity?.verified),
    },
    taxIdVerified: { landlord: landlordTaxId, tenant: tenantTaxId },
    propertyAddress: [agreement.listing.address, agreement.listing.area, agreement.listing.state]
      .filter(Boolean)
      .join(', '),
    alreadyStamped: agreement.stampDuty?.status === 'issued',
    existingStatus: agreement.stampDuty?.status ?? null,
    existingRrr: agreement.stampDuty?.remitaRrr ?? null,
  };
}

type PersonDetails = { fullName: string; email: string; phone: string | null };

/**
 * Overlay a verified identity onto the profile record.
 *
 * Only fields the provider actually confirmed are replaced, so a partial
 * verification cannot blank out details the user already supplied.
 */
function withVerifiedIdentity<T extends PersonDetails>(
  person: T,
  identity: Awaited<ReturnType<typeof getVerifiedPayerIdentity>>
): T {
  if (!identity?.verified) return person;

  return {
    ...person,
    fullName: identity.fullName || person.fullName,
    email: identity.email || person.email,
    phone: identity.phone || person.phone,
  };
}
