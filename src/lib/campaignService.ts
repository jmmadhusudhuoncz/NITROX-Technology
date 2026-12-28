import { supabase, isSupabaseConfigured } from './supabaseClient';
import {
  autoDeactivateExpiredCampaignsList,
  calculateSecureCampaignDiscount,
  filterActivePublishedCampaigns,
  normalizeCampaignRow,
  validateCampaignDraft,
  type CampaignDraftInput,
  type SecureDiscountResult,
} from '../utils/promoCampaigns';
import {
  broadcastCmsUpdate,
  isTableAvailableInLiveDb,
  isUuidString,
  markTableMissingInLiveDb,
  verifyMutationAffectedRow,
} from '../utils/schemaAdapter';
import type { PromotionalCampaign } from '../types/database';
import { withBasePath } from '../utils/basePath';

const CAMPAIGNS_KV_KEY = 'cms_collection_promotional_campaigns';

let cachedServerOffsetMs = 0;
let lastServerSyncAt = 0;
let rpcServerTimeUnsupported = false;
let rpcDeactivateUnsupported = false;
let rpcPriceCalcUnsupported = false;

export function getReliableServerNowMs(): number {
  return Date.now() + cachedServerOffsetMs;
}

export function getCachedServerClockOffsetMs(): number {
  return cachedServerOffsetMs;
}

/**
 * Synchronizes local clock offset against authoritative server UTC time.
 * Priority 1: Supabase PostgreSQL `get_nitrox_server_time()` RPC (Migration 023).
 * Priority 2: HTTP `Date` response header from current server origin.
 */
export async function syncReliableServerTime(force = false): Promise<{
  serverNowMs: number;
  offsetMs: number;
  source: 'supabase_rpc' | 'http_date_header' | 'local_clock';
}> {
  const nowLocal = Date.now();
  if (!force && lastServerSyncAt > 0 && nowLocal - lastServerSyncAt < 60_000) {
    return {
      serverNowMs: nowLocal + cachedServerOffsetMs,
      offsetMs: cachedServerOffsetMs,
      source: rpcServerTimeUnsupported ? 'http_date_header' : 'supabase_rpc',
    };
  }

  if (
    isSupabaseConfigured &&
    supabase &&
    !rpcServerTimeUnsupported &&
    isTableAvailableInLiveDb('promotional_campaigns')
  ) {
    try {
      const t0 = Date.now();
      const { data, error } = await supabase.rpc('get_nitrox_server_time');
      const t1 = Date.now();
      if (!error && typeof data === 'string') {
        const parsed = Date.parse(data);
        if (Number.isFinite(parsed)) {
          const rttHalf = Math.round((t1 - t0) / 2);
          cachedServerOffsetMs = parsed + rttHalf - t1;
          lastServerSyncAt = t1;
          return {
            serverNowMs: t1 + cachedServerOffsetMs,
            offsetMs: cachedServerOffsetMs,
            source: 'supabase_rpc',
          };
        }
      } else if (
        error &&
        (error.code === 'PGRST202' ||
          error.message.toLowerCase().includes('could not find the function'))
      ) {
        rpcServerTimeUnsupported = true;
      }
    } catch {
      // Fall through to HTTP Date header
    }
  }

  if (typeof window !== 'undefined' && typeof fetch === 'function') {
    try {
      const t0 = Date.now();
      const resp = await fetch(`${window.location.origin}${withBasePath('/')}`, {
        method: 'HEAD',
        cache: 'no-store',
      });
      const t1 = Date.now();
      const dateHeader = resp.headers.get('date');
      if (dateHeader) {
        const parsed = Date.parse(dateHeader);
        if (Number.isFinite(parsed)) {
          const rttHalf = Math.round((t1 - t0) / 2);
          cachedServerOffsetMs = parsed + rttHalf - t1;
          lastServerSyncAt = t1;
          return {
            serverNowMs: t1 + cachedServerOffsetMs,
            offsetMs: cachedServerOffsetMs,
            source: 'http_date_header',
          };
        }
      }
    } catch {
      // Keep previous offset / local fallback
    }
  }

  lastServerSyncAt = Date.now();
  return {
    serverNowMs: Date.now() + cachedServerOffsetMs,
    offsetMs: cachedServerOffsetMs,
    source: 'local_clock',
  };
}

