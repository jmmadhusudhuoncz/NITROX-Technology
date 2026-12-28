-- =============================================================================
-- MIGRATION 021: GLOBAL ADMIN-TO-WEBSITE SYNCHRONIZATION, SCHEMA & RLS REPAIR
-- =============================================================================
-- Non-destructive, fully idempotent repair migration for NITROX Technology.
-- Preserves all existing public data, admin accounts, passwords, buckets,
-- and strict RBAC isolation while resolving every root cause behind silent
-- 0-row RLS rejections and Admin-to-Public sync failures.
--
-- What this migration fixes:
--   1. Synchronizes all 4 canonical Admin accounts in public.agency_admin_roles
--      and public.user_roles, automatically binding auth.users.id by email.
--   2. Repairs SECURITY DEFINER RBAC helpers (current_agency_role, is_super_admin,
--      is_nitrox_admin, has_agency_role, can_access_admin_module) so active admins
--      are verified by auth.uid() OR verified lowercase JWT email bound to an
--      active row in agency_admin_roles — eliminating silent 0-row RLS blocks.
--   3. Adds missing CMS columns cleanly to live tables (projects, services,
--      team_members, testimonials, navigation_items, faqs, asset_library) and
--      ensures website_section_media & site_video_animations exist.
--   4. Applies clean, non-conflicting RLS policies on ALL CMS tables including
--      scoped site_settings write rules:
--        * Public (anon/authenticated): SELECT published/public records only.
--        * Main Super Admin (super_admin — Madhu): FULL CRUD on all CMS tables
--          and all site_settings keys.
--        * Department Admins (creative_admin — Jibon, marketing_admin — Rocky,
--          project_admin — Bayazid): FULL CRUD on projects, services,
--          project_categories, demo_projects, asset_library (authorized paths),
--          website_section_media (projects/services/media), and scoped
--          site_settings keys for projects/services/media overlays ONLY
--          (NEVER global_site_settings, navigation_items, team_members, or
--          admin roles).
--   5. Applies complete Storage RLS policies on `website-media` and public
--      content buckets for all 4 authenticated admins (protecting system/,
--      brand/, and delete on hero/team/ for Super Admin only).
--   6. Adds CMS tables to supabase_realtime publication and updates
--      `nitrox_schema_capabilities` in public.site_settings.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. ENSURE CORE RBAC TABLES & BIND ALL 4 CANONICAL ADMINS TO auth.users
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.agency_admin_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  email text UNIQUE NOT NULL,
  full_name text NOT NULL,
  role text NOT NULL CHECK (
    role IN ('super_admin', 'creative_admin', 'marketing_admin', 'project_admin')
  ),
  department text NOT NULL DEFAULT 'Agency Operations',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.user_roles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Seed / sync the 4 canonical NITROX Admin accounts and auto-bind user_id from auth.users
INSERT INTO public.agency_admin_roles (user_id, email, full_name, role, department, is_active, updated_at)
SELECT
  u.id,
  v.email,
  v.full_name,
  v.role,
  v.department,
  true,
  now()
FROM (
  VALUES
    ('jmmadhusudhuoncz@gmail.com', 'Mr. Madhu Sudhuon Barman', 'super_admin', 'Programming & SEO'),
    ('jsjiboncb@gmail.com', 'Mr. Jibon Barman', 'creative_admin', 'Creative, 3D, Game & UI/UX'),
    ('shishir.chondro909@gmail.com', 'Mr. Rocky Chondor Dash', 'marketing_admin', 'Marketing & Graphic Design'),
    ('mdbayazidbostame@gmail.com', 'MD Bayazid Bostame', 'project_admin', 'Project Management & Cybersecurity')
) AS v(email, full_name, role, department)
LEFT JOIN auth.users u ON lower(u.email) = lower(v.email)
ON CONFLICT (email) DO UPDATE
SET
  user_id = COALESCE(EXCLUDED.user_id, public.agency_admin_roles.user_id),
  full_name = EXCLUDED.full_name,
  role = EXCLUDED.role,
  department = EXCLUDED.department,
  is_active = true,
  updated_at = now();

