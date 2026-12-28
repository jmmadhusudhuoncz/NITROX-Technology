-- =============================================================================
-- MIGRATION 025: PREMIUM PROJECT SHOWCASE, MEDIA & CUSTOMIZATION REQUESTS
-- =============================================================================
-- Non-destructive, idempotent upgrade on top of existing NITROX Technology
-- Supabase schema (`public.projects`, `public.project_categories`,
-- `public.service_orders`, `public.contact_enquiries`, `storage.buckets`).
--
-- Guarantees:
--   1. Extends `public.project_categories` with assigned `technologies` list
--      and `is_published` visibility control.
--   2. Extends `public.projects` with structured development information
--      (objectives, completion_date, development_process, frontend/backend/
--      database/frameworks/tools/skills, video_poster_url, youtube_url,
--      results, is_hidden, draft_status).
--   3. Creates `public.project_media` for typed project assets (thumbnail,
--      screenshot, website_preview, app_ui, design_preview, demo_video,
--      video_poster, document, zip_deliverable, apk_deliverable).
--   4. Creates `public.project_customization_requests` linked to `projects`,
--      `auth.users`, and `service_orders` with strict Client Ownership +
--      NITROX Admin RLS policies.
--   5. Adds private storage upload/read rules for authenticated client
--      customization reference files (`private-attachments/customizations/<uid>/...`).
--   6. Registers capability flags in `public.site_settings`.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. EXTEND PROJECT CATEGORIES
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.project_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  description text,
  technologies jsonb NOT NULL DEFAULT '[]'::jsonb,
  display_order integer NOT NULL DEFAULT 1,
  is_published boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.project_categories
  ADD COLUMN IF NOT EXISTS technologies jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS display_order integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS is_published boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS idx_project_categories_published_order
  ON public.project_categories (is_published, display_order);

-- -----------------------------------------------------------------------------
-- 2. EXTEND PROJECTS TABLE WITH STRUCTURED SHOWCASE & DEVELOPMENT METADATA
-- -----------------------------------------------------------------------------
ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS category_name text,
  ADD COLUMN IF NOT EXISTS objectives text,
  ADD COLUMN IF NOT EXISTS completion_date text,
  ADD COLUMN IF NOT EXISTS development_process text,
  ADD COLUMN IF NOT EXISTS frontend_technologies jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS backend_technologies jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS database_technologies jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS frameworks_libraries jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS tools_software jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS development_skills jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS integrations jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS responsive_support text,
  ADD COLUMN IF NOT EXISTS security_features jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS project_results jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS performance_notes text,
  ADD COLUMN IF NOT EXISTS video_poster_url text,
  ADD COLUMN IF NOT EXISTS youtube_url text,
  ADD COLUMN IF NOT EXISTS design_previews jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS attachments jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS is_hidden boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS publish_status text NOT NULL DEFAULT 'published';

CREATE INDEX IF NOT EXISTS idx_projects_showcase_public
  ON public.projects (is_published, is_hidden, display_order);

CREATE INDEX IF NOT EXISTS idx_projects_category_id
  ON public.projects (category_id);

-- -----------------------------------------------------------------------------
-- 3. PROJECT MEDIA TABLE (TYPED SCREENSHOTS, VIDEOS, POSTERS, FILES)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.project_media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  media_kind text NOT NULL CHECK (
    media_kind IN (
      'thumbnail',
      'screenshot',
      'website_preview',
      'app_ui',
      'design_preview',
      'demo_video',
      'video_poster',
      'document',
      'zip_deliverable',
      'apk_deliverable'
    )
  ),
  title text NOT NULL DEFAULT '',
  caption text,
  alt_text text,
  file_url text NOT NULL,
  storage_bucket text NOT NULL DEFAULT 'website-media',
  storage_path text,
  mime_type text,
  file_size_bytes bigint DEFAULT 0,
  display_order integer NOT NULL DEFAULT 1,
  is_published boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_project_media_project_order
  ON public.project_media (project_id, media_kind, display_order);

