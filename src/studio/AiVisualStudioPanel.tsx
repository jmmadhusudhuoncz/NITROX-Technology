import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Image as ImageIcon,
  Info,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import {
  recordAssetVersionSnapshot,
  saveGlobalMediaAssetMetadata,
  saveWebsiteSectionMedia,
} from '../lib/cmsService';
import { savePromotionalAd, uploadAdPosterFile } from '../lib/adsService';
import type {
  PromotionalAd,
  WebsiteSectionMedia,
} from '../types/database';
import {
  optimizeAdPosterForUpload,
  optimizeImageForUpload,
} from '../utils/mediaOptimization';
import { executeAdaptiveUpsert } from '../utils/schemaAdapter';
import {
  WEBSITE_MEDIA_BUCKET,
  deleteMediaFromStorage,
  uploadMediaWithFallback,
  verifyUploadedMediaReachable,
} from '../utils/storageHelper';
import {
  AI_VISUAL_MODELS,
  AI_VISUAL_PROMPT_CATEGORIES,
  ASPECT_RATIO_RESOLUTION_MAP,
  SUPPORTED_VISUAL_ASPECT_RATIOS,
  buildNitroxVisualPrompt,
  type AiVisualModelId,
  type AiVisualPromptCategory,
  type VisualAspectRatio,
  type VisualAuditItem,
} from '../utils/visualAssetAudit';
import type { UsageLookupSources } from '../utils/websiteMediaCms';

interface AiVisualStudioPanelProps {
  auditManifest: VisualAuditItem[];
  initialSelectedAuditItem?: VisualAuditItem | null;
  sectionMediaList: WebsiteSectionMedia[];
  usageSources: UsageLookupSources;
  promotionalAds: PromotionalAd[];
  onDataChanged: () => Promise<void> | void;
  onFeedback: (msg: string) => void;
  onError: (msg: string) => void;
}

interface AiServerStatus {
  configured: boolean;
  availableModels: readonly string[];
  reason?: string;
}

interface QueuedVisualDraft {
  id: string;
  previewDataUrl: string;
  fileToUpload: File;
  mimeType: string;
  width: number;
  height: number;
  aspectRatio: VisualAspectRatio;
  prompt: string;
  modelId: AiVisualModelId | 'manual_upload';
  sourceType: 'ai_generated' | 'uploaded';
  targetAuditId: string;
  targetLabel: string;
  promptCategory: AiVisualPromptCategory;
  createdAt: string;
}

async function decodeImageDimensionsFromDataUrl(
  dataUrl: string
): Promise<{ width: number; height: number }> {
  if (typeof window === 'undefined') return { width: 1200, height: 675 };
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      resolve({
        width: img.naturalWidth || 1200,
        height: img.naturalHeight || 675,
      });
    };
    img.onerror = () => resolve({ width: 1200, height: 675 });
    img.src = dataUrl;
  });
}

function dataUrlToFile(dataUrl: string, fileNameBase: string): File {
  const [header, base64 = ''] = dataUrl.split(',');
  const mimeMatch = header.match(/data:([^;]+);/);
  const mime = mimeMatch?.[1] || 'image/png';
  const ext = mime.split('/')[1] || 'png';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new File([bytes], `${fileNameBase}.${ext}`, { type: mime });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read selected image file.'));
    reader.readAsDataURL(file);
  });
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
    default:
      return 'about';
  }
}

