-- ============================================================================
-- NITROX TECHNOLOGIES — NON-DESTRUCTIVE FULL CMS, CONTACT & TECH ICON UPGRADE
-- Migration: 006_complete_cms_and_contacts.sql
-- Safe to run multiple times (idempotent). Preserves all existing data.
-- ============================================================================

-- 1. Upgrade site_settings with full CMS configurability (Contacts, Theme, Legal, Steps, Hero Media)
ALTER TABLE public.site_settings
  ADD COLUMN IF NOT EXISTS contact_display_name TEXT DEFAULT 'Mr Madhu Sudhuon Burman',
  ADD COLUMN IF NOT EXISTS hero_image_url TEXT,
  ADD COLUMN IF NOT EXISTS founder_image_url TEXT,
  ADD COLUMN IF NOT EXISTS whatsapp_url TEXT DEFAULT 'https://wa.me/8801866075871',
  ADD COLUMN IF NOT EXISTS contact_channels JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS contact_form_settings JSONB DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS theme_settings JSONB DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS development_steps JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS privacy_policy_content TEXT,
  ADD COLUMN IF NOT EXISTS terms_conditions_content TEXT;

-- 2. Upgrade skills with Technology Icon Manager & Honest Learning Status fields
ALTER TABLE public.skills
  ADD COLUMN IF NOT EXISTS icon_provider TEXT DEFAULT 'simple-icons',
  ADD COLUMN IF NOT EXISTS icon_key TEXT,
  ADD COLUMN IF NOT EXISTS custom_icon_url TEXT,
  ADD COLUMN IF NOT EXISTS custom_svg TEXT,
  ADD COLUMN IF NOT EXISTS icon_size INTEGER DEFAULT 20,
  ADD COLUMN IF NOT EXISTS learning_status TEXT DEFAULT 'Practicing';

-- 3. Dedicated contact_channels table (mirrors site_settings.contact_channels for relational queries)
CREATE TABLE IF NOT EXISTS public.contact_channels (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  platform TEXT NOT NULL,
  label TEXT NOT NULL,
  value TEXT NOT NULL,
  url TEXT NOT NULL,
  username TEXT,
  icon_key TEXT NOT NULL DEFAULT 'globe',
  channel_type TEXT NOT NULL DEFAULT 'social' CHECK (channel_type IN ('direct', 'social')),
  display_order INTEGER NOT NULL DEFAULT 1,
  is_enabled BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.contact_channels ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read enabled contact_channels" ON public.contact_channels;
CREATE POLICY "Public read enabled contact_channels"
  ON public.contact_channels
  FOR SELECT
  USING (is_enabled = true OR public.is_nitrox_admin());

DROP POLICY IF EXISTS "Admin manage contact_channels" ON public.contact_channels;
CREATE POLICY "Admin manage contact_channels"
  ON public.contact_channels
  FOR ALL
  USING (public.is_nitrox_admin())
  WITH CHECK (public.is_nitrox_admin());

-- 4. Update existing site_settings row with official personal contact information if still placeholder
UPDATE public.site_settings
SET
  contact_display_name = COALESCE(NULLIF(contact_display_name, ''), 'Mr Madhu Sudhuon Burman'),
  contact_email = CASE WHEN contact_email IS NULL OR contact_email = 'contact@nitrox.tech' THEN 'jmmadhusudhuoncz@gmail.com' ELSE contact_email END,
  contact_phone = CASE WHEN contact_phone IS NULL OR contact_phone LIKE '%1700-000000%' THEN '+8801866075871' ELSE contact_phone END,
  whatsapp_number = CASE WHEN whatsapp_number IS NULL OR whatsapp_number LIKE '%1700000000%' THEN '+8801866075871' ELSE whatsapp_number END,
  whatsapp_url = COALESCE(NULLIF(whatsapp_url, ''), 'https://wa.me/8801866075871'),
  social_links = jsonb_build_object(
    'facebook', 'https://www.facebook.com/share/1J5C83bF3j/',
    'github', 'https://github.com/jmmadhusudhuoncz',
    'github_username', 'jmmadhusudhuoncz',
    'x', 'https://x.com/jmmadhusudhuonc',
    'x_username', '@jmmadhusudhuonc'
  )
WHERE id IS NOT NULL;

-- 5. Seed the 9 official skill categories cleanly (idempotent by slug)
INSERT INTO public.skill_categories (name, slug, description, icon, display_order, is_published)
VALUES
  ('Programming Languages', 'programming-languages', 'Core systems, web, scripting, and object-oriented programming languages.', 'Code2', 1, true),
  ('Frontend Development', 'frontend-development', 'Modern reactive web UI engineering, responsive layouts, styling, and motion.', 'Layout', 2, true),
  ('Backend & Database', 'backend-database', 'Cloud PostgreSQL databases, authentication, REST APIs, and Row-Level Security.', 'Database', 3, true),
  ('AI & Machine Learning', 'ai-machine-learning', 'Artificial intelligence exploration, machine learning concepts, and Python workflows.', 'BrainCircuit', 4, true),
  ('Android & Application Development', 'android-application-development', 'Android application development, APK/AAB packaging, Mobile UI, and installable PWAs.', 'Smartphone', 5, true),
  ('UI/UX & Graphic Design', 'ui-ux-graphic-design', 'Figma wireframing, interface design systems, graphic design, and motion design.', 'Palette', 6, true),
  ('3D Modeling', '3d-modeling', 'Hard-surface 3D modeling, spatial visualization, and futuristic concept assets.', 'Box', 7, true),
  ('Robotics & Electronics', 'robotics-electronics', 'Robotics systems, electronics fundamentals, and embedded systems programming.', 'Cpu', 8, true),
  ('Space Engineering', 'space-engineering', 'Satellite systems, spacecraft concepts, avionics, and orbital mechanics exploration.', 'Rocket', 9, true)
ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  display_order = EXCLUDED.display_order;

-- 6. Create technology-icons storage bucket for custom uploaded SVG/PNG icons
INSERT INTO storage.buckets (id, name, public)
VALUES ('technology-icons', 'technology-icons', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public read technology-icons" ON storage.objects;
CREATE POLICY "Public read technology-icons"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'technology-icons');

DROP POLICY IF EXISTS "Admin upload technology-icons" ON storage.objects;
CREATE POLICY "Admin upload technology-icons"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'technology-icons' AND public.is_nitrox_admin());

DROP POLICY IF EXISTS "Admin update technology-icons" ON storage.objects;
CREATE POLICY "Admin update technology-icons"
  ON storage.objects FOR UPDATE
  USING (bucket_id = 'technology-icons' AND public.is_nitrox_admin());

DROP POLICY IF EXISTS "Admin delete technology-icons" ON storage.objects;
CREATE POLICY "Admin delete technology-icons"
  ON storage.objects FOR DELETE
  USING (bucket_id = 'technology-icons' AND public.is_nitrox_admin());
