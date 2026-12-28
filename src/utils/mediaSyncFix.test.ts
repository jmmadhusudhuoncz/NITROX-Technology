import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractCanonicalTeamTokens,
  findMatchingTeamMember,
  normalizeTeamMemberRow,
  resolvePublicTeamDisplay,
  resolveTeamMemberAvatarUrl,
} from './agencyUpgrade';
import {
  BASELINE_WEBSITE_SECTION_MEDIA,
} from './websiteMediaCms';
import {
  BASELINE_VIDEO_ANIMATIONS,
  resolveInteriorBackdropMedia,
  resolveSectionOrMediaVideo,
} from './videoAnimation';
import { buildProjectVideoSlides } from './videoCarousel';
import {
  clearResolvedMediaUrlCache,
  isRemovedDemoAssetPath,
  resolveWebsiteMediaUrl,
  stripRemovedDemoAssetUrl,
  verifyUploadedMediaReachable,
} from './storageHelper';
import type { Project, SiteVideoAnimation, TeamMember, WebsiteSectionMedia } from '../types/database';

test('extractCanonicalTeamTokens & normalizeTeamMemberRow avoid honorific slug collisions', () => {
  assert.deepEqual(extractCanonicalTeamTokens('Mr Jibon Barman'), ['jibon', 'barman']);
  assert.deepEqual(extractCanonicalTeamTokens('Mr. Rocky Chondor Dash'), ['rocky', 'chondor', 'dash']);
  assert.deepEqual(extractCanonicalTeamTokens('JM Madhu sudhuon'), ['madhu', 'sudhuon']);
  assert.deepEqual(extractCanonicalTeamTokens('MD Bayazid Bostame'), ['bayazid', 'bostame']);

  const jibon = normalizeTeamMemberRow({
    id: '2505d4f7-5342-4847-8d3b-be62e235c3ef',
    full_name: 'Mr Jibon Barman',
    role: 'Founder',
    avatar_url: 'https://yoazcgwmbxsswtsyuhug.supabase.co/storage/v1/object/public/website-media/team/1797017055839_27073.png',
  });
  const rocky = normalizeTeamMemberRow({
    id: '041d58b4-093a-4781-a6e7-cf5cf6255a53',
    full_name: 'Mr Rocky',
    role: 'Marketing Lead',
    avatar_url: 'https://yoazcgwmbxsswtsyuhug.supabase.co/storage/v1/object/public/website-media/team/1797017107225_27074.png',
  });
  const madhu = normalizeTeamMemberRow({
    id: '5b41e919-d4fd-4003-8257-61e4b3019800',
    full_name: 'Mr Madhu sudhuon',
    role: 'CEO & Lead Developer',
    avatar_url: 'https://yoazcgwmbxsswtsyuhug.supabase.co/storage/v1/object/public/website-media/team/1797017148556_27072.png',
  });

  assert.equal(jibon.specialist_slug, 'jibon');
  assert.equal(rocky.specialist_slug, 'rocky');
  assert.equal(madhu.specialist_slug, 'madhu');
});

