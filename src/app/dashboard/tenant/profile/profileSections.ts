import {
  BriefcaseBusiness, ContactRound, Handshake, HeartHandshake, House, IdCard,
  MapPinHouse, PhoneCall, UserRound, Wallet, type LucideIcon,
} from 'lucide-react';
import { TENANT_SECTIONS, type TenantSectionId } from '@/lib/tenant-profile/completion';

export const PROFILE_PATH = '/dashboard/tenant/profile';
export const VERIFICATION_PATH = '/dashboard/tenant/verification';

export function editPath(id: TenantSectionId) {
  return `${PROFILE_PATH}?edit=1&section=${id}`;
}

export function selectedSection(value: string | null): TenantSectionId {
  return TENANT_SECTIONS.find((id) => id === value) ?? 'personal';
}

export const sectionInfo: Record<TenantSectionId, {
  label: string;
  description: string;
  icon: LucideIcon;
}> = {
  personal: { label: 'Personal details', description: 'Date of birth, nationality and residence', icon: UserRound },
  identity: { label: 'Identity verification', description: 'Government ID and verification status', icon: IdCard },
  employment: { label: 'Employment', description: 'Employment status, job title and income', icon: BriefcaseBusiness },
  financial: { label: 'Other income', description: 'Additional sources of income', icon: Wallet },
  guarantor: { label: 'Guarantor', description: 'Contact details for your guarantor', icon: Handshake },
  nextOfKin: { label: 'Next of kin', description: 'Your nominated contact and relationship', icon: HeartHandshake },
  addressHistory: { label: 'Address history', description: 'Current and previous addresses', icon: MapPinHouse },
  emergencyContacts: { label: 'Emergency contacts', description: 'Who to call in an emergency', icon: PhoneCall },
  preferences: { label: 'Rental preferences', description: 'Location, budget and move-in date', icon: House },
  verification: { label: 'Contact details', description: 'Name, phone number, address and bio', icon: ContactRound },
};
