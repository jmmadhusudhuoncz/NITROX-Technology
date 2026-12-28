import { supabase, isSupabaseConfigured } from './supabaseClient';
import {
  createDefaultAboutAgencyDocument,
  normalizeAboutAgencyContent,
  normalizeAboutAgencyDocument,
  pushAboutRevisionSnapshot,
  resolveActiveAboutHeading,
  validateAboutAgencyContent,
  type AboutAgencyCmsDocument,
  type AboutAgencyContent,
  type AboutMediaAssetRecord,
} from '../utils/aboutAgencyCms';
import {
  broadcastCmsUpdate,
  isTableAvailableInLiveDb,
  markTableMissingInLiveDb,
  mergeSiteSettingsPatch,
  verifyMutationAffectedRow,
} from '../utils/schemaAdapter';
import {
  WEBSITE_MEDIA_BUCKET,
  deleteMediaFromStorage,
  uploadMediaWithFallback,
} from '../utils/storageHelper';

export const ABOUT_CMS_KV_KEY = 'cms_about_agency_v1';

async function ensureAuthenticatedAdminSession(): Promise<
  { ok: true; userId: string } | { ok: false; error: string }
> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      ok: false,
      error: 'Supabase is not configured. Check your environment variables.',
    };
  }
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.user?.id) {
    return {
      ok: false,
      error: 'Admin authentication required. Please sign in to the Main Admin Panel.',
    };
  }
  return { ok: true, userId: data.session.user.id };
}

/**
 * Extracts published About Agency CMS document from already-fetched `site_settings`
 * rows (zero extra network requests during initial homepage load).
 */
export function resolveAboutCmsFromSettingsRows(
  settingsRows: Record<string, unknown>[]
): AboutAgencyCmsDocument {
  for (const row of settingsRows) {
    if (
      row.setting_key === ABOUT_CMS_KV_KEY &&
      row.setting_value &&
      typeof row.setting_value === 'object'
    ) {
      return normalizeAboutAgencyDocument(row.setting_value);
    }
  }
  return createDefaultAboutAgencyDocument();
}

/**
 * Public fetch: returns ONLY published About Agency CMS state.
 * Uses dedicated `public.about_agency_cms` table when Migration 024 is active,
 * otherwise uses the preloaded `site_settings` row with zero 404 console errors.
 */
export async function fetchPublicAboutAgencyCms(
  preloadedSettingsRows?: Record<string, unknown>[] | null
): Promise<AboutAgencyCmsDocument> {
  if (
    isSupabaseConfigured &&
    supabase &&
    isTableAvailableInLiveDb('about_agency_cms')
  ) {
    const { data, error } = await supabase
      .from('about_agency_cms')
      .select('status, is_published, published_content, updated_at, published_at')
      .eq('slug', 'primary')
      .maybeSingle();

    if (!error && data) {
      return normalizeAboutAgencyDocument({
        ...data,
        draft_content: data.published_content,
        revision_history: [],
      });
    }
    if (
      error &&
      (error.code === 'PGRST205' ||
        error.message.toLowerCase().includes('could not find the table'))
    ) {
      markTableMissingInLiveDb('about_agency_cms');
    }
  }

  if (Array.isArray(preloadedSettingsRows)) {
    return resolveAboutCmsFromSettingsRows(preloadedSettingsRows);
  }

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('site_settings')
      .select('setting_value')
      .eq('setting_key', ABOUT_CMS_KV_KEY)
      .maybeSingle();

    if (!error && data?.setting_value) {
      return normalizeAboutAgencyDocument(data.setting_value);
    }
  }

  return createDefaultAboutAgencyDocument();
}

/**
 * Admin fetch: returns full About CMS document including draft_content & revision_history.
 */