test('resolveTeamMemberAvatarUrl ignores untouched wsm-team-* baseline portraits in favor of live team_members URLs and respects cleared avatars', () => {
  const liveMadhu: TeamMember = normalizeTeamMemberRow({
    id: '5b41e919-d4fd-4003-8257-61e4b3019800',
    full_name: 'Mr Madhu sudhuon',
    role: 'Developer',
    avatar_url: 'https://yoazcgwmbxsswtsyuhug.supabase.co/storage/v1/object/public/website-media/team/new-madhu.png',
    updated_at: '2026-06-01T10:00:00.000Z',
  });

  // Must NOT let untouched baseline wsm-team-madhu overwrite live Supabase Storage PNG
  assert.equal(
    resolveTeamMemberAvatarUrl(liveMadhu, BASELINE_WEBSITE_SECTION_MEDIA),
    'https://yoazcgwmbxsswtsyuhug.supabase.co/storage/v1/object/public/website-media/team/new-madhu.png'
  );

  // When admin explicitly deletes avatar on a live DB row, untouched baseline must NOT resurrect old /assets photo
  const deletedAvatarMember: TeamMember = {
    ...liveMadhu,
    avatar_url: null,
    updated_at: '2026-06-02T10:00:00.000Z',
  };
  assert.equal(resolveTeamMemberAvatarUrl(deletedAvatarMember, BASELINE_WEBSITE_SECTION_MEDIA), null);

  // When admin updates Website Media Manager teams slot later than team_members row, newer slot wins
  const customNewerSlot: WebsiteSectionMedia[] = [
    {
      id: 'wsm-team-madhu',
      section_key: 'teams',
      slot_key: 'member_madhu',
      title: 'Madhu Portrait',
      media_type: 'image',
      media_url: 'https://yoazcgwmbxsswtsyuhug.supabase.co/storage/v1/object/public/website-media/team/wsm-newer-madhu.png',
      is_published: true,
      is_primary: true,
      display_order: 1,
      created_at: '2026-06-05T10:00:00.000Z',
      updated_at: '2026-06-05T10:00:00.000Z',
    },
  ];
  assert.equal(
    resolveTeamMemberAvatarUrl(liveMadhu, customNewerSlot),
    'https://yoazcgwmbxsswtsyuhug.supabase.co/storage/v1/object/public/website-media/team/wsm-newer-madhu.png'
  );
});

test('resolvePublicTeamDisplay preserves cleared avatar on live DB rows and findMatchingTeamMember matches shortened live names', () => {
  const liveList: TeamMember[] = [
    normalizeTeamMemberRow({
      id: '2505d4f7-5342-4847-8d3b-be62e235c3ef',
      full_name: 'Mr Jibon Barman',
      role: 'Founder',
      avatar_url: 'https://cdn.example.com/jibon.png',
      display_order: 1,
    }),
    normalizeTeamMemberRow({
      id: '041d58b4-093a-4781-a6e7-cf5cf6255a53',
      full_name: 'Mr Rocky',
      role: 'Designer',
      avatar_url: null,
      display_order: 2,
    }),
  ];

  const displayed = resolvePublicTeamDisplay(liveList);
  const rockyDisplayed = displayed.publishedMembers.find(
    (m) => m.id === '041d58b4-093a-4781-a6e7-cf5cf6255a53'
  );
  assert.equal(rockyDisplayed?.full_name, 'Mr Rocky');
  assert.equal(rockyDisplayed?.avatar_url, null);

  const matchedJibon = findMatchingTeamMember(liveList, {
    roleKey: 'creative_admin',
    leadName: 'Mr. Jibon Barman',
  });
  assert.equal(matchedJibon?.id, '2505d4f7-5342-4847-8d3b-be62e235c3ef');

  const matchedRocky = findMatchingTeamMember(liveList, {
    roleKey: 'marketing_admin',
    leadName: 'Mr. Rocky Chondor Dash',
  });
  assert.equal(matchedRocky?.id, '041d58b4-093a-4781-a6e7-cf5cf6255a53');
});