async function readCampaignsFromKvSettings(): Promise<PromotionalCampaign[]> {
  if (!isSupabaseConfigured || !supabase) return [];
  const { data, error } = await supabase
    .from('site_settings')
    .select('setting_value')
    .eq('setting_key', CAMPAIGNS_KV_KEY)
    .maybeSingle();

  if (error || !data || !Array.isArray(data.setting_value)) {
    return [];
  }
  return (data.setting_value as Record<string, unknown>[]).map(normalizeCampaignRow);
}

async function writeCampaignsToKvSettings(
  campaigns: PromotionalCampaign[]
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, error: 'Supabase is not configured.' };
  }
  const res = await supabase
    .from('site_settings')
    .upsert(
      {
        setting_key: CAMPAIGNS_KV_KEY,
        setting_value: campaigns,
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
 * Public read: returns ONLY currently active, published, non-expired campaigns
 * validated against reliable server time. Never returns hardcoded or expired offers.
 */
export async function fetchPublicPromotionalCampaigns(
  preloadedKvRows?: Record<string, unknown>[] | null
): Promise<{
  campaigns: PromotionalCampaign[];
  serverOffsetMs: number;
}> {
  const { serverNowMs, offsetMs } = await syncReliableServerTime();

  let rawCampaigns: PromotionalCampaign[] = [];

  if (isSupabaseConfigured && supabase && isTableAvailableInLiveDb('promotional_campaigns')) {
    const { data, error } = await supabase
      .from('promotional_campaigns')
      .select('*')
      .order('display_order', { ascending: true });

    if (!error && Array.isArray(data)) {
      rawCampaigns = (data as Record<string, unknown>[]).map(normalizeCampaignRow);
    } else if (
      error &&
      (error.code === 'PGRST205' ||
        error.message.toLowerCase().includes('could not find the table'))
    ) {
      markTableMissingInLiveDb('promotional_campaigns');
    }
  }

  if (rawCampaigns.length === 0) {
    if (Array.isArray(preloadedKvRows)) {
      rawCampaigns = preloadedKvRows.map(normalizeCampaignRow);
    } else if (!isTableAvailableInLiveDb('promotional_campaigns')) {
      rawCampaigns = await readCampaignsFromKvSettings();
    }
  }

  const activeOnly = filterActivePublishedCampaigns(rawCampaigns, serverNowMs);
  return {
    campaigns: activeOnly,
    serverOffsetMs: offsetMs,
  };
}

/**
 * Triggers server-side expiration deactivation on Supabase.
 */
export async function deactivateExpiredPromotionalCampaigns(): Promise<{
  deactivatedCount: number;
}> {
  if (!isSupabaseConfigured || !supabase) {
    return { deactivatedCount: 0 };
  }

  if (!rpcDeactivateUnsupported && isTableAvailableInLiveDb('promotional_campaigns')) {
    try {
      const { data, error } = await supabase.rpc('deactivate_expired_campaigns');
      if (!error && typeof data === 'number') {
        if (data > 0) {
          broadcastCmsUpdate('promotional_campaigns', 'expire');
        }
        return { deactivatedCount: data };
      }
      if (
        error &&
        (error.code === 'PGRST202' ||
          error.message.toLowerCase().includes('could not find the function'))
      ) {
        rpcDeactivateUnsupported = true;
      }
    } catch {
      // Ignore network/RPC unavailability
    }
  }

  // Fallback for KV store when admin is signed in
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData?.session?.user) {
      return { deactivatedCount: 0 };
    }
    const { serverNowMs } = await syncReliableServerTime();
    const existing = await readCampaignsFromKvSettings();
    const { updated, expiredIds } = autoDeactivateExpiredCampaignsList(
      existing,
      serverNowMs
    );
    if (expiredIds.length > 0) {
      const saved = await writeCampaignsToKvSettings(updated);
      if (saved.ok) {
        broadcastCmsUpdate('promotional_campaigns', 'expire');
        return { deactivatedCount: expiredIds.length };
      }
    }
  } catch {
    // Non-admin callers simply filter out expired records client-side
  }

  return { deactivatedCount: 0 };
}

