-- ============================================================================
-- MIGRATION 027: ADVANCED SECURITY AUDIT, LIVE RLS VERIFICATION,
-- MFA AUDIT EVENTS, ANTI-ESCALATION TRIGGER & PRIVATE STORAGE HARDENING
-- ============================================================================
-- Safe, idempotent, non-destructive migration preserving all existing
-- production data, 4-Admin RBAC tables, and storage buckets.
-- ============================================================================

-- 1. SUPER ADMIN HELPER ALIAS (Idempotent wrapper around public.is_super_admin())
CREATE OR REPLACE FUNCTION public.is_nitrox_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_super_admin();
$$;

-- 2. EXPAND TAMPER-EVIDENT SECURITY EVENT LOGGING (public.admin_auth_events)
CREATE TABLE IF NOT EXISTS public.admin_auth_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type TEXT NOT NULL,
  attempted_email TEXT,
  user_id UUID,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Replace existing CHECK constraint on event_type idempotently to include MFA, backup, and RLS audit events
DO $$
DECLARE
  v_constraint_name TEXT;
BEGIN
  FOR v_constraint_name IN
    SELECT con.conname
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
    WHERE nsp.nspname = 'public'
      AND rel.relname = 'admin_auth_events'
      AND con.contype = 'c'
      AND pg_get_constraintdef(con.oid) ILIKE '%event_type%'
  LOOP
    EXECUTE format('ALTER TABLE public.admin_auth_events DROP CONSTRAINT IF EXISTS %I', v_constraint_name);
  END LOOP;

  ALTER TABLE public.admin_auth_events
    ADD CONSTRAINT chk_admin_auth_events_event_type
    CHECK (
      event_type IN (
        'login_failed',
        'login_rate_limited',
        'login_succeeded',
        'unauthorized_admin_attempt',
        'session_idle_expired',
        'password_reset_requested',
        'mfa_enrolled',
        'mfa_verified',
        'mfa_failed',
        'mfa_unenrolled',
        'backup_exported',
        'rls_audit_run'
      )
    );
END $$;

ALTER TABLE public.admin_auth_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "super_admin_read_auth_events" ON public.admin_auth_events;
CREATE POLICY "super_admin_read_auth_events"
  ON public.admin_auth_events
  FOR SELECT
  USING (public.is_nitrox_super_admin());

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
      'password_reset_requested',
      'mfa_enrolled',
      'mfa_verified',
      'mfa_failed',
      'mfa_unenrolled',
      'backup_exported',
      'rls_audit_run'
    )
  );

-- Explicitly drop any accidental UPDATE/DELETE policies so audit events stay append-only
DROP POLICY IF EXISTS "admin_update_auth_events" ON public.admin_auth_events;
DROP POLICY IF EXISTS "admin_delete_auth_events" ON public.admin_auth_events;

CREATE INDEX IF NOT EXISTS idx_admin_auth_events_type_created
  ON public.admin_auth_events (event_type, created_at DESC);

-- 3. UNAUTHORIZED PRIVILEGE ESCALATION PREVENTION TRIGGER ON agency_admin_roles
CREATE OR REPLACE FUNCTION public.prevent_admin_role_privilege_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_uid UUID := auth.uid();
  v_remaining_super_admins INTEGER;