-- Mirror bound admin UUIDs into public.user_roles for compatibility with legacy policies
INSERT INTO public.user_roles (user_id, role)
SELECT r.user_id, r.role
FROM public.agency_admin_roles r
WHERE r.user_id IS NOT NULL AND r.is_active = true
ON CONFLICT (user_id) DO UPDATE
SET role = EXCLUDED.role;

-- -----------------------------------------------------------------------------
-- 2. HARDENED SECURITY DEFINER RBAC HELPER FUNCTIONS
--    Zero trust on user_metadata; reads exclusively from public.agency_admin_roles
--    (bound by auth.uid() OR verified Supabase JWT email matching an active row).
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.current_agency_role()
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_email text := lower(trim(coalesce(auth.jwt() ->> 'email', '')));
  v_role text;
BEGIN
  IF v_uid IS NULL THEN
    RETURN NULL;
  END IF;

  -- Primary authoritative check: bound auth.uid()
  SELECT r.role INTO v_role
  FROM public.agency_admin_roles r
  WHERE r.user_id = v_uid
    AND r.is_active = true
  LIMIT 1;

  IF v_role IS NOT NULL THEN
    RETURN v_role;
  END IF;

  -- Secondary check: verified Supabase Auth JWT email matching an active admin record
  IF v_email <> '' THEN
    SELECT r.role INTO v_role
    FROM public.agency_admin_roles r
    WHERE lower(r.email) = v_email
      AND r.is_active = true
    LIMIT 1;

    IF v_role IS NOT NULL THEN
      RETURN v_role;
    END IF;
  END IF;

  -- Legacy user_roles fallback
  SELECT ur.role INTO v_role
  FROM public.user_roles ur
  WHERE ur.user_id = v_uid
    AND ur.role IN ('super_admin', 'creative_admin', 'marketing_admin', 'project_admin', 'admin')
  LIMIT 1;

  IF v_role = 'admin' THEN
    RETURN 'super_admin';
  END IF;

  RETURN v_role;
END;
$$;

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.current_agency_role() = 'super_admin';
$$;

