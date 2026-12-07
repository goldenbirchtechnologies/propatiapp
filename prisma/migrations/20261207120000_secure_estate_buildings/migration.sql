-- Estate data is accessed through authorized server routes (Clerk + Prisma).
-- Do not expose it to anonymous or authenticated Supabase Data API clients.
ALTER TABLE public.buildings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.building_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.building_inspections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.building_activity ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.property_imports ENABLE ROW LEVEL SECURITY;
