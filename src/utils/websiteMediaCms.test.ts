import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  WEBSITE_MEDIA_SECTIONS,
  WEBSITE_MEDIA_FOLDERS,
  FALLBACK_SERVICE_PHOTOS,
  FALLBACK_PROJECT_COVERS,
  BASELINE_WEBSITE_SECTION_MEDIA,
  BASELINE_GLOBAL_MEDIA_ASSETS,
  normalizeWebsiteMediaSectionKey,
  inferMediaTypeFromMimeOrUrl,
  formatFileSizeLabel,
  extractFileFormatLabel,
  resolvePublishedSectionMediaList,
  resolvePrimarySectionMedia,
  resolveRobotShowcaseMediaUrl,
  resolveServiceShowcaseMedia,
  resolveFeaturedProjectFallbackCovers,
  computeMediaUsageLocations,
  canRoleManageWebsiteMediaScope,
  filterWebsiteMediaAssets,
} from './websiteMediaCms';
import { buildProjectVideoSlides } from './videoCarousel';
import type { AssetLibraryItem, WebsiteSectionMedia } from '../types/database';

test('WEBSITE_MEDIA_SECTIONS defines all 10 required agency sections in order', () => {
  assert.equal(WEBSITE_MEDIA_SECTIONS.length, 10);
  const expectedKeys = [
    'homepage_hero',
    'robot_showcase',
    'about_agency',
    'featured_projects',
    'our_services',
    'why_nitrox',
    'teams',
    'client_reviews',
    'contact_section',
    'footer',
  ];
  assert.deepEqual(
    WEBSITE_MEDIA_SECTIONS.map((s) => s.key),
    expectedKeys
  );
});

test('BASELINE_WEBSITE_SECTION_MEDIA retains only the official NITROX brand logo until Admin uploads section media', () => {
  assert.equal(BASELINE_WEBSITE_SECTION_MEDIA.length, 1);
  assert.equal(BASELINE_WEBSITE_SECTION_MEDIA[0].section_key, 'footer');
  assert.equal(BASELINE_WEBSITE_SECTION_MEDIA[0].media_url, '/assets/nitrox-logo-official.png');
  assert.deepEqual(
    resolvePublishedSectionMediaList('featured_projects', []),
    []
  );
  assert.equal(resolveRobotShowcaseMediaUrl([]).url, '');
});

test('BASELINE_GLOBAL_MEDIA_ASSETS retains the official NITROX brand logo and clears demo pools cleanly', () => {
  const urls = new Set(BASELINE_GLOBAL_MEDIA_ASSETS.map((a) => a.public_url));
  assert.equal(urls.has('/assets/nitrox-logo-official.png'), true);
  assert.equal(FALLBACK_SERVICE_PHOTOS.length, 0);
  assert.equal(FALLBACK_PROJECT_COVERS.length, 0);
  assert.ok(WEBSITE_MEDIA_FOLDERS.length >= 8);
});

test('normalizeWebsiteMediaSectionKey validates section keys strictly', () => {
  assert.equal(normalizeWebsiteMediaSectionKey('Robot_Showcase '), 'robot_showcase');
  assert.equal(normalizeWebsiteMediaSectionKey('footer'), 'footer');
  assert.equal(normalizeWebsiteMediaSectionKey('unknown_section'), null);
});

test('inferMediaTypeFromMimeOrUrl and format helpers classify image/video/document correctly', () => {
  assert.equal(inferMediaTypeFromMimeOrUrl('image/webp', 'hero.webp'), 'image');
  assert.equal(inferMediaTypeFromMimeOrUrl('video/mp4', 'demo.mp4'), 'video');
  assert.equal(inferMediaTypeFromMimeOrUrl('application/pdf', 'spec.pdf'), 'document');
  assert.equal(inferMediaTypeFromMimeOrUrl('', 'archive.zip'), 'other');
  assert.equal(formatFileSizeLabel(0), '—');
  assert.equal(formatFileSizeLabel(2048), '2.0 KB');
  assert.equal(formatFileSizeLabel(2 * 1024 * 1024), '2.00 MB');
  assert.equal(extractFileFormatLabel('image/svg+xml', 'mark.svg'), 'SVG');
  assert.equal(extractFileFormatLabel('video/mp4', 'clip.mp4'), 'MP4');
});

test('resolveRobotShowcaseMediaUrl respects custom published media and explicit unpublish', () => {
  const customRobot: WebsiteSectionMedia[] = [
    {
      id: 'custom-1',
      section_key: 'robot_showcase',
      slot_key: 'primary',
      title: 'Custom 3D Bot',
      media_type: 'image',
      media_url: 'https://cdn.example.com/custom-bot.webp',
      is_published: true,
      is_primary: true,
      display_order: 1,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    },
  ];
  const resolved = resolveRobotShowcaseMediaUrl(customRobot);
  assert.equal(resolved.url, 'https://cdn.example.com/custom-bot.webp');
  assert.equal(resolved.isUnpublishedExplicitly, false);

  const unpublishedRobot: WebsiteSectionMedia[] = [
    {
      ...customRobot[0],
      is_published: false,
    },
  ];
  const unpublishedRes = resolveRobotShowcaseMediaUrl(unpublishedRobot);
  assert.equal(unpublishedRes.isUnpublishedExplicitly, true);
  assert.equal(unpublishedRes.url, '');
});

