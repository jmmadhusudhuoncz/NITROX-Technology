-- =============================================================================
-- NITROX TECHNOLOGY — MIGRATION 014: COMPLETE CORE SCHEMA
-- Tables covered (idempotent, non-destructive, safe on fresh or existing DBs):
--   1. Services        (public.service_categories, public.services)
--   2. Projects        (public.project_categories, public.projects, public.project_images)
--   3. Enquiries       (public.contact_enquiries, public.enquiry_attachments)
--   4. Careers         (public.careers, public.career_applications)
--   5. Media Assets    (public.media_assets, synced with public.asset_library)
--   6. Audit Trail     (public.activity_logs)
-- =============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Shared updated_at trigger function
CREATE OR REPLACE FUNCTION public.nitrox_set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- =============================================================================
-- 1. SERVICES SCHEMA
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.service_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT,
  display_order INT NOT NULL DEFAULT 0,
  is_published BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id UUID REFERENCES public.service_categories(id) ON DELETE SET NULL,
  category_label TEXT,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  tagline TEXT,
  short_description TEXT NOT NULL DEFAULT '',
  detailed_description TEXT,
  icon_name TEXT,
  cover_image TEXT,
  video_url TEXT,
  starting_price TEXT,
  delivery_estimate TEXT,
  deliverables JSONB NOT NULL DEFAULT '[]'::jsonb,
  project_examples JSONB NOT NULL DEFAULT '[]'::jsonb,
  technologies JSONB NOT NULL DEFAULT '[]'::jsonb,
  cta_label TEXT DEFAULT 'Book This Service',
  cta_href TEXT DEFAULT '/order',
  display_order INT NOT NULL DEFAULT 0,
  is_featured BOOLEAN NOT NULL DEFAULT false,
  is_published BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.services
  ADD COLUMN IF NOT EXISTS category_label TEXT,
  ADD COLUMN IF NOT EXISTS cover_image TEXT,
  ADD COLUMN IF NOT EXISTS video_url TEXT,
  ADD COLUMN IF NOT EXISTS starting_price TEXT,
  ADD COLUMN IF NOT EXISTS delivery_estimate TEXT,
  ADD COLUMN IF NOT EXISTS deliverables JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS project_examples JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS technologies JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS cta_label TEXT DEFAULT 'Book This Service',
  ADD COLUMN IF NOT EXISTS cta_href TEXT DEFAULT '/order',
  ADD COLUMN IF NOT EXISTS is_featured BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_services_published_order
  ON public.services (is_published, display_order ASC);
CREATE INDEX IF NOT EXISTS idx_services_category_id
  ON public.services (category_id);

DROP TRIGGER IF EXISTS trg_service_categories_updated_at ON public.service_categories;
CREATE TRIGGER trg_service_categories_updated_at
  BEFORE UPDATE ON public.service_categories
  FOR EACH ROW EXECUTE FUNCTION public.nitrox_set_updated_at();

DROP TRIGGER IF EXISTS trg_services_updated_at ON public.services;
CREATE TRIGGER trg_services_updated_at
  BEFORE UPDATE ON public.services
  FOR EACH ROW EXECUTE FUNCTION public.nitrox_set_updated_at();

