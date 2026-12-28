import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CORE_LIVE_TABLES,
  OPTIONAL_UPGRADED_TABLES,
  CMS_LOCAL_OVERRIDES_KEY,
  CMS_LOCAL_DELETED_IDS_KEY,
  CMS_LOCAL_SETTINGS_KEY,
  setLiveSchemaCapabilities,
  getLiveSchemaCapabilities,
  markTableMissingInLiveDb,
  resetSchemaCapabilitiesForTest,
  isTableAvailableInLiveDb,
  normalizeRowFromLiveDb,
  buildAdaptivePayloads,
} from './schemaAdapter';
import {
  resolveSectionMediaUrlForViewport,
  resolveRobotShowcaseMediaUrl,
  findMediaReferencesInCms,
  isMediaUrlReferencedElsewhere,
  findDuplicateMediaMatch,
} from './websiteMediaCms';
import type { WebsiteSectionMedia, AssetLibraryItem } from '../types/database';

test('schemaAdapter gates optional unmigrated tables off by default and honors capability + PGRST205 cache', () => {
  resetSchemaCapabilitiesForTest();

  assert.ok(CORE_LIVE_TABLES.has('site_settings'));
  assert.ok(CORE_LIVE_TABLES.has('projects'));
  assert.ok(OPTIONAL_UPGRADED_TABLES.has('website_section_media'));
  assert.ok(OPTIONAL_UPGRADED_TABLES.has('service_orders'));

  // Core tables enabled by default; optional tables disabled until migrated
  assert.equal(isTableAvailableInLiveDb('projects'), true);
  assert.equal(isTableAvailableInLiveDb('website_section_media'), false);
  assert.equal(isTableAvailableInLiveDb('service_orders'), false);

  // Enabling capability turns optional tables on cleanly
  setLiveSchemaCapabilities({
    website_section_media: true,
    service_orders: true,
  });
  assert.equal(isTableAvailableInLiveDb('website_section_media'), true);
  assert.equal(isTableAvailableInLiveDb('service_orders'), true);
  assert.equal(getLiveSchemaCapabilities().website_section_media, true);

  // Marking missing (PGRST205 runtime safeguard) disables future 404 queries
  markTableMissingInLiveDb('website_section_media');
  assert.equal(isTableAvailableInLiveDb('website_section_media'), false);

  resetSchemaCapabilitiesForTest();
});

test('schemaAdapter normalizes and builds adaptive payloads for media metadata columns', () => {
  const normalizedSection = normalizeRowFromLiveDb('website_section_media', {
    id: 'wsm-hero-1',
    section_key: 'homepage_hero',
    slot_key: 'primary',
    title: 'Hero Visual',
    media_type: 'image',
    media_url: 'https://cdn.example.com/hero-desktop.webp',
    mobile_media_url: 'https://cdn.example.com/hero-mobile.webp',
    file_name: 'hero-desktop.webp',
    related_project_id: 'proj-123',
    related_service_id: 'srv-456',
  });
  assert.equal(normalizedSection.mobile_media_url, 'https://cdn.example.com/hero-mobile.webp');
  assert.equal(normalizedSection.file_name, 'hero-desktop.webp');
  assert.equal(normalizedSection.related_project_id, 'proj-123');
  assert.equal(normalizedSection.related_service_id, 'srv-456');

  const sectionPayloads = buildAdaptivePayloads('website_section_media', {
    section_key: 'homepage_hero',
    title: 'Hero Visual',
    media_type: 'image',
    media_url: 'https://cdn.example.com/hero-desktop.webp',
    mobile_media_url: 'https://cdn.example.com/hero-mobile.webp',
    file_name: 'hero-desktop.webp',
    related_project_id: 'proj-123',
    related_service_id: 'srv-456',
  });
  assert.equal(
    sectionPayloads.extendedPayload.mobile_media_url,
    'https://cdn.example.com/hero-mobile.webp'
  );
  assert.equal(sectionPayloads.liveCorePayload.file_name, undefined);
});

