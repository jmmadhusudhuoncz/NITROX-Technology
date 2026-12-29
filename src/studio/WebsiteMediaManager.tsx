import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Copy,
  Database,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  Film,
  Folder,
  Globe,
  History,
  Image as ImageIcon,
  Layers,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { useSite } from '../context/SiteContext';
import {
  AdminCardsGridSkeleton,
  SectionPendingPlaceholder,
} from '../components/NitroxSkeletons';
import { useDelayedSkeleton } from '../hooks/useDelayedSkeleton';
import {
  fetchAllGlobalMediaAssetsAdmin,
  fetchAllWebsiteSectionMediaAdmin,
  fetchAssetVersionHistory,
  permanentlyDeleteGlobalMediaAsset,
  permanentlyDeleteWebsiteSectionMedia,
  recordAssetVersionSnapshot,
  restoreAssetVersionSnapshot,
  restoreGlobalMediaAsset,
  restoreWebsiteSectionMedia,
  saveGlobalMediaAssetMetadata,
  saveWebsiteSectionMedia,
  softDeleteGlobalMediaAsset,
  softDeleteWebsiteSectionMedia,
  syncBaselineDemoMediaToSupabase,
  toggleWebsiteSectionMediaPublished,
} from '../lib/cmsService';
import type {
  AssetLibraryItem,
  AssetVisibility,
  WebsiteMediaSectionKey,
  WebsiteSectionMedia,
  WebsiteSectionMediaType,
} from '../types/database';
import {
  WEBSITE_MEDIA_BUCKET,
  deleteMediaFromStorage,
  normalizeBucketId,
  resolveWebsiteMediaUrl,
  uploadMediaWithFallback,
  verifyUploadedMediaReachable,
} from '../utils/storageHelper';
import {
  extractCanonicalTeamTokens,
  findMatchingTeamMember,
} from '../utils/agencyUpgrade';
import { executeAdaptiveUpsert } from '../utils/schemaAdapter';
import { triggerVerifiedDownload } from '../utils/downloadHelper';
import {
  WEBSITE_MEDIA_FOLDERS,
  WEBSITE_MEDIA_SECTIONS,
  computeMediaUsageLocations,
  extractFileFormatLabel,
  filterWebsiteMediaAssets,
  findDuplicateMediaMatch,
  findMediaReferencesInCms,
  formatFileSizeLabel,
  inferMediaTypeFromMimeOrUrl,
} from '../utils/websiteMediaCms';
import {
  VISUAL_ASSET_CATEGORIES,
  buildWebsiteVisualAuditManifest,
  resolveCanonicalAssetCategory,
  type AssetVersionHistoryEntry,
  type VisualAssetCategory,
  type VisualAuditItem,
} from '../utils/visualAssetAudit';
import { AdminVideoManager } from './AdminVideoManager';
import { AiVisualStudioPanel } from './AiVisualStudioPanel';
import { GenericCrudManager, ReleasesManager } from './StudioManagers';
import { VisualAuditPanel } from './VisualAuditPanel';
import { OptimizedImage } from '../components/OptimizedImage';
import { CRUD_MODULES } from './moduleConfigs';

type ManagerWorkspaceTab =
  | 'section_media'
  | 'global_library'
  | 'visual_audit'
  | 'ai_studio'
  | 'versions'
  | 'demo_projects'
  | 'videos'
  | 'releases';

interface WebsiteMediaManagerProps {
  onChanged?: () => Promise<void> | void;
  defaultTab?: ManagerWorkspaceTab;
}

