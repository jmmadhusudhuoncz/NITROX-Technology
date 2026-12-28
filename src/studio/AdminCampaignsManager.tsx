import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CalendarClock,
  CheckCircle2,
  Clock,
  Edit3,
  Image as ImageIcon,
  Layers,
  Plus,
  Power,
  RefreshCw,
  Save,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useSite } from '../context/SiteContext';
import {
  AdminKpiGridSkeleton,
  AdminTableSkeleton,
  SectionPendingPlaceholder,
} from '../components/NitroxSkeletons';
import { useDelayedSkeleton } from '../hooks/useDelayedSkeleton';
import {
  deactivateExpiredPromotionalCampaigns,
  deletePromotionalCampaign,
  fetchAdminPromotionalCampaigns,
  reorderPromotionalCampaigns,
  savePromotionalCampaign,
} from '../lib/campaignService';
import { logStudioActivity } from '../lib/cmsService';
import {
  computeCountdownParts,
  formatCampaignExpirationLabel,
  formatDiscountBadgeLabel,
  getCampaignLifecycleState,
  type CampaignDraftInput,
  type CampaignLifecycleState,
} from '../utils/promoCampaigns';
import {
  WEBSITE_MEDIA_BUCKET,
  uploadMediaWithFallback,
} from '../utils/storageHelper';
import { sanitizeImageSrc } from '../utils/svgSanitizer';
import type {
  CampaignDiscountType,
  CampaignStatus,
  PromotionalCampaign,
} from '../types/database';

interface AdminCampaignsManagerProps {
  onChanged: () => Promise<void>;
}

const MAX_BANNER_BYTES = 5 * 1024 * 1024;
const ALLOWED_BANNER_MIME = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
]);

