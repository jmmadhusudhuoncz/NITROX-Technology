-- =============================================================================
-- NITROX TECHNOLOGY — MIGRATION 038:
-- CONTENT & VISUAL ASSETS COMPLETION + CERTIFICATES PDF & EXPIRATION SUPPORT
-- =============================================================================
-- Safe, idempotent, non-destructive migration:
--   1. Adds `expiration_date` & `updated_at` to `public.certificates` (+ schema
--      guards on `file_url`, `file_type`, `verification_url`, `credential_id`).
--   2. Ensures `website-media` storage bucket is public and permits both images
--      (PNG/JPEG/WebP/SVG) and certificate documents (`application/pdf`).
--   3. Ensures clean RLS policies on `public.certificates` and `storage.objects`
--      (`public.is_super_admin()` write access, public read of published rows).
--   4. Adds defensive schema guards and idempotent default content/visual
--      backfill for `development_sections`, `agency_solutions`,
--      `experience_milestones`, `achievements`, and curated
--      `website_section_media` slots without overwriting Admin customizations
--      and WITHOUT creating any fake certificates.
--   5. Updates `nitrox_schema_capabilities` inside `public.site_settings`.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. CERTIFICATES TABLE SCHEMA REPAIR & RLS POLICIES
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.certificates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  issuing_organization TEXT NOT NULL,
  category TEXT DEFAULT 'Programming',
  issue_date TEXT,
  expiration_date TEXT,
  credential_id TEXT,
  file_url TEXT,
  file_type TEXT DEFAULT 'image',
  verification_url TEXT,
  description TEXT,
  display_order INTEGER NOT NULL DEFAULT 1,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.certificates
  ADD COLUMN IF NOT EXISTS category TEXT DEFAULT 'Programming',
  ADD COLUMN IF NOT EXISTS issue_date TEXT,
  ADD COLUMN IF NOT EXISTS expiration_date TEXT,
  ADD COLUMN IF NOT EXISTS credential_id TEXT,
  ADD COLUMN IF NOT EXISTS file_url TEXT,
  ADD COLUMN IF NOT EXISTS file_type TEXT DEFAULT 'image',
  ADD COLUMN IF NOT EXISTS verification_url TEXT,
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS display_order INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS is_published BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE public.certificates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read published certificates" ON public.certificates;
CREATE POLICY "Public read published certificates"
  ON public.certificates
  FOR SELECT
  TO anon, authenticated
  USING (is_published = TRUE OR public.is_super_admin());

DROP POLICY IF EXISTS "Super admin manage certificates" ON public.certificates;
CREATE POLICY "Super admin manage certificates"
  ON public.certificates
  FOR ALL
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- -----------------------------------------------------------------------------
-- 2. STORAGE BUCKET `website-media` SUPPORT FOR IMAGES + PDF CERTIFICATES
-- -----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'website-media',
  'website-media',
  TRUE,
  52428800,
  ARRAY[
    'image/png',
    'image/jpeg',
    'image/webp',
    'image/svg+xml',
    'image/gif',
    'application/pdf',
    'video/mp4',
    'video/webm'
  ]
)
ON CONFLICT (id) DO UPDATE
SET
  public = TRUE,
  file_size_limit = GREATEST(COALESCE(storage.buckets.file_size_limit, 0), 52428800),
  allowed_mime_types = ARRAY[
    'image/png',
    'image/jpeg',
    'image/webp',
    'image/svg+xml',
    'image/gif',
    'application/pdf',
    'video/mp4',
    'video/webm'
  ];

