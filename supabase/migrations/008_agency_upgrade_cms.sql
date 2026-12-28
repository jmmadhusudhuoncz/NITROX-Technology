-- =============================================================================
-- NITROX TECHNOLOGY — MIGRATION 008: AGENCY UPGRADE, TEAM, CTA & ANIMATION CMS
-- Repaired for 100% compatibility with live Supabase schema (yoazcgwmbxsswtsyuhug)
-- Safe & Idempotent: Preserves all existing data, storage buckets, and policies.
-- =============================================================================

-- 0. Ensure helper function public.is_nitrox_admin() exists BEFORE policies reference it
CREATE OR REPLACE FUNCTION public.is_nitrox_admin()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID;
  v_has_role BOOLEAN := false;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RETURN false;
  END IF;

  -- 1. Check canonical agency_admin_roles table if present
  IF to_regclass('public.agency_admin_roles') IS NOT NULL THEN
    EXECUTE
      'SELECT EXISTS (
         SELECT 1 FROM public.agency_admin_roles
         WHERE user_id = $1
           AND is_active = true
           AND role IN (''super_admin'', ''creative_admin'', ''marketing_admin'', ''project_admin'')
       )'
    INTO v_has_role
    USING v_uid;

    IF v_has_role THEN
      RETURN true;
    END IF;
  END IF;

  -- 2. Check user_roles table if present
  IF to_regclass('public.user_roles') IS NOT NULL THEN
    EXECUTE
      'SELECT EXISTS (
         SELECT 1 FROM public.user_roles
         WHERE user_id = $1
           AND role::text IN (''super_admin'', ''admin'', ''editor'', ''creative_admin'', ''marketing_admin'', ''project_admin'')
       )'
    INTO v_has_role
    USING v_uid;

    IF v_has_role THEN
      RETURN true;
    END IF;
  END IF;

  RETURN false;
END;
$$;

GRANT EXECUTE ON FUNCTION public.is_nitrox_admin() TO anon, authenticated;