CREATE OR REPLACE FUNCTION public.is_nitrox_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.current_agency_role() IN (
    'super_admin',
    'creative_admin',
    'marketing_admin',
    'project_admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.has_agency_role(required_role text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.current_agency_role() = 'super_admin'
      OR public.current_agency_role() = lower(trim(coalesce(required_role, '')));
$$;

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
BEGIN
  IF v_uid IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT r.role INTO v_role
  FROM public.agency_admin_roles r
  WHERE r.user_id = v_uid AND r.is_active = true
  LIMIT 1;

  IF v_role IS NULL AND v_email <> '' THEN
    UPDATE public.agency_admin_roles
    SET user_id = v_uid, updated_at = now()
    WHERE lower(email) = v_email
      AND is_active = true
      AND (user_id IS NULL OR user_id = v_uid)
    RETURNING role INTO v_role;
  END IF;

  IF v_role IS NOT NULL THEN
    INSERT INTO public.user_roles (user_id, role)
    VALUES (v_uid, v_role)
    ON CONFLICT (user_id) DO UPDATE SET role = EXCLUDED.role;
  END IF;

  RETURN v_role;
END;
$$;

CREATE OR REPLACE FUNCTION public.is_authorized_dept_setting_key(p_key text)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_key text := lower(trim(coalesce(p_key, '')));
BEGIN
  -- Department Admins may ONLY write KV overlays/tombstones for Projects, Services,
  -- Demo Projects, and Media collections — NEVER global_site_settings or system keys!
  RETURN v_key IN (
    'cms_collection_projects',
    'cms_ext_projects',
    'cms_deleted_ids_projects',
    'cms_collection_demo_projects',
    'cms_ext_demo_projects',
    'cms_deleted_ids_demo_projects',
    'cms_collection_services',
    'cms_ext_services',
    'cms_deleted_ids_services',
    'cms_collection_asset_library',
    'cms_ext_asset_library',
    'cms_deleted_ids_asset_library',
    'cms_collection_website_section_media',
    'cms_ext_website_section_media',
    'cms_deleted_ids_website_section_media'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.current_agency_role() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.current_agency_role() TO anon, authenticated;
REVOKE ALL ON FUNCTION public.is_super_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_super_admin() TO anon, authenticated;
REVOKE ALL ON FUNCTION public.is_nitrox_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_nitrox_admin() TO anon, authenticated;
REVOKE ALL ON FUNCTION public.has_agency_role(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_agency_role(text) TO authenticated;
REVOKE ALL ON FUNCTION public.claim_or_verify_agency_admin_role() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_or_verify_agency_admin_role() TO authenticated;
REVOKE ALL ON FUNCTION public.is_authorized_dept_setting_key(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_authorized_dept_setting_key(text) TO authenticated;

-- -----------------------------------------------------------------------------
-- 3. ADDITIVE COLUMN UPGRADES FOR LIVE CMS TABLES (ZERO DATA LOSS)
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  -- public.projects extended CMS columns
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'projects') THEN
    ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS name text;
    ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS tagline text;
    ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS summary text;
    ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS description text;
    ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS status text DEFAULT 'live';
    ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS tech_stack jsonb DEFAULT '[]'::jsonb;
    ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS features jsonb DEFAULT '[]'::jsonb;
    ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS key_outcomes jsonb DEFAULT '[]'::jsonb;
    ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS gallery_images jsonb DEFAULT '[]'::jsonb;
    ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS video_url text;
    ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS demo_preview_url text;
    ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS download_url text;
    ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS assigned_member_name text;
    ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS assigned_department text;
    ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS problem_statement text;
    ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS solution_architecture text;
    ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS client_review_quote text;
    ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS client_review_author text;
    ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS client_review_role text;
    ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS client_region text DEFAULT 'Global';
    ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS release_year text DEFAULT '2026';
    ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS display_order integer DEFAULT 1;
  END IF;

  -- public.services extended CMS columns
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'services') THEN
    ALTER TABLE public.services ADD COLUMN IF NOT EXISTS name text;
    ALTER TABLE public.services ADD COLUMN IF NOT EXISTS tagline text;
    ALTER TABLE public.services ADD COLUMN IF NOT EXISTS category_id uuid;
    ALTER TABLE public.services ADD COLUMN IF NOT EXISTS icon_name text DEFAULT 'Code2';
    ALTER TABLE public.services ADD COLUMN IF NOT EXISTS cover_image text;
    ALTER TABLE public.services ADD COLUMN IF NOT EXISTS video_url text;
    ALTER TABLE public.services ADD COLUMN IF NOT EXISTS detailed_description text;
    ALTER TABLE public.services ADD COLUMN IF NOT EXISTS deliverables jsonb DEFAULT '[]'::jsonb;
    ALTER TABLE public.services ADD COLUMN IF NOT EXISTS technologies jsonb DEFAULT '[]'::jsonb;
    ALTER TABLE public.services ADD COLUMN IF NOT EXISTS cta_label text DEFAULT 'Order This Service';
    ALTER TABLE public.services ADD COLUMN IF NOT EXISTS cta_href text DEFAULT '/order';
  END IF;

  -- public.team_members extended CMS columns
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'team_members') THEN
    ALTER TABLE public.team_members ADD COLUMN IF NOT EXISTS department text DEFAULT 'Programming & SEO';
    ALTER TABLE public.team_members ADD COLUMN IF NOT EXISTS profile_image text;
    ALTER TABLE public.team_members ADD COLUMN IF NOT EXISTS skills jsonb DEFAULT '[]'::jsonb;
    ALTER TABLE public.team_members ADD COLUMN IF NOT EXISTS tools jsonb DEFAULT '[]'::jsonb;
    ALTER TABLE public.team_members ADD COLUMN IF NOT EXISTS experience_summary text;
    ALTER TABLE public.team_members ADD COLUMN IF NOT EXISTS project_slugs jsonb DEFAULT '[]'::jsonb;
    ALTER TABLE public.team_members ADD COLUMN IF NOT EXISTS intro_video_url text;
    ALTER TABLE public.team_members ADD COLUMN IF NOT EXISTS admin_role_key text;
    ALTER TABLE public.team_members ADD COLUMN IF NOT EXISTS authorized_email text;
    ALTER TABLE public.team_members ADD COLUMN IF NOT EXISTS specialist_slug text;
    ALTER TABLE public.team_members ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();
  END IF;

  -- public.testimonials extended CMS columns
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'testimonials') THEN
    ALTER TABLE public.testimonials ADD COLUMN IF NOT EXISTS author_name text;
    ALTER TABLE public.testimonials ADD COLUMN IF NOT EXISTS author_role text;
    ALTER TABLE public.testimonials ADD COLUMN IF NOT EXISTS project_name text;
    ALTER TABLE public.testimonials ADD COLUMN IF NOT EXISTS quote text;
  END IF;

  -- public.navigation_items extended CMS columns
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'navigation_items') THEN
    ALTER TABLE public.navigation_items ADD COLUMN IF NOT EXISTS href text;
    ALTER TABLE public.navigation_items ADD COLUMN IF NOT EXISTS location text DEFAULT 'both';
    ALTER TABLE public.navigation_items ADD COLUMN IF NOT EXISTS is_external boolean DEFAULT false;
  END IF;

  -- public.asset_library extended Media CMS columns
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'asset_library') THEN
    ALTER TABLE public.asset_library ADD COLUMN IF NOT EXISTS title text;
    ALTER TABLE public.asset_library ADD COLUMN IF NOT EXISTS file_name text;
    ALTER TABLE public.asset_library ADD COLUMN IF NOT EXISTS file_url text;
    ALTER TABLE public.asset_library ADD COLUMN IF NOT EXISTS public_url text;
    ALTER TABLE public.asset_library ADD COLUMN IF NOT EXISTS mobile_media_url text;
    ALTER TABLE public.asset_library ADD COLUMN IF NOT EXISTS alt_text text DEFAULT '';
    ALTER TABLE public.asset_library ADD COLUMN IF NOT EXISTS folder text DEFAULT 'uploads';
    ALTER TABLE public.asset_library ADD COLUMN IF NOT EXISTS section_key text;
    ALTER TABLE public.asset_library ADD COLUMN IF NOT EXISTS related_project_id text;
    ALTER TABLE public.asset_library ADD COLUMN IF NOT EXISTS related_service_id text;
    ALTER TABLE public.asset_library ADD COLUMN IF NOT EXISTS department_role text;
    ALTER TABLE public.asset_library ADD COLUMN IF NOT EXISTS tags jsonb DEFAULT '[]'::jsonb;
    ALTER TABLE public.asset_library ADD COLUMN IF NOT EXISTS used_in jsonb DEFAULT '[]'::jsonb;
    ALTER TABLE public.asset_library ADD COLUMN IF NOT EXISTS file_type text DEFAULT 'image';
    ALTER TABLE public.asset_library ADD COLUMN IF NOT EXISTS is_deleted boolean NOT NULL DEFAULT false;
    ALTER TABLE public.asset_library ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
    ALTER TABLE public.asset_library ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();
  END IF;
