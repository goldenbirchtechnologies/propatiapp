// Keep the deployment-configured endpoint as a compatibility alias to the
// canonical Clerk webhook implementation. There must be one verifier and one
// user-sync policy: two handlers previously differed in raw-body verification,
// wallet provisioning, password-event tracking, and deletion lookup semantics.
export { POST } from '../../webhook/clerk/route';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
