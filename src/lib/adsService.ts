import { supabase, isSupabaseConfigured } from './supabaseClient';
import {
  isPromotionalAdCurrentlyActive,
  normalizeAdDeviceVisibility,
  normalizeAdDisplayFormat,
  normalizePromotionalAdRow,
  validatePromotionalAdDraft,
  type PromotionalAd,
  type PromotionalAdDraftInput,
} from '../utils/adsManager';
import {
  broadcastCmsUpdate,
  isTableAvailableInLiveDb,
  isUuidString,
  markTableMissingInLiveDb,
  verifyMutationAffectedRow,
} from '../utils/schemaAdapter';
import { optimizeAdPosterForUpload } from '../utils/mediaOptimization';
import {
  WEBSITE_MEDIA_BUCKET,
  uploadMediaWithFallback,
} from '../utils/storageHelper';
import { syncReliableServerTime } from './campaignService';

const ADS_KV_KEY = 'cms_collection_promotional_ads';
export const PROMOTIONAL_ADS_BUCKET = 'promotional-ads';

let rpcImpressionUnsupported = false;
let rpcClickUnsupported = false;
let extendedColumnsMissing = false;

async function readAdsFromKvSettings(): Promise<PromotionalAd[]> {
  if (!isSupabaseConfigured || !supabase) return [];
  const { data, error } = await supabase
    .from('site_settings')
    .select('setting_value')
    .eq('setting_key', ADS_KV_KEY)
    .maybeSingle();

  if (error || !data || !Array.isArray(data.setting_value)) {
    return [];
  }
  return (data.setting_value as Record<string, unknown>[]).map(normalizePromotionalAdRow);
}

async function writeAdsToKvSettings(
  ads: PromotionalAd[]
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, error: 'Supabase is not configured.' };
  }
  const res = await supabase
    .from('site_settings')
    .upsert(
      {
        setting_key: ADS_KV_KEY,
        setting_value: ads,
        is_public: true,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'setting_key' }
    )
    .select('setting_key')
    .maybeSingle();

  const verified = verifyMutationAffectedRow('upsert', 'site_settings', res);
  if (!verified.ok) {
    return { ok: false, error: verified.error };
  }
  return { ok: true };
}

/**
 * Public read: returns ONLY active, within-schedule ads.
 * Gracefully degrades without console error if Migration 034 has not been applied yet.
 */
export async function fetchPublicPromotionalAds(
  preloadedKvRows?: Record<string, unknown>[] | null
): Promise<PromotionalAd[]> {
  const { serverNowMs } = await syncReliableServerTime();
  let rawAds: PromotionalAd[] = [];

  if (isSupabaseConfigured && supabase && isTableAvailableInLiveDb('promotional_ads')) {
    const { data, error } = await supabase
      .from('promotional_ads')
      .select('*')
      .order('priority', { ascending: false })
      .order('display_order', { ascending: true });

    if (!error && Array.isArray(data)) {
      rawAds = (data as Record<string, unknown>[]).map(normalizePromotionalAdRow);
    } else if (
      error &&
      (error.code === 'PGRST205' ||
        error.code === '42P01' ||
        error.message.toLowerCase().includes('could not find the table'))
    ) {
      markTableMissingInLiveDb('promotional_ads');
    }
  }

  if (rawAds.length === 0) {
    if (Array.isArray(preloadedKvRows)) {
      rawAds = preloadedKvRows.map(normalizePromotionalAdRow);
    } else if (!isTableAvailableInLiveDb('promotional_ads')) {
      rawAds = await readAdsFromKvSettings();
    }
  }

  return rawAds.filter((ad) => isPromotionalAdCurrentlyActive(ad, serverNowMs));
}

export async function fetchAdminPromotionalAds(): Promise<{
  ads: PromotionalAd[];
  usingDirectTable: boolean;
  error?: string;
}> {
  if (!isSupabaseConfigured || !supabase) {
    return { ads: [], usingDirectTable: false, error: 'Supabase is not configured.' };
  }

  if (isTableAvailableInLiveDb('promotional_ads')) {
    const { data, error } = await supabase
      .from('promotional_ads')
      .select('*')
      .order('priority', { ascending: false })
      .order('display_order', { ascending: true })
      .order('created_at', { ascending: false });

    if (!error && Array.isArray(data)) {
      return {
        ads: (data as Record<string, unknown>[]).map(normalizePromotionalAdRow),
        usingDirectTable: true,
      };
    }

    if (
      error &&
      (error.code === 'PGRST205' ||
        error.code === '42P01' ||
        error.message.toLowerCase().includes('could not find the table'))
    ) {
      markTableMissingInLiveDb('promotional_ads');
    } else if (error) {
      return {
        ads: [],
        usingDirectTable: true,
        error: error.message,
      };
    }
  }

  const kvRows = await readAdsFromKvSettings();
  return {
    ads: kvRows.sort((a, b) => b.priority - a.priority || a.display_order - b.display_order),
    usingDirectTable: false,
  };
}