BEGIN
  -- Allow direct database migrations run outside an authenticated user session
  IF v_actor_uid IS NULL THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  -- Only a verified Super Admin may create, modify, or remove admin role records
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Unauthorized privilege escalation attempt blocked: Super Admin privileges required.';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    -- Prevent a Super Admin from demoting or deactivating their own account
    IF OLD.user_id = v_actor_uid AND (NEW.role <> 'super_admin' OR NEW.is_active = false) THEN
      RAISE EXCEPTION 'Protected operation blocked: Super Admin cannot self-demote or deactivate own account.';
    END IF;

    -- Prevent leaving the system with zero active Super Admins
    IF OLD.role = 'super_admin' AND OLD.is_active = true AND (NEW.role <> 'super_admin' OR NEW.is_active = false) THEN
      SELECT count(*) INTO v_remaining_super_admins
      FROM public.agency_admin_roles
      WHERE role = 'super_admin'
        AND is_active = true
        AND user_id IS DISTINCT FROM OLD.user_id;

      IF v_remaining_super_admins < 1 THEN
        RAISE EXCEPTION 'Protected operation blocked: At least one active Super Admin must remain.';
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN
    IF OLD.user_id = v_actor_uid THEN
      RAISE EXCEPTION 'Protected operation blocked: Super Admin cannot delete own role record.';
    END IF;

    IF OLD.role = 'super_admin' AND OLD.is_active = true THEN
      SELECT count(*) INTO v_remaining_super_admins
      FROM public.agency_admin_roles
      WHERE role = 'super_admin'
        AND is_active = true
        AND user_id IS DISTINCT FROM OLD.user_id;

      IF v_remaining_super_admins < 1 THEN
        RAISE EXCEPTION 'Protected operation blocked: Cannot remove the last active Super Admin.';
      END IF;
    END IF;
    RETURN OLD;
  END IF;

  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'agency_admin_roles'
  ) THEN
    DROP TRIGGER IF EXISTS trg_027_prevent_admin_role_escalation ON public.agency_admin_roles;
    CREATE TRIGGER trg_027_prevent_admin_role_escalation
      BEFORE INSERT OR UPDATE OR DELETE
      ON public.agency_admin_roles
      FOR EACH ROW
      EXECUTE FUNCTION public.prevent_admin_role_privilege_escalation();
  END IF;
END $$;

-- 4. LIVE SUPABASE RLS POSTURE VERIFICATION RPC (Super Admin Exclusive)
CREATE OR REPLACE FUNCTION public.verify_nitrox_rls_posture()
RETURNS TABLE(
  table_name TEXT,
  rls_enabled BOOLEAN,
  policy_count BIGINT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Access denied: Super Admin privileges required to audit RLS posture.';
  END IF;

  RETURN QUERY
  SELECT
    t.tablename::TEXT AS table_name,
    t.rowsecurity AS rls_enabled,
    COALESCE(p.cnt, 0)::BIGINT AS policy_count
  FROM pg_catalog.pg_tables t
  LEFT JOIN (
    SELECT
      pol.tablename,
      COUNT(*)::BIGINT AS cnt
    FROM pg_catalog.pg_policies pol
    WHERE pol.schemaname = 'public'
    GROUP BY pol.tablename
  ) p ON p.tablename = t.tablename
  WHERE t.schemaname = 'public'
  ORDER BY t.tablename ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.verify_nitrox_rls_posture() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.verify_nitrox_rls_posture() FROM anon;
GRANT EXECUTE ON FUNCTION public.verify_nitrox_rls_posture() TO authenticated;

-- 5. DEFENSIVE ROW-LEVEL SECURITY ENFORCEMENT ON ALL CORE PUBLIC TABLES
DO $$
DECLARE
  v_tbl TEXT;
  v_core_tables TEXT[] := ARRAY[
    'site_settings',
    'site_languages',
    'projects',
    'services',
    'team_members',
    'service_orders',
    'specialist_bookings',
    'contact_enquiries',
    'testimonials',
    'careers',
    'media_assets',
    'asset_library',
    'department_tasks',
    'agency_admin_roles',
    'activity_logs',
    'admin_auth_events',
    'promotional_campaigns',
    'order_messages',
    'order_deliverables'
  ];
BEGIN
  FOREACH v_tbl IN ARRAY v_core_tables LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = v_tbl
    ) THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', v_tbl);
    END IF;
  END LOOP;
END $$;

-- 6. PRIVATE STORAGE ACCESS CONTROL HARDENING (Ensure Private Buckets Stay Non-Public)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'storage' AND table_name = 'buckets'
  ) THEN
    UPDATE storage.buckets
    SET public = false
    WHERE id IN (
      'private-attachments',
      'enquiry-attachments',
      'career-resumes',
      'private-documents'
    )
      AND public IS DISTINCT FROM false;
  END IF;
END $$;
