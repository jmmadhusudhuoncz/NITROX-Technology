import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Eye,
  Image as ImageIcon,
  Megaphone,
  Monitor,
  MousePointerClick,
  Plus,
  Power,
  RefreshCw,
  Save,
  Smartphone,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  deletePromotionalAd,
  fetchAdminPromotionalAds,
  reorderPromotionalAds,
  savePromotionalAd,
  uploadAdPosterFile,
} from '../lib/adsService';
import { logStudioActivity } from '../lib/cmsService';
import {
  AdminCardsGridSkeleton,
  AdminKpiGridSkeleton,
  SectionPendingPlaceholder,
} from '../components/NitroxSkeletons';
import { useDelayedSkeleton } from '../hooks/useDelayedSkeleton';
import {
  AD_DEVICE_VISIBILITY_LABELS,
  AD_DISPLAY_FORMAT_LABELS,
  AD_FORMAT_DIMENSIONS,
  AD_FREQUENCY_LABELS,
  AD_PLACEMENT_LABELS,
  AD_POSTER_SPEC,
  computeAdCtrPercent,
  evaluateAdPosterAspect,
  getPopupContainerLayoutSpec,
  isPromotionalAdCurrentlyActive,
  resolveEffectiveAdFormat,
  validateAdPosterFileMeta,
  type AdDeviceVisibility,
  type AdDisplayFormat,
  type AdFrequency,
  type AdPlacement,
  type PromotionalAd,
  type PromotionalAdDraftInput,
} from '../utils/adsManager';
import { sanitizeImageSrc } from '../utils/svgSanitizer';

interface AdminAdsManagerProps {
  onChanged: () => Promise<void>;
}

const TARGET_PAGE_PRESETS = [
  { value: '*', label: 'All Public Pages (*)' },
  { value: '/', label: 'Homepage (/)' },
  { value: '/projects', label: 'Projects & Case Studies (/projects)' },
  { value: '/services', label: 'Services Catalog (/services)' },
  { value: '/services/graphic-design', label: 'Graphic Design (/services/graphic-design)' },
  { value: '/order', label: 'Order & Booking (/order)' },
];

interface AdFormState {
  id?: string;
  title: string;
  description: string;
  poster_url: string;
  poster_storage_path: string;
  poster_width: number;
  poster_height: number;
  display_format: AdDisplayFormat;
  device_visibility: AdDeviceVisibility;
  destination_url: string;
  cta_label: string;
  placement: AdPlacement;
  target_pages_text: string;
  is_active: boolean;
  priority: string;
  display_order: number;
  starts_local: string;
  ends_local: string;
  frequency: AdFrequency;
}

function isoToLocalInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function localInputToIso(val: string): string | null {
  if (!val.trim()) return null;
  const d = new Date(val);
  return Number.isFinite(d.getTime()) ? d.toISOString() : null;
}

function buildEmptyForm(nextOrder: number): AdFormState {
  return {
    title: '',
    description: '',
    poster_url: '',
    poster_storage_path: '',
    poster_width: AD_POSTER_SPEC.recommendedWidth,
    poster_height: AD_POSTER_SPEC.recommendedHeight,
    display_format: 'auto',
    device_visibility: 'all',
    destination_url: '',
    cta_label: 'Learn More',
    placement: 'first_visit_popup',
    target_pages_text: '*',
    is_active: true,
    priority: '10',
    display_order: nextOrder,
    starts_local: '',
    ends_local: '',
    frequency: 'once_per_session',
  };
}

function readImageDimensions(file: File): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const dims = {
        width: img.naturalWidth || 1080,
        height: img.naturalHeight || 1350,
      };
      URL.revokeObjectURL(objectUrl);
      resolve(dims);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({ width: 1080, height: 1350 });
    };
    img.src = objectUrl;
  });
}

