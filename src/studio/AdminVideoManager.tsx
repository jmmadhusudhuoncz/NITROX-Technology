import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Film,
  Plus,
  Upload,
  Trash2,
  Edit3,
  Eye,
  EyeOff,
  Save,
  X,
  CheckCircle2,
  AlertTriangle,
  Smartphone,
  Monitor,
  Sliders,
  Image as ImageIcon,
  RefreshCw,
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../lib/supabaseClient';
import { checkSchemaStatus, logStudioActivity } from '../lib/cmsService';
import type { SiteVideoAnimation, VideoOverlayTint, VideoSectionId } from '../types/database';
import {
  BASELINE_VIDEO_ANIMATIONS,
  VIDEO_OVERLAY_TINT_OPTIONS,
  VIDEO_POSITION_OPTIONS,
  VIDEO_SECTION_OPTIONS,
  normalizeOverlayIntensity,
  normalizeVideoAnimationRow,
  sanitizeVideoPosition,
  sanitizeVideoUrl,
} from '../utils/videoAnimation';
import { AmbientVideoBackground } from '../components/AmbientVideoBackground';
import {
  AdminCardsGridSkeleton,
  SectionPendingPlaceholder,
} from '../components/NitroxSkeletons';
import { useDelayedSkeleton } from '../hooks/useDelayedSkeleton';
import {
  WEBSITE_MEDIA_BUCKET,
  deleteMediaFromStorage,
  resolveWebsiteMediaUrl,
  uploadMediaWithFallback,
  verifyUploadedMediaReachable,
} from '../utils/storageHelper';
import {
  executeAdaptiveUpsert,
  executeAdaptiveDelete,
  isTableAvailableInLiveDb,
  markTableMissingInLiveDb,
} from '../utils/schemaAdapter';

interface AdminVideoManagerProps {
  onChanged: () => Promise<void>;
}

const EMPTY_FORM: Omit<SiteVideoAnimation, 'id' | 'created_at' | 'updated_at'> = {
  title: '',
  section: 'home',
  video_url: '',
  mobile_video_url: null,
  poster_url: null,
  fallback_image_url: null,
  is_enabled: true,
  autoplay: true,
  muted: true,
  loop: true,
  plays_inline: true,
  overlay_intensity: 62,
  overlay_tint: 'emerald-dark',
  object_position: 'center',
  animation_style: '',
  visual_theme: '',
  duration_seconds: null,
  display_order: 1,
};

async function uploadMediaAsset(
  file: File,
  folder: 'videos' | 'mobile-videos' | 'posters',
  maxMb: number
): Promise<{ url?: string; error?: string }> {
  const res = await uploadMediaWithFallback(file, {
    preferredBucket: WEBSITE_MEDIA_BUCKET,
    folder,
    maxSizeMb: maxMb,
    allowDataUrlFallbackMaxKb: 0,
  });
  if (!res.success || !res.publicUrl) {
    return { error: res.error || 'Video/poster upload failed.' };
  }
  const reach = await verifyUploadedMediaReachable(res.publicUrl);
  if (!reach.reachable) {
    await deleteMediaFromStorage(res.publicUrl);
    return {
      error:
        reach.error ||
        `Uploaded file "${file.name}" could not be verified as publicly reachable.`,
    };
  }
  return { url: res.publicUrl };
}