-- -----------------------------------------------------------------------------
-- 4. PROJECT CUSTOMIZATION REQUESTS TABLE
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.project_customization_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_code text NOT NULL UNIQUE,
  project_id text,
  project_slug text NOT NULL,
  project_name text NOT NULL,
  client_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  client_name text NOT NULL CHECK (char_length(trim(client_name)) >= 2),
  client_email text NOT NULL CHECK (position('@' in client_email) > 1),
  client_phone text,
  company_name text,
  project_type text NOT NULL,
  desired_features jsonb NOT NULL DEFAULT '[]'::jsonb,
  preferred_technologies jsonb NOT NULL DEFAULT '[]'::jsonb,
  design_preferences text,
  additional_functionality text,
  required_modifications text,
  reference_url text,
  reference_file_path text,
  reference_file_name text,
  reference_file_bucket text DEFAULT 'private-attachments',
  budget_range text NOT NULL,
  expected_timeline text NOT NULL,
  requirements_notes text NOT NULL,
  additional_message text,
  status text NOT NULL DEFAULT 'pending' CHECK (
    status IN (
      'pending',
      'under_review',
      'quoted',
      'approved',
      'converted_to_order',
      'rejected',
      'archived'
    )
  ),
  quotation_amount text,
  quotation_currency text NOT NULL DEFAULT 'USD',
  quotation_notes text,
  admin_response text,
  admin_internal_notes text,
  converted_order_id text,
  converted_order_code text,
  assigned_admin_role text DEFAULT 'super_admin',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_proj_custom_req_client
  ON public.project_customization_requests (client_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_proj_custom_req_status
  ON public.project_customization_requests (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_proj_custom_req_project
  ON public.project_customization_requests (project_slug);

-- Auto-maintain updated_at trigger
CREATE OR REPLACE FUNCTION public.touch_project_showcase_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_project_categories_updated_at ON public.project_categories;
CREATE TRIGGER trg_project_categories_updated_at
  BEFORE UPDATE ON public.project_categories
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_project_showcase_updated_at();

DROP TRIGGER IF EXISTS trg_project_media_updated_at ON public.project_media;
CREATE TRIGGER trg_project_media_updated_at
  BEFORE UPDATE ON public.project_media
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_project_showcase_updated_at();

DROP TRIGGER IF EXISTS trg_project_customization_requests_updated_at ON public.project_customization_requests;
CREATE TRIGGER trg_project_customization_requests_updated_at
  BEFORE UPDATE ON public.project_customization_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_project_showcase_updated_at();

-- -----------------------------------------------------------------------------
-- 5. ROW LEVEL SECURITY POLICIES
-- -----------------------------------------------------------------------------
ALTER TABLE public.project_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_customization_requests ENABLE ROW LEVEL SECURITY;

-- Project Categories: Public reads published only; NITROX Admins manage all
DROP POLICY IF EXISTS "project_categories_public_read" ON public.project_categories;
CREATE POLICY "project_categories_public_read"
  ON public.project_categories FOR SELECT
  TO anon, authenticated
  USING (is_published = true);

DROP POLICY IF EXISTS "project_categories_admin_manage" ON public.project_categories;
CREATE POLICY "project_categories_admin_manage"
  ON public.project_categories FOR ALL
  TO authenticated
  USING (public.is_nitrox_admin())
  WITH CHECK (public.is_nitrox_admin());

-- Project Media: Public reads media only for published, non-hidden projects
DROP POLICY IF EXISTS "project_media_public_read" ON public.project_media;
CREATE POLICY "project_media_public_read"
  ON public.project_media FOR SELECT
  TO anon, authenticated
  USING (
    is_published = true
    AND EXISTS (
      SELECT 1
      FROM public.projects p
      WHERE p.id = project_media.project_id
        AND p.is_published = true
        AND COALESCE(p.is_hidden, false) = false
    )
  );

DROP POLICY IF EXISTS "project_media_admin_manage" ON public.project_media;
CREATE POLICY "project_media_admin_manage"
  ON public.project_media FOR ALL
  TO authenticated
  USING (public.is_nitrox_admin())
  WITH CHECK (public.is_nitrox_admin());

-- Project Customization Requests:
--   * Authenticated clients can INSERT their own request (strictly client_user_id = auth.uid())
--   * Authenticated clients can SELECT only their own requests
--   * NITROX Admins have full SELECT/UPDATE/DELETE access across all requests
DROP POLICY IF EXISTS "project_customization_client_insert" ON public.project_customization_requests;
CREATE POLICY "project_customization_client_insert"
  ON public.project_customization_requests FOR INSERT
  TO authenticated
  WITH CHECK (
    client_user_id = auth.uid()
    AND status = 'pending'
    AND admin_internal_notes IS NULL
    AND converted_order_id IS NULL
  );

DROP POLICY IF EXISTS "project_customization_client_select_own" ON public.project_customization_requests;
CREATE POLICY "project_customization_client_select_own"
  ON public.project_customization_requests FOR SELECT
  TO authenticated
  USING (client_user_id = auth.uid());

DROP POLICY IF EXISTS "project_customization_admin_all" ON public.project_customization_requests;
CREATE POLICY "project_customization_admin_all"
  ON public.project_customization_requests FOR ALL
  TO authenticated
  USING (public.is_nitrox_admin())
  WITH CHECK (public.is_nitrox_admin());

-- -----------------------------------------------------------------------------
-- 6. PRIVATE STORAGE POLICY FOR CLIENT CUSTOMIZATION ATTACHMENTS
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "nitrox_client_customization_upload" ON storage.objects;
CREATE POLICY "nitrox_client_customization_upload"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'private-attachments'
    AND name LIKE ('customizations/' || auth.uid()::text || '/%')
    AND name NOT LIKE '%..%'
  );

DROP POLICY IF EXISTS "nitrox_client_customization_read_own" ON storage.objects;
CREATE POLICY "nitrox_client_customization_read_own"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'private-attachments'
    AND (
      name LIKE ('customizations/' || auth.uid()::text || '/%')
      OR public.is_nitrox_admin()
    )
  );

-- -----------------------------------------------------------------------------
-- 7. REGISTER SCHEMA CAPABILITIES IN SITE_SETTINGS
-- -----------------------------------------------------------------------------
INSERT INTO public.site_settings (setting_key, setting_value, is_public, updated_at)
VALUES (
  'nitrox_schema_capabilities',
  COALESCE(
    (
      SELECT setting_value
      FROM public.site_settings
      WHERE setting_key = 'nitrox_schema_capabilities'
      LIMIT 1
    ),
    '{}'::jsonb
  ) || jsonb_build_object(
    'project_media', true,
    'project_customization_requests', true
  ),
  true,
  now()
)
ON CONFLICT (setting_key) DO UPDATE
SET
  setting_value = COALESCE(public.site_settings.setting_value, '{}'::jsonb)
    || jsonb_build_object(
      'project_media', true,
      'project_customization_requests', true
    ),
  is_public = true,
  updated_at = now();

COMMIT;
