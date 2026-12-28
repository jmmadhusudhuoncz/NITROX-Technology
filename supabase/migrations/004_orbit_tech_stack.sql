-- NITROX Technology — 3D Elliptical Orbiting Tech Stack Extensions
-- Migration: 004_orbit_tech_stack.sql
-- Execute AFTER 001_initial_schema.sql, 002_rls_and_storage.sql, and 003_skills_demos_development.sql

-- 1. Extend skill_categories with orbit metadata & interest separation flag
ALTER TABLE public.skill_categories
  ADD COLUMN IF NOT EXISTS orbit_ring_index INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS orbit_speed NUMERIC NOT NULL DEFAULT 1.0,
  ADD COLUMN IF NOT EXISTS orbit_tilt_deg NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS is_engineering_interest BOOLEAN NOT NULL DEFAULT false;

-- 2. Extend skills with custom icon URL, orbit ring assignment, angle offset, interest flag & honest status options
ALTER TABLE public.skills
  ADD COLUMN IF NOT EXISTS icon_url TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS orbit_ring INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS orbit_angle_offset NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS is_interest BOOLEAN NOT NULL DEFAULT false;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'skills_learning_status_check'
  ) THEN
    ALTER TABLE public.skills DROP CONSTRAINT skills_learning_status_check;
  END IF;
END $$;

ALTER TABLE public.skills
  ADD CONSTRAINT skills_learning_status_check
  CHECK (
    learning_status IN (
      'learning',
      'practicing',
      'building',
      'experienced',
      'developing',
      'exploring',
      'interest'
    )
  );

-- 3. Orbit Stack Settings Table (CMS-configurable Rings, Speed, Core Labels & Parallax)
CREATE TABLE IF NOT EXISTS public.orbit_stack_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  section_eyebrow TEXT NOT NULL DEFAULT 'INTERACTIVE TECH CONSTELLATION',
  section_title TEXT NOT NULL DEFAULT 'Capabilities & Technology Orbit',
  section_subtitle TEXT NOT NULL DEFAULT 'Explore active programming, web, backend, mobile, AI, and design capabilities alongside dedicated hardware and aerospace engineering interests.',
  core_label TEXT NOT NULL DEFAULT 'NITROX',
  core_sublabel TEXT NOT NULL DEFAULT 'TECH CORE',
  global_speed NUMERIC NOT NULL DEFAULT 1.0,
  is_animation_enabled BOOLEAN NOT NULL DEFAULT true,
  enable_parallax BOOLEAN NOT NULL DEFAULT true,
  ring_configs JSONB NOT NULL DEFAULT '[
    {"ring":1,"label":"Programming & Core Stack","rx":138,"ry":82,"tiltDeg":-15,"speed":1.15,"direction":1,"visible":true},
    {"ring":2,"label":"Frontend & AI Tooling","rx":196,"ry":122,"tiltDeg":13,"speed":0.85,"direction":-1,"visible":true},
    {"ring":3,"label":"Backend, Cloud & 3D Design","rx":254,"ry":162,"tiltDeg":-9,"speed":0.62,"direction":1,"visible":true},
    {"ring":4,"label":"Android & Engineering Interests","rx":308,"ry":200,"tiltDeg":15,"speed":0.45,"direction":-1,"visible":true}
  ]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

DROP TRIGGER IF EXISTS set_orbit_stack_settings_updated_at ON public.orbit_stack_settings;
CREATE TRIGGER set_orbit_stack_settings_updated_at
  BEFORE UPDATE ON public.orbit_stack_settings
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

ALTER TABLE public.orbit_stack_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read orbit stack settings" ON public.orbit_stack_settings;
CREATE POLICY "Public read orbit stack settings" ON public.orbit_stack_settings
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Admins manage orbit stack settings" ON public.orbit_stack_settings;
CREATE POLICY "Admins manage orbit stack settings" ON public.orbit_stack_settings
  FOR ALL TO authenticated USING (public.can_manage_cms()) WITH CHECK (public.can_manage_cms());

INSERT INTO public.orbit_stack_settings (
  section_eyebrow,
  section_title,
  section_subtitle,
  core_label,
  core_sublabel,
  global_speed,
  is_animation_enabled,
  enable_parallax
)
SELECT
  'INTERACTIVE TECH CONSTELLATION',
  'Capabilities & Technology Orbit',
  'Explore active programming, web, backend, mobile, AI, and design capabilities alongside dedicated hardware and aerospace engineering interests.',
  'NITROX',
  'TECH CORE',
  1.0,
  true,
  true
WHERE NOT EXISTS (SELECT 1 FROM public.orbit_stack_settings);

