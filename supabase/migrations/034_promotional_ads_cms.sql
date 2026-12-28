-- =============================================================================
-- MIGRATION 034: PROMOTIONAL ADS CMS & PUBLIC-ADS STORAGE BUCKET
-- =============================================================================
-- Dedicated Advertisement & Poster Campaign management for NITROX Technology.
-- Distinct from `public.promotional_campaigns` (Migration 023 countdown ticker)
-- so banner/poster ads and discount countdowns work side-by-side without conflict.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. PROMOTIONAL ADS TABLE
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.promotional_ads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 2 AND 140),
  description text CHECK (description IS NULL OR char_length(description) <= 600),
  poster_url text NOT NULL CHECK (char_length(trim(poster_url)) >= 4),
  poster_storage_path text,
  poster_width integer NOT NULL DEFAULT 1080 CHECK (poster_width > 0),
  poster_height integer NOT NULL DEFAULT 1350 CHECK (poster_height > 0),
  display_format text NOT NULL DEFAULT 'auto' CHECK (
    display_format IN ('auto', '4:5', '9:16', '1:1', '16:9')
  ),
  device_visibility text NOT NULL DEFAULT 'all' CHECK (
    device_visibility IN ('all', 'mobile', 'desktop')
  ),
  destination_url text,
  cta_label text NOT NULL DEFAULT 'Learn More' CHECK (char_length(trim(cta_label)) BETWEEN 1 AND 60),
  placement text NOT NULL DEFAULT 'first_visit_popup' CHECK (
    placement IN (
      'first_visit_popup',
      'homepage_campaign',
      'project_page_promotion',
      'graphic_design_promotion',
      'service_page_promotion'
    )
  ),
  target_pages text[] NOT NULL DEFAULT '{}'::text[],
  is_active boolean NOT NULL DEFAULT true,
  priority integer NOT NULL DEFAULT 0,
  display_order integer NOT NULL DEFAULT 0,
  starts_at timestamptz,
  ends_at timestamptz,
  frequency text NOT NULL DEFAULT 'once_per_session' CHECK (
    frequency IN ('always', 'once_per_session', 'once_per_24h')
  ),
  impressions_count integer NOT NULL DEFAULT 0 CHECK (impressions_count >= 0),
  clicks_count integer NOT NULL DEFAULT 0 CHECK (clicks_count >= 0),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT promotional_ads_valid_schedule CHECK (
    ends_at IS NULL OR starts_at IS NULL OR ends_at > starts_at
  ),
  CONSTRAINT promotional_ads_safe_destination_url CHECK (
    destination_url IS NULL
    OR trim(destination_url) = ''
    OR (
      destination_url ~ '^(/[^/].*|https?://.+)$'
      AND destination_url !~* '^(javascript|data|vbscript|file):'
    )
  )
);

-- Ensure existing Migration 034 installations receive display_format & device_visibility cleanly
ALTER TABLE public.promotional_ads
  ADD COLUMN IF NOT EXISTS display_format text NOT NULL DEFAULT 'auto';