/**
 * Admin read: loads ALL campaigns (draft, scheduled, active, inactive, expired)
 * and automatically deactivates any expired records.
 */
export async function fetchAdminPromotionalCampaigns(): Promise<{
  campaigns: PromotionalCampaign[];
  serverNowMs: number;
  usingDirectTable: boolean;
  error?: string;
}> {
  const { serverNowMs } = await syncReliableServerTime(true);

  if (!isSupabaseConfigured || !supabase) {
    return {
      campaigns: [],
      serverNowMs,
      usingDirectTable: false,
      error: 'Supabase is not configured.',
    };
  }

  await deactivateExpiredPromotionalCampaigns();

  if (isTableAvailableInLiveDb('promotional_campaigns')) {
    const { data, error } = await supabase
      .from('promotional_campaigns')
      .select('*')
      .order('display_order', { ascending: true })
      .order('created_at', { ascending: false });

    if (!error && Array.isArray(data)) {
      return {
        campaigns: (data as Record<string, unknown>[]).map(normalizeCampaignRow),
        serverNowMs,
        usingDirectTable: true,
      };
    }

    if (
      error &&
      (error.code === 'PGRST205' ||
        error.message.toLowerCase().includes('could not find the table'))
    ) {
      markTableMissingInLiveDb('promotional_campaigns');
    } else if (error) {
      return {
        campaigns: [],
        serverNowMs,
        usingDirectTable: true,
        error: error.message,
      };
    }
  }

  const kvRows = await readCampaignsFromKvSettings();
  const { updated, expiredIds } = autoDeactivateExpiredCampaignsList(kvRows, serverNowMs);
  if (expiredIds.length > 0) {
    await writeCampaignsToKvSettings(updated);
  }
  const sorted = [...updated].sort((a, b) => a.display_order - b.display_order);
  return {
    campaigns: sorted,
    serverNowMs,
    usingDirectTable: false,
  };
}

