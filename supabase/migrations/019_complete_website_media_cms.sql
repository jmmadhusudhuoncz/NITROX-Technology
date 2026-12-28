-- =============================================================================
-- MIGRATION 019: COMPLETE WEBSITE MEDIA & CONTENT MANAGEMENT SYSTEM (CMS)
-- =============================================================================
-- Preserves all existing website pages, admin accounts, roles, projects,
-- services, orders, bookings, and media records (non-destructive additive DDL).
--
-- What this migration provides:
--   1. Non-destructive Global Media Library extensions on public.asset_library
--      & public.media_assets (alt_text, description, folder, section_key,
--      used_in, soft-delete is_deleted/deleted_at, bucket_name/public_url).
--   2. Dedicated public.website_section_media table covering all 10 sections:
--      homepage_hero, robot_showcase, about_agency, featured_projects,
--      our_services, why_nitrox, teams, client_reviews, contact_section, footer.
--   3. Strict RLS enforcing:
--      - Public reads published & non-deleted section media only
--      - Main Super Admin (super_admin) exclusive write/soft-delete/restore
--        authority over Global Website Media & Section-Wise Media
--      - Department Admins retain strictly scoped CRUD on Projects, Services,
--        and authorized content media only (no Trash restore or protected paths)
--   4. Fixes RPC parameter name in public.can_access_admin_module(module_key text)
--      while preserving all 4-role RBAC rules.
--   5. Enforces server-side Storage bucket rules & dangerous file-type trigger on
--      storage.objects (`website-media`, `public-assets`).
--   6. Idempotently seeds migrated baseline demo media across all 10 sections
--      using ON CONFLICT DO NOTHING so existing records remain intact.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. EXTEND GLOBAL MEDIA LIBRARY TABLES NON-DESTRUCTIVELY
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'asset_library'
  ) THEN
    ALTER TABLE public.asset_library ADD COLUMN IF NOT EXISTS title text;
    ALTER TABLE public.asset_library ADD COLUMN IF NOT EXISTS file_name text;
    ALTER TABLE public.asset_library ADD COLUMN IF NOT EXISTS description text DEFAULT '';
    ALTER TABLE public.asset_library ADD COLUMN IF NOT EXISTS alt_text text DEFAULT '';
    ALTER TABLE public.asset_library ADD COLUMN IF NOT EXISTS bucket_name text DEFAULT 'website-media';
    ALTER TABLE public.asset_library ADD COLUMN IF NOT EXISTS public_url text;
    ALTER TABLE public.asset_library ADD COLUMN IF NOT EXISTS file_url text;
    ALTER TABLE public.asset_library ADD COLUMN IF NOT EXISTS mime_type text DEFAULT 'application/octet-stream';
    ALTER TABLE public.asset_library ADD COLUMN IF NOT EXISTS folder text NOT NULL DEFAULT 'uploads';
    ALTER TABLE public.asset_library ADD COLUMN IF NOT EXISTS section_key text;
    ALTER TABLE public.asset_library ADD COLUMN IF NOT EXISTS department_role text;
    ALTER TABLE public.asset_library ADD COLUMN IF NOT EXISTS tags text[] DEFAULT '{}';
    ALTER TABLE public.asset_library ADD COLUMN IF NOT EXISTS used_in text[] DEFAULT '{}';
    ALTER TABLE public.asset_library ADD COLUMN IF NOT EXISTS is_deleted boolean NOT NULL DEFAULT false;
    ALTER TABLE public.asset_library ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
    ALTER TABLE public.asset_library ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

    CREATE INDEX IF NOT EXISTS idx_asset_library_section_deleted
      ON public.asset_library (section_key, folder, is_deleted, created_at DESC);
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'media_assets'
  ) THEN
    ALTER TABLE public.media_assets ADD COLUMN IF NOT EXISTS description text DEFAULT '';
    ALTER TABLE public.media_assets ADD COLUMN IF NOT EXISTS alt_text text DEFAULT '';
    ALTER TABLE public.media_assets ADD COLUMN IF NOT EXISTS folder text NOT NULL DEFAULT 'uploads';
    ALTER TABLE public.media_assets ADD COLUMN IF NOT EXISTS section_key text;
    ALTER TABLE public.media_assets ADD COLUMN IF NOT EXISTS used_in text[] DEFAULT '{}';
    ALTER TABLE public.media_assets ADD COLUMN IF NOT EXISTS is_deleted boolean NOT NULL DEFAULT false;
    ALTER TABLE public.media_assets ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
    ALTER TABLE public.media_assets ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 2. CREATE SECTION-WISE WEBSITE MEDIA TABLE (10 AGENCY SECTIONS)
