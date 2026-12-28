-- ============================================================================
-- MIGRATION 026: MASTER SECURITY AUDIT, PERFORMANCE INDEXES & MULTILINGUAL CMS
-- ============================================================================
-- Safe, idempotent, non-destructive migration preserving all existing
-- production data, 4-Admin RBAC tables, and storage buckets.
-- ============================================================================

-- 0. SUPER ADMIN HELPER ALIAS (Delegates safely to canonical public.is_super_admin())
CREATE OR REPLACE FUNCTION public.is_nitrox_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_super_admin();
$$;

-- 1. WEBSITE LANGUAGES TABLE (Extensible Internationalization CMS)
CREATE TABLE IF NOT EXISTS public.site_languages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  native_name TEXT NOT NULL,
  direction TEXT NOT NULL DEFAULT 'ltr' CHECK (direction IN ('ltr', 'rtl')),
  is_enabled BOOLEAN NOT NULL DEFAULT true,
  is_default BOOLEAN NOT NULL DEFAULT false,
  display_order INTEGER NOT NULL DEFAULT 1,
  custom_overrides JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Seed the 17 built-in NITROX international languages idempotently
INSERT INTO public.site_languages (code, name, native_name, direction, is_enabled, is_default, display_order)
VALUES
  ('en', 'English', 'English', 'ltr', true, true, 1),
  ('bn', 'Bangla', 'বাংলা', 'ltr', true, false, 2),
  ('hi', 'Hindi', 'हिन्दी', 'ltr', true, false, 3),
  ('ar', 'Arabic', 'العربية', 'rtl', true, false, 4),
  ('ur', 'Urdu', 'اردو', 'rtl', true, false, 5),
  ('es', 'Spanish', 'Español', 'ltr', true, false, 6),
  ('fr', 'French', 'Français', 'ltr', true, false, 7),
  ('de', 'German', 'Deutsch', 'ltr', true, false, 8),
  ('pt', 'Portuguese', 'Português', 'ltr', true, false, 9),
  ('zh-CN', 'Simplified Chinese', '中文简体', 'ltr', true, false, 10),
  ('ja', 'Japanese', '日本語', 'ltr', true, false, 11),
  ('ko', 'Korean', '한국어', 'ltr', true, false, 12),
  ('ru', 'Russian', 'Русский', 'ltr', true, false, 13),
  ('tr', 'Turkish', 'Türkçe', 'ltr', true, false, 14),
  ('id', 'Indonesian', 'Bahasa Indonesia', 'ltr', true, false, 15),
  ('it', 'Italian', 'Italiano', 'ltr', true, false, 16),
  ('nl', 'Dutch', 'Nederlands', 'ltr', true, false, 17)
ON CONFLICT (code) DO NOTHING;

ALTER TABLE public.site_languages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "public_read_enabled_site_languages" ON public.site_languages;
CREATE POLICY "public_read_enabled_site_languages"
  ON public.site_languages
  FOR SELECT
  USING (is_enabled = true OR public.is_nitrox_super_admin());

DROP POLICY IF EXISTS "super_admin_manage_site_languages" ON public.site_languages;
CREATE POLICY "super_admin_manage_site_languages"
  ON public.site_languages
  FOR ALL
  USING (public.is_nitrox_super_admin())
  WITH CHECK (public.is_nitrox_super_admin());

-- 2. ADMIN AUTH & SECURITY MONITORING TABLE (Failed-login & unauthorized access log)
CREATE TABLE IF NOT EXISTS public.admin_auth_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type TEXT NOT NULL CHECK (
    event_type IN (
      'login_failed',
      'login_rate_limited',
      'login_succeeded',
      'unauthorized_admin_attempt',
      'session_idle_expired',
      'password_reset_requested'
    )
  ),
  attempted_email TEXT,
  user_id UUID,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_auth_events ENABLE ROW LEVEL SECURITY;

-- Only Super Admins can read security monitoring logs
DROP POLICY IF EXISTS "super_admin_read_auth_events" ON public.admin_auth_events;
CREATE POLICY "super_admin_read_auth_events"
  ON public.admin_auth_events
  FOR SELECT
  USING (public.is_nitrox_super_admin());

-- Authenticated admins or anonymous login rate-limit reporter can insert structured audit events
-- (No UPDATE or DELETE allowed so audit trail remains tamper-evident)
DROP POLICY IF EXISTS "append_only_auth_events" ON public.admin_auth_events;
CREATE POLICY "append_only_auth_events"
  ON public.admin_auth_events
  FOR INSERT
  WITH CHECK (
    event_type IN (
      'login_failed',
      'login_rate_limited',
      'login_succeeded',
      'unauthorized_admin_attempt',
      'session_idle_expired',
      'password_reset_requested'
    )
  );

-- 3. ADD language_config COLUMN TO site_settings IF NOT PRESENT
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'site_settings'
  ) THEN
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'site_settings'
        AND column_name = 'language_config'
    ) THEN
      ALTER TABLE public.site_settings ADD COLUMN language_config JSONB DEFAULT '{}'::jsonb;
    END IF;
  END IF;
END $$;

-- 4. PERFORMANCE COMPOSITE INDEXES (Safe IF NOT EXISTS — Zero Data Mutation)
CREATE INDEX IF NOT EXISTS idx_projects_public_order
  ON public.projects (is_published, display_order);

CREATE INDEX IF NOT EXISTS idx_services_public_order
  ON public.services (is_published, display_order);

CREATE INDEX IF NOT EXISTS idx_site_languages_enabled_order
  ON public.site_languages (is_enabled, display_order);

CREATE INDEX IF NOT EXISTS idx_admin_auth_events_created_at
  ON public.admin_auth_events (created_at DESC);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'service_orders'
  ) THEN
    CREATE INDEX IF NOT EXISTS idx_service_orders_client_created
      ON public.service_orders (client_user_id, created_at DESC);
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'specialist_bookings'
  ) THEN
    CREATE INDEX IF NOT EXISTS idx_specialist_bookings_client_created
      ON public.specialist_bookings (client_user_id, created_at DESC);
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'promotional_campaigns'
  ) THEN
    CREATE INDEX IF NOT EXISTS idx_promo_campaigns_active_end
      ON public.promotional_campaigns (is_active, is_published, end_date);
  END IF;
END $$;