export async function fetchAdminAboutAgencyCms(): Promise<{
  document: AboutAgencyCmsDocument;
  usingDirectTable: boolean;
  error?: string;
}> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      document: createDefaultAboutAgencyDocument(),
      usingDirectTable: false,
      error: 'Supabase is not configured.',
    };
  }

  if (isTableAvailableInLiveDb('about_agency_cms')) {
    const { data, error } = await supabase
      .from('about_agency_cms')
      .select('*')
      .eq('slug', 'primary')
      .maybeSingle();

    if (!error && data) {
      return {
        document: normalizeAboutAgencyDocument(data),
        usingDirectTable: true,
      };
    }

    if (
      error &&
      (error.code === 'PGRST205' ||
        error.message.toLowerCase().includes('could not find the table'))
    ) {
      markTableMissingInLiveDb('about_agency_cms');
    } else if (error) {
      return {
        document: createDefaultAboutAgencyDocument(),
        usingDirectTable: true,
        error: error.message,
      };
    }
  }

  const { data, error } = await supabase
    .from('site_settings')
    .select('setting_value')
    .eq('setting_key', ABOUT_CMS_KV_KEY)
    .maybeSingle();

  if (error) {
    return {
      document: createDefaultAboutAgencyDocument(),
      usingDirectTable: false,
      error: error.message,
    };
  }

  if (data?.setting_value) {
    return {
      document: normalizeAboutAgencyDocument(data.setting_value),
      usingDirectTable: false,
    };
  }

  return {
    document: createDefaultAboutAgencyDocument(),
    usingDirectTable: false,
  };
}

/**
 * Keeps core `global_site_settings` fields (`company_overview`, `mission_statement`,
 * `vision_statement`, `about_agency_pillars`) cleanly synced when About CMS is published.
 */
async function syncPublishedAboutToGlobalSiteSettings(
  publishedContent: AboutAgencyContent
): Promise<void> {
  if (!isSupabaseConfigured || !supabase) return;
  try {
    const existingRes = await supabase
      .from('site_settings')
      .select('setting_value')
      .eq('setting_key', 'global_site_settings')
      .maybeSingle();

    const existingObj =
      existingRes.data?.setting_value &&
      typeof existingRes.data.setting_value === 'object'
        ? (existingRes.data.setting_value as Record<string, unknown>)
        : {};

    const existingPillars =
      existingObj.about_agency_pillars &&
      typeof existingObj.about_agency_pillars === 'object'
        ? (existingObj.about_agency_pillars as Record<string, unknown>)
        : {};

    const activeHeading = resolveActiveAboutHeading(publishedContent);

    const merged = mergeSiteSettingsPatch(existingObj, {
      company_overview: publishedContent.introduction,
      mission_statement: publishedContent.mission_text,
      vision_statement: publishedContent.vision_text,
      about_agency_pillars: {
        ...existingPillars,
        agency_introduction: publishedContent.introduction,
        mission_statement: publishedContent.mission_text,
        vision_statement: publishedContent.vision_text,
        what_we_do: publishedContent.capabilities
          .filter((c) => c.is_visible)
          .map((c) => `${c.title}: ${c.description}`),
      },
      about_agency_headline_sync: activeHeading.title,
    });

    await supabase.from('site_settings').upsert(
      {
        setting_key: 'global_site_settings',
        setting_value: merged,
        is_public: true,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'setting_key' }
    );
  } catch {
    // Non-fatal secondary sync; primary About CMS persistence is verified separately
  }
}

async function persistAboutDocumentVerified(
  nextDoc: AboutAgencyCmsDocument,
  userId: string
): Promise<{ ok: true; document: AboutAgencyCmsDocument } | { ok: false; error: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, error: 'Supabase is not configured.' };
  }

  const normalized = normalizeAboutAgencyDocument(nextDoc);
  const nowIso = new Date().toISOString();
  const payloadDoc: AboutAgencyCmsDocument = {
    ...normalized,
    updated_at: nowIso,
  };

  let persistedDirect = false;

  if (isTableAvailableInLiveDb('about_agency_cms')) {
    const res = await supabase
      .from('about_agency_cms')
      .upsert(
        {
          slug: 'primary',
          status: payloadDoc.status,
          is_published: payloadDoc.is_published,
          published_content: payloadDoc.published_content,
          draft_content: payloadDoc.draft_content,
          revision_history: payloadDoc.revision_history,
          updated_by: userId,
          published_at: payloadDoc.published_at,
          updated_at: nowIso,
        },
        { onConflict: 'slug' }
      )
      .select('id, slug, updated_at')
      .maybeSingle();

    if (
      res.error &&
      (res.error.code === 'PGRST205' ||
        res.error.message.toLowerCase().includes('could not find the table'))
    ) {
      markTableMissingInLiveDb('about_agency_cms');
    } else {
      const verified = verifyMutationAffectedRow('upsert', 'about_agency_cms', res);
      if (!verified.ok) {
        return { ok: false, error: verified.error };
      }
      persistedDirect = true;
    }
  }

  // Always keep `site_settings` KV mirror updated & verified so zero-waterfall reads are instant
  const kvRes = await supabase
    .from('site_settings')
    .upsert(
      {
        setting_key: ABOUT_CMS_KV_KEY,
        setting_value: payloadDoc,
        is_public: true,
        updated_at: nowIso,
      },
      { onConflict: 'setting_key' }
    )
    .select('setting_key')
    .maybeSingle();

  const kvVerified = verifyMutationAffectedRow('upsert', 'site_settings', kvRes);
  if (!kvVerified.ok && !persistedDirect) {
    return { ok: false, error: kvVerified.error };
  }

  return { ok: true, document: payloadDoc };
}

