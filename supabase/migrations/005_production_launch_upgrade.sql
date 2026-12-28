-- =============================================================================
-- NITROX TECHNOLOGIES — PRODUCTION LAUNCH UPGRADE MIGRATION (005)
-- Non-destructive, idempotent schema upgrade & initial seed for Supabase.
-- Safe to run on both fresh databases and the existing yoazcgwmbxsswtsyuhug DB.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. UPGRADE EXISTING TABLES (NON-DESTRUCTIVE ADD COLUMN IF NOT EXISTS)
-- -----------------------------------------------------------------------------

-- 1.1 site_settings
CREATE TABLE IF NOT EXISTS public.site_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.site_settings
  ADD COLUMN IF NOT EXISTS id UUID DEFAULT gen_random_uuid(),
  ADD COLUMN IF NOT EXISTS brand_name TEXT NOT NULL DEFAULT 'NITROX Technologies',
  ADD COLUMN IF NOT EXISTS founder_name TEXT NOT NULL DEFAULT 'JM Madhu Sudhuon CZ',
  ADD COLUMN IF NOT EXISTS logo_url TEXT NOT NULL DEFAULT '/assets/nitrox-logo-official.png',
  ADD COLUMN IF NOT EXISTS tagline TEXT NOT NULL DEFAULT 'BUILDING THE FUTURE. ENGINEERING INNOVATION.',
  ADD COLUMN IF NOT EXISTS hero_badge TEXT NOT NULL DEFAULT 'FRONTEND DEVELOPER • SOFTWARE DEVELOPER • AI / ML EXPLORER • ENGINEERING ENTHUSIAST',
  ADD COLUMN IF NOT EXISTS hero_headline TEXT NOT NULL DEFAULT 'BUILDING INTELLIGENT DIGITAL EXPERIENCES.',
  ADD COLUMN IF NOT EXISTS hero_subheadline TEXT NOT NULL DEFAULT 'I’m JM Madhu Sudhuon CZ, founder of NITROX Technologies — exploring and building modern web platforms, full-stack software, interactive digital products, and future-ready engineering concepts.',
  ADD COLUMN IF NOT EXISTS hero_cta_primary_text TEXT NOT NULL DEFAULT 'View My Projects',
  ADD COLUMN IF NOT EXISTS hero_cta_primary_href TEXT NOT NULL DEFAULT '/projects',
  ADD COLUMN IF NOT EXISTS hero_cta_secondary_text TEXT NOT NULL DEFAULT 'Explore Services',
  ADD COLUMN IF NOT EXISTS hero_cta_secondary_href TEXT NOT NULL DEFAULT '/services',
  ADD COLUMN IF NOT EXISTS company_overview TEXT NOT NULL DEFAULT 'NITROX Technologies is a professional technology development agency and digital engineering showcase founded by JM Madhu Sudhuon CZ, serving Bangladesh and international clients.',
  ADD COLUMN IF NOT EXISTS mission_statement TEXT NOT NULL DEFAULT 'To engineer reliable, visually distinctive, and intelligent digital products that transform ambitious ideas into production reality.',
  ADD COLUMN IF NOT EXISTS vision_statement TEXT NOT NULL DEFAULT 'To bridge modern software development, interactive design, artificial intelligence, robotics, and space engineering into one forward-looking technology practice.',
  ADD COLUMN IF NOT EXISTS contact_email TEXT NOT NULL DEFAULT 'contact@nitrox.tech',
  ADD COLUMN IF NOT EXISTS contact_phone TEXT NOT NULL DEFAULT '+880 1700-000000',
  ADD COLUMN IF NOT EXISTS contact_location TEXT NOT NULL DEFAULT 'Dhaka, Bangladesh (Serving Global Clients)',
  ADD COLUMN IF NOT EXISTS whatsapp_number TEXT NOT NULL DEFAULT '+8801700000000',
  ADD COLUMN IF NOT EXISTS availability_status TEXT NOT NULL DEFAULT 'Available for New Projects & Engineering Collaborations',
  ADD COLUMN IF NOT EXISTS social_links JSONB NOT NULL DEFAULT '{"github":"https://github.com","linkedin":"https://linkedin.com","x":"https://x.com","facebook":"https://facebook.com","instagram":"https://instagram.com"}'::jsonb,
  ADD COLUMN IF NOT EXISTS seo_defaults JSONB NOT NULL DEFAULT '{"meta_title":"NITROX Technologies — Building the Future. Engineering Innovation.","meta_description":"Official website of NITROX Technologies, founded by JM Madhu Sudhuon CZ. Full-stack web development, software engineering, AI/ML exploration, UI/UX design, 3D modeling, and robotics concepts.","og_image":"/assets/nitrox-logo-official.png","keywords":["NITROX Technologies","JM Madhu Sudhuon CZ","Full-Stack Development","Supabase","React","AI ML","Bangladesh Tech Agency"]}'::jsonb,
  ADD COLUMN IF NOT EXISTS carousel_settings JSONB NOT NULL DEFAULT '{"autoplay":true,"direction":"ltr","speed_ms":4200,"infinite_loop":true,"pause_on_hover":true,"visible_cards":5,"perspective_px":1300}'::jsonb,
  ADD COLUMN IF NOT EXISTS footer_text TEXT NOT NULL DEFAULT '© 2025 NITROX Technologies. All rights reserved.';