-- 1. Add missing flat & extended CMS columns to site_settings safely
ALTER TABLE IF EXISTS public.site_settings
  ADD COLUMN IF NOT EXISTS id UUID DEFAULT gen_random_uuid(),
  ADD COLUMN IF NOT EXISTS brand_name TEXT DEFAULT 'NITROX Technology',
  ADD COLUMN IF NOT EXISTS founder_name TEXT DEFAULT 'Mr. Jibon Barman',
  ADD COLUMN IF NOT EXISTS tagline TEXT DEFAULT 'Engineering Intelligent Digital Products, 3D Experiences & Scalable Business Systems.',
  ADD COLUMN IF NOT EXISTS hero_badge TEXT DEFAULT 'INTERNATIONAL TECHNOLOGY & DIGITAL SOLUTIONS AGENCY',
  ADD COLUMN IF NOT EXISTS hero_headline TEXT DEFAULT 'BUILDING INTELLIGENT DIGITAL EXPERIENCES.',
  ADD COLUMN IF NOT EXISTS hero_subheadline TEXT,
  ADD COLUMN IF NOT EXISTS hero_cta_primary_text TEXT DEFAULT 'Order or Book a Project',
  ADD COLUMN IF NOT EXISTS hero_cta_secondary_text TEXT DEFAULT 'Explore Agency Projects',
  ADD COLUMN IF NOT EXISTS company_overview TEXT,
  ADD COLUMN IF NOT EXISTS mission_statement TEXT,
  ADD COLUMN IF NOT EXISTS vision_statement TEXT,
  ADD COLUMN IF NOT EXISTS logo_url TEXT DEFAULT '/assets/nitrox-logo-official.png',
  ADD COLUMN IF NOT EXISTS hero_image_url TEXT,
  ADD COLUMN IF NOT EXISTS founder_image_url TEXT,
  ADD COLUMN IF NOT EXISTS contact_email TEXT DEFAULT 'jmmadhusudhuoncz@gmail.com',
  ADD COLUMN IF NOT EXISTS contact_phone TEXT DEFAULT '+8801866075871',
  ADD COLUMN IF NOT EXISTS whatsapp_number TEXT DEFAULT '+8801866075871',
  ADD COLUMN IF NOT EXISTS location_text TEXT DEFAULT 'Bangladesh · Serving Local & International Clients',
  ADD COLUMN IF NOT EXISTS availability_status TEXT DEFAULT 'Accepting New Agency Projects',
  ADD COLUMN IF NOT EXISTS social_links JSONB DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS seo_defaults JSONB DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS carousel_settings JSONB DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS theme_settings JSONB DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS development_steps JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS contact_channels JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS contact_form_settings JSONB DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS privacy_policy_content TEXT,
  ADD COLUMN IF NOT EXISTS terms_conditions_content TEXT,
  ADD COLUMN IF NOT EXISTS animation_settings JSONB DEFAULT '{
    "page_transitions_enabled": true,
    "page_transition_style": "fade-slide",
    "scroll_reveal_enabled": true,
    "text_animations_enabled": true,
    "card_tilt_enabled": true,
    "parallax_enabled": true,
    "scroll_progress_enabled": true,
    "back_to_top_enabled": true,
    "transition_duration_ms": 280
  }'::jsonb,
  ADD COLUMN IF NOT EXISTS cta_blocks JSONB DEFAULT '[
    {
      "id": "cta-home-primary",
      "eyebrow": "Ready to Scale Your Digital Product",
      "headline": "Let''s Build Together",
      "highlight_word": "Together",
      "description": "Scope your web platform, 3D or game interface, brand campaign, or secure full-stack system with our four specialized NITROX Technology departments.",
      "primary_label": "Order & Book a Project",
      "primary_href": "/order",
      "secondary_label": "Explore Agency Services",
      "secondary_href": "/services",
      "placement": "home",
      "is_published": true,
      "display_order": 1
    }
  ]'::jsonb,
  ADD COLUMN IF NOT EXISTS footer_settings JSONB DEFAULT '{
    "agency_description": "NITROX Technology is an international multi-department technology agency delivering full-stack engineering, technical SEO, 3D & interactive game UI/UX, digital marketing & graphic design, and cybersecurity-hardened project management.",
    "copyright_text": "NITROX Technology. All rights reserved.",
    "show_quick_links": true,
    "show_services_column": true,
    "show_contact_column": true,
    "show_social_icons": true,
    "show_qr_card": true,
    "location_label": "Bangladesh · Serving Local & International Clients"
  }'::jsonb;

-- Upsert initial global_site_settings record safely if table uses key-value primary key
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'site_settings' AND column_name = 'setting_key'
  ) THEN
    INSERT INTO public.site_settings (setting_key, setting_value, is_public, brand_name, updated_at)
    VALUES (
      'global_site_settings',
      jsonb_build_object(
        'brand_name', 'NITROX Technology',
        'tagline', 'Engineering Intelligent Digital Products, 3D Experiences & Scalable Business Systems.'
      ),
      true,
      'NITROX Technology',
      now()
    )
    ON CONFLICT (setting_key) DO UPDATE
      SET brand_name = COALESCE(public.site_settings.brand_name, 'NITROX Technology'),
          updated_at = now();
  END IF;
END $$;