export async function uploadAdPosterFile(file: File): Promise<{
  ok: boolean;
  url?: string;
  storagePath?: string;
  error?: string;
}> {
  // Automatically compress raster posters to crisp AVIF or WebP in browser when beneficial
  const optimizedFile = await optimizeAdPosterForUpload(file);

  // Prefer dedicated promotional-ads bucket, fall back automatically to website-media/promotional-ads
  const res = await uploadMediaWithFallback(optimizedFile, {
    preferredBucket: PROMOTIONAL_ADS_BUCKET,
    folder: 'promotional-ads',
    maxSizeMb: 10,
  });

  if (res.success && res.publicUrl) {
    return {
      ok: true,
      url: res.publicUrl,
      storagePath: res.storagePath,
    };
  }

  const fallbackRes = await uploadMediaWithFallback(optimizedFile, {
    preferredBucket: WEBSITE_MEDIA_BUCKET,
    folder: 'promotional-ads',
    maxSizeMb: 10,
  });

  if (fallbackRes.success && fallbackRes.publicUrl) {
    return {
      ok: true,
      url: fallbackRes.publicUrl,
      storagePath: fallbackRes.storagePath,
    };
  }

  return {
    ok: false,
    error: fallbackRes.error || res.error || 'Could not upload ad poster image.',
  };
}

export async function savePromotionalAd(
  draft: PromotionalAdDraftInput
): Promise<{ ok: true; ad: PromotionalAd } | { ok: false; error: string }> {
  const check = validatePromotionalAdDraft(draft);
  if (!check.valid) {
    return { ok: false, error: check.error };
  }
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, error: 'Supabase is not configured.' };
  }

  const nowIso = new Date().toISOString();
  const basePayload = {
    title: draft.title.trim(),
    description: draft.description?.trim() || null,
    poster_url: draft.poster_url.trim(),
    poster_storage_path: draft.poster_storage_path?.trim() || null,
    poster_width: Math.max(1, Number(draft.poster_width) || 1080),
    poster_height: Math.max(1, Number(draft.poster_height) || 1350),
    destination_url: check.sanitizedUrl,
    cta_label: (draft.cta_label || 'Learn More').trim() || 'Learn More',
    placement: draft.placement,
    target_pages: Array.isArray(draft.target_pages)
      ? draft.target_pages.map((p) => p.trim()).filter(Boolean)
      : [],
    is_active: Boolean(draft.is_active),
    priority: Number.isFinite(Number(draft.priority)) ? Number(draft.priority) : 0,
    display_order: Number.isFinite(Number(draft.display_order))
      ? Number(draft.display_order)
      : 0,
    starts_at: draft.starts_at || null,
    ends_at: draft.ends_at || null,
    frequency: draft.frequency,
    updated_at: nowIso,
  };

  const extendedPayload = {
    ...basePayload,
    display_format: normalizeAdDisplayFormat(draft.display_format),
    device_visibility: normalizeAdDeviceVisibility(draft.device_visibility),
  };

  if (isTableAvailableInLiveDb('promotional_ads')) {
    const isUpdate = Boolean(draft.id && isUuidString(draft.id));
    const writeToTable = (rowPayload: Record<string, unknown>) =>
      isUpdate
        ? supabase!
            .from('promotional_ads')
            .update(rowPayload)
            .eq('id', draft.id!)
            .select('*')
            .single()
        : supabase!
            .from('promotional_ads')
            .insert({
              ...rowPayload,
              created_at: nowIso,
            })
            .select('*')
            .single();

    let dbRes = await writeToTable(extendedColumnsMissing ? basePayload : extendedPayload);

    // Gracefully retry without display_format / device_visibility if remote table lacks those 2 columns yet
    if (
      dbRes.error &&
      !extendedColumnsMissing &&
      (dbRes.error.code === 'PGRST204' ||
        dbRes.error.code === '42703' ||
        dbRes.error.message.toLowerCase().includes('display_format') ||
        dbRes.error.message.toLowerCase().includes('device_visibility'))
    ) {
      extendedColumnsMissing = true;
      dbRes = await writeToTable(basePayload);
    }

    if (
      dbRes.error &&
      (dbRes.error.code === 'PGRST205' ||
        dbRes.error.code === '42P01' ||
        dbRes.error.message.toLowerCase().includes('could not find the table'))
    ) {
      markTableMissingInLiveDb('promotional_ads');
    } else {
      const verified = verifyMutationAffectedRow(
        isUpdate ? 'update' : 'insert',
        'promotional_ads',
        dbRes
      );
      if (!verified.ok) {
        return { ok: false, error: verified.error };
      }
      broadcastCmsUpdate('promotional_ads', isUpdate ? 'update' : 'insert');
      return {
        ok: true,
        ad: normalizePromotionalAdRow(verified.data as Record<string, unknown>),
      };
    }
  }

  // Fallback to site_settings KV when Migration 034 is pending deployment
  const current = await readAdsFromKvSettings();
  const existingIdx = draft.id ? current.findIndex((a) => a.id === draft.id) : -1;
  const saved: PromotionalAd = normalizePromotionalAdRow({
    ...(existingIdx >= 0 ? current[existingIdx] : {}),
    ...extendedPayload,
    id:
      existingIdx >= 0
        ? current[existingIdx].id
        : typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `ad-${Date.now()}`,
    impressions_count: existingIdx >= 0 ? current[existingIdx].impressions_count : 0,
    clicks_count: existingIdx >= 0 ? current[existingIdx].clicks_count : 0,
    created_at: existingIdx >= 0 ? current[existingIdx].created_at : nowIso,
  });

  const nextList =
    existingIdx >= 0
      ? current.map((a, idx) => (idx === existingIdx ? saved : a))
      : [...current, saved];

  const kvWrite = await writeAdsToKvSettings(nextList);
  if (!kvWrite.ok) return { ok: false, error: kvWrite.error };

  broadcastCmsUpdate('promotional_ads', existingIdx >= 0 ? 'update' : 'insert');
  return { ok: true, ad: saved };
}

