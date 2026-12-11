export type SupportRole = 'tenant' | 'landlord' | 'agent' | 'estate_manager' | 'admin';

export const SUPPORT_DEPARTMENTS = [
  { slug: 'account-identity', key: 'account_identity', label: 'Account & identity', description: 'Sign-in, profile, verification and privacy controls.', keywords: ['login', 'password', 'identity', 'account'] },
  { slug: 'properties-listings', key: 'properties_listings', label: 'Properties & listings', description: 'Create, verify, publish and manage property listings.', keywords: ['listing', 'property', 'publish', 'photos'] },
  { slug: 'property-discovery', key: 'property_discovery', label: 'Property discovery', description: 'Search, saved properties, enquiries and recommendations.', keywords: ['search', 'saved', 'enquiry', 'find'] },
  { slug: 'tenancy-agreements', key: 'tenancy_agreements', label: 'Tenancy & agreements', description: 'Applications, agreements, renewals and move-in records.', keywords: ['rent', 'lease', 'agreement', 'renewal'] },
  { slug: 'payments-finance', key: 'payments_finance', label: 'Payments & finance', description: 'Rent payments, receipts, refunds and billing questions.', keywords: ['payment', 'receipt', 'refund', 'billing'] },
  { slug: 'maintenance-facilities', key: 'maintenance_facilities', label: 'Maintenance & facilities', description: 'Repairs, work orders, inspections and property facilities.', keywords: ['repair', 'maintenance', 'work order', 'inspection'] },
  { slug: 'shortlet-reservations', key: 'shortlet_reservations', label: 'Short-let & reservations', description: 'Bookings, availability, check-in, cancellations and refunds.', keywords: ['booking', 'reservation', 'shortlet', 'check-in'] },
  { slug: 'legal-documentation', key: 'legal_documentation', label: 'Legal & documentation', description: 'Documents, signatures, e-stamping and legal workflows.', keywords: ['document', 'signature', 'stamp', 'legal'] },
  { slug: 'business-organisation', key: 'business_organisation', label: 'Business & organisation', description: 'Teams, permissions, portfolios, subscriptions and integrations.', keywords: ['organisation', 'team', 'staff', 'permissions'] },
  { slug: 'technical-support', key: 'technical_support', label: 'Technical support', description: 'Platform errors, uploads, performance and integrations.', keywords: ['error', 'upload', 'browser', 'bug'] },
  { slug: 'privacy-compliance', key: 'privacy_compliance', label: 'Privacy & compliance', description: 'Data access, correction, deletion and security questions.', keywords: ['privacy', 'data', 'security', 'delete'] },
  { slug: 'safety-fraud-disputes', key: 'safety_fraud_disputes', label: 'Safety, fraud & disputes', description: 'Report suspicious activity, misconduct and serious complaints.', keywords: ['fraud', 'safety', 'dispute', 'report'] },
] as const;

export type SupportDepartmentKey = (typeof SUPPORT_DEPARTMENTS)[number]['key'];

