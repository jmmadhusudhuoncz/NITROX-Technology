-- =====================================================================
-- NITROX Technologies — 007 Ambient Video Animations & Admin Manager
-- Non-destructive migration adding public.site_video_animations,
-- RLS policies, site-videos storage bucket, and approved section seeds.
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.site_video_animations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  section TEXT NOT NULL CHECK (
    section IN (
      'home',
      'about',
      'services',
      'development',
      'projects',
      'skills',
      'certificates',
      'experience',
      'contact',
      'footer'
    )
  ),
  video_url TEXT NOT NULL,
  mobile_video_url TEXT,
  poster_url TEXT,
  fallback_image_url TEXT,
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  autoplay BOOLEAN NOT NULL DEFAULT TRUE,
  muted BOOLEAN NOT NULL DEFAULT TRUE,
  loop BOOLEAN NOT NULL DEFAULT TRUE,
  plays_inline BOOLEAN NOT NULL DEFAULT TRUE,
  overlay_intensity INTEGER NOT NULL DEFAULT 62 CHECK (overlay_intensity >= 0 AND overlay_intensity <= 95),
  overlay_tint TEXT NOT NULL DEFAULT 'emerald-dark' CHECK (
    overlay_tint IN ('dark', 'emerald-dark', 'radial-dark', 'left-scrim')
  ),
  object_position TEXT NOT NULL DEFAULT 'center',
  animation_style TEXT,
  visual_theme TEXT,
  duration_seconds NUMERIC(6, 2),
  display_order INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_site_video_animations_section_enabled
  ON public.site_video_animations (section, is_enabled, display_order);

-- Keep updated_at current automatically
CREATE OR REPLACE FUNCTION public.set_site_video_animations_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_site_video_animations_updated_at ON public.site_video_animations;
CREATE TRIGGER trg_site_video_animations_updated_at
  BEFORE UPDATE ON public.site_video_animations
  FOR EACH ROW
  EXECUTE FUNCTION public.set_site_video_animations_updated_at();

-- Enable Row Level Security
ALTER TABLE public.site_video_animations ENABLE ROW LEVEL SECURITY;

-- Public read access for enabled video animations
DROP POLICY IF EXISTS "Public read enabled site video animations" ON public.site_video_animations;
CREATE POLICY "Public read enabled site video animations"
  ON public.site_video_animations
  FOR SELECT
  USING (is_enabled = TRUE);

-- Admin full read/write access (matches existing NITROX user_roles admin helper)
DROP POLICY IF EXISTS "Admins manage site video animations" ON public.site_video_animations;
CREATE POLICY "Admins manage site video animations"
  ON public.site_video_animations
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.role IN ('admin', 'super_admin', 'editor')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.role IN ('admin', 'super_admin', 'editor')
    )
  );

-- Storage bucket for uploaded ambient videos & poster images
INSERT INTO storage.buckets (id, name, public)
VALUES ('site-videos', 'site-videos', TRUE)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public view site videos bucket" ON storage.objects;
CREATE POLICY "Public view site videos bucket"
  ON storage.objects
  FOR SELECT
  USING (bucket_id = 'site-videos');

DROP POLICY IF EXISTS "Admins upload site videos bucket" ON storage.objects;
CREATE POLICY "Admins upload site videos bucket"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'site-videos'
    AND EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.role IN ('admin', 'super_admin', 'editor')
    )
  );

DROP POLICY IF EXISTS "Admins update site videos bucket" ON storage.objects;
CREATE POLICY "Admins update site videos bucket"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'site-videos'
    AND EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.role IN ('admin', 'super_admin', 'editor')
    )
  );

DROP POLICY IF EXISTS "Admins delete site videos bucket" ON storage.objects;
CREATE POLICY "Admins delete site videos bucket"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'site-videos'
    AND EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.role IN ('admin', 'super_admin', 'editor')
    )
  );

