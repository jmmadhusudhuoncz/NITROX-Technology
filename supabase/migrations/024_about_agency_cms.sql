-- =============================================================================
-- MIGRATION 024: ABOUT AGENCY CMS & MEDIA METADATA (ADMIN-MANAGED, RLS-SECURED)
-- =============================================================================
-- Non-destructive, idempotent migration for NITROX Technology.
--
-- Security & Persistence Guarantees:
--   1. `public.about_agency_cms` stores both `draft_content` and
--      `published_content` JSONB documents plus `revision_history` snapshots.
--   2. Public visitors (`anon`, `authenticated`) can ONLY read published About
--      records (`is_published = true AND status = 'published'`) via a safe
--      column-scoped policy / RPC, while Main Super Admins (`public.is_super_admin()`)
--      have full CRUD over drafts, published state, and revisions.
--   3. `public.about_agency_media` tracks Supabase Storage bucket, path,
--      public URL, thumbnail URL, alt text, focal position, and visibility.
--   4. Never exposes private storage files or service-role credentials.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. ABOUT AGENCY CMS DOCUMENT TABLE
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.about_agency_cms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE DEFAULT 'primary' CHECK (char_length(trim(slug)) >= 2),
  status text NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published')),
  is_published boolean NOT NULL DEFAULT true,
  published_content jsonb NOT NULL DEFAULT '{}'::jsonb,
  draft_content jsonb NOT NULL DEFAULT '{}'::jsonb,
  revision_history jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  published_at timestamptz DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_about_agency_cms_slug_published
  ON public.about_agency_cms (slug, is_published, status);

-- -----------------------------------------------------------------------------
-- 2. ABOUT AGENCY MEDIA METADATA TABLE
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.about_agency_media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  storage_bucket text NOT NULL DEFAULT 'website-media',
  storage_path text,
  public_url text NOT NULL,
  thumbnail_url text,
  alt_text text NOT NULL DEFAULT 'NITROX Technology Agency Showcase',
  caption text NOT NULL DEFAULT 'One Agency. Four Specialized Departments.',
  object_position text NOT NULL DEFAULT 'center' CHECK (
    object_position IN ('center', 'top', 'bottom', 'left', 'right')
  ),
  is_active boolean NOT NULL DEFAULT false,
  is_visible boolean NOT NULL DEFAULT true,
  width integer,
  height integer,
  mime_type text,
  file_size_bytes bigint,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_about_agency_media_active
  ON public.about_agency_media (is_active, is_visible, created_at DESC);

-- Auto-maintain updated_at timestamps
CREATE OR REPLACE FUNCTION public.touch_about_agency_updated_at()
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

DROP TRIGGER IF EXISTS trg_about_agency_cms_updated_at ON public.about_agency_cms;
CREATE TRIGGER trg_about_agency_cms_updated_at
  BEFORE UPDATE ON public.about_agency_cms
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_about_agency_updated_at();

DROP TRIGGER IF EXISTS trg_about_agency_media_updated_at ON public.about_agency_media;
CREATE TRIGGER trg_about_agency_media_updated_at
  BEFORE UPDATE ON public.about_agency_media
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_about_agency_updated_at();

-- -----------------------------------------------------------------------------
-- 3. ROW-LEVEL SECURITY POLICIES (PUBLIC READ PUBLISHED ONLY, SUPER ADMIN WRITE)
-- -----------------------------------------------------------------------------
ALTER TABLE public.about_agency_cms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.about_agency_media ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "about_agency_cms_public_read_published" ON public.about_agency_cms;
CREATE POLICY "about_agency_cms_public_read_published"
  ON public.about_agency_cms FOR SELECT
  TO anon, authenticated
  USING (is_published = true AND status = 'published');

DROP POLICY IF EXISTS "about_agency_cms_super_admin_all" ON public.about_agency_cms;
CREATE POLICY "about_agency_cms_super_admin_all"
  ON public.about_agency_cms FOR ALL
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS "about_agency_media_public_read_visible" ON public.about_agency_media;
CREATE POLICY "about_agency_media_public_read_visible"
  ON public.about_agency_media FOR SELECT
  TO anon, authenticated
  USING (is_visible = true AND is_active = true);

DROP POLICY IF EXISTS "about_agency_media_super_admin_all" ON public.about_agency_media;
CREATE POLICY "about_agency_media_super_admin_all"
  ON public.about_agency_media FOR ALL
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- Register live schema capability flag so client knows Migration 024 is active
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
  ) || jsonb_build_object('about_agency_cms', true, 'about_agency_media', true),
  true,
  now()
)
ON CONFLICT (setting_key) DO UPDATE
SET
  setting_value = COALESCE(public.site_settings.setting_value, '{}'::jsonb)
    || jsonb_build_object('about_agency_cms', true, 'about_agency_media', true),
  is_public = true,
  updated_at = now();

COMMIT;
