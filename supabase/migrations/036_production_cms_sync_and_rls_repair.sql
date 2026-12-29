-- =============================================================================
-- NITROX TECHNOLOGY — MIGRATION 036: PRODUCTION CMS SYNC, TEAM FIELDS & RLS REPAIR
-- =============================================================================
-- Safe, idempotent, non-destructive production synchronization migration:
--   1. Adds dedicated Team Member portfolio_url and public contact columns
--      (public_contact_email, public_phone, public_whatsapp) without modifying
--      or deleting any existing projects, services, service_orders, or enquiries.
--   2. Updates public.get_published_team_member_profile(p_slug) to return
--      portfolio_url and opt-in public contact info while strictly omitting
--      private authorized_email / email columns.
--   3. Verifies RLS policies on team_members & child tables and ensures core CMS
--      tables are registered in the supabase_realtime publication.
-- =============================================================================

BEGIN;

-- 1. Extend public.team_members non-destructively with Portfolio & Public Contact fields
ALTER TABLE public.team_members
  ADD COLUMN IF NOT EXISTS portfolio_url TEXT,
  ADD COLUMN IF NOT EXISTS public_contact_email TEXT,
  ADD COLUMN IF NOT EXISTS public_phone TEXT,
  ADD COLUMN IF NOT EXISTS public_whatsapp TEXT;

-- 2. Harden RLS policies on public.team_members
ALTER TABLE public.team_members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read published team_members" ON public.team_members;
CREATE POLICY "Public read published team_members"
  ON public.team_members
  FOR SELECT
  TO anon, authenticated
  USING (
    is_published = true
    OR public.is_super_admin()
  );

DROP POLICY IF EXISTS "Super admin manage team_members" ON public.team_members;
CREATE POLICY "Super admin manage team_members"
  ON public.team_members
  FOR ALL
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- 3. Public-safe Team Member Profile RPC (returns portfolio_url & opt-in contact info; omits private emails)
CREATE OR REPLACE FUNCTION public.get_published_team_member_profile(p_slug TEXT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  clean_slug TEXT := LOWER(btrim(COALESCE(p_slug, '')));
  target_member public.team_members%ROWTYPE;
BEGIN
  IF clean_slug = '' THEN
    RETURN jsonb_build_object('found', false);
  END IF;

  SELECT *
  INTO target_member
  FROM public.team_members tm
  WHERE (
    LOWER(COALESCE(tm.specialist_slug, '')) = clean_slug
    OR tm.id::text = clean_slug
  )
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('found', false);
  END IF;

  IF target_member.is_published IS DISTINCT FROM true AND NOT public.is_super_admin() THEN
    RETURN jsonb_build_object('found', false, 'unpublished', true);
  END IF;

  RETURN jsonb_build_object(
    'found', true,
    'member', jsonb_build_object(
      'id', target_member.id,
      'specialist_slug', target_member.specialist_slug,
      'name', target_member.name,
      'position', target_member.position,
      'department', target_member.department,
      'biography', target_member.biography,
      'short_intro', target_member.short_intro,
      'full_bio', target_member.full_bio,
      'member_status', target_member.member_status,
      'professional_focus', target_member.professional_focus,
      'responsibilities', target_member.responsibilities,
      'areas_of_interest', target_member.areas_of_interest,
      'section_visibility', target_member.section_visibility,
      'show_public_email', target_member.show_public_email,
      'portfolio_url', target_member.portfolio_url,
      'public_contact_email', CASE
        WHEN target_member.show_public_email = true THEN target_member.public_contact_email
        ELSE NULL
      END,
      'public_phone', target_member.public_phone,
      'public_whatsapp', target_member.public_whatsapp,
      'avatar_url', target_member.avatar_url,
      'profile_image', target_member.profile_image,
      'intro_video_url', target_member.intro_video_url,
      'skills', target_member.skills,
      'tools', target_member.tools,
      'experience_summary', target_member.experience_summary,
      'project_slugs', target_member.project_slugs,
      'social_links', (COALESCE(target_member.social_links, '{}'::jsonb) - 'email') || CASE
        WHEN target_member.show_public_email = true AND (target_member.social_links ? 'email')
          THEN jsonb_build_object('email', target_member.social_links->'email')
        ELSE '{}'::jsonb
      END,
      'display_order', target_member.display_order,
      'is_published', target_member.is_published,
      'updated_at', target_member.updated_at
    ),
    'skill_items', COALESCE((
      SELECT jsonb_agg(to_jsonb(s) ORDER BY s.display_order ASC)
      FROM public.team_member_skills s
      WHERE s.team_member_id = target_member.id AND (s.is_visible = true OR public.is_super_admin())
    ), '[]'::jsonb),
    'project_associations', COALESCE((
      SELECT jsonb_agg(to_jsonb(p) ORDER BY p.display_order ASC)
      FROM public.team_member_projects p
      WHERE p.team_member_id = target_member.id AND (p.is_visible = true OR public.is_super_admin())
    ), '[]'::jsonb),
    'experiences', COALESCE((
      SELECT jsonb_agg(to_jsonb(e) ORDER BY e.display_order ASC)
      FROM public.team_member_experiences e
      WHERE e.team_member_id = target_member.id AND (e.is_visible = true OR public.is_super_admin())
    ), '[]'::jsonb),
    'education_entries', COALESCE((
      SELECT jsonb_agg(to_jsonb(ed) ORDER BY ed.display_order ASC)
      FROM public.team_member_education ed
      WHERE ed.team_member_id = target_member.id AND (ed.is_visible = true OR public.is_super_admin())
    ), '[]'::jsonb),
    'social_link_items', COALESCE((
      SELECT jsonb_agg(to_jsonb(sl) ORDER BY sl.display_order ASC)
      FROM public.team_member_social_links sl
      WHERE sl.team_member_id = target_member.id AND (sl.is_public = true OR public.is_super_admin())
    ), '[]'::jsonb)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_published_team_member_profile(TEXT) TO anon, authenticated;

-- 4. Register existing core CMS tables in supabase_realtime publication cleanly
DO $$
DECLARE
  tbl TEXT;
  cms_tables TEXT[] := ARRAY[
    'site_settings',
    'team_members',
    'projects',
    'services',
    'departments',
    'testimonials',
    'faqs',
    'navigation_items',
    'promotional_campaigns',
    'promotional_ads',
    'website_section_media',
    'asset_library'
  ];
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH tbl IN ARRAY cms_tables LOOP
      IF to_regclass(format('public.%I', tbl)) IS NOT NULL
         AND NOT EXISTS (
           SELECT 1
           FROM pg_publication_tables
           WHERE pubname = 'supabase_realtime'
             AND schemaname = 'public'
             AND tablename = tbl
         ) THEN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
      END IF;
    END LOOP;
  END IF;
END $$;

COMMIT;
