-- =============================================================================
-- NITROX TECHNOLOGY — MIGRATION 031: PERFORMANCE INDEXES & MEDIA SYNC HARDENING
-- =============================================================================
-- Non-destructive, idempotent migration:
--   1. Adds covering/composite indexes on hot CMS, media, project, service,
--      team profile, and guest request tracking queries.
--   2. Leaves all existing Admin accounts, RBAC policies, Storage buckets,
--      published content, orders, and requests untouched.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. MEDIA & VIDEO SYNC HOT-PATH INDEXES
-- -----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_website_section_media_slot_lookup
  ON public.website_section_media (section_key, slot_key, is_deleted, is_published, display_order ASC);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'asset_library'
  ) THEN
    CREATE INDEX IF NOT EXISTS idx_asset_library_active_created
      ON public.asset_library (is_deleted, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_asset_library_storage_path
      ON public.asset_library (storage_path)
      WHERE storage_path IS NOT NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_site_video_animations_active_order
  ON public.site_video_animations (is_enabled, section, display_order ASC);

-- -----------------------------------------------------------------------------
-- 2. PROJECTS, SERVICES & TEAM PROFILES HOT-PATH INDEXES
-- -----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_projects_featured_published
  ON public.projects (is_featured, is_published, display_order ASC);

CREATE INDEX IF NOT EXISTS idx_services_featured_published
  ON public.services (is_featured, is_published, display_order ASC);

CREATE INDEX IF NOT EXISTS idx_team_members_slug_published
  ON public.team_members (LOWER(specialist_slug), is_published)
  WHERE specialist_slug IS NOT NULL AND btrim(specialist_slug) <> '';

-- -----------------------------------------------------------------------------
-- 3. GUEST ORDER & TRACKING HOT-PATH INDEXES
-- -----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_client_requests_created_archived
  ON public.client_requests (is_archived, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_request_quotations_published
  ON public.request_quotations (request_id, is_published, is_withdrawn, version DESC);

CREATE INDEX IF NOT EXISTS idx_request_files_published_client
  ON public.request_files (request_id, is_published_to_client, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_request_audit_logs_request_created
  ON public.request_audit_logs (request_id, created_at DESC);

COMMIT;