export async function savePromotionalCampaign(
  input: CampaignDraftInput
): Promise<{
  ok: boolean;
  campaign?: PromotionalCampaign;
  error?: string;
}> {
  const { serverNowMs } = await syncReliableServerTime(true);
  const validation = validateCampaignDraft(input, serverNowMs);
  if (!validation.valid || !validation.normalized) {
    return { ok: false, error: validation.errors[0] || 'Invalid campaign settings.' };
  }

  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, error: 'Supabase is not configured.' };
  }

  const { data: userData } = await supabase.auth.getUser();
  const userId = userData?.user?.id || null;
  if (!userId) {
    return { ok: false, error: 'You must be signed in as an administrator to manage campaigns.' };
  }

  const normalized = validation.normalized;
  const nowIso = new Date(serverNowMs).toISOString();

  if (isTableAvailableInLiveDb('promotional_campaigns')) {
    const payload = {
      title: normalized.title,
      announcement_text: normalized.announcement_text,
      description: normalized.description,
      discount_type: normalized.discount_type,
      discount_value: normalized.discount_value,
      currency: normalized.currency,
      applicable_service_ids: normalized.applicable_service_ids,
      applicable_project_ids: normalized.applicable_project_ids,
      banner_image_url: normalized.banner_image_url,
      start_date: normalized.start_date,
      end_date: normalized.end_date,
      status: normalized.status,
      is_active: normalized.is_active,
      display_order: normalized.display_order,
      updated_at: nowIso,
    };

    const isUpdate = Boolean(input.id && isUuidString(input.id));
    const queryRes = isUpdate
      ? await supabase
          .from('promotional_campaigns')
          .update(payload)
          .eq('id', input.id!)
          .select('*')
          .maybeSingle()
      : await supabase
          .from('promotional_campaigns')
          .insert({ ...payload, created_by: userId })
          .select('*')
          .maybeSingle();

    if (
      queryRes.error &&
      (queryRes.error.code === 'PGRST205' ||
        queryRes.error.message.toLowerCase().includes('could not find the table'))
    ) {
      markTableMissingInLiveDb('promotional_campaigns');
    } else {
      const verified = verifyMutationAffectedRow(
        isUpdate ? 'update' : 'insert',
        'promotional_campaigns',
        queryRes
      );
      if (!verified.ok) {
        return { ok: false, error: verified.error };
      }
      broadcastCmsUpdate('promotional_campaigns', isUpdate ? 'update' : 'insert');
      return {
        ok: true,
        campaign: normalizeCampaignRow(verified.data as Record<string, unknown>),
      };
    }
  }

  // Adaptive KV persistence in `site_settings` (protected by Super Admin RLS)
  const existing = await readCampaignsFromKvSettings();
  const id =
    input.id && input.id.trim()
      ? input.id.trim()
      : typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `camp-${Date.now()}`;

  const existingRow = existing.find((c) => c.id === id);
  const record: PromotionalCampaign = {
    id,
    ...normalized,
    created_by: existingRow?.created_by || userId,
    created_at: existingRow?.created_at || nowIso,
    updated_at: nowIso,
  };

  const nextList = existingRow
    ? existing.map((c) => (c.id === id ? record : c))
    : [...existing, record];

  const writeRes = await writeCampaignsToKvSettings(
    nextList.sort((a, b) => a.display_order - b.display_order)
  );
  if (!writeRes.ok) {
    return { ok: false, error: writeRes.error };
  }

  broadcastCmsUpdate('promotional_campaigns', existingRow ? 'update' : 'insert');
  return { ok: true, campaign: record };
}

export async function deletePromotionalCampaign(
  campaignId: string
): Promise<{ ok: boolean; error?: string }> {
  if (!campaignId) return { ok: false, error: 'Missing campaign ID.' };
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, error: 'Supabase is not configured.' };
  }

  if (isTableAvailableInLiveDb('promotional_campaigns') && isUuidString(campaignId)) {
    const res = await supabase
      .from('promotional_campaigns')
      .delete()
      .eq('id', campaignId)
      .select('id');

    if (
      res.error &&
      (res.error.code === 'PGRST205' ||
        res.error.message.toLowerCase().includes('could not find the table'))
    ) {
      markTableMissingInLiveDb('promotional_campaigns');
    } else {
      const verified = verifyMutationAffectedRow('delete', 'promotional_campaigns', res);
      if (!verified.ok) {
        return { ok: false, error: verified.error };
      }
      broadcastCmsUpdate('promotional_campaigns', 'delete');
      return { ok: true };
    }
  }

  const existing = await readCampaignsFromKvSettings();
  const filtered = existing.filter((c) => c.id !== campaignId);
  const writeRes = await writeCampaignsToKvSettings(filtered);
  if (!writeRes.ok) {
    return { ok: false, error: writeRes.error };
  }
  broadcastCmsUpdate('promotional_campaigns', 'delete');
  return { ok: true };
}