export async function deletePromotionalAd(
  adId: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, error: 'Supabase is not configured.' };
  }

  if (isTableAvailableInLiveDb('promotional_ads') && isUuidString(adId)) {
    const res = await supabase
      .from('promotional_ads')
      .delete()
      .eq('id', adId)
      .select('id');

    if (
      res.error &&
      (res.error.code === 'PGRST205' ||
        res.error.code === '42P01' ||
        res.error.message.toLowerCase().includes('could not find the table'))
    ) {
      markTableMissingInLiveDb('promotional_ads');
    } else {
      const verified = verifyMutationAffectedRow('delete', 'promotional_ads', res);
      if (!verified.ok) return { ok: false, error: verified.error };
      broadcastCmsUpdate('promotional_ads', 'delete');
      return { ok: true };
    }
  }

  const current = await readAdsFromKvSettings();
  const nextList = current.filter((a) => a.id !== adId);
  const kvWrite = await writeAdsToKvSettings(nextList);
  if (!kvWrite.ok) return { ok: false, error: kvWrite.error };

  broadcastCmsUpdate('promotional_ads', 'delete');
  return { ok: true };
}

export async function reorderPromotionalAds(
  orderedAds: PromotionalAd[]
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, error: 'Supabase is not configured.' };
  }

  if (isTableAvailableInLiveDb('promotional_ads')) {
    for (let i = 0; i < orderedAds.length; i += 1) {
      const ad = orderedAds[i];
      if (!isUuidString(ad.id)) continue;
      const res = await supabase
        .from('promotional_ads')
        .update({ display_order: i + 1, updated_at: new Date().toISOString() })
        .eq('id', ad.id)
        .select('id')
        .single();
      if (res.error) {
        return { ok: false, error: res.error.message };
      }
    }
    broadcastCmsUpdate('promotional_ads', 'reorder');
    return { ok: true };
  }

  const next = orderedAds.map((ad, idx) => ({
    ...ad,
    display_order: idx + 1,
    updated_at: new Date().toISOString(),
  }));
  const kvWrite = await writeAdsToKvSettings(next);
  if (!kvWrite.ok) return { ok: false, error: kvWrite.error };
  broadcastCmsUpdate('promotional_ads', 'reorder');
  return { ok: true };
}

export async function recordPromotionalAdImpression(adId: string): Promise<void> {
  if (!adId || !isSupabaseConfigured || !supabase || rpcImpressionUnsupported) return;
  if (!isTableAvailableInLiveDb('promotional_ads') || !isUuidString(adId)) return;

  try {
    const { error } = await supabase.rpc('record_ad_impression', { p_ad_id: adId });
    if (
      error &&
      (error.code === 'PGRST202' ||
        error.message.toLowerCase().includes('could not find the function'))
    ) {
      rpcImpressionUnsupported = true;
    }
  } catch {
    // Analytics must never interrupt UI
  }
}

export async function recordPromotionalAdClick(adId: string): Promise<void> {
  if (!adId || !isSupabaseConfigured || !supabase || rpcClickUnsupported) return;
  if (!isTableAvailableInLiveDb('promotional_ads') || !isUuidString(adId)) return;

  try {
    const { error } = await supabase.rpc('record_ad_click', { p_ad_id: adId });
    if (
      error &&
      (error.code === 'PGRST202' ||
        error.message.toLowerCase().includes('could not find the function'))
    ) {
      rpcClickUnsupported = true;
    }
  } catch {
    // Analytics must never interrupt UI
  }
}