-- 1.2 user_roles
CREATE TABLE IF NOT EXISTS public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  role TEXT NOT NULL DEFAULT 'admin',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.user_roles
  ADD COLUMN IF NOT EXISTS id UUID DEFAULT gen_random_uuid(),
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- 1.3 Admin helper function
CREATE OR REPLACE FUNCTION public.is_admin_or_editor()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = auth.uid()
      AND role IN ('super_admin', 'admin', 'editor', 'project_manager')
      AND COALESCE(is_active, true) = true
  );
$$;

-- 1.4 navigation_items
CREATE TABLE IF NOT EXISTS public.navigation_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  label TEXT NOT NULL,
  href TEXT NOT NULL DEFAULT '/',
  location TEXT NOT NULL DEFAULT 'both',
  display_order INTEGER NOT NULL DEFAULT 1,
  is_published BOOLEAN NOT NULL DEFAULT true,
  is_external BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.navigation_items
  ADD COLUMN IF NOT EXISTS href TEXT,
  ADD COLUMN IF NOT EXISTS url TEXT,
  ADD COLUMN IF NOT EXISTS location TEXT NOT NULL DEFAULT 'both',
  ADD COLUMN IF NOT EXISTS is_external BOOLEAN NOT NULL DEFAULT false;

-- 1.5 service_categories & services
CREATE TABLE IF NOT EXISTS public.service_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT,
  display_order INTEGER NOT NULL DEFAULT 1,
  is_published BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS public.services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id UUID REFERENCES public.service_categories(id) ON DELETE SET NULL,
  name TEXT NOT NULL DEFAULT 'Service',
  slug TEXT NOT NULL UNIQUE,
  tagline TEXT,
  short_description TEXT NOT NULL DEFAULT '',
  detailed_description TEXT,
  icon_name TEXT NOT NULL DEFAULT 'Code2',
  cover_image TEXT,
  deliverables JSONB NOT NULL DEFAULT '[]'::jsonb,
  technologies JSONB NOT NULL DEFAULT '[]'::jsonb,
  process_steps JSONB NOT NULL DEFAULT '[]'::jsonb,
  cta_label TEXT NOT NULL DEFAULT 'Request Service',
  cta_href TEXT NOT NULL DEFAULT '/contact',
  display_order INTEGER NOT NULL DEFAULT 1,
  is_featured BOOLEAN NOT NULL DEFAULT false,
  is_published BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.services
  ADD COLUMN IF NOT EXISTS category_id UUID REFERENCES public.service_categories(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS name TEXT,
  ADD COLUMN IF NOT EXISTS tagline TEXT,
  ADD COLUMN IF NOT EXISTS detailed_description TEXT,
  ADD COLUMN IF NOT EXISTS icon_name TEXT DEFAULT 'Code2',
  ADD COLUMN IF NOT EXISTS cover_image TEXT,
  ADD COLUMN IF NOT EXISTS deliverables JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS technologies JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS process_steps JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS cta_label TEXT DEFAULT 'Request Service',
  ADD COLUMN IF NOT EXISTS cta_href TEXT DEFAULT '/contact',
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();

-- 1.6 project_categories, projects & project_images
CREATE TABLE IF NOT EXISTS public.project_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT,
  display_order INTEGER NOT NULL DEFAULT 1,
  is_published BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS public.projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id UUID REFERENCES public.project_categories(id) ON DELETE SET NULL,
  name TEXT NOT NULL DEFAULT 'Project',
  slug TEXT NOT NULL UNIQUE,
  tagline TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL DEFAULT '',
  description TEXT,
  problem_statement TEXT,
  solution_architecture TEXT,
  key_outcomes JSONB NOT NULL DEFAULT '[]'::jsonb,
  features JSONB NOT NULL DEFAULT '[]'::jsonb,
  tech_stack JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'live',
  client_region TEXT,
  release_year TEXT DEFAULT '2025',
  cover_image TEXT,
  video_url TEXT,
  live_url TEXT,
  demo_url TEXT,
  github_url TEXT,
  download_url TEXT,
  display_order INTEGER NOT NULL DEFAULT 1,
  is_featured BOOLEAN NOT NULL DEFAULT true,
  is_published BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS name TEXT,
  ADD COLUMN IF NOT EXISTS tagline TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS summary TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS problem_statement TEXT,
  ADD COLUMN IF NOT EXISTS solution_architecture TEXT,
  ADD COLUMN IF NOT EXISTS key_outcomes JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS features JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS tech_stack JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'live',
  ADD COLUMN IF NOT EXISTS client_region TEXT,
  ADD COLUMN IF NOT EXISTS release_year TEXT DEFAULT '2025',
  ADD COLUMN IF NOT EXISTS video_url TEXT,
  ADD COLUMN IF NOT EXISTS demo_url TEXT,
  ADD COLUMN IF NOT EXISTS download_url TEXT,
  ADD COLUMN IF NOT EXISTS display_order INTEGER DEFAULT 1,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();

CREATE TABLE IF NOT EXISTS public.project_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  image_url TEXT NOT NULL,
  caption TEXT,
  display_order INTEGER NOT NULL DEFAULT 1
);