/**
 * Saves draft changes to Supabase without overwriting the live published About section.
 */
export async function saveAboutAgencyDraft(
  currentDoc: AboutAgencyCmsDocument,
  draftContent: AboutAgencyContent,
  snapshotLabel?: string
): Promise<{ ok: true; document: AboutAgencyCmsDocument } | { ok: false; error: string }> {
  const auth = await ensureAuthenticatedAdminSession();
  if (!auth.ok) return auth;

  const cleanDraft = normalizeAboutAgencyContent(draftContent);
  const validation = validateAboutAgencyContent(cleanDraft);
  if (!validation.valid) {
    return { ok: false, error: validation.errors.join(' ') };
  }

  const nextHistory = snapshotLabel
    ? pushAboutRevisionSnapshot(currentDoc.revision_history, cleanDraft, snapshotLabel)
    : currentDoc.revision_history;

  const nextDoc: AboutAgencyCmsDocument = {
    ...currentDoc,
    draft_content: cleanDraft,
    revision_history: nextHistory,
    updated_at: new Date().toISOString(),
  };

  const saved = await persistAboutDocumentVerified(nextDoc, auth.userId);
  if (!saved.ok) return saved;

  broadcastCmsUpdate('about_agency_cms', 'save_draft');
  return saved;
}

/**
 * Publishes draft content live to Supabase, records a snapshot, syncs global settings,
 * and broadcasts live invalidation to all public tabs.
 */
export async function publishAboutAgencyContent(
  currentDoc: AboutAgencyCmsDocument,
  draftContent: AboutAgencyContent,
  snapshotLabel = 'Published Release'
): Promise<{ ok: true; document: AboutAgencyCmsDocument } | { ok: false; error: string }> {
  const auth = await ensureAuthenticatedAdminSession();
  if (!auth.ok) return auth;

  const cleanContent = normalizeAboutAgencyContent(draftContent);
  const validation = validateAboutAgencyContent(cleanContent);
  if (!validation.valid) {
    return { ok: false, error: validation.errors.join(' ') };
  }

  const nowIso = new Date().toISOString();
  const nextHistory = pushAboutRevisionSnapshot(
    currentDoc.revision_history,
    cleanContent,
    snapshotLabel
  );

  const nextDoc: AboutAgencyCmsDocument = {
    status: 'published',
    is_published: true,
    published_content: cleanContent,
    draft_content: cleanContent,
    revision_history: nextHistory,
    updated_at: nowIso,
    published_at: nowIso,
  };

  const saved = await persistAboutDocumentVerified(nextDoc, auth.userId);
  if (!saved.ok) return saved;

  await syncPublishedAboutToGlobalSiteSettings(cleanContent);
  broadcastCmsUpdate('about_agency_cms', 'publish');
  return saved;
}

/**
 * Toggles section published state (Publish / Unpublish) safely in Supabase.
 */
export async function setAboutAgencyPublishState(
  currentDoc: AboutAgencyCmsDocument,
  isPublished: boolean
): Promise<{ ok: true; document: AboutAgencyCmsDocument } | { ok: false; error: string }> {
  const auth = await ensureAuthenticatedAdminSession();
  if (!auth.ok) return auth;

  const nowIso = new Date().toISOString();
  const nextDoc: AboutAgencyCmsDocument = {
    ...currentDoc,
    status: isPublished ? 'published' : 'draft',
    is_published: isPublished,
    published_at: isPublished ? nowIso : currentDoc.published_at,
    updated_at: nowIso,
  };

  const saved = await persistAboutDocumentVerified(nextDoc, auth.userId);
  if (!saved.ok) return saved;

  broadcastCmsUpdate('about_agency_cms', isPublished ? 'publish' : 'unpublish');
  return saved;
}

