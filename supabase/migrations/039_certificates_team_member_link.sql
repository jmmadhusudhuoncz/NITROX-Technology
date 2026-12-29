-- =============================================================================
-- NITROX TECHNOLOGY — MIGRATION 039:
-- LINK CERTIFICATES & CREDENTIALS TO TEAM MEMBERS
-- =============================================================================
-- Safe, idempotent, non-destructive migration:
--   1. Adds `team_member_id`, `team_member_name`, and `team_member_slug` to
--      `public.certificates` so Super Admin can assign uploaded certificates
--      directly to any team member (or leave NULL for Agency-Wide credentials)
--      from Admin -> Team Management -> Certificates & Credentials.
--   2. Adds an index on `(team_member_id, is_published, display_order)` for
--      fast lookups on `/team/:slug` and `/certificates`.
-- =============================================================================

BEGIN;

ALTER TABLE public.certificates
  ADD COLUMN IF NOT EXISTS team_member_id UUID REFERENCES public.team_members(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS team_member_name TEXT,
  ADD COLUMN IF NOT EXISTS team_member_slug TEXT;

CREATE INDEX IF NOT EXISTS idx_certificates_member_published_order
  ON public.certificates (team_member_id, is_published, display_order ASC);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime'
  ) THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'certificates'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.certificates;
    END IF;
  END IF;
END $$;

COMMIT;