-- 1.7 skill_categories, skills & orbit_stack_settings
CREATE TABLE IF NOT EXISTS public.skill_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT,
  icon TEXT NOT NULL DEFAULT 'Code2',
  display_order INTEGER NOT NULL DEFAULT 1,
  is_published BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.skills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id UUID REFERENCES public.skill_categories(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT,
  icon TEXT NOT NULL DEFAULT 'Code2',
  level_label TEXT,
  is_featured BOOLEAN NOT NULL DEFAULT true,
  is_published BOOLEAN NOT NULL DEFAULT true,
  display_order INTEGER NOT NULL DEFAULT 1,
  orbit_ring INTEGER DEFAULT 1,
  orbit_angle DOUBLE PRECISION DEFAULT 0,
  orbit_speed DOUBLE PRECISION DEFAULT 1.0,
  orbit_size INTEGER DEFAULT 46,
  glow_color TEXT DEFAULT '#76B900',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.orbit_stack_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  section_title TEXT NOT NULL DEFAULT 'TOOLS FOR WHAT''S NEXT.',
  section_subtitle TEXT NOT NULL DEFAULT 'Interactive 3D elliptical orbital showcase of technologies and engineering domains.',
  core_title TEXT NOT NULL DEFAULT 'NITROX',
  core_subtitle TEXT NOT NULL DEFAULT 'TECHNOLOGIES',
  orbit_speed_multiplier DOUBLE PRECISION NOT NULL DEFAULT 1.0,
  auto_rotate BOOLEAN NOT NULL DEFAULT true,
  pause_on_hover BOOLEAN NOT NULL DEFAULT true,
  show_labels BOOLEAN NOT NULL DEFAULT true,
  show_orbits BOOLEAN NOT NULL DEFAULT true,
  enable_parallax BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 1.8 development_sections & demo_projects
CREATE TABLE IF NOT EXISTS public.development_sections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  short_description TEXT NOT NULL,
  full_description TEXT,
  icon TEXT NOT NULL DEFAULT 'Layers',
  image_url TEXT,
  technologies JSONB NOT NULL DEFAULT '[]'::jsonb,
  highlights JSONB NOT NULL DEFAULT '[]'::jsonb,
  display_order INTEGER NOT NULL DEFAULT 1,
  is_published BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.demo_projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL,
  short_description TEXT NOT NULL,
  full_description TEXT,
  cover_image TEXT,
  technologies JSONB NOT NULL DEFAULT '[]'::jsonb,
  demo_url TEXT,
  github_url TEXT,
  badge_text TEXT NOT NULL DEFAULT 'DEMO',
  is_featured BOOLEAN NOT NULL DEFAULT true,
  is_published BOOLEAN NOT NULL DEFAULT true,
  display_order INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 1.9 certificates, experience_milestones & achievements
CREATE TABLE IF NOT EXISTS public.certificates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  issuing_organization TEXT NOT NULL,
  issue_date TEXT,
  credential_id TEXT,
  file_url TEXT,
  file_type TEXT NOT NULL DEFAULT 'image',
  verification_url TEXT,
  description TEXT,
  category TEXT NOT NULL DEFAULT 'Programming',
  display_order INTEGER NOT NULL DEFAULT 1,
  is_published BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.experience_milestones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  period_label TEXT NOT NULL DEFAULT 'Milestone',
  description TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Engineering',
  icon TEXT NOT NULL DEFAULT 'Rocket',
  image_url TEXT,
  display_order INTEGER NOT NULL DEFAULT 1,
  is_published BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.achievements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Technical Milestone',
  metric_label TEXT,
  description TEXT NOT NULL,
  date_label TEXT,
  icon TEXT NOT NULL DEFAULT 'Award',
  is_verified BOOLEAN NOT NULL DEFAULT true,
  display_order INTEGER NOT NULL DEFAULT 1,
  is_published BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 1.10 testimonials, faqs & contact_enquiries upgrades
ALTER TABLE public.testimonials
  ADD COLUMN IF NOT EXISTS author_name TEXT,
  ADD COLUMN IF NOT EXISTS author_role TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS company_name TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS country TEXT,
  ADD COLUMN IF NOT EXISTS project_name TEXT,
  ADD COLUMN IF NOT EXISTS avatar_url TEXT,
  ADD COLUMN IF NOT EXISTS quote TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS rating INTEGER,
  ADD COLUMN IF NOT EXISTS project_reference TEXT;

CREATE TABLE IF NOT EXISTS public.faq_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  display_order INTEGER NOT NULL DEFAULT 1
);
ALTER TABLE public.faqs
  ADD COLUMN IF NOT EXISTS category_id UUID REFERENCES public.faq_categories(id) ON DELETE SET NULL;