-- -----------------------------------------------------------------------------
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
  media_type text NOT NULL DEFAULT 'image' CHECK (
    media_type IN ('image', 'video', 'document', 'other')
  ),
  media_url text NOT NULL,
  thumbnail_url text,
  bucket_name text DEFAULT 'website-media',
  storage_path text,
  mime_type text DEFAULT 'image/webp',
  file_size_bytes bigint DEFAULT 0,
  is_published boolean NOT NULL DEFAULT true,
  is_primary boolean NOT NULL DEFAULT false,
  display_order integer NOT NULL DEFAULT 1,
  is_deleted boolean NOT NULL DEFAULT false,
  deleted_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_website_section_media_lookup
  ON public.website_section_media (section_key, is_deleted, is_published, is_primary DESC, display_order ASC);

ALTER TABLE public.website_section_media ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "wsm019_select_public_or_admin" ON public.website_section_media;
CREATE POLICY "wsm019_select_public_or_admin"
  ON public.website_section_media FOR SELECT
  TO anon, authenticated
  USING (
    (is_published = true AND is_deleted = false)
    OR public.is_nitrox_admin()
  );

DROP POLICY IF EXISTS "wsm019_super_admin_insert" ON public.website_section_media;
CREATE POLICY "wsm019_super_admin_insert"
  ON public.website_section_media FOR INSERT
  TO authenticated
  WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS "wsm019_super_admin_update" ON public.website_section_media;
CREATE POLICY "wsm019_super_admin_update"
  ON public.website_section_media FOR UPDATE
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS "wsm019_super_admin_delete" ON public.website_section_media;
CREATE POLICY "wsm019_super_admin_delete"
  ON public.website_section_media FOR DELETE
  TO authenticated
  USING (public.is_super_admin());

-- Refresh public.asset_library SELECT/UPDATE/DELETE policies so soft-deleted
-- Trash records are exclusively visible/restorable by Main Super Admin.
DO $$
DECLARE
  pol record;
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'asset_library'
  ) THEN
    ALTER TABLE public.asset_library ENABLE ROW LEVEL SECURITY;
    FOR pol IN
      SELECT policyname FROM pg_policies
      WHERE schemaname = 'public' AND tablename = 'asset_library'
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.asset_library', pol.policyname);
    END LOOP;

    CREATE POLICY "rbac019_asset_library_select"
      ON public.asset_library FOR SELECT
      TO anon, authenticated
      USING (
        public.is_super_admin()
        OR (
          coalesce(is_deleted, false) = false
          AND (
            visibility = 'public'
            OR (
              public.is_nitrox_admin()
              AND public.is_authorized_dept_media_path(coalesce(bucket_name, bucket, 'website-media'), storage_path, false)
            )
          )
        )
      );

    CREATE POLICY "rbac019_asset_library_insert"
      ON public.asset_library FOR INSERT
      TO authenticated
      WITH CHECK (
        public.is_super_admin()
        OR (
          coalesce(is_deleted, false) = false
          AND public.is_nitrox_admin()
          AND public.is_authorized_dept_media_path(coalesce(bucket_name, bucket, 'website-media'), storage_path, false)
        )
      );

    CREATE POLICY "rbac019_asset_library_update"
      ON public.asset_library FOR UPDATE
      TO authenticated
      USING (
        public.is_super_admin()
        OR (
          coalesce(is_deleted, false) = false
          AND public.is_nitrox_admin()
          AND public.is_authorized_dept_media_path(coalesce(bucket_name, bucket, 'website-media'), storage_path, false)
        )
      )
      WITH CHECK (
        public.is_super_admin()
        OR (
          public.is_nitrox_admin()
          AND public.is_authorized_dept_media_path(coalesce(bucket_name, bucket, 'website-media'), storage_path, false)
        )
      );

    CREATE POLICY "rbac019_asset_library_delete"
      ON public.asset_library FOR DELETE
      TO authenticated
      USING (
        public.is_super_admin()
        OR (
          public.is_nitrox_admin()
          AND public.is_authorized_dept_media_path(coalesce(bucket_name, bucket, 'website-media'), storage_path, true)
        )
      );
  END IF;