-- 2. Upgrade public.team_members table so all required columns exist before seeding
CREATE TABLE IF NOT EXISTS public.team_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  position TEXT NOT NULL,
  department TEXT DEFAULT 'Programming & SEO',
  biography TEXT,
  avatar_url TEXT,
  profile_image TEXT,
  skills TEXT[] DEFAULT '{}',
  tools TEXT[] DEFAULT '{}',
  experience_summary TEXT,
  project_slugs TEXT[] DEFAULT '{}',
  admin_role_key TEXT,
  authorized_email TEXT,
  specialist_slug TEXT,
  social_links JSONB DEFAULT '{}'::jsonb,
  display_order INT NOT NULL DEFAULT 1,
  is_published BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE IF EXISTS public.team_members
  ADD COLUMN IF NOT EXISTS department TEXT DEFAULT 'Programming & SEO',
  ADD COLUMN IF NOT EXISTS profile_image TEXT,
  ADD COLUMN IF NOT EXISTS avatar_url TEXT,
  ADD COLUMN IF NOT EXISTS skills TEXT[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS tools TEXT[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS experience_summary TEXT,
  ADD COLUMN IF NOT EXISTS project_slugs TEXT[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS admin_role_key TEXT,
  ADD COLUMN IF NOT EXISTS authorized_email TEXT,
  ADD COLUMN IF NOT EXISTS specialist_slug TEXT,
  ADD COLUMN IF NOT EXISTS social_links JSONB DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS display_order INT NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS is_published BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

ALTER TABLE public.team_members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read published team_members" ON public.team_members;
CREATE POLICY "Public read published team_members"
  ON public.team_members
  FOR SELECT
  USING (is_published = true OR public.is_nitrox_admin());

DROP POLICY IF EXISTS "Admins manage team_members" ON public.team_members;
CREATE POLICY "Admins manage team_members"
  ON public.team_members
  FOR ALL
  TO authenticated
  USING (public.is_nitrox_admin())
  WITH CHECK (public.is_nitrox_admin());

-- Seed 4 Agency Department Leads idempotently if team_members is empty
INSERT INTO public.team_members (
  name,
  position,
  department,
  biography,
  avatar_url,
  profile_image,
  skills,
  tools,
  experience_summary,
  project_slugs,
  admin_role_key,
  authorized_email,
  specialist_slug,
  social_links,
  display_order,
  is_published
)
SELECT
  'Mr. Madhu Sudhuon Barman',
  'Main Super Admin',
  'Programming & SEO',
  'Leads full-stack software engineering, React & TypeScript application architecture, Supabase PostgreSQL backend development, API development, technical SEO optimization, and AI/ML fundamentals.',
  '/assets/aistudio/file_00000000e8cc820791aafc9a70da8413_7048a606.png',
  '/assets/aistudio/file_00000000e8cc820791aafc9a70da8413_7048a606.png',
  ARRAY['Frontend Development','Backend Development','Full-Stack Development','TypeScript','React','Python','C/C++','SQL','API Development','SEO','Technical Optimization'],
  ARRAY['VS Code','Vite','Tailwind CSS','Supabase','PostgreSQL','Git','GitHub','Docker'],
  'Architects full-stack web applications, relational database schemas, search-engine-optimized page structures, and high-speed frontend builds.',
  ARRAY['nitrox-technologies','formulax-pro','vyro-sports'],
  'super_admin',
  'jmmadhusudhuoncz@gmail.com',
  'madhu',
  '{"github":"https://github.com/jmmadhusudhuoncz","facebook":"https://www.facebook.com/share/1J5C83bF3j/","x":"https://x.com/jmmadhusudhuonc","email":"mailto:jmmadhusudhuoncz@gmail.com"}'::jsonb,
  1,
  true
WHERE NOT EXISTS (
  SELECT 1 FROM public.team_members WHERE LOWER(name) LIKE '%madhu%'
);

INSERT INTO public.team_members (
  name,
  position,
  department,
  biography,
  avatar_url,
  profile_image,
  skills,
  tools,
  experience_summary,
  project_slugs,
  admin_role_key,
  authorized_email,
  specialist_slug,
  social_links,
  display_order,
  is_published
)
SELECT
  'Mr. Jibon Barman',
  'Agency Founder',
  'Creative & Design',
  'Agency Founder leading creative direction, 3D modeling, 3D design, game development and game design concepts, UI/UX interface architecture, and digital product design.',
  '/assets/aistudio/25139-Picsart-BackgroundRemover_eb826856.png',
  '/assets/aistudio/25139-Picsart-BackgroundRemover_eb826856.png',
  ARRAY['3D Modeling','3D Design','Game Development','Game Design','UI/UX Design','Graphic Design','Creative Direction','Digital Product Design'],
  ARRAY['Figma','Blender','Unreal Engine','Unity','Adobe After Effects','Adobe Photoshop','Adobe Illustrator'],
  'Directs agency creative vision, 3D spatial modeling, game interface concepts, and glassmorphic UI/UX design systems across NITROX Technology platforms.',
  ARRAY['cz-disaster-defense-city','nitrox-3d-interactive-showcase','nitrox-technologies'],
  'creative_admin',
  'jsjiboncb@gmail.com',
  'jibon',
  '{"github":"https://github.com/jmmadhusudhuoncz","facebook":"https://www.facebook.com/share/1J5C83bF3j/","email":"mailto:jsjiboncb@gmail.com"}'::jsonb,
  2,
  true
WHERE NOT EXISTS (
  SELECT 1 FROM public.team_members WHERE LOWER(name) LIKE '%jibon%'
);

INSERT INTO public.team_members (
  name,
  position,
  department,
  biography,
  avatar_url,
  profile_image,
  skills,
  tools,
  experience_summary,
  project_slugs,
  admin_role_key,
  authorized_email,
  specialist_slug,
  social_links,
  display_order,
  is_published
)
SELECT
  'Mr. Rocky Chondor Dash',
  'Department Head — Marketing & Graphics',
  'Marketing & Graphics',
  'Specializes in graphic design, branding, logo design, Adobe Photoshop & Illustrator workflows, social media design, digital marketing strategy, and visual communication.',
  '/assets/aistudio/Firefly_multi-edit_232e8242.png',
  '/assets/aistudio/Firefly_multi-edit_232e8242.png',
  ARRAY['Graphic Design','Branding','Logo Design','Adobe Photoshop','Adobe Illustrator','Social Media Design','Digital Marketing','Marketing Strategy'],
  ARRAY['Adobe Photoshop','Adobe Illustrator','CorelDRAW','Canva','Affinity Designer','Figma'],
  'Crafts brand identity systems, digital marketing assets, product showcase graphics, and growth-focused visual campaigns for agency clients.',
  ARRAY['vyro-sports','nitrox-technologies'],
  'marketing_admin',
  'shishir.chondro909@gmail.com',
  'rocky',
  '{"email":"mailto:shishir.chondro909@gmail.com"}'::jsonb,
  3,
  true
WHERE NOT EXISTS (
  SELECT 1 FROM public.team_members WHERE LOWER(name) LIKE '%rocky%'
);

INSERT INTO public.team_members (
  name,
  position,
  department,
  biography,
  avatar_url,
  profile_image,
  skills,
  tools,
  experience_summary,
  project_slugs,
  admin_role_key,
  authorized_email,
  specialist_slug,
  social_links,
  display_order,
  is_published
)
SELECT
  'MD Bayazid Bostame',
  'Department Head — Project Management & Cybersecurity',
  'Project Management & Cybersecurity',
  'Oversees project management, project planning, task management, cross-department team coordination, cybersecurity fundamentals, security awareness, and risk management.',
  '/assets/aistudio/25510-Picsart-BackgroundRemover.jpg_295e6b44.png',
  '/assets/aistudio/25510-Picsart-BackgroundRemover.jpg_295e6b44.png',
  ARRAY['Project Management','Project Planning','Task Management','Team Coordination','Cybersecurity Fundamentals','Security Awareness','Risk Management'],
  ARRAY['Supabase','PostgreSQL','GitHub','Git','Docker'],
  'Coordinates client orders, milestone timelines, security audits, access control policies, and verified deliverable releases.',
  ARRAY['nitrox-technologies','formulax-pro','cz-disaster-defense-city'],
  'project_admin',
  'mdbayazidbostame@gmail.com',
  'bayazid',
  '{"email":"mailto:mdbayazidbostame@gmail.com"}'::jsonb,
  4,
  true
WHERE NOT EXISTS (
  SELECT 1 FROM public.team_members WHERE LOWER(name) LIKE '%bayazid%'
);
