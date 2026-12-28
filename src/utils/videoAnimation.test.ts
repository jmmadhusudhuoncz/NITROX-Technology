import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BASELINE_VIDEO_ANIMATIONS,
  buildOverlayBackground,
  getActiveSectionVideo,
  normalizeOverlayIntensity,
  normalizeVideoAnimationRow,
  resolveFallbackImage,
  resolveVideoSource,
  sanitizeVideoPosition,
  sanitizeVideoUrl,
  shouldPlayAmbientVideo,
  shouldRenderAmbientVideo,
} from './videoAnimation';

test('baseline video animations array is empty so zero unrequested demo videos render by default', () => {
  assert.equal(BASELINE_VIDEO_ANIMATIONS.length, 0);
  assert.equal(getActiveSectionVideo(BASELINE_VIDEO_ANIMATIONS, 'home'), null);
  assert.equal(getActiveSectionVideo(BASELINE_VIDEO_ANIMATIONS, 'about'), null);
  assert.equal(getActiveSectionVideo(BASELINE_VIDEO_ANIMATIONS, 'services'), null);
  assert.equal(getActiveSectionVideo(BASELINE_VIDEO_ANIMATIONS, 'development'), null);
  assert.equal(getActiveSectionVideo(BASELINE_VIDEO_ANIMATIONS, 'contact'), null);
  assert.equal(getActiveSectionVideo(BASELINE_VIDEO_ANIMATIONS, 'projects'), null);
  assert.equal(getActiveSectionVideo(BASELINE_VIDEO_ANIMATIONS, 'skills'), null);
  assert.equal(getActiveSectionVideo(BASELINE_VIDEO_ANIMATIONS, 'certificates'), null);
  assert.equal(getActiveSectionVideo(BASELINE_VIDEO_ANIMATIONS, 'experience'), null);
  assert.equal(getActiveSectionVideo(BASELINE_VIDEO_ANIMATIONS, 'footer'), null);
});

test('getActiveSectionVideo ignores disabled entries and picks lowest display_order', () => {
  const sample = normalizeVideoAnimationRow({
    id: 'v-sample',
    title: 'Admin Uploaded Hero Reel',
    section: 'home',
    video_url: 'https://cdn.example.com/videos/hero.mp4',
  });
  const list = [
    { ...sample, id: 'v-disabled', is_enabled: false, display_order: 0 },
    { ...sample, id: 'v-second', is_enabled: true, display_order: 5 },
    { ...sample, id: 'v-first', is_enabled: true, display_order: 2 },
  ];
  const active = getActiveSectionVideo(list, 'home');
  assert.equal(active?.id, 'v-first');
});

test('sanitizeVideoUrl permits relative /assets, https URLs, and website-media storage keys while blocking unsafe protocols', () => {
  assert.equal(sanitizeVideoUrl('/assets/aistudio/demo.mp4'), '/assets/aistudio/demo.mp4');
  assert.equal(
    sanitizeVideoUrl('https://cdn.example.com/videos/hero.mp4'),
    'https://cdn.example.com/videos/hero.mp4'
  );
  assert.equal(
    sanitizeVideoUrl(
      'https://yoazcgwmbxsswtsyuhug.supabase.co/storage/v1/object/public/site-videos/videos/hero.mp4'
    ),
    'https://yoazcgwmbxsswtsyuhug.supabase.co/storage/v1/object/public/website-media/videos/hero.mp4'
  );
  assert.equal(
    sanitizeVideoUrl('videos/173000_clip.mp4'),
    'https://yoazcgwmbxsswtsyuhug.supabase.co/storage/v1/object/public/website-media/videos/173000_clip.mp4'
  );
  assert.equal(sanitizeVideoUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeVideoUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(sanitizeVideoUrl('//evil.example.com/video.mp4'), null);
  assert.equal(sanitizeVideoUrl('http://insecure.example.com/video.mp4'), null);
  assert.equal(sanitizeVideoUrl('   '), null);
});

test('resolveVideoSource selects mobile source below 768px and falls back to desktop otherwise', () => {
  const item = {
    video_url: '/assets/aistudio/desktop.mp4',
    mobile_video_url: '/assets/aistudio/mobile.mp4',
  };
  assert.equal(resolveVideoSource(item, 390), '/assets/aistudio/mobile.mp4');
  assert.equal(resolveVideoSource(item, 767), '/assets/aistudio/mobile.mp4');
  assert.equal(resolveVideoSource(item, 768), '/assets/aistudio/desktop.mp4');
  assert.equal(resolveVideoSource(item, 1440), '/assets/aistudio/desktop.mp4');

  const desktopOnly = { video_url: '/assets/aistudio/desktop.mp4', mobile_video_url: null };
  assert.equal(resolveVideoSource(desktopOnly, 390), '/assets/aistudio/desktop.mp4');
});

test('shouldRenderAmbientVideo and shouldPlayAmbientVideo respect reduced motion, saveData, global animations, and viewport', () => {
  const base = {
    isEnabled: true,
    autoplay: true,
    prefersReducedMotion: false,
    saveData: false,
    globalAnimationsEnabled: true,
    hasVideoError: false,
    isInViewport: true,
  };

  assert.equal(shouldRenderAmbientVideo(base), true);
  assert.equal(shouldPlayAmbientVideo(base), true);

  assert.equal(shouldRenderAmbientVideo({ ...base, prefersReducedMotion: true }), false);
  assert.equal(shouldRenderAmbientVideo({ ...base, saveData: true }), false);
  assert.equal(shouldRenderAmbientVideo({ ...base, globalAnimationsEnabled: false }), false);
  assert.equal(shouldRenderAmbientVideo({ ...base, hasVideoError: true }), false);
  assert.equal(shouldPlayAmbientVideo({ ...base, isInViewport: false }), false);
  assert.equal(shouldPlayAmbientVideo({ ...base, autoplay: false }), false);
});

test('overlay normalization, position sanitization, and gradient generation stay within safe bounds', () => {
  assert.equal(normalizeOverlayIntensity(-15), 0);
  assert.equal(normalizeOverlayIntensity(150), 95);
  assert.equal(normalizeOverlayIntensity(62.4), 62);
  assert.equal(sanitizeVideoPosition('center right'), 'center right');
  assert.equal(sanitizeVideoPosition('invalid-pos; color:red'), 'center');

  const scrim = buildOverlayBackground('left-scrim', 65);
  assert.ok(scrim.includes('linear-gradient'));
  assert.ok(scrim.includes('rgba('));

  const fallbackImg = resolveFallbackImage({
    poster_url: '/assets/video-posters/poster-home-prism.jpg',
    fallback_image_url: null,
  });
  assert.equal(fallbackImg, '/assets/video-posters/poster-home-prism.jpg');

  const normalized = normalizeVideoAnimationRow({
    id: 'row-1',
    title: 'Test Clip',
    section: 'services',
    video_url: '/assets/test.mp4',
    overlay_intensity: 120,
    overlay_tint: 'radial-dark',
    object_position: 'top',
  });
  assert.equal(normalized.overlay_intensity, 95);
  assert.equal(normalized.overlay_tint, 'radial-dark');
  assert.equal(normalized.object_position, 'top');
});
