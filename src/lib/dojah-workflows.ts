/**
 * Role-aware Dojah EasyOnboard configuration.
 *
 * The actual checks are configured inside Dojah. These definitions make the
 * selected flow explicit in PropatiBox and keep the browser from choosing a
 * weaker flow for the signed-in user's role.
 */

export type DojahRole = 'tenant' | 'landlord' | 'agent' | 'estate_manager' | 'admin';

export type DojahRequirement = {
  id: string;
  label: string;
  description: string;
  source: 'dojah' | 'review' | 'conditional';
};

export type DojahWorkflow = {
  role: DojahRole;
  key: string;
  title: string;
  description: string;
  widgetId?: string;
  requirements: readonly DojahRequirement[];
};

function getWidgetId(role: DojahRole): string | undefined {
  switch (role) {
    case 'tenant':
      return process.env.NEXT_PUBLIC_DOJAH_TENANT_WIDGET_ID;
    case 'landlord':
      return process.env.NEXT_PUBLIC_DOJAH_LANDLORD_WIDGET_ID;
    case 'agent':
      return process.env.NEXT_PUBLIC_DOJAH_AGENT_WIDGET_ID;
    case 'estate_manager':
      return process.env.NEXT_PUBLIC_DOJAH_ESTATE_MANAGER_WIDGET_ID;
    case 'admin':
      return process.env.NEXT_PUBLIC_DOJAH_ADMIN_WIDGET_ID;
  }
}

const WORKFLOW_DEFINITIONS: Record<DojahRole, Omit<DojahWorkflow, 'role' | 'widgetId'>> = {
  tenant: {
    key: 'tenant_identity',
    title: 'Tenant identity verification',
    description: 'Verify the tenant with a government identity check before agreements and rent payments are enabled.',
    requirements: [
      { id: 'government_identity', label: 'Government identity', description: 'Dojah-hosted identity verification', source: 'dojah' },
      { id: 'liveness', label: 'Liveness', description: 'Only when enabled by the tenant flow or required for a higher-risk action', source: 'conditional' },
      { id: 'settlement_bvn', label: 'Settlement BVN', description: 'Only when Paystack requires it for the tenant payout account', source: 'conditional' },
    ],
  },
  landlord: {
    key: 'landlord_identity',
    title: 'Landlord identity verification',
    description: 'Verify the landlord or authorised representative before property and settlement actions are unlocked.',
    requirements: [
      { id: 'government_identity', label: 'Government identity', description: 'Dojah-hosted identity verification', source: 'dojah' },
      { id: 'liveness', label: 'Liveness', description: 'Only when enabled by the landlord flow or required for a higher-risk action', source: 'conditional' },
      { id: 'business_kyb', label: 'Business details', description: 'CAC and TIN are collected only if the landlord is acting for a registered entity', source: 'conditional' },
    ],
  },
  agent: {
    key: 'agent_identity',
    title: 'Agent identity verification',
    description: 'Verify the agent first; professional credentials and agency details can then be reviewed separately.',
    requirements: [
      { id: 'government_identity', label: 'Government identity', description: 'Dojah-hosted identity verification', source: 'dojah' },
      { id: 'liveness', label: 'Liveness', description: 'Only when enabled by the agent flow or required for a higher-risk action', source: 'conditional' },
      { id: 'professional_review', label: 'Professional credentials', description: 'License or agency documents are reviewed separately by PropatiBox', source: 'review' },
      { id: 'settlement_bvn', label: 'Settlement BVN', description: 'Only when Paystack requires it for the agent payout account', source: 'conditional' },
    ],
  },
  estate_manager: {
    key: 'estate_manager_representative_identity',
    title: 'Estate manager representative identity',
    description: 'Verify the authorised representative first; the registered business is approved separately through an entity-linked KYB flow.',
    requirements: [
      { id: 'representative_identity', label: 'Representative identity', description: 'Dojah-hosted identity verification for the person operating the account', source: 'dojah' },
      { id: 'business_kyb', label: 'Business details', description: 'Complete the separate entity-linked Dojah flow for CAC/RC and TIN when the operator is corporate', source: 'dojah' },
      { id: 'liveness', label: 'Liveness', description: 'Configured by the estate-manager flow or required for a higher-risk action', source: 'conditional' },
      { id: 'authorised_members', label: 'Authorised members', description: 'Additional directors or signatories are verified as separate people when required', source: 'review' },
    ],
  },
  admin: {
    key: 'admin_staff_identity',
    title: 'Admin staff identity verification',
    description: 'Verify staff identity before privileged administration and support actions are enabled.',
    requirements: [
      { id: 'government_identity', label: 'Government identity', description: 'Dojah-hosted identity verification', source: 'dojah' },
      { id: 'liveness', label: 'Liveness', description: 'Configured by the admin flow or required for a higher-risk action', source: 'conditional' },
    ],
  },
};

export function getDojahWorkflow(role: string | null | undefined): DojahWorkflow | null {
  if (!role || !Object.prototype.hasOwnProperty.call(WORKFLOW_DEFINITIONS, role)) return null;
  const typedRole = role as DojahRole;
  return {
    role: typedRole,
    ...WORKFLOW_DEFINITIONS[typedRole],
    widgetId: getWidgetId(typedRole),
  };
}