-- 4. Seed the 7 Requested Orbit Skill Categories
INSERT INTO public.skill_categories (
  name, slug, description, icon, orbit_ring_index, orbit_speed, orbit_tilt_deg, is_engineering_interest, display_order, is_published
)
VALUES
  ('Programming', 'programming', 'Core systems, scripting, and application programming languages.', 'Code2', 1, 1.15, -14, false, 1, true),
  ('Frontend', 'frontend', 'Component architectures, motion interfaces, and progressive web engineering.', 'Layout', 2, 0.85, 12, false, 2, true),
  ('Backend & Database', 'backend-database', 'Relational schemas, row-level security, auth, storage, and real-time APIs.', 'Database', 3, 0.62, -8, false, 3, true),
  ('AI & ML', 'ai-ml', 'Artificial intelligence fundamentals, machine learning workflows, and Python scripting.', 'Brain', 2, 0.85, 12, false, 4, true),
  ('3D & Design', '3d-design', '3D scene modeling, game UI systems, brand graphics, and product UX design.', 'Box', 3, 0.62, -8, false, 5, true),
  ('Android', 'android', 'Android application development, PWA packaging, mobile UI, and APK/AAB concepts.', 'Smartphone', 4, 0.45, 16, false, 6, true),
  ('Engineering Interests', 'engineering-interests', 'Independent study & engineering curiosity across robotics, embedded hardware, and aerospace.', 'Rocket', 4, 0.45, 16, true, 7, true)
ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  icon = EXCLUDED.icon,
  orbit_ring_index = EXCLUDED.orbit_ring_index,
  orbit_speed = EXCLUDED.orbit_speed,
  orbit_tilt_deg = EXCLUDED.orbit_tilt_deg,
  is_engineering_interest = EXCLUDED.is_engineering_interest,
  display_order = EXCLUDED.display_order,
  is_published = true;

