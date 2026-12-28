import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildResponsiveImagePlan,
  resolveOptimizedVideoSources,
  markSupabaseImageTransformUnsupported,
  __resetSupabaseTransformFlagForTests,
  shouldAutoOptimizeImageUpload,
} from './mediaOptimization';
import {
  shouldLoadVideoSource,
  shouldAutoplayVideo,
  activateExclusiveVideo,
  notifyVideoPaused,
  getActiveVideoId,
  __resetVideoCoordinatorForTests,
} from './videoPlaybackCoordinator';

test('local manifest retains official NITROX logo variants and strips removed demo assets cleanly', () => {
  const logoPlan = buildResponsiveImagePlan('/assets/nitrox-logo-official.png', {
    sizes: '260px',
  });
  assert.equal(logoPlan.isLocalOptimized, true);
  assert.ok(logoPlan.avifSrcSet?.includes('/assets/optimized/nitrox-logo-official'));
  assert.ok(logoPlan.webpSrcSet?.includes('/assets/optimized/nitrox-logo-official'));
  assert.equal(logoPlan.originalFallback, '/assets/nitrox-logo-official.png');
  assert.equal(logoPlan.width, 520);
  assert.equal(logoPlan.height, 214);

  const removedDemoPlan = buildResponsiveImagePlan(
    '/assets/optimized/showcase/hero_nitrox_engineering_1796383191872.webp'
  );
  assert.equal(removedDemoPlan.isLocalOptimized, false);
  assert.equal(removedDemoPlan.src, '');
});

test('slow-2g / saveData network selects lightweight small WebP/AVIF candidate', () => {
  const plan = buildResponsiveImagePlan('/assets/nitrox-logo-official.png', {
    network: {
      saveData: true,
      effectiveType: '2g',
      isSlowConnection: true,
      isMobileViewport: true,
      prefersReducedMotion: false,
    },
  });
  assert.ok(plan.src.includes('-260w.webp'));
  assert.equal(plan.avifSrcSet?.includes('520w'), false);
});

test('Unsplash URLs produce responsive widths without altering crop/params', () => {
  const url = 'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?auto=format&fit=crop&w=900&q=80';
  const plan = buildResponsiveImagePlan(url);
  assert.equal(plan.isUnsplash, true);
  assert.ok(plan.fallbackSrcSet?.includes('380w'));
  assert.ok(plan.fallbackSrcSet?.includes('680w'));
  assert.ok(plan.fallbackSrcSet?.includes('1080w'));
  assert.equal(plan.originalFallback, url);
});

test('Supabase public storage URL keeps /object/public/ untouched when transforms flag is off or failed', () => {
  __resetSupabaseTransformFlagForTests();
  const storageUrl =
    'https://yoazcgwmbxsswtsyuhug.supabase.co/storage/v1/object/public/website-media/cms/photo.png';
  const plan = buildResponsiveImagePlan(storageUrl);
  assert.equal(plan.isSupabaseTransform, false);
  assert.equal(plan.src, storageUrl);

  markSupabaseImageTransformUnsupported();
  const planAfterFail = buildResponsiveImagePlan(storageUrl);
  assert.equal(planAfterFail.src, storageUrl);
});

test('resolveOptimizedVideoSources passes through valid https CMS videos and strips removed demo paths', () => {
  const liveVideo = resolveOptimizedVideoSources(
    'https://yoazcgwmbxsswtsyuhug.supabase.co/storage/v1/object/public/website-media/videos/hero.mp4',
    'https://yoazcgwmbxsswtsyuhug.supabase.co/storage/v1/object/public/website-media/posters/hero.webp'
  );
  assert.equal(liveVideo.isLocalOptimized, false);
  assert.equal(
    liveVideo.primaryMp4,
    'https://yoazcgwmbxsswtsyuhug.supabase.co/storage/v1/object/public/website-media/videos/hero.mp4'
  );
  assert.equal(
    liveVideo.posterFallback,
    'https://yoazcgwmbxsswtsyuhug.supabase.co/storage/v1/object/public/website-media/posters/hero.webp'
  );

  const removedDemo = resolveOptimizedVideoSources(
    '/assets/aistudio/gemini_generated_video_3dcb6dc7_7ae36bf1.mp4'
  );
  assert.equal(removedDemo.isLocalOptimized, false);
  assert.equal(removedDemo.primaryMp4, '');
});

