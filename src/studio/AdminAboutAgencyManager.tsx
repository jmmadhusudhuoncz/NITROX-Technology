import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  History,
  Image as ImageIcon,
  Layers,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  ShieldCheck,
  Sliders,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { AgencyOverviewSection } from '../components/AgencyOverviewSection';
import { TechnologyIcon } from '../components/TechnologyIcon';
import {
  AdminModuleShellSkeleton,
  SectionPendingPlaceholder,
} from '../components/NitroxSkeletons';
import { useDelayedSkeleton } from '../hooks/useDelayedSkeleton';
import {
  deleteAboutAgencyUploadedImage,
  fetchAdminAboutAgencyCms,
  publishAboutAgencyContent,
  saveAboutAgencyDraft,
  setAboutAgencyPublishState,
  uploadAboutAgencyImage,
} from '../lib/aboutAgencyService';
import { logStudioActivity } from '../lib/cmsService';
import {
  ABOUT_ICON_OPTIONS,
  createDefaultAboutAgencyContent,
  createDefaultAboutAgencyDocument,
  DEFAULT_ABOUT_SHOWCASE_IMAGE,
  getImageObjectPositionClass,
  reorderIndexedItems,
  VERIFIED_AGENCY_TECHNOLOGIES,
  type AboutAgencyCmsDocument,
  type AboutAgencyContent,
  type AboutCapabilityItem,
  type AboutDepartmentItem,
  type AboutHeadingEntry,
  type AboutIconKey,
  type AboutImagePosition,
  type AboutSectionVisibility,
} from '../utils/aboutAgencyCms';
import { sanitizeImageSrc } from '../utils/svgSanitizer';

interface AdminAboutAgencyManagerProps {
  onChanged: () => Promise<void>;
}

type EditorTab =
  | 'content'
  | 'media'
  | 'departments'
  | 'capabilities'
  | 'visibility_history';

