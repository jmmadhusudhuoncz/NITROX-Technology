import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Image as ImageIcon,
  Layers,
  Search,
  Sparkles,
  Upload,
  UserCheck,
} from 'lucide-react';
import { OptimizedImage } from '../components/OptimizedImage';
import {
  saveGlobalMediaAssetMetadata,
  saveWebsiteSectionMedia,
  recordAssetVersionSnapshot,
} from '../lib/cmsService';
import { savePromotionalAd, uploadAdPosterFile } from '../lib/adsService';
import type { AboutAgencyCmsDocument } from '../utils/aboutAgencyCms';
import type {
  Department,
  PromotionalAd,
  WebsiteSectionMedia,
} from '../types/database';
import { optimizeImageForUpload } from '../utils/mediaOptimization';
import { executeAdaptiveUpsert } from '../utils/schemaAdapter';
import {
  WEBSITE_MEDIA_BUCKET,
  deleteMediaFromStorage,
  uploadMediaWithFallback,
  verifyUploadedMediaReachable,
} from '../utils/storageHelper';
import {
  buildWebsiteVisualAuditManifest,
  computeVisualAuditSummary,
  type VisualAuditItem,
} from '../utils/visualAssetAudit';
import type { UsageLookupSources } from '../utils/websiteMediaCms';

interface VisualAuditPanelProps {
  sectionMediaList: WebsiteSectionMedia[];
  usageSources: UsageLookupSources;
  promotionalAds: PromotionalAd[];
  departments: Department[];
  aboutAgencyCms?: AboutAgencyCmsDocument | null;
  onOpenInAiStudio: (item: VisualAuditItem) => void;
  onDataChanged: () => Promise<void> | void;
  onFeedback: (msg: string) => void;
  onError: (msg: string) => void;
}

async function measureImageFileDimensions(
  file: File
): Promise<{ width: number; height: number } | null> {
  if (typeof window === 'undefined' || !file.type.startsWith('image/')) return null;
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image decode failed'));
      el.src = objectUrl;
    });
    if (!img.naturalWidth || !img.naturalHeight) return null;
    return { width: img.naturalWidth, height: img.naturalHeight };
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function getFolderForAuditItem(item: VisualAuditItem): string {
  switch (item.sectionKey) {
    case 'homepage_hero':
    case 'robot_showcase':
      return 'hero';
    case 'about_agency':
      return 'about';
    case 'featured_projects':
      return item.entityType === 'ad' ? 'posters' : 'projects';
    case 'our_services':
      return 'services';
    case 'teams':
      return 'team';
    case 'why_nitrox':
    case 'client_reviews':
    case 'contact_section':
    case 'footer':
    default:
      return 'about';
  }
}