test('resolveSectionMediaUrlForViewport and resolveRobotShowcaseMediaUrl select mobile variant on small viewports', () => {
  const item: WebsiteSectionMedia = {
    id: 'wsm-robot-mobile',
    section_key: 'robot_showcase',
    slot_key: 'centerpiece',
    title: 'NITROX 3D Robot',
    media_type: 'image',
    media_url: '/assets/robot-desktop.webp',
    mobile_media_url: '/assets/robot-mobile.webp',
    thumbnail_url: null,
    alt_text: 'Robot',
    description: null,
    storage_path: null,
    bucket_name: 'website-media',
    file_size_bytes: null,
    display_order: 1,
    is_primary: true,
    is_published: true,
    is_deleted: false,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  };

  assert.equal(resolveSectionMediaUrlForViewport(item, false), '/assets/robot-desktop.webp');
  assert.equal(resolveSectionMediaUrlForViewport(item, true), '/assets/robot-mobile.webp');

  const desktopRobot = resolveRobotShowcaseMediaUrl([item], null, undefined, false);
  const mobileRobot = resolveRobotShowcaseMediaUrl([item], null, undefined, true);
  assert.equal(desktopRobot.url, '/assets/robot-desktop.webp');
  assert.equal(mobileRobot.url, '/assets/robot-mobile.webp');
});

test('findMediaReferencesInCms, isMediaUrlReferencedElsewhere, and findDuplicateMediaMatch protect shared media', () => {
  const sharedUrl =
    'https://yoazcgwmbxsswtsyuhug.supabase.co/storage/v1/object/public/website-media/shared/banner.webp';

  const sectionItem: WebsiteSectionMedia = {
    id: 'sm-1',
    section_key: 'about_agency',
    slot_key: 'primary',
    title: 'Agency Banner',
    media_type: 'image',
    media_url: sharedUrl,
    thumbnail_url: null,
    alt_text: 'Banner',
    description: null,
    storage_path: 'shared/banner.webp',
    file_name: 'banner.webp',
    bucket_name: 'website-media',
    file_size_bytes: 42000,
    display_order: 1,
    is_primary: true,
    is_published: true,
    is_deleted: false,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  };

  const libraryItem: AssetLibraryItem = {
    id: 'asset-1',
    file_name: 'banner.webp',
    title: 'Library Banner Copy',
    storage_path: 'shared/banner.webp',
    public_url: sharedUrl,
    mime_type: 'image/webp',
    bucket_name: 'website-media',
    file_size_bytes: 42000,
    category: 'uploads',
    tags: [],
    visibility: 'public',
    project_id: null,
    uploaded_by: null,
    is_deleted: false,
    created_at: '2026-01-01T00:00:00.000Z',
  };

  const refsExcludingSection = findMediaReferencesInCms(
    sharedUrl,
    { sectionMedia: [sectionItem], mediaAssets: [libraryItem] },
    { sectionMediaId: 'sm-1' }
  );
  assert.equal(refsExcludingSection.length, 1);
  assert.equal(
    isMediaUrlReferencedElsewhere(
      sharedUrl,
      { sectionMedia: [sectionItem], mediaAssets: [libraryItem] },
      { sectionMediaId: 'sm-1' }
    ),
    true
  );

  // When both are excluded, no remaining references exist -> safe to delete from storage
  assert.equal(
    isMediaUrlReferencedElsewhere(
      sharedUrl,
      { sectionMedia: [sectionItem], mediaAssets: [libraryItem] },
      { sectionMediaId: 'sm-1', assetId: 'asset-1' }
    ),
    false
  );

  const dupByFileName = findDuplicateMediaMatch(
    { fileName: 'banner.webp', sectionKey: 'about_agency' },
    [sectionItem],
    [libraryItem]
  );
  assert.deepEqual(dupByFileName, {
    kind: 'section',
    title: 'Agency Banner',
    reason: 'filename',
  });
});

test('cross-tab CMS storage key constants remain aligned', () => {
  assert.equal(CMS_LOCAL_OVERRIDES_KEY, 'nitrox_cms_table_overrides_v1');
  assert.equal(CMS_LOCAL_DELETED_IDS_KEY, 'nitrox_cms_deleted_ids_v1');
  assert.equal(CMS_LOCAL_SETTINGS_KEY, 'nitrox_cms_site_settings_override_v1');
});