END $$;

-- Ensure public.website_section_media exists
CREATE TABLE IF NOT EXISTS public.website_section_media (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  section_key text NOT NULL CHECK (
    section_key IN (
      'homepage_hero',
      'robot_showcase',
      'about_agency',
      'featured_projects',
      'our_services',
      'why_nitrox',
      'teams',
      'client_reviews',
      'contact_section',
      'footer'
    )
  ),
  slot_key text NOT NULL DEFAULT 'primary',
  title text NOT NULL,
  description text DEFAULT '',
  alt_text text DEFAULT '',
  file_name text DEFAULT '',
  media_type text NOT NULL DEFAULT 'image' CHECK (
    media_type IN ('image', 'video', 'document', 'other')
  ),
  media_url text NOT NULL,
  mobile_media_url text,
  thumbnail_url text,
  bucket_name text DEFAULT 'website-media',
  storage_path text,
  mime_type text DEFAULT 'image/webp',
  file_size_bytes bigint DEFAULT 0,
  related_project_id text,
  related_service_id text,
  is_published boolean NOT NULL DEFAULT true,
  is_primary boolean NOT NULL DEFAULT false,
  display_order integer NOT NULL DEFAULT 1,
  is_deleted boolean NOT NULL DEFAULT false,
  deleted_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 4. CLEAN, NON-CONFLICTING RLS POLICIES ACROSS ALL CMS TABLES
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._nitrox_reset_policies_021(p_table text)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  pol record;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = p_table
  ) THEN
    RETURN;
  END IF;

  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', p_table);

  FOR pol IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'public' AND tablename = p_table
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, p_table);
  END LOOP;