function isoToDatetimeLocalValue(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function datetimeLocalToIso(localVal: string): string {
  if (!localVal) return '';
  const parsed = new Date(localVal);
  return Number.isFinite(parsed.getTime()) ? parsed.toISOString() : '';
}

interface CampaignFormState {
  id?: string;
  title: string;
  announcement_text: string;
  description: string;
  discount_type: CampaignDiscountType;
  discount_value: string;
  currency: string;
  applicable_service_ids: string[];
  applicable_project_ids: string[];
  banner_image_url: string;
  start_local: string;
  end_local: string;
  status: CampaignStatus;
  is_active: boolean;
  display_order: number;
}

function buildEmptyForm(nextOrder: number, baseNowMs: number): CampaignFormState {
  const startIso = new Date(baseNowMs).toISOString();
  const endIso = new Date(baseNowMs + 7 * 24 * 60 * 60 * 1000).toISOString();
  return {
    title: '',
    announcement_text: '',
    description: '',
    discount_type: 'percentage',
    discount_value: '20',
    currency: 'USD',
    applicable_service_ids: [],
    applicable_project_ids: [],
    banner_image_url: '',
    start_local: isoToDatetimeLocalValue(startIso),
    end_local: isoToDatetimeLocalValue(endIso),
    status: 'published',
    is_active: true,
    display_order: nextOrder,
  };
}

function lifecycleDisplay(state: CampaignLifecycleState): {
  label: string;
  className: string;
} {
  switch (state) {
    case 'active':
      return {
        label: 'Active Live',
        className: 'text-[#0E7A38] bg-[#ECFDF3] border-[#ABEFC6]',
      };
    case 'scheduled':
      return {
        label: 'Scheduled',
        className: 'text-[#164BFF] bg-[#EEF4FF] border-[#C7D7FE]',
      };
    case 'draft':
      return {
        label: 'Draft',
        className: 'text-[#4B5563] bg-[#F3F4F6] border-[#E5E7EB]',
      };
    case 'inactive':
      return {
        label: 'Paused',
        className: 'text-[#B54708] bg-[#FFFAEB] border-[#FEDF89]',
      };
    case 'expired':
      return {
        label: 'Expired',
        className: 'text-[#B42318] bg-[#FEF3F2] border-[#FECDCA]',
      };
  }
}

export function AdminCampaignsManager({ onChanged }: AdminCampaignsManagerProps) {
  const { services, projects } = useSite();

  const [campaigns, setCampaigns] = useState<PromotionalCampaign[]>([]);
  const [serverNowMs, setServerNowMs] = useState<number>(() => Date.now());
  const [usingDirectTable, setUsingDirectTable] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(true);
  const showSkeleton = useDelayedSkeleton(loading, 160);
  const [saving, setSaving] = useState<boolean>(false);
  const [uploadingBanner, setUploadingBanner] = useState<boolean>(false);
  const [editorOpen, setEditorOpen] = useState<boolean>(false);
  const [form, setForm] = useState<CampaignFormState>(() =>
    buildEmptyForm(1, Date.now())
  );
  const [feedback, setFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  const loadCampaigns = useCallback(async () => {
    setLoading(true);
    const res = await fetchAdminPromotionalCampaigns();
    setCampaigns(res.campaigns);
    setServerNowMs(res.serverNowMs);
    setUsingDirectTable(res.usingDirectTable);
    if (res.error) {
      setFeedback({ type: 'err', text: res.error });
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadCampaigns();
  }, [loadCampaigns]);

  // Keep admin countdown previews ticking cleanly
  useEffect(() => {
    const id = window.setInterval(() => {
      setServerNowMs((prev) => prev + 1000);
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const stats = useMemo(() => {
    let active = 0;
    let scheduled = 0;
    let expired = 0;
    for (const c of campaigns) {
      const st = getCampaignLifecycleState(c, serverNowMs);
      if (st === 'active') active++;
      else if (st === 'scheduled') scheduled++;
      else if (st === 'expired') expired++;
    }
    return { total: campaigns.length, active, scheduled, expired };
  }, [campaigns, serverNowMs]);

  const openCreateForm = () => {
    setFeedback(null);
    const nextOrder =
      campaigns.reduce((max, c) => Math.max(max, c.display_order || 0), 0) + 1;
    setForm(buildEmptyForm(nextOrder, serverNowMs));
    setEditorOpen(true);
  };

  const openEditForm = (campaign: PromotionalCampaign) => {
    setFeedback(null);
    setForm({
      id: campaign.id,
      title: campaign.title,
      announcement_text: campaign.announcement_text,
      description: campaign.description || '',
      discount_type: campaign.discount_type,
      discount_value: String(campaign.discount_value),
      currency: campaign.currency || 'USD',
      applicable_service_ids: [...campaign.applicable_service_ids],
      applicable_project_ids: [...campaign.applicable_project_ids],
      banner_image_url: campaign.banner_image_url || '',
      start_local: isoToDatetimeLocalValue(campaign.start_date),
      end_local: isoToDatetimeLocalValue(campaign.end_date),
      status: campaign.status,
      is_active: campaign.is_active,
      display_order: campaign.display_order || 1,
    });
    setEditorOpen(true);
  };

  const toggleServiceId = (serviceId: string) => {
    setForm((prev) => ({
      ...prev,
      applicable_service_ids: prev.applicable_service_ids.includes(serviceId)
        ? prev.applicable_service_ids.filter((id) => id !== serviceId)
        : [...prev.applicable_service_ids, serviceId],
    }));
  };

  const toggleProjectId = (projectId: string) => {
    setForm((prev) => ({
      ...prev,
      applicable_project_ids: prev.applicable_project_ids.includes(projectId)
        ? prev.applicable_project_ids.filter((id) => id !== projectId)
        : [...prev.applicable_project_ids, projectId],
    }));
  };

  const handleBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!ALLOWED_BANNER_MIME.has(file.type)) {
      setFeedback({
        type: 'err',
        text: 'Please upload a JPG, PNG, WebP, or AVIF promotional banner image.',
      });
      return;
    }
    if (file.size > MAX_BANNER_BYTES) {
      setFeedback({
        type: 'err',
        text: 'Banner image must be 5 MB or smaller.',
      });
      return;
    }

    setUploadingBanner(true);
    setFeedback(null);
    const up = await uploadMediaWithFallback(file, {
      preferredBucket: WEBSITE_MEDIA_BUCKET,
      folder: 'campaigns',
      maxSizeMb: 5,
    });
    setUploadingBanner(false);

    if (!up.publicUrl) {
      setFeedback({
        type: 'err',
        text: up.error || 'Could not upload promotional banner image.',
      });
      return;
    }

    setForm((prev) => ({ ...prev, banner_image_url: up.publicUrl! }));
    setFeedback({
      type: 'ok',
      text: 'Promotional banner uploaded to Supabase Storage.',
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSaving(true);

    const payload: CampaignDraftInput = {
      id: form.id,
      title: form.title,
      announcement_text: form.announcement_text,
      description: form.description || null,
      discount_type: form.discount_type,
      discount_value: Number(form.discount_value),
      currency: form.currency || 'USD',
      applicable_service_ids: form.applicable_service_ids,
      applicable_project_ids: form.applicable_project_ids,
      banner_image_url: form.banner_image_url || null,
      start_date: datetimeLocalToIso(form.start_local),
      end_date: datetimeLocalToIso(form.end_local),
      status: form.status,
      is_active: form.status === 'published' && form.is_active,
      display_order: form.display_order,
    };

    const res = await savePromotionalCampaign(payload);
    setSaving(false);

    if (!res.ok || !res.campaign) {
      setFeedback({
        type: 'err',
        text: res.error || 'Failed to save promotional campaign.',
      });
      return;
    }

    await logStudioActivity(
      form.id ? 'update' : 'create',
      'promotional_campaigns',
      res.campaign.id,
      { title: res.campaign.title, status: res.campaign.status }
    );
    await loadCampaigns();
    await onChanged();
    setEditorOpen(false);
    setFeedback({
      type: 'ok',
      text: form.id
        ? `Updated campaign "${res.campaign.title}".`
        : `Created campaign "${res.campaign.title}".`,
    });
  };

  const handleToggleActive = async (campaign: PromotionalCampaign) => {
    setFeedback(null);
    const lifecycle = getCampaignLifecycleState(campaign, serverNowMs);
    if (lifecycle === 'expired' && !campaign.is_active) {
      setFeedback({
        type: 'err',
        text: `"${campaign.title}" has expired. Edit and extend its end date before activating.`,
      });
      return;
    }

    const nextActive = !campaign.is_active;
    const res = await savePromotionalCampaign({
      id: campaign.id,
      title: campaign.title,
      announcement_text: campaign.announcement_text,
      description: campaign.description,
      discount_type: campaign.discount_type,
      discount_value: campaign.discount_value,
      currency: campaign.currency,
      applicable_service_ids: campaign.applicable_service_ids,
      applicable_project_ids: campaign.applicable_project_ids,
      banner_image_url: campaign.banner_image_url,
      start_date: campaign.start_date,
      end_date: campaign.end_date,
      status: nextActive ? 'published' : campaign.status,
      is_active: nextActive,
      display_order: campaign.display_order,
    });

    if (!res.ok) {
      setFeedback({
        type: 'err',
        text: res.error || 'Could not update campaign activation state.',
      });
      return;
    }

    await logStudioActivity('update', 'promotional_campaigns', campaign.id, {
      action: nextActive ? 'activate' : 'deactivate',
    });
    await loadCampaigns();
    await onChanged();
    setFeedback({
      type: 'ok',
      text: nextActive
        ? `Published and activated "${campaign.title}" on the public announcement bar.`
        : `Unpublished "${campaign.title}" from the public announcement bar.`,
    });
  };

  const handleExpireCampaign = async (campaign: PromotionalCampaign) => {
    setFeedback(null);
    const res = await savePromotionalCampaign({
      id: campaign.id,
      title: campaign.title,
      announcement_text: campaign.announcement_text,
      description: campaign.description,
      discount_type: campaign.discount_type,
      discount_value: campaign.discount_value,
      currency: campaign.currency,
      applicable_service_ids: campaign.applicable_service_ids,
      applicable_project_ids: campaign.applicable_project_ids,
      banner_image_url: campaign.banner_image_url,
      start_date: campaign.start_date,
      end_date: campaign.end_date,
      status: 'expired',
      is_active: false,
      display_order: campaign.display_order,
    });

    if (!res.ok) {
      setFeedback({
        type: 'err',
        text: res.error || 'Could not expire campaign.',
      });
      return;
    }

    await logStudioActivity('update', 'promotional_campaigns', campaign.id, {
      action: 'expire',
    });
    await loadCampaigns();
    await onChanged();
    setFeedback({
      type: 'ok',
      text: `Marked "${campaign.title}" as EXPIRED and deactivated it from active promotions.`,
    });
  };

  const handleDelete = async (campaign: PromotionalCampaign) => {
    setFeedback(null);
    const res = await deletePromotionalCampaign(campaign.id);
    if (!res.ok) {
      setFeedback({
        type: 'err',
        text: res.error || 'Could not delete campaign.',
      });
      return;
    }
    await logStudioActivity('delete', 'promotional_campaigns', campaign.id, {
      title: campaign.title,
    });
    await loadCampaigns();
    await onChanged();
    setFeedback({
      type: 'ok',
      text: `Deleted campaign "${campaign.title}".`,
    });
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= campaigns.length) return;
    const reordered = [...campaigns];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIdx, 0, moved);
    setCampaigns(reordered);

    const res = await reorderPromotionalCampaigns(reordered.map((c) => c.id));
    if (!res.ok) {
      setFeedback({
        type: 'err',
        text: res.error || 'Could not save announcement order.',
      });
      await loadCampaigns();
      return;
    }
    await loadCampaigns();
    await onChanged();
  };

  const handleRunExpirySweep = async () => {
    setFeedback(null);
    const { deactivatedCount } = await deactivateExpiredPromotionalCampaigns();
    await loadCampaigns();
    await onChanged();
    setFeedback({
      type: 'ok',
      text:
        deactivatedCount > 0
          ? `Automatically deactivated ${deactivatedCount} expired campaign(s).`
          : 'All campaign expiration statuses are already synchronized with server time.',
    });
  };

  const safeBannerPreview = form.banner_image_url
    ? sanitizeImageSrc(form.banner_image_url)
    : null;

  return (
    <div className="space-y-6" data-testid="admin-campaigns-manager">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white border border-[#E5E7EB] rounded-2xl p-5">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-[#164BFF]">
            <Tag className="w-4 h-4" />
            <span>Discounts &amp; Event Campaigns</span>
          </div>
          <h2 className="font-display text-xl font-bold text-[#050814] mt-1">
            Promotional Announcement &amp; Countdown Manager
          </h2>
          <p className="text-xs text-[#4B5563] mt-1">
            Manage live discounts, event end dates, banners, and announcement order. Only active, published, non-expired offers appear publicly below Navigation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleRunExpirySweep()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#D1D5DB] bg-white hover:bg-[#F9FAFB] text-xs font-semibold text-[#111827] transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Sync Expirations</span>
          </button>

          <button
            type="button"
            data-testid="admin-create-campaign-btn"
            onClick={openCreateForm}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#164BFF] hover:bg-[#0E35C4] text-white text-xs font-bold transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New Campaign</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Strip */}
      {loading ? (
        showSkeleton ? (
          <AdminKpiGridSkeleton count={4} testId="nitrox-skeleton-admin-campaigns-kpi" />
        ) : (
          <SectionPendingPlaceholder minHeightClass="min-h-[96px]" />
        )
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: 'Total Campaigns', value: stats.total, accent: 'text-[#050814]' },
            { label: 'Active Live', value: stats.active, accent: 'text-[#0E7A38]' },
            { label: 'Scheduled', value: stats.scheduled, accent: 'text-[#164BFF]' },
            { label: 'Expired', value: stats.expired, accent: 'text-[#B42318]' },
          ].map((item) => (
            <div
              key={item.label}
              className="bg-white border border-[#E5E7EB] rounded-2xl px-4 py-3.5"
            >
              <div className="text-xs text-[#6B7280] font-medium">{item.label}</div>
              <div
                className={`font-display text-2xl font-extrabold tabular-nums mt-1 ${item.accent}`}
              >
                {item.value}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Optional Migration 023 Notice */}
      {!usingDirectTable && (
        <div className="rounded-2xl border border-[#C7D7FE] bg-[#EEF4FF] p-4 text-xs text-[#1E3A8A] flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#164BFF]" />
          <div>
            <span className="font-bold">Adaptive Supabase Sync Active:</span> Campaigns are
            saved securely in Supabase right now. Run{' '}
            <code className="font-mono font-bold">
              supabase/migrations/023_discount_campaigns_and_server_pricing.sql
            </code>{' '}
            in the Supabase SQL Editor to enable the dedicated{' '}
            <code className="font-mono">promotional_campaigns</code> table, server-time RPC,
            and automatic PostgreSQL order discount triggers.
          </div>
        </div>
      )}

      {/* Feedback Banner */}
      {feedback && (
        <div
          role={feedback.type === 'err' ? 'alert' : 'status'}
          className={`rounded-xl border px-4 py-3 text-xs font-medium flex items-center justify-between gap-2 ${
            feedback.type === 'ok'
              ? 'bg-[#ECFDF3] border-[#ABEFC6] text-[#067647]'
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
            aria-label="Dismiss message"
            className="p-1 rounded hover:bg-black/5 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Create / Edit Campaign Form */}
      {editorOpen && (
        <form
          onSubmit={handleSave}
          data-testid="admin-campaign-form"
          className="bg-white border border-[#164BFF]/35 rounded-2xl p-5 sm:p-6 space-y-5 shadow-sm"
        >
          <div className="flex items-center justify-between gap-3 border-b border-[#E5E7EB] pb-3">
            <h3 className="font-display text-base font-bold text-[#050814]">
              {form.id ? 'Edit Promotional Campaign' : 'Create Promotional Campaign'}
            </h3>
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              className="p-1.5 rounded-lg hover:bg-[#F3F4F6] text-[#4B5563] cursor-pointer"
              aria-label="Close form"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Core Details */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#111827] mb-1.5">
                Campaign Title *
              </label>
              <input
                type="text"
                required
                maxLength={140}
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="e.g., Year-End Full-Stack Launch Discount"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D1D5DB] text-sm text-[#050814] focus:outline-none focus:border-[#164BFF]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111827] mb-1.5">
                Display Order (Announcement Position)
              </label>
              <input
                type="number"
                min={0}
                value={form.display_order}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    display_order: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D1D5DB] text-sm text-[#050814] tabular-nums focus:outline-none focus:border-[#164BFF]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#111827] mb-1.5">
              Scrolling Announcement Text *
            </label>
            <input
              type="text"
              required
              maxLength={280}
              value={form.announcement_text}
              onChange={(e) =>
                setForm((p) => ({ ...p, announcement_text: e.target.value }))
              }
              placeholder="e.g., Save 25% on Full-Stack Web Apps & 3D Architecture Builds — Limited Time Offer"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#D1D5DB] text-sm text-[#050814] focus:outline-none focus:border-[#164BFF]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#111827] mb-1.5">
              Deal Description (Shown inside View Deals panel)
            </label>
            <textarea
              rows={2}
              maxLength={500}
              value={form.description}
              onChange={(e) =>
                setForm((p) => ({ ...p, description: e.target.value }))
              }
              placeholder="Explain what is included in this promotional discount and how clients redeem it."
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#D1D5DB] text-sm text-[#050814] focus:outline-none focus:border-[#164BFF]"
            />
          </div>

          {/* Discount Configuration */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#111827] mb-1.5">
                Discount Type *
              </label>
              <select
                value={form.discount_type}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    discount_type: e.target.value as CampaignDiscountType,
                  }))
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D1D5DB] text-sm text-[#050814] bg-white focus:outline-none focus:border-[#164BFF]"
              >
                <option value="percentage">Percentage (%)</option>
                <option value="fixed">Fixed Amount ($)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111827] mb-1.5">
                Discount Value ({form.discount_type === 'percentage' ? '1–95%' : form.currency}) *
              </label>
              <input
                type="number"
                required
                step="0.01"
                min="0.01"
                max={form.discount_type === 'percentage' ? 95 : 100000}
                value={form.discount_value}
                onChange={(e) =>
                  setForm((p) => ({ ...p, discount_value: e.target.value }))
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D1D5DB] text-sm text-[#050814] tabular-nums focus:outline-none focus:border-[#164BFF]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111827] mb-1.5">
                Currency
              </label>
              <input
                type="text"
                maxLength={6}
                value={form.currency}
                onChange={(e) =>
                  setForm((p) => ({ ...p, currency: e.target.value.toUpperCase() }))
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D1D5DB] text-sm text-[#050814] uppercase focus:outline-none focus:border-[#164BFF]"
              />
            </div>
          </div>

          {/* Event Schedule & Publish Controls */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#111827] mb-1.5">
                Start Date &amp; Time *
              </label>
              <input
                type="datetime-local"
                required
                value={form.start_local}
                onChange={(e) =>
                  setForm((p) => ({ ...p, start_local: e.target.value }))
                }
                className="w-full px-3 py-2.5 rounded-xl border border-[#D1D5DB] text-xs text-[#050814] focus:outline-none focus:border-[#164BFF]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111827] mb-1.5">
                End Date &amp; Time (Countdown Target) *
              </label>
              <input
                type="datetime-local"
                required
                value={form.end_local}
                onChange={(e) =>
                  setForm((p) => ({ ...p, end_local: e.target.value }))
                }
                className="w-full px-3 py-2.5 rounded-xl border border-[#D1D5DB] text-xs text-[#050814] focus:outline-none focus:border-[#164BFF]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111827] mb-1.5">
                Publication Status
              </label>
              <select
                value={form.status}
                onChange={(e) => {
                  const nextStatus = e.target.value as CampaignStatus;
                  setForm((p) => ({
                    ...p,
                    status: nextStatus,
                    is_active: nextStatus === 'published' ? p.is_active : false,
                  }));
                }}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D1D5DB] text-sm text-[#050814] bg-white focus:outline-none focus:border-[#164BFF]"
              >
                <option value="published">Published</option>
                <option value="draft">Draft</option>
              </select>
            </div>

            <div className="flex items-end pb-1">
              <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={form.is_active}
                  disabled={form.status !== 'published'}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, is_active: e.target.checked }))
                  }
                  className="w-4 h-4 rounded border-[#D1D5DB] accent-[#164BFF]"
                />
                <span className="text-xs font-semibold text-[#111827]">
                  Active on Public Bar
                </span>
              </label>
            </div>
          </div>

          {/* Applicable Services & Projects */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
            <div className="rounded-xl border border-[#E5E7EB] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#050814]">
                  Applicable Services ({form.applicable_service_ids.length} selected)
                </span>
                {form.applicable_service_ids.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setForm((p) => ({ ...p, applicable_service_ids: [] }))
                    }
                    className="text-[11px] font-semibold text-[#164BFF] hover:underline cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
              <p className="text-[11px] text-[#6B7280]">
                Leave both services and projects unchecked to apply agency-wide.
              </p>
              <div className="max-h-40 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 pr-1">
                {services.map((srv) => {
                  const checked = form.applicable_service_ids.includes(srv.id);
                  return (
                    <label
                      key={srv.id}
                      className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                        checked
                          ? 'bg-[#EEF4FF] border-[#164BFF] text-[#050814] font-semibold'
                          : 'bg-[#F9FAFB] border-[#E5E7EB] text-[#374151]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleServiceId(srv.id)}
                        className="accent-[#164BFF]"
                      />
                      <span className="truncate">{srv.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-[#E5E7EB] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#050814]">
                  Applicable Projects ({form.applicable_project_ids.length} selected)
                </span>
                {form.applicable_project_ids.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setForm((p) => ({ ...p, applicable_project_ids: [] }))
                    }
                    className="text-[11px] font-semibold text-[#164BFF] hover:underline cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
              <p className="text-[11px] text-[#6B7280]">
                Select showcase projects if this promotion targets specific builds.
              </p>
              <div className="max-h-40 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 pr-1">
                {projects.map((proj) => {
                  const checked = form.applicable_project_ids.includes(proj.id);
                  return (
                    <label
                      key={proj.id}
                      className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                        checked
                          ? 'bg-[#EEF4FF] border-[#164BFF] text-[#050814] font-semibold'
                          : 'bg-[#F9FAFB] border-[#E5E7EB] text-[#374151]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleProjectId(proj.id)}
                        className="accent-[#164BFF]"
                      />
                      <span className="truncate">{proj.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Promotional Banner Upload */}
          <div className="rounded-xl border border-[#E5E7EB] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[#050814]">
                <ImageIcon className="w-4 h-4 text-[#164BFF]" />
                <span>Promotional Banner (Optional · Max 5 MB)</span>
              </div>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#050814] hover:bg-[#164BFF] text-white text-xs font-semibold transition-colors cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploadingBanner ? 'Uploading…' : 'Upload Banner Image'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  onChange={handleBannerUpload}
                  disabled={uploadingBanner}
                  className="hidden"
                />
              </label>
            </div>

            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
              <input
                type="url"
                value={form.banner_image_url}
                onChange={(e) =>
                  setForm((p) => ({ ...p, banner_image_url: e.target.value }))
                }
                placeholder="https://... or upload an image above"
                className="flex-1 w-full px-3 py-2 rounded-lg border border-[#D1D5DB] text-xs text-[#050814] focus:outline-none focus:border-[#164BFF]"
              />
              {form.banner_image_url && (
                <button
                  type="button"
                  onClick={() => setForm((p) => ({ ...p, banner_image_url: '' }))}
                  className="text-xs font-semibold text-[#B42318] hover:underline cursor-pointer"
                >
                  Remove
                </button>
              )}
            </div>

            {safeBannerPreview && (
              <div className="w-full max-w-xs h-24 rounded-xl overflow-hidden border border-[#E5E7EB] bg-[#050814]">
                <img
                  src={safeBannerPreview}
                  alt="Promotional banner preview"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            )}
          </div>

          {/* Live Announcement Bar Preview */}
          <div className="rounded-xl bg-[#060C22] border border-[#164BFF]/50 px-4 py-2.5 text-white flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs min-w-0">
              <span className="font-extrabold text-[#B7FF00] shrink-0">
                {formatDiscountBadgeLabel({
                  discount_type: form.discount_type,
                  discount_value: Number(form.discount_value) || 0,
                  currency: form.currency || 'USD',
                })}
              </span>
              <span className="text-[#164BFF] font-bold">·</span>
              <span className="truncate text-white/90">
                {form.announcement_text || 'Your announcement preview will appear here…'}
              </span>
            </div>
            <span className="text-[11px] font-mono text-[#B7FF00]">
              Live Ticker Preview
            </span>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E5E7EB]">
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              className="px-4 py-2 rounded-xl border border-[#D1D5DB] text-xs font-semibold text-[#374151] hover:bg-[#F3F4F6] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || uploadingBanner}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#164BFF] hover:bg-[#0E35C4] disabled:opacity-50 text-white text-xs font-bold transition-colors cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving…' : form.id ? 'Save Changes' : 'Create Campaign'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Campaigns List */}
      <div className="bg-white border border-[#E5E7EB] rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E5E7EB] flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-bold text-[#050814]">
            <Layers className="w-4 h-4 text-[#164BFF]" />
            <span>Configured Campaigns ({campaigns.length})</span>
          </div>
          <span className="text-[11px] text-[#6B7280]">
            Use Up / Down arrows to reorder ticker announcements
          </span>
        </div>

        {loading ? (
          showSkeleton ? (
            <div className="p-4">
              <AdminTableSkeleton rows={5} columns={4} testId="nitrox-skeleton-admin-campaigns-list" />
            </div>
          ) : (
            <SectionPendingPlaceholder minHeightClass="min-h-[220px]" />
          )
        ) : campaigns.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm font-semibold text-[#050814]">
              No promotional campaigns created yet
            </p>
            <p className="text-xs text-[#6B7280] max-w-md mx-auto">
              Create your first verified discount event to activate the sticky promotional bar and live countdown directly below the website navigation.
            </p>
            <button
              type="button"
              onClick={openCreateForm}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#164BFF] text-white text-xs font-bold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Create First Campaign</span>
            </button>
          </div>
        ) : (
          <div className="divide-y divide-[#E5E7EB]">
            {campaigns.map((campaign, idx) => {
              const lifecycle = getCampaignLifecycleState(campaign, serverNowMs);
              const badge = lifecycleDisplay(lifecycle);
              const cd = computeCountdownParts(campaign.end_date, serverNowMs);
              const safeImg = campaign.banner_image_url
                ? sanitizeImageSrc(campaign.banner_image_url)
                : null;

              return (
                <div
                  key={campaign.id}
                  className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[#F9FAFB]/70 transition-colors"
                >
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    {/* Reorder Controls */}
                    <div className="flex flex-col gap-1 shrink-0 pt-0.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => void handleMove(idx, -1)}
                        aria-label={`Move ${campaign.title} up`}
                        className="p-1 rounded border border-[#E5E7EB] hover:bg-[#F3F4F6] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5 text-[#374151]" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === campaigns.length - 1}
                        onClick={() => void handleMove(idx, 1)}
                        aria-label={`Move ${campaign.title} down`}
                        className="p-1 rounded border border-[#E5E7EB] hover:bg-[#F3F4F6] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5 text-[#374151]" />
                      </button>
                    </div>

                    {safeImg && (
                      <div className="w-20 h-14 rounded-lg overflow-hidden border border-[#E5E7EB] bg-[#050814] shrink-0">
                        <img
                          src={safeImg}
                          alt={campaign.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] text-[#6B7280]">
                          #{idx + 1}
                        </span>
                        <h4 className="font-display text-sm font-bold text-[#050814]">
                          {campaign.title}
                        </h4>
                        <span className="text-xs font-extrabold text-[#164BFF]">
                          {formatDiscountBadgeLabel(campaign)}
                        </span>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-semibold ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </div>

                      <p className="text-xs text-[#374151] line-clamp-2">
                        {campaign.announcement_text}
                      </p>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#6B7280]">
                        <span className="inline-flex items-center gap-1">
                          <CalendarClock className="w-3.5 h-3.5" />
                          <span>
                            Ends {formatCampaignExpirationLabel(campaign.end_date)}
                          </span>
                        </span>
                        {!cd.isExpired && lifecycle === 'active' && (
                          <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[#0E7A38] font-semibold">
                            <Clock className="w-3 h-3" />
                            <span>
                              {cd.days}d {cd.hours}h {cd.minutes}m {cd.seconds}s left
                            </span>
                          </span>
                        )}
                        <span>
                          Scope:{' '}
                          {campaign.applicable_service_ids.length === 0 &&
                          campaign.applicable_project_ids.length === 0
                            ? 'All Agency Services'
                            : `${campaign.applicable_service_ids.length} service(s), ${campaign.applicable_project_ids.length} project(s)`}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Row Actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleToggleActive(campaign)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                        campaign.is_active
                          ? 'bg-[#FFFAEB] border-[#FEDF89] text-[#B54708] hover:bg-[#FEF0C7]'
                          : 'bg-[#ECFDF3] border-[#ABEFC6] text-[#067647] hover:bg-[#D1FADF]'
                      }`}
                    >
                      <Power className="w-3.5 h-3.5" />
                      <span>{campaign.is_active ? 'Unpublish' : 'Publish'}</span>
                    </button>

                    {lifecycle !== 'expired' && (
                      <button
                        type="button"
                        onClick={() => void handleExpireCampaign(campaign)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#FECDCA] bg-white hover:bg-[#FEF3F2] text-xs font-semibold text-[#B42318] cursor-pointer"
                      >
                        <Clock className="w-3.5 h-3.5" />
                        <span>Expire</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => openEditForm(campaign)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D1D5DB] bg-white hover:bg-[#F3F4F6] text-xs font-semibold text-[#111827] cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleDelete(campaign)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#FECDCA] bg-[#FEF3F2] hover:bg-[#FEE4E2] text-xs font-semibold text-[#B42318] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