test('resolveServiceShowcaseMedia prioritizes direct cover, then our_services CMS slot, then fallback', () => {
  assert.equal(
    resolveServiceShowcaseMedia(
      { name: 'AI App', cover_image: 'https://cdn.example.com/direct-service.jpg' },
      0,
      BASELINE_WEBSITE_SECTION_MEDIA
    ),
    'https://cdn.example.com/direct-service.jpg'
  );

  const customServicesMedia: WebsiteSectionMedia[] = [
    {
      id: 'srv-slot-2',
      section_key: 'our_services',
      slot_key: 'service_2',
      title: 'Service 2 Custom',
      media_type: 'image',
      media_url: 'https://cdn.example.com/srv2.jpg',
      is_published: true,
      is_primary: false,
      display_order: 2,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    },
  ];
  assert.equal(
    resolveServiceShowcaseMedia({ name: 'Backend', cover_image: null }, 1, customServicesMedia),
    'https://cdn.example.com/srv2.jpg'
  );
});

test('resolveFeaturedProjectFallbackCovers and resolvePrimarySectionMedia filter deleted & unpublished rows', () => {
  const mixed: WebsiteSectionMedia[] = [
    {
      id: 'p1',
      section_key: 'featured_projects',
      title: 'Hidden Cover',
      media_type: 'image',
      media_url: 'https://cdn.example.com/hidden.jpg',
      is_published: false,
      is_primary: true,
      display_order: 1,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    },
    {
      id: 'p2',
      section_key: 'featured_projects',
      title: 'Deleted Cover',
      media_type: 'image',
      media_url: 'https://cdn.example.com/deleted.jpg',
      is_published: true,
      is_deleted: true,
      is_primary: false,
      display_order: 2,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    },
    {
      id: 'p3',
      section_key: 'featured_projects',
      title: 'Live Cover',
      media_type: 'image',
      media_url: 'https://cdn.example.com/live.jpg',
      is_published: true,
      is_primary: false,
      display_order: 3,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    },
  ];

  assert.deepEqual(resolveFeaturedProjectFallbackCovers(mixed), ['https://cdn.example.com/live.jpg']);
  assert.equal(resolvePublishedSectionMediaList('featured_projects', mixed).length, 1);
  assert.equal(resolvePrimarySectionMedia('why_nitrox', BASELINE_WEBSITE_SECTION_MEDIA), null);
});

test('computeMediaUsageLocations resolves live references across settings, sections, projects, services, and teams', () => {
  const usage = computeMediaUsageLocations(
    {
      public_url: '/assets/nitrox-logo-official.png',
      storage_path: 'brand/nitrox-logo-official.png',
      used_in: [],
      section_key: 'footer',
    },
    {
      settings: {
        logo_url: '/assets/nitrox-logo-official.png',
        hero_image_url: '/assets/hero.png',
        founder_image_url: '/assets/founder.png',
      } as never,
      sectionMedia: BASELINE_WEBSITE_SECTION_MEDIA,
    }
  );
  assert.equal(usage.includes('Header & Footer Logo'), true);
  assert.equal(usage.some((u) => u.includes('Footer')), true);
});

test('filterWebsiteMediaAssets filters by folder, section, media type, trash state, and search query', () => {
  const sampleAssets: AssetLibraryItem[] = [
    ...BASELINE_GLOBAL_MEDIA_ASSETS,
    {
      id: 'asset-vid-1',
      title: 'Mascot Intro Video',
      file_name: 'mascot-intro.mp4',
      public_url: 'https://cdn.example.com/mascot-intro.mp4',
      bucket_name: 'website-media',
      storage_path: 'videos/mascot-intro.mp4',
      mime_type: 'video/mp4',
      file_size_bytes: 1024000,
      category: 'video',
      tags: ['mascot'],
      visibility: 'public',
      project_id: null,
      uploaded_by: 'admin',
      folder: 'videos',
      section_key: 'robot_showcase',
      is_deleted: false,
      created_at: '2026-01-01T00:00:00Z',
    },
    {
      id: 'asset-trash-1',
      title: 'Archived Banner',
      file_name: 'old-banner.webp',
      public_url: 'https://cdn.example.com/old-banner.webp',
      bucket_name: 'website-media',
      storage_path: 'banners/old-banner.webp',
      mime_type: 'image/webp',
      file_size_bytes: 204800,
      category: 'image',
      tags: ['banner'],
      visibility: 'public',
      project_id: null,
      uploaded_by: 'admin',
      folder: 'banners',
      section_key: 'homepage_hero',
      is_deleted: true,
      deleted_at: '2026-02-01T00:00:00Z',
      created_at: '2026-01-01T00:00:00Z',
    },
  ];
  const filteredVideos = filterWebsiteMediaAssets(sampleAssets, {
    typeFilter: 'video',
    searchQuery: 'mascot',
  });
  assert.equal(filteredVideos.length, 1);
  assert.equal(filteredVideos[0].mime_type, 'video/mp4');
  assert.equal(filterWebsiteMediaAssets(sampleAssets, { showTrash: false }).length, 2);
  assert.equal(filterWebsiteMediaAssets(sampleAssets, { showTrash: true }).length, 1);
});