export async function reorderPromotionalCampaigns(
  orderedIds: string[]
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, error: 'Supabase is not configured.' };
  }

  if (isTableAvailableInLiveDb('promotional_campaigns')) {
    for (let idx = 0; idx < orderedIds.length; idx++) {
      const id = orderedIds[idx];
      if (!isUuidString(id)) continue;
      const res = await supabase
        .from('promotional_campaigns')
        .update({ display_order: idx + 1, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select('id')
        .maybeSingle();

      if (
        res.error &&
        (res.error.code === 'PGRST205' ||
          res.error.message.toLowerCase().includes('could not find the table'))
      ) {
        markTableMissingInLiveDb('promotional_campaigns');
        break;
      }
      const verified = verifyMutationAffectedRow('update', 'promotional_campaigns', res);
      if (!verified.ok) {
        return { ok: false, error: verified.error };
      }
    }
    if (isTableAvailableInLiveDb('promotional_campaigns')) {
      broadcastCmsUpdate('promotional_campaigns', 'reorder');
      return { ok: true };
    }
  }

  const existing = await readCampaignsFromKvSettings();
  const orderMap = new Map(orderedIds.map((id, i) => [id, i + 1]));
  const updated = existing
    .map((c) => ({
      ...c,
      display_order: orderMap.get(c.id) ?? c.display_order,
    }))
    .sort((a, b) => a.display_order - b.display_order);

  const writeRes = await writeCampaignsToKvSettings(updated);
  if (!writeRes.ok) {
    return { ok: false, error: writeRes.error };
  }
  broadcastCmsUpdate('promotional_campaigns', 'reorder');
  return { ok: true };
}

/**
 * Authoritatively validates a campaign and computes final price.
 * Never trusts client-submitted discount values.
 */
export async function verifyServerCampaignDiscount(params: {
  campaignId: string;
  baseAmount: number;
  serviceId?: string | null;
  serviceSlug?: string | null;
  serviceName?: string | null;
  projectId?: string | null;
  projectSlug?: string | null;
  projectTitle?: string | null;
}): Promise<SecureDiscountResult> {
  const { serverNowMs } = await syncReliableServerTime();

  if (
    isSupabaseConfigured &&
    supabase &&
    !rpcPriceCalcUnsupported &&
    isTableAvailableInLiveDb('promotional_campaigns') &&
    isUuidString(params.campaignId)
  ) {
    try {
      const { data, error } = await supabase.rpc('calculate_campaign_discount_price', {
        p_campaign_id: params.campaignId,
        p_base_amount: Math.max(0, Number(params.baseAmount) || 0),
        p_service_id: params.serviceId || params.serviceSlug || null,
        p_project_id: params.projectId || params.projectSlug || null,
      });

      if (!error && Array.isArray(data) && data.length > 0) {
        const row = data[0] as Record<string, unknown>;
        const discountType = row.discount_type === 'fixed' ? 'fixed' : 'percentage';
        const discountValue = Number(row.discount_value) || 0;
        return {
          valid: row.is_valid === true,
          reason: String(row.reason || ''),
          campaignId: row.campaign_id ? String(row.campaign_id) : null,
          campaignTitle: row.campaign_title ? String(row.campaign_title) : null,
          discountType: row.discount_type ? discountType : null,
          discountValue,
          currency: 'USD',
          originalAmount: Number(row.original_amount) || 0,
          discountAmount: Number(row.discount_amount) || 0,
          finalAmount: Number(row.final_amount) || 0,
          savingsLabel:
            row.is_valid === true
              ? discountType === 'percentage'
                ? `${discountValue}% OFF`
                : `$${discountValue} OFF`
              : '',
        };
      }
      if (
        error &&
        (error.code === 'PGRST202' ||
          error.message.toLowerCase().includes('could not find the function'))
      ) {
        rpcPriceCalcUnsupported = true;
      }
    } catch {
      // Fallback to authoritative campaign record lookup
    }
  }

  const { campaigns } = await fetchPublicPromotionalCampaigns();
  const matched = campaigns.find((c) => c.id === params.campaignId) || null;
  return calculateSecureCampaignDiscount({
    campaign: matched,
    baseAmount: params.baseAmount,
    serviceId: params.serviceId,
    serviceSlug: params.serviceSlug,
    serviceName: params.serviceName,
    projectId: params.projectId,
    projectSlug: params.projectSlug,
    projectTitle: params.projectTitle,
    serverNowMs,
  });
}
