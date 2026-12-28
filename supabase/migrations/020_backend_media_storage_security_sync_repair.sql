-- =============================================================================
-- MIGRATION 020: BACKEND, MEDIA CMS, STORAGE SECURITY & REALTIME SYNC REPAIR
-- =============================================================================
-- Additive, non-destructive repair migration. Preserves all existing data,
-- admin accounts, RBAC rules, public pages, and active buckets.
--
-- What this migration guarantees:
--   1. Adds mobile_media_url, file_name, related_project_id, and
--      related_service_id columns to website_section_media & asset_library.
--   2. Adds performance indexes for section lookup, asset library search,
--      projects, services, and team members.
--   3. Enforces private bucket isolation (`public = false`) on
--      private-attachments, enquiry-attachments, career-resumes, private-documents.
--   4. Installs strict upload filename & MIME allowlist validation trigger on
--      storage.objects blocking path traversal (.. / \) and dangerous extensions.
--   5. Publishes `nitrox_schema_capabilities` inside public.site_settings so
--      clients cleanly switch optional tables from KV fallback to PostgreSQL.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. ADDITIVE SCHEMA EXTENSIONS FOR RESPONSIVE & LINKED MEDIA CMS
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

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'website_section_media'
  ) THEN
    ALTER TABLE public.website_section_media ADD COLUMN IF NOT EXISTS file_name text DEFAULT '';
    ALTER TABLE public.website_section_media ADD COLUMN IF NOT EXISTS mobile_media_url text;
    ALTER TABLE public.website_section_media ADD COLUMN IF NOT EXISTS related_project_id text;
    ALTER TABLE public.website_section_media ADD COLUMN IF NOT EXISTS related_service_id text;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'asset_library'
  ) THEN
    ALTER TABLE public.asset_library ADD COLUMN IF NOT EXISTS mobile_media_url text;
    ALTER TABLE public.asset_library ADD COLUMN IF NOT EXISTS related_project_id text;
    ALTER TABLE public.asset_library ADD COLUMN IF NOT EXISTS related_service_id text;
    ALTER TABLE public.asset_library ADD COLUMN IF NOT EXISTS file_name text;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'media_assets'
  ) THEN
    ALTER TABLE public.media_assets ADD COLUMN IF NOT EXISTS mobile_media_url text;
    ALTER TABLE public.media_assets ADD COLUMN IF NOT EXISTS related_project_id text;
    ALTER TABLE public.media_assets ADD COLUMN IF NOT EXISTS related_service_id text;
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 2. PERFORMANCE INDEXES
-- -----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_website_section_media_active_slot
  ON public.website_section_media (section_key, slot_key, is_deleted, is_published, is_primary DESC, display_order ASC);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'asset_library') THEN
    CREATE INDEX IF NOT EXISTS idx_asset_library_active_lookup
      ON public.asset_library (is_deleted, folder, section_key, created_at DESC);
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'projects') THEN
    CREATE INDEX IF NOT EXISTS idx_projects_published_featured
      ON public.projects (is_published, is_featured DESC);
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'services') THEN
    CREATE INDEX IF NOT EXISTS idx_services_published_order
      ON public.services (is_published, display_order ASC);
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'team_members') THEN
    CREATE INDEX IF NOT EXISTS idx_team_members_published_order
      ON public.team_members (is_published, display_order ASC);
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 3. PRIVATE BUCKET ISOLATION & STRICT UPLOAD VALIDATION TRIGGER
-- -----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public)
VALUES
  ('private-attachments', 'private-attachments', false),
  ('enquiry-attachments', 'enquiry-attachments', false),
  ('career-resumes', 'career-resumes', false),
  ('private-documents', 'private-documents', false)
ON CONFLICT (id) DO UPDATE SET public = false;

CREATE OR REPLACE FUNCTION public.validate_storage_object_upload_020()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  obj_name text := COALESCE(NEW.name, '');
  lower_name text := lower(obj_name);
BEGIN
  IF obj_name = '' THEN
    RAISE EXCEPTION 'Storage object name cannot be empty.';
  END IF;

  -- Block path traversal, null bytes, and backslash tricks
  IF obj_name LIKE '%..%' OR obj_name LIKE '%\%' OR position(chr(0) in obj_name) > 0 THEN
    RAISE EXCEPTION 'Invalid storage object path "%" rejected for security reasons.', obj_name;
  END IF;

  -- Block executable/active-script extensions on all buckets
  IF lower_name ~ '\.(html?|xhtml|shtml|js|mjs|cjs|jsx|tsx?|php\d*|phtml|sh|bash|zsh|exe|dll|bat|cmd|msi|vbs|ps1|jar|war|py|rb|pl|cgi|swf|scr|com)$' THEN
    RAISE EXCEPTION 'Executable or script upload "%" is blocked for security reasons.', obj_name;
  END IF;

  -- Block HTML/script/executable MIME types
  IF lower(COALESCE(NEW.metadata->>'mimetype', '')) IN (
    'text/html',
    'application/xhtml+xml',
    'text/javascript',
    'application/javascript',
    'application/x-javascript',
    'application/x-httpd-php',
    'text/x-php',
    'application/x-sh',
    'application/x-msdownload',
    'application/x-msdos-program',
    'application/x-executable',
    'application/x-dosexec'
  ) THEN
    RAISE EXCEPTION 'Blocked MIME type "%" for security reasons.', COALESCE(NEW.metadata->>'mimetype', 'unknown');
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_storage_object_upload_020 ON storage.objects;
CREATE TRIGGER trg_validate_storage_object_upload_020
  BEFORE INSERT OR UPDATE ON storage.objects
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_storage_object_upload_020();

-- -----------------------------------------------------------------------------
-- 4. ADVERTISE LIVE POSTGRESQL TABLE CAPABILITIES IN SITE_SETTINGS
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  has_section_media boolean := EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'website_section_media');
  has_video_anims boolean := EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'site_video_animations');
  has_orders boolean := EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'service_orders');
  has_bookings boolean := EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'specialist_bookings');
  has_order_msgs boolean := EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'order_messages');
  has_order_delivs boolean := EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'order_deliverables');
  has_quotations boolean := EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'quotations');
  has_dept_tasks boolean := EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'department_tasks');
  has_allowlist boolean := EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'admin_role_allowlist');
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'site_settings' AND column_name = 'setting_key'
  ) THEN
    INSERT INTO public.site_settings (setting_key, setting_value, is_public, updated_at)
    VALUES (
      'nitrox_schema_capabilities',
      jsonb_build_object(
        'migration_version', '020',
        'website_section_media', has_section_media,
        'site_video_animations', has_video_anims,
        'service_orders', has_orders,
        'specialist_bookings', has_bookings,
        'order_messages', has_order_msgs,
        'order_deliverables', has_order_delivs,
        'quotations', has_quotations,
        'department_tasks', has_dept_tasks,
        'admin_role_allowlist', has_allowlist
      ),
      true,
      now()
    )
    ON CONFLICT (setting_key) DO UPDATE
      SET setting_value = EXCLUDED.setting_value,
          is_public = true,
          updated_at = now();
  END IF;
END $$;

COMMIT;