ALTER TABLE public.contact_enquiries
  ADD COLUMN IF NOT EXISTS company TEXT,
  ADD COLUMN IF NOT EXISTS service_interest TEXT,
  ADD COLUMN IF NOT EXISTS project_type TEXT,
  ADD COLUMN IF NOT EXISTS budget_range TEXT,
  ADD COLUMN IF NOT EXISTS project_timeline TEXT,
  ADD COLUMN IF NOT EXISTS attachment_url TEXT,
  ADD COLUMN IF NOT EXISTS attachment_name TEXT,
  ADD COLUMN IF NOT EXISTS privacy_consent BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS is_important BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'new',
  ADD COLUMN IF NOT EXISTS internal_notes TEXT,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE TABLE IF NOT EXISTS public.enquiry_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  enquiry_id UUID REFERENCES public.contact_enquiries(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  mime_type TEXT,
  file_size_bytes BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 2. ROW LEVEL SECURITY (RLS) POLICIES
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'site_settings', 'navigation_items', 'service_categories', 'services',
    'project_categories', 'projects', 'project_images', 'skill_categories',
    'skills', 'orbit_stack_settings', 'development_sections', 'demo_projects',
    'certificates', 'experience_milestones', 'achievements', 'testimonials',
    'faq_categories', 'faqs', 'contact_enquiries', 'enquiry_attachments'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
  END LOOP;
END $$;

-- Public read access for published/configuration tables
DROP POLICY IF EXISTS "Public read site_settings" ON public.site_settings;
CREATE POLICY "Public read site_settings" ON public.site_settings FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public read orbit_stack_settings" ON public.orbit_stack_settings;
CREATE POLICY "Public read orbit_stack_settings" ON public.orbit_stack_settings FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public read skill_categories" ON public.skill_categories;
CREATE POLICY "Public read skill_categories" ON public.skill_categories FOR SELECT USING (is_published = true OR public.is_admin_or_editor());

DROP POLICY IF EXISTS "Public read skills" ON public.skills;
CREATE POLICY "Public read skills" ON public.skills FOR SELECT USING (is_published = true OR public.is_admin_or_editor());

DROP POLICY IF EXISTS "Public read development_sections" ON public.development_sections;
CREATE POLICY "Public read development_sections" ON public.development_sections FOR SELECT USING (is_published = true OR public.is_admin_or_editor());

DROP POLICY IF EXISTS "Public read demo_projects" ON public.demo_projects;
CREATE POLICY "Public read demo_projects" ON public.demo_projects FOR SELECT USING (is_published = true OR public.is_admin_or_editor());

DROP POLICY IF EXISTS "Public read certificates" ON public.certificates;
CREATE POLICY "Public read certificates" ON public.certificates FOR SELECT USING (is_published = true OR public.is_admin_or_editor());

DROP POLICY IF EXISTS "Public read experience_milestones" ON public.experience_milestones;
CREATE POLICY "Public read experience_milestones" ON public.experience_milestones FOR SELECT USING (is_published = true OR public.is_admin_or_editor());

DROP POLICY IF EXISTS "Public read achievements" ON public.achievements;
CREATE POLICY "Public read achievements" ON public.achievements FOR SELECT USING (is_published = true OR public.is_admin_or_editor());

-- Public inquiry insertion
DROP POLICY IF EXISTS "Public insert contact_enquiries" ON public.contact_enquiries;
CREATE POLICY "Public insert contact_enquiries" ON public.contact_enquiries FOR INSERT WITH CHECK (true);

-- Admin full management policies
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'site_settings', 'navigation_items', 'service_categories', 'services',
    'project_categories', 'projects', 'project_images', 'skill_categories',
    'skills', 'orbit_stack_settings', 'development_sections', 'demo_projects',
    'certificates', 'experience_milestones', 'achievements', 'testimonials',
    'faq_categories', 'faqs', 'contact_enquiries', 'enquiry_attachments'
  ]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS "Admin manage %I" ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY "Admin manage %I" ON public.%I FOR ALL USING (public.is_admin_or_editor()) WITH CHECK (public.is_admin_or_editor());',
      tbl, tbl
    );
  END LOOP;
END $$;

-- -----------------------------------------------------------------------------
-- 3. STORAGE BUCKETS
-- -----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public)
VALUES
  ('project-covers', 'project-covers', true),
  ('project-gallery', 'project-gallery', true),
  ('project-videos', 'project-videos', true),
  ('project-downloads', 'project-downloads', true),
  ('certificates', 'certificates', true),
  ('website-media', 'website-media', true),
  ('private-documents', 'private-documents', false),
  ('enquiry-attachments', 'enquiry-attachments', false)
ON CONFLICT (id) DO NOTHING;