test('canRoleManageWebsiteMediaScope blocks Department Admins from global library, section media, and trash restore', () => {
  assert.equal(canRoleManageWebsiteMediaScope('super_admin', 'global_library'), true);
  assert.equal(canRoleManageWebsiteMediaScope('super_admin', 'section_media'), true);
  assert.equal(canRoleManageWebsiteMediaScope('super_admin', 'restore_deleted'), true);

  for (const deptRole of ['creative_admin', 'marketing_admin', 'project_admin']) {
    assert.equal(canRoleManageWebsiteMediaScope(deptRole, 'global_library'), false);
    assert.equal(canRoleManageWebsiteMediaScope(deptRole, 'section_media'), false);
    assert.equal(canRoleManageWebsiteMediaScope(deptRole, 'restore_deleted'), false);
    assert.equal(
      canRoleManageWebsiteMediaScope(
        deptRole,
        'project_service_media',
        'website-media',
        'projects/demo.png',
        false
      ),
      true
    );
    assert.equal(
      canRoleManageWebsiteMediaScope(
        deptRole,
        'project_service_media',
        'website-media',
        'brand/nitrox-logo-official.png',
        true
      ),
      false
    );
  }
});

test('migration 019 includes website_section_media RLS, RPC signature, upload trigger, and all 10 section seeds', () => {
  const sqlPath = path.resolve(
    process.cwd(),
    'supabase/migrations/019_complete_website_media_cms.sql'
  );
  const sql = fs.readFileSync(sqlPath, 'utf8');
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.website_section_media/i);
  assert.match(sql, /public\.is_super_admin\(\)/i);
  assert.match(sql, /can_access_admin_module\s*\(\s*module_key text\s*\)/i);
  assert.match(sql, /validate_storage_object_upload_019/i);
  for (const sec of WEBSITE_MEDIA_SECTIONS) {
    assert.equal(
      sql.includes(`'${sec.key}'`),
      true,
      `Migration 019 should include seed or policy for section '${sec.key}'`
    );
  }
});

test('buildProjectVideoSlides dynamically appends published featured_projects videos and skips deleted/unpublished ones', () => {
  const cmsVideos: WebsiteSectionMedia[] = [
    {
      id: 'wsm-vid-live',
      section_key: 'featured_projects',
      slot_key: 'showcase_video',
      title: 'Live CMS Showcase Reel',
      media_type: 'video',
      media_url: 'https://cdn.example.com/reel.mp4',
      thumbnail_url: 'https://cdn.example.com/reel.jpg',
      is_published: true,
      is_deleted: false,
      is_primary: false,
      display_order: 1,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    },
    {
      id: 'wsm-vid-draft',
      section_key: 'featured_projects',
      slot_key: 'showcase_video',
      title: 'Draft CMS Reel',
      media_type: 'video',
      media_url: 'https://cdn.example.com/draft.mp4',
      is_published: false,
      is_deleted: false,
      is_primary: false,
      display_order: 2,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    },
  ];
  const slides = buildProjectVideoSlides([], [], [], cmsVideos);
  assert.equal(slides.some((s) => s.id === 'wsm-video-wsm-vid-live'), true);
  assert.equal(slides.some((s) => s.id === 'wsm-video-wsm-vid-draft'), false);
});

test('media baselines contain zero external Unsplash placeholder URLs and Migration 022 enforces client auth & verified reviews', () => {
  for (const url of [...FALLBACK_SERVICE_PHOTOS, ...FALLBACK_PROJECT_COVERS]) {
    assert.equal(url.includes('unsplash.com'), false, `Unexpected Unsplash URL in fallback: ${url}`);
    assert.equal(url.startsWith('/assets/'), true);
  }
  for (const item of BASELINE_WEBSITE_SECTION_MEDIA) {
    assert.equal(item.media_url.includes('unsplash.com'), false);
  }
  for (const asset of BASELINE_GLOBAL_MEDIA_ASSETS) {
    assert.equal((asset.public_url || '').includes('unsplash.com'), false);
  }

  const sql022Path = path.resolve(
    process.cwd(),
    'supabase/migrations/022_client_auth_reviews_and_homepage_sync.sql'
  );
  const sql022 = fs.readFileSync(sql022Path, 'utf8');
  assert.match(sql022, /sync022_service_orders_authenticated_insert/i);
  assert.match(sql022, /protect_client_service_order_updates/i);
  assert.match(sql022, /sync022_specialist_bookings_authenticated_insert/i);
  assert.match(sql022, /sync022_testimonials_verified_client_insert/i);
  assert.match(sql022, /sync022_contact_enquiries_public_insert/i);
});