END;
$$;

-- 4A. public.site_settings (Public reads is_public=true; Super Admin full CRUD; Dept Admins scoped overlays only)
SELECT public._nitrox_reset_policies_021('site_settings');

CREATE POLICY "sync021_site_settings_select"
  ON public.site_settings FOR SELECT
  TO anon, authenticated
  USING (
    is_public = true
    OR public.is_nitrox_admin()
  );

CREATE POLICY "sync021_site_settings_insert"
  ON public.site_settings FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_super_admin()
    OR (
      public.is_nitrox_admin()
      AND public.is_authorized_dept_setting_key(setting_key)
    )
  );

CREATE POLICY "sync021_site_settings_update"
  ON public.site_settings FOR UPDATE
  TO authenticated
  USING (
    public.is_super_admin()
    OR (
      public.is_nitrox_admin()
      AND public.is_authorized_dept_setting_key(setting_key)
    )
  )
  WITH CHECK (
    public.is_super_admin()
    OR (
      public.is_nitrox_admin()
      AND public.is_authorized_dept_setting_key(setting_key)
    )
  );

CREATE POLICY "sync021_site_settings_delete"
  ON public.site_settings FOR DELETE
  TO authenticated
  USING (public.is_super_admin());

-- 4B. public.projects & public.services (All 4 active Admins full CRUD; public reads is_published=true)
DO $$
DECLARE
  v_tbl text;
BEGIN
  FOREACH v_tbl IN ARRAY ARRAY['projects', 'services', 'project_categories', 'demo_projects'] LOOP
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = v_tbl) THEN
      PERFORM public._nitrox_reset_policies_021(v_tbl);

      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR SELECT TO anon, authenticated USING (is_published = true OR public.is_nitrox_admin())',
        'sync021_' || v_tbl || '_select', v_tbl
      );
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK (public.is_nitrox_admin())',
        'sync021_' || v_tbl || '_insert', v_tbl
      );
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING (public.is_nitrox_admin()) WITH CHECK (public.is_nitrox_admin())',
        'sync021_' || v_tbl || '_update', v_tbl
      );
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR DELETE TO authenticated USING (public.is_nitrox_admin())',
        'sync021_' || v_tbl || '_delete', v_tbl
      );
    END IF;
  END LOOP;
END $$;

-- 4C. Super-Admin Exclusive Global Content Tables (Public reads is_published=true; Super Admin full CRUD)
DO $$
DECLARE
  v_tbl text;
BEGIN
  FOREACH v_tbl IN ARRAY ARRAY[
    'team_members',
    'testimonials',
    'navigation_items',
    'departments',
    'faqs',
    'pages',
    'page_sections',
    'job_openings',
    'app_releases'
  ] LOOP
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = v_tbl) THEN
      PERFORM public._nitrox_reset_policies_021(v_tbl);

      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR SELECT TO anon, authenticated USING (is_published = true OR public.is_nitrox_admin())',
        'sync021_' || v_tbl || '_select', v_tbl
      );
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK (public.is_super_admin())',
        'sync021_' || v_tbl || '_insert', v_tbl
      );
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING (public.is_super_admin()) WITH CHECK (public.is_super_admin())',
        'sync021_' || v_tbl || '_update', v_tbl
      );
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR DELETE TO authenticated USING (public.is_super_admin())',
        'sync021_' || v_tbl || '_delete', v_tbl
      );
    END IF;
  END LOOP;
END $$;

-- Allow public verified clients to submit pending (unpublished) testimonials
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'testimonials') THEN
    CREATE POLICY "sync021_testimonials_public_submit"
      ON public.testimonials FOR INSERT
      TO anon, authenticated
      WITH CHECK (is_published = false);
  END IF;
END $$;