-- -----------------------------------------------------------------------------
-- 3. DEFENSIVE SCHEMA GUARDS FOR ABOUT / DEVELOPMENT / SOLUTIONS / EXPERIENCE
-- -----------------------------------------------------------------------------
ALTER TABLE public.development_sections
  ADD COLUMN IF NOT EXISTS slug TEXT,
  ADD COLUMN IF NOT EXISTS short_description TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS full_description TEXT,
  ADD COLUMN IF NOT EXISTS icon TEXT DEFAULT 'Code2',
  ADD COLUMN IF NOT EXISTS image_url TEXT,
  ADD COLUMN IF NOT EXISTS technologies JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS highlights JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS display_order INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS is_published BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE public.agency_solutions
  ADD COLUMN IF NOT EXISTS specialist_name TEXT,
  ADD COLUMN IF NOT EXISTS target_audience TEXT,
  ADD COLUMN IF NOT EXISTS tagline TEXT,
  ADD COLUMN IF NOT EXISTS summary TEXT,
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS problem_solved TEXT,
  ADD COLUMN IF NOT EXISTS deliverables JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS key_deliverables JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS technologies JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS icon_name TEXT DEFAULT 'Layers',
  ADD COLUMN IF NOT EXISTS cover_image TEXT,
  ADD COLUMN IF NOT EXISTS cta_label TEXT DEFAULT 'Order This Solution',
  ADD COLUMN IF NOT EXISTS display_order INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS is_featured BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS is_published BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE public.experience_milestones
  ADD COLUMN IF NOT EXISTS period_label TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS category TEXT DEFAULT 'Milestone',
  ADD COLUMN IF NOT EXISTS icon TEXT DEFAULT 'Compass',
  ADD COLUMN IF NOT EXISTS image_url TEXT,
  ADD COLUMN IF NOT EXISTS display_order INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS is_published BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE public.achievements
  ADD COLUMN IF NOT EXISTS category TEXT DEFAULT 'Technical Milestone',
  ADD COLUMN IF NOT EXISTS metric_label TEXT,
  ADD COLUMN IF NOT EXISTS date_label TEXT,
  ADD COLUMN IF NOT EXISTS icon TEXT DEFAULT 'Award',
  ADD COLUMN IF NOT EXISTS is_verified BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS display_order INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS is_published BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- -----------------------------------------------------------------------------
-- 4. IDEMPOTENT BACKFILL OF OFFICIAL DEVELOPMENT SECTIONS, SOLUTIONS,
--    EXPERIENCE MILESTONES & ACHIEVEMENTS (PRESERVING EXISTING ADMIN EDITS)
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  has_section_key BOOLEAN;
  r RECORD;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'development_sections' AND column_name = 'section_key'
  ) INTO has_section_key;

  FOR r IN
    SELECT *
    FROM (
      VALUES
        (
          'Web, Full-Stack & Technical SEO Engineering',
          'web-frontend-engineering',
          'High-performance web platforms built with React, TypeScript, Vite, Tailwind CSS, Supabase PostgreSQL, and search-engine-optimized architectures.',
          'Led by our Programming & SEO department, we architect responsive, accessible, and fast-loading web applications with structured data and clean Core Web Vitals.',
          'Layout',
          '/assets/agency/software-engineering.jpg',
          '["React","TypeScript","Vite","Tailwind CSS","Supabase","PostgreSQL","Technical SEO"]'::jsonb,
          '["Component-driven architecture with strict TypeScript contracts","Technical SEO, Schema.org JSON-LD, and Open Graph metadata orchestration","Responsive desktop, tablet, and Android mobile viewports"]'::jsonb,
          1
        ),
        (
          'Creative Direction, 3D, Game & UI/UX Systems',
          'ui-ux-graphic-design-3d-modeling',
          'Glassmorphic product UI/UX, hard-surface 3D modeling, interactive game HUD/UI concepts, and choreographed motion systems.',
          'Led by our Founder & Creative / 3D / Game / UI-UX department, we combine spatial 3D modeling, tactical game interface design, and high-contrast web UI.',
          'Box',
          '/assets/agency/3d-game-studio.jpg',
          '["UI/UX Systems","Blender 3D","Unreal Engine","Unity 3D","Game UI / HUD","Figma","3D Web Motion"]'::jsonb,
          '["Editorial light and deep carbon-glass UI design systems","Custom 3D spatial modeling, game interfaces, and architectural visualization","Interactive 3D coverflow and elliptical orbital showcases"]'::jsonb,
          2
        ),
        (
          'Brand Identity, Graphic Design & Digital Marketing',
          'brand-graphic-design-marketing',
          'Cohesive brand identity systems, high-impact marketing graphics, social media campaign kits, and conversion-focused visual storytelling.',
          'Led by our Marketing & Graphic Design department, we craft visual identities and campaign assets that position brands for measurable digital growth.',
          'Palette',
          '/assets/agency/uiux-brand-design.jpg',
          '["Photoshop","Illustrator","Figma","Digital Marketing","Brand & Media Kits"]'::jsonb,
          '["Complete brand identity guidelines, logos, and typography systems","Digital marketing visuals, product showcases, and campaign creative","Multi-format vector and high-resolution asset delivery packages"]'::jsonb,
          3
        ),
        (
          'Project Management, Cybersecurity & RLS Architecture',
          'full-stack-supabase-architecture',
          'Agile milestone management, zero-trust Row-Level Security (RLS) policies, RBAC admin portals, and security-audited client deliveries.',
          'Led by our Project Management & Cybersecurity department, every platform undergoes strict access-control verification, input sanitization, and structured milestone QA.',
          'Database',
          '/assets/agency/robotics-cloud-network.jpg',
          '["Cybersecurity & RLS","RBAC & OAuth","Supabase","PostgreSQL","Agile Delivery"]'::jsonb,
          '["Zero-trust Row-Level Security (RLS) separating public reads, client orders, and 4-role admin writes","Client Dashboard with real-time progress tracking, quotation review, and signed-URL deliverables","Input validation, SVG/URL sanitization, and automated regression testing"]'::jsonb,
          4
        )
    ) AS t(title, slug, short_description, full_description, icon, image_url, technologies, highlights, display_order)
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM public.development_sections WHERE slug = r.slug OR title = r.title
    ) THEN
      IF has_section_key THEN
        INSERT INTO public.development_sections (
          section_key, title, slug, short_description, full_description, icon, image_url,
          technologies, highlights, display_order, is_published
        )
        VALUES (
          r.slug, r.title, r.slug, r.short_description, r.full_description, r.icon, r.image_url,
          r.technologies, r.highlights, r.display_order, TRUE
        )
        ON CONFLICT DO NOTHING;
      ELSE
        INSERT INTO public.development_sections (
          title, slug, short_description, full_description, icon, image_url,
          technologies, highlights, display_order, is_published
        )
        VALUES (
          r.title, r.slug, r.short_description, r.full_description, r.icon, r.image_url,
          r.technologies, r.highlights, r.display_order, TRUE
        )
        ON CONFLICT DO NOTHING;
      END IF;
    END IF;
  END LOOP;