export function AdminAboutAgencyManager({
  onChanged,
}: AdminAboutAgencyManagerProps) {
  const [doc, setDoc] = useState<AboutAgencyCmsDocument>(() =>
    createDefaultAboutAgencyDocument()
  );
  const [draft, setDraft] = useState<AboutAgencyContent>(() =>
    createDefaultAboutAgencyContent()
  );
  const [activeTab, setActiveTab] = useState<EditorTab>('content');
  const [loading, setLoading] = useState(true);
  const showSkeleton = useDelayedSkeleton(loading, 160);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [usingDirectTable, setUsingDirectTable] = useState(false);
  const [showLivePreview, setShowLivePreview] = useState(false);
  const [newPillarInput, setNewPillarInput] = useState('');
  const [newTechInput, setNewTechInput] = useState('');
  const [snapshotLabel, setSnapshotLabel] = useState('');
  const [feedback, setFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const pendingDeleteAssetsRef = useRef<
    Array<{ id: string; url: string; storage_bucket?: string | null; storage_path?: string | null }>
  >([]);

  const flushSafeAboutStorageCleanup = useCallback(
    async (savedDoc: AboutAgencyCmsDocument) => {
      if (pendingDeleteAssetsRef.current.length === 0) return;
      const referencedUrls = new Set<string>();
      const collectContentUrls = (c: AboutAgencyContent | undefined) => {
        if (!c) return;
        if (c.showcase_image?.url) referencedUrls.add(c.showcase_image.url);
        for (const m of c.media_gallery || []) {
          if (m.url) referencedUrls.add(m.url);
        }
      };
      collectContentUrls(savedDoc.published_content);
      collectContentUrls(savedDoc.draft_content);
      for (const rev of savedDoc.revision_history || []) {
        collectContentUrls(rev.content);
      }

      const remainingPending: Array<{
        id: string;
        url: string;
        storage_bucket?: string | null;
        storage_path?: string | null;
      }> = [];
      for (const item of pendingDeleteAssetsRef.current) {
        if (referencedUrls.has(item.url)) {
          remainingPending.push(item);
        } else if (item.url.includes('/storage/v1/object/')) {
          await deleteAboutAgencyUploadedImage(item);
        }
      }
      pendingDeleteAssetsRef.current = remainingPending;
    },
    []
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    const res = await fetchAdminAboutAgencyCms();
    setDoc(res.document);
    setDraft(res.document.draft_content);
    setUsingDirectTable(res.usingDirectTable);
    if (res.error) {
      setFeedback({ type: 'err', text: res.error });
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const hasUnsavedDraftChanges = useMemo(() => {
    return JSON.stringify(draft) !== JSON.stringify(doc.draft_content);
  }, [draft, doc.draft_content]);

  const hasUnpublishedChanges = useMemo(() => {
    return JSON.stringify(draft) !== JSON.stringify(doc.published_content);
  }, [draft, doc.published_content]);

  // ---------------------------------------------------------------------------
  // PERSISTENCE ACTIONS (VERIFIED AGAINST SUPABASE BEFORE REPORTING SUCCESS)
  // ---------------------------------------------------------------------------
  const handleSaveDraft = async (customSnapshotLabel?: string) => {
    setSaving(true);
    setFeedback(null);
    const res = await saveAboutAgencyDraft(doc, draft, customSnapshotLabel);
    setSaving(false);

    if (!res.ok) {
      setFeedback({ type: 'err', text: res.error });
      return;
    }

    setDoc(res.document);
    setDraft(res.document.draft_content);
    await flushSafeAboutStorageCleanup(res.document);
    await logStudioActivity(
      'about_agency_save_draft',
      'about_agency_cms',
      'primary',
      {
        snapshot: customSnapshotLabel || null,
      }
    );
    setFeedback({
      type: 'ok',
      text: customSnapshotLabel
        ? `Draft and snapshot "${customSnapshotLabel}" saved to Supabase.`
        : 'Draft changes saved safely to Supabase (live website unchanged until published).',
    });
  };

  const handlePublishLive = async () => {
    setSaving(true);
    setFeedback(null);
    const res = await publishAboutAgencyContent(
      doc,
      draft,
      `Published ${new Date().toLocaleTimeString()}`
    );
    setSaving(false);

    if (!res.ok) {
      setFeedback({ type: 'err', text: res.error });
      return;
    }

    setDoc(res.document);
    setDraft(res.document.draft_content);
    await flushSafeAboutStorageCleanup(res.document);
    await logStudioActivity('about_agency_publish', 'about_agency_cms', 'primary', {
      departments: draft.departments.length,
      capabilities: draft.capabilities.length,
    });
    await onChanged();
    setFeedback({
      type: 'ok',
      text: 'About Agency section published to Supabase and synchronized with the live website.',
    });
  };

  const handleTogglePublished = async () => {
    setSaving(true);
    setFeedback(null);
    const nextState = !doc.is_published;
    const res = await setAboutAgencyPublishState(doc, nextState);
    setSaving(false);

    if (!res.ok) {
      setFeedback({ type: 'err', text: res.error });
      return;
    }

    setDoc(res.document);
    await logStudioActivity(
      nextState ? 'about_agency_publish' : 'about_agency_unpublish',
      'about_agency_cms',
      'primary',
      { is_published: nextState }
    );
    await onChanged();
    setFeedback({
      type: 'ok',
      text: nextState
        ? 'About Agency section is now PUBLISHED and visible on the public website.'
        : 'About Agency section has been UNPUBLISHED (hidden on public website).',
    });
  };

  // ---------------------------------------------------------------------------
  // SECTION CONTENT: HEADINGS & PILLARS CRUD
  // ---------------------------------------------------------------------------
  const addHeading = () => {
    const entry: AboutHeadingEntry = {
      id: `heading-${Date.now()}`,
      label: `Heading Variant ${draft.headings.length + 1}`,
      title: 'Engineering Clarity Into Measurable Digital Outcomes.',
      highlight_phrase: 'Measurable Digital Outcomes.',
      is_active: false,
    };
    setDraft((prev) => ({
      ...prev,
      headings: [...prev.headings, entry],
    }));
  };

  const updateHeading = (
    id: string,
    patch: Partial<AboutHeadingEntry>
  ) => {
    setDraft((prev) => ({
      ...prev,
      headings: prev.headings.map((h) => (h.id === id ? { ...h, ...patch } : h)),
    }));
  };

  const setActiveHeading = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      headings: prev.headings.map((h) => ({ ...h, is_active: h.id === id })),
    }));
  };

  const deleteHeading = (id: string) => {
    if (draft.headings.length <= 1) {
      setFeedback({
        type: 'err',
        text: 'At least one About heading must remain. Edit it instead of deleting the last heading.',
      });
      return;
    }
    setDraft((prev) => {
      const remaining = prev.headings.filter((h) => h.id !== id);
      if (!remaining.some((h) => h.is_active) && remaining[0]) {
        remaining[0] = { ...remaining[0], is_active: true };
      }
      return { ...prev, headings: remaining };
    });
  };

  const addPillar = () => {
    const clean = newPillarInput.trim();
    if (!clean) return;
    setDraft((prev) => ({
      ...prev,
      animated_pillars: [...prev.animated_pillars, clean],
    }));
    setNewPillarInput('');
  };

  const removePillar = (idx: number) => {
    setDraft((prev) => ({
      ...prev,
      animated_pillars: prev.animated_pillars.filter((_, i) => i !== idx),
    }));
  };

  // ---------------------------------------------------------------------------
  // IMAGE UPLOAD / REPLACE / DELETE (SUPABASE STORAGE)
  // ---------------------------------------------------------------------------
  const handleImageFileSelected = async (
    file: File | undefined,
    mode: 'upload' | 'replace'
  ) => {
    if (!file) return;
    setUploadingImage(true);
    setFeedback(null);

    const previousAsset =
      mode === 'replace'
        ? {
            id: 'prev-active',
            url: draft.showcase_image.url,
            storage_bucket: draft.showcase_image.storage_bucket,
            storage_path: draft.showcase_image.storage_path,
          }
        : null;

    const uploaded = await uploadAboutAgencyImage(file, {
      altText: draft.showcase_image.alt_text,
      caption: draft.showcase_caption,
      objectPosition: draft.showcase_image.object_position,
    });

    setUploadingImage(false);

    if (!uploaded.ok) {
      setFeedback({ type: 'err', text: uploaded.error });
      return;
    }

    const nextAsset = uploaded.asset;
    setDraft((prev) => {
      const updatedGallery = prev.media_gallery
        .filter((m) => !(mode === 'replace' && previousAsset && m.url === previousAsset.url && m.storage_path))
        .map((m) => ({ ...m, is_active: false }));

      return {
        ...prev,
        showcase_image: {
          url: nextAsset.url,
          thumbnail_url: nextAsset.thumbnail_url || null,
          storage_bucket: nextAsset.storage_bucket || null,
          storage_path: nextAsset.storage_path || null,
          alt_text: prev.showcase_image.alt_text || nextAsset.alt_text,
          object_position: prev.showcase_image.object_position,
          is_visible: true,
        },
        media_gallery: [nextAsset, ...updatedGallery],
      };
    });

    if (
      mode === 'replace' &&
      previousAsset &&
      previousAsset.url &&
      previousAsset.url.includes('/storage/v1/object/')
    ) {
      pendingDeleteAssetsRef.current.push(previousAsset);
    }

    setFeedback({
      type: 'ok',
      text:
        mode === 'replace'
          ? 'Showcase image replaced in Supabase Storage. Preview it below, then click "Publish Live" to update the website.'
          : 'New agency image uploaded to Supabase Storage and selected in draft. Click "Publish Live" when ready.',
    });
  };

  const handleSelectGalleryImage = (id: string) => {
    const target = draft.media_gallery.find((m) => m.id === id);
    if (!target) return;
    setDraft((prev) => ({
      ...prev,
      showcase_image: {
        url: target.url,
        thumbnail_url: target.thumbnail_url || null,
        storage_bucket: target.storage_bucket || null,
        storage_path: target.storage_path || null,
        alt_text: target.alt_text || prev.showcase_image.alt_text,
        object_position: target.object_position || prev.showcase_image.object_position,
        is_visible: true,
      },
      media_gallery: prev.media_gallery.map((m) => ({
        ...m,
        is_active: m.id === id,
      })),
    }));
  };

  const handleDeleteGalleryImage = (id: string) => {
    const target = draft.media_gallery.find((m) => m.id === id);
    if (!target) return;

    if (target.url.includes('/storage/v1/object/')) {
      pendingDeleteAssetsRef.current.push(target);
    }

    setDraft((prev) => {
      const remaining = prev.media_gallery.filter((m) => m.id !== id);
      const wasActive = prev.showcase_image.url === target.url;
      const fallback = remaining[0];

      return {
        ...prev,
        media_gallery: remaining.map((m, idx) => ({
          ...m,
          is_active: wasActive ? idx === 0 : m.is_active,
        })),
        showcase_image: wasActive
          ? {
              url: fallback?.url || DEFAULT_ABOUT_SHOWCASE_IMAGE,
              thumbnail_url: fallback?.thumbnail_url || null,
              storage_bucket: fallback?.storage_bucket || null,
              storage_path: fallback?.storage_path || null,
              alt_text:
                fallback?.alt_text ||
                'NITROX Technology architectural engineering showcase visual',
              object_position: fallback?.object_position || 'center',
              is_visible: Boolean(fallback),
            }
          : prev.showcase_image,
      };
    });

    setFeedback({
      type: 'ok',
      text: 'Image deleted. Save Draft or Publish Live to persist this change.',
    });
  };

  // ---------------------------------------------------------------------------
  // DEPARTMENT CRUD + REORDER
  // ---------------------------------------------------------------------------
  const addDepartment = () => {
    const nextItem: AboutDepartmentItem = {
      id: `about-dept-${Date.now()}`,
      name: 'New Department',
      description: 'Specialized agency division delivering client-focused engineering and operations.',
      icon: 'workflow',
      display_order: draft.departments.length + 1,
      is_visible: true,
    };
    setDraft((prev) => ({
      ...prev,
      departments: [...prev.departments, nextItem],
    }));
  };

  const updateDepartment = (
    id: string,
    patch: Partial<AboutDepartmentItem>
  ) => {
    setDraft((prev) => ({
      ...prev,
      departments: prev.departments.map((d) =>
        d.id === id ? { ...d, ...patch } : d
      ),
    }));
  };

  const deleteDepartment = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      departments: prev.departments
        .filter((d) => d.id !== id)
        .map((d, idx) => ({ ...d, display_order: idx + 1 })),
    }));
  };

  const moveDepartment = (id: string, direction: 'up' | 'down') => {
    setDraft((prev) => ({
      ...prev,
      departments: reorderIndexedItems(prev.departments, id, direction),
    }));
  };

  // ---------------------------------------------------------------------------
  // CAPABILITIES CRUD + REORDER + TECH CHIPS
  // ---------------------------------------------------------------------------
  const addCapability = () => {
    const nextCap: AboutCapabilityItem = {
      id: `about-cap-${Date.now()}`,
      title: 'New Capability',
      description: 'Describe how NITROX Technology executes this capability for clients.',
      icon: 'cpu',
      technologies: ['React', 'TypeScript'],
      display_order: draft.capabilities.length + 1,
      is_visible: true,
    };
    setDraft((prev) => ({
      ...prev,
      capabilities: [...prev.capabilities, nextCap],
    }));
  };

  const updateCapability = (
    id: string,
    patch: Partial<AboutCapabilityItem>
  ) => {
    setDraft((prev) => ({
      ...prev,
      capabilities: prev.capabilities.map((c) =>
        c.id === id ? { ...c, ...patch } : c
      ),
    }));
  };

  const toggleCapabilityTech = (capId: string, tech: string) => {
    setDraft((prev) => ({
      ...prev,
      capabilities: prev.capabilities.map((c) => {
        if (c.id !== capId) return c;
        const exists = c.technologies.includes(tech);
        return {
          ...c,
          technologies: exists
            ? c.technologies.filter((t) => t !== tech)
            : [...c.technologies, tech],
        };
      }),
    }));
  };

  const deleteCapability = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      capabilities: prev.capabilities
        .filter((c) => c.id !== id)
        .map((c, idx) => ({ ...c, display_order: idx + 1 })),
    }));
  };

  const moveCapability = (id: string, direction: 'up' | 'down') => {
    setDraft((prev) => ({
      ...prev,
      capabilities: reorderIndexedItems(prev.capabilities, id, direction),
    }));
  };

  const addGlobalTechnology = () => {
    const clean = newTechInput.trim();
    if (!clean) return;
    if (draft.technologies.some((t) => t.toLowerCase() === clean.toLowerCase())) {
      setNewTechInput('');
      return;
    }
    setDraft((prev) => ({
      ...prev,
      technologies: [...prev.technologies, clean],
    }));
    setNewTechInput('');
  };

  const removeGlobalTechnology = (tech: string) => {
    setDraft((prev) => ({
      ...prev,
      technologies: prev.technologies.filter((t) => t !== tech),
      capabilities: prev.capabilities.map((c) => ({
        ...c,
        technologies: c.technologies.filter((t) => t !== tech),
      })),
    }));
  };

  // ---------------------------------------------------------------------------
  // VISIBILITY & SNAPSHOT RESTORE
  // ---------------------------------------------------------------------------
  const toggleVisibility = (key: keyof AboutSectionVisibility) => {
    setDraft((prev) => ({
      ...prev,
      visibility: {
        ...prev.visibility,
        [key]: !prev.visibility[key],
      },
    }));
  };

  const restoreSnapshotToDraft = (snapshotId: string) => {
    const target = doc.revision_history.find((r) => r.id === snapshotId);
    if (!target) return;
    setDraft(target.content);
    setFeedback({
      type: 'ok',
      text: `Restored "${target.label}" into your draft editor. Preview or click "Publish Live" to apply.`,
    });
  };

  const resetToVerifiedDefaults = () => {
    setDraft(createDefaultAboutAgencyContent());
    setFeedback({
      type: 'ok',
      text: 'Loaded verified NITROX default About content into draft. Click "Publish Live" to apply.',
    });
  };

  if (loading) {
    return showSkeleton ? (
      <AdminModuleShellSkeleton testId="nitrox-skeleton-admin-about" />
    ) : (
      <SectionPendingPlaceholder minHeightClass="min-h-[320px]" />
    );
  }

  return (
    <div className="space-y-6" data-testid="admin-about-agency-manager">
      {/* Top Action & Status Bar */}
      <div className="rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#050814]">
              About Agency CMS Manager
            </h2>
            <span
              className={`px-2.5 py-0.5 rounded-md text-[11px] font-mono font-bold border ${
                doc.is_published
                  ? 'bg-[#ECFDF3] text-[#0E7A38] border-[#ABEFC6]'
                  : 'bg-[#FEF3F2] text-[#B42318] border-[#FECDCA]'
              }`}
            >
              {doc.is_published ? 'PUBLISHED LIVE' : 'UNPUBLISHED / DRAFT'}
            </span>
            {hasUnpublishedChanges && (
              <span className="px-2.5 py-0.5 rounded-md text-[11px] font-mono font-semibold bg-[#EEF4FF] text-[#164BFF] border border-[#C7D7FE]">
                Unpublished Draft Changes
              </span>
            )}
          </div>
          <p className="text-xs text-[#6B7280]">
            Manage headings, mission &amp; vision, showcase image, departments, capabilities, technology chips, visibility, and snapshots. Storage mode:{' '}
            <strong className="text-[#111111]">
              {usingDirectTable ? 'Supabase Table (about_agency_cms)' : 'Supabase Verified Settings'}
            </strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="about-cms-preview-toggle"
            onClick={() => setShowLivePreview((prev) => !prev)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
              showLivePreview
                ? 'bg-[#050814] text-[#B7FF00] border-[#050814]'
                : 'bg-[#F5F7FF] text-[#164BFF] border-[#164BFF]/25 hover:bg-[#EBF0FF]'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{showLivePreview ? 'Hide Live Preview' : 'Preview Before Publishing'}</span>
          </button>

          <button
            type="button"
            data-testid="about-cms-save-draft-btn"
            disabled={saving}
            onClick={() => void handleSaveDraft()}
            className="px-3.5 py-2 rounded-xl bg-[#F3F4F6] hover:bg-[#E5E7EB] text-[#111111] border border-[#D1D5DB] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : hasUnsavedDraftChanges ? 'Save Draft*' : 'Save Draft'}</span>
          </button>

          <button
            type="button"
            data-testid="about-cms-toggle-publish-btn"
            disabled={saving}
            onClick={() => void handleTogglePublished()}
            className="px-3.5 py-2 rounded-xl bg-[#FFFFFF] hover:bg-[#FEF2F2] text-[#111111] border border-[#D1D5DB] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
          >
            {doc.is_published ? (
              <>
                <EyeOff className="w-3.5 h-3.5 text-[#DC2626]" />
                <span>Unpublish</span>
              </>
            ) : (
              <>
                <Eye className="w-3.5 h-3.5 text-[#0E7A38]" />
                <span>Enable Public</span>
              </>
            )}
          </button>

          <button
            type="button"
            data-testid="about-cms-publish-live-btn"
            disabled={saving}
            onClick={() => void handlePublishLive()}
            className="px-4 py-2 rounded-xl bg-[#164BFF] hover:bg-[#0E35C4] text-[#FFFFFF] text-xs font-bold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{saving ? 'Publishing...' : 'Publish Live'}</span>
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role="status"
          data-testid="about-cms-feedback"
          className={`p-4 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            feedback.type === 'ok'
              ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857]'
              : 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
          }`}
        >
          <span className="inline-flex items-center gap-2 font-medium">
            {feedback.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-semibold underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Full Live Preview Drawer (Renders Exact Public Component With Draft Content) */}
      {showLivePreview && (
        <div className="rounded-2xl border-2 border-[#164BFF] overflow-hidden shadow-lg">
          <div className="bg-[#050814] px-5 py-3 flex items-center justify-between border-b border-[#164BFF]/40">
            <div className="flex items-center gap-2 text-xs font-mono text-[#B7FF00]">
              <Eye className="w-4 h-4" />
              <span>LIVE DRAFT PREVIEW — EXACT PUBLIC SECTION RENDERING</span>
            </div>
            <button
              type="button"
              onClick={() => setShowLivePreview(false)}
              className="text-xs font-semibold text-[#FFFFFF] hover:text-[#B7FF00] inline-flex items-center gap-1 cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span>Close Preview</span>
            </button>
          </div>
          <AgencyOverviewSection
            previewContent={draft}
            isPreview
            onNavigate={() => {}}
          />
        </div>
      )}

      {/* Sub-Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#E5E7EB] pb-3">
        {(
          [
            { id: 'content', label: 'Headings, Mission, Vision & CTA', icon: FileText },
            { id: 'media', label: 'Showcase Image & Media', icon: ImageIcon },
            { id: 'departments', label: `Departments (${draft.departments.length})`, icon: Layers },
            { id: 'capabilities', label: `Capabilities & Tech (${draft.capabilities.length})`, icon: ShieldCheck },
            { id: 'visibility_history', label: 'Visibility & Restore Snapshots', icon: Sliders },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              data-testid={`about-cms-tab-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                active
                  ? 'bg-[#111111] text-[#FFFFFF]'
                  : 'bg-[#F5F5F5] text-[#4B5563] hover:text-[#111111] border border-[#E5E7EB]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* =================================================================== */}
      {/* TAB 1: SECTION CONTENT (HEADINGS CRUD, INTRO, MISSION/VISION, CTA)  */}
      {/* =================================================================== */}
      {activeTab === 'content' && (
        <div className="space-y-6">
          {/* Section Label & Headings CRUD */}
          <div className="rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[#050814]">
                  Section Label &amp; About Headings
                </h3>
                <p className="text-xs text-[#6B7280]">
                  Add, edit, delete, or switch between About headings and set the Neon Lime highlight phrase.
                </p>
              </div>
              <button
                type="button"
                data-testid="about-cms-add-heading-btn"
                onClick={addHeading}
                className="px-3.5 py-2 rounded-xl bg-[#164BFF] hover:bg-[#0E35C4] text-[#FFFFFF] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer self-start"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Heading</span>
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#374151] mb-1">
                Section Label
              </label>
              <input
                type="text"
                value={draft.section_label}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, section_label: e.target.value }))
                }
                placeholder="02 / ABOUT NITROX TECHNOLOGY"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D1D5DB] text-sm text-[#111111] focus:outline-none focus:ring-2 focus:ring-[#164BFF]"
              />
            </div>

            <div className="space-y-3">
              {draft.headings.map((h) => (
                <div
                  key={h.id}
                  className={`rounded-xl border p-4 space-y-3 ${
                    h.is_active
                      ? 'border-[#164BFF] bg-[#F5F8FF]'
                      : 'border-[#E5E7EB] bg-[#FAFAFA]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="active_about_heading"
                        checked={h.is_active}
                        onChange={() => setActiveHeading(h.id)}
                        className="accent-[#164BFF]"
                      />
                      <span className="text-xs font-bold text-[#111111]">
                        {h.is_active ? 'Active Public Heading' : 'Inactive Heading Variant'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteHeading(h.id)}
                      className="px-2.5 py-1 rounded-lg text-xs font-semibold text-[#DC2626] hover:bg-[#FEF2F2] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#4B5563] mb-1">
                        Variant Label
                      </label>
                      <input
                        type="text"
                        value={h.label}
                        onChange={(e) =>
                          updateHeading(h.id, { label: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-[#D1D5DB] bg-[#FFFFFF] text-xs text-[#111111]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#4B5563] mb-1">
                        Main Heading Text
                      </label>
                      <input
                        type="text"
                        value={h.title}
                        onChange={(e) =>
                          updateHeading(h.id, { title: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-[#D1D5DB] bg-[#FFFFFF] text-xs text-[#111111]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#4B5563] mb-1">
                        Neon Lime Highlight Phrase
                      </label>
                      <input
                        type="text"
                        value={h.highlight_phrase}
                        onChange={(e) =>
                          updateHeading(h.id, { highlight_phrase: e.target.value })
                        }
                        placeholder="Measurable Impact."
                        className="w-full px-3 py-2 rounded-lg border border-[#D1D5DB] bg-[#FFFFFF] text-xs text-[#111111]"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Agency Introduction */}
            <div>
              <label className="block text-xs font-semibold text-[#374151] mb-1">
                Agency Introduction
              </label>
              <textarea
                rows={3}
                value={draft.introduction}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, introduction: e.target.value }))
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D1D5DB] text-sm text-[#111111] focus:outline-none focus:ring-2 focus:ring-[#164BFF]"
              />
            </div>

            {/* Animated Pillars */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-[#374151]">
                Animated Highlight Pillars (e.g. Engineering • Design • Digital Growth.)
              </label>
              <div className="flex flex-wrap gap-2">
                {draft.animated_pillars.map((pillar, idx) => (
                  <span
                    key={`${pillar}-${idx}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#050814] text-[#B7FF00] text-xs font-semibold"
                  >
                    <span>{pillar}</span>
                    <button
                      type="button"
                      onClick={() => removePillar(idx)}
                      aria-label={`Remove ${pillar}`}
                      className="text-[#FFFFFF]/70 hover:text-[#FFFFFF] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex items-center gap-2 max-w-md">
                <input
                  type="text"
                  value={newPillarInput}
                  onChange={(e) => setNewPillarInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addPillar();
                    }
                  }}
                  placeholder="Add highlight phrase..."
                  className="flex-1 px-3 py-2 rounded-lg border border-[#D1D5DB] text-xs text-[#111111]"
                />
                <button
                  type="button"
                  onClick={addPillar}
                  className="px-3 py-2 rounded-lg bg-[#111111] text-[#FFFFFF] text-xs font-semibold cursor-pointer"
                >
                  Add
                </button>
              </div>
            </div>
          </div>

          {/* Mission & Vision Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#050814]">Card 1 — Mission</h3>
              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1">
                  Mission Card Title
                </label>
                <input
                  type="text"
                  value={draft.mission_title}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, mission_title: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#D1D5DB] text-sm text-[#111111]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1">
                  Mission Statement
                </label>
                <textarea
                  rows={4}
                  value={draft.mission_text}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, mission_text: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#D1D5DB] text-sm text-[#111111]"
                />
              </div>
            </div>

            <div className="rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#050814]">Card 2 — Vision</h3>
              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1">
                  Vision Card Title
                </label>
                <input
                  type="text"
                  value={draft.vision_title}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, vision_title: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#D1D5DB] text-sm text-[#111111]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1">
                  Vision Statement
                </label>
                <textarea
                  rows={4}
                  value={draft.vision_text}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, vision_text: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#D1D5DB] text-sm text-[#111111]"
                />
              </div>
            </div>
          </div>

          {/* Closing CTA Editor */}
          <div className="rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-5 sm:p-6 space-y-4">
            <h3 className="text-sm font-bold text-[#050814]">Closing CTA Section</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1">
                  Closing Message Headline
                </label>
                <input
                  type="text"
                  value={draft.closing_cta_title}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      closing_cta_title: e.target.value,
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#D1D5DB] text-sm text-[#111111]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1">
                  Supporting Subtitle
                </label>
                <input
                  type="text"
                  value={draft.closing_cta_subtitle}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      closing_cta_subtitle: e.target.value,
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#D1D5DB] text-sm text-[#111111]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1">
                  CTA Button Text
                </label>
                <input
                  type="text"
                  value={draft.closing_cta_button_label}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      closing_cta_button_label: e.target.value,
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#D1D5DB] text-sm text-[#111111]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1">
                  CTA Destination (e.g. /contact or #section-contact)
                </label>
                <input
                  type="text"
                  value={draft.closing_cta_button_href}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      closing_cta_button_href: e.target.value,
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#D1D5DB] text-sm text-[#111111]"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 2: AGENCY SHOWCASE IMAGE MANAGEMENT                             */}
      {/* =================================================================== */}
      {activeTab === 'media' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[#050814]">
                  Agency Showcase Image Panel
                </h3>
                <p className="text-xs text-[#6B7280]">
                  Upload JPG, PNG, WebP, or AVIF (auto-optimized to WebP in Supabase Storage `website-media/about`).
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  className="hidden"
                  onChange={(e) => {
                    void handleImageFileSelected(e.target.files?.[0], 'upload');
                    e.target.value = '';
                  }}
                />
                <input
                  ref={replaceInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  className="hidden"
                  onChange={(e) => {
                    void handleImageFileSelected(e.target.files?.[0], 'replace');
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  disabled={uploadingImage}
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3.5 py-2 rounded-xl bg-[#164BFF] hover:bg-[#0E35C4] text-[#FFFFFF] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadingImage ? 'Uploading...' : 'Upload New Image'}</span>
                </button>
                <button
                  type="button"
                  disabled={uploadingImage}
                  onClick={() => replaceInputRef.current?.click()}
                  className="px-3.5 py-2 rounded-xl bg-[#F3F4F6] hover:bg-[#E5E7EB] text-[#111111] border border-[#D1D5DB] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Replace Current Image</span>
                </button>
              </div>
            </div>

            {/* Active Image Preview & Settings */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7 space-y-2">
                <div className="relative aspect-[16/9] rounded-xl overflow-hidden bg-[#050814] border border-[#D1D5DB]">
                  {draft.showcase_image.url && sanitizeImageSrc(draft.showcase_image.url) ? (
                    <img
                      src={sanitizeImageSrc(draft.showcase_image.url) || draft.showcase_image.url}
                      alt={draft.showcase_image.alt_text}
                      referrerPolicy="no-referrer"
                      className={`w-full h-full object-cover ${getImageObjectPositionClass(draft.showcase_image.object_position)}`}
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-xs text-[#9CA3AF]">
                      No showcase image selected
                    </div>
                  )}
                  <div className="absolute bottom-3 left-3 right-3 rounded-lg bg-[#050814]/85 px-3 py-2 text-xs text-[#FFFFFF] flex items-center justify-between">
                    <span className="font-semibold truncate">{draft.showcase_caption}</span>
                    <span className="font-mono text-[10px] text-[#B7FF00] uppercase">
                      {draft.showcase_image.is_visible ? 'Visible' : 'Hidden'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[#374151] mb-1">
                    Showcase Caption
                  </label>
                  <input
                    type="text"
                    value={draft.showcase_caption}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        showcase_caption: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[#D1D5DB] text-xs text-[#111111]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#374151] mb-1">
                    Image Alt Text (Accessibility &amp; SEO)
                  </label>
                  <input
                    type="text"
                    value={draft.showcase_image.alt_text}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        showcase_image: {
                          ...prev.showcase_image,
                          alt_text: e.target.value,
                        },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[#D1D5DB] text-xs text-[#111111]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#374151] mb-1">
                    Image Focal Position
                  </label>
                  <select
                    value={draft.showcase_image.object_position}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        showcase_image: {
                          ...prev.showcase_image,
                          object_position: e.target.value as AboutImagePosition,
                        },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[#D1D5DB] text-xs text-[#111111] bg-[#FFFFFF]"
                  >
                    <option value="center">Center</option>
                    <option value="top">Top</option>
                    <option value="bottom">Bottom</option>
                    <option value="left">Left</option>
                    <option value="right">Right</option>
                  </select>
                </div>

                <label className="flex items-center gap-2.5 text-xs font-semibold text-[#111111] pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.showcase_image.is_visible}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        showcase_image: {
                          ...prev.showcase_image,
                          is_visible: e.target.checked,
                        },
                      }))
                    }
                    className="w-4 h-4 accent-[#164BFF]"
                  />
                  <span>Show image panel on public website</span>
                </label>
              </div>
            </div>

            {/* Uploaded About Media Gallery */}
            {draft.media_gallery.length > 0 && (
              <div className="pt-4 border-t border-[#E5E7EB] space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#4B5563]">
                  About Image Library ({draft.media_gallery.length})
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {draft.media_gallery.map((asset) => {
                    const isCurrent = draft.showcase_image.url === asset.url;
                    return (
                      <div
                        key={asset.id}
                        className={`rounded-xl border overflow-hidden ${
                          isCurrent
                            ? 'border-[#164BFF] ring-1 ring-[#164BFF]'
                            : 'border-[#E5E7EB]'
                        }`}
                      >
                        <div className="aspect-[16/9] bg-[#050814] overflow-hidden">
                          <img
                            src={sanitizeImageSrc(asset.thumbnail_url || asset.url) || asset.url}
                            alt={asset.alt_text}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="p-3 bg-[#FFFFFF] flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => handleSelectGalleryImage(asset.id)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                              isCurrent
                                ? 'bg-[#164BFF] text-[#FFFFFF]'
                                : 'bg-[#F3F4F6] text-[#111111] hover:bg-[#E5E7EB]'
                            }`}
                          >
                            {isCurrent ? 'Selected' : 'Use Image'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteGalleryImage(asset.id)}
                            className="px-2 py-1 rounded-lg text-[11px] font-semibold text-[#DC2626] hover:bg-[#FEF2F2] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 3: DEPARTMENT MANAGEMENT (CRUD + REORDER + ICONS)               */}
      {/* =================================================================== */}
      {activeTab === 'departments' && (
        <div className="rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[#050814]">
                Specialized Departments Management
              </h3>
              <p className="text-xs text-[#6B7280]">
                Add, edit, delete, reorder, hide/show department labels, icons, and descriptions shown below the showcase image.
              </p>
            </div>
            <button
              type="button"
              data-testid="about-cms-add-dept-btn"
              onClick={addDepartment}
              className="px-3.5 py-2 rounded-xl bg-[#164BFF] hover:bg-[#0E35C4] text-[#FFFFFF] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer self-start"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Department</span>
            </button>
          </div>

          <div className="space-y-3">
            {draft.departments.map((dept, idx) => (
              <div
                key={dept.id}
                className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-[#050814] text-[#B7FF00] font-mono text-[11px] font-bold">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span className="text-xs font-bold text-[#111111]">
                      {dept.name}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveDepartment(dept.id, 'up')}
                      aria-label="Move department up"
                      className="p-1.5 rounded-lg border border-[#D1D5DB] bg-[#FFFFFF] hover:bg-[#F3F4F6] disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === draft.departments.length - 1}
                      onClick={() => moveDepartment(dept.id, 'down')}
                      aria-label="Move department down"
                      className="p-1.5 rounded-lg border border-[#D1D5DB] bg-[#FFFFFF] hover:bg-[#F3F4F6] disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateDepartment(dept.id, { is_visible: !dept.is_visible })
                      }
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                        dept.is_visible
                          ? 'bg-[#ECFDF3] text-[#0E7A38] border-[#ABEFC6]'
                          : 'bg-[#F3F4F6] text-[#6B7280] border-[#D1D5DB]'
                      }`}
                    >
                      {dept.is_visible ? 'Visible' : 'Hidden'}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteDepartment(dept.id)}
                      className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#4B5563] mb-1">
                      Department Label
                    </label>
                    <input
                      type="text"
                      value={dept.name}
                      onChange={(e) =>
                        updateDepartment(dept.id, { name: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-[#D1D5DB] bg-[#FFFFFF] text-xs text-[#111111]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#4B5563] mb-1">
                      Icon
                    </label>
                    <select
                      value={dept.icon}
                      onChange={(e) =>
                        updateDepartment(dept.id, {
                          icon: e.target.value as AboutIconKey,
                        })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-[#D1D5DB] bg-[#FFFFFF] text-xs text-[#111111]"
                    >
                      {ABOUT_ICON_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#4B5563] mb-1">
                      Description
                    </label>
                    <input
                      type="text"
                      value={dept.description}
                      onChange={(e) =>
                        updateDepartment(dept.id, { description: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-[#D1D5DB] bg-[#FFFFFF] text-xs text-[#111111]"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 4: CAPABILITIES & TECHNOLOGY CHIPS MANAGEMENT                   */}
      {/* =================================================================== */}
      {activeTab === 'capabilities' && (
        <div className="space-y-6">
          {/* Global Verified Technology Stack Chips */}
          <div className="rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-5 sm:p-6 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-[#050814]">
                Agency Technology Chips (Core Stack)
              </h3>
              <p className="text-xs text-[#6B7280]">
                Only include technologies actively used or supported by NITROX Technology.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {draft.technologies.map((tech) => (
                <span
                  key={tech}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F5F7FF] border border-[#C7D7FE] text-xs font-mono font-semibold text-[#050814]"
                >
                  <TechnologyIcon name={tech} size={13} />
                  <span>{tech}</span>
                  <button
                    type="button"
                    onClick={() => removeGlobalTechnology(tech)}
                    aria-label={`Remove ${tech}`}
                    className="text-[#6B7280] hover:text-[#DC2626] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={newTechInput}
                onChange={(e) => setNewTechInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addGlobalTechnology();
                  }
                }}
                placeholder="Add verified technology (e.g. Docker, Tailwind CSS)"
                className="w-full sm:w-72 px-3 py-2 rounded-lg border border-[#D1D5DB] text-xs text-[#111111]"
              />
              <button
                type="button"
                onClick={addGlobalTechnology}
                className="px-3.5 py-2 rounded-lg bg-[#111111] text-[#FFFFFF] text-xs font-semibold cursor-pointer"
              >
                Add Tech Chip
              </button>
              <button
                type="button"
                onClick={() =>
                  setDraft((prev) => ({
                    ...prev,
                    technologies: [...VERIFIED_AGENCY_TECHNOLOGIES],
                  }))
                }
                className="px-3 py-2 rounded-lg border border-[#D1D5DB] text-xs font-semibold text-[#4B5563] hover:text-[#111111] cursor-pointer"
              >
                Reset 9 Official Techs
              </button>
            </div>
          </div>

          {/* Capability Rows CRUD */}
          <div className="rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[#050814]">
                  Capability Rows ({draft.capabilities.length})
                </h3>
                <p className="text-xs text-[#6B7280]">
                  Add, edit, delete, reorder capability rows and assign technology chips to each row.
                </p>
              </div>
              <button
                type="button"
                data-testid="about-cms-add-cap-btn"
                onClick={addCapability}
                className="px-3.5 py-2 rounded-xl bg-[#164BFF] hover:bg-[#0E35C4] text-[#FFFFFF] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer self-start"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Capability</span>
              </button>
            </div>

            <div className="space-y-4">
              {draft.capabilities.map((cap, idx) => (
                <div
                  key={cap.id}
                  className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-4 space-y-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-[#164BFF] text-[#FFFFFF] font-mono text-[11px] font-bold">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="text-xs font-bold text-[#111111]">
                        {cap.title}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveCapability(cap.id, 'up')}
                        aria-label="Move capability up"
                        className="p-1.5 rounded-lg border border-[#D1D5DB] bg-[#FFFFFF] hover:bg-[#F3F4F6] disabled:opacity-40 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === draft.capabilities.length - 1}
                        onClick={() => moveCapability(cap.id, 'down')}
                        aria-label="Move capability down"
                        className="p-1.5 rounded-lg border border-[#D1D5DB] bg-[#FFFFFF] hover:bg-[#F3F4F6] disabled:opacity-40 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateCapability(cap.id, { is_visible: !cap.is_visible })
                        }
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                          cap.is_visible
                            ? 'bg-[#ECFDF3] text-[#0E7A38] border-[#ABEFC6]'
                            : 'bg-[#F3F4F6] text-[#6B7280] border-[#D1D5DB]'
                        }`}
                      >
                        {cap.is_visible ? 'Visible' : 'Hidden'}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteCapability(cap.id)}
                        className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#4B5563] mb-1">
                        Capability Title
                      </label>
                      <input
                        type="text"
                        value={cap.title}
                        onChange={(e) =>
                          updateCapability(cap.id, { title: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-[#D1D5DB] bg-[#FFFFFF] text-xs text-[#111111]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#4B5563] mb-1">
                        Icon
                      </label>
                      <select
                        value={cap.icon}
                        onChange={(e) =>
                          updateCapability(cap.id, {
                            icon: e.target.value as AboutIconKey,
                          })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-[#D1D5DB] bg-[#FFFFFF] text-xs text-[#111111]"
                      >
                        {ABOUT_ICON_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#4B5563] mb-1">
                        Description
                      </label>
                      <input
                        type="text"
                        value={cap.description}
                        onChange={(e) =>
                          updateCapability(cap.id, { description: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-[#D1D5DB] bg-[#FFFFFF] text-xs text-[#111111]"
                      />
                    </div>
                  </div>

                  <div>
                    <span className="block text-[11px] font-semibold text-[#4B5563] mb-1.5">
                      Assigned Technology Chips
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {draft.technologies.map((tech) => {
                        const active = cap.technologies.includes(tech);
                        return (
                          <button
                            key={`${cap.id}-${tech}`}
                            type="button"
                            onClick={() => toggleCapabilityTech(cap.id, tech)}
                            className={`px-2.5 py-1 rounded-md text-[11px] font-mono border transition-colors cursor-pointer ${
                              active
                                ? 'bg-[#164BFF] text-[#FFFFFF] border-[#164BFF] font-semibold'
                                : 'bg-[#FFFFFF] text-[#4B5563] border-[#D1D5DB] hover:border-[#164BFF]'
                            }`}
                          >
                            {tech}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 5: ELEMENT VISIBILITY & SAVE/RESTORE REVISION SNAPSHOTS         */}
      {/* =================================================================== */}
      {activeTab === 'visibility_history' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Individual Element Visibility */}
          <div className="rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-5 sm:p-6 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-[#050814]">
                Individual Element Visibility
              </h3>
              <p className="text-xs text-[#6B7280]">
                Hide or show any block inside the About Agency section independently.
              </p>
            </div>
            <div className="space-y-2.5">
              {(
                [
                  { key: 'show_header', label: 'Section Header & Introduction' },
                  { key: 'show_pillars_strip', label: 'Animated Pillars (Engineering • Design • Digital Growth.)' },
                  { key: 'show_mission_vision', label: 'Mission & Vision Cards' },
                  { key: 'show_showcase_image', label: 'Agency Showcase Image Panel' },
                  { key: 'show_departments', label: 'Four Specialized Department Labels' },
                  { key: 'show_capabilities', label: 'Four Capability Rows' },
                  { key: 'show_tech_chips', label: 'Core Technology Stack Chips' },
                  { key: 'show_closing_cta', label: 'Closing Contact CTA Strip' },
                ] as const
              ).map((item) => (
                <label
                  key={item.key}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl border border-[#E5E7EB] hover:bg-[#F9FAFB] cursor-pointer"
                >
                  <span className="text-xs font-semibold text-[#111111]">
                    {item.label}
                  </span>
                  <input
                    type="checkbox"
                    checked={draft.visibility[item.key]}
                    onChange={() => toggleVisibility(item.key)}
                    className="w-4 h-4 accent-[#164BFF]"
                  />
                </label>
              ))}
            </div>
          </div>

          {/* Save & Restore Snapshots */}
          <div className="rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[#050814]">
                  Save &amp; Restore Content Safely
                </h3>
                <p className="text-xs text-[#6B7280]">
                  Create named checkpoints or roll back to any previously saved revision.
                </p>
              </div>
              <button
                type="button"
                onClick={resetToVerifiedDefaults}
                className="px-3 py-1.5 rounded-lg border border-[#D1D5DB] text-xs font-semibold text-[#4B5563] hover:text-[#111111] inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Load Defaults</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={snapshotLabel}
                onChange={(e) => setSnapshotLabel(e.target.value)}
                placeholder="Snapshot name (e.g. Q4 Corporate Copy)"
                className="flex-1 px-3 py-2 rounded-xl border border-[#D1D5DB] text-xs text-[#111111]"
              />
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  const label = snapshotLabel.trim() || `Manual Backup ${new Date().toLocaleTimeString()}`;
                  setSnapshotLabel('');
                  void handleSaveDraft(label);
                }}
                className="px-3.5 py-2 rounded-xl bg-[#111111] text-[#FFFFFF] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <History className="w-3.5 h-3.5" />
                <span>Save Snapshot</span>
              </button>
            </div>

            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {doc.revision_history.length === 0 ? (
                <p className="text-xs text-[#6B7280] py-4 text-center border border-dashed border-[#D1D5DB] rounded-xl">
                  No saved snapshots yet. Publishing or saving a named snapshot creates a restore point automatically.
                </p>
              ) : (
                doc.revision_history.map((rev) => (
                  <div
                    key={rev.id}
                    className="p-3 rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#111111] truncate">
                        {rev.label}
                      </p>
                      <p className="text-[11px] font-mono text-[#6B7280]">
                        {new Date(rev.saved_at).toLocaleString()}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => restoreSnapshotToDraft(rev.id)}
                      className="px-3 py-1.5 rounded-lg bg-[#EEF4FF] hover:bg-[#164BFF] text-[#164BFF] hover:text-[#FFFFFF] text-xs font-semibold transition-colors cursor-pointer shrink-0"
                    >
                      Restore to Draft
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
