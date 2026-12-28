-- NITROX Technology — Skills, Development Content, Demo Gallery & Contact Extensions
-- Migration: 003_skills_demos_development.sql
-- Execute AFTER 001_initial_schema.sql and 002_rls_and_storage.sql

-- 1. Extend contact_enquiries with optional company & project_type
ALTER TABLE public.contact_enquiries
  ADD COLUMN IF NOT EXISTS company TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS project_type TEXT NOT NULL DEFAULT '';

-- 2. Extend projects status constraint to support accurate non-fabricated statuses
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'projects_project_status_check'
  ) THEN
    ALTER TABLE public.projects DROP CONSTRAINT projects_project_status_check;
  END IF;
END $$;

ALTER TABLE public.projects
  ADD CONSTRAINT projects_project_status_check
  CHECK (
    project_status IN (
      'planned',
      'in_progress',
      'completed',
      'maintenance',
      'archived',
      'concept',
      'current',
      'model_development'
    )
  );

-- 3. Skill Categories & Personal Skills (Learning / Developing / Exploring / Engineering Interest)
CREATE TABLE IF NOT EXISTS public.skill_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  icon TEXT NOT NULL DEFAULT 'Code2',
  display_order INTEGER NOT NULL DEFAULT 0,
  is_published BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

DROP TRIGGER IF EXISTS set_skill_categories_updated_at ON public.skill_categories;
CREATE TRIGGER set_skill_categories_updated_at
  BEFORE UPDATE ON public.skill_categories
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TABLE IF NOT EXISTS public.skills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id UUID REFERENCES public.skill_categories(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  icon TEXT NOT NULL DEFAULT 'Cpu',
  learning_status TEXT NOT NULL DEFAULT 'developing' CHECK (
    learning_status IN ('developing', 'learning', 'exploring', 'interest')
  ),
  skill_level_note TEXT NOT NULL DEFAULT 'Developing',
  is_featured BOOLEAN NOT NULL DEFAULT true,
  is_published BOOLEAN NOT NULL DEFAULT true,
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_skills_category_order ON public.skills(category_id, display_order);

DROP TRIGGER IF EXISTS set_skills_updated_at ON public.skills;
CREATE TRIGGER set_skills_updated_at
  BEFORE UPDATE ON public.skills
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 4. Development Page Sections (Editable Architecture, Workflow, Tech Stack, QA)
CREATE TABLE IF NOT EXISTS public.development_sections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  section_key TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  technologies JSONB NOT NULL DEFAULT '[]'::jsonb,
  workflow_steps JSONB NOT NULL DEFAULT '[]'::jsonb,
  icon TEXT NOT NULL DEFAULT 'Workflow',
  display_order INTEGER NOT NULL DEFAULT 0,
  is_published BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

DROP TRIGGER IF EXISTS set_development_sections_updated_at ON public.development_sections;
CREATE TRIGGER set_development_sections_updated_at
  BEFORE UPDATE ON public.development_sections
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 5. Demo Projects Gallery (Always clearly labeled DEMO / CONCEPT, separate from real client work)
CREATE TABLE IF NOT EXISTS public.demo_projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  category_name TEXT NOT NULL DEFAULT 'Web Application',
  badge_label TEXT NOT NULL DEFAULT 'DEMO',
  short_description TEXT NOT NULL,
  overview TEXT NOT NULL DEFAULT '',
  cover_image TEXT NOT NULL DEFAULT '',
  video_url TEXT NOT NULL DEFAULT '',
  technologies JSONB NOT NULL DEFAULT '[]'::jsonb,
  github_url TEXT NOT NULL DEFAULT '',
  live_url TEXT NOT NULL DEFAULT '',
  source_notes TEXT NOT NULL DEFAULT '',
  converted_project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  is_published BOOLEAN NOT NULL DEFAULT true,
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_demo_projects_published_order ON public.demo_projects(is_published, display_order);

DROP TRIGGER IF EXISTS set_demo_projects_updated_at ON public.demo_projects;
CREATE TRIGGER set_demo_projects_updated_at
  BEFORE UPDATE ON public.demo_projects
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 6. Enable RLS & Configure Policies for New Tables
ALTER TABLE public.skill_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.skills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.development_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.demo_projects ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read published skill categories" ON public.skill_categories;
CREATE POLICY "Public read published skill categories" ON public.skill_categories
  FOR SELECT TO anon, authenticated USING (is_published = true OR public.is_admin());
DROP POLICY IF EXISTS "Admins manage skill categories" ON public.skill_categories;
CREATE POLICY "Admins manage skill categories" ON public.skill_categories
  FOR ALL TO authenticated USING (public.can_manage_cms()) WITH CHECK (public.can_manage_cms());

DROP POLICY IF EXISTS "Public read published skills" ON public.skills;
CREATE POLICY "Public read published skills" ON public.skills
  FOR SELECT TO anon, authenticated USING (is_published = true OR public.is_admin());
DROP POLICY IF EXISTS "Admins manage skills" ON public.skills;
CREATE POLICY "Admins manage skills" ON public.skills
  FOR ALL TO authenticated USING (public.can_manage_cms()) WITH CHECK (public.can_manage_cms());

DROP POLICY IF EXISTS "Public read published development sections" ON public.development_sections;
CREATE POLICY "Public read published development sections" ON public.development_sections
  FOR SELECT TO anon, authenticated USING (is_published = true OR public.is_admin());
DROP POLICY IF EXISTS "Admins manage development sections" ON public.development_sections;
CREATE POLICY "Admins manage development sections" ON public.development_sections
  FOR ALL TO authenticated USING (public.can_manage_cms()) WITH CHECK (public.can_manage_cms());

DROP POLICY IF EXISTS "Public read published demo projects" ON public.demo_projects;
CREATE POLICY "Public read published demo projects" ON public.demo_projects
  FOR SELECT TO anon, authenticated USING (is_published = true OR public.is_admin());
DROP POLICY IF EXISTS "Admins manage demo projects" ON public.demo_projects;
CREATE POLICY "Admins manage demo projects" ON public.demo_projects
  FOR ALL TO authenticated USING (public.can_manage_cms()) WITH CHECK (public.can_manage_cms());

-- 7. Seed Navigation (including /development), Project Categories, Skills, Known Projects & Demo Concepts

INSERT INTO public.navigation_items (label, href, location, display_order, is_published)
VALUES
  ('Home', '/', 'header', 1, true),
  ('About', '/about', 'header', 2, true),
  ('Services', '/services', 'header', 3, true),
  ('Development', '/development', 'header', 4, true),
  ('Portfolio', '/portfolio', 'header', 5, true),
  ('Contact', '/contact', 'header', 6, true)
ON CONFLICT DO NOTHING;

INSERT INTO public.project_categories (name, slug, description, display_order, is_published)
VALUES
  ('Web Applications', 'web-applications', 'Full-stack browser platforms and SaaS applications', 1, true),
  ('Websites', 'websites', 'Modern agency, corporate, and portfolio websites', 2, true),
  ('Android Applications', 'android-applications', 'Native Android and cross-platform mobile systems', 3, true),
  ('AI/ML', 'ai-ml', 'Artificial intelligence tooling, automation, and ML experimentation', 4, true),
  ('3D Modeling & Visualization', '3d-modeling-visualization', '3D concept modeling, spatial visualization, and rendering', 5, true),
  ('UI/UX Design', 'ui-ux-design', 'Interface systems, visual design, and Figma prototypes', 6, true),
  ('Robotics', 'robotics', 'Autonomous systems, embedded electronics, and hardware prototyping', 7, true),
  ('Engineering', 'engineering', 'Mechanical concepts, smart city planning, and systems design', 8, true),
  ('Space Technology', 'space-technology', 'Aerospace concepts, CubeSat modeling, and telemetry concepts', 9, true),
  ('Experimental Projects', 'experimental-projects', 'R&D experiments and emerging technology explorations', 10, true)
ON CONFLICT (slug) DO NOTHING;

-- Seed 8 Skill Categories
INSERT INTO public.skill_categories (name, slug, description, icon, display_order, is_published)
VALUES
  ('Frontend Development', 'frontend-development', 'Responsive interfaces, visual motion, and modern browser engineering.', 'Layout', 1, true),
  ('3D Modeling & Motion Design', '3d-modeling-motion-design', '3D concept modeling, spatial scenes, and interactive motion design.', 'Box', 2, true),
  ('AI & Machine Learning', 'ai-machine-learning', 'LLM tooling, intelligent automation workflows, and AI development concepts.', 'Brain', 3, true),
  ('Graphic Design & UI/UX', 'graphic-design-ui-ux', 'Digital brand systems, visual identity, UI prototyping, and product aesthetics.', 'Palette', 4, true),
  ('Robotics & Engineering', 'robotics-engineering', 'Mechatronics exploration, disaster defense systems, and hardware concepts.', 'Cpu', 5, true),
  ('Android Development', 'android-development', 'Mobile application architecture, Kotlin/Java UI, and Android release packaging.', 'Smartphone', 6, true),
  ('Programming & Languages', 'programming-languages', 'Foundational coding languages for web, backend, systems, and game tooling.', 'Code2', 7, true),
  ('Space Engineering Interests', 'space-engineering-interests', 'Aerospace R&D curiosity including propulsion, CubeSats, and rocket telemetry concepts.', 'Rocket', 8, true)
ON CONFLICT (slug) DO NOTHING;

-- Seed Initial Personal Skills (No fabricated certifications or numeric percentages)
INSERT INTO public.skills (category_id, name, slug, description, icon, learning_status, skill_level_note, is_featured, is_published, display_order)
SELECT c.id, s.name, s.slug, s.description, s.icon, s.learning_status, s.skill_level_note, true, true, s.display_order
FROM (VALUES
  ('frontend-development', 'HTML / CSS / JavaScript / TypeScript', 'html-css-js-ts', 'Semantic web structure, modern styling, and type-safe client architecture.', 'Code2', 'developing', 'Developing', 1),
  ('frontend-development', 'React & Next.js', 'react-nextjs', 'Component-driven SPA and full-stack web interfaces.', 'Layers', 'developing', 'Developing', 2),
  ('frontend-development', 'Tailwind CSS & Responsive UI', 'tailwind-responsive-ui', 'Dark-first utility systems, multi-breakpoint grids, and motion choreography.', 'Sparkles', 'developing', 'Developing', 3),
  ('3d-modeling-motion-design', '3D Spatial Scene Modeling', '3d-spatial-modeling', 'Interactive 3D concept modeling, lighting, and perspective composition.', 'Box', 'learning', 'Learning', 1),
  ('3d-modeling-motion-design', 'Blender & 3D Asset Basics', 'blender-3d-basics', '3D modeling, hard-surface concepts, and real-time scene optimization.', 'Box', 'learning', 'Learning', 2),
  ('ai-machine-learning', 'AI Tooling & Prompt Systems', 'ai-tooling-prompts', 'Building structured AI-assisted workflows and intelligent utilities.', 'Brain', 'learning', 'Learning', 1),
  ('ai-machine-learning', 'Python & ML Foundations', 'python-ml-foundations', 'Exploring data pipelines, model integration, and automation scripts.', 'Terminal', 'exploring', 'Exploring', 2),
  ('graphic-design-ui-ux', 'UI/UX Interface Design & Figma', 'ui-ux-figma', 'Dark-mode product wireframes, typographic hierarchy, and interactive prototypes.', 'Palette', 'developing', 'Developing', 1),
  ('graphic-design-ui-ux', 'Brand Visual Identity', 'brand-visual-identity', 'Cohesive industrial color systems, badges, and digital product presentation.', 'PenTool', 'developing', 'Developing', 2),
  ('robotics-engineering', 'Robotics & Embedded Systems', 'robotics-embedded', 'Microcontroller fundamentals, sensor integration, and automation concepts.', 'Cpu', 'exploring', 'Exploring', 1),
  ('robotics-engineering', 'Smart City & Mechanical Concepts', 'smart-city-mechanical', 'Resilient urban defense planning and automated physical mechanisms.', 'ShieldCheck', 'interest', 'Engineering Interest', 2),
  ('android-development', 'Android App Architecture & UI', 'android-app-ui', 'Mobile user journeys, Kotlin/Java exploration, and APK/AAB release workflows.', 'Smartphone', 'learning', 'Learning', 1),
  ('programming-languages', 'C / C++ / Python / TypeScript', 'core-programming-languages', 'Structured logic, algorithms, web software, and hardware-oriented programming.', 'Terminal', 'developing', 'Developing', 1),
  ('space-engineering-interests', 'Rocketry, Propulsion & CubeSat Concepts', 'space-rocketry-cubesat', 'Self-directed study of orbital systems, mission telemetry dashboards, and aerospace hardware.', 'Rocket', 'interest', 'Engineering Interest', 1)
) AS s(cat_slug, name, slug, description, icon, learning_status, skill_level_note, display_order)
JOIN public.skill_categories c ON c.slug = s.cat_slug
ON CONFLICT (slug) DO NOTHING;

-- Seed Development Sections
INSERT INTO public.development_sections (section_key, title, subtitle, description, technologies, workflow_steps, icon, display_order, is_published)
VALUES
  (
    'workflow',
    'DISCOVER → PLAN → DESIGN → DEVELOP → TEST → DEPLOY → MAINTAIN',
    'Structured End-to-End Lifecycle',
    'Every NITROX build follows an auditable 7-stage engineering pipeline from initial requirements and threat modeling through testing, release packaging, and continuous maintenance.',
    '["Requirement Scoping", "Data Modeling", "UI Prototyping", "CI/CD Pipelines"]'::jsonb,
    '["DISCOVER", "PLAN", "DESIGN", "DEVELOP", "TEST", "DEPLOY", "MAINTAIN"]'::jsonb,
    'Workflow',
    1,
    true
  ),
  (
    'philosophy',
    'Engineering Philosophy',
    'Clarity, Security, and Real Utility',
    'We build software around clean database boundaries, explicit input validation, predictable user workflows, and zero fabricated visual clutter.',
    '["PostgreSQL RLS", "Strict TypeScript", "Modular Components", "Automated Checks"]'::jsonb,
    '[]'::jsonb,
    'Compass',
    2,
    true
  ),
  (
    'stack',
    'Core Technology Stack',
    'Categorized Modern Engineering Tools',
    'From responsive frontend architectures and Supabase PostgreSQL backends to mobile release pipelines and 3D creative tooling.',
    '["React / TypeScript / Tailwind CSS", "Supabase / PostgreSQL / RLS", "Motion / Lucide UI", "Kotlin / Android APK & AAB", "Python / AI Workflows", "Unreal Engine / Blender"]'::jsonb,
    '[]'::jsonb,
    'Layers',
    3,
    true
  ),
  (
    'qa_security',
    'Testing, QA & Security Mindset',
    'Built-In Safeguards Before Release',
    'Unit-tested validation rules, server-verified role checks, private file buckets with signed links, and responsive browser testing ensure dependable delivery.',
    '["Unit Testing (node:test)", "Row-Level Security", "Signed Private Storage", "Cross-Viewport QA"]'::jsonb,
    '[]'::jsonb,
    'ShieldCheck',
    4,
    true
  )
ON CONFLICT (section_key) DO NOTHING;

-- Seed Honest Known Projects (Strictly truthful statuses)
INSERT INTO public.projects (
  category_id, name, slug, description, challenges, solutions, technologies, project_status, version, is_featured, is_published, display_order
)
SELECT c.id, p.name, p.slug, p.description, p.challenges, p.solutions, p.technologies::jsonb, p.project_status, p.version, true, true, p.display_order
FROM (VALUES
  (
    'web-applications',
    'VYRO Sports',
    'vyro-sports',
    'A sports and streaming platform concept engineered to deliver live fixtures, athlete analytics, and unified spectator dashboards.',
    'Structuring low-latency sports telemetry views and flexible content layouts while staying responsive on mobile devices.',
    'Modular React interface with real-time state architecture, adaptive schedule cards, and clean category navigation.',
    '["React", "TypeScript", "Tailwind CSS", "Supabase"]'::text,
    'in_progress',
    '0.9.0-dev',
    1
  ),
  (
    'ui-ux-design',
    'FormulaX Pro',
    'formulax-pro',
    'A motorsport-inspired website, brand identity, and product experience built around the signature Honey Gold (#FEC40B) and Deep Navy (#04123F) palette.',
    'Balancing high-contrast racing visual heritage with legible technical telemetry sections and crisp typography.',
    'Custom motorsport UI system pairing #FEC40B accent callouts over #04123F surfaces with modular section architecture.',
    '["React", "UI/UX System", "Tailwind CSS", "Brand Identity"]'::text,
    'in_progress',
    '0.8.5-dev',
    2
  ),
  (
    'engineering',
    'CZ Disaster Defense City',
    'cz-disaster-defense-city',
    'A smart disaster defense city concept exploring resilient urban infrastructure, sensor alert routing, and civil protection engineering.',
    'Coordinating multi-zone flood, seismic, and emergency response zones into an understandable systems architecture.',
    'Structured zone-monitoring model with layered civil infrastructure planning and emergency telemetry flow.',
    '["Smart City Systems", "Engineering Modeling", "Telemetry UI", "Simulation Concept"]'::text,
    'concept',
    '0.4.0-concept',
    3
  ),
  (
    '3d-modeling-visualization',
    'Personal Developer Portfolio',
    'personal-developer-portfolio',
    'An interactive creative engineering portfolio exploring spatial storytelling, 3D motion, and showcase presentation.',
    'Maintaining smooth visual polish and clear navigation across varying hardware profiles.',
    'Focused scene staging, clean typographic overlays, and asset optimization workflows.',
    '["React", "TypeScript", "Interactive UI", "3D Modeling"]'::text,
    'model_development',
    '0.5.0-wip',
    4
  ),
  (
    'web-applications',
    'NITROX Technology',
    'nitrox-technology',
    'Official full-stack technology agency website, skills showcase, demo concept gallery, and private Supabase-backed Studio CMS.',
    'Delivering an industrial-grade public experience alongside an extensible role-protected CMS and digital asset vault.',
    'Full-stack React, TypeScript, Tailwind CSS, Motion, and Supabase PostgreSQL architecture with RLS and 6 storage buckets.',
    '["React", "TypeScript", "Tailwind CSS", "Supabase", "PostgreSQL RLS"]'::text,
    'current',
    '1.0.0',
    5
  )
) AS p(cat_slug, name, slug, description, challenges, solutions, technologies, project_status, version, display_order)
JOIN public.project_categories c ON c.slug = p.cat_slug
ON CONFLICT (slug) DO NOTHING;

-- Seed 8 Demo Showcase Projects (Explicitly labeled DEMO)
INSERT INTO public.demo_projects (
  title, slug, category_name, badge_label, short_description, overview, technologies, source_notes, is_published, display_order
)
VALUES
  (
    'NITROX Corporate Website Demo',
    'demo-nitrox-corporate',
    'Corporate Website',
    'DEMO',
    'Interactive dark-mode enterprise website showcase highlighting service catalogs and agency storytelling.',
    'Demonstration concept illustrating how NITROX designs high-contrast industrial agency homepages with clear navigation and conversion paths.',
    '["React", "TypeScript", "Tailwind CSS", "Motion"]'::jsonb,
    'Concept showcase — not a third-party client contract.',
    true,
    1
  ),
  (
    'AI Assistant Dashboard Demo',
    'demo-ai-assistant-dashboard',
    'AI / Machine Learning',
    'DEMO',
    'Concept workspace for structured prompt workflows, knowledge indexing, and automation run logs.',
    'Demonstration interface showing multi-pane prompt inspection, model workflow status, and clean tabular audit views.',
    '["TypeScript", "AI Tooling UI", "Tailwind CSS", "PostgreSQL"]'::jsonb,
    'Interactive UI demonstration sample.',
    true,
    2
  ),
  (
    'E-Commerce Web Application Demo',
    'demo-ecommerce-web-app',
    'Web Application',
    'DEMO',
    'Full-featured storefront and inventory order management showcase layout.',
    'Demonstration architecture illustrating product filtering, cart state management, and administrative inventory workflows.',
    '["React", "Next.js", "Stripe Architecture", "Supabase"]'::jsonb,
    'Concept commerce blueprint for client scoping.',
    true,
    3
  ),
  (
    'Android Application UI Demo',
    'demo-android-app-ui',
    'Android Mobile',
    'DEMO',
    'Mobile companion interface concept paired with signed APK/AAB release distribution metadata.',
    'Demonstration layout exploring mobile-first gesture navigation, offline sync states, and release packaging structure.',
    '["Kotlin", "Android UI", "REST API", "APK/AAB Pipeline"]'::jsonb,
    'Mobile UX concept demonstration.',
    true,
    4
  ),
  (
    'Sports Streaming Dashboard Demo',
    'demo-sports-streaming-dashboard',
    'Sports & Media',
    'DEMO',
    'Live match tracker, schedule matrix, and high-energy spectator analytics interface concept.',
    'Interactive demonstration exploring live fixture filtering, score timelines, and motorsport/sports branding.',
    '["React", "TypeScript", "Real-Time UI", "Tailwind CSS"]'::jsonb,
    'Companion concept inspired by sports platform engineering.',
    true,
    5
  ),
  (
    'Smart City Engineering Dashboard Demo',
    'demo-smart-city-dashboard',
    'Engineering & IoT',
    'DEMO',
    'Urban infrastructure defense concept visualizing flood barriers, power grids, and alert zones.',
    'Engineering UI demonstration modeling disaster resilience sectors, sensor thresholds, and municipal coordination panels.',
    '["Systems Architecture", "SVG Diagrams", "Telemetry UI", "TypeScript"]'::jsonb,
    'Conceptual disaster defense interface showcase.',
    true,
    6
  ),
  (
    'Space Mission Control Dashboard Demo',
    'demo-space-mission-control',
    'Space Engineering',
    'DEMO',
    'Orbital CubeSat and propulsion telemetry interface built from aerospace engineering curiosity.',
    'Concept mission monitor displaying trajectory phases, payload power budgets, and downlink status panels.',
    '["Aerospace UI", "Tabular Telemetry", "SVG Visuals", "TypeScript"]'::jsonb,
    'Concept aerospace dashboard inspired by space engineering interests.',
    true,
    7
  ),
  (
    '3D Architecture Visualization Demo',
    'demo-3d-architecture-interface',
    '3D Modeling & Design',
    'DEMO',
    'Interactive 3D concept visualization overlay and spatial inspection panel.',
    'Clean non-intrusive visualization showcase tailored for 3D architectural and engineering concepts.',
    '["3D Modeling", "UI/UX Design", "Motion Design"]'::jsonb,
    '3D visualization concept demo.',
    true,
    8
  )
ON CONFLICT (slug) DO NOTHING;

-- 8. Quick Verification Queries (run to inspect seeded rows)
-- SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name;
-- SELECT count(*) AS skill_categories FROM public.skill_categories;
-- SELECT count(*) AS skills FROM public.skills;
-- SELECT count(*) AS projects FROM public.projects;
-- SELECT count(*) AS demo_projects FROM public.demo_projects;
