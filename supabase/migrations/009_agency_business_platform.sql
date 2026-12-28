-- ============================================================================
-- NITROX TECHNOLOGY — 009 COMPLETE BUSINESS AGENCY PLATFORM MIGRATION (REPAIRED)
-- Repaired for 100% compatibility with live Supabase schema (yoazcgwmbxsswtsyuhug):
--   - Casts user_roles.role::text so PostgreSQL enum public.app_role never errors
--   - Checks public.agency_admin_roles (from 010) + public.user_roles + allowlist
--   - Aligns 4 Admin Roles:
--       1. Madhu Sudhuon Barman -> super_admin (jmmadhusudhuoncz@gmail.com)
--       2. Jibon Barman         -> creative_admin (jsjiboncb@gmail.com)
--       3. Rocky Chondor Dash   -> marketing_admin (shishir.chondro909@gmail.com)
--       4. MD Bayazid Bostame   -> project_admin (mdbayazidbostame@gmail.com)
--   - Creates website-media & all required Storage buckets + safe RLS policies
-- ============================================================================

-- 1. Safely extend public.app_role enum if it exists so legacy user_roles never rejects agency roles
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'app_role') THEN
    ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'creative_admin';
    ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'marketing_admin';
    ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'project_admin';
    ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'programming_seo_admin';
    ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'marketing_graphics_admin';
    ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'pm_security_admin';
  END IF;
EXCEPTION
  WHEN OTHERS THEN NULL;
END $$;

-- 2. Four Separate Admin Accounts Allowlist (Never public admin registration)
CREATE TABLE IF NOT EXISTS public.admin_role_allowlist (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  member_name TEXT NOT NULL,
  department TEXT NOT NULL,
  role TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Drop restrictive legacy check constraint if present so canonical role names work
ALTER TABLE public.admin_role_allowlist
  DROP CONSTRAINT IF EXISTS admin_role_allowlist_role_check;

ALTER TABLE public.admin_role_allowlist
  ADD CONSTRAINT admin_role_allowlist_role_check CHECK (
    role IN (
      'super_admin',
      'creative_admin',
      'marketing_admin',
      'project_admin',
      'programming_seo_admin',
      'marketing_graphics_admin',
      'pm_security_admin'
    )
  );

-- Seed canonical 4 Admin accounts (non-destructive)
INSERT INTO public.admin_role_allowlist (email, member_name, department, role, is_active, notes)
VALUES
  ('jmmadhusudhuoncz@gmail.com', 'Mr. Madhu Sudhuon Barman', 'Programming & SEO · Main Super Admin', 'super_admin', TRUE, 'Main Super Admin — Full system access'),
  ('jsjiboncb@gmail.com', 'Mr. Jibon Barman', 'Creative & Design · Agency Founder', 'creative_admin', TRUE, 'Creative Admin — Creative, 3D, Game, UI/UX & Media'),
  ('shishir.chondro909@gmail.com', 'Mr. Rocky Chondor Dash', 'Marketing & Graphics', 'marketing_admin', TRUE, 'Marketing Admin — Marketing, Branding, Graphics & Social'),
  ('mdbayazidbostame@gmail.com', 'MD Bayazid Bostame', 'Project Management & Cybersecurity', 'project_admin', TRUE, 'Project Admin — Project Management, Orders & Deliverables')
ON CONFLICT (email) DO UPDATE
  SET role = EXCLUDED.role,
      member_name = EXCLUDED.member_name,
      department = EXCLUDED.department,
      is_active = TRUE,
      updated_at = NOW();

-- 3. Harmonize RLS Helper Functions (checks agency_admin_roles + user_roles::text + allowlist)
CREATE OR REPLACE FUNCTION public.is_nitrox_admin()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_email TEXT;
  v_ok BOOLEAN := FALSE;
BEGIN
  IF v_uid IS NULL THEN
    RETURN FALSE;
  END IF;

  -- Check canonical agency_admin_roles table first
  IF to_regclass('public.agency_admin_roles') IS NOT NULL THEN
    EXECUTE
      'SELECT EXISTS (
         SELECT 1 FROM public.agency_admin_roles
         WHERE user_id = $1
           AND is_active = TRUE
           AND role IN (''super_admin'', ''creative_admin'', ''marketing_admin'', ''project_admin'')
       )'
    INTO v_ok
    USING v_uid;

    IF v_ok THEN
      RETURN TRUE;
    END IF;
  END IF;

  -- Check user_roles casting role::text so enum type never throws 22P02
  IF to_regclass('public.user_roles') IS NOT NULL THEN
    EXECUTE
      'SELECT EXISTS (
         SELECT 1 FROM public.user_roles
         WHERE user_id = $1
           AND COALESCE(is_active, TRUE) = TRUE
           AND role::text IN (
             ''super_admin'',
             ''creative_admin'',
             ''marketing_admin'',
             ''project_admin'',
             ''programming_seo_admin'',
             ''marketing_graphics_admin'',
             ''pm_security_admin'',
             ''admin'',
             ''editor'',
             ''project_manager''
           )
       )'
    INTO v_ok
    USING v_uid;

    IF v_ok THEN
      RETURN TRUE;
    END IF;
  END IF;

  -- Check verified JWT email against admin_role_allowlist
  v_email := lower(coalesce(auth.jwt() ->> 'email', ''));
  IF v_email <> '' AND EXISTS (
    SELECT 1 FROM public.admin_role_allowlist
    WHERE lower(email) = v_email AND is_active = TRUE
  ) THEN
    RETURN TRUE;
  END IF;

  RETURN FALSE;
