-- =============================================================================
-- NITROX TECHNOLOGY — MIGRATION 013: BACKEND DEEP AUDIT & 4-ADMIN RBAC REPAIR
-- Idempotent, non-destructive PostgreSQL migration that repairs:
-- 1. Four-Admin RBAC self-healing UUID binding (`claim_or_verify_agency_admin_role`)
-- 2. Automatic `auth.users` trigger (`sync_authorized_admin_on_auth_user`)
-- 3. Schema column compatibility on `user_roles`, `admin_role_allowlist`, `service_orders`
-- 4. Secure client order tracking RPC (`lookup_service_order_by_code`)
-- 5. Public testimonial submission moderation policy (`is_published = false` required)
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. ENSURE RBAC TABLES HAVE ALL EXPECTED COLUMNS (PREVENTS 42703 ERRORS)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'editor',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.user_roles
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE TABLE IF NOT EXISTS public.admin_role_allowlist (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  member_name TEXT NOT NULL DEFAULT '',
  department TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'project_admin',
  role_key TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_role_allowlist
  ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'project_admin',
  ADD COLUMN IF NOT EXISTS role_key TEXT,
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;

UPDATE public.admin_role_allowlist
SET role_key = role
WHERE role_key IS NULL;

-- Seed the 4 official NITROX Admin accounts in `public.admin_role_allowlist`
INSERT INTO public.admin_role_allowlist (email, member_name, department, role, role_key, is_active, notes)
VALUES
  (
    'jmmadhusudhuoncz@gmail.com',
    'Mr. Madhu Sudhuon Barman',
    'Programming & SEO · Main Super Admin',
    'super_admin',
    'super_admin',
    true,
    'Main Super Admin — Full agency platform, RBAC role management, Programming & SEO'
  ),
  (
    'jsjiboncb@gmail.com',
    'Mr. Jibon Barman',
    'Creative & Design · Agency Founder',
    'creative_admin',
    'creative_admin',
    true,
    'Creative Admin — 3D, Game, UI/UX, Projects, Media, Videos, Animations & Theme'
  ),
  (
    'shishir.chondro909@gmail.com',
    'Mr. Rocky Chondor Dash',
    'Marketing & Graphics',
    'marketing_admin',
    'marketing_admin',
    true,
    'Marketing Admin — Services, Solutions, Reviews, CTAs, Social, Footer & Media'
  ),
  (
    'mdbayazidbostame@gmail.com',
    'MD Bayazid Bostame',
    'Project Management & Cybersecurity',
    'project_admin',
    'project_admin',
    true,
    'Project Admin — Orders, Bookings, Quotations, Deliverables, Team, FAQ, Inquiries & Security'
  )
ON CONFLICT (email) DO UPDATE
SET
  member_name = EXCLUDED.member_name,
  department  = EXCLUDED.department,
  role        = EXCLUDED.role,
  role_key    = EXCLUDED.role_key,
  is_active   = true,
  updated_at  = now();

-- Bind any existing `auth.users` rows for the 4 official admins into `agency_admin_roles` and `user_roles`
INSERT INTO public.agency_admin_roles (user_id, email, full_name, role, department, is_active)
SELECT
  au.id,
  lower(trim(au.email)),
  al.member_name,
  al.role,
  al.department,
  true
FROM auth.users au
JOIN public.admin_role_allowlist al
  ON lower(trim(au.email)) = lower(trim(al.email))
WHERE al.is_active = true
  AND al.role IN ('super_admin', 'creative_admin', 'marketing_admin', 'project_admin')
ON CONFLICT (user_id) DO UPDATE
SET
  email      = EXCLUDED.email,
  full_name  = EXCLUDED.full_name,
  role       = EXCLUDED.role,
  department = EXCLUDED.department,
  is_active  = true,
  updated_at = now();

INSERT INTO public.user_roles (user_id, role, is_active)
SELECT
  aar.user_id,
  aar.role,
  aar.is_active
FROM public.agency_admin_roles aar
ON CONFLICT (user_id) DO UPDATE
SET
  role       = EXCLUDED.role,
  is_active  = EXCLUDED.is_active,
  updated_at = now();

-- -----------------------------------------------------------------------------
-- 2. SELF-HEALING 4-ADMIN RPC: `claim_or_verify_agency_admin_role()`
--    Atomically verifies caller's `auth.uid()` and JWT email, binds UUID into
--    `public.agency_admin_roles` + `public.user_roles` if matched in
--    `public.admin_role_allowlist`, and returns the canonical role key.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.claim_or_verify_agency_admin_role()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_email text := lower(trim(coalesce(auth.jwt() ->> 'email', '')));
  v_role text;
  v_name text;
  v_dept text;
BEGIN
  IF v_uid IS NULL THEN
    RETURN NULL;
  END IF;

  -- 1. Check existing active UUID binding in `public.agency_admin_roles`
  SELECT aar.role
    INTO v_role
  FROM public.agency_admin_roles aar
  WHERE aar.user_id = v_uid
    AND aar.is_active = true
  LIMIT 1;

  IF v_role IS NOT NULL THEN
    RETURN v_role;
  END IF;

  -- 2. Fallback: look up authenticated user email in `auth.users` if JWT claim omitted it
  IF v_email = '' THEN
    SELECT lower(trim(au.email))
      INTO v_email
    FROM auth.users au
    WHERE au.id = v_uid
    LIMIT 1;
  END IF;

  IF v_email IS NULL OR v_email = '' THEN
    RETURN NULL;
  END IF;

  -- 3. Check `public.admin_role_allowlist` for the 4 authorized admin emails
  SELECT
    coalesce(al.role_key, al.role),
    al.member_name,
    al.department
  INTO v_role, v_name, v_dept
  FROM public.admin_role_allowlist al
  WHERE lower(trim(al.email)) = v_email
    AND al.is_active = true
    AND coalesce(al.role_key, al.role) IN (
      'super_admin',
      'creative_admin',
      'marketing_admin',
      'project_admin'
    )
  LIMIT 1;

  IF v_role IS NULL THEN
    RETURN NULL;
  END IF;

  -- 4. Bind `(v_uid, v_email, v_role)` into `public.agency_admin_roles` and `public.user_roles`
  INSERT INTO public.agency_admin_roles (user_id, email, full_name, role, department, is_active, updated_at)
  VALUES (
    v_uid,
    v_email,
    coalesce(v_name, 'NITROX Admin'),
    v_role,
    coalesce(v_dept, 'Agency Operations'),
    true,
    now()
  )
  ON CONFLICT (email) DO UPDATE
  SET
    user_id    = EXCLUDED.user_id,
    role       = EXCLUDED.role,
    is_active  = true,
    updated_at = now();

  INSERT INTO public.user_roles (user_id, role, is_active, updated_at)
  VALUES (v_uid, v_role, true, now())
  ON CONFLICT (user_id) DO UPDATE
  SET
    role       = EXCLUDED.role,
    is_active  = true,
    updated_at = now();

  RETURN v_role;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_or_verify_agency_admin_role() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_or_verify_agency_admin_role() TO authenticated;

-- -----------------------------------------------------------------------------
-- 3. AUTOMATIC `auth.users` TRIGGER FOR THE 4 AUTHORIZED ADMIN ACCOUNTS
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.sync_authorized_admin_on_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email text := lower(trim(coalesce(NEW.email, '')));
  v_role text;
  v_name text;
  v_dept text;
BEGIN
  IF v_email = '' THEN
    RETURN NEW;
  END IF;

  SELECT
    coalesce(al.role_key, al.role),
    al.member_name,
    al.department
  INTO v_role, v_name, v_dept
  FROM public.admin_role_allowlist al
  WHERE lower(trim(al.email)) = v_email
    AND al.is_active = true
    AND coalesce(al.role_key, al.role) IN (
      'super_admin',
      'creative_admin',
      'marketing_admin',
      'project_admin'
    )
  LIMIT 1;

  IF v_role IS NOT NULL THEN
    INSERT INTO public.agency_admin_roles (user_id, email, full_name, role, department, is_active, updated_at)
    VALUES (
      NEW.id,
      v_email,
      coalesce(v_name, 'NITROX Admin'),
      v_role,
      coalesce(v_dept, 'Agency Operations'),
      true,
      now()
    )
    ON CONFLICT (email) DO UPDATE
    SET
      user_id    = EXCLUDED.user_id,
      role       = EXCLUDED.role,
      is_active  = true,
      updated_at = now();

    INSERT INTO public.user_roles (user_id, role, is_active, updated_at)
    VALUES (NEW.id, v_role, true, now())
    ON CONFLICT (user_id) DO UPDATE
    SET
      role       = EXCLUDED.role,
      is_active  = true,
      updated_at = now();
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_authorized_admin_on_auth_user ON auth.users;
CREATE TRIGGER trg_sync_authorized_admin_on_auth_user
  AFTER INSERT OR UPDATE OF email ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_authorized_admin_on_auth_user();

-- -----------------------------------------------------------------------------
-- 4. ENSURE `service_orders` HAS BOTH `status` AND `order_status` + SYNC TRIGGER
-- -----------------------------------------------------------------------------
ALTER TABLE public.service_orders
  ADD COLUMN IF NOT EXISTS order_status TEXT DEFAULT 'Pending',
  ADD COLUMN IF NOT EXISTS internal_notes TEXT,
  ADD COLUMN IF NOT EXISTS progress_note TEXT,
  ADD COLUMN IF NOT EXISTS estimated_delivery TEXT,
  ADD COLUMN IF NOT EXISTS deadline_label TEXT;

CREATE OR REPLACE FUNCTION public.sync_service_order_status_columns()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.order_status IS NOT NULL AND (NEW.status IS NULL OR NEW.status = 'submitted') THEN
    CASE lower(trim(NEW.order_status))
      WHEN 'reviewed', 'under_review' THEN NEW.status := 'under_review';
      WHEN 'quoted', 'quotation_sent' THEN NEW.status := 'quotation_sent';
      WHEN 'accepted' THEN NEW.status := 'accepted';
      WHEN 'in progress', 'in_progress' THEN NEW.status := 'in_progress';
      WHEN 'completed' THEN NEW.status := 'completed';
      WHEN 'rejected' THEN NEW.status := 'rejected';
      WHEN 'cancelled' THEN NEW.status := 'cancelled';
      ELSE NEW.status := 'submitted';
    END CASE;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_service_order_status ON public.service_orders;
CREATE TRIGGER trg_sync_service_order_status
  BEFORE INSERT OR UPDATE ON public.service_orders
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_service_order_status_columns();

-- -----------------------------------------------------------------------------
-- 5. SAFE CLIENT ORDER TRACKING RPC (`lookup_service_order_by_code`)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.lookup_service_order_by_code(
  p_order_code text,
  p_client_email text
)
RETURNS SETOF public.service_orders
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT *
  FROM public.service_orders so
  WHERE upper(trim(so.order_code)) = upper(trim(coalesce(p_order_code, '')))
    AND (
      lower(trim(so.client_email)) = lower(trim(coalesce(p_client_email, '')))
      OR so.client_user_id = auth.uid()
      OR public.is_nitrox_admin()
    )
  LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION public.lookup_service_order_by_code(text, text) TO anon, authenticated;

-- -----------------------------------------------------------------------------
-- 6. HARDENED RLS FOR `testimonials` (REVIEWS REQUIRE ADMIN APPROVAL)
-- -----------------------------------------------------------------------------
ALTER TABLE public.testimonials ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "testimonials_public_read_published" ON public.testimonials;
CREATE POLICY "testimonials_public_read_published"
  ON public.testimonials FOR SELECT
  TO anon, authenticated
  USING (is_published = true OR public.is_nitrox_admin());

DROP POLICY IF EXISTS "testimonials_public_submit_unapproved" ON public.testimonials;
CREATE POLICY "testimonials_public_submit_unapproved"
  ON public.testimonials FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    is_published = false
    AND rating >= 1 AND rating <= 5
    AND length(trim(coalesce(author_name, ''))) >= 2
    AND length(trim(coalesce(quote, ''))) >= 10
  );