ALTER TABLE public.promotional_ads
  ADD COLUMN IF NOT EXISTS device_visibility text NOT NULL DEFAULT 'all';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'promotional_ads_display_format_check'
  ) THEN
    ALTER TABLE public.promotional_ads
      ADD CONSTRAINT promotional_ads_display_format_check
      CHECK (display_format IN ('auto', '4:5', '9:16', '1:1', '16:9'));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'promotional_ads_device_visibility_check'
  ) THEN
    ALTER TABLE public.promotional_ads
      ADD CONSTRAINT promotional_ads_device_visibility_check
      CHECK (device_visibility IN ('all', 'mobile', 'desktop'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_promotional_ads_active_lookup
  ON public.promotional_ads (is_active, placement, priority DESC, display_order ASC);

CREATE INDEX IF NOT EXISTS idx_promotional_ads_schedule
  ON public.promotional_ads (starts_at, ends_at);

CREATE OR REPLACE FUNCTION public.enforce_promotional_ad_integrity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  NEW.title := trim(coalesce(NEW.title, ''));
  NEW.cta_label := coalesce(nullif(trim(NEW.cta_label), ''), 'Learn More');
  NEW.updated_at := now();

  IF NEW.destination_url IS NOT NULL AND trim(NEW.destination_url) = '' THEN
    NEW.destination_url := NULL;
  END IF;

  IF NEW.ends_at IS NOT NULL AND NEW.starts_at IS NOT NULL AND NEW.ends_at <= NEW.starts_at THEN
    RAISE EXCEPTION 'Promotional ad ends_at must be strictly after starts_at';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_promotional_ad_integrity ON public.promotional_ads;
CREATE TRIGGER trg_enforce_promotional_ad_integrity
  BEFORE INSERT OR UPDATE ON public.promotional_ads
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_promotional_ad_integrity();

-- -----------------------------------------------------------------------------
-- 2. ROW-LEVEL SECURITY (PUBLIC ACTIVE-ONLY READ + SUPER ADMIN FULL WRITE)
-- -----------------------------------------------------------------------------
ALTER TABLE public.promotional_ads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "promotional_ads_public_read_active" ON public.promotional_ads;
CREATE POLICY "promotional_ads_public_read_active"
  ON public.promotional_ads FOR SELECT
  TO anon, authenticated
  USING (
    is_active = true
    AND (starts_at IS NULL OR now() >= starts_at)
    AND (ends_at IS NULL OR now() < ends_at)
  );

DROP POLICY IF EXISTS "promotional_ads_super_admin_select_all" ON public.promotional_ads;
CREATE POLICY "promotional_ads_super_admin_select_all"
  ON public.promotional_ads FOR SELECT
  TO authenticated
  USING (public.is_super_admin());

DROP POLICY IF EXISTS "promotional_ads_super_admin_insert" ON public.promotional_ads;
CREATE POLICY "promotional_ads_super_admin_insert"
  ON public.promotional_ads FOR INSERT
  TO authenticated
  WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS "promotional_ads_super_admin_update" ON public.promotional_ads;
CREATE POLICY "promotional_ads_super_admin_update"
  ON public.promotional_ads FOR UPDATE
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS "promotional_ads_super_admin_delete" ON public.promotional_ads;
CREATE POLICY "promotional_ads_super_admin_delete"
  ON public.promotional_ads FOR DELETE
  TO authenticated
  USING (public.is_super_admin());

-- -----------------------------------------------------------------------------
-- 3. ATOMIC IMPRESSION & CLICK COUNTER RPCs
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.record_ad_impression(p_ad_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.promotional_ads
  SET impressions_count = impressions_count + 1
  WHERE id = p_ad_id
    AND is_active = true
    AND (starts_at IS NULL OR now() >= starts_at)
    AND (ends_at IS NULL OR now() < ends_at);
END;
$$;

CREATE OR REPLACE FUNCTION public.record_ad_click(p_ad_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.promotional_ads
  SET clicks_count = clicks_count + 1
  WHERE id = p_ad_id
    AND is_active = true
    AND (starts_at IS NULL OR now() >= starts_at)
    AND (ends_at IS NULL OR now() < ends_at);
END;
$$;

REVOKE ALL ON FUNCTION public.record_ad_impression(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.record_ad_click(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_ad_impression(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_ad_click(uuid) TO anon, authenticated;

-- -----------------------------------------------------------------------------
-- 4. PUBLIC STORAGE BUCKET FOR PROMOTIONAL AD POSTERS
-- -----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'promotional-ads',
  'promotional-ads',
  true,
  10485760,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/avif']::text[]
)
ON CONFLICT (id) DO UPDATE
SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "promotional_ads_bucket_public_read" ON storage.objects;
CREATE POLICY "promotional_ads_bucket_public_read"
  ON storage.objects FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'promotional-ads');

DROP POLICY IF EXISTS "promotional_ads_bucket_super_admin_insert" ON storage.objects;
CREATE POLICY "promotional_ads_bucket_super_admin_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'promotional-ads'
    AND public.is_super_admin()
  );

DROP POLICY IF EXISTS "promotional_ads_bucket_super_admin_update" ON storage.objects;
CREATE POLICY "promotional_ads_bucket_super_admin_update"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'promotional-ads'
    AND public.is_super_admin()
  )
  WITH CHECK (
    bucket_id = 'promotional-ads'
    AND public.is_super_admin()
  );

DROP POLICY IF EXISTS "promotional_ads_bucket_super_admin_delete" ON storage.objects;
CREATE POLICY "promotional_ads_bucket_super_admin_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'promotional-ads'
    AND public.is_super_admin()
  );

-- 5. ENABLE REALTIME & REGISTER SCHEMA CAPABILITY FLAG
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'promotional_ads'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.promotional_ads;
    END IF;
  END IF;
END $$;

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
  ) || jsonb_build_object('promotional_ads', true),
  true,
  now()
)
ON CONFLICT (setting_key) DO UPDATE
SET
  setting_value = COALESCE(public.site_settings.setting_value, '{}'::jsonb)
    || jsonb_build_object('promotional_ads', true),
  is_public = true,
  updated_at = now();

COMMIT;