test('resolveSectionOrMediaVideo and resolveInteriorBackdropMedia synchronize both video CMS sources cleanly', () => {
  const customSectionVideo: WebsiteSectionMedia = {
    id: 'wsm-contact-custom',
    section_key: 'contact_section',
    slot_key: 'background',
    title: 'Custom Uploaded Contact Reel',
    media_type: 'video',
    media_url: 'https://yoazcgwmbxsswtsyuhug.supabase.co/storage/v1/object/public/website-media/contact/new-reel.mp4',
    thumbnail_url: 'https://yoazcgwmbxsswtsyuhug.supabase.co/storage/v1/object/public/website-media/posters/new-reel.webp',
    is_published: true,
    is_primary: true,
    display_order: 1,
    created_at: '2026-07-01T12:00:00.000Z',
    updated_at: '2026-07-01T12:00:00.000Z',
  };

  const resolvedSection = resolveSectionOrMediaVideo(
    BASELINE_VIDEO_ANIMATIONS,
    [...BASELINE_WEBSITE_SECTION_MEDIA, customSectionVideo],
    'contact'
  );
  assert.equal(
    resolvedSection?.video_url,
    'https://yoazcgwmbxsswtsyuhug.supabase.co/storage/v1/object/public/website-media/contact/new-reel.mp4'
  );

  const resolvedInterior = resolveInteriorBackdropMedia(
    BASELINE_VIDEO_ANIMATIONS,
    [...BASELINE_WEBSITE_SECTION_MEDIA, customSectionVideo],
    '',
    ''
  );
  assert.equal(
    resolvedInterior.videoUrl,
    'https://yoazcgwmbxsswtsyuhug.supabase.co/storage/v1/object/public/website-media/contact/new-reel.mp4'
  );

  // If all interior animations are explicitly disabled and no custom section media video exists, videoUrl is cleared
  const disabledAnims: SiteVideoAnimation[] = [
    {
      id: 'anim-about-disabled',
      title: 'Disabled About Clip',
      section: 'about',
      video_url: 'https://yoazcgwmbxsswtsyuhug.supabase.co/storage/v1/object/public/website-media/videos/about.mp4',
      mobile_video_url: null,
      poster_url: null,
      fallback_image_url: null,
      is_enabled: false,
      autoplay: true,
      muted: true,
      loop: true,
      plays_inline: true,
      overlay_intensity: 62,
      overlay_tint: 'emerald-dark',
      object_position: 'center',
      animation_style: null,
      visual_theme: null,
      duration_seconds: null,
      display_order: 1,
      created_at: '2026-06-01T00:00:00.000Z',
      updated_at: '2026-06-01T00:00:00.000Z',
    },
  ];
  const disabledBackdrop = resolveInteriorBackdropMedia(
    disabledAnims,
    BASELINE_WEBSITE_SECTION_MEDIA,
    '',
    ''
  );
  assert.equal(disabledBackdrop.isEnabled, false);
  assert.equal(disabledBackdrop.videoUrl, '');
});

test('buildProjectVideoSlides places custom uploaded featured_projects videos ahead of fallback-only projects', () => {
  const fallbackOnlyProject: Project = {
    id: 'proj-no-video',
    name: 'FormulaX Pro',
    slug: 'formulax-pro',
    tagline: 'Enterprise Tool',
    summary: 'Project without custom video URL.',
    description: 'Project without custom video URL.',
    problem_statement: '',
    solution_architecture: '',
    category_id: 'c1',
    category_name: 'Software',
    tech_stack: ['React'],
    status: 'completed',
    client_region: 'Global',
    release_year: '2026',
    cover_image: null,
    gallery_images: [],
    video_url: null,
    live_url: null,
    demo_url: null,
    github_url: null,
    download_url: null,
    key_outcomes: [],
    assigned_department: 'Programming & SEO',
    is_featured: true,
    is_published: true,
    display_order: 1,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  };

  const customProjVideo: WebsiteSectionMedia = {
    id: 'wsm-featured-custom-1',
    section_key: 'featured_projects',
    slot_key: 'showcase_video',
    title: 'Newly Uploaded Product Reel',
    media_type: 'video',
    media_url: 'https://yoazcgwmbxsswtsyuhug.supabase.co/storage/v1/object/public/website-media/projects/uploaded-reel.mp4',
    thumbnail_url: 'https://yoazcgwmbxsswtsyuhug.supabase.co/storage/v1/object/public/website-media/posters/uploaded-reel.webp',
    is_published: true,
    is_primary: true,
    display_order: 1,
    created_at: '2026-07-02T00:00:00.000Z',
    updated_at: '2026-07-02T00:00:00.000Z',
  };

  const slides = buildProjectVideoSlides(
    [fallbackOnlyProject],
    [],
    BASELINE_VIDEO_ANIMATIONS,
    [...BASELINE_WEBSITE_SECTION_MEDIA, customProjVideo]
  );

  assert.equal(slides[0].id, 'wsm-video-wsm-featured-custom-1');
  assert.equal(
    slides[0].videoUrl,
    'https://yoazcgwmbxsswtsyuhug.supabase.co/storage/v1/object/public/website-media/projects/uploaded-reel.mp4'
  );
});

