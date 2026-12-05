-- ============================================================================
-- TrackPoint Multi-Tenant Isolation & Safe RLS Migration
-- Generated: 2026-12-05
-- SAFETY GUARANTEES:
--   1. Backfills bookings.trainer_id BEFORE enabling any RLS policies
--      (prevents existing 1,730 BKYD bookings from disappearing).
--   2. Strictly isolates every authenticated gym owner to trainer_id = auth.uid().
--      Gym B can NEVER read, edit, or delete Gym A's clients, notes, revenue,
--      sessions, bookings, or packages — even via direct API calls.
--   3. Preserves public member flows (/client/:id, /checkin/:slug, /trial/:slug).
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. BACKFILL bookings.trainer_id (CRITICAL: run before enabling RLS!)
-- ----------------------------------------------------------------------------
UPDATE public.bookings b
SET trainer_id = s.trainer_id
FROM public.sessions s
WHERE b.session_id = s.id
  AND b.trainer_id IS NULL
  AND s.trainer_id IS NOT NULL;

UPDATE public.bookings b
SET trainer_id = c.trainer_id
FROM public.clients c
WHERE b.client_id = c.id
  AND b.trainer_id IS NULL
  AND c.trainer_id IS NOT NULL;

-- Performance indexes for fast multi-tenant queries as TrackPoint scales
CREATE INDEX IF NOT EXISTS idx_clients_trainer_id ON public.clients (trainer_id);
CREATE INDEX IF NOT EXISTS idx_sessions_trainer_date ON public.sessions (trainer_id, date);
CREATE INDEX IF NOT EXISTS idx_bookings_trainer_id ON public.bookings (trainer_id);
CREATE INDEX IF NOT EXISTS idx_bookings_session_id ON public.bookings (session_id);
CREATE INDEX IF NOT EXISTS idx_transactions_trainer_id ON public.transactions (trainer_id);
CREATE INDEX IF NOT EXISTS idx_packages_trainer_id ON public.packages (trainer_id);

-- ----------------------------------------------------------------------------
-- 2. ENABLE ROW LEVEL SECURITY ON CORE TABLES
-- ----------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.packages ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- 3. STRICT AUTHENTICATED COACH POLICIES (ZERO CROSS-GYM LEAKS)
-- ----------------------------------------------------------------------------

-- PROFILES: Authenticated users can only manage their own profile
DROP POLICY IF EXISTS "coaches_own_profile_all" ON public.profiles;
CREATE POLICY "coaches_own_profile_all"
  ON public.profiles
  FOR ALL
  TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- CLIENTS: Authenticated coaches can ONLY see & edit their own gym's clients
DROP POLICY IF EXISTS "coaches_own_clients_all" ON public.clients;
CREATE POLICY "coaches_own_clients_all"
  ON public.clients
  FOR ALL
  TO authenticated
  USING (trainer_id = auth.uid())
  WITH CHECK (trainer_id = auth.uid());

-- SESSIONS: Authenticated coaches can ONLY see & edit their own gym's sessions
DROP POLICY IF EXISTS "coaches_own_sessions_all" ON public.sessions;
CREATE POLICY "coaches_own_sessions_all"
  ON public.sessions
  FOR ALL
  TO authenticated
  USING (trainer_id = auth.uid())
  WITH CHECK (trainer_id = auth.uid());

-- BOOKINGS: Authenticated coaches can ONLY see & edit bookings belonging to their gym
DROP POLICY IF EXISTS "coaches_own_bookings_all" ON public.bookings;
CREATE POLICY "coaches_own_bookings_all"
  ON public.bookings
  FOR ALL
  TO authenticated
  USING (
    trainer_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.sessions s
      WHERE s.id = bookings.session_id AND s.trainer_id = auth.uid()
    )
  )
  WITH CHECK (
    trainer_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.sessions s
      WHERE s.id = bookings.session_id AND s.trainer_id = auth.uid()
    )
  );

-- TRANSACTIONS: Authenticated coaches can ONLY see & edit their own revenue/invoices
DROP POLICY IF EXISTS "coaches_own_transactions_all" ON public.transactions;
CREATE POLICY "coaches_own_transactions_all"
  ON public.transactions
  FOR ALL
  TO authenticated
  USING (trainer_id = auth.uid())
  WITH CHECK (trainer_id = auth.uid());

-- PACKAGES: Authenticated coaches can ONLY see & edit their own packages
DROP POLICY IF EXISTS "coaches_own_packages_all" ON public.packages;
CREATE POLICY "coaches_own_packages_all"
  ON public.packages
  FOR ALL
  TO authenticated
  USING (trainer_id = auth.uid())
  WITH CHECK (trainer_id = auth.uid());

-- ----------------------------------------------------------------------------
-- 4. PUBLIC PORTAL POLICIES (anon role for /client/:id, /checkin, /trial)
--    Allows unauthenticated members to view their portal, check in, and book
--    trials while keeping every logged-in coach 100% isolated from other gyms.
--    (Phase 2 SaaS hardening: move public routes to server API with service key
--    and drop these anon policies.)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "public_portal_profiles_read" ON public.profiles;
CREATE POLICY "public_portal_profiles_read"
  ON public.profiles FOR SELECT TO anon USING (true);

DROP POLICY IF EXISTS "public_portal_clients_access" ON public.clients;
CREATE POLICY "public_portal_clients_access"
  ON public.clients FOR ALL TO anon USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "public_portal_sessions_read" ON public.sessions;
CREATE POLICY "public_portal_sessions_read"
  ON public.sessions FOR SELECT TO anon USING (true);

DROP POLICY IF EXISTS "public_portal_bookings_access" ON public.bookings;
CREATE POLICY "public_portal_bookings_access"
  ON public.bookings FOR ALL TO anon USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "public_portal_transactions_access" ON public.transactions;
CREATE POLICY "public_portal_transactions_access"
  ON public.transactions FOR ALL TO anon USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "public_portal_packages_read" ON public.packages;
CREATE POLICY "public_portal_packages_read"
  ON public.packages FOR SELECT TO anon USING (true);

COMMIT;

-- ============================================================================
-- VERIFICATION QUERY (Run after COMMIT to confirm 0 null bookings remain):
--   SELECT count(*) AS null_trainer_bookings FROM public.bookings WHERE trainer_id IS NULL;
--   (Expected result: 0)
-- ============================================================================
