import { supabase, isSupabaseConfigured } from '../lib/supabase';
import type { SiteSettings } from '../types/database';
import {
  WEBSITE_MEDIA_BUCKET,
  normalizeBucketId,
  resolveWebsiteMediaUrl,
} from './storageHelper';
import { invalidateQueryCache } from './queryCache';
import {
  packMemberExtendedProfileForStorage,
  unpackMemberExtendedProfile,
} from './memberProfile';

export const CMS_SYNC_CHANNEL_NAME = 'nitrox_cms_sync_v1';
export const CMS_LOCAL_OVERRIDES_KEY = 'nitrox_cms_table_overrides_v1';
export const CMS_LOCAL_DELETED_IDS_KEY = 'nitrox_cms_deleted_ids_v1';
export const CMS_LOCAL_SETTINGS_KEY = 'nitrox_cms_site_settings_override_v1';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Core tables verified present in the live Supabase PostgREST schema.
 * Optional/upgraded tables (`website_section_media`, `site_video_animations`,
 * `service_orders`, etc.) are routed directly to PostgREST only when reported
 * available via `nitrox_schema_capabilities` in `site_settings`, eliminating 404 PGRST205 spam.
 */
export const CORE_LIVE_TABLES = new Set<string>([
  'site_settings',
  'services',
  'projects',
  'team_members',
  'testimonials',
  'asset_library',
  'navigation_items',
  'pages',
  'page_sections',
  'app_releases',
  'contact_enquiries',
  'job_openings',
  'job_applications',
  'activity_logs',
  'agency_admin_roles',
  'user_roles',
  'project_categories',
  'departments',
  'faqs',
]);

export const OPTIONAL_UPGRADED_TABLES = new Set<string>([
  'website_section_media',
  'site_video_animations',
  'service_orders',
  'specialist_bookings',
  'order_messages',
  'order_deliverables',
  'quotations',
  'department_tasks',
  'admin_auth_events',
  'admin_role_allowlist',
  'demo_projects',
  'skills',
  'skill_categories',
  'certificates',
  'experience_milestones',
  'achievements',
  'blog_posts',
  'agency_solutions',
  'media_assets',
  'service_categories',
  'development_sections',
  'orbit_stack_settings',
  'case_studies',
  'promotional_campaigns',
  'promotional_ads',
  'about_agency_cms',
  'about_agency_media',
  'project_media',
  'project_customization_requests',
  'team_member_skills',
  'team_member_projects',
  'team_member_experiences',
  'team_member_education',
  'team_member_social_links',
  'asset_version_history',
  'careers',
  'faq_categories',
]);

const schemaCapabilitiesState: Record<string, boolean> = {};
const missingTablesCache = new Set<string>();

export function setLiveSchemaCapabilities(
  caps: Record<string, unknown> | null | undefined
): void {
  if (!caps || typeof caps !== 'object') return;
  for (const [key, val] of Object.entries(caps)) {
    const enabled = Boolean(val);
    schemaCapabilitiesState[key] = enabled;
    if (enabled) {
      missingTablesCache.delete(key);
    }
  }
}

export function getLiveSchemaCapabilities(): Record<string, boolean> {
  return { ...schemaCapabilitiesState };
}

export function markTableMissingInLiveDb(table: string): void {
  missingTablesCache.add(table);
  schemaCapabilitiesState[table] = false;
}

export function resetSchemaCapabilitiesForTest(): void {
  for (const key of Object.keys(schemaCapabilitiesState)) {
    delete schemaCapabilitiesState[key];
  }
  missingTablesCache.clear();
}

export function isTableAvailableInLiveDb(table: string): boolean {
  if (missingTablesCache.has(table)) return false;
  if (table in schemaCapabilitiesState) {
    return schemaCapabilitiesState[table] === true;
  }
  if (CORE_LIVE_TABLES.has(table)) return true;
  if (OPTIONAL_UPGRADED_TABLES.has(table)) return false;
  return false;
}

export function isUuidString(value: string | null | undefined): boolean {
  return Boolean(value && UUID_REGEX.test(value.trim()));
}

/**
 * Pure helper: validates that a PostgREST write actually affected at least 1 row.
 * PostgREST returns `{ data: null, error: null }` or `{ data: [], error: null }`
 * when RLS denies an UPDATE or DELETE — never treat 0 affected rows as success!
 */
export function verifyMutationAffectedRow<T>(
  operation: 'insert' | 'update' | 'delete' | 'upsert',
  table: string,
  result: { data?: T | T[] | null; error?: { message: string; code?: string } | null }
): { ok: true; data: T } | { ok: false; error: string } {
  if (result.error) {
    const rawMsg = result.error.message || 'Unknown database error';
    const isRls =
      result.error.code === '42501' ||
      rawMsg.toLowerCase().includes('row-level security') ||
      rawMsg.toLowerCase().includes('permission denied');
    return {
      ok: false,
      error: isRls
        ? `Permission denied by Supabase RLS on public.${table} (${operation}). Verify your admin role in public.agency_admin_roles and apply Migration 021 in Supabase SQL Editor. Details: ${rawMsg}`
        : rawMsg,
    };
  }

  if (Array.isArray(result.data)) {
    if (result.data.length === 0) {
      return {
        ok: false,
        error: `Database ${operation} affected 0 rows in public.${table}. Supabase RLS policy blocked the write or the target record does not exist. Apply Migration 021 and verify your active admin session.`,
      };
    }
    return { ok: true, data: result.data[0] };
  }

  if (result.data === null || result.data === undefined) {
    return {
      ok: false,
      error: `Database ${operation} returned no persisted row for public.${table}. Supabase RLS policy blocked the write or the target record was not found. Apply Migration 021 and verify your active admin session.`,
    };
  }

  return { ok: true, data: result.data };
}

/**
 * Pure helper: merges a partial settings update into the existing remote
 * `global_site_settings` JSONB object so updating one section (e.g. home sections,
 * animations, footer, or contact channels) NEVER wipes sibling settings fields.
 */
export function mergeSiteSettingsPatch(
  existingRemote: Record<string, unknown> | null | undefined,
  patch: Record<string, unknown>,
  nowIso: string = new Date().toISOString()
): Record<string, unknown> {
  const base: Record<string, unknown> =
    existingRemote && typeof existingRemote === 'object' ? { ...existingRemote } : {};
  const cleanedPatch: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(patch)) {
    if (key === 'id') continue;
    if (value !== undefined) {
      cleanedPatch[key] = value;
    }
  }
  return {
    ...base,
    ...cleanedPatch,
    updated_at: nowIso,
  };
}

/**
 * Pure helper: merges a single upserted row into an existing remote KV array
 * (`cms_collection_<table>`) without clobbering sibling records saved by other admins.
 */
export function mergeRowIntoRemoteCollection(
  remoteRows: Record<string, unknown>[],
  nextRow: Record<string, unknown>
): Record<string, unknown>[] {
  const targetId = String(nextRow.id || '');
  const list = Array.isArray(remoteRows) ? [...remoteRows] : [];
  if (!targetId) return list;
  const idx = list.findIndex((item) => String(item.id || '') === targetId);
  if (idx >= 0) {
    list[idx] = { ...list[idx], ...nextRow };
  } else {
    list.push(nextRow);
  }
  return list;
}

/**
 * Pure helper: extracts fields that exist in `extendedPayload` (or raw input)
 * but are absent from `liveCorePayload`, so extended metadata can be persisted
 * cleanly in Supabase `site_settings` (`cms_ext_<table>`) when live DB columns
 * haven't been added yet.
 */
export function extractExtendedColumnOverlay(
  fullPayload: Record<string, unknown>,
  liveCorePayload: Record<string, unknown>
): Record<string, unknown> {
  const coreKeys = new Set(Object.keys(liveCorePayload));
  const overlay: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(fullPayload)) {
    if (k === 'id' || k === 'created_at' || k === 'updated_at') continue;
    if (!coreKeys.has(k) && v !== undefined) {
      overlay[k] = v;
    }
  }
  return overlay;
}

/**
 * Broadcasts a live CMS synchronization event across all open tabs and the current window
 * so the public website immediately invalidates cache and refreshes published content.
 */
export function broadcastCmsUpdate(table: string, action: string): void {
  invalidateQueryCache();
  if (typeof window === 'undefined') return;
  const payload = {
    table,
    action,
    timestamp: Date.now(),
  };
  try {
    window.localStorage.setItem('nitrox_cms_last_mutation_ts', String(payload.timestamp));
  } catch {
    // ignore storage quota errors
  }
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const channel = new BroadcastChannel(CMS_SYNC_CHANNEL_NAME);
      channel.postMessage(payload);
      channel.close();
    }
  } catch {
    // ignore BroadcastChannel errors
  }
  try {
    window.dispatchEvent(new CustomEvent('nitrox:cms-updated', { detail: payload }));
  } catch {
    // ignore event errors
  }
}

/**
 * Clears stale browser-local CMS overrides from earlier builds whenever Supabase is
 * connected, ensuring browser `localStorage` never masks authoritative Supabase state.
 */