export function WebsiteMediaManager({
  onChanged,
  defaultTab = 'section_media',
}: WebsiteMediaManagerProps) {
  const {
    settings,
    aboutAgencyCms,
    projects,
    demoProjects,
    services,
    departments,
    teamMembers,
    testimonials,
    videoAnimations,
    promotionalAds,
    skills,
    certificates,
    refreshBundle,
  } = useSite();

  const [activeTab, setActiveTab] = useState<ManagerWorkspaceTab>(defaultTab);
  const [sectionMediaList, setSectionMediaList] = useState<WebsiteSectionMedia[]>([]);
  const [globalAssets, setGlobalAssets] = useState<AssetLibraryItem[]>([]);
  const [versionHistory, setVersionHistory] = useState<AssetVersionHistoryEntry[]>([]);
  const [restoringVersionId, setRestoringVersionId] = useState<string | null>(null);
  const [selectedAiAuditItem, setSelectedAiAuditItem] = useState<VisualAuditItem | null>(null);
  const [loading, setLoading] = useState(true);
  const showSkeleton = useDelayedSkeleton(loading, 160);
  const [syncingDemo, setSyncingDemo] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Section-wise controls state
  const [selectedSectionKey, setSelectedSectionKey] =
    useState<WebsiteMediaSectionKey>('robot_showcase');
  const [showSectionTrash, setShowSectionTrash] = useState(false);
  const [newSectionTitle, setNewSectionTitle] = useState('');
  const [newSectionFileName, setNewSectionFileName] = useState('');
  const [newSectionDesc, setNewSectionDesc] = useState('');
  const [newSectionAlt, setNewSectionAlt] = useState('');
  const [newSectionSlot, setNewSectionSlot] = useState('primary');
  const [newSectionMobileUrl, setNewSectionMobileUrl] = useState('');
  const [newSectionPosterUrl, setNewSectionPosterUrl] = useState('');
  const [newSectionProjectId, setNewSectionProjectId] = useState('');
  const [newSectionServiceId, setNewSectionServiceId] = useState('');
  const [newSectionPrimary, setNewSectionPrimary] = useState(false);
  const [newSectionPublished, setNewSectionPublished] = useState(true);
  const [uploadingSectionMedia, setUploadingSectionMedia] = useState(false);
  const [uploadingAuxField, setUploadingAuxField] = useState<string | null>(null);
  const [showLibraryPickerModal, setShowLibraryPickerModal] = useState(false);

  // Global Media Library state
  const [filterFolder, setFilterFolder] = useState('all');
  const [filterCategory, setFilterCategory] = useState<'all' | VisualAssetCategory>('all');
  const [filterSection, setFilterSection] = useState('all');
  const [filterType, setFilterType] = useState<'all' | 'image' | 'video' | 'document' | 'other'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAssetTrash, setShowAssetTrash] = useState(false);

  const [uploadAssetTitle, setUploadAssetTitle] = useState('');
  const [uploadAssetDesc, setUploadAssetDesc] = useState('');
  const [uploadAssetAlt, setUploadAssetAlt] = useState('');
  const [uploadAssetFolder, setUploadAssetFolder] = useState('projects');
  const [uploadAssetSection, setUploadAssetSection] = useState<string>('featured_projects');
  const [uploadVisibility, setUploadVisibility] = useState<AssetVisibility>('public');
  const [uploadingGlobal, setUploadingGlobal] = useState(false);

  // Modals & confirmations
  const [previewMedia, setPreviewMedia] = useState<{
    title: string;
    description?: string | null;
    alt_text?: string | null;
    url: string;
    mediaType: WebsiteSectionMediaType;
    fileSize?: number | null;
    format?: string;
    date?: string;
    usedIn?: string[];
  } | null>(null);
  const [editingSectionItem, setEditingSectionItem] = useState<WebsiteSectionMedia | null>(null);
  const [editingAssetItem, setEditingAssetItem] = useState<AssetLibraryItem | null>(null);
  const [confirmDeleteSectionItem, setConfirmDeleteSectionItem] =
    useState<WebsiteSectionMedia | null>(null);
  const [confirmDeleteGlobalAsset, setConfirmDeleteGlobalAsset] =
    useState<AssetLibraryItem | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [replacingId, setReplacingId] = useState<string | null>(null);

  const loadAllMediaData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [secRows, assetRows, historyRows] = await Promise.all([
        fetchAllWebsiteSectionMediaAdmin(true),
        fetchAllGlobalMediaAssetsAdmin(true),
        fetchAssetVersionHistory(60),
      ]);
      setSectionMediaList(secRows);
      setGlobalAssets(assetRows);
      setVersionHistory(historyRows);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load Website Media CMS.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAllMediaData();
  }, [loadAllMediaData]);

  const notifyParentRefresh = useCallback(async () => {
    await refreshBundle({ silent: true });
    if (onChanged) {
      await onChanged();
    }
  }, [onChanged, refreshBundle]);

  const syncTeamMemberAvatarFromSlot = useCallback(
    async (item: Pick<WebsiteSectionMedia, 'section_key' | 'slot_key' | 'title' | 'is_published' | 'is_deleted'>, nextUrl: string | null) => {
      if (item.section_key !== 'teams') return;
      const slotHint = (item.slot_key || '').replace(/^member_/i, '').trim();
      const nameTokens = extractCanonicalTeamTokens(item.title || '');
      const leadNameHint = slotHint || nameTokens.join(' ');
      if (!leadNameHint) return;
      const match = findMatchingTeamMember(teamMembers, { leadName: leadNameHint });
      if (!match || !match.id) return;
      const effectiveAvatar =
        item.is_published !== false && item.is_deleted !== true ? nextUrl : null;
      const syncRes = await executeAdaptiveUpsert(
        'team_members',
        {
          ...(match as unknown as Record<string, unknown>),
          avatar_url: effectiveAvatar,
          profile_image: effectiveAvatar,
        },
        match.id
      );
      if (!syncRes.success) {
        setErrorMsg(
          syncRes.error || `Synced section media, but failed to update ${match.full_name}'s avatar.`
        );
      }
    },
    [teamMembers]
  );

  const activeSectionMeta = useMemo(
    () =>
      WEBSITE_MEDIA_SECTIONS.find((s) => s.key === selectedSectionKey) ||
      WEBSITE_MEDIA_SECTIONS[0],
    [selectedSectionKey]
  );

  const sectionCounts = useMemo(() => {
    const map = new Map<WebsiteMediaSectionKey, { total: number; published: number }>();
    for (const def of WEBSITE_MEDIA_SECTIONS) {
      map.set(def.key, { total: 0, published: 0 });
    }
    for (const item of sectionMediaList) {
      if (item.is_deleted) continue;
      const cur = map.get(item.section_key) || { total: 0, published: 0 };
      cur.total += 1;
      if (item.is_published) cur.published += 1;
      map.set(item.section_key, cur);
    }
    return map;
  }, [sectionMediaList]);

  const selectedSectionItems = useMemo(() => {
    return sectionMediaList
      .filter(
        (m) =>
          m.section_key === selectedSectionKey &&
          (showSectionTrash ? m.is_deleted === true : m.is_deleted !== true)
      )
      .sort((a, b) => {
        if (Boolean(a.is_primary) !== Boolean(b.is_primary)) {
          return a.is_primary ? -1 : 1;
        }
        return (a.display_order || 0) - (b.display_order || 0);
      });
  }, [sectionMediaList, selectedSectionKey, showSectionTrash]);

  const usageSources = useMemo(
    () => ({
      settings,
      projects,
      demoProjects,
      services,
      teamMembers,
      testimonials,
      videoAnimations,
      sectionMedia: sectionMediaList,
      mediaAssets: globalAssets,
      skills,
      certificates,
      robotConfig: settings.robot_support_config || null,
    }),
    [
      settings,
      projects,
      demoProjects,
      services,
      teamMembers,
      testimonials,
      videoAnimations,
      sectionMediaList,
      globalAssets,
      skills,
      certificates,
    ]
  );

  const auditManifest = useMemo(
    () =>
      buildWebsiteVisualAuditManifest({
        settings,
        aboutAgencyCms,
        sectionMedia: sectionMediaList,
        projects,
        services,
        departments,
        teamMembers,
        promotionalAds,
      }),
    [
      settings,
      aboutAgencyCms,
      sectionMediaList,
      projects,
      services,
      departments,
      teamMembers,
      promotionalAds,
    ]
  );

  const filteredGlobalAssets = useMemo(() => {
    const base = filterWebsiteMediaAssets(globalAssets, {
      folder: filterFolder,
      sectionFilter: filterSection,
      typeFilter: filterType,
      searchQuery,
      showTrash: showAssetTrash,
    });
    if (filterCategory === 'all') return base;
    return base.filter((asset) => resolveCanonicalAssetCategory(asset) === filterCategory);
  }, [
    globalAssets,
    filterFolder,
    filterCategory,
    filterSection,
    filterType,
    searchQuery,
    showAssetTrash,
  ]);

  const totalTrashCount = useMemo(
    () =>
      globalAssets.filter((a) => a.is_deleted === true).length +
      sectionMediaList.filter((m) => m.is_deleted === true).length,
    [globalAssets, sectionMediaList]
  );

  const handleSyncDemoMedia = async () => {
    setSyncingDemo(true);
    setFeedback(null);
    setErrorMsg(null);
    const res = await syncBaselineDemoMediaToSupabase();
    setSyncingDemo(false);
    if (!res.ok) {
      setErrorMsg(res.error || 'Could not sync demo media to Supabase.');
      return;
    }
    setFeedback(
      `Synced ${res.syncedSections} section media items and ${res.syncedAssets} Global Media Library records to Supabase.`
    );
    await loadAllMediaData();
    await notifyParentRefresh();
  };

  /* --------------------------------------------------------------------------
     SECTION-WISE MEDIA HANDLERS
     -------------------------------------------------------------------------- */
  const SECTION_FOLDER_MAP: Record<WebsiteMediaSectionKey, string> = {
    homepage_hero: 'hero',
    robot_showcase: 'hero',
    about_agency: 'about',
    featured_projects: 'projects',
    our_services: 'services',
    why_nitrox: 'about',
    teams: 'team',
    client_reviews: 'reviews',
    contact_section: 'contact',
    footer: 'brand',
  };

  const handleUploadSectionAuxFile = async (
    file: File | null,
    target: 'new_mobile' | 'new_poster' | 'edit_mobile' | 'edit_poster' | 'asset_mobile'
  ) => {
    if (!file) return;
    setUploadingAuxField(target);
    setErrorMsg(null);
    const folder = target.includes('mobile')
      ? 'mobile'
      : target.includes('poster')
      ? 'posters'
      : SECTION_FOLDER_MAP[selectedSectionKey] || 'uploads';

    const up = await uploadMediaWithFallback(file, {
      preferredBucket: WEBSITE_MEDIA_BUCKET,
      folder,
      isPrivate: false,
      maxSizeMb: 50,
    });

    if (!up.success || !up.publicUrl) {
      setUploadingAuxField(null);
      setErrorMsg(up.error || 'Auxiliary media upload failed.');
      return;
    }

    const reach = await verifyUploadedMediaReachable(up.publicUrl);
    setUploadingAuxField(null);
    if (!reach.reachable) {
      await deleteMediaFromStorage(up.publicUrl);
      setErrorMsg(reach.error || 'Uploaded auxiliary file URL is not publicly reachable.');
      return;
    }

    if (target === 'new_mobile') setNewSectionMobileUrl(up.publicUrl);
    if (target === 'new_poster') setNewSectionPosterUrl(up.publicUrl);
    if (target === 'edit_mobile' && editingSectionItem) {
      setEditingSectionItem({ ...editingSectionItem, mobile_media_url: up.publicUrl });
    }
    if (target === 'edit_poster' && editingSectionItem) {
      setEditingSectionItem({ ...editingSectionItem, thumbnail_url: up.publicUrl });
    }
    if (target === 'asset_mobile' && editingAssetItem) {
      setEditingAssetItem({ ...editingAssetItem, mobile_media_url: up.publicUrl });
    }
    setFeedback(`Uploaded ${file.name} (${formatFileSizeLabel(file.size)}). Click Save to apply.`);
  };

  const handleUploadSectionMedia = async (file: File | null) => {
    if (!file) return;
    setUploadingSectionMedia(true);
    setFeedback(null);
    setErrorMsg(null);

    const dup = findDuplicateMediaMatch(
      { fileName: file.name, sectionKey: selectedSectionKey },
      sectionMediaList,
      globalAssets
    );

    const folder = SECTION_FOLDER_MAP[selectedSectionKey] || 'uploads';
    const uploadRes = await uploadMediaWithFallback(file, {
      preferredBucket: WEBSITE_MEDIA_BUCKET,
      folder,
      isPrivate: false,
      maxSizeMb: 100,
    });

    if (!uploadRes.success || !uploadRes.publicUrl) {
      setUploadingSectionMedia(false);
      setErrorMsg(uploadRes.error || 'Section media upload failed.');
      return;
    }

    const reach = await verifyUploadedMediaReachable(uploadRes.publicUrl);
    if (!reach.reachable) {
      await deleteMediaFromStorage(uploadRes.publicUrl);
      setUploadingSectionMedia(false);
      setErrorMsg(reach.error || 'Uploaded section media URL is not publicly reachable.');
      return;
    }

    const mediaType = inferMediaTypeFromMimeOrUrl(file.type, file.name);
    const cleanTitle = newSectionTitle.trim() || file.name.replace(/\.[^/.]+$/, '');
    const cleanFileName = newSectionFileName.trim() || file.name;
    const cleanAlt = newSectionAlt.trim() || cleanTitle;

    const saveRes = await saveWebsiteSectionMedia({
      section_key: selectedSectionKey,
      slot_key: newSectionSlot.trim() || 'primary',
      title: cleanTitle,
      file_name: cleanFileName,
      description: newSectionDesc.trim(),
      alt_text: cleanAlt,
      media_type: mediaType,
      media_url: uploadRes.publicUrl,
      mobile_media_url: newSectionMobileUrl.trim() || null,
      thumbnail_url:
        newSectionPosterUrl.trim() ||
        uploadRes.thumbnailUrl ||
        (mediaType === 'image' ? uploadRes.publicUrl : null),
      bucket_name: uploadRes.bucketUsed || WEBSITE_MEDIA_BUCKET,
      storage_path: uploadRes.storagePath || `${folder}/${file.name}`,
      mime_type: file.type || 'application/octet-stream',
      file_size_bytes: file.size,
      is_published: newSectionPublished,
      is_primary: newSectionPrimary,
      display_order: selectedSectionItems.length + 1,
      related_project_id: newSectionProjectId || null,
      related_service_id: newSectionServiceId || null,
    });

    if (!saveRes.ok) {
      // Roll back the orphaned new Storage file if DB record failed
      await deleteMediaFromStorage(uploadRes.publicUrl);
      setUploadingSectionMedia(false);
      setErrorMsg(saveRes.error || 'Failed to save section media record.');
      return;
    }

    // Also register in Global Media Library automatically
    await saveGlobalMediaAssetMetadata({
      title: cleanTitle,
      description: newSectionDesc.trim() || `Uploaded for ${activeSectionMeta.label}`,
      alt_text: cleanAlt,
      file_name: cleanFileName,
      bucket_name: uploadRes.bucketUsed || WEBSITE_MEDIA_BUCKET,
      storage_path: uploadRes.storagePath || `${folder}/${file.name}`,
      public_url: uploadRes.publicUrl,
      mobile_media_url: newSectionMobileUrl.trim() || null,
      mime_type: file.type || 'application/octet-stream',
      file_size_bytes: file.size,
      category: folder,
      folder,
      section_key: selectedSectionKey,
      related_project_id: newSectionProjectId || null,
      related_service_id: newSectionServiceId || null,
      tags: [selectedSectionKey, folder],
      used_in: [`Section: ${activeSectionMeta.label}`],
      visibility: 'public',
    });

    if (saveRes.data) {
      await syncTeamMemberAvatarFromSlot(saveRes.data, saveRes.data.media_url);
    }

    setUploadingSectionMedia(false);
    setNewSectionTitle('');
    setNewSectionFileName('');
    setNewSectionDesc('');
    setNewSectionAlt('');
    setNewSectionMobileUrl('');
    setNewSectionPosterUrl('');
    setNewSectionProjectId('');
    setNewSectionServiceId('');
    setNewSectionPrimary(false);
    setFeedback(
      `Added "${cleanTitle}" to ${activeSectionMeta.label}.${
        dup ? ` Notice: another file named "${dup.title}" also exists in ${dup.kind}.` : ''
      }`
    );
    await loadAllMediaData();
    await notifyParentRefresh();
  };

  const handleAttachLibraryAssetToSection = async (asset: AssetLibraryItem) => {
    const resolvedUrl = resolveWebsiteMediaUrl(
      asset.public_url || asset.storage_path || '',
      asset.bucket_name || WEBSITE_MEDIA_BUCKET
    );
    if (!resolvedUrl) {
      setErrorMsg('Cannot attach a private asset without a public URL to a public section.');
      return;
    }

    const dup = findDuplicateMediaMatch(
      { url: resolvedUrl, storagePath: asset.storage_path, sectionKey: selectedSectionKey },
      sectionMediaList,
      []
    );
    if (dup && dup.kind === 'section') {
      setShowLibraryPickerModal(false);
      setErrorMsg(
        `Duplicate prevented: "${asset.title}" is already attached to ${activeSectionMeta.label} (${dup.title}).`
      );
      return;
    }

    setShowLibraryPickerModal(false);
    const mediaType = inferMediaTypeFromMimeOrUrl(asset.mime_type, resolvedUrl);
    const saveRes = await saveWebsiteSectionMedia({
      section_key: selectedSectionKey,
      slot_key: newSectionSlot.trim() || 'primary',
      title: asset.title || asset.file_name,
      file_name: asset.file_name || asset.title,
      description: asset.description || '',
      alt_text: asset.alt_text || asset.title || asset.file_name,
      media_type: mediaType,
      media_url: resolvedUrl,
      mobile_media_url: asset.mobile_media_url || null,
      thumbnail_url: mediaType === 'image' ? resolvedUrl : null,
      bucket_name: asset.bucket_name || WEBSITE_MEDIA_BUCKET,
      storage_path: asset.storage_path || null,
      mime_type: asset.mime_type,
      file_size_bytes: asset.file_size_bytes,
      is_published: true,
      is_primary: selectedSectionItems.length === 0,
      display_order: selectedSectionItems.length + 1,
      related_project_id: asset.related_project_id || null,
      related_service_id: asset.related_service_id || null,
    });
    if (!saveRes.ok) {
      setErrorMsg(saveRes.error || 'Failed to attach asset to section.');
      return;
    }
    setFeedback(`Attached "${asset.title}" to ${activeSectionMeta.label}.`);
    await loadAllMediaData();
    await notifyParentRefresh();
  };

  const handleReplaceSectionMediaFile = async (
    item: WebsiteSectionMedia,
    file: File | null
  ) => {
    if (!file) return;
    setReplacingId(item.id);
    setFeedback(null);
    setErrorMsg(null);

    const folder =
      (item.storage_path || '').includes('/')
        ? (item.storage_path || '').split('/')[0]
        : 'uploads';

    const previousUrl = item.media_url;
    // Upload new object FIRST without deleting the old one yet
    const uploadRes = await uploadMediaWithFallback(file, {
      preferredBucket: normalizeBucketId(item.bucket_name || WEBSITE_MEDIA_BUCKET, false),
      folder,
      isPrivate: false,
      maxSizeMb: 100,
    });

    if (!uploadRes.success || !uploadRes.publicUrl) {
      setReplacingId(null);
      setErrorMsg(uploadRes.error || 'Replacement upload failed.');
      return;
    }

    const reach = await verifyUploadedMediaReachable(uploadRes.publicUrl);
    if (!reach.reachable) {
      await deleteMediaFromStorage(uploadRes.publicUrl);
      setReplacingId(null);
      setErrorMsg(reach.error || 'Replacement file URL is not publicly reachable.');
      return;
    }

    const nextType = inferMediaTypeFromMimeOrUrl(file.type, file.name);
    const saveRes = await saveWebsiteSectionMedia(
      {
        ...item,
        file_name: file.name,
        media_type: nextType,
        media_url: uploadRes.publicUrl,
        thumbnail_url:
          uploadRes.thumbnailUrl ||
          (nextType === 'image' ? uploadRes.publicUrl : item.thumbnail_url),
        bucket_name: uploadRes.bucketUsed || WEBSITE_MEDIA_BUCKET,
        storage_path: uploadRes.storagePath || item.storage_path,
        mime_type: file.type || item.mime_type,
        file_size_bytes: file.size,
      },
      previousUrl,
      usageSources
    );

    setReplacingId(null);
    if (!saveRes.ok) {
      await deleteMediaFromStorage(uploadRes.publicUrl);
      setErrorMsg(saveRes.error || 'Could not update section media file.');
      return;
    }

    if (saveRes.data) {
      await syncTeamMemberAvatarFromSlot(saveRes.data, saveRes.data.media_url);
      await recordAssetVersionSnapshot({
        target_type: 'section_media',
        target_id: saveRes.data.id,
        section_key: saveRes.data.section_key,
        slot_key: saveRes.data.slot_key,
        title: saveRes.data.title,
        previous_url: previousUrl,
        new_url: saveRes.data.media_url,
        source_type: 'uploaded',
        aspect_ratio: saveRes.data.aspect_ratio || null,
        notes: 'Replaced via Section Media Manager',
      });
    }

    setFeedback(`Replaced file for "${item.title}".`);
    await loadAllMediaData();
    await notifyParentRefresh();
  };

  const handleSaveEditedSectionItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSectionItem) return;
    const prevRecord = sectionMediaList.find((s) => s.id === editingSectionItem.id);
    const previousUrl =
      prevRecord && prevRecord.media_url !== editingSectionItem.media_url
        ? prevRecord.media_url
        : null;
    const res = await saveWebsiteSectionMedia(editingSectionItem, previousUrl, usageSources);
    if (!res.ok) {
      setErrorMsg(res.error || 'Unable to save section media edits.');
      return;
    }
    if (res.data) {
      await syncTeamMemberAvatarFromSlot(res.data, res.data.media_url);
    }
    setEditingSectionItem(null);
    setFeedback(`Updated "${res.data?.title || 'media item'}".`);
    await loadAllMediaData();
    await notifyParentRefresh();
  };

  const handleToggleSectionPublish = async (item: WebsiteSectionMedia) => {
    const nextState = !item.is_published;
    const res = await toggleWebsiteSectionMediaPublished(item, nextState);
    if (!res.ok) {
      setErrorMsg(res.error || 'Unable to change publish visibility.');
      return;
    }
    await syncTeamMemberAvatarFromSlot(
      { ...item, is_published: nextState },
      nextState ? item.media_url : null
    );
    setFeedback(`${nextState ? 'Published' : 'Unpublished'} "${item.title}".`);
    await loadAllMediaData();
    await notifyParentRefresh();
  };

  const handleDeleteSectionItem = async (item: WebsiteSectionMedia, permanent = false) => {
    setConfirmDeleteSectionItem(null);
    const res = permanent
      ? await permanentlyDeleteWebsiteSectionMedia(item, { usageSources })
      : await softDeleteWebsiteSectionMedia(item);
    if (!res.ok) {
      setErrorMsg(res.error || 'Delete action failed.');
      return;
    }
    await syncTeamMemberAvatarFromSlot({ ...item, is_deleted: true, is_published: false }, null);
    setFeedback(
      permanent
        ? `Permanently deleted "${item.title}" (storage removed only if unreferenced elsewhere).`
        : `Moved "${item.title}" to Trash.`
    );
    await loadAllMediaData();
    await notifyParentRefresh();
  };

  const handleRestoreSectionItem = async (item: WebsiteSectionMedia) => {
    const res = await restoreWebsiteSectionMedia(item);
    if (!res.ok) {
      setErrorMsg(res.error || 'Unable to restore item.');
      return;
    }
    await syncTeamMemberAvatarFromSlot({ ...item, is_deleted: false }, item.media_url);
    setFeedback(`Restored "${item.title}".`);
    await loadAllMediaData();
    await notifyParentRefresh();
  };

  const handleReorderSectionMedia = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= selectedSectionItems.length) return;
    const current = selectedSectionItems[index];
    const swap = selectedSectionItems[targetIdx];
    const currentOrder = current.display_order || index + 1;
    const swapOrder = swap.display_order || targetIdx + 1;
    const [r1, r2] = await Promise.all([
      saveWebsiteSectionMedia({ ...current, display_order: swapOrder === currentOrder ? targetIdx + 1 : swapOrder }),
      saveWebsiteSectionMedia({ ...swap, display_order: swapOrder === currentOrder ? index + 1 : currentOrder }),
    ]);
    if (!r1.ok || !r2.ok) {
      setErrorMsg(r1.error || r2.error || 'Could not reorder section media items.');
      return;
    }
    setFeedback(`Reordered "${current.title}" inside ${activeSectionMeta.label}.`);
    await loadAllMediaData();
    await notifyParentRefresh();
  };

  /* --------------------------------------------------------------------------
     GLOBAL MEDIA LIBRARY HANDLERS
     -------------------------------------------------------------------------- */
  const handleUploadGlobalAsset = async (file: File | null) => {
    if (!file) return;
    setUploadingGlobal(true);
    setFeedback(null);
    setErrorMsg(null);

    const dup = findDuplicateMediaMatch({ fileName: file.name }, sectionMediaList, globalAssets);
    const isPub = uploadVisibility === 'public';
    const targetBucket = normalizeBucketId(WEBSITE_MEDIA_BUCKET, !isPub);
    const folderSafe = uploadAssetFolder.replace(/[^a-z0-9_-]/gi, '').toLowerCase() || 'uploads';

    const uploadRes = await uploadMediaWithFallback(file, {
      preferredBucket: targetBucket,
      folder: folderSafe,
      isPrivate: !isPub,
      maxSizeMb: 100,
    });

    if (!uploadRes.success) {
      setUploadingGlobal(false);
      setErrorMsg(uploadRes.error || 'Upload failed.');
      return;
    }

    if (isPub && uploadRes.publicUrl) {
      const reach = await verifyUploadedMediaReachable(uploadRes.publicUrl);
      if (!reach.reachable) {
        await deleteMediaFromStorage(uploadRes.publicUrl);
        setUploadingGlobal(false);
        setErrorMsg(reach.error || 'Uploaded asset URL is not publicly reachable.');
        return;
      }
    }

    const cleanTitle = uploadAssetTitle.trim() || file.name.replace(/\.[^/.]+$/, '');
    const cleanAlt = uploadAssetAlt.trim() || cleanTitle;
    const sectionKey =
      uploadAssetSection && uploadAssetSection !== 'none' ? uploadAssetSection : null;

    const saveRes = await saveGlobalMediaAssetMetadata({
      title: cleanTitle,
      description: uploadAssetDesc.trim(),
      alt_text: cleanAlt,
      file_name: file.name,
      bucket_name: uploadRes.bucketUsed || targetBucket,
      storage_path: uploadRes.storagePath || `${folderSafe}/${file.name}`,
      public_url: isPub ? uploadRes.publicUrl || '' : '',
      mime_type: file.type || 'application/octet-stream',
      file_size_bytes: file.size,
      category: folderSafe,
      folder: folderSafe,
      section_key: sectionKey,
      department_role: 'super_admin',
      tags: [folderSafe, ...(sectionKey ? [sectionKey] : [])],
      used_in: sectionKey
        ? [
            `Section: ${
              WEBSITE_MEDIA_SECTIONS.find((s) => s.key === sectionKey)?.label || sectionKey
            }`,
          ]
        : [],
      visibility: uploadVisibility,
    });

    setUploadingGlobal(false);
    if (!saveRes.ok) {
      if (uploadRes.publicUrl) await deleteMediaFromStorage(uploadRes.publicUrl);
      setErrorMsg(saveRes.error || 'Failed to register uploaded asset.');
      return;
    }

    setUploadAssetTitle('');
    setUploadAssetDesc('');
    setUploadAssetAlt('');
    setFeedback(
      `Uploaded "${cleanTitle}" into Global Website Media Manager.${
        dup ? ` Notice: another item titled "${dup.title}" matches this filename.` : ''
      }`
    );
    await loadAllMediaData();
    await notifyParentRefresh();
  };

  const handleReplaceGlobalAssetFile = async (
    asset: AssetLibraryItem,
    file: File | null
  ) => {
    if (!file) return;
    setReplacingId(asset.id);
    setFeedback(null);
    setErrorMsg(null);

    const isPub = asset.visibility !== 'private';
    const folder =
      asset.folder ||
      (asset.storage_path || '').split('/')[0] ||
      'uploads';

    const previousUrl = asset.public_url || asset.storage_path;
    const uploadRes = await uploadMediaWithFallback(file, {
      preferredBucket: normalizeBucketId(asset.bucket_name || WEBSITE_MEDIA_BUCKET, !isPub),
      folder,
      isPrivate: !isPub,
      maxSizeMb: 100,
    });

    if (!uploadRes.success) {
      setReplacingId(null);
      setErrorMsg(uploadRes.error || 'File replacement failed.');
      return;
    }

    if (isPub && uploadRes.publicUrl) {
      const reach = await verifyUploadedMediaReachable(uploadRes.publicUrl);
      if (!reach.reachable) {
        await deleteMediaFromStorage(uploadRes.publicUrl);
        setReplacingId(null);
        setErrorMsg(reach.error || 'Replacement file URL is not publicly reachable.');
        return;
      }
    }

    const saveRes = await saveGlobalMediaAssetMetadata(
      {
        ...asset,
        file_name: file.name,
        bucket_name: uploadRes.bucketUsed || asset.bucket_name || WEBSITE_MEDIA_BUCKET,
        storage_path: uploadRes.storagePath || `${folder}/${file.name}`,
        public_url: isPub ? uploadRes.publicUrl || '' : '',
        mime_type: file.type || asset.mime_type || 'application/octet-stream',
        file_size_bytes: file.size,
      },
      previousUrl,
      usageSources
    );

    setReplacingId(null);
    if (!saveRes.ok) {
      if (uploadRes.publicUrl) await deleteMediaFromStorage(uploadRes.publicUrl);
      setErrorMsg(saveRes.error || 'Failed to update replaced asset.');
      return;
    }

    if (saveRes.data) {
      await recordAssetVersionSnapshot({
        target_type: 'asset_library',
        target_id: saveRes.data.id,
        section_key: saveRes.data.section_key,
        title: saveRes.data.title,
        previous_url: previousUrl,
        new_url: saveRes.data.public_url || saveRes.data.storage_path || '',
        source_type: 'uploaded',
        aspect_ratio: saveRes.data.aspect_ratio || null,
        notes: 'Replaced via Global Media Library',
      });
    }

    setFeedback(`Replaced file for "${asset.title}" cleanly.`);
    await loadAllMediaData();
    await notifyParentRefresh();
  };

  const handleRestoreVersionEntry = async (entry: AssetVersionHistoryEntry) => {
    if (!entry.previous_url) {
      setErrorMsg('This history entry does not have a prior asset URL to restore.');
      return;
    }
    setRestoringVersionId(entry.id);
    setFeedback(null);
    setErrorMsg(null);
    const res = await restoreAssetVersionSnapshot(entry, entry.previous_url);
    setRestoringVersionId(null);
    if (!res.ok) {
      setErrorMsg(res.error || 'Could not restore previous asset version.');
      return;
    }
    setFeedback(`Restored "${entry.title}" to its previous visual version.`);
    await loadAllMediaData();
    await notifyParentRefresh();
  };

  const handleSaveEditedAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAssetItem) return;
    const res = await saveGlobalMediaAssetMetadata({
      ...editingAssetItem,
      public_url: editingAssetItem.public_url || '',
      storage_path: editingAssetItem.storage_path || '',
    });
    if (!res.ok) {
      setErrorMsg(res.error || 'Failed to update media metadata.');
      return;
    }
    setEditingAssetItem(null);
    setFeedback(`Saved metadata for "${editingAssetItem.title}".`);
    await loadAllMediaData();
    await notifyParentRefresh();
  };

  const handleDeleteGlobalAsset = async (asset: AssetLibraryItem, permanent = false) => {
    setConfirmDeleteGlobalAsset(null);
    const res = permanent
      ? await permanentlyDeleteGlobalMediaAsset(asset, { usageSources })
      : await softDeleteGlobalMediaAsset(asset);
    if (!res.ok) {
      setErrorMsg(res.error || 'Delete action failed.');
      return;
    }
    setFeedback(
      permanent
        ? `Permanently deleted "${asset.title}" (Storage object removed only when unreferenced elsewhere).`
        : `Moved "${asset.title}" to Trash.`
    );
    await loadAllMediaData();
    await notifyParentRefresh();
  };

  const handleRestoreGlobalAsset = async (asset: AssetLibraryItem) => {
    const res = await restoreGlobalMediaAsset(asset);
    if (!res.ok) {
      setErrorMsg(res.error || 'Failed to restore asset.');
      return;
    }
    setFeedback(`Restored "${asset.title}" to active Global Media Library.`);
    await loadAllMediaData();
    await notifyParentRefresh();
  };

  const handleCopyUrl = async (id: string, url: string, label = 'media URL') => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      setFeedback(`Copied ${label} to clipboard.`);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2500);
    } catch {
      setFeedback(`${label}: ${url}`);
    }
  };

  return (
    <div className="space-y-6 text-[#111111]">
      {/* Header Banner */}
      <div className="bg-white border border-gray-200 rounded-2xl p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#164BFF]/10 text-[#164BFF] text-[11px] font-mono font-bold uppercase tracking-wider mb-2">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Complete Website Media CMS — Super Admin</span>
            </div>
            <h1 className="text-2xl font-bold text-[#111111]">
              Website Media Manager
            </h1>
            <p className="text-xs text-gray-600 mt-1 max-w-2xl">
              Manage every image, video, backdrop, poster, team portrait, project cover, service visual, and PDF across all 10 sections of the NITROX Technology website without manual code edits.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void handleSyncDemoMedia()}
              disabled={syncingDemo}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#164BFF] hover:bg-[#1139CC] text-white text-xs font-semibold transition-colors disabled:opacity-60"
            >
              <Database className="w-3.5 h-3.5" />
              <span>
                {syncingDemo
                  ? 'Syncing Brand Media...'
                  : 'Sync Essential Brand Media to Supabase'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => void loadAllMediaData()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-gray-300 bg-[#F5F5F5] hover:bg-gray-200 text-xs font-semibold text-[#111111]"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-gray-100">
          <div className="p-3 rounded-xl bg-[#F8FAFC] border border-gray-200">
            <p className="text-[11px] font-mono uppercase text-gray-500">Global Media Files</p>
            <p className="text-lg font-bold text-[#111111] mt-0.5">
              {globalAssets.filter((a) => !a.is_deleted).length}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-[#F8FAFC] border border-gray-200">
            <p className="text-[11px] font-mono uppercase text-gray-500">Published Section Slots</p>
            <p className="text-lg font-bold text-[#164BFF] mt-0.5">
              {sectionMediaList.filter((m) => !m.is_deleted && m.is_published).length}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-[#F8FAFC] border border-gray-200">
            <p className="text-[11px] font-mono uppercase text-gray-500">Managed Sections</p>
            <p className="text-lg font-bold text-[#111111] mt-0.5">
              {WEBSITE_MEDIA_SECTIONS.length} Sections
            </p>
          </div>
          <div className="p-3 rounded-xl bg-[#F8FAFC] border border-gray-200">
            <p className="text-[11px] font-mono uppercase text-gray-500">Soft-Deleted Trash</p>
            <p className="text-lg font-bold text-amber-700 mt-0.5">{totalTrashCount}</p>
          </div>
        </div>
      </div>

      {/* Feedback Banners */}
      {feedback && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center justify-between gap-3">
          <span className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {feedback}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-emerald-700 hover:underline font-semibold"
          >
            Dismiss
          </button>
        </div>
      )}
      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center justify-between gap-3">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-red-800 hover:underline font-semibold"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Workspace Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#E5E7EB] pb-3">
        {(
          [
            { id: 'section_media', label: 'Section-Wise Media (10 Sections)', icon: Layers },
            { id: 'global_library', label: 'Global Media Library', icon: Folder },
            { id: 'visual_audit', label: 'Visual Audit & Manifest', icon: ShieldCheck },
            { id: 'ai_studio', label: 'Visual Generator & Queue', icon: Wand2 },
            { id: 'versions', label: `Version History (${versionHistory.length})`, icon: History },
            { id: 'demo_projects', label: 'Interactive Demo Projects', icon: Globe },
            { id: 'videos', label: 'Section & Background Videos', icon: Film },
            { id: 'releases', label: 'APK & ZIP Releases', icon: Download },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
                active
                  ? 'bg-[#111111] text-white'
                  : 'bg-[#F5F5F5] text-[#4B5563] hover:text-[#111111] border border-[#E5E7EB]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ==================================================================== */}
      {/* TAB 1: SECTION-WISE MEDIA MANAGEMENT (10 SECTIONS)                   */}
      {/* ==================================================================== */}
      {activeTab === 'section_media' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Rail: All 10 Website Sections */}
          <aside className="lg:col-span-4 bg-white border border-gray-200 rounded-2xl p-3 space-y-1.5">
            <p className="px-3 py-1.5 text-[11px] font-mono font-bold uppercase tracking-wider text-gray-500">
              Website Sections (01 – 10)
            </p>
            {WEBSITE_MEDIA_SECTIONS.map((sec) => {
              const count = sectionCounts.get(sec.key) || { total: 0, published: 0 };
              const selected = sec.key === selectedSectionKey;
              return (
                <button
                  key={sec.key}
                  type="button"
                  onClick={() => {
                    setSelectedSectionKey(sec.key);
                    setShowSectionTrash(false);
                  }}
                  className={`w-full text-left px-3.5 py-2.5 rounded-xl border transition-all flex items-center justify-between gap-2 ${
                    selected
                      ? 'bg-[#050814] text-white border-[#164BFF] shadow-xs'
                      : 'bg-white text-[#111111] border-transparent hover:bg-[#F5F5F5]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${
                          selected
                            ? 'bg-[#B7FF00] text-[#050814]'
                            : 'bg-gray-100 text-gray-600'
                        }`}
                      >
                        {sec.number}
                      </span>
                      <span className="text-xs font-semibold truncate">{sec.label}</span>
                    </div>
                  </div>
                  <span
                    className={`text-[10px] font-mono shrink-0 px-2 py-0.5 rounded-full ${
                      selected
                        ? 'bg-white/15 text-white'
                        : 'bg-gray-100 text-gray-600'
                    }`}
                  >
                    {count.published}/{count.total}
                  </span>
                </button>
              );
            })}
          </aside>

          {/* Right Panel: Selected Section Controls */}
          <div className="lg:col-span-8 space-y-5">
            {/* Section Summary & Add Media Form */}
            <div className="bg-white border border-gray-200 rounded-2xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-[#164BFF] text-white">
                      Section {activeSectionMeta.number}
                    </span>
                    <h2 className="text-lg font-bold text-[#111111]">
                      {activeSectionMeta.label}
                    </h2>
                  </div>
                  <p className="text-xs text-gray-600 mt-1">{activeSectionMeta.description}</p>
                  <p className="text-[11px] font-mono text-gray-500 mt-1">
                    Recommended: {activeSectionMeta.recommendedFormat}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowSectionTrash((prev) => !prev)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                      showSectionTrash
                        ? 'bg-amber-100 border-amber-300 text-amber-900'
                        : 'bg-[#F5F5F5] border-gray-200 text-gray-700'
                    }`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{showSectionTrash ? 'Show Active' : 'View Trash'}</span>
                  </button>
                </div>
              </div>

              {/* Add Media to This Section */}
              <div className="space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-gray-700">
                  Add Media to {activeSectionMeta.label}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                      Media Title
                    </label>
                    <input
                      type="text"
                      value={newSectionTitle}
                      onChange={(e) => setNewSectionTitle(e.target.value)}
                      placeholder={`e.g. ${activeSectionMeta.label} Visual`}
                      className="w-full px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                      File Name Override (Optional)
                    </label>
                    <input
                      type="text"
                      value={newSectionFileName}
                      onChange={(e) => setNewSectionFileName(e.target.value)}
                      placeholder="e.g. hero-banner.webp"
                      className="w-full px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                      Alt Text (SEO &amp; Accessibility)
                    </label>
                    <input
                      type="text"
                      value={newSectionAlt}
                      onChange={(e) => setNewSectionAlt(e.target.value)}
                      placeholder="Descriptive alt text..."
                      className="w-full px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                      Target Slot Key
                    </label>
                    <input
                      type="text"
                      value={newSectionSlot}
                      onChange={(e) => setNewSectionSlot(e.target.value)}
                      placeholder="primary / working_process / development_hero / tech_ecosystem"
                      className="w-full px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs font-mono"
                    />
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {[
                        'primary',
                        'working_process',
                        'development_hero',
                        'tech_ecosystem',
                        'solutions_hero',
                        'experience_hero',
                        'certificates_hero',
                      ].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setNewSectionSlot(preset)}
                          className={`px-2 py-0.5 rounded text-[10px] font-mono border transition-colors ${
                            newSectionSlot === preset
                              ? 'bg-[#164BFF] border-[#164BFF] text-white font-bold'
                              : 'bg-white border-gray-200 text-gray-600 hover:border-[#164BFF]'
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                      Description / Notes
                    </label>
                    <input
                      type="text"
                      value={newSectionDesc}
                      onChange={(e) => setNewSectionDesc(e.target.value)}
                      placeholder="Where or how this media appears..."
                      className="w-full px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                      Mobile Media Variant URL (Optional &lt; 768px)
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={newSectionMobileUrl}
                        onChange={(e) => setNewSectionMobileUrl(e.target.value)}
                        placeholder="https://... or /assets/..."
                        className="flex-1 px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
                      />
                      <label className="px-2.5 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 hover:bg-gray-200 text-[11px] font-semibold cursor-pointer shrink-0">
                        {uploadingAuxField === 'new_mobile' ? '...' : 'Upload'}
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,video/mp4,video/webm"
                          onChange={(e) =>
                            void handleUploadSectionAuxFile(e.target.files?.[0] || null, 'new_mobile')
                          }
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                      Video Poster / Thumbnail URL (Optional)
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={newSectionPosterUrl}
                        onChange={(e) => setNewSectionPosterUrl(e.target.value)}
                        placeholder="https://... or /assets/..."
                        className="flex-1 px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
                      />
                      <label className="px-2.5 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 hover:bg-gray-200 text-[11px] font-semibold cursor-pointer shrink-0">
                        {uploadingAuxField === 'new_poster' ? '...' : 'Upload'}
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={(e) =>
                            void handleUploadSectionAuxFile(e.target.files?.[0] || null, 'new_poster')
                          }
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                      Linked Project (Optional)
                    </label>
                    <select
                      value={newSectionProjectId}
                      onChange={(e) => setNewSectionProjectId(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
                    >
                      <option value="">None</option>
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                      Linked Service (Optional)
                    </label>
                    <select
                      value={newSectionServiceId}
                      onChange={(e) => setNewSectionServiceId(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
                    >
                      <option value="">None</option>
                      {services.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newSectionPrimary}
                      onChange={(e) => setNewSectionPrimary(e.target.checked)}
                      className="rounded border-gray-300"
                    />
                    <span>Set as Primary Visual</span>
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newSectionPublished}
                      onChange={(e) => setNewSectionPublished(e.target.checked)}
                      className="rounded border-gray-300"
                    />
                    <span>Publish Immediately</span>
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#111111] hover:bg-neutral-800 text-white text-xs font-semibold cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {uploadingSectionMedia
                        ? 'Uploading to website-media...'
                        : 'Upload New Image / Video / File'}
                    </span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml,video/mp4,video/webm,application/pdf"
                      onChange={(e) => void handleUploadSectionMedia(e.target.files?.[0] || null)}
                      className="hidden"
                    />
                  </label>

                  <button
                    type="button"
                    onClick={() => setShowLibraryPickerModal(true)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#164BFF] text-[#164BFF] hover:bg-[#164BFF]/5 text-xs font-semibold"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Attach From Global Media Library</span>
                  </button>
                </div>
              </div>
            </div>

            {confirmDeleteSectionItem && (
              <div className="p-4 rounded-xl bg-red-50 border border-red-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-red-800">
                <div className="space-y-1">
                  <span>
                    Delete <strong>{confirmDeleteSectionItem.title}</strong> from{' '}
                    {activeSectionMeta.label}?
                  </span>
                  {(() => {
                    const refs = findMediaReferencesInCms(
                      confirmDeleteSectionItem.media_url,
                      usageSources,
                      { sectionMediaId: confirmDeleteSectionItem.id }
                    );
                    if (refs.length === 0) return null;
                    return (
                      <p className="text-[11px] font-semibold text-amber-900">
                        Active references detected ({refs.join(', ')}). Storage file will remain intact if still referenced elsewhere.
                      </p>
                    );
                  })()}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteSectionItem(null)}
                    className="px-3 py-1.5 rounded-lg border border-gray-300 bg-white text-gray-700 font-semibold"
                  >
                    Cancel
                  </button>
                  {!confirmDeleteSectionItem.is_deleted && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteSectionItem(confirmDeleteSectionItem, false)}
                      className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-semibold"
                    >
                      Move to Trash
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleDeleteSectionItem(confirmDeleteSectionItem, true)}
                    className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-semibold"
                  >
                    Delete Permanently
                  </button>
                </div>
              </div>
            )}

            {/* Section Media Items List */}
            {loading ? (
              showSkeleton ? (
                <AdminCardsGridSkeleton
                  count={4}
                  columnsClass="grid-cols-1 md:grid-cols-2"
                  testId="nitrox-skeleton-admin-section-media"
                />
              ) : (
                <SectionPendingPlaceholder minHeightClass="min-h-[220px]" />
              )
            ) : selectedSectionItems.length === 0 ? (
              <div className="bg-white border border-gray-200 rounded-2xl p-8 text-center text-xs text-gray-500">
                {showSectionTrash
                  ? `No deleted items in Trash for ${activeSectionMeta.label}.`
                  : `No media items assigned to ${activeSectionMeta.label}. Upload or attach one above.`}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {selectedSectionItems.map((item, idx) => {
                  const resolvedUrl = resolveWebsiteMediaUrl(
                    item.media_url,
                    item.bucket_name || WEBSITE_MEDIA_BUCKET
                  );
                  const formatLabel = extractFileFormatLabel(item.mime_type, resolvedUrl);
                  return (
                    <div
                      key={item.id}
                      className="bg-white border border-gray-200 rounded-2xl p-4 flex flex-col justify-between space-y-3 shadow-xs"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                          <div className="flex items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded bg-gray-100 text-gray-700 font-semibold">
                              {item.slot_key || 'primary'}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-blue-50 text-[#164BFF] font-bold">
                              {formatLabel}
                            </span>
                            {item.is_primary && (
                              <span className="px-2 py-0.5 rounded bg-[#B7FF00] text-[#050814] font-bold">
                                PRIMARY
                              </span>
                            )}
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full font-bold ${
                              item.is_published
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-gray-200 text-gray-600'
                            }`}
                          >
                            {item.is_published ? 'Published' : 'Unpublished'}
                          </span>
                        </div>

                        {/* Thumbnail / Video Preview */}
                        <div className="relative rounded-xl overflow-hidden bg-[#050814] border border-gray-200 h-40 flex items-center justify-center">
                          {item.media_type === 'video' ? (
                            <video
                              src={resolvedUrl}
                              poster={item.thumbnail_url || undefined}
                              preload="none"
                              controls
                              muted
                              playsInline
                              className="w-full h-full object-cover"
                            />
                          ) : item.media_type === 'image' ? (
                            <OptimizedImage
                              src={item.thumbnail_url || resolvedUrl}
                              fallbackSrc={resolvedUrl}
                              alt={item.alt_text || item.title}
                              preferSmall
                              sizes="(max-width: 768px) 100vw, 320px"
                              className="w-full h-full object-contain bg-[#0A1026]"
                            />
                          ) : (
                            <FileText className="w-9 h-9 text-gray-400" />
                          )}
                        </div>

                        <div>
                          <h3 className="text-sm font-bold text-[#111111] truncate">
                            {item.title}
                          </h3>
                          {item.description && (
                            <p className="text-xs text-gray-600 line-clamp-2 mt-0.5">
                              {item.description}
                            </p>
                          )}
                          <p className="text-[10px] font-mono text-gray-500 mt-1">
                            Size: {formatFileSizeLabel(item.file_size_bytes)} • Order #{item.display_order}
                            {item.mobile_media_url ? ' • Mobile Variant' : ''}
                          </p>
                          <p className="text-[10px] font-mono text-gray-400 truncate mt-0.5">
                            ID: {item.id}
                          </p>
                        </div>
                      </div>

                      <div className="pt-2.5 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewMedia({
                                title: item.title,
                                description: item.description,
                                alt_text: item.alt_text,
                                url: resolvedUrl,
                                mediaType: item.media_type,
                                fileSize: item.file_size_bytes,
                                format: formatLabel,
                                date: item.updated_at,
                                usedIn: [`Section: ${activeSectionMeta.label}`],
                              })
                            }
                            aria-label={`Preview ${item.title}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F5F5F5] hover:bg-gray-200 text-[11px] font-semibold"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Preview</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setEditingSectionItem({ ...item })}
                            aria-label={`Edit ${item.title}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F5F5F5] hover:bg-gray-200 text-[11px] font-semibold"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Edit</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleCopyUrl(item.id, resolvedUrl, 'section media URL')}
                            aria-label={`Copy URL for ${item.title}`}
                            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[#164BFF] hover:bg-blue-50 text-[11px] font-semibold"
                          >
                            <Copy className="w-3 h-3" />
                            <span>{copiedId === item.id ? 'Copied' : 'Copy'}</span>
                          </button>

                          {!item.is_deleted && (
                            <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F5F5F5] hover:bg-gray-200 text-[11px] font-semibold cursor-pointer">
                              <Upload className="w-3 h-3" />
                              <span>{replacingId === item.id ? 'Replacing...' : 'Replace'}</span>
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp,image/svg+xml,video/mp4,video/webm,application/pdf"
                                onChange={(e) =>
                                  void handleReplaceSectionMediaFile(
                                    item,
                                    e.target.files?.[0] || null
                                  )
                                }
                                className="hidden"
                              />
                            </label>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          {item.is_deleted ? (
                            <button
                              type="button"
                              onClick={() => void handleRestoreSectionItem(item)}
                              aria-label={`Restore ${item.title}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-100 text-emerald-800 text-[11px] font-semibold"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Restore</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void handleToggleSectionPublish(item)}
                              aria-label={`${item.is_published ? 'Unpublish' : 'Publish'} ${item.title}`}
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold ${
                                item.is_published
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-gray-100 text-gray-700 border border-gray-200'
                              }`}
                            >
                              {item.is_published ? (
                                <>
                                  <EyeOff className="w-3 h-3" />
                                  <span>Unpublish</span>
                                </>
                              ) : (
                                <>
                                  <Eye className="w-3 h-3" />
                                  <span>Publish</span>
                                </>
                              )}
                            </button>
                          )}

                          {!item.is_deleted && (
                            <div className="inline-flex items-center gap-0.5 mr-0.5">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => void handleReorderSectionMedia(idx, -1)}
                                aria-label={`Move ${item.title} up`}
                                title="Move Up"
                                className="p-1.5 rounded-lg bg-[#F5F5F5] hover:bg-gray-200 disabled:opacity-35 text-gray-700"
                              >
                                <ArrowUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === selectedSectionItems.length - 1}
                                onClick={() => void handleReorderSectionMedia(idx, 1)}
                                aria-label={`Move ${item.title} down`}
                                title="Move Down"
                                className="p-1.5 rounded-lg bg-[#F5F5F5] hover:bg-gray-200 disabled:opacity-35 text-gray-700"
                              >
                                <ArrowDown className="w-3 h-3" />
                              </button>
                            </div>
                          )}

                          <button
                            type="button"
                            onClick={() => setConfirmDeleteSectionItem(item)}
                            aria-label={`Delete ${item.title}`}
                            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-red-600 hover:bg-red-50 text-[11px] font-semibold"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 2: GLOBAL MEDIA LIBRARY                                          */}
      {/* ==================================================================== */}
      {activeTab === 'global_library' && (
        <div className="space-y-5">
          {/* Upload Box */}
          <div className="bg-white border border-gray-200 rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#111111]">
                  Upload to Global Media Library
                </h2>
                <p className="text-xs text-gray-500">
                  Supports PNG, JPG, WebP, SVG, MP4, WebM, PDF, ZIP, and APK assets up to 100 MB.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAssetTrash((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border ${
                  showAssetTrash
                    ? 'bg-amber-100 border-amber-300 text-amber-900'
                    : 'bg-[#F5F5F5] border-gray-200 text-gray-700'
                }`}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>
                  {showAssetTrash
                    ? 'Back to Active Media'
                    : `Trash (${globalAssets.filter((a) => a.is_deleted === true).length})`}
                </span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                  Media Title
                </label>
                <input
                  type="text"
                  value={uploadAssetTitle}
                  onChange={(e) => setUploadAssetTitle(e.target.value)}
                  placeholder="e.g. NITROX Hero 3D Render"
                  className="w-full px-3.5 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                  Alt Text
                </label>
                <input
                  type="text"
                  value={uploadAssetAlt}
                  onChange={(e) => setUploadAssetAlt(e.target.value)}
                  placeholder="Accessible alt description..."
                  className="w-full px-3.5 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                  Description
                </label>
                <input
                  type="text"
                  value={uploadAssetDesc}
                  onChange={(e) => setUploadAssetDesc(e.target.value)}
                  placeholder="Usage context or notes..."
                  className="w-full px-3.5 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                  Folder / Category
                </label>
                <select
                  value={uploadAssetFolder}
                  onChange={(e) => setUploadAssetFolder(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
                >
                  {WEBSITE_MEDIA_FOLDERS.filter((f) => f.id !== 'all').map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.label} ({f.id}/)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                  Website Section Tag
                </label>
                <select
                  value={uploadAssetSection}
                  onChange={(e) => setUploadAssetSection(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
                >
                  <option value="none">General / Unassigned</option>
                  {WEBSITE_MEDIA_SECTIONS.map((s) => (
                    <option key={s.key} value={s.key}>
                      {s.number}. {s.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                  Visibility
                </label>
                <select
                  value={uploadVisibility}
                  onChange={(e) => setUploadVisibility(e.target.value as AssetVisibility)}
                  className="w-full px-3.5 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
                >
                  <option value="public">Public (website-media)</option>
                  <option value="private">Private (Signed URL)</option>
                </select>
              </div>
            </div>

            <label className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#111111] hover:bg-neutral-800 text-white text-xs font-semibold cursor-pointer">
              <Upload className="w-4 h-4" />
              <span>
                {uploadingGlobal
                  ? 'Uploading media...'
                  : 'Select & Upload File (Image, Video, PDF, ZIP, APK)'}
              </span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml,video/mp4,video/webm,application/pdf,application/zip,.zip,.apk"
                onChange={(e) => void handleUploadGlobalAsset(e.target.files?.[0] || null)}
                className="hidden"
              />
            </label>
          </div>

          {/* Search & Filters */}
          <div className="bg-white border border-gray-200 rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {WEBSITE_MEDIA_FOLDERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilterFolder(f.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 ${
                    filterFolder === f.id
                      ? 'bg-[#111111] text-white'
                      : 'bg-[#F5F5F5] text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  <Folder className="w-3 h-3" />
                  <span>{f.label}</span>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-gray-100">
              <span className="text-[10px] font-mono uppercase tracking-wider text-gray-500 mr-1">
                Asset Category:
              </span>
              <button
                type="button"
                onClick={() => setFilterCategory('all')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                  filterCategory === 'all'
                    ? 'bg-[#164BFF] text-white'
                    : 'bg-[#F5F5F5] text-gray-700 hover:bg-gray-200'
                }`}
              >
                All Categories
              </button>
              {VISUAL_ASSET_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setFilterCategory(cat)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                    filterCategory === cat
                      ? 'bg-[#164BFF] text-white'
                      : 'bg-[#F5F5F5] text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by title, description, alt text, filename, or usage..."
                  className="w-full pl-8 pr-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
                />
              </div>

              <select
                value={filterSection}
                onChange={(e) => setFilterSection(e.target.value)}
                aria-label="Filter by website section"
                className="px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
              >
                <option value="all">All Website Sections</option>
                {WEBSITE_MEDIA_SECTIONS.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.number}. {s.label}
                  </option>
                ))}
              </select>

              <select
                value={filterType}
                onChange={(e) =>
                  setFilterType(
                    e.target.value as 'all' | 'image' | 'video' | 'document' | 'other'
                  )
                }
                aria-label="Filter by media format type"
                className="px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
              >
                <option value="all">All Media Types</option>
                <option value="image">Images</option>
                <option value="video">Videos</option>
                <option value="document">Documents / PDF</option>
                <option value="other">ZIP / APK / Other</option>
              </select>
            </div>
          </div>

          {confirmDeleteGlobalAsset && (
            <div className="p-4 rounded-xl bg-red-50 border border-red-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-red-800">
              <div className="space-y-1">
                <span>
                  Confirm delete for <strong>{confirmDeleteGlobalAsset.title}</strong>?
                </span>
                {(() => {
                  const refs = findMediaReferencesInCms(
                    confirmDeleteGlobalAsset.public_url || confirmDeleteGlobalAsset.storage_path,
                    usageSources,
                    { assetId: confirmDeleteGlobalAsset.id }
                  );
                  if (refs.length === 0) return null;
                  return (
                    <p className="text-[11px] font-semibold text-amber-900">
                      Still referenced in: {refs.join(', ')}. Deleting permanently removes this library entry without wiping storage if linked elsewhere.
                    </p>
                  );
                })()}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteGlobalAsset(null)}
                  className="px-3 py-1.5 rounded-lg border border-gray-300 bg-white text-gray-700 font-semibold"
                >
                  Cancel
                </button>
                {!confirmDeleteGlobalAsset.is_deleted && (
                  <button
                    type="button"
                    onClick={() => void handleDeleteGlobalAsset(confirmDeleteGlobalAsset, false)}
                    className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-semibold"
                  >
                    Move to Trash
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleDeleteGlobalAsset(confirmDeleteGlobalAsset, true)}
                  className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-semibold"
                >
                  Delete Permanently
                </button>
              </div>
            </div>
          )}

          {/* Media Cards Grid */}
          {loading ? (
            showSkeleton ? (
              <AdminCardsGridSkeleton
                count={6}
                testId="nitrox-skeleton-admin-global-media"
              />
            ) : (
              <SectionPendingPlaceholder minHeightClass="min-h-[260px]" />
            )
          ) : filteredGlobalAssets.length === 0 ? (
            <div className="bg-white border border-gray-200 rounded-2xl p-8 text-center text-xs text-gray-500">
              No media assets match your search or filter criteria.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredGlobalAssets.map((asset) => {
                const resolvedUrl =
                  asset.visibility === 'private'
                    ? ''
                    : resolveWebsiteMediaUrl(
                        asset.public_url || asset.storage_path || '',
                        asset.bucket_name || WEBSITE_MEDIA_BUCKET
                      );
                const mediaType = inferMediaTypeFromMimeOrUrl(
                  asset.mime_type,
                  resolvedUrl || asset.file_name
                );
                const formatBadge = extractFileFormatLabel(
                  asset.mime_type,
                  resolvedUrl || asset.file_name
                );
                const usedLocations = computeMediaUsageLocations(asset, usageSources);

                return (
                  <div
                    key={asset.id}
                    className="bg-white border border-gray-200 rounded-2xl p-4 flex flex-col justify-between space-y-3 shadow-xs"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                        <span className="px-2 py-0.5 rounded bg-gray-100 text-gray-700 truncate max-w-[140px]">
                          {resolveCanonicalAssetCategory(asset)}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {asset.source_type === 'ai_generated' && (
                            <span className="px-1.5 py-0.5 rounded bg-[#B7FF00] text-[#050814] font-bold">
                              AI
                            </span>
                          )}
                          <span className="px-2 py-0.5 rounded bg-blue-50 text-[#164BFF] font-bold">
                            {formatBadge}
                          </span>
                          {asset.visibility === 'private' ? (
                            <Lock className="w-3.5 h-3.5 text-amber-600" />
                          ) : (
                            <Globe className="w-3.5 h-3.5 text-emerald-600" />
                          )}
                        </div>
                      </div>

                      <div className="rounded-xl overflow-hidden bg-[#050814] border border-gray-200 h-36 flex items-center justify-center">
                        {resolvedUrl && mediaType === 'video' ? (
                          <video
                            src={resolvedUrl}
                            preload="none"
                            controls
                            muted
                            playsInline
                            className="w-full h-full object-cover"
                          />
                        ) : resolvedUrl && mediaType === 'image' ? (
                          <OptimizedImage
                            src={resolvedUrl}
                            alt={asset.alt_text || asset.title}
                            preferSmall
                            sizes="(max-width: 768px) 100vw, 320px"
                            className="w-full h-full object-contain bg-[#0A1026]"
                          />
                        ) : (
                          <FileText className="w-8 h-8 text-gray-400" />
                        )}
                      </div>

                      <div>
                        <h3 className="text-sm font-bold text-[#111111] truncate">
                          {asset.title}
                        </h3>
                        {asset.description && (
                          <p className="text-[11px] text-gray-600 line-clamp-2 mt-0.5">
                            {asset.description}
                          </p>
                        )}
                        <p className="text-[10px] font-mono text-gray-500 mt-1 truncate">
                          {formatFileSizeLabel(asset.file_size_bytes)}
                          {asset.width_px && asset.height_px
                            ? ` • ${asset.width_px}×${asset.height_px}`
                            : ''}
                          {asset.aspect_ratio ? ` (${asset.aspect_ratio})` : ''} •{' '}
                          {new Date(asset.created_at).toLocaleDateString()}
                        </p>
                      </div>

                      {/* Where Used Badges */}
                      <div className="space-y-1">
                        <p className="text-[10px] font-mono uppercase tracking-wider text-gray-400">
                          Where Used:
                        </p>
                        <div className="flex flex-wrap gap-1">
                          {usedLocations.length > 0 ? (
                            usedLocations.slice(0, 3).map((loc) => (
                              <span
                                key={loc}
                                className="px-2 py-0.5 rounded bg-[#F4F7FF] text-[#164BFF] border border-[#164BFF]/15 text-[10px] font-medium truncate max-w-[200px]"
                              >
                                {loc}
                              </span>
                            ))
                          ) : (
                            <span className="text-[10px] text-gray-400 italic">
                              Available in Library
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewMedia({
                              title: asset.title,
                              description: asset.description,
                              alt_text: asset.alt_text,
                              url: resolvedUrl || asset.storage_path,
                              mediaType,
                              fileSize: asset.file_size_bytes,
                              format: formatBadge,
                              date: asset.created_at,
                              usedIn: usedLocations,
                            })
                          }
                          aria-label={`Preview ${asset.title}`}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#F5F5F5] hover:bg-gray-200 text-[11px] font-semibold"
                        >
                          <Eye className="w-3 h-3" />
                          <span>Preview</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setEditingAssetItem({ ...asset })}
                          aria-label={`Edit ${asset.title}`}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#F5F5F5] hover:bg-gray-200 text-[11px] font-semibold"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>Edit</span>
                        </button>

                        {!asset.is_deleted && (
                          <label className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#F5F5F5] hover:bg-gray-200 text-[11px] font-semibold cursor-pointer">
                            <Upload className="w-3 h-3" />
                            <span>{replacingId === asset.id ? '...' : 'Replace'}</span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp,image/svg+xml,video/mp4,video/webm,application/pdf,application/zip,.zip,.apk"
                              onChange={(e) =>
                                void handleReplaceGlobalAssetFile(
                                  asset,
                                  e.target.files?.[0] || null
                                )
                              }
                              className="hidden"
                            />
                          </label>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {resolvedUrl && (
                          <button
                            type="button"
                            onClick={() => void handleCopyUrl(asset.id, resolvedUrl)}
                            aria-label={`Copy URL for ${asset.title}`}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[#164BFF] hover:bg-blue-50 text-[11px] font-semibold"
                          >
                            <Copy className="w-3 h-3" />
                            <span>{copiedId === asset.id ? 'Copied' : 'Copy'}</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            void triggerVerifiedDownload({
                              title: asset.title,
                              fileKind: formatBadge,
                              rawUrl: resolvedUrl || asset.storage_path,
                              bucketName: asset.bucket_name || WEBSITE_MEDIA_BUCKET,
                              storagePath: asset.storage_path,
                              fileSizeLabel: formatFileSizeLabel(asset.file_size_bytes),
                            })
                          }
                          aria-label={`Open ${asset.title}`}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-gray-700 hover:bg-gray-100 text-[11px] font-semibold"
                        >
                          <Download className="w-3 h-3" />
                        </button>

                        {asset.is_deleted ? (
                          <button
                            type="button"
                            onClick={() => void handleRestoreGlobalAsset(asset)}
                            aria-label={`Restore ${asset.title}`}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-100 text-emerald-800 text-[11px] font-semibold"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Restore</span>
                          </button>
                        ) : null}

                        <button
                          type="button"
                          onClick={() => setConfirmDeleteGlobalAsset(asset)}
                          aria-label={`Delete ${asset.title}`}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-red-600 hover:bg-red-50 text-[11px] font-semibold"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === 'visual_audit' && (
        <VisualAuditPanel
          sectionMediaList={sectionMediaList}
          usageSources={usageSources}
          promotionalAds={promotionalAds}
          departments={departments}
          aboutAgencyCms={aboutAgencyCms}
          onOpenInAiStudio={(item) => {
            setSelectedAiAuditItem(item);
            setActiveTab('ai_studio');
          }}
          onDataChanged={async () => {
            await loadAllMediaData();
            await notifyParentRefresh();
          }}
          onFeedback={(msg) => setFeedback(msg)}
          onError={(msg) => setErrorMsg(msg)}
        />
      )}

      {activeTab === 'ai_studio' && (
        <AiVisualStudioPanel
          auditManifest={auditManifest}
          initialSelectedAuditItem={selectedAiAuditItem}
          sectionMediaList={sectionMediaList}
          usageSources={usageSources}
          promotionalAds={promotionalAds}
          onDataChanged={async () => {
            await loadAllMediaData();
            await notifyParentRefresh();
          }}
          onFeedback={(msg) => setFeedback(msg)}
          onError={(msg) => setErrorMsg(msg)}
        />
      )}

      {activeTab === 'versions' && (
        <div className="bg-white border border-gray-200 rounded-2xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-4">
            <div>
              <h2 className="text-lg font-bold text-[#111111]">
                Visual Asset Version History &amp; Rollback
              </h2>
              <p className="text-xs text-gray-600">
                Every media upload, replacement, or AI-approved assignment automatically stores a rollback snapshot.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadAllMediaData()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-300 bg-[#F5F5F5] hover:bg-gray-200 text-xs font-semibold"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Reload History</span>
            </button>
          </div>

          {versionHistory.length === 0 ? (
            <div className="p-8 rounded-xl border border-dashed border-gray-300 text-center text-xs text-gray-500">
              No asset replacement or visual assignment snapshots recorded yet.
            </div>
          ) : (
            <div className="space-y-3">
              {versionHistory.map((entry) => {
                const isRestoring = restoringVersionId === entry.id;
                return (
                  <div
                    key={entry.id}
                    className="p-4 rounded-xl border border-gray-200 bg-[#F8FAFC] flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="flex items-center gap-1.5 shrink-0">
                        <div className="w-16 h-12 rounded-lg bg-[#050814] border border-gray-200 overflow-hidden flex items-center justify-center">
                          {entry.previous_url ? (
                            <OptimizedImage
                              src={entry.previous_url}
                              alt={`Previous ${entry.title}`}
                              preferSmall
                              sizes="64px"
                              className="w-full h-full object-contain"
                            />
                          ) : (
                            <span className="text-[9px] font-mono text-white/50">EMPTY</span>
                          )}
                        </div>
                        <span className="text-xs font-mono text-gray-400">→</span>
                        <div className="w-16 h-12 rounded-lg bg-[#050814] border border-[#164BFF]/40 overflow-hidden flex items-center justify-center">
                          {entry.new_url ? (
                            <OptimizedImage
                              src={entry.new_url}
                              alt={`New ${entry.title}`}
                              preferSmall
                              sizes="64px"
                              className="w-full h-full object-contain"
                            />
                          ) : (
                            <span className="text-[9px] font-mono text-white/50">EMPTY</span>
                          )}
                        </div>
                      </div>

                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
                          <span className="px-2 py-0.5 rounded bg-[#164BFF]/10 text-[#164BFF] font-bold">
                            {entry.target_type}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-gray-200 text-gray-700 font-semibold">
                            {entry.source_type}
                          </span>
                          {entry.dimensions_label && (
                            <span className="px-2 py-0.5 rounded bg-white border border-gray-200 text-gray-600">
                              {entry.dimensions_label}
                            </span>
                          )}
                          {entry.ai_model && (
                            <span className="px-2 py-0.5 rounded bg-[#B7FF00] text-[#050814] font-bold">
                              {entry.ai_model}
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-bold text-[#111111] truncate">{entry.title}</p>
                        <p className="text-[11px] text-gray-500">
                          {entry.notes || 'Visual update'} •{' '}
                          {new Date(entry.created_at).toLocaleString()}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={!entry.previous_url || isRestoring}
                        onClick={() => void handleRestoreVersionEntry(entry)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-gray-300 hover:border-[#164BFF] text-xs font-semibold text-[#111111] disabled:opacity-45"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{isRestoring ? 'Restoring...' : 'Restore Previous Version'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === 'demo_projects' && (
        <GenericCrudManager
          key="demo_projects"
          config={CRUD_MODULES.demo_projects}
          onChanged={notifyParentRefresh}
        />
      )}

      {activeTab === 'videos' && <AdminVideoManager onChanged={notifyParentRefresh} />}

      {activeTab === 'releases' && <ReleasesManager />}

      {/* ==================================================================== */}
      {/* MODAL: MEDIA PREVIEW                                                 */}
      {/* ==================================================================== */}
      {previewMedia && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Preview ${previewMedia.title}`}
        >
          <div className="bg-white rounded-2xl max-w-3xl w-full overflow-hidden border border-gray-200 shadow-2xl">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-200">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-[#111111] truncate">
                  {previewMedia.title}
                </h3>
                <p className="text-[11px] font-mono text-gray-500">
                  {previewMedia.format} • {formatFileSizeLabel(previewMedia.fileSize)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewMedia(null)}
                aria-label="Close preview"
                className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-[#050814] p-4 flex items-center justify-center max-h-[65vh]">
              {previewMedia.mediaType === 'video' ? (
                <video
                  src={previewMedia.url}
                  controls
                  autoPlay
                  playsInline
                  preload="metadata"
                  className="max-h-[58vh] rounded-lg"
                />
              ) : previewMedia.mediaType === 'image' ? (
                <OptimizedImage
                  src={previewMedia.url}
                  alt={previewMedia.alt_text || previewMedia.title}
                  priority
                  className="max-h-[58vh] object-contain rounded-lg"
                />
              ) : (
                <div className="py-12 text-center text-white space-y-2">
                  <FileText className="w-12 h-12 mx-auto text-[#B7FF00]" />
                  <p className="text-xs font-mono break-all px-4">{previewMedia.url}</p>
                </div>
              )}
            </div>
            <div className="px-5 py-4 space-y-2 text-xs text-gray-600">
              {previewMedia.description && <p>{previewMedia.description}</p>}
              {previewMedia.alt_text && (
                <p className="font-mono text-[11px]">Alt Text: {previewMedia.alt_text}</p>
              )}
              {previewMedia.usedIn && previewMedia.usedIn.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {previewMedia.usedIn.map((u) => (
                    <span
                      key={u}
                      className="px-2 py-0.5 rounded bg-[#F4F7FF] text-[#164BFF] text-[10px] font-semibold"
                    >
                      {u}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL: EDIT SECTION MEDIA METADATA                                   */}
      {/* ==================================================================== */}
      {editingSectionItem && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Edit Section Media"
        >
          <form
            onSubmit={(e) => void handleSaveEditedSectionItem(e)}
            className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 border border-gray-200 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#111111]">Edit Section Media</h3>
              <button
                type="button"
                onClick={() => setEditingSectionItem(null)}
                aria-label="Close edit modal"
                className="p-1.5 rounded-lg hover:bg-gray-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 max-h-[65vh] overflow-y-auto pr-1">
              <div className="p-2.5 rounded-lg bg-[#F8FAFC] border border-gray-200 flex items-center justify-between gap-2 text-[10px] font-mono text-gray-600">
                <span className="truncate">ID: {editingSectionItem.id}</span>
                <button
                  type="button"
                  onClick={() =>
                    void handleCopyUrl(`id-${editingSectionItem.id}`, editingSectionItem.id, 'Media ID')
                  }
                  className="text-[#164BFF] hover:underline shrink-0"
                >
                  Copy ID
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Title</label>
                  <input
                    type="text"
                    required
                    value={editingSectionItem.title}
                    onChange={(e) =>
                      setEditingSectionItem({ ...editingSectionItem, title: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">File Name</label>
                  <input
                    type="text"
                    value={editingSectionItem.file_name || ''}
                    onChange={(e) =>
                      setEditingSectionItem({ ...editingSectionItem, file_name: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Alt Text</label>
                <input
                  type="text"
                  value={editingSectionItem.alt_text || ''}
                  onChange={(e) =>
                    setEditingSectionItem({ ...editingSectionItem, alt_text: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={editingSectionItem.description || ''}
                  onChange={(e) =>
                    setEditingSectionItem({
                      ...editingSectionItem,
                      description: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Mobile Media Variant URL (Optional &lt; 768px)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={editingSectionItem.mobile_media_url || ''}
                    onChange={(e) =>
                      setEditingSectionItem({
                        ...editingSectionItem,
                        mobile_media_url: e.target.value || null,
                      })
                    }
                    placeholder="https://... or /assets/..."
                    className="flex-1 px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
                  />
                  <label className="px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 hover:bg-gray-200 text-xs font-semibold cursor-pointer">
                    {uploadingAuxField === 'edit_mobile' ? '...' : 'Upload'}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,video/mp4,video/webm"
                      onChange={(e) =>
                        void handleUploadSectionAuxFile(e.target.files?.[0] || null, 'edit_mobile')
                      }
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Video Poster / Thumbnail URL
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={editingSectionItem.thumbnail_url || ''}
                    onChange={(e) =>
                      setEditingSectionItem({
                        ...editingSectionItem,
                        thumbnail_url: e.target.value || null,
                      })
                    }
                    placeholder="https://... or /assets/..."
                    className="flex-1 px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
                  />
                  <label className="px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 hover:bg-gray-200 text-xs font-semibold cursor-pointer">
                    {uploadingAuxField === 'edit_poster' ? '...' : 'Upload'}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) =>
                        void handleUploadSectionAuxFile(e.target.files?.[0] || null, 'edit_poster')
                      }
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Related Project</label>
                  <select
                    value={editingSectionItem.related_project_id || ''}
                    onChange={(e) =>
                      setEditingSectionItem({
                        ...editingSectionItem,
                        related_project_id: e.target.value || null,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
                  >
                    <option value="">None</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Related Service</label>
                  <select
                    value={editingSectionItem.related_service_id || ''}
                    onChange={(e) =>
                      setEditingSectionItem({
                        ...editingSectionItem,
                        related_service_id: e.target.value || null,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
                  >
                    <option value="">None</option>
                    {services.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Slot Key</label>
                  <input
                    type="text"
                    value={editingSectionItem.slot_key || 'primary'}
                    onChange={(e) =>
                      setEditingSectionItem({
                        ...editingSectionItem,
                        slot_key: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs font-mono"
                  />
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {[
                      'primary',
                      'working_process',
                      'development_hero',
                      'tech_ecosystem',
                      'solutions_hero',
                      'experience_hero',
                      'certificates_hero',
                    ].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() =>
                          setEditingSectionItem({
                            ...editingSectionItem,
                            slot_key: preset,
                          })
                        }
                        className={`px-1.5 py-0.5 rounded text-[10px] font-mono border transition-colors ${
                          (editingSectionItem.slot_key || 'primary') === preset
                            ? 'bg-[#164BFF] border-[#164BFF] text-white font-bold'
                            : 'bg-white border-gray-200 text-gray-600 hover:border-[#164BFF]'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Display Order
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={editingSectionItem.display_order}
                    onChange={(e) =>
                      setEditingSectionItem({
                        ...editingSectionItem,
                        display_order: Number(e.target.value) || 1,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
                  />
                </div>
              </div>
              {editingSectionItem.storage_path && (
                <div className="p-2.5 rounded-lg bg-[#F8FAFC] border border-gray-200 flex items-center justify-between gap-2 text-[10px] font-mono text-gray-600">
                  <span className="truncate">
                    Path: {editingSectionItem.bucket_name}/{editingSectionItem.storage_path}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      void handleCopyUrl(
                        `path-${editingSectionItem.id}`,
                        `${editingSectionItem.bucket_name}/${editingSectionItem.storage_path}`,
                        'Storage Path'
                      )
                    }
                    className="text-[#164BFF] hover:underline shrink-0"
                  >
                    Copy Path
                  </button>
                </div>
              )}
              <div className="flex items-center gap-5 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingSectionItem.is_primary}
                    onChange={(e) =>
                      setEditingSectionItem({
                        ...editingSectionItem,
                        is_primary: e.target.checked,
                      })
                    }
                  />
                  <span>Primary Media</span>
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingSectionItem.is_published}
                    onChange={(e) =>
                      setEditingSectionItem({
                        ...editingSectionItem,
                        is_published: e.target.checked,
                      })
                    }
                  />
                  <span>Published on Website</span>
                </label>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingSectionItem(null)}
                className="px-4 py-2 rounded-lg border border-gray-300 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#164BFF] text-white text-xs font-semibold"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL: EDIT GLOBAL ASSET METADATA                                    */}
      {/* ==================================================================== */}
      {editingAssetItem && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Edit Global Media Metadata"
        >
          <form
            onSubmit={(e) => void handleSaveEditedAsset(e)}
            className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 border border-gray-200 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#111111]">Edit Media Metadata</h3>
              <button
                type="button"
                onClick={() => setEditingAssetItem(null)}
                aria-label="Close edit asset modal"
                className="p-1.5 rounded-lg hover:bg-gray-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 max-h-[65vh] overflow-y-auto pr-1">
              <div className="p-2.5 rounded-lg bg-[#F8FAFC] border border-gray-200 flex items-center justify-between gap-2 text-[10px] font-mono text-gray-600">
                <span className="truncate">ID: {editingAssetItem.id}</span>
                <button
                  type="button"
                  onClick={() =>
                    void handleCopyUrl(`id-${editingAssetItem.id}`, editingAssetItem.id, 'Asset ID')
                  }
                  className="text-[#164BFF] hover:underline shrink-0"
                >
                  Copy ID
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Title</label>
                  <input
                    type="text"
                    required
                    value={editingAssetItem.title}
                    onChange={(e) =>
                      setEditingAssetItem({ ...editingAssetItem, title: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">File Name</label>
                  <input
                    type="text"
                    value={editingAssetItem.file_name}
                    onChange={(e) =>
                      setEditingAssetItem({ ...editingAssetItem, file_name: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Alt Text</label>
                <input
                  type="text"
                  value={editingAssetItem.alt_text || ''}
                  onChange={(e) =>
                    setEditingAssetItem({ ...editingAssetItem, alt_text: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={editingAssetItem.description || ''}
                  onChange={(e) =>
                    setEditingAssetItem({
                      ...editingAssetItem,
                      description: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Mobile Variant URL (Optional)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={editingAssetItem.mobile_media_url || ''}
                    onChange={(e) =>
                      setEditingAssetItem({
                        ...editingAssetItem,
                        mobile_media_url: e.target.value || null,
                      })
                    }
                    placeholder="https://... or /assets/..."
                    className="flex-1 px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
                  />
                  <label className="px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 hover:bg-gray-200 text-xs font-semibold cursor-pointer">
                    {uploadingAuxField === 'asset_mobile' ? '...' : 'Upload'}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,video/mp4,video/webm"
                      onChange={(e) =>
                        void handleUploadSectionAuxFile(e.target.files?.[0] || null, 'asset_mobile')
                      }
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Canonical Asset Category
                  </label>
                  <select
                    value={resolveCanonicalAssetCategory(editingAssetItem)}
                    onChange={(e) =>
                      setEditingAssetItem({
                        ...editingAssetItem,
                        asset_category: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
                  >
                    {VISUAL_ASSET_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Folder</label>
                  <select
                    value={editingAssetItem.folder || editingAssetItem.category || 'uploads'}
                    onChange={(e) =>
                      setEditingAssetItem({
                        ...editingAssetItem,
                        folder: e.target.value,
                        category: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
                  >
                    {WEBSITE_MEDIA_FOLDERS.filter((f) => f.id !== 'all').map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Section Tag
                  </label>
                  <select
                    value={editingAssetItem.section_key || 'none'}
                    onChange={(e) =>
                      setEditingAssetItem({
                        ...editingAssetItem,
                        section_key: e.target.value === 'none' ? null : e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
                  >
                    <option value="none">General</option>
                    {WEBSITE_MEDIA_SECTIONS.map((s) => (
                      <option key={s.key} value={s.key}>
                        {s.number}. {s.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Related Project</label>
                  <select
                    value={editingAssetItem.related_project_id || ''}
                    onChange={(e) =>
                      setEditingAssetItem({
                        ...editingAssetItem,
                        related_project_id: e.target.value || null,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
                  >
                    <option value="">None</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Related Service</label>
                  <select
                    value={editingAssetItem.related_service_id || ''}
                    onChange={(e) =>
                      setEditingAssetItem({
                        ...editingAssetItem,
                        related_service_id: e.target.value || null,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
                  >
                    <option value="">None</option>
                    {services.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {editingAssetItem.storage_path && (
                <div className="p-2.5 rounded-lg bg-[#F8FAFC] border border-gray-200 flex items-center justify-between gap-2 text-[10px] font-mono text-gray-600">
                  <span className="truncate">
                    Path: {editingAssetItem.bucket_name}/{editingAssetItem.storage_path}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      void handleCopyUrl(
                        `asset-path-${editingAssetItem.id}`,
                        `${editingAssetItem.bucket_name}/${editingAssetItem.storage_path}`,
                        'Storage Path'
                      )
                    }
                    className="text-[#164BFF] hover:underline shrink-0"
                  >
                    Copy Path
                  </button>
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingAssetItem(null)}
                className="px-4 py-2 rounded-lg border border-gray-300 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#164BFF] text-white text-xs font-semibold"
              >
                Save Metadata
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL: PICK EXISTING ASSET FROM GLOBAL LIBRARY FOR A SECTION         */}
      {/* ==================================================================== */}
      {showLibraryPickerModal && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Pick from Global Media Library"
        >
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[80vh] flex flex-col border border-gray-200 shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200">
              <h3 className="text-sm font-bold text-[#111111]">
                Attach Existing Media to {activeSectionMeta.label}
              </h3>
              <button
                type="button"
                onClick={() => setShowLibraryPickerModal(false)}
                aria-label="Close library picker"
                className="p-1.5 rounded-lg hover:bg-gray-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {globalAssets
                .filter((a) => !a.is_deleted && a.visibility !== 'private' && a.public_url)
                .map((asset) => {
                  const mediaType = inferMediaTypeFromMimeOrUrl(
                    asset.mime_type,
                    asset.public_url
                  );
                  return (
                    <button
                      key={asset.id}
                      type="button"
                      onClick={() => void handleAttachLibraryAssetToSection(asset)}
                      className="text-left p-2.5 rounded-xl border border-gray-200 hover:border-[#164BFF] hover:bg-[#F4F7FF] transition-colors space-y-2"
                    >
                      <div className="h-24 rounded-lg bg-[#050814] overflow-hidden flex items-center justify-center">
                        {mediaType === 'image' && asset.public_url ? (
                          <OptimizedImage
                            src={asset.public_url}
                            alt={asset.alt_text || asset.title}
                            preferSmall
                            sizes="200px"
                            className="w-full h-full object-contain"
                          />
                        ) : mediaType === 'video' ? (
                          <Film className="w-6 h-6 text-[#B7FF00]" />
                        ) : (
                          <ImageIcon className="w-6 h-6 text-gray-400" />
                        )}
                      </div>
                      <p className="text-xs font-bold text-[#111111] truncate">{asset.title}</p>
                      <p className="text-[10px] font-mono text-gray-500 truncate">
                        {extractFileFormatLabel(asset.mime_type, asset.file_name)}
                      </p>
                    </button>
                  );
                })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