export function AdminVideoManager({ onChanged }: AdminVideoManagerProps) {
  const [rows, setRows] = useState<SiteVideoAnimation[]>([]);
  const [loading, setLoading] = useState(true);
  const showSkeleton = useDelayedSkeleton(loading, 160);
  const [tableMissing, setTableMissing] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [form, setForm] = useState<Omit<SiteVideoAnimation, 'id' | 'created_at' | 'updated_at'>>(
    EMPTY_FORM
  );
  const initialMediaUrlsRef = useRef<string[]>([]);
  const sessionUploadedUrlsRef = useRef<string[]>([]);

  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [uploadingField, setUploadingField] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadVideos = async () => {
    setLoading(true);
    setTableMissing(false);

    let baseList: SiteVideoAnimation[] = isSupabaseConfigured ? [] : BASELINE_VIDEO_ANIMATIONS;
    const deletedIds = new Set<string>();
    let remoteExtMap: Record<string, Record<string, unknown>> = {};

    if (isSupabaseConfigured && supabase) {
      await checkSchemaStatus();
      let loadedFromDb = false;
      if (isTableAvailableInLiveDb('site_video_animations')) {
        const { data, error } = await supabase
          .from('site_video_animations')
          .select('*')
          .order('display_order', { ascending: true });

        if (!error && Array.isArray(data)) {
          baseList = (data as Record<string, unknown>[]).map((r, i) =>
            normalizeVideoAnimationRow(r, i)
          );
          loadedFromDb = true;
        } else if (
          error &&
          (error.code === 'PGRST205' ||
            error.message.toLowerCase().includes('could not find the table'))
        ) {
          markTableMissingInLiveDb('site_video_animations');
        }
      }

      const [kvRes, delRes, extRes] = await Promise.all([
        !loadedFromDb
          ? supabase
              .from('site_settings')
              .select('setting_value')
              .eq('setting_key', 'cms_collection_site_video_animations')
              .maybeSingle()
          : Promise.resolve({ data: null }),
        supabase
          .from('site_settings')
          .select('setting_value')
          .eq('setting_key', 'cms_deleted_ids_site_video_animations')
          .maybeSingle(),
        supabase
          .from('site_settings')
          .select('setting_value')
          .eq('setting_key', 'cms_ext_site_video_animations')
          .maybeSingle(),
      ]);

      if (
        !loadedFromDb &&
        kvRes.data &&
        Array.isArray((kvRes.data as Record<string, unknown>).setting_value) &&
        ((kvRes.data as Record<string, unknown>).setting_value as unknown[]).length > 0
      ) {
        baseList = (
          (kvRes.data as Record<string, unknown>).setting_value as Record<string, unknown>[]
        ).map((r, i) => normalizeVideoAnimationRow(r, i));
      }

      if (delRes.data && Array.isArray((delRes.data as Record<string, unknown>).setting_value)) {
        for (const id of (delRes.data as Record<string, unknown>).setting_value as unknown[]) {
          deletedIds.add(String(id));
        }
      }

      if (
        extRes.data &&
        (extRes.data as Record<string, unknown>).setting_value &&
        typeof (extRes.data as Record<string, unknown>).setting_value === 'object'
      ) {
        remoteExtMap = (extRes.data as Record<string, unknown>).setting_value as Record<
          string,
          Record<string, unknown>
        >;
      }
    }

    const byId = new Map<string, SiteVideoAnimation>();
    baseList.forEach((v, idx) => {
      if (deletedIds.has(v.id)) return;
      const ext = remoteExtMap[v.id];
      byId.set(
        v.id,
        ext
          ? normalizeVideoAnimationRow(
              { ...(v as unknown as Record<string, unknown>), ...ext },
              idx
            )
          : v
      );
    });

    Object.entries(remoteExtMap).forEach(([extId, extData], idx) => {
      if (!deletedIds.has(extId) && !byId.has(extId)) {
        byId.set(extId, normalizeVideoAnimationRow({ id: extId, ...extData }, idx));
      }
    });

    setRows(Array.from(byId.values()).sort((a, b) => a.display_order - b.display_order));
    setLoading(false);
  };

  useEffect(() => {
    void loadVideos();
  }, []);

  const sectionCoverage = useMemo(() => {
    const activeBySection = new Map<VideoSectionId, SiteVideoAnimation>();
    for (const item of rows) {
      if (item.is_enabled && !activeBySection.has(item.section)) {
        activeBySection.set(item.section, item);
      }
    }
    return activeBySection;
  }, [rows]);

  const startCreate = (presetSection?: VideoSectionId) => {
    setFeedback(null);
    setEditingId(null);
    setIsCreating(true);
    initialMediaUrlsRef.current = [];
    sessionUploadedUrlsRef.current = [];
    setForm({
      ...EMPTY_FORM,
      section: presetSection || 'home',
      display_order: rows.length + 1,
    });
  };

  const startEdit = (item: SiteVideoAnimation) => {
    setFeedback(null);
    setIsCreating(false);
    setEditingId(item.id);
    initialMediaUrlsRef.current = [
      item.video_url,
      item.mobile_video_url || '',
      item.poster_url || '',
      item.fallback_image_url || '',
    ].filter(Boolean);
    sessionUploadedUrlsRef.current = [];
    setForm({
      title: item.title,
      section: item.section,
      video_url: item.video_url,
      mobile_video_url: item.mobile_video_url,
      poster_url: item.poster_url,
      fallback_image_url: item.fallback_image_url,
      is_enabled: item.is_enabled,
      autoplay: item.autoplay,
      muted: item.muted,
      loop: item.loop,
      plays_inline: item.plays_inline,
      overlay_intensity: item.overlay_intensity,
      overlay_tint: item.overlay_tint,
      object_position: item.object_position,
      animation_style: item.animation_style || '',
      visual_theme: item.visual_theme || '',
      duration_seconds: item.duration_seconds,
      display_order: item.display_order,
    });
  };

  const cancelEditor = () => {
    setIsCreating(false);
    setEditingId(null);
    setFeedback(null);
    initialMediaUrlsRef.current = [];
    sessionUploadedUrlsRef.current = [];
  };

  const handleFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    field: 'video_url' | 'mobile_video_url' | 'poster_url' | 'fallback_image_url'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingField(field);
    setFeedback(null);

    const folder =
      field === 'video_url'
        ? 'videos'
        : field === 'mobile_video_url'
        ? 'mobile-videos'
        : 'posters';
    const maxMb = field.includes('video') ? 50 : 10;

    const res = await uploadMediaAsset(file, folder, maxMb);
    setUploadingField(null);

    if (res.error) {
      setFeedback({ type: 'err', text: res.error });
    } else if (res.url) {
      sessionUploadedUrlsRef.current.push(res.url);
      setForm((prev) => ({
        ...prev,
        [field]: res.url,
        ...(field === 'poster_url' && !prev.fallback_image_url
          ? { fallback_image_url: res.url }
          : {}),
      }));
      setFeedback({
        type: 'ok',
        text: `Uploaded ${file.name} to ${WEBSITE_MEDIA_BUCKET} and verified public URL. Click Save to publish.`,
      });
    }
    e.target.value = '';
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const cleanTitle = form.title.trim();
    const cleanVideoUrl = sanitizeVideoUrl(form.video_url);
    const cleanMobileUrl = sanitizeVideoUrl(form.mobile_video_url);
    const cleanPosterUrl = sanitizeVideoUrl(form.poster_url);
    const cleanFallbackUrl = sanitizeVideoUrl(form.fallback_image_url);

    if (!cleanTitle) {
      setFeedback({ type: 'err', text: 'Please enter a descriptive title for the animation.' });
      return;
    }
    if (!cleanVideoUrl) {
      setFeedback({
        type: 'err',
        text: 'Please upload a video or enter a valid /assets/... or https:// video URL.',
      });
      return;
    }
    setSaving(true);
    const payload = {
      title: cleanTitle,
      section: form.section,
      video_url: cleanVideoUrl,
      mobile_video_url: cleanMobileUrl,
      poster_url: cleanPosterUrl,
      fallback_image_url: cleanFallbackUrl || cleanPosterUrl,
      is_enabled: form.is_enabled,
      autoplay: form.autoplay,
      muted: form.muted,
      loop: form.loop,
      plays_inline: form.plays_inline,
      overlay_intensity: normalizeOverlayIntensity(form.overlay_intensity, 62),
      overlay_tint: form.overlay_tint,
      object_position: sanitizeVideoPosition(form.object_position),
      animation_style: form.animation_style?.trim() || null,
      visual_theme: form.visual_theme?.trim() || null,
      duration_seconds:
        form.duration_seconds !== null && !Number.isNaN(Number(form.duration_seconds))
          ? Number(form.duration_seconds)
          : null,
      display_order: Number(form.display_order) || 1,
    };

    const result = await executeAdaptiveUpsert(
      'site_video_animations',
      payload,
      editingId || undefined
    );

    if (!result.success) {
      setSaving(false);
      // Roll back newly uploaded Storage objects from this unsaved session
      const initialSet = new Set(initialMediaUrlsRef.current);
      for (const orphanUrl of sessionUploadedUrlsRef.current) {
        if (!initialSet.has(orphanUrl)) {
          await deleteMediaFromStorage(orphanUrl);
        }
      }
      sessionUploadedUrlsRef.current = [];
      setFeedback({ type: 'err', text: result.error || 'Could not save video animation.' });
      return;
    }

    const persistedUrl = result.data?.video_url ? String(result.data.video_url) : '';
    if (result.data && persistedUrl !== cleanVideoUrl) {
      setSaving(false);
      setFeedback({
        type: 'err',
        text: 'Database record updated, but video_url verification mismatch occurred. Please refresh and verify.',
      });
      return;
    }

    // Delete replaced Storage assets ONLY after verified DB save & when unreferenced by other video slots
    const activeMediaSet = new Set(
      [
        cleanVideoUrl,
        cleanMobileUrl || '',
        cleanPosterUrl || '',
        cleanFallbackUrl || '',
      ].filter(Boolean)
    );
    for (const prevUrl of initialMediaUrlsRef.current) {
      if (!activeMediaSet.has(prevUrl)) {
        const stillReferenced = rows.some(
          (r) =>
            r.id !== (editingId || String(result.data?.id || '')) &&
            [r.video_url, r.mobile_video_url, r.poster_url, r.fallback_image_url].includes(prevUrl)
        );
        if (!stillReferenced) {
          await deleteMediaFromStorage(prevUrl);
        }
      }
    }
    initialMediaUrlsRef.current = [];
    sessionUploadedUrlsRef.current = [];

    await logStudioActivity(
      editingId ? 'update' : 'create',
      'site_video_animations',
      result.data?.id ? String(result.data.id) : editingId || undefined,
      { title: cleanTitle, section: form.section }
    );

    await loadVideos();
    await onChanged();
    setSaving(false);
    setIsCreating(false);
    setEditingId(null);
    setFeedback({
      type: 'ok',
      text: editingId
        ? `Updated "${cleanTitle}" and synced live website.`
        : `Published "${cleanTitle}" to ${form.section.toUpperCase()} section.`,
    });
  };

  const handleQuickToggle = async (item: SiteVideoAnimation) => {
    const nextEnabled = !item.is_enabled;
    const res = await executeAdaptiveUpsert(
      'site_video_animations',
      { ...item, is_enabled: nextEnabled },
      item.id
    );

    if (!res.success) {
      setFeedback({ type: 'err', text: res.error || 'Could not toggle video animation.' });
      return;
    }

    await logStudioActivity('toggle', 'site_video_animations', item.id, {
      is_enabled: nextEnabled,
      section: item.section,
    });
    await loadVideos();
    await onChanged();
  };

  const handleDelete = async (item: SiteVideoAnimation) => {
    setDeletingId(item.id);
    // Delete DB record first before removing Storage objects
    const res = await executeAdaptiveDelete('site_video_animations', item.id);
    setDeletingId(null);

    if (!res.success) {
      setFeedback({ type: 'err', text: res.error || 'Could not delete video animation.' });
      return;
    }

    for (const mediaUrl of [
      item.video_url,
      item.mobile_video_url,
      item.poster_url,
      item.fallback_image_url,
    ]) {
      if (mediaUrl) {
        await deleteMediaFromStorage(mediaUrl);
      }
    }

    await logStudioActivity('delete', 'site_video_animations', item.id, {
      title: item.title,
      section: item.section,
    });
    await loadVideos();
    await onChanged();
    setFeedback({ type: 'ok', text: `Deleted "${item.title}" and cleaned up ${WEBSITE_MEDIA_BUCKET} assets.` });
  };

  const livePreviewVideo: SiteVideoAnimation = {
    id: editingId || 'preview-video',
    ...form,
    video_url: resolveWebsiteMediaUrl(
      previewDevice === 'mobile' && sanitizeVideoUrl(form.mobile_video_url)
        ? sanitizeVideoUrl(form.mobile_video_url) || form.video_url
        : form.video_url,
      WEBSITE_MEDIA_BUCKET
    ),
    poster_url: form.poster_url
      ? resolveWebsiteMediaUrl(form.poster_url, WEBSITE_MEDIA_BUCKET)
      : null,
    fallback_image_url: form.fallback_image_url
      ? resolveWebsiteMediaUrl(form.fallback_image_url, WEBSITE_MEDIA_BUCKET)
      : null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const editorOpen = isCreating || Boolean(editingId);

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#B7FF00] mb-1">
            <Film className="w-4 h-4" />
            <span>Ambient Motion Engine</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
            Video Animation Manager
          </h1>
          <p className="text-xs sm:text-sm text-[#9AA6B2] mt-1">
            Upload, preview, position, and assign background animation videos across all 10
            NITROX Technologies website sections with overlay contrast and fallback controls.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => void loadVideos()}
            className="px-3.5 py-2.5 rounded-xl bg-[#111820] hover:bg-[#19232E] border border-white/10 text-xs font-mono text-[#B8C2CC] inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => startCreate()}
            className="px-4 py-2.5 rounded-xl bg-[#B7FF00] hover:bg-[#C8FF33] text-[#080D12] text-xs font-bold inline-flex items-center gap-2 shadow-lg"
          >
            <Plus className="w-4 h-4" />
            Add Video Animation
          </button>
        </div>
      </div>

      {/* Migration Notice when 007 hasn't been executed yet */}
      {tableMissing && (
        <div className="p-5 rounded-2xl bg-[#F59E0B]/10 border border-[#F59E0B]/35 flex items-start gap-3.5">
          <AlertTriangle className="w-5 h-5 text-[#F59E0B] shrink-0 mt-0.5" />
          <div className="text-xs text-[#E5EBF0] space-y-1">
            <p className="font-bold text-[#F59E0B]">
              Database Migration Required for Live Editing (007_video_animations.sql)
            </p>
            <p className="text-[#B8C2CC] leading-relaxed">
              Showing the 5 approved baseline placements right now. Run{' '}
              <code className="font-mono text-white">
                /supabase/migrations/007_video_animations.sql
              </code>{' '}
              once in your Supabase SQL Editor to create{' '}
              <code className="font-mono text-[#B7FF00]">public.site_video_animations</code> and
              the <code className="font-mono text-[#B7FF00]">website-media</code> storage bucket so
              uploads, section reassignments, and toggles persist in Supabase.
            </p>
          </div>
        </div>
      )}

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`p-4 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            feedback.type === 'ok'
              ? 'bg-[#B7FF00]/15 border-[#B7FF00]/40 text-[#C6F68D]'
              : 'bg-[#EF4444]/15 border-[#EF4444]/40 text-[#FCA5A5]'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss message"
            className="text-white/60 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 10-Section Coverage Matrix */}
      <div className="bg-[#111820] border border-white/10 rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <p className="text-xs font-mono uppercase tracking-wider text-[#9AA6B2]">
            Website Section Assignment Map (10 Sections)
          </p>
          <span className="text-[11px] font-mono text-[#B7FF00]">
            {sectionCoverage.size} Active • {10 - sectionCoverage.size} Video-Free
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          {VIDEO_SECTION_OPTIONS.map((sec) => {
            const assigned = sectionCoverage.get(sec.id);
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => (assigned ? startEdit(assigned) : startCreate(sec.id))}
                className={`p-3 rounded-xl border text-left transition-all ${
                  assigned
                    ? 'bg-[#B7FF00]/12 border-[#B7FF00]/40 hover:border-[#B7FF00]'
                    : 'bg-[#0B1218] border-white/8 hover:border-white/25'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-xs font-bold text-white truncate">{sec.label}</span>
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      assigned ? 'bg-[#B7FF00]' : 'bg-white/20'
                    }`}
                  />
                </div>
                <p className="text-[10px] font-mono text-[#8B97A4] truncate mt-1">
                  {assigned ? assigned.title : 'Clean (No Video)'}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Add / Edit Modal Panel + Live Preview Sandbox */}
      {editorOpen && (
        <form
          onSubmit={handleSave}
          className="bg-[#111820] border border-[#B7FF00]/40 rounded-2xl p-6 space-y-6 shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-white/10 pb-4">
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                {editingId ? 'Edit Video Animation' : 'Create New Video Animation'}
              </h2>
              <p className="text-xs text-[#8B97A4]">
                Preview live readability &amp; overlay contrast before publishing to the website.
              </p>
            </div>
            <button
              type="button"
              onClick={cancelEditor}
              aria-label="Close editor"
              className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-[#B8C2CC]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            {/* Left: Form Controls */}
            <div className="xl:col-span-7 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-mono uppercase text-[#9AA6B2] mb-1.5">
                    Animation Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.title}
                    onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                    placeholder="e.g. Spline 3D Chromatic Prism"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#080D12] border border-white/15 text-xs text-white focus:outline-none focus:border-[#B7FF00]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-mono uppercase text-[#9AA6B2] mb-1.5">
                    Assigned Website Section *
                  </label>
                  <select
                    value={form.section}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, section: e.target.value as VideoSectionId }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#080D12] border border-white/15 text-xs text-white focus:outline-none focus:border-[#B7FF00]"
                  >
                    {VIDEO_SECTION_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label} — {opt.description}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Desktop Video URL + Upload */}
              <div>
                <label className="block text-[11px] font-mono uppercase text-[#9AA6B2] mb-1.5">
                  Desktop Video Source (MP4 / WebM) *
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      required
                      value={form.video_url}
                      onChange={(e) => setForm((p) => ({ ...p, video_url: e.target.value }))}
                      placeholder="https://... or upload MP4/WebM"
                      className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#080D12] border border-white/15 text-xs text-white font-mono focus:outline-none focus:border-[#B7FF00]"
                    />
                    <label className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white cursor-pointer inline-flex items-center justify-center gap-1.5 shrink-0">
                      <Upload className="w-3.5 h-3.5 text-[#B7FF00]" />
                      <span>{uploadingField === 'video_url' ? 'Uploading...' : 'Upload Video'}</span>
                      <input
                        type="file"
                        accept="video/mp4,video/webm"
                        className="hidden"
                        onChange={(e) => void handleFileUpload(e, 'video_url')}
                      />
                    </label>
                  </div>
                </div>

                {/* Optional Mobile-Specific Video URL + Upload */}
                <div>
                  <label className="block text-[11px] font-mono uppercase text-[#9AA6B2] mb-1.5">
                    Mobile-Specific Video Source (Optional, used &lt; 768px)
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={form.mobile_video_url || ''}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, mobile_video_url: e.target.value || null }))
                      }
                      placeholder="Leave blank to reuse desktop video"
                      className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#080D12] border border-white/15 text-xs text-white font-mono focus:outline-none focus:border-[#B7FF00]"
                    />
                    <label className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white cursor-pointer inline-flex items-center justify-center gap-1.5 shrink-0">
                      <Smartphone className="w-3.5 h-3.5 text-[#B7FF00]" />
                      <span>
                        {uploadingField === 'mobile_video_url' ? 'Uploading...' : 'Mobile Video'}
                      </span>
                      <input
                        type="file"
                        accept="video/mp4,video/webm"
                        className="hidden"
                        onChange={(e) => void handleFileUpload(e, 'mobile_video_url')}
                      />
                    </label>
                  </div>
                </div>

                {/* Poster & Fallback Image */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-mono uppercase text-[#9AA6B2] mb-1.5">
                      Poster Image (Instant Paint)
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={form.poster_url || ''}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, poster_url: e.target.value || null }))
                        }
                        placeholder="https://... or upload poster image"
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[#080D12] border border-white/15 text-xs text-white font-mono focus:outline-none focus:border-[#B7FF00]"
                    />
                    <label className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs text-white cursor-pointer inline-flex items-center gap-1 shrink-0">
                      <ImageIcon className="w-3.5 h-3.5 text-[#B7FF00]" />
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => void handleFileUpload(e, 'poster_url')}
                      />
                    </label>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-mono uppercase text-[#9AA6B2] mb-1.5">
                    Fallback Image (Reduced Motion / Save-Data)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={form.fallback_image_url || ''}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, fallback_image_url: e.target.value || null }))
                      }
                      placeholder="Defaults to poster image"
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[#080D12] border border-white/15 text-xs text-white font-mono focus:outline-none focus:border-[#B7FF00]"
                    />
                    <label className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs text-white cursor-pointer inline-flex items-center gap-1 shrink-0">
                      <ImageIcon className="w-3.5 h-3.5 text-[#B7FF00]" />
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => void handleFileUpload(e, 'fallback_image_url')}
                      />
                    </label>
                  </div>
                </div>
              </div>

              {/* Overlay Intensity, Tint, Positioning */}
              <div className="p-4 rounded-xl bg-[#0B1218] border border-white/10 space-y-4">
                <div className="flex items-center gap-2 text-xs font-mono text-[#B7FF00] uppercase">
                  <Sliders className="w-3.5 h-3.5" />
                  <span>Readability Overlay &amp; Framing Controls</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="flex items-center justify-between text-[11px] font-mono text-[#B8C2CC] mb-1.5">
                      <span>Overlay Intensity</span>
                      <span className="text-[#B7FF00] font-bold">{form.overlay_intensity}%</span>
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={95}
                      value={form.overlay_intensity}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          overlay_intensity: normalizeOverlayIntensity(Number(e.target.value)),
                        }))
                      }
                      className="w-full accent-[#B7FF00]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-mono text-[#B8C2CC] mb-1.5">
                      Overlay Tint Style
                    </label>
                    <select
                      value={form.overlay_tint}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          overlay_tint: e.target.value as VideoOverlayTint,
                        }))
                      }
                      className="w-full px-3 py-2 rounded-lg bg-[#080D12] border border-white/15 text-xs text-white"
                    >
                      {VIDEO_OVERLAY_TINT_OPTIONS.map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-mono text-[#B8C2CC] mb-1.5">
                      Video Framing (object-position)
                    </label>
                    <select
                      value={form.object_position}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, object_position: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-lg bg-[#080D12] border border-white/15 text-xs text-white"
                    >
                      {VIDEO_POSITION_OPTIONS.map((pos) => (
                        <option key={pos.value} value={pos.value}>
                          {pos.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Playback Toggles */}
                <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-white/10 text-xs text-[#D5E1DA]">
                  {[
                    { key: 'is_enabled', label: 'Enabled (Live)' },
                    { key: 'autoplay', label: 'Autoplay' },
                    { key: 'muted', label: 'Muted' },
                    { key: 'loop', label: 'Loop' },
                    { key: 'plays_inline', label: 'Plays Inline (Mobile)' },
                  ].map((opt) => (
                    <label key={opt.key} className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(form[opt.key as keyof typeof form])}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, [opt.key]: e.target.checked }))
                        }
                        className="w-4 h-4 rounded accent-[#B7FF00]"
                      />
                      <span>{opt.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>

            {/* Right: Live Glassmorphism Preview Before Publishing */}
            <div className="xl:col-span-5 flex flex-col space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-mono uppercase tracking-wider text-[#B7FF00]">
                  Live Section Preview Before Publishing
                </span>
                <div className="inline-flex rounded-lg bg-[#080D12] border border-white/10 p-0.5">
                  <button
                    type="button"
                    onClick={() => setPreviewDevice('desktop')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-mono inline-flex items-center gap-1 ${
                      previewDevice === 'desktop'
                        ? 'bg-[#B7FF00] text-[#080D12] font-bold'
                        : 'text-[#8B97A4]'
                    }`}
                  >
                    <Monitor className="w-3 h-3" />
                    Desktop
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewDevice('mobile')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-mono inline-flex items-center gap-1 ${
                      previewDevice === 'mobile'
                        ? 'bg-[#B7FF00] text-[#080D12] font-bold'
                        : 'text-[#8B97A4]'
                    }`}
                  >
                    <Smartphone className="w-3 h-3" />
                    Mobile
                  </button>
                </div>
              </div>

              <div
                className={`relative overflow-hidden rounded-2xl border border-[#B7FF00]/40 bg-[#080D12] shadow-2xl mx-auto w-full transition-all ${
                  previewDevice === 'mobile' ? 'max-w-[270px] min-h-[340px]' : 'min-h-[290px]'
                }`}
              >
                <AmbientVideoBackground
                  section={form.section}
                  videoOverride={livePreviewVideo}
                  priority
                />
                <div className="relative z-10 p-6 flex flex-col justify-between h-full min-h-[290px]">
                  <div className="inline-flex items-center gap-2 self-start px-3 py-1 rounded-full bg-white/10 backdrop-blur-md border border-[#B7FF00]/45 text-[10px] font-mono font-bold text-[#D8F3B0] uppercase">
                    <span>Section: {form.section}</span>
                    <span>•</span>
                    <span>{form.overlay_intensity}% Scrim</span>
                  </div>

                  <div className="space-y-2.5 mt-8">
                    <h3 className="font-display text-xl sm:text-2xl font-extrabold text-white uppercase leading-tight">
                      NITROX <span className="text-[#B7FF00]">TECHNOLOGIES</span>
                    </h3>
                    <p className="text-xs text-[#D4E0D9] leading-relaxed">
                      Verify text contrast and visual framing here before saving. The overlay
                      keeps white and electric-lime typography clear across desktop and mobile.
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <span className="px-3 py-1.5 rounded-full bg-[#B7FF00] text-[#080D12] text-[11px] font-bold">
                        Primary CTA
                      </span>
                      <span className="px-3 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/20 text-white text-[11px]">
                        Glass Pill
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={cancelEditor}
                  className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs text-[#B8C2CC]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || Boolean(uploadingField)}
                  className="px-5 py-2.5 rounded-xl bg-[#B7FF00] hover:bg-[#C8FF33] disabled:opacity-50 text-[#080D12] text-xs font-bold inline-flex items-center gap-2"
                >
                  <Save className="w-4 h-4" />
                  <span>{saving ? 'Saving...' : editingId ? 'Save Changes' : 'Publish Video'}</span>
                </button>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* Video Animation Inventory List */}
      <div className="space-y-4">
        <h2 className="font-display text-lg font-bold text-white">
          Configured Video Animations ({rows.length})
        </h2>

        {loading ? (
          showSkeleton ? (
            <AdminCardsGridSkeleton
              count={6}
              columnsClass="grid-cols-1 md:grid-cols-2 xl:grid-cols-3"
              testId="nitrox-skeleton-admin-videos"
            />
          ) : (
            <SectionPendingPlaceholder minHeightClass="min-h-[240px]" />
          )
        ) : rows.length === 0 ? (
          <div className="p-10 rounded-2xl bg-[#111820] border border-white/10 text-center space-y-3">
            <Film className="w-8 h-8 text-[#B7FF00] mx-auto" />
            <p className="text-sm text-white font-semibold">No video animations configured yet.</p>
            <button
              type="button"
              onClick={() => startCreate('home')}
              className="px-4 py-2 rounded-xl bg-[#B7FF00] text-[#080D12] text-xs font-bold"
            >
              Add Your First Video Animation
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {rows.map((item) => (
              <div
                key={item.id}
                className={`rounded-2xl bg-[#111820] border overflow-hidden flex flex-col justify-between transition-all ${
                  item.is_enabled ? 'border-[#B7FF00]/35' : 'border-white/10 opacity-75'
                }`}
              >
                {/* Live Poster / Hover Video Preview */}
                <div className="relative h-44 bg-[#080D12] overflow-hidden">
                  <AmbientVideoBackground section={item.section} videoOverride={item} />
                  <div className="relative z-10 p-3 flex items-start justify-between">
                    <span className="px-2.5 py-1 rounded-full bg-[#080D12]/80 backdrop-blur-md border border-[#B7FF00]/45 text-[10px] font-mono font-bold uppercase text-[#B7FF00]">
                      {item.section}
                    </span>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[10px] font-mono font-bold uppercase ${
                        item.is_enabled
                          ? 'bg-[#B7FF00] text-[#080D12]'
                          : 'bg-white/15 text-[#CBD5E1]'
                      }`}
                    >
                      {item.is_enabled ? 'Active' : 'Disabled'}
                    </span>
                  </div>
                </div>

                {/* Metadata & Actions */}
                <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                  <div className="space-y-1.5">
                    <h3 className="font-display text-sm font-bold text-white leading-snug">
                      {item.title}
                    </h3>
                    <div className="flex flex-wrap gap-1.5 text-[10px] font-mono text-[#9AA6B2]">
                      <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10">
                        Overlay: {item.overlay_intensity}% ({item.overlay_tint})
                      </span>
                      <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10">
                        Pos: {item.object_position}
                      </span>
                      {item.mobile_video_url && (
                        <span className="px-2 py-0.5 rounded bg-[#B7FF00]/15 text-[#B7FF00]">
                          Mobile Video
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-3 border-t border-white/10">
                    <button
                      type="button"
                      onClick={() => void handleQuickToggle(item)}
                      className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-mono text-[#D5E1DA] inline-flex items-center gap-1.5"
                    >
                      {item.is_enabled ? (
                        <>
                          <EyeOff className="w-3.5 h-3.5 text-[#F59E0B]" />
                          Disable
                        </>
                      ) : (
                        <>
                          <Eye className="w-3.5 h-3.5 text-[#B7FF00]" />
                          Enable
                        </>
                      )}
                    </button>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => startEdit(item)}
                        className="px-3 py-1.5 rounded-lg bg-[#B7FF00]/15 hover:bg-[#B7FF00]/25 border border-[#B7FF00]/35 text-[11px] font-semibold text-[#B7FF00] inline-flex items-center gap-1.5"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        Edit / Replace
                      </button>
                      <button
                        type="button"
                        disabled={deletingId === item.id || tableMissing}
                        onClick={() => void handleDelete(item)}
                        aria-label={`Delete ${item.title}`}
                        className="p-1.5 rounded-lg bg-[#EF4444]/10 hover:bg-[#EF4444]/20 border border-[#EF4444]/25 text-[#FCA5A5] disabled:opacity-40"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
