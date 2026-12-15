import { renderToStaticMarkup } from './render-localized';
import { describe, expect, it } from 'vitest';
import TenantProfileOverview from '@/app/dashboard/tenant/profile/TenantProfileOverview';
import type { TenantProfileData } from '@/app/dashboard/tenant/profile/TenantProfileClient';
import { editPath, selectedSection } from '@/app/dashboard/tenant/profile/profileSections';
import { TENANT_SECTIONS, type TenantSectionId } from '@/lib/tenant-profile/completion';

function profileWith(incomplete: TenantSectionId[]): TenantProfileData {
  const completedCount = TENANT_SECTIONS.length - incomplete.length;
  return {
    account: {
      id: 'account-id', isActive: true, fullName: 'Ada Musa', email: 'ada@example.test',
      phone: null, avatarUrl: null, idType: null, createdAt: '2026-07-01',
    },
    verification: { idVerified: true, ninVerified: false, phoneVerified: true, incomeVerified: false },
    personal: { dateOfBirth: null, gender: null, nationality: null, stateOfResidence: 'Lagos', lga: null, maritalStatus: null },
    employment: { employmentStatus: null, employmentType: null, employerName: null, jobTitle: null, yearsInEmployment: null, yearlyIncome: '' },
    financial: { otherIncomeSources: null },
    guarantor: {
      guarantorName: null, guarantorPhone: null, guarantorEmail: null, guarantorRelationship: null,
      guarantorOccupation: null, guarantorEmployer: null, guarantorAddress: null,
    },
    nextOfKin: { nokName: null, nokPhone: null, nokRelationship: null },
    address: { addressLine1: null, city: 'Yaba' },
    profileBio: null, addresses: [], emergencyContacts: [],
    preferences: {
      preferredState: null, preferredBedrooms: '', maxMonthlyBudget: '', preferredMoveInDate: null,
      pendingLeaseDuration: null, occupants: '', hasPets: null, petsDetail: null,
    },
    completion: {
      completedCount, percent: completedCount * 100 / TENANT_SECTIONS.length,
      sections: TENANT_SECTIONS.map((sectionId) => ({
        sectionId, done: !incomplete.includes(sectionId),
        missing: incomplete.includes(sectionId) ? ['Required field'] : [],
      })),
    },
  };
}

describe('Tenant profile overview', () => {
  it('links each row to its own editor and continues at the first incomplete section', () => {
    const html = renderToStaticMarkup(<TenantProfileOverview data={profileWith(['employment', 'preferences'])} />);
    const links = [...html.matchAll(/<li><a [^>]*href="([^"]+)"/g)].map((match) => match[1].replaceAll('&amp;', '&'));
    expect(links).toEqual(TENANT_SECTIONS.map(editPath));
    expect(html).toMatch(/<a [^>]*aria-label="Continue profile with Employment"[^>]*section=employment/);
    expect(html).toContain('aria-valuenow="80"');
  });

  it('hides incomplete actions when all sections are done', () => {
    const html = renderToStaticMarkup(<TenantProfileOverview data={profileWith([])} />);
    expect(html).toContain('All sections complete');
    expect(html).not.toContain('Continue profile');
    expect(html).not.toContain('Filter sections');
  });

  it('opens known sections and safely defaults legacy or invalid edit links', () => {
    for (const id of TENANT_SECTIONS) {
      expect(selectedSection(new URL(editPath(id), 'https://example.test').searchParams.get('section'))).toBe(id);
    }
    expect(selectedSection(null)).toBe('personal');
    expect(selectedSection('constructor')).toBe('personal');
  });
});