-- Seed the 5 approved NITROX Technologies section placements (only if table is empty)
INSERT INTO public.site_video_animations (
  title,
  section,
  video_url,
  mobile_video_url,
  poster_url,
  fallback_image_url,
  is_enabled,
  autoplay,
  muted,
  loop,
  plays_inline,
  overlay_intensity,
  overlay_tint,
  object_position,
  animation_style,
  visual_theme,
  duration_seconds,
  display_order
)
SELECT * FROM (
  VALUES
    (
      'Spline 3D Chromatic Split-Prism',
      'home',
      '/assets/aistudio/Spline_-_3D_Design_tool_in_the_browser_with_real-time_collaboration___3d_shapes_animation__Spline_logo__3d_transition_MP4__3fce019b.mp4',
      NULL,
      '/assets/video-posters/poster-home-prism.jpg',
      '/assets/video-posters/poster-home-prism.jpg',
      TRUE, TRUE, TRUE, TRUE, TRUE,
      62, 'emerald-dark', 'center',
      '3D Geometric Prism Rotation',
      'Pure black void with electric NITROX green metallic reflections',
      15.0, 1
    ),
    (
      '3D Hovering AI / Robotics Mascot',
      'services',
      '/assets/aistudio/3D_Mascot_for_Landing_Page_MP4__8fb60c9a.mp4',
      NULL,
      '/assets/video-posters/poster-services-mascot.jpg',
      '/assets/video-posters/poster-services-mascot.jpg',
      TRUE, TRUE, TRUE, TRUE, TRUE,
      65, 'left-scrim', 'center right',
      '3D Character Idle Float',
      'Dark emerald studio with glowing hexagonal shield',
      8.0, 2
    ),
    (
      '3D Refractive Glass Code Cube',
      'development',
      '/assets/aistudio/___________________________________________________________________________MP4__350e0f8a.mp4',
      NULL,
      '/assets/video-posters/poster-development-code.jpg',
      '/assets/video-posters/poster-development-code.jpg',
      TRUE, TRUE, TRUE, TRUE, TRUE,
      65, 'radial-dark', 'center right',
      '3D Glass Object Rotation',
      'Dark obsidian studio with glowing </> code prism',
      6.7, 3
    ),
    (
      'Fluid Dark Refractive Glass Wave',
      'contact',
      '/assets/aistudio/Sfondo_grafico___Foto_di_sfondo__Sfondi_MP4__2711107b.mp4',
      NULL,
      '/assets/video-posters/poster-contact-fluid.jpg',
      '/assets/video-posters/poster-contact-fluid.jpg',
      TRUE, TRUE, TRUE, TRUE, TRUE,
      55, 'emerald-dark', 'center',
      'Slow Fluid Ping-Pong Wave',
      'Ultra-clean obsidian liquid glass surface',
      30.0, 4
    ),
    (
      'Floating Faceted Ruby Crystal',
      'about',
      '/assets/aistudio/Brilliant_Red_Diamond_Wall_Art__Video____Magic_overlay__Red_gem_aesthetic__Red_animated_wallpaper_MP4__de9992ab.mp4',
      NULL,
      '/assets/video-posters/poster-certificates-crystal.jpg',
      '/assets/video-posters/poster-certificates-crystal.jpg',
      TRUE, TRUE, TRUE, TRUE, TRUE,
      56, 'radial-dark', 'center',
      'Slow 3D Crystal Shimmer',
      'Subtle dark-glass obsidian backdrop with floating crimson crystal',
      15.4, 5
    )
) AS seed_rows (
  title, section, video_url, mobile_video_url, poster_url, fallback_image_url,
  is_enabled, autoplay, muted, loop, plays_inline,
  overlay_intensity, overlay_tint, object_position,
  animation_style, visual_theme, duration_seconds, display_order
)
WHERE NOT EXISTS (SELECT 1 FROM public.site_video_animations LIMIT 1);