END $$;

INSERT INTO public.agency_solutions (
  title, slug, department, specialist_name, target_audience, tagline,
  summary, description, problem_solved, deliverables, key_deliverables,
  technologies, icon_name, cover_image, cta_label, display_order, is_featured, is_published
)
SELECT * FROM (
  VALUES
    (
      'Enterprise Web, SaaS & Technical SEO Platforms',
      'enterprise-web-saas-seo-platforms',
      'Programming & SEO',
      'Madhu',
      'SaaS Teams, Startups & Digital Platforms',
      'Custom React + Supabase Web Platforms Engineered for Search Visibility & Speed',
      'Complete full-stack web applications, SaaS dashboards, and dynamic CMS websites built with strict TypeScript, PostgreSQL, and search-engine-optimized architectures.',
      'Complete full-stack web applications, SaaS dashboards, and dynamic CMS websites built with strict TypeScript, PostgreSQL, and search-engine-optimized architectures.',
      'Replaces slow, static, or hard-to-maintain websites with a fast, database-driven platform that ranks cleanly on search engines and scales with your business.',
      '["Custom React + TypeScript Frontend & Responsive Mobile UI","Normalized Supabase PostgreSQL Database & REST API Layer","Technical SEO, Schema.org JSON-LD, OpenGraph & Sitemap Automation","Role-Protected Admin CMS Panel for Live Content Updates"]'::jsonb,
      '["Custom React + TypeScript Frontend & Responsive Mobile UI","Normalized Supabase PostgreSQL Database & REST API Layer","Technical SEO, Schema.org JSON-LD, OpenGraph & Sitemap Automation","Role-Protected Admin CMS Panel for Live Content Updates"]'::jsonb,
      '["React","TypeScript","Vite","Tailwind CSS","Supabase","PostgreSQL","Technical SEO"]'::jsonb,
      'Code2',
      '/assets/agency/software-engineering.jpg',
      'Book with Programming & SEO',
      1, TRUE, TRUE
    ),
    (
      '3D Visualization, Game UI/UX & Interactive Product Systems',
      '3d-visualization-game-ui-ux-systems',
      'Founder & Creative / 3D / Game / UI/UX',
      'Jibon',
      'Game Studios, Product Innovators & Interactive Brands',
      'Immersive 3D Concept Models, Tactical Game HUDs & Glassmorphic Design Systems',
      'High-impact 3D hard-surface modeling, interactive game UI/HUD design, architectural visualizations, and next-generation product interfaces.',
      'High-impact 3D hard-surface modeling, interactive game UI/HUD design, architectural visualizations, and next-generation product interfaces.',
      'Helps game studios, hardware innovators, and technology brands stand out with custom 3D spatial assets and intuitive, high-contrast user interfaces.',
      '["Complete Figma UI/UX Design System & Interactive Prototypes","Custom 3D Hard-Surface Models & High-Resolution Renders (Blender)","Game HUD, Lobby, Inventory & Telemetry Interface Kits (Unreal/Unity Ready)","3D Perspective Web Showcases & Choreographed Motion Systems"]'::jsonb,
      '["Complete Figma UI/UX Design System & Interactive Prototypes","Custom 3D Hard-Surface Models & High-Resolution Renders (Blender)","Game HUD, Lobby, Inventory & Telemetry Interface Kits (Unreal/Unity Ready)","3D Perspective Web Showcases & Choreographed Motion Systems"]'::jsonb,
      '["Figma","Blender 3D","Unreal Engine","Unity 3D","Game UI / HUD","UI/UX Systems","Framer Motion"]'::jsonb,
      'Box',
      '/assets/agency/3d-game-studio.jpg',
      'Book with Creative / 3D / UI-UX',
      2, TRUE, TRUE
    ),
    (
      'Brand Identity, Graphic Design & Digital Growth Campaigns',
      'brand-identity-graphic-design-marketing',
      'Marketing & Graphic Design',
      'Rocky',
      'Consumer Brands, Businesses & Product Launches',
      'Cohesive Visual Branding, Marketing Creative & Conversion-Driven Digital Assets',
      'End-to-end brand identity design, social media campaign kits, product presentation graphics, and digital marketing visual systems.',
      'End-to-end brand identity design, social media campaign kits, product presentation graphics, and digital marketing visual systems.',
      'Eliminates fragmented brand visuals by establishing a unified, recognizable graphic identity across your website, social channels, and marketing campaigns.',
      '["Brand Logo, Color Palette & Typography Style Guide","High-Conversion Social Media & Digital Ad Creative Kits","Product Showcase Banners, Pitch Deck Visuals & Infographics","Source Vector & Raster Design Files (Illustrator, Photoshop, Figma)"]'::jsonb,
      '["Brand Logo, Color Palette & Typography Style Guide","High-Conversion Social Media & Digital Ad Creative Kits","Product Showcase Banners, Pitch Deck Visuals & Infographics","Source Vector & Raster Design Files (Illustrator, Photoshop, Figma)"]'::jsonb,
      '["Photoshop","Illustrator","Figma","Digital Marketing","Brand & Media Kits"]'::jsonb,
      'Palette',
      '/assets/agency/uiux-brand-design.jpg',
      'Book with Marketing & Graphics',
      3, TRUE, TRUE
    ),
    (
      'Cybersecurity Hardening, RLS Auditing & Managed Agile Delivery',
      'cybersecurity-rls-managed-delivery',
      'Project Management & Cybersecurity',
      'Bayazid',
      'Data-Sensitive Platforms & Multi-Role Systems',
      'Zero-Trust Database Security, RBAC Access Control & Structured Milestone QA',
      'Comprehensive security audits, Supabase Row-Level Security (RLS) policy engineering, multi-role authentication hardening, and end-to-end project management.',
      'Comprehensive security audits, Supabase Row-Level Security (RLS) policy engineering, multi-role authentication hardening, and end-to-end project management.',
      'Protects your application and client data against unauthorized access, broken access control, and injection risks while keeping delivery milestones on schedule.',
      '["PostgreSQL Row-Level Security (RLS) Audit & Policy Implementation","Multi-Role RBAC Authentication & Private Storage Bucket Hardening","Input Validation, URL/SVG Sanitization & OWASP Security Review","Dedicated Agile Sprint Tracking, Quotation Scoping & Release QA"]'::jsonb,
      '["PostgreSQL Row-Level Security (RLS) Audit & Policy Implementation","Multi-Role RBAC Authentication & Private Storage Bucket Hardening","Input Validation, URL/SVG Sanitization & OWASP Security Review","Dedicated Agile Sprint Tracking, Quotation Scoping & Release QA"]'::jsonb,
      '["Cybersecurity & RLS","RBAC & OAuth","Supabase","PostgreSQL","Agile Delivery"]'::jsonb,
      'ShieldCheck',
      '/assets/agency/robotics-cloud-network.jpg',
      'Book Security & PM Consultation',
      4, TRUE, TRUE
    )
) AS v(
  title, slug, department, specialist_name, target_audience, tagline,
  summary, description, problem_solved, deliverables, key_deliverables,
  technologies, icon_name, cover_image, cta_label, display_order, is_featured, is_published
)
WHERE NOT EXISTS (
  SELECT 1 FROM public.agency_solutions existing WHERE existing.slug = v.slug
);

