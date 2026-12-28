-- =============================================================================
-- NITROX TECHNOLOGY — MIGRATION 030: INDIVIDUAL TEAM MEMBER PROFILE SYSTEM
-- =============================================================================
-- Non-destructive, idempotent relational schema upgrade for dedicated Team Member
-- Profile pages:
--   1. Extends existing public.team_members with profile biography, focus,
--      responsibilities, interests, status, visibility flags, and unique slug.
--   2. Creates normalized relational child tables:
--        - public.team_member_skills
--        - public.team_member_projects
--        - public.team_member_experiences
--        - public.team_member_education (education, certifications, training, achievements)
--        - public.team_member_social_links
--   3. Enforces proper foreign keys, unique slugs, indexes, and strict RLS:
--        - Public reads ONLY published profiles and public/visible child items
--        - Admin writes restricted exclusively to public.is_super_admin()
--   4. Exposes a public-safe RPC get_published_team_member_profile(p_slug text)
--      that omits private admin/authorized emails.
-- =============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = timezone('utc', now());
  RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- 1. EXTEND EXISTING public.team_members NON-DESTRUCTIVELY
-- -----------------------------------------------------------------------------
ALTER TABLE public.team_members
  ADD COLUMN IF NOT EXISTS specialist_slug TEXT,
  ADD COLUMN IF NOT EXISTS short_intro TEXT,
  ADD COLUMN IF NOT EXISTS full_bio TEXT,
  ADD COLUMN IF NOT EXISTS member_status TEXT,
  ADD COLUMN IF NOT EXISTS professional_focus JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS responsibilities JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS areas_of_interest JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS section_visibility JSONB NOT NULL DEFAULT '{"about":true,"skills":true,"projects":true,"experience":true,"education":true,"certifications":true,"training":true,"achievements":true,"social":true,"contact":true}'::jsonb,
  ADD COLUMN IF NOT EXISTS show_public_email BOOLEAN NOT NULL DEFAULT false;

-- Safe non-destructive slug backfill for existing records lacking specialist_slug
DO $$
DECLARE
  rec RECORD;
  base_slug TEXT;
  candidate_slug TEXT;
  suffix INTEGER;
BEGIN
  FOR rec IN
    SELECT id, COALESCE(NULLIF(btrim(name), ''), 'specialist') AS raw_name
    FROM public.team_members
    WHERE specialist_slug IS NULL OR btrim(specialist_slug) = ''
    ORDER BY display_order ASC, created_at ASC
  LOOP
    base_slug := CASE
      WHEN lower(rec.raw_name) LIKE '%madhu%' THEN 'madhu'
      WHEN lower(rec.raw_name) LIKE '%jibon%' THEN 'jibon'
      WHEN lower(rec.raw_name) LIKE '%rocky%' THEN 'rocky'
      WHEN lower(rec.raw_name) LIKE '%bayazid%' THEN 'bayazid'
      ELSE regexp_replace(lower(rec.raw_name), '[^a-z0-9]+', '-', 'g')
    END;
    base_slug := btrim(base_slug, '-');
    IF base_slug = '' THEN
      base_slug := 'specialist';
    END IF;

    candidate_slug := base_slug;
    suffix := 2;
    WHILE EXISTS (
      SELECT 1 FROM public.team_members tm
      WHERE tm.id <> rec.id
        AND LOWER(COALESCE(tm.specialist_slug, '')) = LOWER(candidate_slug)
    ) LOOP
      candidate_slug := base_slug || '-' || suffix::text;
      suffix := suffix + 1;
    END LOOP;

    UPDATE public.team_members
    SET specialist_slug = candidate_slug
    WHERE id = rec.id;
  END LOOP;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_team_members_unique_slug
  ON public.team_members (LOWER(specialist_slug))
  WHERE specialist_slug IS NOT NULL AND btrim(specialist_slug) <> '';

-- -----------------------------------------------------------------------------
-- 2. RELATIONAL CHILD TABLES
-- -----------------------------------------------------------------------------