test('videos do not load before entering viewport unless explicitly requested', () => {
  assert.equal(
    shouldLoadVideoSource({
      hasEnteredView: false,
      explicitlyRequested: false,
      saveData: false,
      effectiveType: '4g',
      reducedMotion: false,
      isAmbient: false,
    }),
    false
  );

  assert.equal(
    shouldLoadVideoSource({
      hasEnteredView: true,
      explicitlyRequested: false,
      saveData: true,
      effectiveType: '4g',
      reducedMotion: false,
      isAmbient: true,
    }),
    false
  );

  assert.equal(
    shouldLoadVideoSource({
      hasEnteredView: false,
      explicitlyRequested: true,
      saveData: true,
      effectiveType: '2g',
      reducedMotion: true,
      isAmbient: false,
    }),
    true
  );
});

test('video autoplay pauses when tab is hidden or scrolled out of viewport', () => {
  assert.equal(
    shouldAutoplayVideo({
      isInViewport: false,
      isTabVisible: true,
      hasSource: true,
    }),
    false
  );
  assert.equal(
    shouldAutoplayVideo({
      isInViewport: true,
      isTabVisible: false,
      hasSource: true,
    }),
    false
  );
  assert.equal(
    shouldAutoplayVideo({
      isInViewport: true,
      isTabVisible: true,
      hasSource: true,
    }),
    true
  );
});

test('global single-video coordinator pauses previously active video when a new one starts', () => {
  __resetVideoCoordinatorForTests();
  let pausedA = 0;
  let pausedB = 0;

  activateExclusiveVideo('video-a', () => {
    pausedA += 1;
  });
  assert.equal(getActiveVideoId(), 'video-a');
  assert.equal(pausedA, 0);

  activateExclusiveVideo('video-b', () => {
    pausedB += 1;
  });
  assert.equal(pausedA, 1);
  assert.equal(pausedB, 0);
  assert.equal(getActiveVideoId(), 'video-b');

  notifyVideoPaused('video-b');
  assert.equal(getActiveVideoId(), null);
});

test('legacy removed demo paths strip cleanly while essential Hero hands and Supabase Storage URLs remain active', () => {
  const imgPlan = buildResponsiveImagePlan('/src/assets/images/visual_industrial_ai_1796383192100.jpg');
  assert.equal(imgPlan.isLocalOptimized, false);
  assert.equal(imgPlan.src, '');

  const preservedHeroPlan = buildResponsiveImagePlan(
    '/assets/optimized/showcase/hero_human_hand_reach_1797149551235.webp'
  );
  assert.equal(preservedHeroPlan.isLocalOptimized, true);
  assert.ok(preservedHeroPlan.webpSrcSet?.includes('-480w.webp'));

  const removedVidPlan = resolveOptimizedVideoSources(
    '/assets/aistudio/Brilliant_Red_Diamond_Wall_Art__Video____Magic_overlay__Red_gem_aesthetic__Red_animated_wallpaper_MP4__de9992ab.mp4',
    '/assets/video-posters/poster-home-prism.webp'
  );
  assert.equal(removedVidPlan.isLocalOptimized, false);
  assert.equal(removedVidPlan.primaryMp4, '');
  assert.equal(removedVidPlan.posterFallback, undefined);
});

test('shouldAutoOptimizeImageUpload compresses large JPEG/PNG while skipping modern, animated, and small files', () => {
  assert.equal(
    shouldAutoOptimizeImageUpload({ name: 'portrait.png', type: 'image/png', size: 2_800_000 }),
    true
  );
  assert.equal(
    shouldAutoOptimizeImageUpload({ name: 'banner.jpg', type: 'image/jpeg', size: 420_000 }),
    true
  );
  assert.equal(
    shouldAutoOptimizeImageUpload({ name: 'already.webp', type: 'image/webp', size: 800_000 }),
    false
  );
  assert.equal(
    shouldAutoOptimizeImageUpload({ name: 'modern.avif', type: 'image/avif', size: 800_000 }),
    false
  );
  assert.equal(
    shouldAutoOptimizeImageUpload({ name: 'logo.svg', type: 'image/svg+xml', size: 500_000 }),
    false
  );
  assert.equal(
    shouldAutoOptimizeImageUpload({ name: 'anim.gif', type: 'image/gif', size: 900_000 }),
    false
  );
  assert.equal(
    shouldAutoOptimizeImageUpload({ name: 'small-icon.png', type: 'image/png', size: 48_000 }),
    false
  );
});