END;
$$;

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_ok BOOLEAN := FALSE;
BEGIN
  IF v_uid IS NULL THEN
    RETURN FALSE;
  END IF;

  IF to_regclass('public.agency_admin_roles') IS NOT NULL THEN
    EXECUTE
      'SELECT EXISTS (
         SELECT 1 FROM public.agency_admin_roles
         WHERE user_id = $1 AND is_active = TRUE AND role = ''super_admin''
       )'
    INTO v_ok
    USING v_uid;
    IF v_ok THEN
      RETURN TRUE;
    END IF;
  END IF;

  IF to_regclass('public.user_roles') IS NOT NULL THEN
    EXECUTE
      'SELECT EXISTS (
         SELECT 1 FROM public.user_roles
         WHERE user_id = $1 AND COALESCE(is_active, TRUE) = TRUE AND role::text = ''super_admin''
       )'
    INTO v_ok
    USING v_uid;
    IF v_ok THEN
      RETURN TRUE;
    END IF;
  END IF;

  RETURN FALSE;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_my_studio_role()
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_role TEXT := NULL;
BEGIN
  IF v_uid IS NULL THEN
    RETURN NULL;
  END IF;

  IF to_regclass('public.agency_admin_roles') IS NOT NULL THEN
    EXECUTE
      'SELECT role FROM public.agency_admin_roles WHERE user_id = $1 AND is_active = TRUE LIMIT 1'
    INTO v_role
    USING v_uid;
    IF v_role IS NOT NULL THEN
      RETURN v_role;
    END IF;
  END IF;

  IF to_regclass('public.user_roles') IS NOT NULL THEN
    EXECUTE
      'SELECT role::text FROM public.user_roles WHERE user_id = $1 AND COALESCE(is_active, TRUE) = TRUE LIMIT 1'
    INTO v_role
    USING v_uid;
  END IF;

  RETURN v_role;
END;
$$;

GRANT EXECUTE ON FUNCTION public.is_nitrox_admin() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_super_admin() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_studio_role() TO anon, authenticated;

ALTER TABLE public.admin_role_allowlist ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins read admin_role_allowlist" ON public.admin_role_allowlist;
CREATE POLICY "Admins read admin_role_allowlist"
  ON public.admin_role_allowlist
  FOR SELECT
  TO authenticated
  USING (
    public.is_nitrox_admin()
    OR lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );

DROP POLICY IF EXISTS "Super admin manage admin_role_allowlist" ON public.admin_role_allowlist;
CREATE POLICY "Super admin manage admin_role_allowlist"
  ON public.admin_role_allowlist
  FOR ALL
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- 4. Upgrade public.team_members for 4-Member Agency Departments
ALTER TABLE IF EXISTS public.team_members
  ADD COLUMN IF NOT EXISTS department TEXT DEFAULT 'NITROX Technology',
  ADD COLUMN IF NOT EXISTS profile_image TEXT,
  ADD COLUMN IF NOT EXISTS avatar_url TEXT,
  ADD COLUMN IF NOT EXISTS skills TEXT[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS tools TEXT[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS experience_summary TEXT,
  ADD COLUMN IF NOT EXISTS project_slugs TEXT[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS admin_role_key TEXT,
  ADD COLUMN IF NOT EXISTS authorized_email TEXT,
  ADD COLUMN IF NOT EXISTS specialist_slug TEXT,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- 5. Upgrade public.projects and public.services for Complete Agency CMS
ALTER TABLE IF EXISTS public.projects
  ADD COLUMN IF NOT EXISTS name TEXT,
  ADD COLUMN IF NOT EXISTS tagline TEXT,
  ADD COLUMN IF NOT EXISTS summary TEXT,
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'live',
  ADD COLUMN IF NOT EXISTS tech_stack TEXT[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS features TEXT[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS key_outcomes TEXT[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS problem_statement TEXT,
  ADD COLUMN IF NOT EXISTS solution_architecture TEXT,
  ADD COLUMN IF NOT EXISTS assigned_team_member_id TEXT,
  ADD COLUMN IF NOT EXISTS assigned_member_name TEXT,
  ADD COLUMN IF NOT EXISTS assigned_department TEXT,
  ADD COLUMN IF NOT EXISTS demo_preview_url TEXT,
  ADD COLUMN IF NOT EXISTS video_url TEXT,
  ADD COLUMN IF NOT EXISTS download_url TEXT,
  ADD COLUMN IF NOT EXISTS gallery_images JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS video_urls JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS attachments JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS client_review_quote TEXT,
  ADD COLUMN IF NOT EXISTS client_review_author TEXT,
  ADD COLUMN IF NOT EXISTS client_review_role TEXT,
  ADD COLUMN IF NOT EXISTS client_review_rating INTEGER,
  ADD COLUMN IF NOT EXISTS client_region TEXT DEFAULT 'Global',
  ADD COLUMN IF NOT EXISTS release_year TEXT DEFAULT '2026',
  ADD COLUMN IF NOT EXISTS display_order INTEGER DEFAULT 1;

ALTER TABLE IF EXISTS public.services
  ADD COLUMN IF NOT EXISTS name TEXT,
  ADD COLUMN IF NOT EXISTS tagline TEXT,
  ADD COLUMN IF NOT EXISTS category_id UUID,
  ADD COLUMN IF NOT EXISTS category_label TEXT,
  ADD COLUMN IF NOT EXISTS icon_name TEXT DEFAULT 'Code2',
  ADD COLUMN IF NOT EXISTS cover_image TEXT,
  ADD COLUMN IF NOT EXISTS detailed_description TEXT,
  ADD COLUMN IF NOT EXISTS deliverables JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS technologies JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS starting_price TEXT,
  ADD COLUMN IF NOT EXISTS cta_label TEXT DEFAULT 'Order This Service',
  ADD COLUMN IF NOT EXISTS cta_href TEXT DEFAULT '/order';

ALTER TABLE IF EXISTS public.navigation_items
  ADD COLUMN IF NOT EXISTS href TEXT,
  ADD COLUMN IF NOT EXISTS location TEXT DEFAULT 'both',
  ADD COLUMN IF NOT EXISTS is_external BOOLEAN DEFAULT FALSE;

ALTER TABLE IF EXISTS public.testimonials
  ADD COLUMN IF NOT EXISTS author_name TEXT,
  ADD COLUMN IF NOT EXISTS author_role TEXT,
  ADD COLUMN IF NOT EXISTS project_name TEXT,
  ADD COLUMN IF NOT EXISTS quote TEXT;

-- 6. Create public.agency_solutions for the Agency Solutions Page & Admin Manager
CREATE TABLE IF NOT EXISTS public.agency_solutions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  department TEXT NOT NULL,
  specialist_name TEXT,
  tagline TEXT,
  summary TEXT,
  description TEXT,
  target_audience TEXT,
  problem_solved TEXT,
  deliverables JSONB DEFAULT '[]'::jsonb,
  key_deliverables JSONB DEFAULT '[]'::jsonb,
  technologies JSONB DEFAULT '[]'::jsonb,
  icon_name TEXT DEFAULT 'Layers',
  cover_image TEXT,
  cta_label TEXT DEFAULT 'Order This Solution',
  display_order INTEGER NOT NULL DEFAULT 1,
  is_featured BOOLEAN NOT NULL DEFAULT TRUE,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.agency_solutions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read published agency_solutions" ON public.agency_solutions;
CREATE POLICY "Public read published agency_solutions"
  ON public.agency_solutions
  FOR SELECT
  USING (is_published = TRUE OR public.is_nitrox_admin());

DROP POLICY IF EXISTS "Admin manage agency_solutions" ON public.agency_solutions;
CREATE POLICY "Admin manage agency_solutions"
  ON public.agency_solutions
  FOR ALL
  TO authenticated
  USING (public.is_nitrox_admin())
  WITH CHECK (public.is_nitrox_admin());

-- 7. Create public.service_orders for Order & Booking System + Client Dashboard
CREATE TABLE IF NOT EXISTS public.service_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_code TEXT UNIQUE NOT NULL,
  client_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  client_name TEXT NOT NULL,
  client_email TEXT NOT NULL,
  client_phone TEXT,
  client_company TEXT,
  company_name TEXT,
  service_id TEXT,
  service_name TEXT NOT NULL,
  demo_project_id TEXT,
  demo_project_slug TEXT,
  demo_project_name TEXT,
  similar_project_slug TEXT,
  similar_project_name TEXT,
  preferred_specialist_id TEXT,
  preferred_specialist_name TEXT,
  preferred_department TEXT,
  project_title TEXT NOT NULL,
  project_details TEXT NOT NULL,
  reference_files JSONB DEFAULT '[]'::jsonb,
  budget_range TEXT,
  deadline_target TEXT,
  deadline_label TEXT,
  request_quotation BOOLEAN NOT NULL DEFAULT TRUE,
  quotation_requested BOOLEAN NOT NULL DEFAULT TRUE,
  status TEXT NOT NULL DEFAULT 'submitted',
  order_status TEXT NOT NULL DEFAULT 'Pending',
  progress_percent INTEGER NOT NULL DEFAULT 15 CHECK (progress_percent >= 0 AND progress_percent <= 100),
  quotation_amount TEXT,
  quotation_currency TEXT DEFAULT 'USD',
  quotation_notes TEXT,
  quotation_status TEXT NOT NULL DEFAULT 'pending',
  assigned_admin_role TEXT,
  internal_admin_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.service_orders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated or public create service_orders" ON public.service_orders;
CREATE POLICY "Authenticated or public create service_orders"
  ON public.service_orders
  FOR INSERT
  WITH CHECK (
    length(trim(client_name)) > 0
    AND length(trim(client_email)) > 3
    AND length(trim(project_title)) > 0
    AND (client_user_id IS NULL OR client_user_id = auth.uid())
  );

DROP POLICY IF EXISTS "Clients read own service_orders" ON public.service_orders;
CREATE POLICY "Clients read own service_orders"
  ON public.service_orders
  FOR SELECT
  TO authenticated
  USING (
    client_user_id = auth.uid()
    OR lower(client_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    OR public.is_nitrox_admin()
  );

DROP POLICY IF EXISTS "Clients update own quotation response" ON public.service_orders;
CREATE POLICY "Clients update own quotation response"
  ON public.service_orders
  FOR UPDATE
  TO authenticated
  USING (
    client_user_id = auth.uid()
    OR lower(client_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    OR public.is_nitrox_admin()
  )
  WITH CHECK (
    client_user_id = auth.uid()
    OR lower(client_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    OR public.is_nitrox_admin()
  );

DROP POLICY IF EXISTS "Admins manage all service_orders" ON public.service_orders;
CREATE POLICY "Admins manage all service_orders"
  ON public.service_orders
  FOR ALL
  TO authenticated
  USING (public.is_nitrox_admin())
  WITH CHECK (public.is_nitrox_admin());

-- 8. Create public.order_messages for Client <-> Admin Order Communication
CREATE TABLE IF NOT EXISTS public.order_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.service_orders(id) ON DELETE CASCADE,
  sender_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  sender_name TEXT NOT NULL,
  sender_role TEXT NOT NULL CHECK (sender_role IN ('client', 'admin')),
  message TEXT NOT NULL,
  attachment_url TEXT,
  attachment_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.order_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Order participants read order_messages" ON public.order_messages;
CREATE POLICY "Order participants read order_messages"
  ON public.order_messages
  FOR SELECT
  TO authenticated
  USING (
    public.is_nitrox_admin()
    OR EXISTS (
      SELECT 1 FROM public.service_orders o
      WHERE o.id = order_messages.order_id
        AND (
          o.client_user_id = auth.uid()
          OR lower(o.client_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
        )
    )
  );

DROP POLICY IF EXISTS "Order participants insert order_messages" ON public.order_messages;
CREATE POLICY "Order participants insert order_messages"
  ON public.order_messages
  FOR INSERT
  TO authenticated
  WITH CHECK (
    length(trim(message)) > 0
    AND (
      public.is_nitrox_admin()
      OR EXISTS (
        SELECT 1 FROM public.service_orders o
        WHERE o.id = order_messages.order_id
          AND (
            o.client_user_id = auth.uid()
            OR lower(o.client_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
          )
      )
    )
  );

-- 9. Create public.order_deliverables for Secure File Delivery to Clients
CREATE TABLE IF NOT EXISTS public.order_deliverables (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.service_orders(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  file_type TEXT NOT NULL DEFAULT 'ZIP',
  file_kind TEXT DEFAULT 'ZIP',
  file_url TEXT NOT NULL,
  storage_bucket TEXT,
  storage_path TEXT,
  file_size_label TEXT,
  version_label TEXT DEFAULT 'v1.0',
  uploaded_by_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.order_deliverables ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Order participants read order_deliverables" ON public.order_deliverables;
CREATE POLICY "Order participants read order_deliverables"
  ON public.order_deliverables
  FOR SELECT
  TO authenticated
  USING (
    public.is_nitrox_admin()
    OR EXISTS (
      SELECT 1 FROM public.service_orders o
      WHERE o.id = order_deliverables.order_id
        AND (
          o.client_user_id = auth.uid()
          OR lower(o.client_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
        )
    )
  );

DROP POLICY IF EXISTS "Admins manage order_deliverables" ON public.order_deliverables;
CREATE POLICY "Admins manage order_deliverables"
  ON public.order_deliverables
  FOR ALL
  TO authenticated
  USING (public.is_nitrox_admin())
  WITH CHECK (public.is_nitrox_admin());

-- 10. Create website-media & all required Storage Buckets + Safe Role-Based RLS Policies
INSERT INTO storage.buckets (id, name, public)
VALUES
  ('website-media', 'website-media', true),
  ('public-assets', 'public-assets', true),
  ('project-covers', 'project-covers', true),
  ('project-gallery', 'project-gallery', true),
  ('project-videos', 'project-videos', true),
  ('project-downloads', 'project-downloads', true),
  ('certificates', 'certificates', true),
  ('technology-icons', 'technology-icons', true),
  ('site-videos', 'site-videos', true),
  ('enquiry-attachments', 'enquiry-attachments', false),
  ('private-documents', 'private-documents', false),
  ('private-attachments', 'private-attachments', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public read website-media and public agency buckets" ON storage.objects;
CREATE POLICY "Public read website-media and public agency buckets"
  ON storage.objects
  FOR SELECT
  USING (
    bucket_id IN (
      'website-media',
      'public-assets',
      'project-covers',
      'project-gallery',
      'project-videos',
      'project-downloads',
      'certificates',
      'technology-icons',
      'site-videos',
      'project-assets',
      'design-library',
      'model-library',
      'application-releases'
    )
  );

DROP POLICY IF EXISTS "Agency admins upload to website-media and public buckets" ON storage.objects;
CREATE POLICY "Agency admins upload to website-media and public buckets"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id IN (
      'website-media',
      'public-assets',
      'project-covers',
      'project-gallery',
      'project-videos',
      'project-downloads',
      'certificates',
      'technology-icons',
      'site-videos',
      'project-assets',
      'design-library',
      'model-library',
      'application-releases'
    )
    AND public.is_nitrox_admin()
  );

DROP POLICY IF EXISTS "Agency admins update website-media and public buckets" ON storage.objects;
CREATE POLICY "Agency admins update website-media and public buckets"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id IN (
      'website-media',
      'public-assets',
      'project-covers',
      'project-gallery',
      'project-videos',
      'project-downloads',
      'certificates',
      'technology-icons',
      'site-videos',
      'project-assets',
      'design-library',
      'model-library',
      'application-releases'
    )
    AND public.is_nitrox_admin()
  )
  WITH CHECK (public.is_nitrox_admin());

DROP POLICY IF EXISTS "Agency admins delete from website-media and public buckets" ON storage.objects;
CREATE POLICY "Agency admins delete from website-media and public buckets"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id IN (
      'website-media',
      'public-assets',
      'project-covers',
      'project-gallery',
      'project-videos',
      'project-downloads',
      'certificates',
      'technology-icons',
      'site-videos',
      'project-assets',
      'design-library',
      'model-library',
      'application-releases'
    )
    AND public.is_nitrox_admin()
  );

DROP POLICY IF EXISTS "Public and clients upload enquiry-attachments" ON storage.objects;
CREATE POLICY "Public and clients upload enquiry-attachments"
  ON storage.objects
  FOR INSERT
  WITH CHECK (bucket_id IN ('enquiry-attachments', 'private-attachments'));

DROP POLICY IF EXISTS "Admins read enquiry-attachments" ON storage.objects;
CREATE POLICY "Admins read enquiry-attachments"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id IN ('enquiry-attachments', 'private-attachments', 'private-documents')
    AND (public.is_nitrox_admin() OR owner = auth.uid())
  );