-- =============================================================================
-- 2. PROJECTS SCHEMA
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.project_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT,
  display_order INT NOT NULL DEFAULT 0,
  is_published BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id UUID REFERENCES public.project_categories(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  tagline TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL DEFAULT '',
  description TEXT,
  problem_statement TEXT,
  solution_architecture TEXT,
  status TEXT NOT NULL DEFAULT 'live',
  assigned_member_name TEXT,
  assigned_department TEXT,
  features JSONB NOT NULL DEFAULT '[]'::jsonb,
  key_outcomes JSONB NOT NULL DEFAULT '[]'::jsonb,
  tech_stack JSONB NOT NULL DEFAULT '[]'::jsonb,
  cover_image TEXT,
  gallery_images JSONB NOT NULL DEFAULT '[]'::jsonb,
  video_url TEXT,
  demo_preview_url TEXT,
  live_url TEXT,
  github_url TEXT,
  download_url TEXT,
  client_review_quote TEXT,
  client_review_author TEXT,
  client_review_role TEXT,
  client_region TEXT DEFAULT 'Global',
  release_year TEXT,
  display_order INT NOT NULL DEFAULT 0,
  is_featured BOOLEAN NOT NULL DEFAULT false,
  is_published BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS assigned_member_name TEXT,
  ADD COLUMN IF NOT EXISTS assigned_department TEXT,
  ADD COLUMN IF NOT EXISTS problem_statement TEXT,
  ADD COLUMN IF NOT EXISTS solution_architecture TEXT,
  ADD COLUMN IF NOT EXISTS features JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS key_outcomes JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS gallery_images JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS video_url TEXT,
  ADD COLUMN IF NOT EXISTS demo_preview_url TEXT,
  ADD COLUMN IF NOT EXISTS download_url TEXT,
  ADD COLUMN IF NOT EXISTS client_review_quote TEXT,
  ADD COLUMN IF NOT EXISTS client_review_author TEXT,
  ADD COLUMN IF NOT EXISTS client_review_role TEXT,
  ADD COLUMN IF NOT EXISTS client_region TEXT DEFAULT 'Global';

CREATE TABLE IF NOT EXISTS public.project_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  image_url TEXT NOT NULL,
  caption TEXT,
  display_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_projects_published_order
  ON public.projects (is_published, is_featured DESC, display_order ASC);
CREATE INDEX IF NOT EXISTS idx_projects_category_id
  ON public.projects (category_id);
CREATE INDEX IF NOT EXISTS idx_project_images_project_id
  ON public.project_images (project_id, display_order ASC);

DROP TRIGGER IF EXISTS trg_project_categories_updated_at ON public.project_categories;
CREATE TRIGGER trg_project_categories_updated_at
  BEFORE UPDATE ON public.project_categories
  FOR EACH ROW EXECUTE FUNCTION public.nitrox_set_updated_at();

DROP TRIGGER IF EXISTS trg_projects_updated_at ON public.projects;
CREATE TRIGGER trg_projects_updated_at
  BEFORE UPDATE ON public.projects
  FOR EACH ROW EXECUTE FUNCTION public.nitrox_set_updated_at();

-- =============================================================================
-- 3. CONTACT ENQUIRIES SCHEMA
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.contact_enquiries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  company TEXT,
  subject TEXT,
  project_type TEXT,
  service_interest TEXT,
  budget_range TEXT,
  project_timeline TEXT,
  message TEXT NOT NULL,
  source_page TEXT DEFAULT '/contact',
  status TEXT NOT NULL DEFAULT 'new'
    CHECK (status IN ('new', 'contacted', 'in_progress', 'completed', 'archived')),
  enquiry_status TEXT NOT NULL DEFAULT 'new',
  is_important BOOLEAN NOT NULL DEFAULT false,
  internal_notes TEXT,
  admin_notes TEXT,
  assigned_to UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.contact_enquiries
  ADD COLUMN IF NOT EXISTS company TEXT,
  ADD COLUMN IF NOT EXISTS subject TEXT,
  ADD COLUMN IF NOT EXISTS project_type TEXT,
  ADD COLUMN IF NOT EXISTS service_interest TEXT,
  ADD COLUMN IF NOT EXISTS budget_range TEXT,
  ADD COLUMN IF NOT EXISTS project_timeline TEXT,
  ADD COLUMN IF NOT EXISTS source_page TEXT DEFAULT '/contact',
  ADD COLUMN IF NOT EXISTS enquiry_status TEXT DEFAULT 'new',
  ADD COLUMN IF NOT EXISTS is_important BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS internal_notes TEXT,
  ADD COLUMN IF NOT EXISTS admin_notes TEXT,
  ADD COLUMN IF NOT EXISTS assigned_to UUID REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS public.enquiry_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  enquiry_id UUID NOT NULL REFERENCES public.contact_enquiries(id) ON DELETE CASCADE,
  bucket_id TEXT NOT NULL DEFAULT 'enquiry-attachments',
  storage_path TEXT NOT NULL,
  file_name TEXT NOT NULL,
  mime_type TEXT,
  file_size_bytes BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_contact_enquiries_status_created
  ON public.contact_enquiries (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_contact_enquiries_important
  ON public.contact_enquiries (is_important, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_enquiry_attachments_enquiry_id
  ON public.enquiry_attachments (enquiry_id);

DROP TRIGGER IF EXISTS trg_contact_enquiries_updated_at ON public.contact_enquiries;
CREATE TRIGGER trg_contact_enquiries_updated_at
  BEFORE UPDATE ON public.contact_enquiries
  FOR EACH ROW EXECUTE FUNCTION public.nitrox_set_updated_at();

-- =============================================================================
-- 4. CAREERS & CAREER APPLICATIONS SCHEMA
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.careers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  department TEXT NOT NULL DEFAULT 'Programming & SEO',
  employment_type TEXT NOT NULL DEFAULT 'Full-Time'
    CHECK (employment_type IN ('Full-Time', 'Part-Time', 'Contract', 'Internship', 'Freelance')),
  location_mode TEXT NOT NULL DEFAULT 'Remote'
    CHECK (location_mode IN ('Remote', 'Hybrid', 'On-Site')),
  location_label TEXT DEFAULT 'Global / Remote',
  experience_level TEXT DEFAULT 'Mid-Senior',
  salary_range TEXT,
  summary TEXT NOT NULL DEFAULT '',
  responsibilities JSONB NOT NULL DEFAULT '[]'::jsonb,
  requirements JSONB NOT NULL DEFAULT '[]'::jsonb,
  benefits JSONB NOT NULL DEFAULT '[]'::jsonb,
  apply_email TEXT DEFAULT 'nitroxtechnologybd@gmail.com',
  application_deadline DATE,
  display_order INT NOT NULL DEFAULT 0,
  is_featured BOOLEAN NOT NULL DEFAULT false,
  is_published BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.career_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  career_id UUID REFERENCES public.careers(id) ON DELETE SET NULL,
  role_title TEXT NOT NULL,
  applicant_name TEXT NOT NULL,
  applicant_email TEXT NOT NULL,
  applicant_phone TEXT,
  portfolio_url TEXT,
  linkedin_url TEXT,
  github_url TEXT,
  cover_letter TEXT,
  resume_bucket TEXT DEFAULT 'career-resumes',
  resume_storage_path TEXT,
  status TEXT NOT NULL DEFAULT 'new'
    CHECK (status IN ('new', 'reviewing', 'shortlisted', 'interviewing', 'hired', 'rejected', 'archived')),
  internal_notes TEXT,
  reviewed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_careers_published_order
  ON public.careers (is_published, is_featured DESC, display_order ASC);
CREATE INDEX IF NOT EXISTS idx_careers_department
  ON public.careers (department);
CREATE INDEX IF NOT EXISTS idx_career_applications_status_created
  ON public.career_applications (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_career_applications_career_id
  ON public.career_applications (career_id);

DROP TRIGGER IF EXISTS trg_careers_updated_at ON public.careers;
CREATE TRIGGER trg_careers_updated_at
  BEFORE UPDATE ON public.careers
  FOR EACH ROW EXECUTE FUNCTION public.nitrox_set_updated_at();

DROP TRIGGER IF EXISTS trg_career_applications_updated_at ON public.career_applications;
CREATE TRIGGER trg_career_applications_updated_at
  BEFORE UPDATE ON public.career_applications
  FOR EACH ROW EXECUTE FUNCTION public.nitrox_set_updated_at();

-- =============================================================================
-- 5. MEDIA ASSETS SCHEMA
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.media_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  file_name TEXT NOT NULL,
  bucket_id TEXT NOT NULL DEFAULT 'website-media',
  storage_path TEXT NOT NULL,
  public_url TEXT,
  mime_type TEXT,
  file_size_bytes BIGINT NOT NULL DEFAULT 0,
  asset_category TEXT NOT NULL DEFAULT 'image'
    CHECK (asset_category IN ('image', 'video', 'document', 'model_3d', 'archive', 'other')),
  alt_text TEXT,
  width INT,
  height INT,
  visibility TEXT NOT NULL DEFAULT 'public'
    CHECK (visibility IN ('public', 'private')),
  linked_entity_type TEXT,
  linked_entity_id UUID,
  uploaded_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  is_published BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (bucket_id, storage_path)
);

CREATE INDEX IF NOT EXISTS idx_media_assets_bucket_category
  ON public.media_assets (bucket_id, asset_category, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_media_assets_visibility
  ON public.media_assets (visibility, is_published);
CREATE INDEX IF NOT EXISTS idx_media_assets_entity
  ON public.media_assets (linked_entity_type, linked_entity_id);

DROP TRIGGER IF EXISTS trg_media_assets_updated_at ON public.media_assets;
CREATE TRIGGER trg_media_assets_updated_at
  BEFORE UPDATE ON public.media_assets
  FOR EACH ROW EXECUTE FUNCTION public.nitrox_set_updated_at();

-- =============================================================================
-- 6. ACTIVITY LOGS (ADMIN AUDIT TRAIL)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_email TEXT,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_activity_logs_created_at
  ON public.activity_logs (created_at DESC);

COMMIT;
