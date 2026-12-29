-- =============================================================================
-- MIGRATION 035: VISUAL ASSET AUTOMATION, TAXONOMY METADATA & VERSION HISTORY
-- =============================================================================
-- Preserves all existing records non-destructively (additive columns + new
-- Super Admin version history table). Enables:
--   1. Canonical 10-category taxonomy, aspect ratio, dimensions, source type
--      ('uploaded' | 'ai_generated' | 'manual_url'), AI model, prompt, and
--      version counter on website_section_media and asset_library.
--   2. Dedicated public.asset_version_history table with strict Super Admin RLS
--      so previous visual URLs can be inspected and restored cleanly.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. ADDITIVE METADATA COLUMNS ON website_section_media & asset_library
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'website_section_media'
  ) THEN
    ALTER TABLE public.website_section_media ADD COLUMN IF NOT EXISTS asset_category text;
    ALTER TABLE public.website_section_media ADD COLUMN IF NOT EXISTS aspect_ratio text;
    ALTER TABLE public.website_section_media ADD COLUMN IF NOT EXISTS width_px integer;
    ALTER TABLE public.website_section_media ADD COLUMN IF NOT EXISTS height_px integer;
    ALTER TABLE public.website_section_media ADD COLUMN IF NOT EXISTS source_type text;
    ALTER TABLE public.website_section_media ADD COLUMN IF NOT EXISTS ai_model text;
    ALTER TABLE public.website_section_media ADD COLUMN IF NOT EXISTS ai_prompt text;
    ALTER TABLE public.website_section_media ADD COLUMN IF NOT EXISTS version_number integer NOT NULL DEFAULT 1;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'asset_library'
  ) THEN
    ALTER TABLE public.asset_library ADD COLUMN IF NOT EXISTS asset_category text;
    ALTER TABLE public.asset_library ADD COLUMN IF NOT EXISTS aspect_ratio text;
    ALTER TABLE public.asset_library ADD COLUMN IF NOT EXISTS width_px integer;
    ALTER TABLE public.asset_library ADD COLUMN IF NOT EXISTS height_px integer;
    ALTER TABLE public.asset_library ADD COLUMN IF NOT EXISTS source_type text;
    ALTER TABLE public.asset_library ADD COLUMN IF NOT EXISTS ai_model text;
    ALTER TABLE public.asset_library ADD COLUMN IF NOT EXISTS ai_prompt text;
    ALTER TABLE public.asset_library ADD COLUMN IF NOT EXISTS version_number integer NOT NULL DEFAULT 1;
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 2. ASSET VERSION HISTORY TABLE (SUPER ADMIN ONLY)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.asset_version_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_type text NOT NULL CHECK (
    target_type IN ('section_media', 'asset_library', 'project', 'service')
  ),
  target_id text NOT NULL,
  section_key text,
  slot_key text,
  title text NOT NULL,
  previous_url text NOT NULL DEFAULT '',
  new_url text NOT NULL DEFAULT '',
  source_type text NOT NULL DEFAULT 'uploaded' CHECK (
    source_type IN ('uploaded', 'ai_generated', 'manual_url', 'restored')
  ),
  ai_model text,
  aspect_ratio text,
  dimensions_label text,
  changed_by text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_asset_version_history_lookup
  ON public.asset_version_history (target_type, target_id, created_at DESC);

ALTER TABLE public.asset_version_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "avh035_super_admin_select" ON public.asset_version_history;
CREATE POLICY "avh035_super_admin_select"
  ON public.asset_version_history FOR SELECT
  TO authenticated
  USING (public.is_super_admin());

DROP POLICY IF EXISTS "avh035_super_admin_insert" ON public.asset_version_history;
CREATE POLICY "avh035_super_admin_insert"
  ON public.asset_version_history FOR INSERT
  TO authenticated
  WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS "avh035_super_admin_delete" ON public.asset_version_history;
CREATE POLICY "avh035_super_admin_delete"
  ON public.asset_version_history FOR DELETE
  TO authenticated
  USING (public.is_super_admin());

-- Register schema capability flag cleanly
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
  ) || jsonb_build_object('asset_version_history', true),
  true,
  now()
)
ON CONFLICT (setting_key) DO UPDATE
SET
  setting_value = COALESCE(public.site_settings.setting_value, '{}'::jsonb)
    || jsonb_build_object('asset_version_history', true),
  is_public = true,
  updated_at = now();

COMMIT;