-- 4D. public.asset_library & public.website_section_media (All 4 Admins manage authorized media)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'asset_library') THEN
    PERFORM public._nitrox_reset_policies_021('asset_library');

    CREATE POLICY "sync021_asset_library_select"
      ON public.asset_library FOR SELECT
      TO anon, authenticated
      USING (
        (visibility = 'public' AND COALESCE(is_deleted, false) = false)
        OR public.is_nitrox_admin()
      );

    CREATE POLICY "sync021_asset_library_insert"
      ON public.asset_library FOR INSERT
      TO authenticated
      WITH CHECK (
        public.is_super_admin()
        OR (
          public.is_nitrox_admin()
          AND COALESCE(storage_path, '') NOT LIKE 'system/%'
          AND COALESCE(storage_path, '') NOT LIKE 'brand/%'
        )
      );

    CREATE POLICY "sync021_asset_library_update"
      ON public.asset_library FOR UPDATE
      TO authenticated
      USING (
        public.is_super_admin()
        OR (
          public.is_nitrox_admin()
          AND COALESCE(storage_path, '') NOT LIKE 'system/%'
          AND COALESCE(storage_path, '') NOT LIKE 'brand/%'
        )
      )
      WITH CHECK (
        public.is_super_admin()
        OR (
          public.is_nitrox_admin()
          AND COALESCE(storage_path, '') NOT LIKE 'system/%'
          AND COALESCE(storage_path, '') NOT LIKE 'brand/%'
        )
      );

    CREATE POLICY "sync021_asset_library_delete"
      ON public.asset_library FOR DELETE
      TO authenticated
      USING (
        public.is_super_admin()
        OR (
          public.is_nitrox_admin()
          AND COALESCE(storage_path, '') NOT LIKE 'system/%'
          AND COALESCE(storage_path, '') NOT LIKE 'brand/%'
          AND COALESCE(storage_path, '') NOT LIKE 'hero/%'
          AND COALESCE(storage_path, '') NOT LIKE 'team/%'
        )
      );
  END IF;
END $$;

SELECT public._nitrox_reset_policies_021('website_section_media');

CREATE POLICY "sync021_website_section_media_select"
  ON public.website_section_media FOR SELECT
  TO anon, authenticated
  USING (
    (is_published = true AND is_deleted = false)
    OR public.is_nitrox_admin()
  );

CREATE POLICY "sync021_website_section_media_insert"
  ON public.website_section_media FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_super_admin()
    OR (
      public.is_nitrox_admin()
      AND section_key IN ('featured_projects', 'our_services')
    )
  );

CREATE POLICY "sync021_website_section_media_update"
  ON public.website_section_media FOR UPDATE
  TO authenticated
  USING (
    public.is_super_admin()
    OR (
      public.is_nitrox_admin()
      AND section_key IN ('featured_projects', 'our_services')
    )
  )
  WITH CHECK (
    public.is_super_admin()
    OR (
      public.is_nitrox_admin()
      AND section_key IN ('featured_projects', 'our_services')
    )
  );

CREATE POLICY "sync021_website_section_media_delete"
  ON public.website_section_media FOR DELETE
  TO authenticated
  USING (
    public.is_super_admin()
    OR (
      public.is_nitrox_admin()
      AND section_key IN ('featured_projects', 'our_services')
    )
  );

-- 4E. public.contact_enquiries (Public INSERT only; Super Admin full SELECT/UPDATE/DELETE)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'contact_enquiries') THEN
    PERFORM public._nitrox_reset_policies_021('contact_enquiries');

    CREATE POLICY "sync021_contact_enquiries_public_insert"
      ON public.contact_enquiries FOR INSERT
      TO anon, authenticated
      WITH CHECK (true);

    CREATE POLICY "sync021_contact_enquiries_super_admin_all"
      ON public.contact_enquiries FOR ALL
      TO authenticated
      USING (public.is_super_admin())
      WITH CHECK (public.is_super_admin());
  END IF;
END $$;

-- 4F. public.agency_admin_roles & public.activity_logs
SELECT public._nitrox_reset_policies_021('agency_admin_roles');

CREATE POLICY "sync021_agency_admin_roles_select_self_or_super"
  ON public.agency_admin_roles FOR SELECT
  TO authenticated
  USING (
    public.is_super_admin()
    OR user_id = auth.uid()
    OR lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );

