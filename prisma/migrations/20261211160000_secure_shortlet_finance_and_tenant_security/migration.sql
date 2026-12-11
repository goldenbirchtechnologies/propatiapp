-- These records are accessed through authenticated server routes using Prisma.
-- Keep them unavailable to the Supabase Data API browser roles.
ALTER TABLE public.shortlet_owner_settlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shortlet_expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shortlet_security_deposits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shortlet_commission_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_mfa ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_security_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_trusted_devices ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.shortlet_owner_settlements FROM anon, authenticated;
REVOKE ALL ON TABLE public.shortlet_expenses FROM anon, authenticated;
REVOKE ALL ON TABLE public.shortlet_security_deposits FROM anon, authenticated;
REVOKE ALL ON TABLE public.shortlet_commission_rules FROM anon, authenticated;
REVOKE ALL ON TABLE public.user_mfa FROM anon, authenticated;
REVOKE ALL ON TABLE public.user_security_events FROM anon, authenticated;
REVOKE ALL ON TABLE public.user_trusted_devices FROM anon, authenticated;