export function VisualAuditPanel({
  sectionMediaList,
  usageSources,
  promotionalAds,
  departments,
  aboutAgencyCms,
  onOpenInAiStudio,
  onDataChanged,
  onFeedback,
  onError,
}: VisualAuditPanelProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | 'missing' | 'ready' | 'manual'>('all');
  const [pageFilter, setPageFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [uploadingSlotId, setUploadingSlotId] = useState<string | null>(null);
  const [copiedSlotId, setCopiedSlotId] = useState<string | null>(null);

  const manifest = useMemo(
    () =>
      buildWebsiteVisualAuditManifest({
        settings: usageSources.settings,
        aboutAgencyCms,
        sectionMedia: sectionMediaList,
        projects: usageSources.projects,
        services: usageSources.services,
        departments,
        teamMembers: usageSources.teamMembers,
        promotionalAds,
      }),
    [
      usageSources.settings,
      usageSources.projects,
      usageSources.services,
      usageSources.teamMembers,
      aboutAgencyCms,
      sectionMediaList,
      departments,
      promotionalAds,
    ]
  );

  const summary = useMemo(() => computeVisualAuditSummary(manifest), [manifest]);

  const pageOptions = useMemo(
    () => Array.from(new Set(manifest.map((m) => m.pageName))),
    [manifest]
  );

  const filteredManifest = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return manifest.filter((item) => {
      if (statusFilter === 'missing' && item.currentStatus === 'ready') return false;
      if (statusFilter === 'ready' && item.currentStatus !== 'ready') return false;
      if (statusFilter === 'manual' && item.aiAllowed) return false;
      if (pageFilter !== 'all' && item.pageName !== pageFilter) return false;
      if (!q) return true;
      return (
        item.pageName.toLowerCase().includes(q) ||
        item.sectionName.toLowerCase().includes(q) ||
        item.assetCategory.toLowerCase().includes(q) ||
        item.slotKey.toLowerCase().includes(q) ||
        item.recommendedImageType.toLowerCase().includes(q)
      );
    });
  }, [manifest, statusFilter, pageFilter, searchQuery]);

  const handleCopyPrompt = async (item: VisualAuditItem) => {
    if (!item.suggestedPrompt) return;
    try {
      await navigator.clipboard.writeText(item.suggestedPrompt);
      setCopiedSlotId(item.id);
      onFeedback(`Copied NITROX brand prompt for "${item.sectionName}".`);
      window.setTimeout(() => setCopiedSlotId((prev) => (prev === item.id ? null : prev)), 2500);
    } catch {
      onFeedback(item.suggestedPrompt);
    }
  };

  const handleDirectUploadForAuditSlot = async (
    item: VisualAuditItem,
    rawFile: File | null
  ) => {
    if (!rawFile) return;
    setUploadingSlotId(item.id);

    try {
      const dims = await measureImageFileDimensions(rawFile);

      // Promotional Ad Poster target
      if (item.entityType === 'ad' && item.entityId) {
        const targetAd = promotionalAds.find((ad) => ad.id === item.entityId);
        if (!targetAd) {
          onError('Target promotional campaign no longer exists.');
          return;
        }
        const adUpload = await uploadAdPosterFile(rawFile);
        if (!adUpload.ok || !adUpload.url) {
          onError(adUpload.error || 'Could not upload promotional campaign poster.');
          return;
        }
        const saveAdRes = await savePromotionalAd({
          id: targetAd.id,
          title: targetAd.title,
          description: targetAd.description,
          poster_url: adUpload.url,
          poster_storage_path: adUpload.storagePath || targetAd.poster_storage_path,
          poster_width: dims?.width || targetAd.poster_width || 1080,
          poster_height: dims?.height || targetAd.poster_height || 1350,
          display_format: targetAd.display_format,
          device_visibility: targetAd.device_visibility,
          destination_url: targetAd.destination_url,
          cta_label: targetAd.cta_label,
          placement: targetAd.placement,
          target_pages: targetAd.target_pages,
          is_active: targetAd.is_active,
          priority: targetAd.priority,
          display_order: targetAd.display_order,
          starts_at: targetAd.starts_at,
          ends_at: targetAd.ends_at,
          frequency: targetAd.frequency,
        });
        if (!saveAdRes.ok) {
          onError(saveAdRes.error);
          return;
        }
        await saveGlobalMediaAssetMetadata({
          title: `${targetAd.title} Poster`,
          description: `Uploaded via Visual Audit for ${item.sectionName}`,
          alt_text: targetAd.title,
          file_name: rawFile.name,
          bucket_name: WEBSITE_MEDIA_BUCKET,
          storage_path: adUpload.storagePath || `posters/${rawFile.name}`,
          public_url: adUpload.url,
          mime_type: rawFile.type || 'image/webp',
          file_size_bytes: rawFile.size,
          category: 'posters',
          folder: 'posters',
          section_key: item.sectionKey,
          asset_category: item.assetCategory,
          aspect_ratio: item.requiredAspectRatio,
          width_px: dims?.width || null,
          height_px: dims?.height || null,
          source_type: 'uploaded',
          visibility: 'public',
        });
        onFeedback(`Updated promotional poster for "${targetAd.title}".`);
        await onDataChanged();
        return;
      }

      // Standard optimized image upload
      const optimizedFile = await optimizeImageForUpload(rawFile);
      const folder = getFolderForAuditItem(item);
      const uploadRes = await uploadMediaWithFallback(optimizedFile, {
        preferredBucket: WEBSITE_MEDIA_BUCKET,
        folder,
        isPrivate: false,
        maxSizeMb: 50,
      });

      if (!uploadRes.success || !uploadRes.publicUrl) {
        onError(uploadRes.error || 'Visual upload failed.');
        return;
      }

      const reach = await verifyUploadedMediaReachable(uploadRes.publicUrl);
      if (!reach.reachable) {
        await deleteMediaFromStorage(uploadRes.publicUrl);
        onError(reach.error || 'Uploaded asset URL could not be verified.');
        return;
      }

      const uploadedUrl = uploadRes.publicUrl;
      const dimLabel = dims ? `${dims.width}×${dims.height}` : undefined;

      if (item.entityType === 'project' && item.entityId) {
        const targetProject = (usageSources.projects || []).find((p) => p.id === item.entityId);
        if (!targetProject) {
          onError('Target project no longer exists.');
          return;
        }
        const prevUrl = targetProject.cover_image || '';
        const upsertRes = await executeAdaptiveUpsert(
          'projects',
          {
            ...(targetProject as unknown as Record<string, unknown>),
            cover_image: uploadedUrl,
          },
          targetProject.id
        );
        if (!upsertRes.success) {
          onError(upsertRes.error || 'Failed to update project cover image.');
          return;
        }
        await recordAssetVersionSnapshot({
          target_type: 'project',
          target_id: targetProject.id,
          section_key: 'featured_projects',
          slot_key: item.slotKey,
          title: targetProject.name,
          previous_url: prevUrl,
          new_url: uploadedUrl,
          source_type: 'uploaded',
          aspect_ratio: item.requiredAspectRatio,
          dimensions_label: dimLabel,
          notes: 'Updated from Website Visual Audit',
        });
      } else if (item.entityType === 'service' && item.entityId) {
        const targetService = (usageSources.services || []).find((s) => s.id === item.entityId);
        if (!targetService) {
          onError('Target service no longer exists.');
          return;
        }
        const prevUrl = targetService.cover_image || '';
        const upsertRes = await executeAdaptiveUpsert(
          'services',
          {
            ...(targetService as unknown as Record<string, unknown>),
            cover_image: uploadedUrl,
          },
          targetService.id
        );
        if (!upsertRes.success) {
          onError(upsertRes.error || 'Failed to update service cover image.');
          return;
        }
        await recordAssetVersionSnapshot({
          target_type: 'service',
          target_id: targetService.id,
          section_key: 'our_services',
          slot_key: item.slotKey,
          title: targetService.name,
          previous_url: prevUrl,
          new_url: uploadedUrl,
          source_type: 'uploaded',
          aspect_ratio: item.requiredAspectRatio,
          dimensions_label: dimLabel,
          notes: 'Updated from Website Visual Audit',
        });
      } else if (item.entityType === 'team_member' && item.entityId) {
        const targetMember = (usageSources.teamMembers || []).find((m) => m.id === item.entityId);
        if (!targetMember) {
          onError('Target team member no longer exists.');
          return;
        }
        const upsertRes = await executeAdaptiveUpsert(
          'team_members',
          {
            ...(targetMember as unknown as Record<string, unknown>),
            avatar_url: uploadedUrl,
            profile_image: uploadedUrl,
          },
          targetMember.id
        );
        if (!upsertRes.success) {
          onError(upsertRes.error || 'Failed to update team member portrait.');
          return;
        }
      } else {
        // Section or Department slot stored in website_section_media
        const existingSlot = sectionMediaList.find(
          (m) =>
            !m.is_deleted &&
            m.section_key === item.sectionKey &&
            (m.slot_key || 'primary') === item.slotKey
        );
        const prevUrl = existingSlot?.media_url || '';
        const secRes = await saveWebsiteSectionMedia(
          {
            ...(existingSlot || {}),
            section_key: item.sectionKey,
            slot_key: item.slotKey,
            title: existingSlot?.title || item.sectionName,
            file_name: optimizedFile.name,
            description: existingSlot?.description || `${item.pageName} • ${item.recommendedImageType}`,
            alt_text: existingSlot?.alt_text || item.sectionName,
            media_type: 'image',
            media_url: uploadedUrl,
            thumbnail_url: uploadedUrl,
            bucket_name: uploadRes.bucketUsed || WEBSITE_MEDIA_BUCKET,
            storage_path: uploadRes.storagePath || `${folder}/${optimizedFile.name}`,
            mime_type: optimizedFile.type || 'image/webp',
            file_size_bytes: optimizedFile.size,
            is_published: true,
            is_primary: item.slotKey === 'primary' || Boolean(existingSlot?.is_primary),
            display_order: existingSlot?.display_order || 1,
            asset_category: item.assetCategory,
            aspect_ratio: item.requiredAspectRatio,
            width_px: dims?.width || null,
            height_px: dims?.height || null,
            source_type: 'uploaded',
            version_number: (existingSlot?.version_number || 0) + 1,
          },
          prevUrl || null,
          usageSources
        );
        if (!secRes.ok || !secRes.data) {
          await deleteMediaFromStorage(uploadedUrl);
          onError(secRes.error || 'Failed to save section media slot.');
          return;
        }
        await recordAssetVersionSnapshot({
          target_type: 'section_media',
          target_id: secRes.data.id,
          section_key: item.sectionKey,
          slot_key: item.slotKey,
          title: secRes.data.title,
          previous_url: prevUrl,
          new_url: uploadedUrl,
          source_type: 'uploaded',
          aspect_ratio: item.requiredAspectRatio,
          dimensions_label: dimLabel,
          notes: 'Uploaded from Website Visual Audit',
        });
      }

      // Register in Global Asset Library with canonical taxonomy
      await saveGlobalMediaAssetMetadata({
        title: item.sectionName,
        description: `Uploaded via Visual Audit (${item.pageName})`,
        alt_text: item.sectionName,
        file_name: optimizedFile.name,
        bucket_name: uploadRes.bucketUsed || WEBSITE_MEDIA_BUCKET,
        storage_path: uploadRes.storagePath || `${folder}/${optimizedFile.name}`,
        public_url: uploadedUrl,
        mime_type: optimizedFile.type || 'image/webp',
        file_size_bytes: optimizedFile.size,
        category: folder,
        folder,
        section_key: item.sectionKey,
        asset_category: item.assetCategory,
        aspect_ratio: item.requiredAspectRatio,
        width_px: dims?.width || null,
        height_px: dims?.height || null,
        source_type: 'uploaded',
        related_project_id: item.entityType === 'project' ? item.entityId || null : null,
        related_service_id: item.entityType === 'service' ? item.entityId || null : null,
        tags: [item.sectionKey, item.assetCategory.toLowerCase()],
        used_in: [`${item.pageName}: ${item.sectionName}`],
        visibility: 'public',
      });

      onFeedback(`Assigned new visual to "${item.sectionName}" cleanly.`);
      await onDataChanged();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to upload slot visual.');
    } finally {
      setUploadingSlotId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Audit Header & Coverage Summary */}
      <div className="bg-white border border-gray-200 rounded-2xl p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#164BFF]/10 text-[#164BFF] text-[11px] font-mono font-bold uppercase tracking-wider mb-1.5">
              <Layers className="w-3.5 h-3.5" />
              <span>Automatic Website Visual Audit &amp; Requirement Manifest</span>
            </div>
            <h2 className="text-lg font-bold text-[#111111]">
              Live Page, Section, Service &amp; Project Visual Inventory
            </h2>
            <p className="text-xs text-gray-600 mt-0.5">
              Inspects real database records across every NITROX page and slot without inventing fake projects or generating synthetic team member portraits.
            </p>
          </div>
          <div className="px-4 py-2.5 rounded-xl bg-[#050814] text-white text-right shrink-0">
            <p className="text-[10px] font-mono uppercase text-white/70">Visual Coverage</p>
            <p className="text-xl font-extrabold text-[#B7FF00]">{summary.coveragePercent}%</p>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-gray-100">
          <div className="p-3 rounded-xl bg-[#F8FAFC] border border-gray-200">
            <p className="text-[10px] font-mono uppercase text-gray-500">Audited Visual Slots</p>
            <p className="text-lg font-bold text-[#111111] mt-0.5">{summary.totalSlots}</p>
          </div>
          <div className="p-3 rounded-xl bg-[#F8FAFC] border border-gray-200">
            <p className="text-[10px] font-mono uppercase text-gray-500">Assigned &amp; Ready</p>
            <p className="text-lg font-bold text-emerald-700 mt-0.5">{summary.readyCount}</p>
          </div>
          <div className="p-3 rounded-xl bg-[#F8FAFC] border border-gray-200">
            <p className="text-[10px] font-mono uppercase text-gray-500">Missing / Needs Visual</p>
            <p className="text-lg font-bold text-amber-700 mt-0.5">{summary.missingCount}</p>
          </div>
          <div className="p-3 rounded-xl bg-[#F8FAFC] border border-gray-200">
            <p className="text-[10px] font-mono uppercase text-gray-500">High-Priority Gaps</p>
            <p className="text-lg font-bold text-[#164BFF] mt-0.5">{summary.highPriorityMissing}</p>
          </div>
        </div>

        {/* Page Breakdown */}
        <div className="flex flex-wrap gap-1.5 pt-1">
          {summary.byPage.map((bucket) => (
            <button
              key={bucket.pageName}
              type="button"
              onClick={() =>
                setPageFilter((prev) => (prev === bucket.pageName ? 'all' : bucket.pageName))
              }
              className={`px-2.5 py-1 rounded-lg text-[11px] font-mono border transition-colors ${
                pageFilter === bucket.pageName
                  ? 'bg-[#050814] text-white border-[#164BFF]'
                  : 'bg-[#F8FAFC] text-gray-700 border-gray-200 hover:bg-gray-100'
              }`}
            >
              {bucket.pageName}:{' '}
              <span className={bucket.missing > 0 ? 'text-amber-600 font-bold' : 'text-emerald-700 font-bold'}>
                {bucket.ready}/{bucket.total}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Filter Controls */}
      <div className="bg-white border border-gray-200 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: `All (${manifest.length})` },
              { id: 'missing', label: `Missing / Needs Visual (${summary.missingCount})` },
              { id: 'ready', label: `Ready (${summary.readyCount})` },
              { id: 'manual', label: 'Manual Portraits Only' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                statusFilter === f.id
                  ? 'bg-[#111111] text-white'
                  : 'bg-[#F5F5F5] text-gray-700 hover:bg-gray-200'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter sections, projects, services..."
              aria-label="Filter visual audit manifest"
              className="pl-8 pr-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs w-full sm:w-56"
            />
          </div>
          <select
            value={pageFilter}
            onChange={(e) => setPageFilter(e.target.value)}
            aria-label="Filter audit by page"
            className="px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
          >
            <option value="all">All Pages</option>
            {pageOptions.map((page) => (
              <option key={page} value={page}>
                {page}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Manifest List */}
      {filteredManifest.length === 0 ? (
        <div className="bg-white border border-gray-200 rounded-2xl p-8 text-center text-xs text-gray-500">
          No audit manifest items match your current filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredManifest.map((item) => {
            const isUploading = uploadingSlotId === item.id;
            const isReady = item.currentStatus === 'ready';
            return (
              <div
                key={item.id}
                className="bg-white border border-gray-200 rounded-2xl p-4 flex flex-col justify-between gap-3 shadow-xs"
              >
                <div className="flex items-start gap-3">
                  <div className="w-28 h-24 rounded-xl bg-[#050814] border border-gray-200 overflow-hidden shrink-0 flex items-center justify-center">
                    {item.currentUrl ? (
                      <OptimizedImage
                        src={item.currentUrl}
                        alt={item.sectionName}
                        preferSmall
                        sizes="120px"
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <ImageIcon className="w-6 h-6 text-white/35" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
                      <span className="px-2 py-0.5 rounded bg-[#F4F7FF] text-[#164BFF] font-bold">
                        {item.pageName}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-gray-100 text-gray-700 font-semibold">
                        {item.requiredAspectRatio} · {item.recommendedResolution}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded font-bold uppercase ${
                          item.replacementPriority === 'high'
                            ? 'bg-red-100 text-red-700'
                            : item.replacementPriority === 'medium'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-gray-100 text-gray-600'
                        }`}
                      >
                        {item.replacementPriority}
                      </span>
                    </div>

                    <h3 className="text-sm font-bold text-[#111111] truncate">
                      {item.sectionName}
                    </h3>
                    <p className="text-[11px] text-gray-600">
                      {item.assetCategory} · {item.recommendedImageType}
                    </p>

                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      {isReady ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Assigned Visual Active
                        </span>
                      ) : item.currentStatus === 'manual_photo_only' ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700">
                          <UserCheck className="w-3.5 h-3.5" />
                          Manual Real Portrait Required (AI Disabled)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          Missing Dedicated Visual
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="pt-2.5 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111111] hover:bg-neutral-800 text-white text-[11px] font-semibold cursor-pointer">
                      <Upload className="w-3 h-3" />
                      <span>{isUploading ? 'Uploading...' : isReady ? 'Replace File' : 'Upload Visual'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/svg+xml"
                        disabled={isUploading}
                        onChange={(e) =>
                          void handleDirectUploadForAuditSlot(
                            item,
                            e.target.files?.[0] || null
                          )
                        }
                        className="hidden"
                      />
                    </label>

                    {item.aiAllowed ? (
                      <button
                        type="button"
                        onClick={() => onOpenInAiStudio(item)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#164BFF] hover:bg-[#1139CC] text-white text-[11px] font-semibold"
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>Open in Visual Generator</span>
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-600 text-[11px] font-semibold">
                        <UserCheck className="w-3 h-3" />
                        Real Photo Only
                      </span>
                    )}
                  </div>

                  {item.aiAllowed && item.suggestedPrompt && (
                    <button
                      type="button"
                      onClick={() => void handleCopyPrompt(item)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F5F5F5] hover:bg-gray-200 text-gray-700 text-[11px] font-semibold"
                    >
                      <Copy className="w-3 h-3" />
                      <span>{copiedSlotId === item.id ? 'Prompt Copied' : 'Copy Brand Prompt'}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