export const SUPPORT_ARTICLES = [
  { slug: 'update-your-propatibox-profile', title: 'Update your PropatiBox profile', excerpt: 'Keep your contact details and role information current so important property activity reaches you.', department: 'account_identity', roles: ['tenant', 'landlord', 'agent', 'estate_manager', 'admin'] as SupportRole[], readingTimeMinutes: 2, popular: true, content: ['Open Account and profile from the dashboard menu.', 'Review your contact details, time zone and notification preferences.', 'Save changes, then complete any verification steps shown in the verification centre.'] },
  { slug: 'publish-a-property-listing', title: 'Publish a property listing', excerpt: 'A checklist for preparing property details, images and ownership information before publishing.', department: 'properties_listings', roles: ['landlord', 'agent', 'estate_manager', 'admin'] as SupportRole[], readingTimeMinutes: 4, popular: true, content: ['Add the property address, type, pricing and availability.', 'Upload clear photos and the documents requested for verification.', 'Submit the listing for review. A listing becomes visible only after the required checks pass.'] },
  { slug: 'find-a-property-with-search', title: 'Find a property with search and filters', excerpt: 'Use location, budget, property type and saved properties to narrow your search.', department: 'property_discovery', roles: ['tenant', 'agent', 'landlord', 'admin'] as SupportRole[], readingTimeMinutes: 3, popular: true, content: ['Start with a city or area, then add only the filters that matter most.', 'Open a listing to review its verification status, pricing and availability.', 'Save properties you want to compare later or send an enquiry to the responsible contact.'] },
  { slug: 'understand-tenancy-agreements', title: 'Understand your tenancy agreement workflow', excerpt: 'See what happens from application approval through signatures and agreement downloads.', department: 'tenancy_agreements', roles: ['tenant', 'landlord', 'agent', 'estate_manager', 'admin'] as SupportRole[], readingTimeMinutes: 4, popular: true, content: ['Review the agreement details and any required supporting information.', 'Each signing party completes their own signature step.', 'Once all required signatures are recorded, the finalized agreement and any available certificate can be downloaded from Documents.'] },
  { slug: 'payment-not-showing-as-complete', title: 'A payment is not showing as complete', excerpt: 'What to check when a rent or service payment is pending, failed or missing a receipt.', department: 'payments_finance', roles: ['tenant', 'landlord', 'agent', 'estate_manager', 'admin'] as SupportRole[], readingTimeMinutes: 3, popular: true, content: ['Open Rent & Payments and copy the transaction reference.', 'Check the payment status and your bank or Paystack confirmation.', 'If the status has not updated, create a support ticket and include the transaction reference so the team can investigate without asking you to re-enter it.'] },
  { slug: 'report-a-maintenance-problem', title: 'Report and track a maintenance problem', excerpt: 'Create a repair request with the evidence and access details a property team needs.', department: 'maintenance_facilities', roles: ['tenant', 'landlord', 'agent', 'estate_manager', 'admin'] as SupportRole[], readingTimeMinutes: 3, popular: true, content: ['Open Maintenance and choose the affected property or unit.', 'Describe the issue, when it started and whether it affects other people.', 'Add photos where useful, then follow the activity timeline for assignment, progress and resolution.'] },
  { slug: 'manage-a-short-let-reservation', title: 'Manage a short-let reservation', excerpt: 'Review booking status, check-in information, cancellations and refunds in one place.', department: 'shortlet_reservations', roles: ['tenant', 'landlord', 'agent', 'estate_manager', 'admin'] as SupportRole[], readingTimeMinutes: 3, popular: false, content: ['Open Reservations to see the booking timeline and payment status.', 'Use the booking actions that are available for the current status.', 'For a booking problem, start a support ticket from the booking details so the reservation reference is attached.'] },
  { slug: 'keep-documents-private', title: 'How PropatiBox protects document access', excerpt: 'Sensitive identity and screening documents are visible only to authorised people in the workflow.', department: 'privacy_compliance', roles: ['tenant', 'landlord', 'agent', 'estate_manager', 'admin'] as SupportRole[], readingTimeMinutes: 3, popular: true, content: ['Documents are stored through the platform’s authenticated document workflows.', 'Access is limited by the record, organisation and role permissions that apply to the workflow.', 'If you believe a document is visible to the wrong person, report it through Safety, fraud & disputes and do not upload extra copies.'] },
  { slug: 'report-a-suspicious-listing', title: 'Report a suspicious listing or account', excerpt: 'Use confidential reporting when a property, payment request or identity claim appears unsafe.', department: 'safety_fraud_disputes', roles: ['tenant', 'landlord', 'agent', 'estate_manager', 'admin'] as SupportRole[], readingTimeMinutes: 2, popular: true, content: ['Open the listing or account context if it is still available.', 'Choose Report a problem and describe what you observed without sharing passwords or one-time codes.', 'The report is routed to the authorised review workflow. Serious safety concerns should also be reported to the appropriate local emergency service.'] },
  { slug: 'resolve-dashboard-errors', title: 'Resolve common dashboard errors', excerpt: 'A short checklist for login problems, failed uploads and browser compatibility issues.', department: 'technical_support', roles: ['tenant', 'landlord', 'agent', 'estate_manager', 'admin'] as SupportRole[], readingTimeMinutes: 3, popular: false, content: ['Refresh the page and confirm that your connection is stable.', 'Try a current version of Chrome, Edge or Safari with extensions disabled for the test.', 'If the issue continues, create a ticket with the page URL, the action you took and a screenshot that does not contain sensitive documents.'] },
  { slug: 'invite-a-team-member', title: 'Invite a team member to an organisation', excerpt: 'Add staff with the least access they need to manage an organisation portfolio.', department: 'business_organisation', roles: ['estate_manager', 'landlord', 'admin'] as SupportRole[], readingTimeMinutes: 3, popular: false, content: ['Open your organisation settings and choose Team management.', 'Invite the person by email and choose the role and property scope they need.', 'Review access regularly and revoke invitations or memberships that are no longer required.'] },
  { slug: 'e-stamping-and-legal-workflows', title: 'E-stamping and legal workflow support', excerpt: 'Understand where platform workflow support ends and independent legal advice begins.', department: 'legal_documentation', roles: ['tenant', 'landlord', 'agent', 'estate_manager', 'admin'] as SupportRole[], readingTimeMinutes: 4, popular: false, content: ['Use Documents and Agreements to review the current workflow status.', 'Platform support can explain how a document moves through the product and whether an integration is available.', 'PropatiBox support does not provide legal representation or legal advice; contact an authorised legal professional for advice on your circumstances.'] },
] as const;