DROP POLICY IF EXISTS "testimonials_admin_manage" ON public.testimonials;
CREATE POLICY "testimonials_admin_manage"
  ON public.testimonials FOR ALL
  TO authenticated
  USING (
    public.has_agency_role('super_admin')
    OR public.has_agency_role('marketing_admin')
  )
  WITH CHECK (
    public.has_agency_role('super_admin')
    OR public.has_agency_role('marketing_admin')
  );

-- -----------------------------------------------------------------------------
-- 7. HARDENED RLS FOR `agency_admin_roles` & `admin_role_allowlist`
--    Allows authenticated user to read their own row by UUID or verified JWT email
-- -----------------------------------------------------------------------------
ALTER TABLE public.agency_admin_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_role_allowlist ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "agency_admin_roles_read_own_or_super_admin" ON public.agency_admin_roles;
CREATE POLICY "agency_admin_roles_read_own_or_super_admin"
  ON public.agency_admin_roles FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR lower(trim(email)) = lower(trim(coalesce(auth.jwt() ->> 'email', '')))
    OR public.has_agency_role('super_admin')
  );

DROP POLICY IF EXISTS "admin_role_allowlist_read_own_or_admin" ON public.admin_role_allowlist;
CREATE POLICY "admin_role_allowlist_read_own_or_admin"
  ON public.admin_role_allowlist FOR SELECT
  TO authenticated
  USING (
    lower(trim(email)) = lower(trim(coalesce(auth.jwt() ->> 'email', '')))
    OR public.is_nitrox_admin()
  );

DROP POLICY IF EXISTS "user_roles_read_own_or_admin" ON public.user_roles;
CREATE POLICY "user_roles_read_own_or_admin"
  ON public.user_roles FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_nitrox_admin()
  );

COMMIT;