export function AiVisualStudioPanel({
  auditManifest,
  initialSelectedAuditItem,
  sectionMediaList,
  usageSources,
  promotionalAds,
  onDataChanged,
  onFeedback,
  onError,
}: AiVisualStudioPanelProps) {
  const aiEligibleSlots = useMemo(
    () => auditManifest.filter((item) => item.aiAllowed),
    [auditManifest]
  );

  const [aiStatus, setAiStatus] = useState<AiServerStatus | null>(null);
  const [checkingStatus, setCheckingStatus] = useState(true);
  const [selectedAuditId, setSelectedAuditId] = useState<string>(
    initialSelectedAuditItem?.id || aiEligibleSlots[0]?.id || ''
  );
  const [promptCategory, setPromptCategory] = useState<AiVisualPromptCategory>(
    initialSelectedAuditItem?.aiPromptCategory || 'Software Development'
  );
  const [selectedModel, setSelectedModel] = useState<AiVisualModelId>('gemini-nano-banana-3');
  const [aspectRatio, setAspectRatio] = useState<VisualAspectRatio>(
    initialSelectedAuditItem?.requiredAspectRatio || '16:9'
  );
  const [promptText, setPromptText] = useState<string>(
    initialSelectedAuditItem?.suggestedPrompt ||
      buildNitroxVisualPrompt({
        subject: 'NITROX Technology Enterprise Architecture Visual',
        category: 'Software Development',
        aspectRatio: '16:9',
      })
  );
  const [referenceImageDataUrl, setReferenceImageDataUrl] = useState<string | null>(null);
  const [referenceImageName, setReferenceImageName] = useState<string | null>(null);

  const [generating, setGenerating] = useState(false);
  const [publishingDraftId, setPublishingDraftId] = useState<string | null>(null);
  const [approvalQueue, setApprovalQueue] = useState<QueuedVisualDraft[]>([]);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  const selectedSlot = useMemo(
    () => aiEligibleSlots.find((s) => s.id === selectedAuditId) || aiEligibleSlots[0] || null,
    [aiEligibleSlots, selectedAuditId]
  );

  // Sync when triggered from Visual Audit "Open in AI Studio"
  useEffect(() => {
    if (!initialSelectedAuditItem || !initialSelectedAuditItem.aiAllowed) return;
    setSelectedAuditId(initialSelectedAuditItem.id);
    setPromptCategory(initialSelectedAuditItem.aiPromptCategory);
    setAspectRatio(initialSelectedAuditItem.requiredAspectRatio);
    setPromptText(
      initialSelectedAuditItem.suggestedPrompt ||
        buildNitroxVisualPrompt({
          subject: initialSelectedAuditItem.sectionName,
          category: initialSelectedAuditItem.aiPromptCategory,
          aspectRatio: initialSelectedAuditItem.requiredAspectRatio,
        })
    );
  }, [initialSelectedAuditItem]);

  useEffect(() => {
    let cancelled = false;
    const loadStatus = async () => {
      setCheckingStatus(true);
      try {
        const sessionRes = supabase ? await supabase.auth.getSession() : null;
        const token = sessionRes?.data?.session?.access_token;
        if (!token) {
          if (!cancelled) {
            setAiStatus({
              configured: false,
              availableModels: [],
              reason: 'Super Admin authentication session unavailable.',
            });
          }
          return;
        }
        const resp = await fetch('/api/admin/ai/status', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!resp.ok) {
          if (!cancelled) {
            setAiStatus({
              configured: false,
              availableModels: [],
              reason: 'Server-side AI status endpoint unavailable in static hosting mode.',
            });
          }
          return;
        }
        const payload = (await resp.json()) as AiServerStatus;
        if (!cancelled) setAiStatus(payload);
      } catch {
        if (!cancelled) {
          setAiStatus({
            configured: false,
            availableModels: [],
            reason: 'Server-side AI status check unavailable; manual upload and prompt recipes remain ready.',
          });
        }
      } finally {
        if (!cancelled) setCheckingStatus(false);
      }
    };
    void loadStatus();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSelectSlot = (nextId: string) => {
    setSelectedAuditId(nextId);
    const found = aiEligibleSlots.find((s) => s.id === nextId);
    if (found) {
      setPromptCategory(found.aiPromptCategory);
      setAspectRatio(found.requiredAspectRatio);
      setPromptText(found.suggestedPrompt);
    }
  };

  const handleRegenerateBrandPrompt = () => {
    const subject = selectedSlot?.sectionName || 'NITROX Technology Brand Visual';
    setPromptText(
      buildNitroxVisualPrompt({
        subject,
        category: promptCategory,
        aspectRatio,
      })
    );
  };

  const handleCopyPrompt = async () => {
    if (!promptText.trim()) return;
    try {
      await navigator.clipboard.writeText(promptText.trim());
      setCopiedPrompt(true);
      onFeedback('Copied NITROX brand prompt to clipboard.');
      window.setTimeout(() => setCopiedPrompt(false), 2500);
    } catch {
      onFeedback(promptText.trim());
    }
  };

  const handleSelectReferenceImage = async (file: File | null) => {
    if (!file) {
      setReferenceImageDataUrl(null);
      setReferenceImageName(null);
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setReferenceImageDataUrl(dataUrl);
      setReferenceImageName(file.name);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to read reference image.');
    }
  };

  const handleGenerateAiDraft = async () => {
    if (!promptText.trim() || promptText.trim().length < 10) {
      onError('Please enter a descriptive NITROX prompt (minimum 10 characters).');
      return;
    }
    setGenerating(true);
    try {
      const sessionRes = supabase ? await supabase.auth.getSession() : null;
      const token = sessionRes?.data?.session?.access_token;
      if (!token) {
        onError('Super Admin login session required to invoke AI visual generation.');
        return;
      }

      const resp = await fetch('/api/admin/ai/generate-visual', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          prompt: promptText.trim(),
          modelId: selectedModel,
          aspectRatio,
          referenceImageBase64: referenceImageDataUrl || undefined,
        }),
      });

      const payload = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        base64Data?: string;
        mimeType?: string;
        error?: string;
        modelId?: string;
      };

      if (!resp.ok || !payload.base64Data) {
        onError(
          payload.error ||
            'Server-side Gemini visual generation is unavailable. Stage a manual upload below instead.'
        );
        return;
      }

      const mimeType = payload.mimeType || 'image/png';
      const dataUrl = `data:${mimeType};base64,${payload.base64Data}`;
      const dims = await decodeImageDimensionsFromDataUrl(dataUrl);
      const safeSlug = (selectedSlot?.slotKey || 'visual').replace(/[^a-z0-9_-]/gi, '-');
      const file = dataUrlToFile(dataUrl, `nitrox-ai-${safeSlug}-${Date.now()}`);

      const draft: QueuedVisualDraft = {
        id: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        previewDataUrl: dataUrl,
        fileToUpload: file,
        mimeType,
        width: dims.width,
        height: dims.height,
        aspectRatio,
        prompt: promptText.trim(),
        modelId: (payload.modelId as AiVisualModelId) || selectedModel,
        sourceType: 'ai_generated',
        targetAuditId: selectedSlot?.id || '',
        targetLabel: selectedSlot?.sectionName || 'Global Media Library',
        promptCategory,
        createdAt: new Date().toISOString(),
      };

      setApprovalQueue((prev) => [draft, ...prev]);
      onFeedback('Generated preview staged in Approval Queue. Review before publishing.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to generate visual draft.');
    } finally {
      setGenerating(false);
    }
  };

  const handleStageManualDraft = async (file: File | null) => {
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const dims = await decodeImageDimensionsFromDataUrl(dataUrl);
      const draft: QueuedVisualDraft = {
        id: `draft-manual-${Date.now()}`,
        previewDataUrl: dataUrl,
        fileToUpload: file,
        mimeType: file.type || 'image/png',
        width: dims.width,
        height: dims.height,
        aspectRatio,
        prompt: promptText.trim(),
        modelId: 'manual_upload',
        sourceType: 'uploaded',
        targetAuditId: selectedSlot?.id || '',
        targetLabel: selectedSlot?.sectionName || 'Global Media Library',
        promptCategory,
        createdAt: new Date().toISOString(),
      };
      setApprovalQueue((prev) => [draft, ...prev]);
      onFeedback(`Staged "${file.name}" into Approval Queue for optimization & review.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to stage visual draft.');
    }
  };

  const handleApproveAndPublish = async (draft: QueuedVisualDraft) => {
    setPublishingDraftId(draft.id);
    const targetItem = auditManifest.find((m) => m.id === draft.targetAuditId) || null;

    try {
      // Promotional Campaign Ad target
      if (targetItem?.entityType === 'ad' && targetItem.entityId) {
        const targetAd = promotionalAds.find((ad) => ad.id === targetItem.entityId);
        if (!targetAd) {
          onError('Target promotional ad campaign no longer exists.');
          return;
        }
        const optimizedPoster = await optimizeAdPosterForUpload(draft.fileToUpload);
        const adUpload = await uploadAdPosterFile(optimizedPoster);
        if (!adUpload.ok || !adUpload.url) {
          onError(adUpload.error || 'Failed to upload campaign poster.');
          return;
        }
        const adRes = await savePromotionalAd({
          id: targetAd.id,
          title: targetAd.title,
          description: targetAd.description,
          poster_url: adUpload.url,
          poster_storage_path: adUpload.storagePath || targetAd.poster_storage_path,
          poster_width: draft.width || targetAd.poster_width || 1080,
          poster_height: draft.height || targetAd.poster_height || 1350,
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
        if (!adRes.ok) {
          onError(adRes.error);
          return;
        }
        await saveGlobalMediaAssetMetadata({
          title: `${targetAd.title} Poster`,
          description: `Approved via AI Visual Studio for ${targetAd.title}`,
          alt_text: targetAd.title,
          file_name: optimizedPoster.name,
          bucket_name: WEBSITE_MEDIA_BUCKET,
          storage_path: adUpload.storagePath || `posters/${optimizedPoster.name}`,
          public_url: adUpload.url,
          mime_type: optimizedPoster.type || draft.mimeType,
          file_size_bytes: optimizedPoster.size,
          category: 'posters',
          folder: 'posters',
          section_key: 'featured_projects',
          asset_category: 'Promotional Posters',
          aspect_ratio: draft.aspectRatio,
          width_px: draft.width,
          height_px: draft.height,
          source_type: draft.sourceType,
          ai_model: draft.modelId === 'manual_upload' ? null : draft.modelId,
          ai_prompt: draft.prompt || null,
          visibility: 'public',
        });

        setApprovalQueue((prev) => prev.filter((q) => q.id !== draft.id));
        onFeedback(`Approved and published poster to "${targetAd.title}".`);
        await onDataChanged();
        return;
      }

      // Standard image optimization to WebP
      const optimizedFile = await optimizeImageForUpload(draft.fileToUpload, {
        minBytesToOptimize: 40 * 1024,
      });
      const folder = targetItem ? getFolderForAuditItem(targetItem) : 'uploads';
      const uploadRes = await uploadMediaWithFallback(optimizedFile, {
        preferredBucket: WEBSITE_MEDIA_BUCKET,
        folder,
        isPrivate: false,
        maxSizeMb: 50,
      });

      if (!uploadRes.success || !uploadRes.publicUrl) {
        onError(uploadRes.error || 'Failed to upload approved visual to Supabase Storage.');
        return;
      }

      const reach = await verifyUploadedMediaReachable(uploadRes.publicUrl);
      if (!reach.reachable) {
        await deleteMediaFromStorage(uploadRes.publicUrl);
        onError(reach.error || 'Uploaded visual URL is not publicly reachable.');
        return;
      }

      const uploadedUrl = uploadRes.publicUrl;
      const dimLabel = `${draft.width}×${draft.height}`;
      const modelValue = draft.modelId === 'manual_upload' ? null : draft.modelId;

      if (targetItem?.entityType === 'project' && targetItem.entityId) {
        const targetProject = (usageSources.projects || []).find((p) => p.id === targetItem.entityId);
        if (!targetProject) {
          onError('Target project no longer exists.');
          return;
        }
        const prevUrl = targetProject.cover_image || '';
        const upRes = await executeAdaptiveUpsert(
          'projects',
          { ...(targetProject as unknown as Record<string, unknown>), cover_image: uploadedUrl },
          targetProject.id
        );
        if (!upRes.success) {
          onError(upRes.error || 'Failed to assign approved visual to project.');
          return;
        }
        await recordAssetVersionSnapshot({
          target_type: 'project',
          target_id: targetProject.id,
          section_key: 'featured_projects',
          slot_key: targetItem.slotKey,
          title: targetProject.name,
          previous_url: prevUrl,
          new_url: uploadedUrl,
          source_type: draft.sourceType,
          ai_model: modelValue,
          aspect_ratio: draft.aspectRatio,
          dimensions_label: dimLabel,
          notes: 'Approved via AI Visual Studio',
        });
      } else if (targetItem?.entityType === 'service' && targetItem.entityId) {
        const targetService = (usageSources.services || []).find((s) => s.id === targetItem.entityId);
        if (!targetService) {
          onError('Target service no longer exists.');
          return;
        }
        const prevUrl = targetService.cover_image || '';
        const upRes = await executeAdaptiveUpsert(
          'services',
          { ...(targetService as unknown as Record<string, unknown>), cover_image: uploadedUrl },
          targetService.id
        );
        if (!upRes.success) {
          onError(upRes.error || 'Failed to assign approved visual to service.');
          return;
        }
        await recordAssetVersionSnapshot({
          target_type: 'service',
          target_id: targetService.id,
          section_key: 'our_services',
          slot_key: targetItem.slotKey,
          title: targetService.name,
          previous_url: prevUrl,
          new_url: uploadedUrl,
          source_type: draft.sourceType,
          ai_model: modelValue,
          aspect_ratio: draft.aspectRatio,
          dimensions_label: dimLabel,
          notes: 'Approved via AI Visual Studio',
        });
      } else if (targetItem) {
        const existingSlot = sectionMediaList.find(
          (m) =>
            !m.is_deleted &&
            m.section_key === targetItem.sectionKey &&
            (m.slot_key || 'primary') === targetItem.slotKey
        );
        const prevUrl = existingSlot?.media_url || '';
        const secRes = await saveWebsiteSectionMedia(
          {
            ...(existingSlot || {}),
            section_key: targetItem.sectionKey,
            slot_key: targetItem.slotKey,
            title: existingSlot?.title || targetItem.sectionName,
            file_name: optimizedFile.name,
            description:
              existingSlot?.description || `${targetItem.pageName} · ${targetItem.recommendedImageType}`,
            alt_text: existingSlot?.alt_text || targetItem.sectionName,
            media_type: 'image',
            media_url: uploadedUrl,
            thumbnail_url: uploadedUrl,
            bucket_name: uploadRes.bucketUsed || WEBSITE_MEDIA_BUCKET,
            storage_path: uploadRes.storagePath || `${folder}/${optimizedFile.name}`,
            mime_type: optimizedFile.type || draft.mimeType,
            file_size_bytes: optimizedFile.size,
            is_published: true,
            is_primary: targetItem.slotKey === 'primary' || Boolean(existingSlot?.is_primary),
            display_order: existingSlot?.display_order || 1,
            asset_category: targetItem.assetCategory,
            aspect_ratio: draft.aspectRatio,
            width_px: draft.width,
            height_px: draft.height,
            source_type: draft.sourceType,
            ai_model: modelValue,
            ai_prompt: draft.prompt || null,
            version_number: (existingSlot?.version_number || 0) + 1,
          },
          prevUrl || null,
          usageSources
        );
        if (!secRes.ok || !secRes.data) {
          await deleteMediaFromStorage(uploadedUrl);
          onError(secRes.error || 'Failed to publish section visual.');
          return;
        }
        await recordAssetVersionSnapshot({
          target_type: 'section_media',
          target_id: secRes.data.id,
          section_key: targetItem.sectionKey,
          slot_key: targetItem.slotKey,
          title: secRes.data.title,
          previous_url: prevUrl,
          new_url: uploadedUrl,
          source_type: draft.sourceType,
          ai_model: modelValue,
          aspect_ratio: draft.aspectRatio,
          dimensions_label: dimLabel,
          notes: 'Approved via AI Visual Studio',
        });
      }

      // Register in Global Asset Library with full metadata
      await saveGlobalMediaAssetMetadata({
        title: targetItem?.sectionName || `NITROX Studio Visual (${draft.promptCategory})`,
        description: `Approved via Studio Queue (${draft.promptCategory})`,
        alt_text: targetItem?.sectionName || draft.promptCategory,
        file_name: optimizedFile.name,
        bucket_name: uploadRes.bucketUsed || WEBSITE_MEDIA_BUCKET,
        storage_path: uploadRes.storagePath || `${folder}/${optimizedFile.name}`,
        public_url: uploadedUrl,
        mime_type: optimizedFile.type || draft.mimeType,
        file_size_bytes: optimizedFile.size,
        category: folder,
        folder,
        section_key: targetItem?.sectionKey || null,
        asset_category: targetItem?.assetCategory || 'Graphic Design',
        aspect_ratio: draft.aspectRatio,
        width_px: draft.width,
        height_px: draft.height,
        source_type: draft.sourceType,
        ai_model: modelValue,
        ai_prompt: draft.prompt || null,
        related_project_id: targetItem?.entityType === 'project' ? targetItem.entityId || null : null,
        related_service_id: targetItem?.entityType === 'service' ? targetItem.entityId || null : null,
        tags: [folder, draft.promptCategory.toLowerCase()],
        used_in: targetItem ? [`${targetItem.pageName}: ${targetItem.sectionName}`] : ['Global Library'],
        visibility: 'public',
      });

      setApprovalQueue((prev) => prev.filter((q) => q.id !== draft.id));
      onFeedback(`Approved and published visual to "${draft.targetLabel}" (${dimLabel}).`);
      await onDataChanged();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to publish approved visual.');
    } finally {
      setPublishingDraftId(null);
    }
  };

  const activeModelMeta =
    AI_VISUAL_MODELS.find((m) => m.id === selectedModel) || AI_VISUAL_MODELS[0];

  return (
    <div className="space-y-6">
      {/* Studio Configuration Card */}
      <div className="bg-white border border-gray-200 rounded-2xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-gray-100 pb-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#164BFF]/10 text-[#164BFF] text-[11px] font-mono font-bold uppercase tracking-wider mb-1.5">
              <Wand2 className="w-3.5 h-3.5" />
              <span>AI Visual Studio &amp; Approval Workflow</span>
            </div>
            <h2 className="text-lg font-bold text-[#111111]">
              Brand-Locked Visual Generation, Prompt Recipes &amp; WebP Staging
            </h2>
            <p className="text-xs text-gray-600 mt-0.5">
              All generated or staged visuals enter the Approval Queue first — nothing goes live until you inspect dimensions and click Approve &amp; Publish.
            </p>
          </div>

          <div className="shrink-0">
            {checkingStatus ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-100 text-gray-600 text-xs font-mono">
                Checking studio status...
              </span>
            ) : aiStatus?.configured ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-100 text-emerald-800 text-xs font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Server Gemini Models Active
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-100 text-amber-900 text-xs font-semibold">
                <Info className="w-3.5 h-3.5" />
                Manual Upload &amp; Prompt Recipe Mode
              </span>
            )}
          </div>
        </div>

        {!checkingStatus && !aiStatus?.configured && (
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
            <div className="space-y-1">
              <p className="font-semibold">
                Server-side AI visual generation is inactive until a Gemini API key is configured on the backend environment.
              </p>
              <p className="text-amber-800">
                You can generate and copy brand-locked NITROX prompts below or stage any local render into the Approval Queue for automatic WebP compression, aspect-ratio verification, publishing, and version history tracking.
              </p>
            </div>
          </div>
        )}

        {/* Controls Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-gray-600 mb-1">
              Target Website Slot
            </label>
            <select
              value={selectedAuditId}
              onChange={(e) => handleSelectSlot(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
            >
              {aiEligibleSlots.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.pageName} — {item.sectionName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-gray-600 mb-1">
              Visual Category
            </label>
            <select
              value={promptCategory}
              onChange={(e) => setPromptCategory(e.target.value as AiVisualPromptCategory)}
              className="w-full px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
            >
              {AI_VISUAL_PROMPT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-gray-600 mb-1">
              Generation Model
            </label>
            <select
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value as AiVisualModelId)}
              className="w-full px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
            >
              {AI_VISUAL_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label} ({m.tierLabel})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-gray-600 mb-1">
              Aspect Ratio &amp; Target Size
            </label>
            <select
              value={aspectRatio}
              onChange={(e) => setAspectRatio(e.target.value as VisualAspectRatio)}
              className="w-full px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
            >
              {SUPPORTED_VISUAL_ASPECT_RATIOS.map((r) => (
                <option key={r} value={r}>
                  {ASPECT_RATIO_RESOLUTION_MAP[r]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Prompt Editor */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-bold text-[#111111]">
              NITROX Brand Visual Prompt
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleRegenerateBrandPrompt}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F5F5F5] hover:bg-gray-200 text-gray-700 text-[11px] font-semibold"
              >
                <Sparkles className="w-3 h-3" />
                <span>Auto-Fill NITROX Prompt</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopyPrompt()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F5F5F5] hover:bg-gray-200 text-gray-700 text-[11px] font-semibold"
              >
                <Copy className="w-3 h-3" />
                <span>{copiedPrompt ? 'Copied!' : 'Copy Prompt'}</span>
              </button>
            </div>
          </div>
          <textarea
            rows={4}
            value={promptText}
            onChange={(e) => setPromptText(e.target.value)}
            placeholder="Describe the NITROX commercial visual..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5F5F5] border border-gray-300 text-xs leading-relaxed"
          />
          <p className="text-[11px] text-gray-500">
            Selected Model: <strong>{activeModelMeta.label}</strong> — {activeModelMeta.description}
          </p>
        </div>

        {/* Optional Reference Image for Editing */}
        {activeModelMeta.supportsEditing && (
          <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-[#111111]">
                Optional Reference Asset for Visual Refinement
              </p>
              <p className="text-[11px] text-gray-500">
                {referenceImageName
                  ? `Attached: ${referenceImageName}`
                  : 'Upload an existing layout or render to refine with Nano Banana 3 or Gemini 3 Pro Image.'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-gray-300 hover:bg-gray-100 text-xs font-semibold cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{referenceImageName ? 'Change Reference' : 'Attach Reference'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) =>
                    void handleSelectReferenceImage(e.target.files?.[0] || null)
                  }
                  className="hidden"
                />
              </label>
              {referenceImageDataUrl && (
                <button
                  type="button"
                  onClick={() => void handleSelectReferenceImage(null)}
                  className="px-2.5 py-1.5 rounded-lg text-xs text-red-600 hover:bg-red-50 font-semibold"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            disabled={generating || !aiStatus?.configured}
            onClick={() => void handleGenerateAiDraft()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#164BFF] hover:bg-[#1139CC] text-white text-xs font-semibold transition-colors disabled:opacity-45"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>
              {generating ? 'Generating Visual Preview...' : `Generate with ${activeModelMeta.label}`}
            </span>
          </button>

          <label className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#111111] hover:bg-neutral-800 text-white text-xs font-semibold cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            <span>Stage Manual Artwork into Approval Queue</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => void handleStageManualDraft(e.target.files?.[0] || null)}
              className="hidden"
            />
          </label>
        </div>
      </div>

      {/* Pending Approval Queue */}
      <div className="bg-white border border-gray-200 rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#111111]">
              Pending Approval Queue ({approvalQueue.length})
            </h3>
            <p className="text-xs text-gray-500">
              Inspect visual alignment, resolution, and aspect ratio before WebP optimization and publication.
            </p>
          </div>
        </div>

        {approvalQueue.length === 0 ? (
          <div className="p-8 rounded-xl border border-dashed border-gray-300 text-center space-y-1.5">
            <ImageIcon className="w-6 h-6 text-gray-400 mx-auto" />
            <p className="text-xs font-semibold text-gray-700">Approval Queue is empty</p>
            <p className="text-[11px] text-gray-500">
              Generate a visual preview or stage artwork above to inspect it before publishing.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {approvalQueue.map((draft) => {
              const isPublishing = publishingDraftId === draft.id;
              return (
                <div
                  key={draft.id}
                  className="border border-gray-200 rounded-2xl p-4 space-y-3 bg-[#F8FAFC]"
                >
                  <div className="h-52 rounded-xl bg-[#050814] border border-gray-200 overflow-hidden flex items-center justify-center">
                    <img
                      src={draft.previewDataUrl}
                      alt={draft.targetLabel}
                      className="w-full h-full object-contain"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
                      <span className="px-2 py-0.5 rounded bg-[#164BFF] text-white font-bold">
                        {draft.modelId === 'manual_upload' ? 'Manual Stage' : draft.modelId}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-white border border-gray-200 text-gray-700 font-semibold">
                        {draft.width}×{draft.height} ({draft.aspectRatio})
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[#B7FF00] text-[#050814] font-bold">
                        Auto-WebP
                      </span>
                    </div>
                    <h4 className="text-sm font-bold text-[#111111] truncate">
                      Target: {draft.targetLabel}
                    </h4>
                    <p className="text-[11px] text-gray-600 line-clamp-2">{draft.prompt}</p>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-gray-200">
                    <button
                      type="button"
                      disabled={isPublishing}
                      onClick={() => void handleApproveAndPublish(draft)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-60"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{isPublishing ? 'Optimizing & Publishing...' : 'Approve & Publish'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={isPublishing}
                      onClick={() =>
                        setApprovalQueue((prev) => prev.filter((item) => item.id !== draft.id))
                      }
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-red-600 hover:bg-red-50 text-xs font-semibold"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Discard</span>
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