export const SUPPORT_FAQS = [
  { question: 'How do I contact support about a payment?', answer: 'Open the payment record and use its support action when available. The transaction reference is attached to the request so you do not have to re-enter it.', department: 'payments_finance' },
  { question: 'Can I reopen a resolved support request?', answer: 'Eligible resolved requests can be reopened from the ticket detail page. If the request is closed, start a new ticket and reference the previous ticket number.', department: 'technical_support' },
  { question: 'Who can see my screening information?', answer: 'Screening details are limited to authorised participants in the screening workflow and approved platform staff. Support should never ask you to share identity documents in a public message.', department: 'privacy_compliance' },
  { question: 'What should I do if a listing looks fraudulent?', answer: 'Use the listing report action or create a confidential Safety, fraud & disputes ticket. Do not send money or identity documents until the issue is reviewed.', department: 'safety_fraud_disputes' },
  { question: 'Can support give me legal advice?', answer: 'No. Support can explain product workflows and document status, but it is not a legal service and cannot advise on your legal position.', department: 'legal_documentation' },
  { question: 'What files can I attach to a ticket?', answer: 'Attach only relevant screenshots, photos or documents that are necessary to investigate the issue. Do not attach passwords, one-time codes or identity documents unless an authorised workflow explicitly requests them.', department: 'account_identity' },
] as const;

export function getDepartmentBySlug(slug: string) {
  return SUPPORT_DEPARTMENTS.find((department) => department.slug === slug);
}

export function getDepartmentLabel(key: string) {
  return SUPPORT_DEPARTMENTS.find((department) => department.key === key)?.label ?? key.replaceAll('_', ' ');
}

export function getRoleSupportDescription(role: string, firstName?: string | null) {
  const name = firstName?.trim() ? ` ${firstName.trim().split(' ')[0]}` : '';
  const descriptions: Record<string, string> = {
    tenant: `Good to see you${name}. Find answers about your tenancy, payments, maintenance and reservations.`,
    landlord: `Good to see you${name}. Get help with listings, tenants, rent collection and property operations.`,
    agent: `Good to see you${name}. Find guidance for listings, clients, viewings, commissions and verification.`,
    estate_manager: `Good to see you${name}. Get help with portfolios, teams, maintenance, tenants and reports.`,
    admin: `Good to see you${name}. Review platform guidance and route operational requests to the right team.`,
  };
  return descriptions[role] ?? 'Find clear guidance for your PropatiBox account and property workflows.';
}

export function getSupportArticlesForRole(role: string, query = '', department?: string) {
  const normalized = query.trim().toLowerCase();
  return SUPPORT_ARTICLES.filter((article) => {
    const roleMatch = article.roles.includes(role as SupportRole) || role === 'admin';
    const departmentMatch = !department || article.department === department;
    const text = `${article.title} ${article.excerpt} ${article.department} ${article.content.join(' ')}`.toLowerCase();
    return roleMatch && departmentMatch && (!normalized || text.includes(normalized));
  });
}

export function getSupportArticle(slug: string, role: string) {
  const article = SUPPORT_ARTICLES.find((candidate) => candidate.slug === slug);
  if (!article) return null;
  if (role !== 'admin' && !article.roles.includes(role as SupportRole)) return null;
  return article;
}
