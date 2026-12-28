-- =============================================================================
-- NITROX TECHNOLOGY — 011 MASTER SCHEMA, RBAC & STORAGE REPAIR MIGRATION
-- Target Project: https://yoazcgwmbxsswtsyuhug.supabase.co
--
-- PURPOSE:
--   Single-click, 100% idempotent master SQL script that repairs all missing
--   tables, missing columns on existing tables, 4-Admin RBAC helper functions,
--   and the "website-media" Storage bucket + RLS policies without dropping or
--   overwriting any existing records.
-- =============================================================================

-- 1. CORE 4-ADMIN RBAC TABLE & SECURITY DEFINER FUNCTIONS
CREATE TABLE IF NOT EXISTS public.agency_admin_roles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT UNIQUE NOT NULL,
  role TEXT NOT NULL CHECK (
    role IN ('super_admin', 'creative_admin', 'marketing_admin', 'project_admin')
  ),
  full_name TEXT NOT NULL,
  department TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE IF EXISTS public.agency_admin_roles
  ADD COLUMN IF NOT EXISTS department TEXT,
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE OR REPLACE FUNCTION public.has_agency_role(required_role TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_role TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RETURN FALSE;
  END IF;

  SELECT role INTO v_role
  FROM public.agency_admin_roles
  WHERE user_id = v_uid
    AND is_active = TRUE
  LIMIT 1;

  IF v_role IS NULL THEN
    RETURN FALSE;
  END IF;

  -- super_admin holds global authority across all agency permission checks
  IF v_role = 'super_admin' THEN
    RETURN TRUE;
  END IF;

  RETURN lower(v_role) = lower(trim(coalesce(required_role, '')));
END;
$$;

CREATE OR REPLACE FUNCTION public.is_agency_admin()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT (
    public.has_agency_role('super_admin')
    OR public.has_agency_role('creative_admin')
    OR public.has_agency_role('marketing_admin')
    OR public.has_agency_role('project_admin')
  );
$$;

CREATE OR REPLACE FUNCTION public.is_nitrox_admin()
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

  IF public.is_agency_admin() THEN
    RETURN TRUE;
  END IF;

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

  RETURN FALSE;
END;
$$;

GRANT EXECUTE ON FUNCTION public.has_agency_role(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_agency_admin() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_nitrox_admin() TO anon, authenticated;

ALTER TABLE public.agency_admin_roles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own agency_admin_roles or super_admin reads all" ON public.agency_admin_roles;
CREATE POLICY "Users read own agency_admin_roles or super_admin reads all"
  ON public.agency_admin_roles
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid() OR public.has_agency_role('super_admin'));

DROP POLICY IF EXISTS "Only super_admin manages agency_admin_roles" ON public.agency_admin_roles;
CREATE POLICY "Only super_admin manages agency_admin_roles"
  ON public.agency_admin_roles
  FOR ALL
  TO authenticated
  USING (public.has_agency_role('super_admin'))
  WITH CHECK (public.has_agency_role('super_admin'));

-- Auto-bind the 4 authorized Admin accounts from auth.users if they already exist
INSERT INTO public.agency_admin_roles (user_id, email, role, full_name, department, is_active)
SELECT id, lower(email), 'super_admin', 'Mr. Madhu Sudhuon Barman', 'Programming & SEO', TRUE
FROM auth.users WHERE lower(email) = 'jmmadhusudhuoncz@gmail.com'
ON CONFLICT (user_id) DO UPDATE
  SET role = 'super_admin', is_active = TRUE, updated_at = NOW();

INSERT INTO public.agency_admin_roles (user_id, email, role, full_name, department, is_active)
SELECT id, lower(email), 'creative_admin', 'Mr. Jibon Barman', 'Creative & Design', TRUE
FROM auth.users WHERE lower(email) = 'jsjiboncb@gmail.com'
ON CONFLICT (user_id) DO UPDATE
  SET role = 'creative_admin', is_active = TRUE, updated_at = NOW();

INSERT INTO public.agency_admin_roles (user_id, email, role, full_name, department, is_active)
SELECT id, lower(email), 'marketing_admin', 'Mr. Rocky Chondor Dash', 'Marketing & Graphics', TRUE
FROM auth.users WHERE lower(email) = 'shishir.chondro909@gmail.com'
ON CONFLICT (user_id) DO UPDATE
  SET role = 'marketing_admin', is_active = TRUE, updated_at = NOW();

INSERT INTO public.agency_admin_roles (user_id, email, role, full_name, department, is_active)
SELECT id, lower(email), 'project_admin', 'MD Bayazid Bostame', 'Project Management & Cybersecurity', TRUE
FROM auth.users WHERE lower(email) = 'mdbayazidbostame@gmail.com'
ON CONFLICT (user_id) DO UPDATE
  SET role = 'project_admin', is_active = TRUE, updated_at = NOW();

-- 2. EXPAND EXISTING CORE TABLES WITH MISSING CMS COLUMNS (NON-DESTRUCTIVE)
ALTER TABLE IF EXISTS public.site_settings
  ADD COLUMN IF NOT EXISTS id UUID DEFAULT gen_random_uuid(),
  ADD COLUMN IF NOT EXISTS brand_name TEXT DEFAULT 'NITROX Technology',
  ADD COLUMN IF NOT EXISTS founder_name TEXT DEFAULT 'Mr. Jibon Barman',
  ADD COLUMN IF NOT EXISTS tagline TEXT,
  ADD COLUMN IF NOT EXISTS hero_badge TEXT,
  ADD COLUMN IF NOT EXISTS hero_headline TEXT,
  ADD COLUMN IF NOT EXISTS hero_subheadline TEXT,
  ADD COLUMN IF NOT EXISTS hero_cta_primary_text TEXT,
  ADD COLUMN IF NOT EXISTS hero_cta_secondary_text TEXT,
  ADD COLUMN IF NOT EXISTS company_overview TEXT,
  ADD COLUMN IF NOT EXISTS mission_statement TEXT,
  ADD COLUMN IF NOT EXISTS vision_statement TEXT,
  ADD COLUMN IF NOT EXISTS logo_url TEXT,
  ADD COLUMN IF NOT EXISTS hero_image_url TEXT,
  ADD COLUMN IF NOT EXISTS founder_image_url TEXT,
  ADD COLUMN IF NOT EXISTS contact_email TEXT,
  ADD COLUMN IF NOT EXISTS contact_phone TEXT,
  ADD COLUMN IF NOT EXISTS whatsapp_number TEXT,
  ADD COLUMN IF NOT EXISTS location_text TEXT,
  ADD COLUMN IF NOT EXISTS availability_status TEXT,
  ADD COLUMN IF NOT EXISTS social_links JSONB DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS seo_defaults JSONB DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS carousel_settings JSONB DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS theme_settings JSONB DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS development_steps JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS contact_channels JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS contact_form_settings JSONB DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS privacy_policy_content TEXT,
  ADD COLUMN IF NOT EXISTS terms_conditions_content TEXT,
  ADD COLUMN IF NOT EXISTS animation_settings JSONB DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS cta_blocks JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS footer_settings JSONB DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS about_agency_pillars JSONB DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS robot_support_config JSONB DEFAULT '{}'::jsonb;

ALTER TABLE IF EXISTS public.navigation_items
  ADD COLUMN IF NOT EXISTS href TEXT,
  ADD COLUMN IF NOT EXISTS url TEXT,
  ADD COLUMN IF NOT EXISTS location TEXT DEFAULT 'both',
  ADD COLUMN IF NOT EXISTS is_external BOOLEAN DEFAULT FALSE;

ALTER TABLE IF EXISTS public.services
  ADD COLUMN IF NOT EXISTS name TEXT,
  ADD COLUMN IF NOT EXISTS title TEXT,
  ADD COLUMN IF NOT EXISTS tagline TEXT,
  ADD COLUMN IF NOT EXISTS category_id UUID,
  ADD COLUMN IF NOT EXISTS category_label TEXT,
  ADD COLUMN IF NOT EXISTS icon_name TEXT DEFAULT 'Code2',
  ADD COLUMN IF NOT EXISTS icon TEXT DEFAULT 'Code2',
  ADD COLUMN IF NOT EXISTS cover_image TEXT,
  ADD COLUMN IF NOT EXISTS detailed_description TEXT,
  ADD COLUMN IF NOT EXISTS full_description TEXT,
  ADD COLUMN IF NOT EXISTS deliverables JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS features JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS technologies JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS starting_price TEXT,
  ADD COLUMN IF NOT EXISTS cta_label TEXT DEFAULT 'Order This Service',
  ADD COLUMN IF NOT EXISTS cta_href TEXT DEFAULT '/order';

ALTER TABLE IF EXISTS public.projects
  ADD COLUMN IF NOT EXISTS name TEXT,
  ADD COLUMN IF NOT EXISTS title TEXT,
  ADD COLUMN IF NOT EXISTS tagline TEXT,
  ADD COLUMN IF NOT EXISTS summary TEXT,
  ADD COLUMN IF NOT EXISTS short_description TEXT,
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS full_description TEXT,
  ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'live',
  ADD COLUMN IF NOT EXISTS project_status TEXT DEFAULT 'live',
  ADD COLUMN IF NOT EXISTS tech_stack TEXT[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS technologies TEXT[] DEFAULT '{}',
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

ALTER TABLE IF EXISTS public.team_members
  ADD COLUMN IF NOT EXISTS department TEXT DEFAULT 'Programming & SEO',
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

ALTER TABLE IF EXISTS public.testimonials
  ADD COLUMN IF NOT EXISTS author_name TEXT,
  ADD COLUMN IF NOT EXISTS client_name TEXT,
  ADD COLUMN IF NOT EXISTS author_role TEXT,
  ADD COLUMN IF NOT EXISTS project_name TEXT,
  ADD COLUMN IF NOT EXISTS quote TEXT,
  ADD COLUMN IF NOT EXISTS message TEXT;

ALTER TABLE IF EXISTS public.contact_enquiries
  ADD COLUMN IF NOT EXISTS service_interest TEXT,
  ADD COLUMN IF NOT EXISTS project_type TEXT,
  ADD COLUMN IF NOT EXISTS budget_range TEXT,
  ADD COLUMN IF NOT EXISTS timeline TEXT,
  ADD COLUMN IF NOT EXISTS company TEXT,
  ADD COLUMN IF NOT EXISTS country_timezone TEXT,
  ADD COLUMN IF NOT EXISTS attachment_path TEXT,
  ADD COLUMN IF NOT EXISTS privacy_consent BOOLEAN DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'new',
  ADD COLUMN IF NOT EXISTS enquiry_status TEXT DEFAULT 'new';

ALTER TABLE IF EXISTS public.asset_library
  ADD COLUMN IF NOT EXISTS title TEXT,
  ADD COLUMN IF NOT EXISTS file_name TEXT,
  ADD COLUMN IF NOT EXISTS file_url TEXT,
  ADD COLUMN IF NOT EXISTS public_url TEXT,
  ADD COLUMN IF NOT EXISTS storage_path TEXT,
  ADD COLUMN IF NOT EXISTS file_path TEXT,
  ADD COLUMN IF NOT EXISTS bucket_id TEXT DEFAULT 'website-media',
  ADD COLUMN IF NOT EXISTS bucket_name TEXT DEFAULT 'website-media',
  ADD COLUMN IF NOT EXISTS file_type TEXT DEFAULT 'image',
  ADD COLUMN IF NOT EXISTS is_public BOOLEAN DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS is_published BOOLEAN DEFAULT TRUE;

-- 3. CREATE ALL MISSING CMS & BUSINESS PLATFORM TABLES IF NOT EXISTS
CREATE TABLE IF NOT EXISTS public.service_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  description TEXT,
  display_order INTEGER NOT NULL DEFAULT 1,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.demo_projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  category TEXT NOT NULL,
  badge_text TEXT DEFAULT 'DEMO',
  short_description TEXT NOT NULL,
  full_description TEXT,
  cover_image TEXT,
  technologies JSONB DEFAULT '[]'::jsonb,
  demo_url TEXT,
  github_url TEXT,
  display_order INTEGER NOT NULL DEFAULT 1,
  is_featured BOOLEAN NOT NULL DEFAULT TRUE,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.skill_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  icon TEXT DEFAULT 'Cpu',
  description TEXT,
  display_order INTEGER NOT NULL DEFAULT 1,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.skills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id UUID REFERENCES public.skill_categories(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  icon TEXT DEFAULT 'Code2',
  icon_provider TEXT DEFAULT 'simple-icons',
  icon_key TEXT,
  custom_icon_url TEXT,
  custom_svg TEXT,
  icon_size INTEGER DEFAULT 20,
  learning_status TEXT DEFAULT 'Actively Used',
  level_label TEXT DEFAULT 'Actively Used',
  assigned_members JSONB DEFAULT '[]'::jsonb,
  related_projects JSONB DEFAULT '[]'::jsonb,
  description TEXT,
  orbit_ring INTEGER NOT NULL DEFAULT 1,
  orbit_angle NUMERIC NOT NULL DEFAULT 0,
  orbit_speed NUMERIC NOT NULL DEFAULT 1.0,
  display_order INTEGER NOT NULL DEFAULT 1,
  is_featured BOOLEAN NOT NULL DEFAULT TRUE,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.orbit_stack_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  section_title TEXT DEFAULT 'TECHNOLOGY & TOOLS OVERVIEW',
  section_subtitle TEXT DEFAULT 'The technologies, creative software and engineering tools powering our work.',
  core_title TEXT DEFAULT 'NITROX',
  core_subtitle TEXT DEFAULT 'TECHNOLOGY',
  orbit_speed_multiplier NUMERIC DEFAULT 1.0,
  ring_count INTEGER DEFAULT 6,
  enable_drag_rotation BOOLEAN DEFAULT TRUE,
  pause_on_hover BOOLEAN DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.development_sections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  short_description TEXT NOT NULL,
  full_description TEXT,
  technologies JSONB DEFAULT '[]'::jsonb,
  highlights JSONB DEFAULT '[]'::jsonb,
  icon TEXT DEFAULT 'Code2',
  image_url TEXT,
  display_order INTEGER NOT NULL DEFAULT 1,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.certificates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  issuing_organization TEXT NOT NULL,
  category TEXT DEFAULT 'Programming',
  issue_date TEXT,
  credential_id TEXT,
  file_url TEXT,
  file_type TEXT DEFAULT 'image',
  verification_url TEXT,
  description TEXT,
  display_order INTEGER NOT NULL DEFAULT 1,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.experience_milestones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  period_label TEXT NOT NULL,
  category TEXT,
  description TEXT NOT NULL,
  icon TEXT DEFAULT 'Compass',
  image_url TEXT,
  display_order INTEGER NOT NULL DEFAULT 1,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.achievements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  category TEXT DEFAULT 'Technical Milestone',
  metric_label TEXT,
  date_label TEXT,
  description TEXT NOT NULL,
  icon TEXT DEFAULT 'Award',
  is_verified BOOLEAN NOT NULL DEFAULT TRUE,
  display_order INTEGER NOT NULL DEFAULT 1,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.faq_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  display_order INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.site_video_animations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  section TEXT NOT NULL DEFAULT 'home',
  video_url TEXT NOT NULL,
  mobile_video_url TEXT,
  poster_url TEXT,
  fallback_image_url TEXT,
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  autoplay BOOLEAN NOT NULL DEFAULT TRUE,
  muted BOOLEAN NOT NULL DEFAULT TRUE,
  loop BOOLEAN NOT NULL DEFAULT TRUE,
  plays_inline BOOLEAN NOT NULL DEFAULT TRUE,
  overlay_intensity INTEGER NOT NULL DEFAULT 62,
  overlay_tint TEXT NOT NULL DEFAULT 'emerald-dark',
  object_position TEXT NOT NULL DEFAULT 'center',
  animation_style TEXT,
  visual_theme TEXT,
  duration_seconds NUMERIC,
  display_order INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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
  progress_percent INTEGER NOT NULL DEFAULT 15,
  quotation_amount TEXT,
  quotation_currency TEXT DEFAULT 'USD',
  quotation_notes TEXT,
  quotation_status TEXT NOT NULL DEFAULT 'pending',
  assigned_admin_role TEXT,
  internal_admin_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.specialist_bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_code TEXT UNIQUE NOT NULL,
  client_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  client_name TEXT NOT NULL,
  client_email TEXT NOT NULL,
  client_phone TEXT,
  company_name TEXT,
  department TEXT NOT NULL,
  specialist_id TEXT NOT NULL,
  specialist_name TEXT NOT NULL,
  specialist_email TEXT,
  preferred_date TEXT NOT NULL,
  preferred_time TEXT NOT NULL,
  consultation_type TEXT NOT NULL,
  project_summary TEXT NOT NULL,
  budget_range TEXT,
  status TEXT NOT NULL DEFAULT 'Pending',
  admin_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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

-- 4. ENABLE RLS & APPLY ROLE-BASED POLICIES ACROSS ALL TABLES
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'site_settings',
    'navigation_items',
    'services',
    'service_categories',
    'projects',
    'project_categories',
    'demo_projects',
    'team_members',
    'skill_categories',
    'skills',
    'orbit_stack_settings',
    'development_sections',
    'certificates',
    'experience_milestones',
    'achievements',
    'testimonials',
    'faq_categories',
    'faqs',
    'site_video_animations',
    'agency_solutions',
    'asset_library'
  ] LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', t);
      EXECUTE format('DROP POLICY IF EXISTS "Public read %I" ON public.%I;', t, t);
      EXECUTE format('CREATE POLICY "Public read %I" ON public.%I FOR SELECT USING (true);', t, t);
      EXECUTE format('DROP POLICY IF EXISTS "Agency admins manage %I" ON public.%I;', t, t);
      EXECUTE format(
        'CREATE POLICY "Agency admins manage %I" ON public.%I FOR ALL TO authenticated USING (public.is_nitrox_admin()) WITH CHECK (public.is_nitrox_admin());',
        t, t
      );
    END IF;
  END LOOP;
END $$;

ALTER TABLE public.contact_enquiries ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anyone can submit contact_enquiries" ON public.contact_enquiries;
CREATE POLICY "Anyone can submit contact_enquiries"
  ON public.contact_enquiries FOR INSERT
  WITH CHECK (length(trim(name)) > 0 AND length(trim(email)) > 3);

DROP POLICY IF EXISTS "Admins manage contact_enquiries" ON public.contact_enquiries;
CREATE POLICY "Admins manage contact_enquiries"
  ON public.contact_enquiries FOR ALL TO authenticated
  USING (public.is_nitrox_admin())
  WITH CHECK (public.is_nitrox_admin());

ALTER TABLE public.service_orders ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anyone can submit service_orders" ON public.service_orders;
CREATE POLICY "Anyone can submit service_orders"
  ON public.service_orders FOR INSERT
  WITH CHECK (length(trim(client_name)) > 0 AND length(trim(client_email)) > 3);

DROP POLICY IF EXISTS "Clients and admins read service_orders" ON public.service_orders;
CREATE POLICY "Clients and admins read service_orders"
  ON public.service_orders FOR SELECT
  USING (
    public.is_nitrox_admin()
    OR (auth.uid() IS NOT NULL AND client_user_id = auth.uid())
    OR lower(client_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );

DROP POLICY IF EXISTS "Clients and admins update service_orders" ON public.service_orders;
CREATE POLICY "Clients and admins update service_orders"
  ON public.service_orders FOR UPDATE TO authenticated
  USING (
    public.is_nitrox_admin()
    OR client_user_id = auth.uid()
    OR lower(client_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  )
  WITH CHECK (
    public.is_nitrox_admin()
    OR client_user_id = auth.uid()
    OR lower(client_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );

ALTER TABLE public.specialist_bookings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anyone can submit specialist_bookings" ON public.specialist_bookings;
CREATE POLICY "Anyone can submit specialist_bookings"
  ON public.specialist_bookings FOR INSERT
  WITH CHECK (length(trim(client_name)) > 0 AND length(trim(client_email)) > 3);

DROP POLICY IF EXISTS "Clients and admins read specialist_bookings" ON public.specialist_bookings;
CREATE POLICY "Clients and admins read specialist_bookings"
  ON public.specialist_bookings FOR SELECT
  USING (
    public.is_nitrox_admin()
    OR (auth.uid() IS NOT NULL AND client_user_id = auth.uid())
    OR lower(client_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );

DROP POLICY IF EXISTS "Admins manage specialist_bookings" ON public.specialist_bookings;
CREATE POLICY "Admins manage specialist_bookings"
  ON public.specialist_bookings FOR ALL TO authenticated
  USING (public.is_nitrox_admin())
  WITH CHECK (public.is_nitrox_admin());

-- 5. STORAGE BUCKETS & ROLE-BASED STORAGE RLS ("website-media" FIX)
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
  ON storage.objects FOR SELECT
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

DROP POLICY IF EXISTS "Agency admins manage website-media and public buckets" ON storage.objects;
CREATE POLICY "Agency admins manage website-media and public buckets"
  ON storage.objects FOR ALL TO authenticated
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

DROP POLICY IF EXISTS "Clients upload private reference attachments" ON storage.objects;
CREATE POLICY "Clients upload private reference attachments"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id IN ('enquiry-attachments', 'private-attachments'));

DROP POLICY IF EXISTS "Authorized owners and admins read private attachments" ON storage.objects;
CREATE POLICY "Authorized owners and admins read private attachments"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id IN ('enquiry-attachments', 'private-attachments', 'private-documents')
    AND (public.is_nitrox_admin() OR owner = auth.uid())
  );