test('verifyUploadedMediaReachable checks HTTP status and handles local assets + cache clear', async () => {
  clearResolvedMediaUrlCache();

  assert.deepEqual(await verifyUploadedMediaReachable(''), {
    reachable: false,
    error: 'Uploaded file URL is empty.',
  });
  assert.deepEqual(await verifyUploadedMediaReachable('/assets/demo.png'), {
    reachable: true,
  });

  const origFetch = globalThis.fetch;
  try {
    globalThis.fetch = (async () =>
      new Response(null, { status: 404 })) as unknown as typeof fetch;
    const missingRes = await verifyUploadedMediaReachable(
      'https://yoazcgwmbxsswtsyuhug.supabase.co/storage/v1/object/public/website-media/team/missing.png'
    );
    assert.equal(missingRes.reachable, false);
    assert.equal(missingRes.status, 404);

    globalThis.fetch = (async () =>
      new Response(null, { status: 200 })) as unknown as typeof fetch;
    const okRes = await verifyUploadedMediaReachable(
      'https://yoazcgwmbxsswtsyuhug.supabase.co/storage/v1/object/public/website-media/team/ok.png'
    );
    assert.equal(okRes.reachable, true);
    assert.equal(okRes.status, 200);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('isRemovedDemoAssetPath & resolveWebsiteMediaUrl strip legacy demo URLs while preserving official brand/hero assets and Supabase Storage URLs', () => {
  const removedSamples = [
    '/assets/aistudio/demo.png',
    '/assets/video-posters/poster-home-prism.webp',
    '/assets/optimized/aistudio/clip.mp4',
    '/assets/optimized/video-posters/poster.webp',
    '/assets/optimized/showcase/hero_nitrox_engineering_1796383191872.webp',
    '/src/assets/images/visual_industrial_ai_1796383192100.jpg',
    'https://nitrox.technology/assets/aistudio/old-banner.png',
  ];

  for (const sample of removedSamples) {
    assert.equal(isRemovedDemoAssetPath(sample), true, `Expected removed path: ${sample}`);
    assert.equal(stripRemovedDemoAssetUrl(sample), null);
    assert.equal(resolveWebsiteMediaUrl(sample), '');
  }

  assert.equal(
    isRemovedDemoAssetPath('/assets/optimized/showcase/hero_human_hand_reach_1797149551235.webp'),
    false
  );
  assert.equal(
    isRemovedDemoAssetPath('/assets/optimized/showcase/hero_robotic_hand_reach_1797149516535.webp'),
    false
  );
  assert.equal(isRemovedDemoAssetPath('/assets/nitrox-logo-official.png'), false);
  assert.equal(resolveWebsiteMediaUrl('/assets/nitrox-logo-official.png'), '/assets/nitrox-logo-official.png');
  assert.equal(
    isRemovedDemoAssetPath('/assets/optimized/nitrox-logo-official-260w.webp'),
    false
  );
  const supabaseImg =
    'https://yoazcgwmbxsswtsyuhug.supabase.co/storage/v1/object/public/website-media/projects/cover.webp';
  assert.equal(isRemovedDemoAssetPath(supabaseImg), false);
  assert.equal(resolveWebsiteMediaUrl(supabaseImg), supabaseImg);
});