export function AdminAdsManager({ onChanged }: AdminAdsManagerProps) {
  const [ads, setAds] = useState<PromotionalAd[]>([]);
  const [usingDirectTable, setUsingDirectTable] = useState(true);
  const [loading, setLoading] = useState(true);
  const showSkeleton = useDelayedSkeleton(loading, 160);
  const [saving, setSaving] = useState(false);
  const [uploadingPoster, setUploadingPoster] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [form, setForm] = useState<AdFormState>(() => buildEmptyForm(1));
  const [aspectWarning, setAspectWarning] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  const loadAds = useCallback(async () => {
    setLoading(true);
    const res = await fetchAdminPromotionalAds();
    setAds(res.ads);
    setUsingDirectTable(res.usingDirectTable);
    if (res.error) {
      setFeedback({ type: 'err', text: res.error });
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadAds();
  }, [loadAds]);

  const metrics = useMemo(() => {
    const nowMs = Date.now();
    let activeCount = 0;
    let impressions = 0;
    let clicks = 0;
    for (const ad of ads) {
      if (isPromotionalAdCurrentlyActive(ad, nowMs)) activeCount++;
      impressions += ad.impressions_count;
      clicks += ad.clicks_count;
    }
    return {
      total: ads.length,
      activeCount,
      impressions,
      clicks,
      ctr: computeAdCtrPercent(impressions, clicks),
    };
  }, [ads]);

  const openCreate = () => {
    setFeedback(null);
    setAspectWarning(null);
    const nextOrder =
      ads.reduce((max, a) => Math.max(max, a.display_order || 0), 0) + 1;
    setForm(buildEmptyForm(nextOrder));
    setEditorOpen(true);
  };

  const openEdit = (ad: PromotionalAd) => {
    setFeedback(null);
    const check = evaluateAdPosterAspect({
      width: ad.poster_width,
      height: ad.poster_height,
    });
    setAspectWarning(check.warning);
    setForm({
      id: ad.id,
      title: ad.title,
      description: ad.description || '',
      poster_url: ad.poster_url,
      poster_storage_path: ad.poster_storage_path || '',
      poster_width: ad.poster_width,
      poster_height: ad.poster_height,
      display_format: ad.display_format || 'auto',
      device_visibility: ad.device_visibility || 'all',
      destination_url: ad.destination_url || '',
      cta_label: ad.cta_label || 'Learn More',
      placement: ad.placement,
      target_pages_text:
        ad.target_pages.length > 0 ? ad.target_pages.join(', ') : '*',
      is_active: ad.is_active,
      priority: String(ad.priority),
      display_order: ad.display_order,
      starts_local: isoToLocalInput(ad.starts_at),
      ends_local: isoToLocalInput(ad.ends_at),
      frequency: ad.frequency,
    });
    setEditorOpen(true);
  };

  const handlePosterUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setFeedback(null);
    const fileCheck = validateAdPosterFileMeta({
      name: file.name,
      mimeType: file.type,
      sizeBytes: file.size,
    });
    if (!fileCheck.ok) {
      setFeedback({ type: 'err', text: fileCheck.error || 'Invalid poster file.' });
      return;
    }

    setUploadingPoster(true);
    try {
      const dims = await readImageDimensions(file);
      const ratioCheck = evaluateAdPosterAspect(dims);
      setAspectWarning(ratioCheck.warning);

      const uploadRes = await uploadAdPosterFile(file);
      if (!uploadRes.ok || !uploadRes.url) {
        setFeedback({
          type: 'err',
          text: uploadRes.error || 'Poster upload failed. Please try again.',
        });
        return;
      }

      setForm((prev) => ({
        ...prev,
        poster_url: uploadRes.url!,
        poster_storage_path: uploadRes.storagePath || '',
        poster_width: dims.width,
        poster_height: dims.height,
      }));
      setFeedback({
        type: 'ok',
        text: `Poster optimized & uploaded (${dims.width}×${dims.height} px · ${ratioCheck.resolvedFormat}).`,
      });
    } finally {
      setUploadingPoster(false);
    }
  };

  const togglePresetTarget = (presetPath: string) => {
    const current = form.target_pages_text
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (presetPath === '*') {
      setForm((prev) => ({ ...prev, target_pages_text: '*' }));
      return;
    }
    const withoutWildcard = current.filter((p) => p !== '*');
    const exists = withoutWildcard.includes(presetPath);
    const next = exists
      ? withoutWildcard.filter((p) => p !== presetPath)
      : [...withoutWildcard, presetPath];
    setForm((prev) => ({
      ...prev,
      target_pages_text: next.length > 0 ? next.join(', ') : '*',
    }));
  };

  const handleSaveAd = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSaving(true);

    const parsedTargets = form.target_pages_text
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const draft: PromotionalAdDraftInput = {
      id: form.id,
      title: form.title.trim(),
      description: form.description.trim() || null,
      poster_url: form.poster_url.trim(),
      poster_storage_path: form.poster_storage_path.trim() || null,
      poster_width: form.poster_width,
      poster_height: form.poster_height,
      display_format: form.display_format,
      device_visibility: form.device_visibility,
      destination_url: form.destination_url.trim() || null,
      cta_label: form.cta_label.trim() || 'Learn More',
      placement: form.placement,
      target_pages: parsedTargets,
      is_active: form.is_active,
      priority: Number(form.priority) || 0,
      display_order: form.display_order,
      starts_at: localInputToIso(form.starts_local),
      ends_at: localInputToIso(form.ends_local),
      frequency: form.frequency,
    };

    const res = await savePromotionalAd(draft);
    setSaving(false);

    if (!res.ok) {
      setFeedback({ type: 'err', text: res.error });
      return;
    }

    await logStudioActivity(
      form.id ? 'update_promotional_ad' : 'create_promotional_ad',
      'promotional_ads',
      res.ad.id,
      {
        title: res.ad.title,
        placement: res.ad.placement,
        display_format: res.ad.display_format,
        device_visibility: res.ad.device_visibility,
      }
    );

    setFeedback({
      type: 'ok',
      text: `Saved promotional ad "${res.ad.title}".`,
    });
    setEditorOpen(false);
    await loadAds();
    await onChanged();
  };

  const handleToggleActive = async (ad: PromotionalAd) => {
    const res = await savePromotionalAd({
      ...ad,
      is_active: !ad.is_active,
    });
    if (!res.ok) {
      setFeedback({ type: 'err', text: res.error });
      return;
    }
    await loadAds();
    await onChanged();
  };

  const handleDelete = async (ad: PromotionalAd) => {
    setFeedback(null);
    const res = await deletePromotionalAd(ad.id);
    if (!res.ok) {
      setFeedback({ type: 'err', text: res.error });
      return;
    }
    await logStudioActivity('delete_promotional_ad', 'promotional_ads', ad.id, {
      title: ad.title,
    });
    setFeedback({ type: 'ok', text: `Deleted advertisement "${ad.title}".` });
    await loadAds();
    await onChanged();
  };

  const handleMove = async (idx: number, delta: -1 | 1) => {
    const swapIdx = idx + delta;
    if (swapIdx < 0 || swapIdx >= ads.length) return;
    const copy = [...ads];
    const [moved] = copy.splice(idx, 1);
    copy.splice(swapIdx, 0, moved);
    setAds(copy);
    const res = await reorderPromotionalAds(copy);
    if (!res.ok) {
      setFeedback({ type: 'err', text: res.error });
      await loadAds();
      return;
    }
    await onChanged();
  };

  const safePreviewPoster = sanitizeImageSrc(form.poster_url);
  const previewLayoutSpec = getPopupContainerLayoutSpec({
    display_format: form.display_format,
    poster_width: form.poster_width,
    poster_height: form.poster_height,
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E5E7EB] pb-4">
        <div>
          <p className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#164BFF]">
            NITROX Advertising CMS
          </p>
          <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#111111]">
            Promotional Ads &amp; Poster Placements
          </h2>
          <p className="text-xs text-[#6B7280] mt-1">
            Manage adaptive promotional posters (4:5 portrait, 9:16 story, 1:1 square, 16:9 landscape), device targeting, schedules, and click analytics.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadAds()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E5E7EB] bg-white hover:bg-[#F9FAFB] text-xs font-semibold text-[#111111] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={openCreate}
            data-testid="create-promotional-ad-btn"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#164BFF] hover:bg-[#0E35C4] text-white text-xs font-bold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New Advertisement</span>
          </button>
        </div>
      </div>

      {!usingDirectTable && (
        <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-3 text-xs text-[#92400E] flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <strong>Fallback Settings Mode:</strong> Table <code>public.promotional_ads</code> is not yet applied on remote Supabase. Ads currently persist in <code>site_settings</code>; run <strong>Migration 034</strong> in Supabase SQL Editor to enable dedicated storage bucket &amp; atomic click/impression counters.
          </div>
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-xs flex items-center justify-between gap-3 ${
            feedback.type === 'ok'
              ? 'bg-[#ECFDF3] border-[#ABEFC6] text-[#0E7A38]'
              : 'bg-[#FEF3F2] border-[#FECDCA] text-[#B42318]'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 hover:opacity-70 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Summary KPI Row */}
      {loading ? (
        showSkeleton ? (
          <AdminKpiGridSkeleton count={4} testId="nitrox-skeleton-admin-ads-kpi" />
        ) : (
          <SectionPendingPlaceholder minHeightClass="min-h-[96px]" />
        )
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4">
            <p className="text-[11px] font-mono text-[#6B7280] uppercase">Total Ads</p>
            <p className="text-2xl font-extrabold text-[#111111] mt-1 tabular-nums">
              {metrics.total}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4">
            <p className="text-[11px] font-mono text-[#6B7280] uppercase">Active Now</p>
            <p className="text-2xl font-extrabold text-[#0E7A38] mt-1 tabular-nums">
              {metrics.activeCount}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4">
            <p className="text-[11px] font-mono text-[#6B7280] uppercase">Impressions</p>
            <p className="text-2xl font-extrabold text-[#164BFF] mt-1 tabular-nums">
              {metrics.impressions.toLocaleString()}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4">
            <p className="text-[11px] font-mono text-[#6B7280] uppercase">Clicks (CTR)</p>
            <p className="text-2xl font-extrabold text-[#111111] mt-1 tabular-nums">
              {metrics.clicks.toLocaleString()}{' '}
              <span className="text-xs font-mono text-[#6B7280]">({metrics.ctr})</span>
            </p>
          </div>
        </div>
      )}

      {/* Create / Edit Form + Live Adaptive Multi-Format Preview */}
      {editorOpen && (
        <form
          onSubmit={handleSaveAd}
          data-testid="admin-ad-editor-form"
          className="rounded-2xl border border-[#D1D5DB] bg-white p-5 sm:p-6 shadow-sm space-y-6"
        >
          <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
            <h3 className="font-display text-lg font-bold text-[#111111]">
              {form.id ? 'Edit Advertisement' : 'Create Promotional Advertisement'}
            </h3>
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              className="p-2 rounded-lg hover:bg-[#F3F4F6] text-[#4B5563] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#374151] mb-1">
                    Ad Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    placeholder="e.g. Custom 3D Brand Launch Offer"
                    className="w-full px-3.5 py-2 rounded-xl border border-[#D1D5DB] text-sm text-[#111111]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#374151] mb-1">
                    Placement Slot *
                  </label>
                  <select
                    value={form.placement}
                    onChange={(e) =>
                      setForm({ ...form, placement: e.target.value as AdPlacement })
                    }
                    className="w-full px-3.5 py-2 rounded-xl border border-[#D1D5DB] text-sm text-[#111111] bg-white"
                  >
                    {(Object.keys(AD_PLACEMENT_LABELS) as AdPlacement[]).map((k) => (
                      <option key={k} value={k}>
                        {AD_PLACEMENT_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#374151] mb-1">
                    Display Format / Aspect Ratio
                  </label>
                  <select
                    value={form.display_format}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        display_format: e.target.value as AdDisplayFormat,
                      })
                    }
                    data-testid="ad-display-format-select"
                    className="w-full px-3.5 py-2 rounded-xl border border-[#D1D5DB] text-sm text-[#111111] bg-white"
                  >
                    {(Object.keys(AD_DISPLAY_FORMAT_LABELS) as AdDisplayFormat[]).map(
                      (k) => (
                        <option key={k} value={k}>
                          {AD_DISPLAY_FORMAT_LABELS[k]}
                        </option>
                      )
                    )}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#374151] mb-1">
                    Device Visibility
                  </label>
                  <select
                    value={form.device_visibility}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        device_visibility: e.target.value as AdDeviceVisibility,
                      })
                    }
                    data-testid="ad-device-visibility-select"
                    className="w-full px-3.5 py-2 rounded-xl border border-[#D1D5DB] text-sm text-[#111111] bg-white"
                  >
                    {(
                      Object.keys(AD_DEVICE_VISIBILITY_LABELS) as AdDeviceVisibility[]
                    ).map((k) => (
                      <option key={k} value={k}>
                        {AD_DEVICE_VISIBILITY_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1">
                  Short Description (Optional)
                </label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Optional supporting copy displayed below your poster..."
                  className="w-full px-3.5 py-2 rounded-xl border border-[#D1D5DB] text-sm text-[#111111]"
                />
              </div>

              {/* Poster Upload */}
              <div className="rounded-xl border border-dashed border-[#9CA3AF] bg-[#F9FAFB] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-[#111111]">
                      Poster Image · Supports 4:5, 9:16, 1:1, and 16:9
                    </p>
                    <p className="text-[11px] text-[#6B7280]">
                      JPEG, PNG, WebP, or AVIF up to 10 MB. Auto-optimized to WebP/AVIF with non-cropping contain framing.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#164BFF] hover:bg-[#0E35C4] text-white text-xs font-bold cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingPoster ? 'Optimizing & Uploading...' : 'Upload / Replace Poster'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/avif"
                      onChange={handlePosterUpload}
                      disabled={uploadingPoster}
                      className="hidden"
                    />
                  </label>
                </div>

                {aspectWarning && (
                  <p className="text-[11px] text-[#B54708] bg-[#FFFAEB] border border-[#FEDF89] rounded-lg px-3 py-2">
                    {aspectWarning}
                  </p>
                )}

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={form.poster_url}
                    onChange={(e) => setForm({ ...form, poster_url: e.target.value })}
                    placeholder="Or paste uploaded poster image URL..."
                    className="flex-1 px-3 py-1.5 rounded-lg border border-[#D1D5DB] bg-white text-xs font-mono text-[#111111]"
                  />
                  {form.poster_url && (
                    <button
                      type="button"
                      onClick={() =>
                        setForm({ ...form, poster_url: '', poster_storage_path: '' })
                      }
                      className="px-2.5 py-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-[#B42318] text-xs font-semibold cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#374151] mb-1">
                    Destination URL (Optional)
                  </label>
                  <input
                    type="text"
                    value={form.destination_url}
                    onChange={(e) =>
                      setForm({ ...form, destination_url: e.target.value })
                    }
                    placeholder="/order or https://nitrox.technology/services"
                    className="w-full px-3.5 py-2 rounded-xl border border-[#D1D5DB] text-sm text-[#111111]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#374151] mb-1">
                    CTA Button Label
                  </label>
                  <input
                    type="text"
                    value={form.cta_label}
                    onChange={(e) => setForm({ ...form, cta_label: e.target.value })}
                    placeholder="Learn More"
                    className="w-full px-3.5 py-2 rounded-xl border border-[#D1D5DB] text-sm text-[#111111]"
                  />
                </div>
              </div>

              {/* Target Pages */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-[#374151]">
                  Target Pages (Comma-separated paths or select presets)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {TARGET_PAGE_PRESETS.map((preset) => {
                    const active = form.target_pages_text
                      .split(',')
                      .map((s) => s.trim())
                      .includes(preset.value);
                    return (
                      <button
                        key={preset.value}
                        type="button"
                        onClick={() => togglePresetTarget(preset.value)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                          active
                            ? 'bg-[#164BFF] text-white border-[#164BFF]'
                            : 'bg-[#F9FAFB] text-[#374151] border-[#E5E7EB]'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  value={form.target_pages_text}
                  onChange={(e) =>
                    setForm({ ...form, target_pages_text: e.target.value })
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-[#D1D5DB] text-xs font-mono text-[#111111]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#374151] mb-1">
                    Display Frequency
                  </label>
                  <select
                    value={form.frequency}
                    onChange={(e) =>
                      setForm({ ...form, frequency: e.target.value as AdFrequency })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[#D1D5DB] text-xs bg-white text-[#111111]"
                  >
                    {(Object.keys(AD_FREQUENCY_LABELS) as AdFrequency[]).map((k) => (
                      <option key={k} value={k}>
                        {AD_FREQUENCY_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#374151] mb-1">
                    Schedule Start (Optional)
                  </label>
                  <input
                    type="datetime-local"
                    value={form.starts_local}
                    onChange={(e) =>
                      setForm({ ...form, starts_local: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[#D1D5DB] text-xs text-[#111111]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#374151] mb-1">
                    Schedule End (Optional)
                  </label>
                  <input
                    type="datetime-local"
                    value={form.ends_local}
                    onChange={(e) => setForm({ ...form, ends_local: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-[#D1D5DB] text-xs text-[#111111]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 items-center pt-1">
                <div>
                  <label className="block text-xs font-semibold text-[#374151] mb-1">
                    Priority Weight
                  </label>
                  <input
                    type="number"
                    value={form.priority}
                    onChange={(e) => setForm({ ...form, priority: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-[#D1D5DB] text-sm text-[#111111]"
                  />
                </div>
                <label className="flex items-center gap-2.5 pt-5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.is_active}
                    onChange={(e) =>
                      setForm({ ...form, is_active: e.target.checked })
                    }
                    className="w-4 h-4 accent-[#164BFF]"
                  />
                  <span className="text-xs font-bold text-[#111111]">
                    Enabled / Active
                  </span>
                </label>
              </div>
            </div>

            {/* Live Adaptive Multi-Format Popup Preview Column */}
            <div className="lg:col-span-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#374151]">
                  Live Preview ({AD_FORMAT_DIMENSIONS[previewLayoutSpec.resolvedFormat].label})
                </p>
                <div className="inline-flex rounded-lg border border-[#D1D5DB] bg-[#F9FAFB] p-0.5">
                  <button
                    type="button"
                    onClick={() => setPreviewDevice('desktop')}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-bold cursor-pointer ${
                      previewDevice === 'desktop'
                        ? 'bg-[#164BFF] text-white'
                        : 'text-[#4B5563]'
                    }`}
                  >
                    <Monitor className="w-3 h-3" />
                    <span>Desktop</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewDevice('mobile')}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-bold cursor-pointer ${
                      previewDevice === 'mobile'
                        ? 'bg-[#164BFF] text-white'
                        : 'text-[#4B5563]'
                    }`}
                  >
                    <Smartphone className="w-3 h-3" />
                    <span>Mobile</span>
                  </button>
                </div>
              </div>

              <div
                className={`rounded-2xl bg-[#050814]/90 p-3 flex items-center justify-center border border-[#164BFF]/25`}
              >
                <div
                  data-testid="admin-ad-live-preview-card"
                  className={`${
                    previewDevice === 'mobile' ? 'w-[86%] max-w-[270px]' : 'w-full'
                  } rounded-2xl bg-[#0B122B] border border-[#164BFF]/50 overflow-hidden text-white shadow-xl`}
                >
                  <div className="flex items-center justify-between px-3 py-1.5 border-b border-white/10">
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-white/70">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#B7FF00]" />
                      Sponsored
                    </span>
                    <span className="w-6 h-6 rounded-md bg-white/10 flex items-center justify-center">
                      <X className="w-3.5 h-3.5" />
                    </span>
                  </div>
                  <div className="bg-[#050814] flex items-center justify-center overflow-hidden">
                    <div
                      style={{ aspectRatio: previewLayoutSpec.aspectCssValue }}
                      className="w-full max-h-[300px] flex items-center justify-center overflow-hidden"
                    >
                      {safePreviewPoster ? (
                        <img
                          src={safePreviewPoster}
                          alt="Ad preview"
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <div className="text-center p-4 text-white/45 space-y-1.5">
                          <ImageIcon className="w-7 h-7 mx-auto" />
                          <p className="text-[11px] font-mono">
                            {AD_FORMAT_DIMENSIONS[previewLayoutSpec.resolvedFormat].width} ×{' '}
                            {AD_FORMAT_DIMENSIONS[previewLayoutSpec.resolvedFormat].height} px
                          </p>
                          <p className="text-[10px] font-mono text-white/35">
                            ({previewLayoutSpec.resolvedFormat})
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="p-3 space-y-1.5 border-t border-white/10">
                    <p className="text-xs font-bold truncate">
                      {form.title || 'Advertisement Title'}
                    </p>
                    {form.description && (
                      <p className="text-[11px] text-white/75 line-clamp-2">
                        {form.description}
                      </p>
                    )}
                    {form.destination_url && (
                      <div className="px-3 py-1.5 rounded-lg bg-[#B7FF00] text-[#050814] text-center text-[11px] font-extrabold">
                        {form.cta_label || 'Learn More'}
                      </div>
                    )}
                  </div>
                </div>
              </div>
              <p className="text-[10px] font-mono text-[#6B7280] text-center">
                {previewDevice === 'desktop'
                  ? `Desktop modal target: ${previewLayoutSpec.desktopWidthPx}px wide · <= 88svh`
                  : 'Mobile modal target: 91vw (max 420px) · <= 88svh'}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-[#E5E7EB] pt-4">
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              className="px-4 py-2 rounded-xl border border-[#D1D5DB] text-xs font-semibold text-[#374151] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || uploadingPoster}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#111111] hover:bg-[#164BFF] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving...' : 'Save Advertisement'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Existing Ads List */}
      {loading ? (
        showSkeleton ? (
          <AdminCardsGridSkeleton
            count={4}
            columnsClass="grid-cols-1 md:grid-cols-2"
            testId="nitrox-skeleton-admin-ads-list"
          />
        ) : (
          <SectionPendingPlaceholder minHeightClass="min-h-[220px]" />
        )
      ) : ads.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#D1D5DB] bg-[#F9FAFB] p-10 text-center space-y-3">
          <Megaphone className="w-8 h-8 mx-auto text-[#164BFF]" />
          <h3 className="font-display text-base font-bold text-[#111111]">
            No Promotional Advertisements Yet
          </h3>
          <p className="text-xs text-[#6B7280] max-w-md mx-auto">
            Create your first promotional poster in 4:5 portrait, 9:16 vertical, 1:1 square, or 16:9 landscape to highlight an agency campaign on the homepage, project pages, or adaptive first-visit popup.
          </p>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#164BFF] text-white text-xs font-bold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Advertisement</span>
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {ads.map((ad, idx) => {
            const liveNow = isPromotionalAdCurrentlyActive(ad);
            const thumb = sanitizeImageSrc(ad.poster_url);
            const effectiveFormat = resolveEffectiveAdFormat(ad);
            return (
              <div
                key={ad.id}
                className="rounded-2xl border border-[#E5E7EB] bg-white p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-4 min-w-0">
                  <div
                    style={{
                      aspectRatio:
                        ad.display_format === 'auto'
                          ? `${ad.poster_width || 1080} / ${ad.poster_height || 1350}`
                          : effectiveFormat.replace(':', ' / '),
                    }}
                    className="w-16 max-h-24 rounded-xl bg-[#050814] overflow-hidden shrink-0 border border-[#E5E7EB] flex items-center justify-center"
                  >
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={ad.title}
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-white/40 py-4">
                        <ImageIcon className="w-4 h-4" />
                      </div>
                    )}
                  </div>

                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-sm font-bold text-[#111111] truncate">
                        {ad.title}
                      </span>
                      <span
                        className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${
                          liveNow
                            ? 'bg-[#ECFDF3] text-[#0E7A38] border-[#ABEFC6]'
                            : ad.is_active
                              ? 'bg-[#EEF4FF] text-[#164BFF] border-[#C7D7FE]'
                              : 'bg-[#F3F4F6] text-[#6B7280] border-[#E5E7EB]'
                        }`}
                      >
                        {liveNow ? 'LIVE NOW' : ad.is_active ? 'SCHEDULED' : 'PAUSED'}
                      </span>
                      <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded border border-[#E5E7EB] bg-[#F9FAFB] text-[#374151]">
                        {ad.display_format === 'auto' ? `Auto (${effectiveFormat})` : ad.display_format}
                      </span>
                      <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded border border-[#E5E7EB] bg-[#F9FAFB] text-[#374151]">
                        {ad.device_visibility === 'mobile'
                          ? 'Mobile Only'
                          : ad.device_visibility === 'desktop'
                            ? 'Desktop & Tablet'
                            : 'All Devices'}
                      </span>
                    </div>

                    <p className="text-xs text-[#4B5563]">
                      {AD_PLACEMENT_LABELS[ad.placement]} · Priority {ad.priority} ·{' '}
                      {AD_FREQUENCY_LABELS[ad.frequency]}
                    </p>

                    <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-[#6B7280]">
                      <span className="inline-flex items-center gap-1">
                        <Eye className="w-3 h-3 text-[#164BFF]" />
                        {ad.impressions_count} views
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MousePointerClick className="w-3 h-3 text-[#0E7A38]" />
                        {ad.clicks_count} clicks ({computeAdCtrPercent(ad.impressions_count, ad.clicks_count)})
                      </span>
                      <span>
                        {ad.poster_width}×{ad.poster_height}px
                      </span>
                      {ad.destination_url && (
                        <span className="inline-flex items-center gap-1 truncate max-w-[220px]">
                          <ExternalLink className="w-3 h-3" />
                          {ad.destination_url}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => void handleMove(idx, -1)}
                    aria-label="Move ad up"
                    className="p-2 rounded-lg border border-[#E5E7EB] hover:bg-[#F3F4F6] disabled:opacity-35 cursor-pointer"
                  >
                    <ArrowUp className="w-3.5 h-3.5 text-[#374151]" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === ads.length - 1}
                    onClick={() => void handleMove(idx, 1)}
                    aria-label="Move ad down"
                    className="p-2 rounded-lg border border-[#E5E7EB] hover:bg-[#F3F4F6] disabled:opacity-35 cursor-pointer"
                  >
                    <ArrowDown className="w-3.5 h-3.5 text-[#374151]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggleActive(ad)}
                    aria-label={ad.is_active ? 'Disable ad' : 'Enable ad'}
                    title={ad.is_active ? 'Disable Ad' : 'Enable Ad'}
                    className={`p-2 rounded-lg border cursor-pointer ${
                      ad.is_active
                        ? 'border-[#ABEFC6] bg-[#ECFDF3] text-[#0E7A38]'
                        : 'border-[#E5E7EB] bg-[#F9FAFB] text-[#6B7280]'
                    }`}
                  >
                    <Power className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(ad)}
                    aria-label="Edit advertisement"
                    className="p-2 rounded-lg border border-[#E5E7EB] hover:bg-[#F3F4F6] text-[#111111] cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(ad)}
                    aria-label="Delete advertisement"
                    className="p-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B42318] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