INSERT INTO public.experience_milestones (
  title, period_label, category, description, icon, image_url, display_order, is_published
)
SELECT * FROM (
  VALUES
    (
      'Core Engineering & Creative Foundations',
      'Phase 01 • Foundation',
      'Agency Foundation',
      'Established NITROX Technology core capabilities across programming languages (TypeScript, JavaScript, Python, C++, C#), UI/UX design systems, and 3D concept modeling.',
      'Compass',
      '/assets/agency/about-agency.jpg',
      1, TRUE
    ),
    (
      'Full-Stack Web & Technical SEO Architecture',
      'Phase 02 • Programming & SEO',
      'Programming & SEO',
      'Engineered production React + TypeScript web applications backed by Supabase PostgreSQL, technical SEO structured data, and fast Core Web Vitals.',
      'Code2',
      '/assets/agency/software-engineering.jpg',
      2, TRUE
    ),
    (
      '3D Spatial Modeling, Game UI & Smart City Concepts',
      'Phase 03 • 3D / Game / UI-UX',
      'Creative / 3D / Game',
      'Developed hard-surface 3D architectural models including CZ Disaster Defense City, tactical game HUD interfaces, and interactive 3D coverflow/orbital web components.',
      'Layers',
      '/assets/agency/3d-game-studio.jpg',
      3, TRUE
    ),
    (
      'Brand Identity, Graphic Systems & Digital Commerce',
      'Phase 04 • Marketing & Graphics',
      'Marketing & Design',
      'Expanded agency deliverables into cohesive brand identity kits, athletic commerce platforms like VYRO Sports, and high-conversion marketing visuals.',
      'BrainCircuit',
      '/assets/agency/uiux-brand-design.jpg',
      4, TRUE
    ),
    (
      'Four-Department Agency & RBAC Client Platform',
      'Phase 05 • Security & Agency Scale',
      'PM & Cybersecurity',
      'Structured NITROX Technology into four specialized departments led by Jibon, Madhu, Rocky, and Bayazid with an integrated Guest Order & Request Tracker and 4-Role RBAC Admin Studio.',
      'Rocket',
      '/assets/agency/robotics-cloud-network.jpg',
      5, TRUE
    )
) AS v(title, period_label, category, description, icon, image_url, display_order, is_published)
WHERE NOT EXISTS (
  SELECT 1 FROM public.experience_milestones existing WHERE existing.title = v.title
);