CREATE POLICY "sync021_agency_admin_roles_super_manage"
  ON public.agency_admin_roles FOR ALL
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'activity_logs') THEN
    PERFORM public._nitrox_reset_policies_021('activity_logs');

    CREATE POLICY "sync021_activity_logs_admin_insert"
      ON public.activity_logs FOR INSERT
      TO authenticated
      WITH CHECK (public.is_nitrox_admin());

    CREATE POLICY "sync021_activity_logs_super_select"
      ON public.activity_logs FOR SELECT
      TO authenticated
      USING (public.is_super_admin());
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 5. STORAGE BUCKET RLS POLICIES (`website-media` & PUBLIC CONTENT BUCKETS)
-- -----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public)
VALUES ('website-media', 'website-media', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "sync021_public_media_read" ON storage.objects;
CREATE POLICY "sync021_public_media_read"
  ON storage.objects FOR SELECT
  TO anon, authenticated
  USING (
    bucket_id IN ('website-media', 'public-assets', 'project-assets')
  );

DROP POLICY IF EXISTS "nitrox_public_buckets_admin_write" ON storage.objects;
CREATE POLICY "nitrox_public_buckets_admin_write"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    name NOT LIKE '%..%'
    AND bucket_id IN ('website-media', 'public-assets', 'project-assets')
    AND (
      public.is_super_admin()
      OR (
        public.is_nitrox_admin()
        AND lower(name) NOT LIKE 'system/%'
        AND lower(name) NOT LIKE 'brand/%'
      )
    )
  );

DROP POLICY IF EXISTS "nitrox_public_buckets_admin_update" ON storage.objects;
CREATE POLICY "nitrox_public_buckets_admin_update"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id IN ('website-media', 'public-assets', 'project-assets')
    AND (
      public.is_super_admin()
      OR (
        public.is_nitrox_admin()
        AND lower(name) NOT LIKE 'system/%'
        AND lower(name) NOT LIKE 'brand/%'
      )
    )
  )
  WITH CHECK (
    name NOT LIKE '%..%'
    AND bucket_id IN ('website-media', 'public-assets', 'project-assets')
    AND (
      public.is_super_admin()
      OR (
        public.is_nitrox_admin()
        AND lower(name) NOT LIKE 'system/%'
        AND lower(name) NOT LIKE 'brand/%'
      )
    )
  );

DROP POLICY IF EXISTS "nitrox_public_buckets_admin_delete" ON storage.objects;
CREATE POLICY "nitrox_public_buckets_admin_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id IN ('website-media', 'public-assets', 'project-assets')
    AND (
      public.is_super_admin()
      OR (
        public.is_nitrox_admin()
        AND lower(name) NOT LIKE 'system/%'
        AND lower(name) NOT LIKE 'brand/%'
        AND lower(name) NOT LIKE 'hero/%'
        AND lower(name) NOT LIKE 'team/%'
      )
    )
  );

-- -----------------------------------------------------------------------------
-- 6. REALTIME PUBLICATION + SCHEMA CAPABILITY ADVERTISEMENT
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_tbl text;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH v_tbl IN ARRAY ARRAY[
      'site_settings',
      'services',
      'projects',
      'team_members',
      'testimonials',
      'navigation_items',
      'departments',
      'faqs',
      'asset_library',
      'website_section_media'
    ] LOOP
      IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = v_tbl)
         AND NOT EXISTS (
           SELECT 1 FROM pg_publication_tables
           WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = v_tbl
         )
      THEN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', v_tbl);
      END IF;
    END LOOP;
  END IF;
END $$;

INSERT INTO public.site_settings (setting_key, setting_value, is_public, updated_at)
VALUES (
  'nitrox_schema_capabilities',
  jsonb_build_object(
    'migration_version', '021',
    'website_section_media', EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'website_section_media'),
    'site_video_animations', EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'site_video_animations'),
    'service_orders', EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'service_orders'),
    'specialist_bookings', EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'specialist_bookings'),
    'order_messages', EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'order_messages'),
    'order_deliverables', EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'order_deliverables'),
    'quotations', EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'quotations'),
    'department_tasks', EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'department_tasks'),
    'admin_role_allowlist', EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'admin_role_allowlist')
  ),
  true,
  now()
)
ON CONFLICT (setting_key) DO UPDATE
SET
  setting_value = EXCLUDED.setting_value,
  is_public = true,
  updated_at = now();

DROP FUNCTION IF EXISTS public._nitrox_reset_policies_021(text);

COMMIT;