-- 2A. Member Skills & Expertise
CREATE TABLE IF NOT EXISTS public.team_member_skills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_member_id UUID NOT NULL REFERENCES public.team_members(id) ON DELETE CASCADE,
  skill_name TEXT NOT NULL,
  skill_category TEXT NOT NULL DEFAULT 'Core Skill',
  skill_description TEXT,
  skill_status TEXT
    CHECK (skill_status IS NULL OR skill_status IN ('Learning', 'Practicing', 'Building Projects', 'Experienced')),
  display_order INTEGER NOT NULL DEFAULT 1,
  is_visible BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_team_member_skills_member_order
  ON public.team_member_skills (team_member_id, display_order ASC);

DROP TRIGGER IF EXISTS set_team_member_skills_updated_at ON public.team_member_skills;
CREATE TRIGGER set_team_member_skills_updated_at
  BEFORE UPDATE ON public.team_member_skills
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 2B. Member Projects & Contributions
CREATE TABLE IF NOT EXISTS public.team_member_projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_member_id UUID NOT NULL REFERENCES public.team_members(id) ON DELETE CASCADE,
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  project_slug TEXT NOT NULL,
  member_role TEXT,
  contribution TEXT,
  technologies JSONB NOT NULL DEFAULT '[]'::jsonb,
  display_order INTEGER NOT NULL DEFAULT 1,
  is_visible BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_team_member_projects_unique_member_slug
  ON public.team_member_projects (team_member_id, LOWER(project_slug));

CREATE INDEX IF NOT EXISTS idx_team_member_projects_member_order
  ON public.team_member_projects (team_member_id, display_order ASC);

CREATE INDEX IF NOT EXISTS idx_team_member_projects_project_id
  ON public.team_member_projects (project_id);

DROP TRIGGER IF EXISTS set_team_member_projects_updated_at ON public.team_member_projects;
CREATE TRIGGER set_team_member_projects_updated_at
  BEFORE UPDATE ON public.team_member_projects
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 2C. Member Professional Experience
CREATE TABLE IF NOT EXISTS public.team_member_experiences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_member_id UUID NOT NULL REFERENCES public.team_members(id) ON DELETE CASCADE,
  role_title TEXT NOT NULL,
  organization TEXT NOT NULL,
  period_label TEXT,
  location TEXT,
  description TEXT,
  is_current BOOLEAN NOT NULL DEFAULT false,
  display_order INTEGER NOT NULL DEFAULT 1,
  is_visible BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_team_member_experiences_member_order
  ON public.team_member_experiences (team_member_id, display_order ASC);