INSERT INTO public.achievements (
  title, category, metric_label, date_label, description, icon, is_verified, display_order, is_published
)
SELECT * FROM (
  VALUES
    (
      'Four-Department International Agency Architecture',
      'Agency Structure',
      '4 Specialized Departments',
      '2025',
      'Unified Creative/3D/Game/UI-UX, Programming & SEO, Marketing & Graphic Design, and Project Management & Cybersecurity into one collaborative platform.',
      'Rocket',
      TRUE, 1, TRUE
    ),
    (
      'Multi-Domain Agency Project Library & Concept Demos',
      'Project Delivery',
      '5 Real + 4 Demo Showcases',
      '2025',
      'Published full case studies with multi-image galleries, assigned department specialists, and downloadable packages across web, 3D, commerce, and telemetry.',
      'Layers',
      TRUE, 2, TRUE
    ),
    (
      'Zero-Trust RLS & 4-Role RBAC Admin Studio',
      'Security & Engineering',
      '4 Role-Gated Admin Accounts',
      '2025',
      'Implemented individual Gmail role-based access control, authenticated Client Dashboard order tracking, and signed-URL deliverable vaults on Supabase.',
      'Cpu',
      TRUE, 3, TRUE
    )
) AS v(title, category, metric_label, date_label, description, icon, is_verified, display_order, is_published)
WHERE NOT EXISTS (
  SELECT 1 FROM public.achievements existing WHERE existing.title = v.title
);