-- 5. Seed All 37 Requested Technologies & Engineering Interests
WITH cat AS (
  SELECT id, slug FROM public.skill_categories
)
INSERT INTO public.skills (
  category_id, name, slug, description, icon, learning_status, skill_level_note, orbit_ring, is_interest, is_featured, is_published, display_order
)
VALUES
  -- 1. Programming (Ring 1)
  ((SELECT id FROM cat WHERE slug = 'programming'), 'HTML5', 'html5', 'Semantic document structure, accessible landmarks, and modern web standards.', 'Code2', 'building', 'Building Projects', 1, false, true, true, 1),
  ((SELECT id FROM cat WHERE slug = 'programming'), 'CSS3', 'css3', 'Responsive grid/flexbox layouts, custom properties, and hardware-accelerated motion.', 'Palette', 'building', 'Building Projects', 1, false, true, true, 2),
  ((SELECT id FROM cat WHERE slug = 'programming'), 'JavaScript', 'javascript', 'Modern ES2022+ browser and runtime scripting for interactive applications.', 'Terminal', 'building', 'Building Projects', 1, false, true, true, 3),
  ((SELECT id FROM cat WHERE slug = 'programming'), 'TypeScript', 'typescript', 'Strict static typing across full-stack React, API contracts, and domain models.', 'FileCode2', 'building', 'Building Projects', 1, false, true, true, 4),
  ((SELECT id FROM cat WHERE slug = 'programming'), 'Python', 'python', 'Automation scripts, algorithmic workflows, and technical tooling.', 'Terminal', 'practicing', 'Practicing', 1, false, true, true, 5),
  ((SELECT id FROM cat WHERE slug = 'programming'), 'C++', 'cpp', 'Systems programming fundamentals, memory awareness, and performance-critical logic.', 'Cpu', 'practicing', 'Practicing', 1, false, true, true, 6),
  ((SELECT id FROM cat WHERE slug = 'programming'), 'C#', 'csharp', 'Object-oriented language foundations and game/engine scripting concepts.', 'Code2', 'learning', 'Learning', 1, false, true, true, 7),
  ((SELECT id FROM cat WHERE slug = 'programming'), 'Java', 'java', 'Structured OOP architecture and Android/application language fundamentals.', 'Coffee', 'learning', 'Learning', 1, false, true, true, 8),
  ((SELECT id FROM cat WHERE slug = 'programming'), 'Node.js', 'nodejs', 'Server-side JavaScript/TypeScript execution, Express APIs, and CLI tooling.', 'Server', 'practicing', 'Practicing', 1, false, true, true, 9),

  -- 2. Frontend (Ring 2)
  ((SELECT id FROM cat WHERE slug = 'frontend'), 'React.js', 'reactjs', 'Modular UI engineering with hooks, state architecture, and accessible routing.', 'Layers', 'building', 'Building Projects', 2, false, true, true, 10),
  ((SELECT id FROM cat WHERE slug = 'frontend'), 'Vite', 'vite', 'Fast module bundling, environment config, and optimized SPA production builds.', 'Zap', 'building', 'Building Projects', 2, false, true, true, 11),
  ((SELECT id FROM cat WHERE slug = 'frontend'), 'Tailwind CSS', 'tailwind-css', 'Design-token-driven dark UI engineering and responsive utility composition.', 'Layout', 'building', 'Building Projects', 2, false, true, true, 12),
  ((SELECT id FROM cat WHERE slug = 'frontend'), 'Framer Motion', 'framer-motion', 'Spring choreography, reduced-motion accessibility, and interactive state transitions.', 'Sparkles', 'practicing', 'Practicing', 2, false, true, true, 13),
  ((SELECT id FROM cat WHERE slug = 'frontend'), 'Lucide React', 'lucide-react', 'Crisp consistent vector iconography for technical interfaces and controls.', 'Shapes', 'building', 'Building Projects', 2, false, true, true, 14),
  ((SELECT id FROM cat WHERE slug = 'frontend'), 'Responsive Design', 'responsive-design', 'Viewport-adaptive engineering from compact 360px Android screens to 4K monitors.', 'MonitorSmartphone', 'building', 'Building Projects', 2, false, true, true, 15),
  ((SELECT id FROM cat WHERE slug = 'frontend'), 'PWA', 'pwa', 'Installable web app manifests, service worker caching strategies, and offline UX.', 'Globe', 'practicing', 'Practicing', 2, false, true, true, 16),

  -- 3. Backend & Database (Ring 3)
  ((SELECT id FROM cat WHERE slug = 'backend-database'), 'Supabase', 'supabase', 'Full-stack PostgreSQL platform integrating Auth, Storage, and typed client queries.', 'Database', 'building', 'Building Projects', 3, false, true, true, 17),
  ((SELECT id FROM cat WHERE slug = 'backend-database'), 'PostgreSQL', 'postgresql', 'Normalized relational schema design, constraints, triggers, and indexed queries.', 'Database', 'practicing', 'Practicing', 3, false, true, true, 18),
  ((SELECT id FROM cat WHERE slug = 'backend-database'), 'Firebase', 'firebase', 'Cloud app services, authentication flows, and structured document sync concepts.', 'Flame', 'learning', 'Learning', 3, false, true, true, 19),
  ((SELECT id FROM cat WHERE slug = 'backend-database'), 'REST APIs', 'rest-apis', 'Clean HTTP resource endpoints, status validation, and server-side integration.', 'Workflow', 'building', 'Building Projects', 3, false, true, true, 20),
  ((SELECT id FROM cat WHERE slug = 'backend-database'), 'Authentication', 'authentication', 'Session management, role-based access control, and protected admin portals.', 'ShieldCheck', 'building', 'Building Projects', 3, false, true, true, 21),
  ((SELECT id FROM cat WHERE slug = 'backend-database'), 'Realtime Database', 'realtime-database', 'Event-driven live data synchronization patterns and state listeners.', 'Activity', 'practicing', 'Practicing', 3, false, true, true, 22),
  ((SELECT id FROM cat WHERE slug = 'backend-database'), 'Storage', 'storage', 'Public/private bucket separation, MIME validation, and signed URL downloads.', 'HardDrive', 'building', 'Building Projects', 3, false, true, true, 23),
  ((SELECT id FROM cat WHERE slug = 'backend-database'), 'RLS', 'rls', 'PostgreSQL Row-Level Security policies enforcing tenant and admin boundaries.', 'Lock', 'practicing', 'Practicing', 3, false, true, true, 24),

  -- 4. AI & ML (Ring 2)
  ((SELECT id FROM cat WHERE slug = 'ai-ml'), 'Artificial Intelligence', 'artificial-intelligence', 'Structured AI workflows, intelligent tooling integration, and prompt engineering.', 'Brain', 'learning', 'Learning', 2, false, true, true, 25),
  ((SELECT id FROM cat WHERE slug = 'ai-ml'), 'Machine Learning', 'machine-learning', 'Foundational ML concepts, data preparation, and model evaluation workflows.', 'Cpu', 'learning', 'Learning', 2, false, true, true, 26),
  ((SELECT id FROM cat WHERE slug = 'ai-ml'), 'Python (AI & ML)', 'python-ai-ml', 'Python notebooks, numerical pipelines, and AI API orchestration.', 'Terminal', 'practicing', 'Practicing', 2, false, true, true, 27),

  -- 5. 3D & Design (Ring 3)
  ((SELECT id FROM cat WHERE slug = '3d-design'), '3D Modeling', '3d-modeling', 'Spatial geometry staging, hard-surface concepts, and Blender asset foundations.', 'Box', 'learning', 'Learning', 3, false, true, true, 28),
  ((SELECT id FROM cat WHERE slug = '3d-design'), 'Motion Design', 'motion-design', '3D perspective transitions, orbital animations, and interactive visual feedback.', 'Sparkles', 'practicing', 'Practicing', 3, false, true, true, 29),
  ((SELECT id FROM cat WHERE slug = '3d-design'), 'Graphic Design', 'graphic-design', 'Brand emblems, typography hierarchy, and industrial dark-mode visual composition.', 'PenTool', 'building', 'Building Projects', 3, false, true, true, 30),
  ((SELECT id FROM cat WHERE slug = '3d-design'), 'UI/UX Design', 'ui-ux-design', 'Wireframing, design tokens, accessible navigation flows, and interactive prototypes.', 'Figma', 'building', 'Building Projects', 3, false, true, true, 31),

  -- 6. Android (Ring 4)
  ((SELECT id FROM cat WHERE slug = 'android'), 'Android Development', 'android-development-item', 'Mobile screen architecture, lifecycle concepts, and native Android exploration.', 'Smartphone', 'learning', 'Learning', 4, false, true, true, 32),
  ((SELECT id FROM cat WHERE slug = 'android'), 'PWA Development', 'pwa-development', 'Installable cross-device mobile experiences engineered via web standards.', 'TabletSmartphone', 'practicing', 'Practicing', 4, false, true, true, 33),
  ((SELECT id FROM cat WHERE slug = 'android'), 'App UI Design', 'app-ui-design', 'Touch-ergonomic layouts, mobile cards, and responsive viewport ergonomics.', 'Layers', 'practicing', 'Practicing', 4, false, true, true, 34),
  ((SELECT id FROM cat WHERE slug = 'android'), 'APK/AAB concepts', 'apk-aab-concepts', 'Android release versioning, build artifacts, and distribution pipeline concepts.', 'Package', 'learning', 'Learning', 4, false, true, true, 35),

  -- 7. Engineering Interests (Ring 4, marked explicitly as Engineering Interest)
  ((SELECT id FROM cat WHERE slug = 'engineering-interests'), 'Robotics Code', 'robotics-code', 'Exploration of autonomous motion logic, actuator control loops, and sensor telemetry.', 'Bot', 'interest', 'Engineering Interest', 4, true, true, true, 36),
  ((SELECT id FROM cat WHERE slug = 'engineering-interests'), 'Embedded Systems', 'embedded-systems', 'Curiosity in microcontroller firmware, real-time constraints, and hardware interfaces.', 'CircuitBoard', 'interest', 'Engineering Interest', 4, true, true, true, 37),
  ((SELECT id FROM cat WHERE slug = 'engineering-interests'), 'Satellite Systems', 'satellite-systems', 'Self-directed interest in CubeSat subsystems, telemetry links, and ground dashboards.', 'Satellite', 'interest', 'Engineering Interest', 4, true, true, true, 38),
  ((SELECT id FROM cat WHERE slug = 'engineering-interests'), 'Avionics', 'avionics', 'Engineering study of flight instrumentation, sensor fusion, and telemetry displays.', 'Compass', 'interest', 'Engineering Interest', 4, true, true, true, 39),
  ((SELECT id FROM cat WHERE slug = 'engineering-interests'), 'Orbital Mechanics', 'orbital-mechanics', 'Conceptual exploration of elliptical trajectories, Keplerian motion, and delta-v.', 'Orbit', 'interest', 'Engineering Interest', 4, true, true, true, 40),
  ((SELECT id FROM cat WHERE slug = 'engineering-interests'), 'Spacecraft Concepts', 'spacecraft-concepts', 'Long-term engineering interest in launch vehicles, habitat defense, and space systems.', 'Rocket', 'interest', 'Engineering Interest', 4, true, true, true, 41)
ON CONFLICT (slug) DO UPDATE SET
  category_id = EXCLUDED.category_id,
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  icon = EXCLUDED.icon,
  learning_status = EXCLUDED.learning_status,
  skill_level_note = EXCLUDED.skill_level_note,
  orbit_ring = EXCLUDED.orbit_ring,
  is_interest = EXCLUDED.is_interest,
  is_published = true,
  display_order = EXCLUDED.display_order;