DROP TRIGGER IF EXISTS set_team_member_experiences_updated_at ON public.team_member_experiences;
CREATE TRIGGER set_team_member_experiences_updated_at
  BEFORE UPDATE ON public.team_member_experiences
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 2D. Member Education, Certifications, Training & Achievements
CREATE TABLE IF NOT EXISTS public.team_member_education (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_member_id UUID NOT NULL REFERENCES public.team_members(id) ON DELETE CASCADE,
  entry_type TEXT NOT NULL DEFAULT 'education'
    CHECK (entry_type IN ('education', 'certification', 'training', 'achievement')),
  title TEXT NOT NULL,
  institution TEXT NOT NULL,
  period_label TEXT,
  description TEXT,
  credential_url TEXT,
  display_order INTEGER NOT NULL DEFAULT 1,
  is_visible BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_team_member_education_member_type_order
  ON public.team_member_education (team_member_id, entry_type, display_order ASC);

DROP TRIGGER IF EXISTS set_team_member_education_updated_at ON public.team_member_education;
CREATE TRIGGER set_team_member_education_updated_at
  BEFORE UPDATE ON public.team_member_education
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 2E. Member Social Media & Public Contact Links
CREATE TABLE IF NOT EXISTS public.team_member_social_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_member_id UUID NOT NULL REFERENCES public.team_members(id) ON DELETE CASCADE,
  platform TEXT NOT NULL
    CHECK (platform IN ('github', 'linkedin', 'facebook', 'instagram', 'x', 'youtube', 'behance', 'dribbble', 'portfolio', 'email')),
  label TEXT,
  url TEXT NOT NULL,
  is_public BOOLEAN NOT NULL DEFAULT true,
  display_order INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_team_member_social_links_member_order
  ON public.team_member_social_links (team_member_id, display_order ASC);

DROP TRIGGER IF EXISTS set_team_member_social_links_updated_at ON public.team_member_social_links;
CREATE TRIGGER set_team_member_social_links_updated_at
  BEFORE UPDATE ON public.team_member_social_links
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- -----------------------------------------------------------------------------
-- 3. STRICT RLS POLICIES (PUBLIC PUBLISHED READ ONLY · SUPER ADMIN WRITE)
-- -----------------------------------------------------------------------------
ALTER TABLE public.team_member_skills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_member_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_member_experiences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_member_education ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_member_social_links ENABLE ROW LEVEL SECURITY;

-- Skills
DROP POLICY IF EXISTS "Public read published team_member_skills" ON public.team_member_skills;
CREATE POLICY "Public read published team_member_skills"
  ON public.team_member_skills
  FOR SELECT
  TO anon, authenticated
  USING (
    (
      is_visible = true
      AND EXISTS (
        SELECT 1 FROM public.team_members tm
        WHERE tm.id = team_member_id AND tm.is_published = true
      )
    )
    OR public.is_super_admin()
  );

DROP POLICY IF EXISTS "Super admin manage team_member_skills" ON public.team_member_skills;
CREATE POLICY "Super admin manage team_member_skills"
  ON public.team_member_skills
  FOR ALL
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- Projects
DROP POLICY IF EXISTS "Public read published team_member_projects" ON public.team_member_projects;
CREATE POLICY "Public read published team_member_projects"
  ON public.team_member_projects
  FOR SELECT
  TO anon, authenticated
  USING (
    (
      is_visible = true
      AND EXISTS (
        SELECT 1 FROM public.team_members tm
        WHERE tm.id = team_member_id AND tm.is_published = true
      )
    )
    OR public.is_super_admin()
  );

DROP POLICY IF EXISTS "Super admin manage team_member_projects" ON public.team_member_projects;
CREATE POLICY "Super admin manage team_member_projects"
  ON public.team_member_projects
  FOR ALL
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- Experiences
DROP POLICY IF EXISTS "Public read published team_member_experiences" ON public.team_member_experiences;
CREATE POLICY "Public read published team_member_experiences"
  ON public.team_member_experiences
  FOR SELECT
  TO anon, authenticated
  USING (
    (
      is_visible = true
      AND EXISTS (
        SELECT 1 FROM public.team_members tm
        WHERE tm.id = team_member_id AND tm.is_published = true
      )
    )
    OR public.is_super_admin()
  );

DROP POLICY IF EXISTS "Super admin manage team_member_experiences" ON public.team_member_experiences;
CREATE POLICY "Super admin manage team_member_experiences"
  ON public.team_member_experiences
  FOR ALL
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- Education / Credentials
DROP POLICY IF EXISTS "Public read published team_member_education" ON public.team_member_education;
CREATE POLICY "Public read published team_member_education"
  ON public.team_member_education
  FOR SELECT
  TO anon, authenticated
  USING (
    (
      is_visible = true
      AND EXISTS (
        SELECT 1 FROM public.team_members tm
        WHERE tm.id = team_member_id AND tm.is_published = true
      )
    )
    OR public.is_super_admin()
  );

DROP POLICY IF EXISTS "Super admin manage team_member_education" ON public.team_member_education;
CREATE POLICY "Super admin manage team_member_education"
  ON public.team_member_education
  FOR ALL
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- Social Links (Strictly public links only!)
DROP POLICY IF EXISTS "Public read approved team_member_social_links" ON public.team_member_social_links;
CREATE POLICY "Public read approved team_member_social_links"
  ON public.team_member_social_links
  FOR SELECT
  TO anon, authenticated
  USING (
    (
      is_public = true
      AND EXISTS (
        SELECT 1 FROM public.team_members tm
        WHERE tm.id = team_member_id AND tm.is_published = true
      )
    )
    OR public.is_super_admin()
  );

DROP POLICY IF EXISTS "Super admin manage team_member_social_links" ON public.team_member_social_links;
CREATE POLICY "Super admin manage team_member_social_links"
  ON public.team_member_social_links
  FOR ALL
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- -----------------------------------------------------------------------------
-- 4. PUBLIC-SAFE SINGLE PROFILE LOOKUP RPC (OMITS PRIVATE ADMIN EMAILS)
-- -----------------------------------------------------------------------------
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

COMMIT;