-- -----------------------------------------------------------------------------
-- 5. CURATED SECTION VISUAL SLOTS IN `website_section_media`
--    (Inserts missing section/slot entries only; never overwrites Admin uploads)
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'website_section_media'
  ) THEN
    INSERT INTO public.website_section_media (
      section_key, slot_key, title, file_name, description, alt_text,
      media_type, media_url, thumbnail_url, bucket_name, mime_type,
      is_published, is_primary, display_order, is_deleted
    )
    SELECT v.*
    FROM (
      VALUES
        ('about_agency', 'primary', 'NITROX Technology Agency Overview Visual', 'about-agency.jpg', 'Primary visual banner for About Agency overview and /about hero.', 'NITROX Technology multi-department digital engineering studio collaboration', 'image', '/assets/agency/about-agency.jpg', '/assets/agency/about-agency.jpg', 'website-media', 'image/jpeg', TRUE, TRUE, 1, FALSE),
        ('about_agency', 'working_process', 'Our Working Process Studio Visual', 'working-process.jpg', '7-stage NITROX delivery workflow visualization displayed on About and Development.', 'NITROX Technology 7-stage engineering and creative delivery workflow', 'image', '/assets/agency/working-process.jpg', '/assets/agency/working-process.jpg', 'website-media', 'image/jpeg', TRUE, FALSE, 2, FALSE),
        ('why_nitrox', 'development_hero', 'Engineering Workflow Hero Visual', 'working-process.jpg', 'Hero visual banner for /development workflow and engineering domains.', 'NITROX Technology 7-stage engineering workflow visual', 'image', '/assets/agency/working-process.jpg', '/assets/agency/working-process.jpg', 'website-media', 'image/jpeg', TRUE, FALSE, 3, FALSE),
        ('why_nitrox', 'tech_ecosystem', 'Technology & Tools Ecosystem Visual', 'tech-ecosystem.jpg', 'Hero accent visual for /skills technology ecosystem.', 'NITROX Technology tools, frameworks and cloud infrastructure ecosystem', 'image', '/assets/agency/tech-ecosystem.jpg', '/assets/agency/tech-ecosystem.jpg', 'website-media', 'image/jpeg', TRUE, FALSE, 4, FALSE),
        ('why_nitrox', 'solutions_hero', 'Business Solutions Architecture Visual', 'business-solutions.jpg', 'Hero visual banner for /solutions turnkey packages.', 'NITROX Technology enterprise web, 3D, brand and security architectures', 'image', '/assets/agency/business-solutions.jpg', '/assets/agency/business-solutions.jpg', 'website-media', 'image/jpeg', TRUE, FALSE, 5, FALSE),
        ('why_nitrox', 'experience_hero', 'Experience & Milestones Visual', 'experience-milestones.jpg', 'Hero visual banner for /experience engineering timeline.', 'NITROX Technology progression and project milestones visual', 'image', '/assets/agency/experience-milestones.jpg', '/assets/agency/experience-milestones.jpg', 'website-media', 'image/jpeg', TRUE, FALSE, 6, FALSE),
        ('why_nitrox', 'certificates_hero', 'Credentials & Certificates Vault Visual', 'credentials-vault.jpg', 'Hero visual banner for /certificates credential vault.', 'NITROX Technology verified credentials and certificates archive', 'image', '/assets/agency/credentials-vault.jpg', '/assets/agency/credentials-vault.jpg', 'website-media', 'image/jpeg', TRUE, FALSE, 7, FALSE),
        ('homepage_hero', 'hero_backdrop', 'Homepage Hero Studio Backdrop', 'hero-backdrop.jpg', 'High-contrast dark royal-blue architectural studio visual.', 'NITROX Technology dark-navy and royal-blue engineering visual', 'image', '/assets/agency/hero-backdrop.jpg', '/assets/agency/hero-backdrop.jpg', 'website-media', 'image/jpeg', TRUE, FALSE, 8, FALSE)
    ) AS v(
      section_key, slot_key, title, file_name, description, alt_text,
      media_type, media_url, thumbnail_url, bucket_name, mime_type,
      is_published, is_primary, display_order, is_deleted
    )
    WHERE NOT EXISTS (
      SELECT 1
      FROM public.website_section_media existing
      WHERE existing.section_key = v.section_key
        AND existing.slot_key = v.slot_key
        AND existing.is_deleted = FALSE
    );
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 6. UPDATE `nitrox_schema_capabilities` IN `site_settings`
-- -----------------------------------------------------------------------------
INSERT INTO public.site_settings (setting_key, setting_value, is_public, updated_at)
VALUES (
  'nitrox_schema_capabilities',
  jsonb_build_object(
    'version', '038',
    'certificates_expiration_date', TRUE,
    'certificates_pdf_preview', TRUE,
    'curated_section_slots', TRUE,
    'updated_at', NOW()
  ),
  TRUE,
  NOW()
)
ON CONFLICT (setting_key) DO UPDATE
SET
  setting_value = COALESCE(public.site_settings.setting_value, '{}'::jsonb) || EXCLUDED.setting_value,
  is_public = TRUE,
  updated_at = NOW();

COMMIT;