/**
 * Uploads an About Agency showcase image to Supabase Storage (`website-media/about`),
 * automatically optimizing to WebP + companion thumbnail, verifies HTTP reachability,
 * and records metadata if `public.about_agency_media` is migrated.
 */
export async function uploadAboutAgencyImage(
  file: File,
  meta: {
    altText: string;
    caption: string;
    objectPosition: 'center' | 'top' | 'bottom' | 'left' | 'right';
  }
): Promise<{ ok: true; asset: AboutMediaAssetRecord } | { ok: false; error: string }> {
  const auth = await ensureAuthenticatedAdminSession();
  if (!auth.ok) return auth;

  const allowedTypes = new Set([
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/avif',
  ]);
  if (!allowedTypes.has(file.type)) {
    return {
      ok: false,
      error: 'Unsupported image format. Please upload JPG, PNG, WebP, or AVIF.',
    };
  }
  if (file.size > 6 * 1024 * 1024) {
    return {
      ok: false,
      error: 'Image file exceeds the 6 MB limit. Please upload a smaller image.',
    };
  }

  const upload = await uploadMediaWithFallback(file, {
    preferredBucket: WEBSITE_MEDIA_BUCKET,
    folder: 'about',
    isPrivate: false,
    maxSizeMb: 6,
    generateThumbnail: true,
  });

  if (!upload.success || !upload.publicUrl) {
    return {
      ok: false,
      error: upload.error || 'Failed to upload About showcase image to Supabase Storage.',
    };
  }

  const asset: AboutMediaAssetRecord = {
    id: `about-media-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    url: upload.publicUrl,
    thumbnail_url: upload.thumbnailUrl || null,
    storage_bucket: upload.bucketUsed || WEBSITE_MEDIA_BUCKET,
    storage_path: upload.storagePath || null,
    alt_text:
      meta.altText.trim() || 'NITROX Technology Agency Showcase Visual',
    caption:
      meta.caption.trim() || 'One Agency. Four Specialized Departments.',
    object_position: meta.objectPosition || 'center',
    is_visible: true,
    is_active: true,
    uploaded_at: new Date().toISOString(),
  };

  if (isSupabaseConfigured && supabase && isTableAvailableInLiveDb('about_agency_media')) {
    const insertRes = await supabase
      .from('about_agency_media')
      .insert({
        storage_bucket: asset.storage_bucket,
        storage_path: asset.storage_path,
        public_url: asset.url,
        thumbnail_url: asset.thumbnail_url,
        alt_text: asset.alt_text,
        caption: asset.caption,
        object_position: asset.object_position,
        is_active: true,
        is_visible: true,
        mime_type: file.type,
        file_size_bytes: file.size,
        created_by: auth.userId,
      })
      .select('id')
      .maybeSingle();

    if (
      insertRes.error &&
      (insertRes.error.code === 'PGRST205' ||
        insertRes.error.message.toLowerCase().includes('could not find the table'))
    ) {
      markTableMissingInLiveDb('about_agency_media');
    } else if (!insertRes.error && insertRes.data?.id) {
      asset.id = String(insertRes.data.id);
    }
  }

  return { ok: true, asset };
}

/**
 * Deletes an uploaded About Agency image from Supabase Storage (if stored in Supabase Storage)
 * and removes its metadata row from `public.about_agency_media` when migrated.
 */
export async function deleteAboutAgencyUploadedImage(
  asset: Pick<AboutMediaAssetRecord, 'id' | 'url' | 'storage_bucket' | 'storage_path'>
): Promise<{ ok: true } | { ok: false; error: string }> {
  const auth = await ensureAuthenticatedAdminSession();
  if (!auth.ok) return auth;

  if (asset.url && asset.url.includes('/storage/v1/object/')) {
    const deletion = asset.storage_path
      ? deleteMediaFromStorage(
          asset.storage_bucket || WEBSITE_MEDIA_BUCKET,
          asset.storage_path
        )
      : deleteMediaFromStorage(asset.url);
    await deletion.catch(() => {});
  }

  if (isSupabaseConfigured && supabase && isTableAvailableInLiveDb('about_agency_media')) {
    const delRes = await supabase
      .from('about_agency_media')
      .delete()
      .eq('public_url', asset.url);

    if (
      delRes.error &&
      (delRes.error.code === 'PGRST205' ||
        delRes.error.message.toLowerCase().includes('could not find the table'))
    ) {
      markTableMissingInLiveDb('about_agency_media');
    }
  }

  return { ok: true };
}