END $$;

-- Attach audit trigger to public.website_section_media if audit_admin_mutation exists
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc
    WHERE proname = 'audit_admin_mutation'
      AND pronamespace = 'public'::regnamespace
  ) THEN
    DROP TRIGGER IF EXISTS trg_audit_website_section_media ON public.website_section_media;
    CREATE TRIGGER trg_audit_website_section_media
      AFTER INSERT OR UPDATE OR DELETE ON public.website_section_media
      FOR EACH ROW
      EXECUTE FUNCTION public.audit_admin_mutation();
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 3. FIX RPC PARAMETER NAME & INCLUDE website_media_manager FOR SUPER ADMIN ONLY
-- -----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.can_access_admin_module(text);

CREATE OR REPLACE FUNCTION public.can_access_admin_module(module_key text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text;
  v_mod text;
BEGIN
  v_role := public.current_agency_role();
  IF v_role IS NULL THEN
    RETURN false;
  END IF;

  -- Main Super Admin has full access to every module including Website Media Manager
  IF v_role = 'super_admin' THEN
    RETURN true;
  END IF;

  v_mod := lower(trim(coalesce(module_key, '')));

  -- Department Admins never have access to Global Website Media Manager
  IF v_mod IN ('demo_media_library', 'website_media_manager', 'homepage_editor', 'about_editor', 'team_manager') THEN
    RETURN false;
  END IF;

  -- Shared Department Admin modules
  IF v_mod IN (
    'dept_dashboard',
    'projects_manager',
    'services_manager',
    'dept_media_manager',
    'dept_assigned_orders',
    'dept_client_messages',
    'dept_assigned_deliverables',
    'dept_task_status',
    'dept_profile'
  ) THEN
    RETURN true;
  END IF;

  IF v_role = 'creative_admin' AND v_mod IN ('dept_assigned_projects') THEN
    RETURN true;
  END IF;

  IF v_role = 'marketing_admin' AND v_mod IN ('dept_marketing_tasks') THEN
    RETURN true;
  END IF;

  IF v_role = 'project_admin' AND v_mod IN ('dept_assigned_projects', 'dept_security_tasks') THEN
    RETURN true;
  END IF;

  RETURN false;
END;
$$;

REVOKE ALL ON FUNCTION public.can_access_admin_module(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_access_admin_module(text) TO authenticated;

-- -----------------------------------------------------------------------------
-- 4. STORAGE BUCKETS & DANGEROUS FILE EXTENSION SECURITY GUARD
-- -----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES
  ('website-media', 'website-media', true, 104857600),
  ('public-assets', 'public-assets', true, 104857600)
ON CONFLICT (id) DO UPDATE
SET
  public = EXCLUDED.public,
  file_size_limit = GREATEST(COALESCE(storage.buckets.file_size_limit, 0), EXCLUDED.file_size_limit);

CREATE OR REPLACE FUNCTION public.validate_storage_object_upload_019()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, storage
AS $$
DECLARE
  v_name text := lower(coalesce(NEW.name, ''));
  v_mime text := lower(coalesce(NEW.metadata->>'mimetype', ''));
BEGIN
  IF v_name LIKE '%..%' THEN
    RAISE EXCEPTION 'Invalid storage object path.';
  END IF;

  IF v_name ~ '\.(html?|xhtml|shtml|jsx?|mjs|cjs|tsx?|php[0-9]?|phtml|sh|bash|zsh|exe|dll|bat|cmd|msi|vbs|ps1|jar|war|py|rb|pl|cgi|swf|scr|com)$' THEN
    RAISE EXCEPTION 'Upload rejected: executable or script file types are blocked for security.';
  END IF;

  IF v_mime IN (
    'text/html',
    'application/xhtml+xml',
    'text/javascript',
    'application/javascript',
    'application/x-javascript',
    'application/x-httpd-php',
    'text/x-php',
    'application/x-sh',
    'application/x-msdownload',
    'application/x-executable'
  ) THEN
    RAISE EXCEPTION 'Upload rejected: blocked MIME type %.', v_mime;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_storage_object_upload_019 ON storage.objects;
CREATE TRIGGER trg_validate_storage_object_upload_019
  BEFORE INSERT OR UPDATE ON storage.objects
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_storage_object_upload_019();

-- -----------------------------------------------------------------------------
-- 5. NON-DESTRUCTIVE SEED OF EXISTING WEBSITE DEMO MEDIA INTO CMS TABLE
--    (Inserts baseline rows only if absent; existing edits remain untouched.)
-- -----------------------------------------------------------------------------
INSERT INTO public.website_section_media (
  id, section_key, slot_key, title, description, alt_text,
  media_type, media_url, thumbnail_url, bucket_name, storage_path,
  mime_type, file_size_bytes, is_published, is_primary, display_order
) VALUES
  (
    'wsm-hero-prism-video', 'homepage_hero', 'background',
    'Homepage Hero 3D Spatial Prism Loop',
    'Ambient 3D geometric motion video & poster powering the hero atmosphere.',
    'NITROX Technology Hero 3D Prism Animation',
    'video',
    '/assets/aistudio/Spline_-_3D_Design_tool_in_the_browser_with_real-time_collaboration___3d_shapes_animation__Spline_logo__3d_transition_MP4__3fce019b.mp4',
    '/assets/video-posters/poster-home-prism.jpg',
    'website-media', 'hero/home-prism.mp4', 'video/mp4', 2840000, false, false, 1
  ),
  (
    'wsm-robot-centerpiece', 'robot_showcase', 'primary',
    'NITROX 3D AI Humanoid Robot Centerpiece',
    'Main futuristic 3D humanoid robot surrounded by interactive agency departments.',
    'NITROX Technology Futuristic 3D AI Humanoid Robot',
    'image',
    '/assets/aistudio/25510-Picsart-BackgroundRemover.jpg_295e6b44.png',
    '/assets/aistudio/25510-Picsart-BackgroundRemover.jpg_295e6b44.png',
    'website-media', 'hero/25510-Picsart-BackgroundRemover.jpg_295e6b44.png', 'image/png', 980000, true, true, 1
  ),
  (
    'wsm-about-collaboration', 'about_agency', 'primary',
    'About Agency — Multi-Department Collaboration Photo',
    'Section 02 Agency Overview left showcase photo illustrating cross-team engineering.',
    'NITROX Technology multi-department collaboration',
    'image',
    'https://images.unsplash.com/photo-1522071820081-009f0129c71c?auto=format&fit=crop&w=1000&q=80',
    'https://images.unsplash.com/photo-1522071820081-009f0129c71c?auto=format&fit=crop&w=1000&q=80',
    'website-media', 'about/agency-collaboration.jpg', 'image/jpeg', 215000, true, true, 1
  ),
  (
    'wsm-proj-cover-1', 'featured_projects', 'fallback_cover',
    'Featured Project Showcase Cover #1',
    'Migrated coverflow fallback artwork #1 for featured agency builds.',
    'NITROX Featured Project Artwork 1',
    'image',
    'https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&w=1200&q=80',
    'https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&w=1200&q=80',
    'website-media', 'projects/cover-1.jpg', 'image/jpeg', 245000, true, true, 1
  ),
  (
    'wsm-service-photo-1', 'our_services', 'service_1',
    'Service Card Visual #01',
    'Migrated cover visual for Homepage Our Services card #1.',
    'NITROX Technology Service Cover 1',
    'image',
    'https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&w=900&q=80',
    'https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&w=900&q=80',
    'website-media', 'services/service-1.jpg', 'image/jpeg', 195000, true, true, 1
  ),
  (
    'wsm-why-nitrox-blueprint', 'why_nitrox', 'primary',
    'NITROX UI/UX & System Design Specification Card',
    'Design system & engineering blueprint card for Why NITROX Technology section.',
    'NITROX System Blueprint & Design Specification',
    'image',
    '/assets/aistudio/25380_f32cbb83.png',
    '/assets/aistudio/25380_f32cbb83.png',
    'website-media', 'uploads/25380_f32cbb83.png', 'image/png', 640000, false, true, 1
  ),
  (
    'wsm-team-madhu', 'teams', 'member_madhu',
    'Team Portrait — Mr. Madhu Sudhuon Barman',
    'Department Lead portrait for Programming & SEO Division.',
    'Mr. Madhu Sudhuon Barman — Programming & SEO',
    'image',
    '/assets/aistudio/file_00000000e8cc820791aafc9a70da8413_7048a606.png',
    '/assets/aistudio/file_00000000e8cc820791aafc9a70da8413_7048a606.png',
    'website-media', 'team/madhu-portrait.png', 'image/png', 720000, true, true, 1
  ),
  (
    'wsm-team-jibon', 'teams', 'member_jibon',
    'Team Portrait — Mr. Jibon Barman',
    'Founder & Creative / 3D / Game / UI-UX Lead portrait.',
    'Mr. Jibon Barman — Creative, 3D & UI/UX',
    'image',
    '/assets/aistudio/25139-Picsart-BackgroundRemover_eb826856.png',
    '/assets/aistudio/25139-Picsart-BackgroundRemover_eb826856.png',
    'website-media', 'team/jibon-portrait.png', 'image/png', 690000, true, false, 2
  ),
  (
    'wsm-team-rocky', 'teams', 'member_rocky',
    'Team Portrait — Mr. Rocky Chondor Dash',
    'Marketing & Graphic Design Lead portrait.',
    'Mr. Rocky Chondor Dash — Marketing & Graphic Design',
    'image',
    '/assets/aistudio/Firefly_multi-edit_232e8242.png',
    '/assets/aistudio/Firefly_multi-edit_232e8242.png',
    'website-media', 'team/rocky-portrait.png', 'image/png', 710000, true, false, 3
  ),
  (
    'wsm-team-bayazid', 'teams', 'member_bayazid',
    'Team Portrait — MD Bayazid Bostame',
    'Project Management & Cybersecurity Lead visual avatar.',
    'MD Bayazid Bostame — Project Management & Cybersecurity',
    'image',
    '/assets/aistudio/25510-Picsart-BackgroundRemover.jpg_295e6b44.png',
    '/assets/aistudio/25510-Picsart-BackgroundRemover.jpg_295e6b44.png',
    'website-media', 'team/bayazid-portrait.png', 'image/png', 980000, true, false, 4
  ),
  (
    'wsm-reviews-crystal-ambient', 'client_reviews', 'banner',
    'Client Reviews — Verified Quality Showcase Visual',
    'Crystal aesthetic showcase visual available for Client Reviews banner.',
    'NITROX Verified Client Delivery Showcase',
    'image',
    '/assets/video-posters/poster-certificates-crystal.jpg',
    '/assets/video-posters/poster-certificates-crystal.jpg',
    'website-media', 'reviews/poster-certificates-crystal.jpg', 'image/jpeg', 158000, false, true, 1
  ),
  (
    'wsm-contact-fluid-backdrop', 'contact_section', 'banner',
    'Contact Desk Ambient Visual Poster',
    'Fluid graphic visual for the Contact & Inquiry section.',
    'NITROX Contact Inquiry Desk Visual',
    'image',
    '/assets/video-posters/poster-contact-fluid.jpg',
    '/assets/video-posters/poster-contact-fluid.jpg',
    'website-media', 'contact/poster-contact-fluid.jpg', 'image/jpeg', 174000, false, true, 1
  ),
  (
    'wsm-footer-logo', 'footer', 'logo',
    'NITROX Official Brand Logo Mark',
    'Official agency logo asset synchronized across Header, Footer, and SEO OpenGraph.',
    'NITROX Technology Official Logo',
    'image',
    '/assets/nitrox-logo-official.png',
    '/assets/nitrox-logo-official.png',
    'website-media', 'brand/nitrox-logo-official.png', 'image/png', 84000, true, true, 1
  )
ON CONFLICT (id) DO NOTHING;

COMMIT;