export function clearLegacyLocalCmsOverrides(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(CMS_LOCAL_SETTINGS_KEY);
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (
        k &&
        (k.startsWith(`${CMS_LOCAL_OVERRIDES_KEY}:`) ||
          k.startsWith(`${CMS_LOCAL_DELETED_IDS_KEY}:`))
      ) {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) {
      window.localStorage.removeItem(k);
    }
  } catch {
    // ignore storage access errors
  }
}

/**
 * Offline-only local overrides (used ONLY when Supabase is NOT configured).
 * When Supabase IS configured, `localStorage` is never used to mask DB state.
 */
export function getLocalTableOverrides(table: string): Record<string, unknown>[] {
  if (isSupabaseConfigured || typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(`${CMS_LOCAL_OVERRIDES_KEY}:${table}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function setLocalTableOverrides(
  table: string,
  rows: Record<string, unknown>[]
): void {
  if (isSupabaseConfigured || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      `${CMS_LOCAL_OVERRIDES_KEY}:${table}`,
      JSON.stringify(rows)
    );
  } catch {
    // ignore
  }
}

export function upsertLocalTableOverrideRow(
  table: string,
  row: Record<string, unknown>
): void {
  if (isSupabaseConfigured) return;
  const id = String(row.id || '');
  if (!id) return;
  const list = getLocalTableOverrides(table);
  const idx = list.findIndex((item) => String(item.id) === id);
  if (idx >= 0) {
    list[idx] = { ...list[idx], ...row };
  } else {
    list.push(row);
  }
  setLocalTableOverrides(table, list);
}

export function removeLocalTableOverrideRow(table: string, id: string): void {
  if (isSupabaseConfigured) return;
  const list = getLocalTableOverrides(table).filter(
    (item) => String(item.id) !== String(id)
  );
  setLocalTableOverrides(table, list);
}

/**
 * Offline-only deleted IDs tracker (never overrides Supabase when connected).
 */
export function getDeletedRecordIds(table: string): Set<string> {
  if (isSupabaseConfigured || typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(`${CMS_LOCAL_DELETED_IDS_KEY}:${table}`);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr.map(String) : []);
  } catch {
    return new Set();
  }
}

export function markRecordIdDeleted(table: string, id: string): void {
  if (isSupabaseConfigured || typeof window === 'undefined' || !id) return;
  const set = getDeletedRecordIds(table);
  set.add(String(id));
  try {
    window.localStorage.setItem(
      `${CMS_LOCAL_DELETED_IDS_KEY}:${table}`,
      JSON.stringify(Array.from(set))
    );
  } catch {
    // ignore
  }
  removeLocalTableOverrideRow(table, id);
}

/**
 * Normalizes a raw database row from any live Supabase table so both legacy/live column
 * names (`title`, `url`, `full_description`, `short_description`, `project_status`,
 * `technologies`, `avatar_url`, `client_name`, `message`, `enquiry_status`, `bucket_name`)
 * and unified frontend column names (`name`, `href`, `detailed_description`, `summary`,
 * `status`, `tech_stack`, `profile_image`, `author_name`, `quote`, `bucket_id`) are present,
 * and all storage media references resolve cleanly to the `website-media` bucket.
 */
export function normalizeRowFromLiveDb(
  table: string,
  raw: Record<string, unknown>
): Record<string, unknown> {
  const row: Record<string, unknown> = { ...raw };

  switch (table) {
    case 'navigation_items': {
      const href = String(row.href || row.url || '/');
      row.href = href;
      row.url = href;
      row.location = String(row.location || 'both');
      row.is_external = Boolean(row.is_external);
      break;
    }
    case 'services': {
      const name = String(row.name || row.title || '');
      row.name = name;
      row.title = name;
      row.icon_name = String(row.icon_name || row.icon || 'Code2');
      row.icon = row.icon_name;
      row.detailed_description =
        row.detailed_description ?? row.full_description ?? null;
      row.full_description = row.detailed_description;
      if (row.cover_image) {
        row.cover_image = resolveWebsiteMediaUrl(String(row.cover_image));
      }
      if (row.video_url) {
        row.video_url = resolveWebsiteMediaUrl(String(row.video_url));
      }
      const delivs = Array.isArray(row.deliverables)
        ? row.deliverables
        : Array.isArray(row.features)
        ? row.features
        : [];
      row.deliverables = delivs;
      row.features = delivs;
      row.client_benefits = Array.isArray(row.client_benefits)
        ? row.client_benefits
        : [];
      row.technologies = Array.isArray(row.technologies) ? row.technologies : [];
      row.cta_label = String(row.cta_label || 'Order This Service');
      row.cta_href = String(row.cta_href || '/order');
      break;
    }
    case 'projects':
    case 'demo_projects': {
      const name = String(row.name || row.title || '');
      row.name = name;
      row.title = name;
      const summary = String(row.summary || row.short_description || '');
      row.summary = summary;
      row.short_description = summary;
      row.tagline = String(row.tagline || summary || '');
      const desc = row.description ?? row.full_description ?? null;
      row.description = desc;
      row.full_description = desc;
      const status = String(row.status || row.project_status || 'live');
      row.status = status;
      row.project_status = status;
      if (row.cover_image) {
        row.cover_image = resolveWebsiteMediaUrl(String(row.cover_image));
      }
      if (row.video_url) {
        row.video_url = resolveWebsiteMediaUrl(String(row.video_url));
      }
      const tech = Array.isArray(row.tech_stack)
        ? row.tech_stack
        : Array.isArray(row.technologies)
        ? row.technologies
        : [];
      row.tech_stack = tech;
      row.technologies = tech;
      row.features = Array.isArray(row.features) ? row.features : [];
      row.key_outcomes = Array.isArray(row.key_outcomes) ? row.key_outcomes : [];
      const rawGallery = Array.isArray(row.gallery_images)
        ? row.gallery_images
        : Array.isArray(row.gallery)
        ? row.gallery
        : [];
      row.gallery_images = rawGallery.map((img) => resolveWebsiteMediaUrl(String(img)));
      row.gallery = row.gallery_images;
      if (row.video_poster_url) {
        row.video_poster_url = resolveWebsiteMediaUrl(String(row.video_poster_url));
      }
      if (Array.isArray(row.design_previews)) {
        row.design_previews = row.design_previews.map((img) =>
          resolveWebsiteMediaUrl(String(img))
        );
      }
      row.is_hidden = Boolean(row.is_hidden);
      row.publish_status =
        row.publish_status === 'draft' || row.is_published === false
          ? 'draft'
          : 'published';
      row.display_order = Number(row.display_order) || 1;
      break;
    }
    case 'team_members': {
      // Unpack any embedded `_ext` metadata stored inside `social_links` on pre-migration DBs
      const sl =
        row.social_links && typeof row.social_links === 'object'
          ? (row.social_links as Record<string, unknown>)
          : {};
      const embeddedExt =
        sl._ext && typeof sl._ext === 'object'
          ? (sl._ext as Record<string, unknown>)
          : {};
      if (!row.department && embeddedExt.department) row.department = embeddedExt.department;
      if ((!Array.isArray(row.skills) || row.skills.length === 0) && Array.isArray(embeddedExt.skills)) {
        row.skills = embeddedExt.skills;
      }
      if ((!Array.isArray(row.tools) || row.tools.length === 0) && Array.isArray(embeddedExt.tools)) {
        row.tools = embeddedExt.tools;
      }
      if (!row.experience_summary && embeddedExt.experience_summary) {
        row.experience_summary = embeddedExt.experience_summary;
      }
      if (!row.intro_video_url && embeddedExt.intro_video_url) {
        row.intro_video_url = embeddedExt.intro_video_url;
      }
      if (!row.admin_role_key && embeddedExt.admin_role_key) {
        row.admin_role_key = embeddedExt.admin_role_key;
      }
      if (!row.authorized_email && embeddedExt.authorized_email) {
        row.authorized_email = embeddedExt.authorized_email;
      }
      if ((!Array.isArray(row.project_slugs) || row.project_slugs.length === 0) && Array.isArray(embeddedExt.project_slugs)) {
        row.project_slugs = embeddedExt.project_slugs;
      }
      if (row.is_leadership === undefined && typeof embeddedExt.is_leadership === 'boolean') {
        row.is_leadership = embeddedExt.is_leadership;
      }
      if (row.is_published === undefined && typeof embeddedExt.is_published === 'boolean') {
        row.is_published = embeddedExt.is_published;
      }
      if (row.display_order === undefined && typeof embeddedExt.display_order === 'number') {
        row.display_order = embeddedExt.display_order;
      }

      const name = String(row.name || row.full_name || '');
      row.name = name;
      row.full_name = name;
      const pos = String(row.position || row.role_title || '');
      row.position = pos;
      row.role_title = pos;
      const rawImg = row.profile_image || row.avatar_url || null;
      const resolvedImg = rawImg ? resolveWebsiteMediaUrl(String(rawImg)) : null;
      row.profile_image = resolvedImg;
      row.avatar_url = resolvedImg;
      if (row.intro_video_url) {
        row.intro_video_url = resolveWebsiteMediaUrl(String(row.intro_video_url));
      }
      if (!row.spotlight_meta && sl._spotlight && typeof sl._spotlight === 'object') {
        row.spotlight_meta = sl._spotlight;
      }
      row.department = String(row.department || 'Programming & SEO');
      row.skills = Array.isArray(row.skills) ? row.skills : [];
      row.tools = Array.isArray(row.tools) ? row.tools : [];

      const unpackedProfile = unpackMemberExtendedProfile(row);
      if (!row.specialist_slug && unpackedProfile.specialist_slug) {
        row.specialist_slug = unpackedProfile.specialist_slug;
      }
      if (!row.short_intro && unpackedProfile.short_intro) {
        row.short_intro = unpackedProfile.short_intro;
      }
      if (!row.full_bio && unpackedProfile.full_bio) {
        row.full_bio = unpackedProfile.full_bio;
      }
      if (!row.member_status && unpackedProfile.member_status) {
        row.member_status = unpackedProfile.member_status;
      }
      if ((!Array.isArray(row.professional_focus) || row.professional_focus.length === 0) && unpackedProfile.professional_focus) {
        row.professional_focus = unpackedProfile.professional_focus;
      }
      if ((!Array.isArray(row.responsibilities) || row.responsibilities.length === 0) && unpackedProfile.responsibilities) {
        row.responsibilities = unpackedProfile.responsibilities;
      }
      if ((!Array.isArray(row.areas_of_interest) || row.areas_of_interest.length === 0) && unpackedProfile.areas_of_interest) {
        row.areas_of_interest = unpackedProfile.areas_of_interest;
      }
      if (!row.section_visibility && unpackedProfile.section_visibility) {
        row.section_visibility = unpackedProfile.section_visibility;
      }
      if (row.show_public_email === undefined && unpackedProfile.show_public_email !== undefined) {
        row.show_public_email = unpackedProfile.show_public_email;
      }
      if ((!Array.isArray(row.skill_items) || row.skill_items.length === 0) && unpackedProfile.skill_items) {
        row.skill_items = unpackedProfile.skill_items;
      }
      if ((!Array.isArray(row.project_associations) || row.project_associations.length === 0) && unpackedProfile.project_associations) {
        row.project_associations = unpackedProfile.project_associations;
      }
      if ((!Array.isArray(row.experiences) || row.experiences.length === 0) && unpackedProfile.experiences) {
        row.experiences = unpackedProfile.experiences;
      }
      if ((!Array.isArray(row.education_entries) || row.education_entries.length === 0) && unpackedProfile.education_entries) {
        row.education_entries = unpackedProfile.education_entries;
      }
      if ((!Array.isArray(row.social_link_items) || row.social_link_items.length === 0) && unpackedProfile.social_link_items) {
        row.social_link_items = unpackedProfile.social_link_items;
      }
      break;
    }
    case 'testimonials': {
      const author = String(row.author_name || row.client_name || '');
      row.author_name = author;
      row.client_name = author;
      const quote = String(row.quote || row.message || row.content || '');
      row.quote = quote;
      row.message = quote;
      row.author_role = String(row.author_role || row.client_role || 'Verified Client');
      if (row.avatar_url) {
        row.avatar_url = resolveWebsiteMediaUrl(String(row.avatar_url));
      }
      break;
    }
    case 'certificates': {
      const rawCertUrl = row.file_url || row.image_url || row.certificate_url || null;
      if (rawCertUrl) {
        const resolvedCertUrl = resolveWebsiteMediaUrl(String(rawCertUrl), WEBSITE_MEDIA_BUCKET);
        row.file_url = resolvedCertUrl;
        row.image_url = resolvedCertUrl;
        row.certificate_url = resolvedCertUrl;
      } else {
        row.file_url = null;
      }
      row.expiration_date = row.expiration_date ? String(row.expiration_date) : null;
      const certUrlStr = typeof row.file_url === 'string' ? row.file_url : '';
      const isPdfUrl =
        certUrlStr.startsWith('data:application/pdf') ||
        /\.pdf(\?.*)?$/i.test(certUrlStr);
      if (isPdfUrl) {
        row.file_type = 'pdf';
      } else if (!row.file_type || !['image', 'pdf', 'link'].includes(String(row.file_type))) {
        row.file_type = certUrlStr ? 'image' : row.verification_url ? 'link' : 'image';
      }
      row.team_member_id = row.team_member_id ? String(row.team_member_id).trim() : null;
      row.team_member_name = row.team_member_name ? String(row.team_member_name).trim() : null;
      row.team_member_slug = row.team_member_slug ? String(row.team_member_slug).trim() : null;
      break;
    }
    case 'experience_milestones':
    case 'development_sections': {
      if (row.image_url) {
        row.image_url = resolveWebsiteMediaUrl(String(row.image_url), WEBSITE_MEDIA_BUCKET);
      }
      break;
    }
    case 'blog_posts': {
      if (row.cover_image) {
        row.cover_image = resolveWebsiteMediaUrl(String(row.cover_image), WEBSITE_MEDIA_BUCKET);
      }
      break;
    }
    case 'agency_solutions': {
      const summary = String(row.summary || row.description || '');
      row.summary = summary;
      row.description = summary;
      const specialist = String(row.specialist_name || row.target_audience || 'NITROX Specialist Team');
      row.specialist_name = specialist;
      row.target_audience = String(row.target_audience || specialist);
      const delivs = Array.isArray(row.deliverables)
        ? row.deliverables
        : Array.isArray(row.key_deliverables)
        ? row.key_deliverables
        : [];
      row.deliverables = delivs;
      row.key_deliverables = delivs;
      row.technologies = Array.isArray(row.technologies) ? row.technologies : [];
      if (row.cover_image) {
        row.cover_image = resolveWebsiteMediaUrl(String(row.cover_image), WEBSITE_MEDIA_BUCKET);
      }
      break;
    }
    case 'skills': {
      if (row.custom_icon_url) {
        row.custom_icon_url = resolveWebsiteMediaUrl(String(row.custom_icon_url));
      }
      break;
    }
    case 'site_video_animations': {
      if (row.video_url) {
        row.video_url = resolveWebsiteMediaUrl(String(row.video_url));
      }
      if (row.mobile_video_url) {
        row.mobile_video_url = resolveWebsiteMediaUrl(String(row.mobile_video_url));
      }
      if (row.poster_url) {
        row.poster_url = resolveWebsiteMediaUrl(String(row.poster_url));
      }
      if (row.fallback_image_url) {
        row.fallback_image_url = resolveWebsiteMediaUrl(String(row.fallback_image_url));
      }
      break;
    }
    case 'contact_enquiries': {
      const st = String(row.status || row.enquiry_status || 'new');
      row.status = st;
      row.enquiry_status = st;
      break;
    }
    case 'asset_library':
    case 'media_assets': {
      const title = String(row.title || row.name || row.file_name || 'Asset');
      row.title = title;
      row.name = title;
      row.file_name = String(row.file_name || row.name || title);
      const storagePath = String(row.storage_path || row.file_path || '');
      row.storage_path = storagePath;
      row.file_path = storagePath;
      const bucket = normalizeBucketId(
        String(row.bucket_id || row.bucket_name || WEBSITE_MEDIA_BUCKET),
        row.is_public === false || row.visibility === 'private'
      );
      row.bucket_id = bucket;
      row.bucket_name = bucket;
      const rawUrl = String(row.file_url || row.public_url || storagePath || '');
      const resolvedUrl = rawUrl ? resolveWebsiteMediaUrl(rawUrl, bucket) : '';
      row.file_url = resolvedUrl;
      row.public_url = resolvedUrl;
      row.mobile_media_url = row.mobile_media_url
        ? resolveWebsiteMediaUrl(String(row.mobile_media_url), bucket)
        : null;
      row.file_type = String(
        row.file_type ||
          (typeof row.mime_type === 'string' && row.mime_type.startsWith('image/')
            ? 'image'
            : typeof row.mime_type === 'string' && row.mime_type.startsWith('video/')
            ? 'video'
            : 'document')
      );
      row.description = row.description ? String(row.description) : '';
      row.alt_text = row.alt_text ? String(row.alt_text) : '';
      row.folder = String(row.folder || row.category || 'uploads');
      row.section_key = row.section_key ? String(row.section_key) : null;
      row.related_project_id = row.related_project_id ? String(row.related_project_id) : null;
      row.related_service_id = row.related_service_id ? String(row.related_service_id) : null;
      row.department_role = row.department_role ? String(row.department_role) : null;
      row.tags = Array.isArray(row.tags) ? row.tags : [];
      row.used_in = Array.isArray(row.used_in) ? row.used_in : [];
      row.is_deleted = Boolean(row.is_deleted);
      row.deleted_at = row.deleted_at ? String(row.deleted_at) : null;
      row.file_size_bytes = Number(row.file_size_bytes ?? row.file_size) || 0;
      row.is_public = row.is_public !== false && row.visibility !== 'private';
      break;
    }
    case 'website_section_media': {
      const bucket = normalizeBucketId(
        String(row.bucket_name || WEBSITE_MEDIA_BUCKET),
        false
      );
      row.bucket_name = bucket;
      if (row.media_url) {
        row.media_url = resolveWebsiteMediaUrl(String(row.media_url), bucket);
      }
      if (row.mobile_media_url) {
        row.mobile_media_url = resolveWebsiteMediaUrl(String(row.mobile_media_url), bucket);
      }
      if (row.thumbnail_url) {
        row.thumbnail_url = resolveWebsiteMediaUrl(String(row.thumbnail_url), bucket);
      }
      row.file_name = row.file_name ? String(row.file_name) : row.title ? String(row.title) : null;
      row.related_project_id = row.related_project_id ? String(row.related_project_id) : null;
      row.related_service_id = row.related_service_id ? String(row.related_service_id) : null;
      row.is_published = row.is_published !== false;
      row.is_primary = Boolean(row.is_primary);
      row.is_deleted = Boolean(row.is_deleted);
      row.display_order = Number(row.display_order) || 1;
      break;
    }
    default:
      break;
  }

  return row;
}

/**
 * Prepares two candidate payloads for writing to a Supabase table:
 * 1. `extendedPayload`: contains both modern and legacy columns (succeeds once Migration 021 is applied).
 * 2. `liveCorePayload`: contains strictly the exact columns verified to exist in the current
 *    live database (`yoazcgwmbxsswtsyuhug.supabase.co`) so writes succeed even before DDL upgrade!
 */
export function buildAdaptivePayloads(
  table: string,
  input: Record<string, unknown>
): {
  extendedPayload: Record<string, unknown>;
  liveCorePayload: Record<string, unknown>;
} {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input)) {
    if (k !== 'id' && k !== 'created_at' && v !== undefined) {
      clean[k] = v;
    }
  }

  switch (table) {
    case 'navigation_items': {
      const urlVal = String(clean.href || clean.url || '/');
      const liveCorePayload: Record<string, unknown> = {
        label: String(clean.label || 'Link'),
        url: urlVal,
        display_order: Number(clean.display_order) || 1,
        is_published: clean.is_published !== false,
      };
      const extendedPayload: Record<string, unknown> = {
        ...liveCorePayload,
        href: urlVal,
        location: String(clean.location || 'both'),
        is_external: Boolean(clean.is_external),
      };
      return { extendedPayload, liveCorePayload };
    }

    case 'services': {
      const titleVal = String(clean.name || clean.title || 'Service');
      const fullDesc = clean.detailed_description ?? clean.full_description ?? null;
      const featuresVal = Array.isArray(clean.deliverables)
        ? clean.deliverables
        : Array.isArray(clean.features)
        ? clean.features
        : [];
      const iconVal = String(clean.icon_name || clean.icon || 'Code2');
      const liveCorePayload: Record<string, unknown> = {
        title: titleVal,
        slug: String(clean.slug || titleVal.toLowerCase().replace(/[^a-z0-9]+/g, '-')),
        short_description: String(clean.short_description || ''),
        full_description: fullDesc,
        icon: iconVal,
        features: featuresVal,
        is_featured: Boolean(clean.is_featured),
        is_published: clean.is_published !== false,
        display_order: Number(clean.display_order) || 1,
        updated_at: new Date().toISOString(),
      };
      const extendedPayload: Record<string, unknown> = {
        ...liveCorePayload,
        name: titleVal,
        tagline: clean.tagline || null,
        category_id: clean.category_id || null,
        icon_name: iconVal,
        cover_image: clean.cover_image || null,
        video_url: clean.video_url || null,
        detailed_description: fullDesc,
        deliverables: featuresVal,
        client_benefits: Array.isArray(clean.client_benefits)
          ? clean.client_benefits
          : [],
        technologies: Array.isArray(clean.technologies) ? clean.technologies : [],
        cta_label: clean.cta_label || 'Order This Service',
        cta_href: clean.cta_href || '/order',
      };
      return { extendedPayload, liveCorePayload };
    }

    case 'projects': {
      const titleVal = String(clean.name || clean.title || 'Project');
      const shortDesc = String(clean.summary || clean.short_description || clean.tagline || '');
      const fullDesc = clean.description ?? clean.full_description ?? null;
      const statusVal = String(clean.status || clean.project_status || 'live');
      const techVal = Array.isArray(clean.tech_stack)
        ? clean.tech_stack
        : Array.isArray(clean.technologies)
        ? clean.technologies
        : [];
      const galleryVal = Array.isArray(clean.gallery_images)
        ? clean.gallery_images
        : Array.isArray(clean.gallery)
        ? clean.gallery
        : [];
      const liveCorePayload: Record<string, unknown> = {
        category_id:
          typeof clean.category_id === 'string' &&
          /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(clean.category_id)
            ? clean.category_id
            : null,
        title: titleVal,
        slug: String(clean.slug || titleVal.toLowerCase().replace(/[^a-z0-9]+/g, '-')),
        short_description: shortDesc,
        full_description: fullDesc,
        project_status: statusVal,
        cover_image: clean.cover_image || null,
        gallery: galleryVal,
        live_url: clean.live_url || null,
        github_url: clean.github_url || null,
        technologies: techVal,
        is_featured: Boolean(clean.is_featured),
        is_published: clean.is_published !== false,
        updated_at: new Date().toISOString(),
      };
      const extendedPayload: Record<string, unknown> = {
        ...liveCorePayload,
        name: titleVal,
        tagline: clean.tagline || shortDesc,
        summary: shortDesc,
        description: fullDesc,
        status: statusVal,
        tech_stack: techVal,
        category_name: clean.category_name || null,
        assigned_member_name: clean.assigned_member_name || null,
        assigned_department: clean.assigned_department || clean.department || null,
        objectives: clean.objectives || null,
        completion_date: clean.completion_date || null,
        development_process: clean.development_process || null,
        frontend_technologies: Array.isArray(clean.frontend_technologies) ? clean.frontend_technologies : [],
        backend_technologies: Array.isArray(clean.backend_technologies) ? clean.backend_technologies : [],
        database_technologies: Array.isArray(clean.database_technologies) ? clean.database_technologies : [],
        frameworks_libraries: Array.isArray(clean.frameworks_libraries) ? clean.frameworks_libraries : [],
        tools_software: Array.isArray(clean.tools_software) ? clean.tools_software : [],
        development_skills: Array.isArray(clean.development_skills) ? clean.development_skills : [],
        integrations: Array.isArray(clean.integrations) ? clean.integrations : [],
        responsive_support: clean.responsive_support || null,
        security_features: Array.isArray(clean.security_features) ? clean.security_features : [],
        project_results: Array.isArray(clean.project_results) ? clean.project_results : [],
        performance_notes: clean.performance_notes || null,
        problem_statement: clean.problem_statement || null,
        solution_architecture: clean.solution_architecture || null,
        features: Array.isArray(clean.features) ? clean.features : [],
        key_outcomes: Array.isArray(clean.key_outcomes) ? clean.key_outcomes : [],
        gallery_images: galleryVal,
        design_previews: Array.isArray(clean.design_previews) ? clean.design_previews : [],
        attachments: Array.isArray(clean.attachments) ? clean.attachments : [],
        video_url: clean.video_url || null,
        video_poster_url: clean.video_poster_url || null,
        youtube_url: clean.youtube_url || null,
        demo_preview_url: clean.demo_preview_url || null,
        demo_url: clean.demo_url || null,
        download_url: clean.download_url || null,
        client_review_quote: clean.client_review_quote || null,
        client_review_author: clean.client_review_author || null,
        client_review_role: clean.client_review_role || null,
        client_region: clean.client_region || 'Global',
        release_year: clean.release_year || '2026',
        is_hidden: Boolean(clean.is_hidden),
        publish_status: clean.publish_status === 'draft' || clean.is_published === false ? 'draft' : 'published',
        display_order: Number(clean.display_order) || 1,
      };
      return { extendedPayload, liveCorePayload };
    }

    case 'project_categories': {
      const nameVal = String(clean.name || 'Category');
      const liveCorePayload: Record<string, unknown> = {
        name: nameVal,
        slug: String(clean.slug || nameVal.toLowerCase().replace(/[^a-z0-9]+/g, '-')),
        description: clean.description || null,
        display_order: Number(clean.display_order) || 1,
      };
      const extendedPayload: Record<string, unknown> = {
        ...liveCorePayload,
        technologies: Array.isArray(clean.technologies) ? clean.technologies : [],
        is_published: clean.is_published !== false,
        updated_at: new Date().toISOString(),
      };
      return { extendedPayload, liveCorePayload };
    }

    case 'team_members': {
      const nameVal = String(clean.name || clean.full_name || 'Specialist');
      const posVal = String(clean.position || clean.role_title || 'Department Lead');
      const avatarVal = clean.profile_image || clean.avatar_url || null;
      const baseSocialLinks: Record<string, unknown> =
        clean.social_links && typeof clean.social_links === 'object'
          ? { ...(clean.social_links as Record<string, unknown>) }
          : {};
      // Embed extended metadata inside social_links._ext so live 9-column team_members
      // preserves department, skills, tools, bio summary, and intro video directly in PostgreSQL!
      const packedProfile = packMemberExtendedProfileForStorage(clean);
      const socialLinksWithExt: Record<string, unknown> = {
        ...baseSocialLinks,
        ...(typeof clean.portfolio_url === 'string' && clean.portfolio_url.trim()
          ? { portfolio: clean.portfolio_url.trim(), website: clean.portfolio_url.trim() }
          : {}),
        ...(clean.show_public_email && typeof clean.public_contact_email === 'string' && clean.public_contact_email.trim()
          ? { email: clean.public_contact_email.trim() }
          : {}),
        ...(typeof clean.public_phone === 'string' && clean.public_phone.trim()
          ? { phone: clean.public_phone.trim() }
          : {}),
        ...(typeof clean.public_whatsapp === 'string' && clean.public_whatsapp.trim()
          ? { whatsapp: clean.public_whatsapp.trim() }
          : {}),
        ...(clean.spotlight_meta && typeof clean.spotlight_meta === 'object'
          ? { _spotlight: clean.spotlight_meta }
          : {}),
        _profile: packedProfile,
        _ext: {
          department: clean.department || 'Programming & SEO',
          skills: Array.isArray(clean.skills) ? clean.skills : [],
          tools: Array.isArray(clean.tools) ? clean.tools : [],
          experience_summary: clean.experience_summary || null,
          project_slugs: Array.isArray(clean.project_slugs) ? clean.project_slugs : [],
          intro_video_url: clean.intro_video_url || null,
          admin_role_key: clean.admin_role_key || null,
          authorized_email: clean.authorized_email || null,
          portfolio_url: clean.portfolio_url || null,
          public_contact_email: clean.public_contact_email || null,
          public_phone: clean.public_phone || null,
          public_whatsapp: clean.public_whatsapp || null,
        },
      };
      const liveCorePayload: Record<string, unknown> = {
        name: nameVal,
        position: posVal,
        biography: clean.biography ?? clean.bio ?? null,
        avatar_url: avatarVal,
        social_links: socialLinksWithExt,
        display_order: Number(clean.display_order) || 1,
        is_published: clean.is_published !== false,
      };
      const extendedPayload: Record<string, unknown> = {
        ...liveCorePayload,
        department: clean.department || 'Programming & SEO',
        profile_image: avatarVal,
        skills: Array.isArray(clean.skills) ? clean.skills : [],
        tools: Array.isArray(clean.tools) ? clean.tools : [],
        experience_summary: clean.experience_summary || null,
        project_slugs: Array.isArray(clean.project_slugs) ? clean.project_slugs : [],
        intro_video_url: clean.intro_video_url || null,
        admin_role_key: clean.admin_role_key || null,
        authorized_email: clean.authorized_email || null,
        specialist_slug: clean.specialist_slug || null,
        portfolio_url: clean.portfolio_url || null,
        public_contact_email: clean.public_contact_email || null,
        public_phone: clean.public_phone || null,
        public_whatsapp: clean.public_whatsapp || null,
        short_intro: clean.short_intro || null,
        full_bio: clean.full_bio || null,
        member_status: clean.member_status || null,
        professional_focus: Array.isArray(clean.professional_focus) ? clean.professional_focus : [],
        responsibilities: Array.isArray(clean.responsibilities) ? clean.responsibilities : [],
        areas_of_interest: Array.isArray(clean.areas_of_interest) ? clean.areas_of_interest : [],
        section_visibility: clean.section_visibility || packedProfile.section_visibility,
        show_public_email: Boolean(clean.show_public_email),
        updated_at: new Date().toISOString(),
      };
      return { extendedPayload, liveCorePayload };
    }

    case 'testimonials': {
      const clientVal = String(clean.author_name || clean.client_name || 'Verified Client');
      const msgVal = String(clean.quote || clean.message || '');
      const liveCorePayload: Record<string, unknown> = {
        client_name: clientVal,
        company_name: clean.company_name || null,
        message: msgVal,
        rating: clean.rating ? Number(clean.rating) : 5,
        avatar_url: clean.avatar_url || null,
        display_order: Number(clean.display_order) || 1,
        is_published: clean.is_published !== false,
      };
      const extendedPayload: Record<string, unknown> = {
        ...liveCorePayload,
        author_name: clientVal,
        author_role: clean.author_role || null,
        project_name: clean.project_name || null,
        quote: msgVal,
      };
      return { extendedPayload, liveCorePayload };
    }

    case 'faqs': {
      const liveCorePayload: Record<string, unknown> = {
        question: String(clean.question || ''),
        answer: String(clean.answer || ''),
        category: String(clean.category || 'General'),
        display_order: Number(clean.display_order) || 1,
        is_published: clean.is_published !== false,
      };
      const extendedPayload: Record<string, unknown> = {
        ...liveCorePayload,
        ...(clean.category_id ? { category_id: clean.category_id } : {}),
      };
      return { extendedPayload, liveCorePayload };
    }

    case 'contact_enquiries': {
      const stVal = String(clean.status || clean.enquiry_status || 'new');
      const liveCorePayload: Record<string, unknown> = {
        ...(clean.name ? { name: clean.name } : {}),
        ...(clean.email ? { email: clean.email } : {}),
        ...(clean.phone !== undefined ? { phone: clean.phone } : {}),
        ...(clean.subject !== undefined ? { subject: clean.subject } : {}),
        ...(clean.message ? { message: clean.message } : {}),
        enquiry_status: stVal,
        ...(clean.admin_notes !== undefined ? { admin_notes: clean.admin_notes } : {}),
      };
      const extendedPayload: Record<string, unknown> = {
        ...liveCorePayload,
        status: stVal,
      };
      return { extendedPayload, liveCorePayload };
    }

    case 'certificates': {
      const rawCertUrl = clean.file_url || clean.image_url || clean.certificate_url || null;
      const resolvedUrl = rawCertUrl
        ? resolveWebsiteMediaUrl(String(rawCertUrl), WEBSITE_MEDIA_BUCKET)
        : null;
      const urlStr = resolvedUrl || '';
      const isPdfUrl =
        urlStr.startsWith('data:application/pdf') ||
        /\.pdf(\?.*)?$/i.test(urlStr);
      const inferredFileType = isPdfUrl
        ? 'pdf'
        : clean.file_type === 'pdf' ||
          clean.file_type === 'link' ||
          clean.file_type === 'image'
        ? clean.file_type
        : !urlStr && clean.verification_url
        ? 'link'
        : 'image';
      const teamMemberId =
        clean.team_member_id && String(clean.team_member_id).trim()
          ? String(clean.team_member_id).trim()
          : null;
      const teamMemberName =
        clean.team_member_name && String(clean.team_member_name).trim()
          ? String(clean.team_member_name).trim()
          : null;
      const teamMemberSlug =
        clean.team_member_slug && String(clean.team_member_slug).trim()
          ? String(clean.team_member_slug).trim()
          : null;
      const liveCorePayload: Record<string, unknown> = {
        title: String(clean.title || 'Verified Certificate').trim(),
        issuing_organization: String(clean.issuing_organization || 'Accredited Organization').trim(),
        category: String(clean.category || 'Programming'),
        issue_date: clean.issue_date ? String(clean.issue_date).trim() : null,
        credential_id: clean.credential_id ? String(clean.credential_id).trim() : null,
        file_url: resolvedUrl,
        file_type: inferredFileType,
        verification_url: clean.verification_url ? String(clean.verification_url).trim() : null,
        description: clean.description ? String(clean.description).trim() : null,
        display_order: Number(clean.display_order) || 1,
        is_published: clean.is_published !== false,
      };
      const extendedPayload: Record<string, unknown> = {
        ...liveCorePayload,
        expiration_date: clean.expiration_date ? String(clean.expiration_date).trim() : null,
        team_member_id: teamMemberId,
        team_member_name: teamMemberName,
        team_member_slug: teamMemberSlug,
        updated_at: new Date().toISOString(),
      };
      return { extendedPayload, liveCorePayload };
    }

    case 'asset_library':
    case 'media_assets': {
      const nameVal = String(clean.title || clean.name || clean.file_name || 'Asset');
      const pathVal = String(clean.storage_path || clean.file_path || clean.file_url || '');
      const bucketVal = normalizeBucketId(
        String(clean.bucket_id || clean.bucket_name || WEBSITE_MEDIA_BUCKET),
        clean.visibility === 'private' || clean.is_public === false
      );
      const resolvedUrl = resolveWebsiteMediaUrl(
        String(clean.public_url || clean.file_url || pathVal),
        bucketVal
      );
      const liveCorePayload: Record<string, unknown> = {
        name: nameVal,
        category: String(clean.category || clean.folder || 'uploads'),
        bucket_name: bucketVal,
        storage_path: pathVal,
        file_size_bytes: Number(clean.file_size_bytes ?? clean.file_size) || 0,
        mime_type: String(clean.mime_type || 'application/octet-stream'),
        description: clean.description ? String(clean.description) : '',
        visibility: clean.visibility || (clean.is_public === false ? 'private' : 'public'),
      };
      const extendedPayload: Record<string, unknown> = {
        ...liveCorePayload,
        title: nameVal,
        file_name: String(clean.file_name || nameVal),
        file_url: resolvedUrl,
        public_url: resolvedUrl,
        mobile_media_url: clean.mobile_media_url
          ? resolveWebsiteMediaUrl(String(clean.mobile_media_url), bucketVal)
          : null,
        alt_text: clean.alt_text ? String(clean.alt_text) : '',
        folder: String(clean.folder || clean.category || 'uploads'),
        section_key: clean.section_key ? String(clean.section_key) : null,
        related_project_id: clean.related_project_id ? String(clean.related_project_id) : null,
        related_service_id: clean.related_service_id ? String(clean.related_service_id) : null,
        department_role: clean.department_role ? String(clean.department_role) : null,
        tags: Array.isArray(clean.tags) ? clean.tags : [],
        used_in: Array.isArray(clean.used_in) ? clean.used_in : [],
        asset_category: clean.asset_category ? String(clean.asset_category) : null,
        aspect_ratio: clean.aspect_ratio ? String(clean.aspect_ratio) : null,
        width_px: typeof clean.width_px === 'number' ? clean.width_px : null,
        height_px: typeof clean.height_px === 'number' ? clean.height_px : null,
        source_type: clean.source_type ? String(clean.source_type) : null,
        ai_model: clean.ai_model ? String(clean.ai_model) : null,
        ai_prompt: clean.ai_prompt ? String(clean.ai_prompt) : null,
        version_number: typeof clean.version_number === 'number' ? clean.version_number : 1,
        is_deleted: Boolean(clean.is_deleted),
        deleted_at: clean.deleted_at || null,
        file_type: String(clean.file_type || 'image'),
        updated_at: new Date().toISOString(),
      };
      return { extendedPayload, liveCorePayload };
    }

    case 'website_section_media': {
      const bucketVal = normalizeBucketId(String(clean.bucket_name || WEBSITE_MEDIA_BUCKET), false);
      const urlVal = resolveWebsiteMediaUrl(String(clean.media_url || ''), bucketVal);
      const mobileUrlVal = clean.mobile_media_url
        ? resolveWebsiteMediaUrl(String(clean.mobile_media_url), bucketVal)
        : null;
      const thumbVal = clean.thumbnail_url
        ? resolveWebsiteMediaUrl(String(clean.thumbnail_url), bucketVal)
        : null;
      const liveCorePayload: Record<string, unknown> = {
        section_key: String(clean.section_key || 'homepage_hero'),
        slot_key: String(clean.slot_key || 'primary'),
        title: String(clean.title || 'Section Media'),
        description: clean.description ? String(clean.description) : '',
        alt_text: clean.alt_text ? String(clean.alt_text) : '',
        media_type: String(clean.media_type || 'image'),
        media_url: urlVal,
        thumbnail_url: thumbVal,
        bucket_name: bucketVal,
        storage_path: clean.storage_path ? String(clean.storage_path) : null,
        mime_type: String(clean.mime_type || 'image/webp'),
        file_size_bytes: Number(clean.file_size_bytes) || 0,
        is_published: clean.is_published !== false,
        is_primary: Boolean(clean.is_primary),
        display_order: Number(clean.display_order) || 1,
        is_deleted: Boolean(clean.is_deleted),
        deleted_at: clean.deleted_at || null,
        updated_at: new Date().toISOString(),
      };
      const extendedPayload: Record<string, unknown> = {
        ...liveCorePayload,
        file_name: clean.file_name ? String(clean.file_name) : String(clean.title || 'Section Media'),
        mobile_media_url: mobileUrlVal,
        related_project_id: clean.related_project_id ? String(clean.related_project_id) : null,
        related_service_id: clean.related_service_id ? String(clean.related_service_id) : null,
        asset_category: clean.asset_category ? String(clean.asset_category) : null,
        aspect_ratio: clean.aspect_ratio ? String(clean.aspect_ratio) : null,
        width_px: typeof clean.width_px === 'number' ? clean.width_px : null,
        height_px: typeof clean.height_px === 'number' ? clean.height_px : null,
        source_type: clean.source_type ? String(clean.source_type) : null,
        ai_model: clean.ai_model ? String(clean.ai_model) : null,
        ai_prompt: clean.ai_prompt ? String(clean.ai_prompt) : null,
        version_number: typeof clean.version_number === 'number' ? clean.version_number : 1,
      };
      return { extendedPayload, liveCorePayload };
    }

    case 'agency_solutions': {
      const titleVal = String(clean.title || 'Agency Solution').trim();
      const summaryVal = String(clean.summary || clean.description || '').trim();
      const specialistVal = String(clean.specialist_name || clean.target_audience || 'Madhu').trim();
      const delivsVal = Array.isArray(clean.deliverables)
        ? clean.deliverables
        : Array.isArray(clean.key_deliverables)
        ? clean.key_deliverables
        : [];
      const coverVal = clean.cover_image
        ? resolveWebsiteMediaUrl(String(clean.cover_image), WEBSITE_MEDIA_BUCKET)
        : null;
      const liveCorePayload: Record<string, unknown> = {
        title: titleVal,
        slug: String(clean.slug || titleVal.toLowerCase().replace(/[^a-z0-9]+/g, '-')),
        department: String(clean.department || 'Programming & SEO'),
        specialist_name: specialistVal,
        tagline: clean.tagline ? String(clean.tagline) : '',
        summary: summaryVal,
        problem_solved: clean.problem_solved ? String(clean.problem_solved) : '',
        deliverables: delivsVal,
        technologies: Array.isArray(clean.technologies) ? clean.technologies : [],
        icon_name: String(clean.icon_name || 'Layers'),
        cover_image: coverVal,
        cta_label: String(clean.cta_label || 'Order This Solution'),
        display_order: Number(clean.display_order) || 1,
        is_featured: clean.is_featured !== false,
        is_published: clean.is_published !== false,
      };
      const extendedPayload: Record<string, unknown> = {
        ...liveCorePayload,
        description: summaryVal,
        target_audience: clean.target_audience ? String(clean.target_audience) : specialistVal,
        key_deliverables: delivsVal,
        updated_at: new Date().toISOString(),
      };
      return { extendedPayload, liveCorePayload };
    }

    case 'development_sections': {
      const titleVal = String(clean.title || 'Engineering Module').trim();
      const liveCorePayload: Record<string, unknown> = {
        title: titleVal,
        slug: String(clean.slug || titleVal.toLowerCase().replace(/[^a-z0-9]+/g, '-')),
        short_description: String(clean.short_description || ''),
        full_description: clean.full_description ? String(clean.full_description) : '',
        icon: String(clean.icon || 'Code2'),
        image_url: clean.image_url
          ? resolveWebsiteMediaUrl(String(clean.image_url), WEBSITE_MEDIA_BUCKET)
          : null,
        technologies: Array.isArray(clean.technologies) ? clean.technologies : [],
        highlights: Array.isArray(clean.highlights) ? clean.highlights : [],
        display_order: Number(clean.display_order) || 1,
        is_published: clean.is_published !== false,
      };
      return { extendedPayload: liveCorePayload, liveCorePayload };
    }

    case 'experience_milestones': {
      const liveCorePayload: Record<string, unknown> = {
        title: String(clean.title || 'Milestone').trim(),
        period_label: String(clean.period_label || 'Phase'),
        description: String(clean.description || ''),
        category: String(clean.category || 'Engineering'),
        icon: String(clean.icon || 'Rocket'),
        image_url: clean.image_url
          ? resolveWebsiteMediaUrl(String(clean.image_url), WEBSITE_MEDIA_BUCKET)
          : null,
        display_order: Number(clean.display_order) || 1,
        is_published: clean.is_published !== false,
      };
      const extendedPayload: Record<string, unknown> = {
        ...liveCorePayload,
        updated_at: new Date().toISOString(),
      };
      return { extendedPayload, liveCorePayload };
    }

    default:
      return { extendedPayload: clean, liveCorePayload: clean };
  }
}

/**
 * Verifies an active Supabase authenticated session before allowing any Admin write.
 */
async function ensureAuthenticatedAdminSession(): Promise<
  { ok: true; userId: string } | { ok: false; error: string }
> {
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, error: 'Supabase client is not configured.' };
  }
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.user?.id) {
    return {
      ok: false,
      error:
        'Authentication required: Your Supabase admin session is missing or expired. Please sign in again.',
    };
  }
  return { ok: true, userId: data.session.user.id };
}

/**
 * Reads a JSON value stored in `public.site_settings` by `setting_key`.
 */
async function readSiteSettingsKey(
  settingKey: string
): Promise<{ ok: boolean; value: unknown; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, value: null, error: 'Supabase client is not configured.' };
  }
  const res = await supabase
    .from('site_settings')
    .select('setting_value')
    .eq('setting_key', settingKey)
    .maybeSingle();

  if (res.error) {
    return { ok: false, value: null, error: res.error.message };
  }
  return {
    ok: true,
    value: (res.data as Record<string, unknown> | null)?.setting_value ?? null,
  };
}

/**
 * Writes a key-value entry into `public.site_settings` and STRICTLY verifies
 * that Supabase returned the persisted row (catching silent RLS rejections!).
 */
async function writeSiteSettingsKeyVerified(
  settingKey: string,
  settingValue: unknown
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, error: 'Supabase client is not configured.' };
  }

  const now = new Date().toISOString();
  const res = await supabase
    .from('site_settings')
    .upsert(
      {
        setting_key: settingKey,
        setting_value: settingValue,
        is_public: true,
        updated_at: now,
      },
      { onConflict: 'setting_key' }
    )
    .select('setting_key')
    .maybeSingle();

  const verified = verifyMutationAffectedRow('upsert', `site_settings[${settingKey}]`, res);
  if (!verified.ok) {
    return { ok: false, error: verified.error };
  }
  return { ok: true };
}

/**
 * Persists a single upserted row into `public.site_settings` (`cms_collection_<table>`)
 * by FIRST reading the authoritative remote array, merging the row, and strictly
 * verifying the Supabase upsert succeeded.
 */
async function upsertRowInRemoteSiteSettingsKv(
  table: string,
  row: Record<string, unknown>
): Promise<{ ok: boolean; error?: string }> {
  const key = `cms_collection_${table}`;
  const existing = await readSiteSettingsKey(key);
  if (!existing.ok) {
    return {
      ok: false,
      error: `Failed to read existing remote ${table} records from Supabase: ${existing.error}`,
    };
  }
  const currentList = Array.isArray(existing.value)
    ? (existing.value as Record<string, unknown>[])
    : [];
  const nextList = mergeRowIntoRemoteCollection(currentList, row);
  return writeSiteSettingsKeyVerified(key, nextList);
}

/**
 * Removes a row ID from `cms_collection_<table>` if present, and records a remote
 * deletion tombstone in `cms_deleted_ids_<table>` so deleted baseline or KV items
 * remain permanently deleted across all browsers, devices, and public visitors.
 */
async function persistRemoteDeletionInSiteSettingsKv(
  table: string,
  id: string,
  requireRowExistedInKv: boolean
): Promise<{ ok: boolean; removedFromKv: boolean; error?: string }> {
  const collKey = `cms_collection_${table}`;
  const existing = await readSiteSettingsKey(collKey);
  if (!existing.ok) {
    return {
      ok: false,
      removedFromKv: false,
      error: `Failed to read remote ${table} collection: ${existing.error}`,
    };
  }

  let removedFromKv = false;
  if (Array.isArray(existing.value)) {
    const prevList = existing.value as Record<string, unknown>[];
    const nextList = prevList.filter((item) => String(item.id || '') !== String(id));
    if (nextList.length !== prevList.length) {
      const writeCollRes = await writeSiteSettingsKeyVerified(collKey, nextList);
      if (!writeCollRes.ok) {
        return { ok: false, removedFromKv: false, error: writeCollRes.error };
      }
      removedFromKv = true;
    }
  }

  // Record persistent remote tombstone in Supabase `site_settings`
  const delKey = `cms_deleted_ids_${table}`;
  const delExisting = await readSiteSettingsKey(delKey);
  const delSet = new Set<string>(
    Array.isArray(delExisting.value) ? delExisting.value.map(String) : []
  );
  const alreadyTombstoned = delSet.has(String(id));
  delSet.add(String(id));

  if (requireRowExistedInKv && !removedFromKv && alreadyTombstoned) {
    return {
      ok: false,
      removedFromKv: false,
      error: `Record "${id}" was not found in public.${table}.`,
    };
  }

  const tombRes = await writeSiteSettingsKeyVerified(delKey, Array.from(delSet));
  if (!tombRes.ok) {
    return { ok: false, removedFromKv, error: tombRes.error };
  }

  // Also clean up any extended column overlay entry for this record
  const extKey = `cms_ext_${table}`;
  const extExisting = await readSiteSettingsKey(extKey);
  if (
    extExisting.ok &&
    extExisting.value &&
    typeof extExisting.value === 'object' &&
    !Array.isArray(extExisting.value) &&
    id in (extExisting.value as Record<string, unknown>)
  ) {
    const nextExt = { ...(extExisting.value as Record<string, unknown>) };
    delete nextExt[id];
    await writeSiteSettingsKeyVerified(extKey, nextExt);
  }

  return { ok: true, removedFromKv };
}

/**
 * Persists extended column values (columns not yet DDL-migrated on the live table)
 * inside `site_settings` under `cms_ext_<table>`, keyed by record UUID.
 */
async function persistExtendedOverlayToSupabase(
  table: string,
  recordId: string,
  overlay: Record<string, unknown>
): Promise<{ ok: boolean; error?: string }> {
  if (!recordId || Object.keys(overlay).length === 0) {
    return { ok: true };
  }
  const extKey = `cms_ext_${table}`;
  const existing = await readSiteSettingsKey(extKey);
  const map: Record<string, Record<string, unknown>> =
    existing.ok &&
    existing.value &&
    typeof existing.value === 'object' &&
    !Array.isArray(existing.value)
      ? { ...(existing.value as Record<string, Record<string, unknown>>) }
      : {};
  map[recordId] = {
    ...(map[recordId] || {}),
    ...overlay,
  };
  return writeSiteSettingsKeyVerified(extKey, map);
}

/**
 * Executes a verified Create or Update against a Supabase table:
 * 1. Verifies active authenticated Admin session (fails immediately if unauthenticated).
 * 2. Attempts `extendedPayload` on the live relational table first with `.select('*').maybeSingle()`.
 * 3. If Supabase reports an unknown column (`42703` / `PGRST204`), retries with `liveCorePayload`
 *    and persists any extended column values to Supabase `site_settings` (`cms_ext_<table>`).
 * 4. STRICTLY checks that at least 1 row was returned/affected — NEVER returns fake success
 *    when RLS blocks an UPDATE/INSERT (`data: null, error: null`)!
 * 5. For unmigrated optional tables (`PGRST205`), merges cleanly into remote `cms_collection_<table>`
 *    in Supabase `site_settings` and verifies the commit succeeded.
 * 6. Broadcasts a live CMS cache invalidation event ONLY after Supabase confirms persistence.
 */
export async function executeAdaptiveUpsert(
  table: string,
  payload: Record<string, unknown>,
  existingId?: string
): Promise<{
  success: boolean;
  data?: Record<string, unknown>;
  error?: string;
}> {
  const isBaselineSyntheticId = Boolean(existingId && !isUuidString(existingId));
  const effectiveDbId = existingId && !isBaselineSyntheticId ? existingId : undefined;
  const { extendedPayload, liveCorePayload } = buildAdaptivePayloads(table, payload);

  if (!isSupabaseConfigured || !supabase) {
    return {
      success: false,
      error: 'Supabase is not configured. Check VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.',
    };
  }

  const authCheck = await ensureAuthenticatedAdminSession();
  if (!authCheck.ok) {
    return { success: false, error: authCheck.error };
  }

  // If the table has not been DDL-migrated on the live project, persist directly to verified Supabase KV
  if (!isTableAvailableInLiveDb(table)) {
    const kvRow = normalizeRowFromLiveDb(table, {
      ...payload,
      id: existingId || crypto.randomUUID(),
      created_at: (payload.created_at as string) || new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
    const kvSave = await upsertRowInRemoteSiteSettingsKv(table, kvRow);
    if (!kvSave.ok) {
      return { success: false, error: kvSave.error };
    }
    clearLegacyLocalCmsOverrides();
    broadcastCmsUpdate(table, existingId ? 'update' : 'create');
    return { success: true, data: kvRow };
  }

  let usedCoreFallback = false;
  let res = effectiveDbId
    ? await supabase
        .from(table)
        .update(extendedPayload)
        .eq('id', effectiveDbId)
        .select('*')
        .maybeSingle()
    : await supabase.from(table).insert(extendedPayload).select('*').maybeSingle();

  // Retry with liveCorePayload if an optional extended column hasn't been migrated yet
  if (
    res.error &&
    (res.error.code === '42703' ||
      res.error.code === 'PGRST204' ||
      res.error.message.toLowerCase().includes('column') ||
      res.error.message.toLowerCase().includes('schema cache'))
  ) {
    usedCoreFallback = true;
    res = effectiveDbId
      ? await supabase
          .from(table)
          .update(liveCorePayload)
          .eq('id', effectiveDbId)
          .select('*')
          .maybeSingle()
      : await supabase.from(table).insert(liveCorePayload).select('*').maybeSingle();
  }

  // If the table itself hasn't been created in Supabase yet (PGRST205), persist in verified site_settings KV
  if (
    res.error &&
    (res.error.code === 'PGRST205' ||
      res.error.message.toLowerCase().includes('could not find the table'))
  ) {
    markTableMissingInLiveDb(table);
    const fallbackRow = normalizeRowFromLiveDb(table, {
      ...payload,
      id: existingId || crypto.randomUUID(),
      created_at: (payload.created_at as string) || new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
    const kvSave = await upsertRowInRemoteSiteSettingsKv(table, fallbackRow);
    if (!kvSave.ok) {
      return { success: false, error: kvSave.error };
    }
    clearLegacyLocalCmsOverrides();
    broadcastCmsUpdate(table, existingId ? 'update' : 'create');
    return { success: true, data: fallbackRow };
  }

  // STRICT ROW VERIFICATION: Never accept `{ data: null, error: null }` (silent RLS block)!
  const verified = verifyMutationAffectedRow<Record<string, unknown>>(
    effectiveDbId ? 'update' : 'insert',
    table,
    res
  );
  if (!verified.ok) {
    return { success: false, error: verified.error };
  }

  const persistedId = String(verified.data.id || effectiveDbId || '');
  if (!persistedId) {
    return {
      success: false,
      error: `Database write to public.${table} did not return a valid record ID.`,
    };
  }

  // If liveCorePayload fallback was used, persist unmigrated extended fields into Supabase site_settings
  if (usedCoreFallback) {
    const extOverlay = extractExtendedColumnOverlay(extendedPayload, liveCorePayload);
    if (Object.keys(extOverlay).length > 0) {
      const extSave = await persistExtendedOverlayToSupabase(table, persistedId, extOverlay);
      if (!extSave.ok) {
        // Core fields committed to PostgreSQL, but report clearly if extended overlay failed
        console.warn(`[NITROX CMS] Extended column overlay notice (${table}):`, extSave.error);
      }
    }
  }

  // If this edit promoted a synthetic baseline ID (e.g. `svc-1`, `proj-1`) into a real DB UUID row,
  // tombstone the old synthetic ID in Supabase so visitors don't see duplicates!
  if (isBaselineSyntheticId && existingId) {
    await persistRemoteDeletionInSiteSettingsKv(table, existingId, false);
  }

  const savedRow = normalizeRowFromLiveDb(table, {
    ...(usedCoreFallback ? extendedPayload : {}),
    ...verified.data,
    id: persistedId,
  });

  clearLegacyLocalCmsOverrides();
  broadcastCmsUpdate(table, existingId ? 'update' : 'create');
  return { success: true, data: savedRow };
}

/**
 * Executes a verified Delete against a Supabase table:
 * 1. Verifies active authenticated Admin session.
 * 2. On live relational tables with UUID IDs, calls `.delete().eq('id', id).select('id')`
 *    and STRICTLY verifies >= 1 row was deleted in PostgreSQL (catching silent RLS denials!).
 * 3. For synthetic baseline IDs or unmigrated KV tables, removes from `cms_collection_<table>`
 *    and persists a verified remote tombstone in `cms_deleted_ids_<table>` in Supabase.
 * 4. Broadcasts cache invalidation ONLY after Supabase confirms the deletion.
 */
export async function executeAdaptiveDelete(
  table: string,
  id: string
): Promise<{ success: boolean; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      success: false,
      error: 'Supabase is not configured. Check VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.',
    };
  }

  const authCheck = await ensureAuthenticatedAdminSession();
  if (!authCheck.ok) {
    return { success: false, error: authCheck.error };
  }

  const isUuid = isUuidString(id);
  let deletedFromRelationalTable = false;

  if (isUuid && isTableAvailableInLiveDb(table)) {
    const res = await supabase.from(table).delete().eq('id', id).select('id');
    if (res.error) {
      if (
        res.error.code === 'PGRST205' ||
        res.error.message.toLowerCase().includes('could not find the table')
      ) {
        markTableMissingInLiveDb(table);
      } else {
        const verified = verifyMutationAffectedRow('delete', table, res);
        return { success: false, error: verified.ok ? undefined : verified.error };
      }
    } else if (Array.isArray(res.data) && res.data.length > 0) {
      deletedFromRelationalTable = true;
    } else {
      // 0 rows deleted from the relational table: check if it only lived in KV collection
      const kvCheck = await readSiteSettingsKey(`cms_collection_${table}`);
      const existsInKv =
        kvCheck.ok &&
        Array.isArray(kvCheck.value) &&
        (kvCheck.value as Record<string, unknown>[]).some(
          (item) => String(item.id || '') === String(id)
        );
      if (!existsInKv) {
        return {
          success: false,
          error: `Database delete affected 0 rows in public.${table}. Supabase RLS policy blocked deletion for your admin role or the record does not exist. Apply Migration 021 in Supabase SQL Editor.`,
        };
      }
    }
  }

  if (deletedFromRelationalTable) {
    // Clean up any extended overlay for this UUID without failing the delete if overlay doesn't exist
    const extKey = `cms_ext_${table}`;
    const extExisting = await readSiteSettingsKey(extKey);
    if (
      extExisting.ok &&
      extExisting.value &&
      typeof extExisting.value === 'object' &&
      !Array.isArray(extExisting.value) &&
      id in (extExisting.value as Record<string, unknown>)
    ) {
      const nextExt = { ...(extExisting.value as Record<string, unknown>) };
      delete nextExt[id];
      await writeSiteSettingsKeyVerified(extKey, nextExt);
    }
  } else {
    // Either non-UUID baseline item or KV-backed optional table: MUST confirm remote Supabase persistence!
    const kvDel = await persistRemoteDeletionInSiteSettingsKv(table, id, false);
    if (!kvDel.ok) {
      return { success: false, error: kvDel.error };
    }
  }

  clearLegacyLocalCmsOverrides();
  broadcastCmsUpdate(table, 'delete');
  return { success: true };
}

/**
 * Saves SiteSettings to Supabase compatibly with BOTH the live key-value schema
 * (`setting_key = 'global_site_settings'`, `setting_value = JSONB`) AND the flat-column
 * schema, with:
 * - Active admin session check
 * - Remote read-before-write merge so partial updates NEVER wipe sibling fields
 * - Strict `.select(...)` verification catching 0-row RLS rejections
 * - ZERO pre-commit `localStorage` poisoning
 */
export async function saveAdaptiveSiteSettings(
  mergedSettings: Partial<SiteSettings>
): Promise<{ success: boolean; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      success: false,
      error: 'Supabase is not configured. Check VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.',
    };
  }

  const authCheck = await ensureAuthenticatedAdminSession();
  if (!authCheck.ok) {
    return { success: false, error: authCheck.error };
  }

  const now = new Date().toISOString();
  const { id, ...settingsWithoutId } = mergedSettings as Record<string, unknown>;

  // 1. Read existing remote `global_site_settings` FIRST so partial patches never clobber sibling fields
  const existingRemoteRes = await readSiteSettingsKey('global_site_settings');
  const existingRemoteObj =
    existingRemoteRes.ok &&
    existingRemoteRes.value &&
    typeof existingRemoteRes.value === 'object' &&
    !Array.isArray(existingRemoteRes.value)
      ? (existingRemoteRes.value as Record<string, unknown>)
      : {};

  const mergedRemotePayload = mergeSiteSettingsPatch(
    existingRemoteObj,
    settingsWithoutId,
    now
  );

  // 2. Upsert into live key-value schema (`setting_key = 'global_site_settings'`) with strict row check
  const kvRes = await supabase
    .from('site_settings')
    .upsert(
      {
        setting_key: 'global_site_settings',
        setting_value: mergedRemotePayload,
        is_public: true,
        updated_at: now,
      },
      { onConflict: 'setting_key' }
    )
    .select('setting_key, setting_value')
    .maybeSingle();

  const kvVerified = verifyMutationAffectedRow('upsert', 'site_settings', kvRes);
  if (kvVerified.ok) {
    clearLegacyLocalCmsOverrides();
    broadcastCmsUpdate('site_settings', 'update');
    return { success: true };
  }

  // 3. Fallback ONLY if `site_settings` has no `setting_key` column (pure flat-column schema)
  const isMissingSettingKeyColumn =
    kvRes.error &&
    (kvRes.error.code === '42703' ||
      kvRes.error.code === 'PGRST204' ||
      kvRes.error.message.toLowerCase().includes('setting_key'));

  if (!isMissingSettingKeyColumn) {
    return { success: false, error: kvVerified.error };
  }

  const flatRes =
    id && id !== 'default-settings' && isUuidString(String(id))
      ? await supabase
          .from('site_settings')
          .update(mergedRemotePayload)
          .eq('id', id)
          .select('*')
          .maybeSingle()
      : await supabase
          .from('site_settings')
          .insert(mergedRemotePayload)
          .select('*')
          .maybeSingle();

  const flatVerified = verifyMutationAffectedRow(
    id && id !== 'default-settings' ? 'update' : 'insert',
    'site_settings',
    flatRes
  );
  if (!flatVerified.ok) {
    return { success: false, error: flatVerified.error };
  }

  clearLegacyLocalCmsOverrides();
  broadcastCmsUpdate('site_settings', 'update');
  return { success: true };
}

/**
 * Offline-only site settings cache (returns null whenever Supabase is configured
 * so stale browser `localStorage` NEVER overrides live Supabase `site_settings`).
 */
export function getLocalSiteSettingsOverride(): Partial<SiteSettings> | null {
  if (isSupabaseConfigured || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(CMS_LOCAL_SETTINGS_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
