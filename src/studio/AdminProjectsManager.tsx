import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Film,
  FolderKanban,
  Image as ImageIcon,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useSite } from '../context/SiteContext';
import {
  SectionPendingPlaceholder,
  SkeletonBlock,
} from '../components/NitroxSkeletons';
import { useDelayedSkeleton } from '../hooks/useDelayedSkeleton';
import type {
  CustomizationRequestStatus,
  Project,
  ProjectAttachment,
  ProjectAttachmentType,
  ProjectCategory,
  ProjectCustomizationRequest,
  ProjectStatus,
} from '../types/database';
import {
  convertCustomizationRequestToOrder,
  deleteAdminProject,
  deleteAdminProjectCategory,
  duplicateAdminProject,
  fetchAllCustomizationRequests,
  getSignedCustomizationAttachmentUrl,
  removeProjectStorageAsset,
  saveAdminProject,
  saveAdminProjectCategory,
  updateCustomizationRequestAdmin,
  uploadProjectMediaAsset,
} from '../lib/projectShowcaseService';
import {
  CUSTOMIZATION_STATUS_LABELS,
  PROJECT_STATUS_META,
  resolveProjectCategoryLabel,
  slugifyProjectIdentifier,
  STANDARD_PROJECT_CATEGORIES,
} from '../utils/projectShowcase';
import { sanitizeImageSrc } from '../utils/svgSanitizer';
import { triggerVerifiedDownload } from '../utils/downloadHelper';
import { GenericCrudManager } from './StudioManagers';
import { CRUD_MODULES } from './moduleConfigs';

type AdminProjectsTab = 'projects' | 'categories' | 'customizations' | 'case_studies';

interface AdminProjectsManagerProps {
  onChanged: () => Promise<void>;
}

function parseCommaList(raw: string): string[] {
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function parseLineList(raw: string): string[] {
  return raw
    .split('\n')
    .map((item) => item.trim())
    .filter(Boolean);
}

function formatCommaList(arr?: string[] | null): string {
  return Array.isArray(arr) ? arr.join(', ') : '';
}

function formatLineList(arr?: string[] | null): string {
  return Array.isArray(arr) ? arr.join('\n') : '';
}

function inferAttachmentType(fileName: string): ProjectAttachmentType {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.apk')) return 'apk';
  if (lower.endsWith('.zip') || lower.endsWith('.rar')) return 'zip';
  if (lower.endsWith('.pdf')) return 'pdf';
  if (lower.endsWith('.doc') || lower.endsWith('.docx')) return 'document';
  if (lower.endsWith('.png') || lower.endsWith('.jpg') || lower.endsWith('.webp')) return 'image';
  return 'other';
}

interface ProjectDraftState {
  id: string | null;
  name: string;
  slug: string;
  category_name: string;
  category_id: string | null;
  tagline: string;
  summary: string;
  description: string;
  objectives: string;
  completion_date: string;
  release_year: string;
  client_region: string;
  development_process: string;
  problem_statement: string;
  solution_architecture: string;
  status: ProjectStatus;
  display_order: number;
  is_featured: boolean;
  is_published: boolean;
  is_hidden: boolean;
  tech_stack_text: string;
  frontend_text: string;
  backend_text: string;
  database_text: string;
  frameworks_text: string;
  tools_text: string;
  skills_text: string;
  features_text: string;
  integrations_text: string;
  responsive_support: string;
  security_features_text: string;
  project_results_text: string;
  performance_notes: string;
  live_url: string;
  demo_url: string;
  github_url: string;
  youtube_url: string;
  cover_image: string;
  video_url: string;
  video_poster_url: string;
  gallery_images: string[];
  design_previews: string[];
  attachments: ProjectAttachment[];
}

function createEmptyProjectDraft(nextOrder: number): ProjectDraftState {
  return {
    id: null,
    name: '',
    slug: '',
    category_name: 'Web Development',
    category_id: null,
    tagline: '',
    summary: '',
    description: '',
    objectives: '',
    completion_date: '',
    release_year: String(new Date().getFullYear()),
    client_region: '',
    development_process: '',
    problem_statement: '',
    solution_architecture: '',
    status: 'completed',
    display_order: nextOrder,
    is_featured: true,
    is_published: true,
    is_hidden: false,
    tech_stack_text: '',
    frontend_text: '',
    backend_text: '',
    database_text: '',
    frameworks_text: '',
    tools_text: '',
    skills_text: '',
    features_text: '',
    integrations_text: '',
    responsive_support: '',
    security_features_text: '',
    project_results_text: '',
    performance_notes: '',
    live_url: '',
    demo_url: '',
    github_url: '',
    youtube_url: '',
    cover_image: '',
    video_url: '',
    video_poster_url: '',
    gallery_images: [],
    design_previews: [],
    attachments: [],
  };
}

function projectToDraft(project: Project, categories: ProjectCategory[]): ProjectDraftState {
  return {
    id: project.id,
    name: project.name || '',
    slug: project.slug || '',
    category_name: resolveProjectCategoryLabel(project, categories),
    category_id: project.category_id || null,
    tagline: project.tagline || '',
    summary: project.summary || '',
    description: project.description || '',
    objectives: project.objectives || '',
    completion_date: project.completion_date || '',
    release_year: project.release_year || '',
    client_region: project.client_region || '',
    development_process: project.development_process || '',
    problem_statement: project.problem_statement || '',
    solution_architecture: project.solution_architecture || '',
    status: project.status || 'completed',
    display_order: project.display_order || 1,
    is_featured: project.is_featured !== false,
    is_published: project.publish_status !== 'draft' && project.is_published !== false,
    is_hidden: Boolean(project.is_hidden),
    tech_stack_text: formatCommaList(project.tech_stack),
    frontend_text: formatCommaList(project.frontend_technologies),
    backend_text: formatCommaList(project.backend_technologies),
    database_text: formatCommaList(project.database_technologies),
    frameworks_text: formatCommaList(project.frameworks_libraries),
    tools_text: formatCommaList(project.tools_software),
    skills_text: formatCommaList(project.development_skills),
    features_text: formatLineList(project.features),
    integrations_text: formatCommaList(project.integrations),
    responsive_support: project.responsive_support || '',
    security_features_text: formatLineList(project.security_features),
    project_results_text: formatLineList(
      project.project_results?.length ? project.project_results : project.key_outcomes
    ),
    performance_notes: project.performance_notes || '',
    live_url: project.live_url || '',
    demo_url: project.demo_url || '',
    github_url: project.github_url || '',
    youtube_url: project.youtube_url || '',
    cover_image: project.cover_image || '',
    video_url: project.video_url || '',
    video_poster_url: project.video_poster_url || '',
    gallery_images: Array.isArray(project.gallery_images) ? [...project.gallery_images] : [],
    design_previews: Array.isArray(project.design_previews) ? [...project.design_previews] : [],
    attachments: Array.isArray(project.attachments) ? [...project.attachments] : [],
  };
}

export function AdminProjectsManager({ onChanged }: AdminProjectsManagerProps) {
  const { projects, projectCategories } = useSite();
  const [activeTab, setActiveTab] = useState<AdminProjectsTab>('projects');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Projects list state
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [editingDraft, setEditingDraft] = useState<ProjectDraftState | null>(null);
  const [savingProject, setSavingProject] = useState(false);
  const [uploadingSlot, setUploadingSlot] = useState<string | null>(null);
  const [confirmDeleteProjectId, setConfirmDeleteProjectId] = useState<string | null>(null);
  const [manualGalleryUrl, setManualGalleryUrl] = useState('');
  const [manualDesignUrl, setManualDesignUrl] = useState('');
  const initialProjectMediaUrlsRef = useRef<string[]>([]);
  const sessionUploadedUrlsRef = useRef<string[]>([]);

  const collectProjectMediaUrls = useCallback(
    (source: {
      cover_image?: string | null;
      video_url?: string | null;
      video_poster_url?: string | null;
      gallery_images?: string[] | null;
      design_previews?: string[] | null;
      attachments?: Array<{ file_url?: string | null; url?: string | null }> | null;
    }): string[] => {
      const urls: string[] = [];
      if (source.cover_image) urls.push(String(source.cover_image).trim());
      if (source.video_url) urls.push(String(source.video_url).trim());
      if (source.video_poster_url) urls.push(String(source.video_poster_url).trim());
      if (Array.isArray(source.gallery_images)) {
        for (const u of source.gallery_images) {
          if (u) urls.push(String(u).trim());
        }
      }
      if (Array.isArray(source.design_previews)) {
        for (const u of source.design_previews) {
          if (u) urls.push(String(u).trim());
        }
      }
      if (Array.isArray(source.attachments)) {
        for (const att of source.attachments) {
          const u = (att.file_url || att.url || '').trim();
          if (u) urls.push(u);
        }
      }
      return Array.from(new Set(urls.filter(Boolean)));
    },
    []
  );

  const openProjectDraft = useCallback(
    (draft: ProjectDraftState) => {
      initialProjectMediaUrlsRef.current = collectProjectMediaUrls(draft);
      sessionUploadedUrlsRef.current = [];
      setEditingDraft(draft);
    },
    [collectProjectMediaUrls]
  );

  const handleDiscardProjectDraft = useCallback(() => {
    const initialSet = new Set(initialProjectMediaUrlsRef.current);
    for (const orphanUrl of sessionUploadedUrlsRef.current) {
      if (!initialSet.has(orphanUrl)) {
        void removeProjectStorageAsset(orphanUrl);
      }
    }
    sessionUploadedUrlsRef.current = [];
    initialProjectMediaUrlsRef.current = [];
    setEditingDraft(null);
  }, []);

  // Categories state
  const [editingCategory, setEditingCategory] = useState<{
    id: string | null;
    name: string;
    slug: string;
    description: string;
    technologies_text: string;
    display_order: number;
    is_published: boolean;
  } | null>(null);
  const [savingCategory, setSavingCategory] = useState(false);
  const [confirmDeleteCategoryId, setConfirmDeleteCategoryId] = useState<string | null>(null);

  // Customization requests state
  const [requests, setRequests] = useState<ProjectCustomizationRequest[]>([]);
  const [requestsSource, setRequestsSource] = useState<
    'dedicated_table' | 'contact_enquiries_fallback'
  >('dedicated_table');
  const [loadingRequests, setLoadingRequests] = useState(false);
  const [requestStatusFilter, setRequestStatusFilter] = useState<string>('all');
  const [requestSearch, setRequestSearch] = useState('');
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);
  const [reqEditStatus, setReqEditStatus] = useState<CustomizationRequestStatus>('pending');
  const [reqEditQuote, setReqEditQuote] = useState('');
  const [reqEditQuoteNotes, setReqEditQuoteNotes] = useState('');
  const [reqEditResponse, setReqEditResponse] = useState('');
  const [reqEditInternal, setReqEditInternal] = useState('');
  const [savingRequest, setSavingRequest] = useState(false);
  const [convertingOrder, setConvertingOrder] = useState(false);
  const [downloadingRefPath, setDownloadingRefPath] = useState<string | null>(null);

  const sortedProjects = useMemo(
    () => [...projects].sort((a, b) => (a.display_order || 0) - (b.display_order || 0)),
    [projects]
  );

  const sortedCategories = useMemo(
    () => [...projectCategories].sort((a, b) => (a.display_order || 0) - (b.display_order || 0)),
    [projectCategories]
  );

  const allCategoryChoices = useMemo(() => {
    const set = new Set<string>();
    for (const c of sortedCategories) set.add(c.name);
    for (const c of STANDARD_PROJECT_CATEGORIES) set.add(c.name);
    return Array.from(set);
  }, [sortedCategories]);

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sortedProjects.filter((p) => {
      const cat = resolveProjectCategoryLabel(p, sortedCategories);
      if (categoryFilter !== 'All' && cat.toLowerCase() !== categoryFilter.toLowerCase()) {
        return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q) ||
        cat.toLowerCase().includes(q) ||
        (p.summary || '').toLowerCase().includes(q)
      );
    });
  }, [sortedProjects, sortedCategories, categoryFilter, searchQuery]);

  const showRequestsSkeleton = useDelayedSkeleton(loadingRequests, 160);

  const loadCustomizationRequests = useCallback(async () => {
    setLoadingRequests(true);
    const res = await fetchAllCustomizationRequests();
    setRequests(res.requests);
    setRequestsSource(res.source);
    if (res.error && res.requests.length === 0) {
      setFeedback({ type: 'err', text: res.error });
    }
    setLoadingRequests(false);
  }, []);

  useEffect(() => {
    if (activeTab === 'customizations') {
      void loadCustomizationRequests();
    }
  }, [activeTab, loadCustomizationRequests]);

  const selectedRequest = useMemo(
    () => requests.find((r) => r.id === selectedRequestId) || null,
    [requests, selectedRequestId]
  );

  useEffect(() => {
    if (!selectedRequest) return;
    setReqEditStatus(selectedRequest.status);
    setReqEditQuote(selectedRequest.quotation_amount || '');
    setReqEditQuoteNotes(selectedRequest.quotation_notes || '');
    setReqEditResponse(selectedRequest.admin_response || '');
    setReqEditInternal(selectedRequest.admin_internal_notes || '');
  }, [selectedRequest]);

  const filteredRequests = useMemo(() => {
    const q = requestSearch.trim().toLowerCase();
    return requests.filter((r) => {
      if (requestStatusFilter !== 'all' && r.status !== requestStatusFilter) return false;
      if (!q) return true;
      return (
        r.request_code.toLowerCase().includes(q) ||
        r.project_name.toLowerCase().includes(q) ||
        r.client_name.toLowerCase().includes(q) ||
        r.client_email.toLowerCase().includes(q)
      );
    });
  }, [requests, requestStatusFilter, requestSearch]);

  /* ---------------- PROJECT CRUD HANDLERS ---------------- */

  const handleSaveProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDraft) return;
    setFeedback(null);
    setSavingProject(true);

    const matchedCategory = sortedCategories.find(
      (c) => c.name.toLowerCase() === editingDraft.category_name.toLowerCase()
    );

    const frontend = parseCommaList(editingDraft.frontend_text);
    const backend = parseCommaList(editingDraft.backend_text);
    const databases = parseCommaList(editingDraft.database_text);
    const frameworks = parseCommaList(editingDraft.frameworks_text);
    const tools = parseCommaList(editingDraft.tools_text);
    const skills = parseCommaList(editingDraft.skills_text);
    const explicitStack = parseCommaList(editingDraft.tech_stack_text);
    const combinedStack =
      explicitStack.length > 0
        ? explicitStack
        : Array.from(new Set([...frontend, ...backend, ...databases, ...frameworks, ...tools])).slice(
            0,
            16
          );
    const results = parseLineList(editingDraft.project_results_text);

    const payload: Partial<Project> = {
      name: editingDraft.name.trim(),
      slug: editingDraft.slug.trim() || slugifyProjectIdentifier(editingDraft.name),
      category_name: editingDraft.category_name.trim() || 'Web Development',
      category_id: matchedCategory?.id || editingDraft.category_id || null,
      tagline: editingDraft.tagline.trim() || editingDraft.summary.trim().slice(0, 120),
      summary: editingDraft.summary.trim(),
      description: editingDraft.description.trim() || null,
      objectives: editingDraft.objectives.trim() || null,
      completion_date: editingDraft.completion_date.trim() || null,
      release_year: editingDraft.release_year.trim() || null,
      client_region: editingDraft.client_region.trim() || null,
      development_process: editingDraft.development_process.trim() || null,
      problem_statement: editingDraft.problem_statement.trim() || null,
      solution_architecture: editingDraft.solution_architecture.trim() || null,
      status: editingDraft.status,
      display_order: Number(editingDraft.display_order) || 1,
      is_featured: editingDraft.is_featured,
      is_published: editingDraft.is_published,
      publish_status: editingDraft.is_published ? 'published' : 'draft',
      is_hidden: editingDraft.is_hidden,
      tech_stack: combinedStack,
      frontend_technologies: frontend,
      backend_technologies: backend,
      database_technologies: databases,
      frameworks_libraries: frameworks,
      tools_software: tools,
      development_skills: skills,
      features: parseLineList(editingDraft.features_text),
      integrations: parseCommaList(editingDraft.integrations_text),
      responsive_support: editingDraft.responsive_support.trim() || null,
      security_features: parseLineList(editingDraft.security_features_text),
      project_results: results,
      key_outcomes: results,
      performance_notes: editingDraft.performance_notes.trim() || null,
      live_url: editingDraft.live_url.trim() || null,
      demo_url: editingDraft.demo_url.trim() || null,
      github_url: editingDraft.github_url.trim() || null,
      youtube_url: editingDraft.youtube_url.trim() || null,
      cover_image: editingDraft.cover_image.trim() || null,
      video_url: editingDraft.video_url.trim() || null,
      video_poster_url: editingDraft.video_poster_url.trim() || null,
      gallery_images: editingDraft.gallery_images,
      design_previews: editingDraft.design_previews,
      attachments: editingDraft.attachments,
    };

    const res = await saveAdminProject(payload, editingDraft.id);
    setSavingProject(false);
    if (!res.success) {
      const initialSet = new Set(initialProjectMediaUrlsRef.current);
      for (const orphanUrl of sessionUploadedUrlsRef.current) {
        if (!initialSet.has(orphanUrl)) {
          void removeProjectStorageAsset(orphanUrl);
        }
      }
      sessionUploadedUrlsRef.current = [];
      setFeedback({ type: 'err', text: res.error || 'Could not save project.' });
      return;
    }

    const finalUrlSet = new Set(collectProjectMediaUrls(payload));
    const initialSet = new Set(initialProjectMediaUrlsRef.current);
    const currentId = editingDraft.id;
    const isReferencedByOtherProject = (url: string) =>
      projects.some(
        (p) => p.id !== currentId && collectProjectMediaUrls(p).includes(url)
      );

    for (const oldUrl of initialProjectMediaUrlsRef.current) {
      if (!finalUrlSet.has(oldUrl) && !isReferencedByOtherProject(oldUrl)) {
        void removeProjectStorageAsset(oldUrl);
      }
    }
    for (const uploadedUrl of sessionUploadedUrlsRef.current) {
      if (!finalUrlSet.has(uploadedUrl) && !initialSet.has(uploadedUrl) && !isReferencedByOtherProject(uploadedUrl)) {
        void removeProjectStorageAsset(uploadedUrl);
      }
    }
    initialProjectMediaUrlsRef.current = [];
    sessionUploadedUrlsRef.current = [];

    setFeedback({
      type: 'ok',
      text: editingDraft.id
        ? `Saved changes to "${payload.name}".`
        : `Created project "${payload.name}".`,
    });
    setEditingDraft(null);
    await onChanged();
  };

  const handleToggleProjectPublish = async (project: Project) => {
    setFeedback(null);
    const nextPublished = !(project.publish_status !== 'draft' && project.is_published !== false);
    const res = await saveAdminProject(
      {
        ...project,
        is_published: nextPublished,
        publish_status: nextPublished ? 'published' : 'draft',
      },
      project.id
    );
    if (!res.success) {
      setFeedback({ type: 'err', text: res.error || 'Failed to update publish status.' });
      return;
    }
    setFeedback({
      type: 'ok',
      text: `"${project.name}" is now ${nextPublished ? 'Published' : 'Saved as Draft'}.`,
    });
    await onChanged();
  };

  const handleToggleProjectHidden = async (project: Project) => {
    setFeedback(null);
    const nextHidden = !project.is_hidden;
    const res = await saveAdminProject(
      {
        ...project,
        is_hidden: nextHidden,
      },
      project.id
    );
    if (!res.success) {
      setFeedback({ type: 'err', text: res.error || 'Failed to update visibility.' });
      return;
    }
    setFeedback({
      type: 'ok',
      text: `"${project.name}" is now ${nextHidden ? 'Hidden from public showcase' : 'Visible'}.`,
    });
    await onChanged();
  };

  const handleDuplicateProject = async (project: Project) => {
    setFeedback(null);
    const nextOrder =
      sortedProjects.reduce((max, p) => Math.max(max, p.display_order || 0), 0) + 1;
    const res = await duplicateAdminProject(project, nextOrder);
    if (!res.success) {
      setFeedback({ type: 'err', text: res.error || 'Could not duplicate project.' });
      return;
    }
    setFeedback({ type: 'ok', text: `Duplicated "${project.name}" as a new Draft.` });
    await onChanged();
  };

  const handleDeleteProject = async (project: Project) => {
    setFeedback(null);
    const res = await deleteAdminProject(project.id);
    setConfirmDeleteProjectId(null);
    if (!res.success) {
      setFeedback({ type: 'err', text: res.error || 'Could not delete project.' });
      return;
    }
    if (project.cover_image) void removeProjectStorageAsset(project.cover_image);
    if (project.video_url) void removeProjectStorageAsset(project.video_url);
    if (project.video_poster_url) void removeProjectStorageAsset(project.video_poster_url);
    if (Array.isArray(project.gallery_images)) {
      project.gallery_images.forEach((img) => {
        if (img) void removeProjectStorageAsset(img);
      });
    }
    if (Array.isArray(project.design_previews)) {
      project.design_previews.forEach((img) => {
        if (img) void removeProjectStorageAsset(img);
      });
    }
    setFeedback({ type: 'ok', text: `Deleted project "${project.name}".` });
    await onChanged();
  };

  const handleReorderProject = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= sortedProjects.length) return;
    const current = sortedProjects[index];
    const neighbor = sortedProjects[targetIdx];
    const currentOrder = current.display_order || index + 1;
    const neighborOrder = neighbor.display_order || targetIdx + 1;

    await Promise.all([
      saveAdminProject({ ...current, display_order: neighborOrder }, current.id),
      saveAdminProject({ ...neighbor, display_order: currentOrder }, neighbor.id),
    ]);
    await onChanged();
  };

  const handleUploadAsset = async (
    files: FileList | null,
    slot: 'thumbnail' | 'video' | 'poster' | 'screenshot' | 'design' | 'deliverable'
  ) => {
    if (!files || files.length === 0 || !editingDraft) return;
    setFeedback(null);
    setUploadingSlot(slot);

    try {
      const fileArray = Array.from(files);
      for (const file of fileArray) {
        const res = await uploadProjectMediaAsset(file, slot);
        if (!res.success || !res.publicUrl) {
          setFeedback({ type: 'err', text: res.error || `Upload failed for ${file.name}.` });
          continue;
        }
        const url = res.publicUrl;
        sessionUploadedUrlsRef.current.push(url);
        setEditingDraft((prev) => {
          if (!prev) return prev;
          if (slot === 'thumbnail') return { ...prev, cover_image: url };
          if (slot === 'video') return { ...prev, video_url: url };
          if (slot === 'poster') return { ...prev, video_poster_url: url };
          if (slot === 'screenshot') {
            return { ...prev, gallery_images: [...prev.gallery_images, url] };
          }
          if (slot === 'design') {
            return { ...prev, design_previews: [...prev.design_previews, url] };
          }
          const nextAttachment: ProjectAttachment = {
            id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            label: file.name,
            file_type: inferAttachmentType(file.name),
            kind: inferAttachmentType(file.name),
            file_url: url,
            url,
            file_size: res.fileSizeLabel,
            file_size_label: res.fileSizeLabel,
          };
          return { ...prev, attachments: [...prev.attachments, nextAttachment] };
        });
      }
      setFeedback({ type: 'ok', text: 'Media uploaded to Supabase Storage. Click Save to publish.' });
    } finally {
      setUploadingSlot(null);
    }
  };

  /* ---------------- CATEGORY CRUD HANDLERS ---------------- */

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCategory) return;
    setFeedback(null);
    setSavingCategory(true);
    const res = await saveAdminProjectCategory(
      {
        name: editingCategory.name.trim(),
        slug: editingCategory.slug.trim() || slugifyProjectIdentifier(editingCategory.name),
        description: editingCategory.description.trim() || null,
        technologies: parseCommaList(editingCategory.technologies_text),
        display_order: Number(editingCategory.display_order) || 1,
        is_published: editingCategory.is_published,
      },
      editingCategory.id
    );
    setSavingCategory(false);
    if (!res.success) {
      setFeedback({ type: 'err', text: res.error || 'Could not save category.' });
      return;
    }
    setFeedback({ type: 'ok', text: `Saved category "${editingCategory.name}".` });
    setEditingCategory(null);
    await onChanged();
  };

  const handleSeedStandardCategories = async () => {
    setFeedback(null);
    const existingNames = new Set(sortedCategories.map((c) => c.name.toLowerCase()));
    const missing = STANDARD_PROJECT_CATEGORIES.filter(
      (c) => !existingNames.has(c.name.toLowerCase())
    );
    if (missing.length === 0) {
      setFeedback({ type: 'ok', text: 'All standard NITROX project categories already exist.' });
      return;
    }
    let order = sortedCategories.reduce((m, c) => Math.max(m, c.display_order || 0), 0);
    for (const cat of missing) {
      order += 1;
      await saveAdminProjectCategory(
        {
          name: cat.name,
          slug: cat.slug || slugifyProjectIdentifier(cat.name),
          description: cat.description || `${cat.name} deliverables by NITROX Technology`,
          technologies: cat.technologies || [],
          display_order: order,
          is_published: true,
        },
        null
      );
    }
    setFeedback({ type: 'ok', text: `Added ${missing.length} standard categories.` });
    await onChanged();
  };

  const handleReorderCategory = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= sortedCategories.length) return;
    const current = sortedCategories[index];
    const neighbor = sortedCategories[targetIdx];
    await Promise.all([
      saveAdminProjectCategory(
        { ...current, display_order: neighbor.display_order || targetIdx + 1 },
        current.id
      ),
      saveAdminProjectCategory(
        { ...neighbor, display_order: current.display_order || index + 1 },
        neighbor.id
      ),
    ]);
    await onChanged();
  };

  const handleDeleteCategory = async (cat: ProjectCategory) => {
    setFeedback(null);
    const res = await deleteAdminProjectCategory(cat.id);
    setConfirmDeleteCategoryId(null);
    if (!res.success) {
      setFeedback({ type: 'err', text: res.error || 'Could not delete category.' });
      return;
    }
    setFeedback({ type: 'ok', text: `Deleted category "${cat.name}".` });
    await onChanged();
  };

  /* ---------------- CUSTOMIZATION REQUEST HANDLERS ---------------- */

  const handleSaveRequestUpdate = async () => {
    if (!selectedRequest) return;
    setFeedback(null);
    setSavingRequest(true);
    const res = await updateCustomizationRequestAdmin(
      selectedRequest.id,
      {
        status: reqEditStatus,
        quotation_amount: reqEditQuote.trim() || null,
        quotation_notes: reqEditQuoteNotes.trim() || null,
        admin_response: reqEditResponse.trim() || null,
        admin_internal_notes: reqEditInternal.trim() || null,
      },
      requestsSource
    );
    setSavingRequest(false);
    if (!res.success) {
      setFeedback({ type: 'err', text: res.error || 'Could not update customization request.' });
      return;
    }
    setFeedback({
      type: 'ok',
      text: `Updated request ${selectedRequest.request_code}.`,
    });
    await loadCustomizationRequests();
  };

  const handleConvertToOrder = async () => {
    if (!selectedRequest) return;
    setFeedback(null);
    setConvertingOrder(true);
    const res = await convertCustomizationRequestToOrder(selectedRequest, requestsSource);
    setConvertingOrder(false);
    if (!res.success || !res.order) {
      setFeedback({
        type: 'err',
        text: res.error || 'Could not convert customization request into an order.',
      });
      return;
    }
    setFeedback({
      type: 'ok',
      text: `Converted ${selectedRequest.request_code} into Service Order ${res.order.order_code}.`,
    });
    await loadCustomizationRequests();
    await onChanged();
  };

  return (
    <div className="space-y-6">
      {/* Header & Top Navigation Tabs */}
      <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#164BFF] font-bold">
              NITROX PROJECT CMS
            </span>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#050814] mt-0.5">
              Project Showcase, Categories &amp; Customization Requests
            </h2>
            <p className="text-xs text-[#6B7280] mt-1">
              Manage Featured Projects, structured development stacks, media galleries, categories, and authenticated client customization inquiries.
            </p>
          </div>
          {activeTab === 'projects' && !editingDraft && (
            <button
              type="button"
              onClick={() => {
                const nextOrder =
                  sortedProjects.reduce((max, p) => Math.max(max, p.display_order || 0), 0) + 1;
                openProjectDraft(createEmptyProjectDraft(nextOrder));
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#164BFF] hover:bg-[#123FE0] text-[#FFFFFF] text-xs font-semibold transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Add New Project</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-[#E5E7EB] pt-4">
          <button
            type="button"
            onClick={() => setActiveTab('projects')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
              activeTab === 'projects'
                ? 'bg-[#050814] text-[#FFFFFF]'
                : 'bg-[#F5F5F5] text-[#4B5563] hover:text-[#050814] border border-[#E5E7EB]'
            }`}
          >
            <FolderKanban className="w-3.5 h-3.5" />
            <span>Projects ({sortedProjects.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('categories')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
              activeTab === 'categories'
                ? 'bg-[#050814] text-[#FFFFFF]'
                : 'bg-[#F5F5F5] text-[#4B5563] hover:text-[#050814] border border-[#E5E7EB]'
            }`}
          >
            <Tag className="w-3.5 h-3.5" />
            <span>Categories &amp; Tech ({sortedCategories.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('customizations')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
              activeTab === 'customizations'
                ? 'bg-[#050814] text-[#FFFFFF]'
                : 'bg-[#F5F5F5] text-[#4B5563] hover:text-[#050814] border border-[#E5E7EB]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>
              Customization Requests
              {requests.length > 0 ? ` (${requests.length})` : ''}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('case_studies')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
              activeTab === 'case_studies'
                ? 'bg-[#050814] text-[#FFFFFF]'
                : 'bg-[#F5F5F5] text-[#4B5563] hover:text-[#050814] border border-[#E5E7EB]'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Case Studies</span>
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl text-xs font-medium border ${
            feedback.type === 'ok'
              ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
              : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
          }`}
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 rounded-lg hover:bg-black/5"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* =====================================================================
          TAB 1: PROJECTS LIST & FULL EDITOR
         ===================================================================== */}
      {activeTab === 'projects' && !editingDraft && (
        <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-5 sm:p-6 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search className="w-4 h-4 text-[#9CA3AF] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search projects by title, slug, or category..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-xs text-[#111111] focus:outline-none focus:border-[#164BFF]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="px-3.5 py-2.5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-xs font-medium text-[#111111] focus:outline-none focus:border-[#164BFF]"
              >
                <option value="All">All Categories</option>
                {allCategoryChoices.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {filteredProjects.length === 0 ? (
            <div className="py-12 text-center bg-[#F9FAFB] rounded-2xl border border-[#E5E7EB]">
              <p className="text-sm font-semibold text-[#111111]">No matching projects found</p>
              <p className="text-xs text-[#6B7280] mt-1">
                Click &ldquo;Add New Project&rdquo; to publish your first showcase project.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredProjects.map((project) => {
                const globalIndex = sortedProjects.findIndex((p) => p.id === project.id);
                const catLabel = resolveProjectCategoryLabel(project, sortedCategories);
                const isPublished =
                  project.publish_status !== 'draft' && project.is_published !== false;
                const statusMeta =
                  PROJECT_STATUS_META[project.status] || PROJECT_STATUS_META.completed;
                const safeThumb = sanitizeImageSrc(project.cover_image || '');

                return (
                  <div
                    key={project.id}
                    className="p-4 rounded-2xl bg-[#F9FAFB] border border-[#E5E7EB] flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:border-[#164BFF]/40 transition-colors"
                  >
                    <div className="flex items-start gap-4 min-w-0">
                      <div className="w-24 h-16 rounded-xl bg-[#050814] border border-[#E5E7EB] overflow-hidden shrink-0 flex items-center justify-center">
                        {safeThumb ? (
                          <img
                            src={safeThumb}
                            alt={project.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <ImageIcon className="w-5 h-5 text-white/40" />
                        )}
                      </div>

                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-[#050814] text-[#FFFFFF]">
                            #{project.display_order || globalIndex + 1}
                          </span>
                          <span className="text-[11px] font-semibold text-[#164BFF]">
                            {catLabel}
                          </span>
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${
                              isPublished
                                ? 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]'
                                : 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]'
                            }`}
                          >
                            {isPublished ? 'Published' : 'Draft'}
                          </span>
                          {project.is_hidden && (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA]">
                              Hidden
                            </span>
                          )}
                          {project.is_featured && (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-[#EFF6FF] text-[#164BFF] border border-[#BFDBFE]">
                              Featured
                            </span>
                          )}
                          <span className="text-[10px] text-[#6B7280] font-mono">
                            {statusMeta.label}
                          </span>
                        </div>
                        <h3 className="font-display text-sm sm:text-base font-bold text-[#050814] truncate">
                          {project.name}
                        </h3>
                        <p className="text-xs text-[#6B7280] line-clamp-1">
                          /projects/{project.slug} ·{' '}
                          {project.tech_stack?.slice(0, 4).join(', ') || 'No stack set'}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={globalIndex <= 0}
                        onClick={() => void handleReorderProject(globalIndex, -1)}
                        className="p-2 rounded-lg bg-[#FFFFFF] border border-[#E5E7EB] text-[#374151] hover:border-[#164BFF] disabled:opacity-35"
                        title="Move Up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={globalIndex >= sortedProjects.length - 1}
                        onClick={() => void handleReorderProject(globalIndex, 1)}
                        className="p-2 rounded-lg bg-[#FFFFFF] border border-[#E5E7EB] text-[#374151] hover:border-[#164BFF] disabled:opacity-35"
                        title="Move Down"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          openProjectDraft(projectToDraft(project, sortedCategories))
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#050814] text-[#FFFFFF] text-xs font-semibold hover:bg-[#164BFF] transition-colors"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDuplicateProject(project)}
                        className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-[#FFFFFF] border border-[#E5E7EB] text-xs font-medium text-[#374151] hover:border-[#164BFF]"
                        title="Duplicate Project"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Duplicate</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleProjectPublish(project)}
                        className="px-2.5 py-2 rounded-lg bg-[#FFFFFF] border border-[#E5E7EB] text-xs font-medium text-[#374151] hover:border-[#164BFF]"
                      >
                        {isPublished ? 'Set Draft' : 'Publish'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleProjectHidden(project)}
                        className="p-2 rounded-lg bg-[#FFFFFF] border border-[#E5E7EB] text-[#374151] hover:border-[#164BFF]"
                        title={project.is_hidden ? 'Show Project' : 'Hide Project'}
                      >
                        {project.is_hidden ? (
                          <Eye className="w-3.5 h-3.5" />
                        ) : (
                          <EyeOff className="w-3.5 h-3.5" />
                        )}
                      </button>
                      {confirmDeleteProjectId === project.id ? (
                        <div className="flex items-center gap-1 bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-2 py-1">
                          <button
                            type="button"
                            onClick={() => void handleDeleteProject(project)}
                            className="text-[11px] font-bold text-[#DC2626] px-1.5 py-0.5 hover:underline"
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteProjectId(null)}
                            className="text-[11px] text-[#6B7280] px-1"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteProjectId(project.id)}
                          className="p-2 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] hover:bg-[#FEE2E2]"
                          title="Delete Project"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* FULL PROJECT EDITOR FORM */}
      {activeTab === 'projects' && editingDraft && (
        <form
          onSubmit={handleSaveProject}
          className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-5 sm:p-8 shadow-sm space-y-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] pb-4">
            <div>
              <span className="font-mono text-[10px] uppercase tracking-widest text-[#164BFF] font-bold">
                {editingDraft.id ? 'EDIT PROJECT' : 'NEW PROJECT'}
              </span>
              <h3 className="font-display text-xl font-bold text-[#050814]">
                {editingDraft.name || 'Untitled Project'}
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDiscardProjectDraft}
                className="px-4 py-2 rounded-xl bg-[#F5F5F5] border border-[#E5E7EB] text-xs font-semibold text-[#374151]"
              >
                Back to List
              </button>
              <button
                type="submit"
                disabled={savingProject}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#164BFF] hover:bg-[#123FE0] text-[#FFFFFF] text-xs font-semibold disabled:opacity-50"
              >
                {savingProject ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                <span>{savingProject ? 'Saving...' : 'Save Project'}</span>
              </button>
            </div>
          </div>

          {/* SECTION 1: CORE DETAILS & VISIBILITY */}
          <div className="space-y-4">
            <h4 className="font-display text-sm font-bold text-[#050814] uppercase tracking-wider flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#164BFF]" />
              <span>1. Core Identity &amp; Publishing</span>
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1">
                  Project Title *
                </label>
                <input
                  type="text"
                  required
                  value={editingDraft.name}
                  onChange={(e) =>
                    setEditingDraft((prev) =>
                      prev
                        ? {
                            ...prev,
                            name: e.target.value,
                            slug: prev.id ? prev.slug : slugifyProjectIdentifier(e.target.value),
                          }
                        : prev
                    )
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-xs text-[#111111]"
                  placeholder="e.g., Enterprise SaaS Analytics Platform"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1">
                  URL Slug *
                </label>
                <input
                  type="text"
                  value={editingDraft.slug}
                  onChange={(e) =>
                    setEditingDraft((prev) => (prev ? { ...prev, slug: e.target.value } : prev))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-xs font-mono text-[#111111]"
                  placeholder="enterprise-saas-analytics"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1">
                  Project Category *
                </label>
                <select
                  value={editingDraft.category_name}
                  onChange={(e) =>
                    setEditingDraft((prev) =>
                      prev ? { ...prev, category_name: e.target.value } : prev
                    )
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-xs text-[#111111]"
                >
                  {allCategoryChoices.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1">
                  Project Status
                </label>
                <select
                  value={editingDraft.status}
                  onChange={(e) =>
                    setEditingDraft((prev) =>
                      prev ? { ...prev, status: e.target.value as ProjectStatus } : prev
                    )
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-xs text-[#111111]"
                >
                  <option value="completed">Completed</option>
                  <option value="in_progress">In Progress</option>
                  <option value="live">Live / Production</option>
                  <option value="beta">Beta</option>
                  <option value="internal">Internal / R&amp;D</option>
                  <option value="archived">Archived</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1">
                  Completion Date / Release Year
                </label>
                <input
                  type="text"
                  value={editingDraft.completion_date}
                  onChange={(e) =>
                    setEditingDraft((prev) =>
                      prev ? { ...prev, completion_date: e.target.value } : prev
                    )
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-xs text-[#111111]"
                  placeholder="e.g., March 2026 or Q1 2026"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1">
                  Display Order
                </label>
                <input
                  type="number"
                  min={1}
                  value={editingDraft.display_order}
                  onChange={(e) =>
                    setEditingDraft((prev) =>
                      prev ? { ...prev, display_order: Number(e.target.value) || 1 } : prev
                    )
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-xs text-[#111111]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-6 pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#111111] cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingDraft.is_published}
                  onChange={(e) =>
                    setEditingDraft((prev) =>
                      prev ? { ...prev, is_published: e.target.checked } : prev
                    )
                  }
                  className="w-4 h-4 rounded accent-[#164BFF]"
                />
                <span>Published (unchecked = Save as Draft)</span>
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#111111] cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingDraft.is_featured}
                  onChange={(e) =>
                    setEditingDraft((prev) =>
                      prev ? { ...prev, is_featured: e.target.checked } : prev
                    )
                  }
                  className="w-4 h-4 rounded accent-[#164BFF]"
                />
                <span>Featured on Homepage</span>
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#111111] cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingDraft.is_hidden}
                  onChange={(e) =>
                    setEditingDraft((prev) =>
                      prev ? { ...prev, is_hidden: e.target.checked } : prev
                    )
                  }
                  className="w-4 h-4 rounded accent-[#DC2626]"
                />
                <span>Hide from Public Showcase</span>
              </label>
            </div>
          </div>

          {/* SECTION 2: OVERVIEW & DESCRIPTION */}
          <div className="space-y-4 border-t border-[#E5E7EB] pt-6">
            <h4 className="font-display text-sm font-bold text-[#050814] uppercase tracking-wider">
              2. Project Overview &amp; Development Process
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1">
                  Short Summary (Shown on Project Cards) *
                </label>
                <textarea
                  rows={3}
                  required
                  value={editingDraft.summary}
                  onChange={(e) =>
                    setEditingDraft((prev) => (prev ? { ...prev, summary: e.target.value } : prev))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-xs text-[#111111]"
                  placeholder="Concise 1-2 sentence overview of what this project delivers."
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1">
                  Full Project Description
                </label>
                <textarea
                  rows={3}
                  value={editingDraft.description}
                  onChange={(e) =>
                    setEditingDraft((prev) =>
                      prev ? { ...prev, description: e.target.value } : prev
                    )
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-xs text-[#111111]"
                  placeholder="Detailed background, architecture narrative, and project scope."
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1">
                  Project Objectives
                </label>
                <textarea
                  rows={3}
                  value={editingDraft.objectives}
                  onChange={(e) =>
                    setEditingDraft((prev) =>
                      prev ? { ...prev, objectives: e.target.value } : prev
                    )
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-xs text-[#111111]"
                  placeholder="Primary business and engineering goals achieved by this project."
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1">
                  Development Process
                </label>
                <textarea
                  rows={3}
                  value={editingDraft.development_process}
                  onChange={(e) =>
                    setEditingDraft((prev) =>
                      prev ? { ...prev, development_process: e.target.value } : prev
                    )
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-xs text-[#111111]"
                  placeholder="How NITROX designed, engineered, tested, and deployed this system."
                />
              </div>
            </div>
          </div>

          {/* SECTION 3: DEVELOPMENT INFORMATION (STRUCTURED STACK) */}
          <div className="space-y-4 border-t border-[#E5E7EB] pt-6">
            <h4 className="font-display text-sm font-bold text-[#050814] uppercase tracking-wider">
              3. Development Information (Comma-Separated Technologies &amp; Skills)
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1">
                  Frontend Technologies
                </label>
                <input
                  type="text"
                  value={editingDraft.frontend_text}
                  onChange={(e) =>
                    setEditingDraft((prev) =>
                      prev ? { ...prev, frontend_text: e.target.value } : prev
                    )
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-xs text-[#111111]"
                  placeholder="React, TypeScript, Tailwind CSS"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1">
                  Backend Technologies
                </label>
                <input
                  type="text"
                  value={editingDraft.backend_text}
                  onChange={(e) =>
                    setEditingDraft((prev) =>
                      prev ? { ...prev, backend_text: e.target.value } : prev
                    )
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-xs text-[#111111]"
                  placeholder="Node.js, Express, Edge Functions"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1">
                  Database(s) Used
                </label>
                <input
                  type="text"
                  value={editingDraft.database_text}
                  onChange={(e) =>
                    setEditingDraft((prev) =>
                      prev ? { ...prev, database_text: e.target.value } : prev
                    )
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-xs text-[#111111]"
                  placeholder="PostgreSQL, Supabase, Redis"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1">
                  Frameworks &amp; Libraries
                </label>
                <input
                  type="text"
                  value={editingDraft.frameworks_text}
                  onChange={(e) =>
                    setEditingDraft((prev) =>
                      prev ? { ...prev, frameworks_text: e.target.value } : prev
                    )
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-xs text-[#111111]"
                  placeholder="Next.js, Vite, Framer Motion"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1">
                  Tools &amp; Software
                </label>
                <input
                  type="text"
                  value={editingDraft.tools_text}
                  onChange={(e) =>
                    setEditingDraft((prev) =>
                      prev ? { ...prev, tools_text: e.target.value } : prev
                    )
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-xs text-[#111111]"
                  placeholder="Figma, Docker, GitHub Actions"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1">
                  Skills &amp; Core Capabilities
                </label>
                <input
                  type="text"
                  value={editingDraft.skills_text}
                  onChange={(e) =>
                    setEditingDraft((prev) =>
                      prev ? { ...prev, skills_text: e.target.value } : prev
                    )
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-xs text-[#111111]"
                  placeholder="System Architecture, RBAC, UI Systems"
                />
              </div>
              <div className="md:col-span-2 lg:col-span-3">
                <label className="block text-xs font-semibold text-[#374151] mb-1">
                  Card Highlight Stack (Optional — auto-derived from above if left blank)
                </label>
                <input
                  type="text"
                  value={editingDraft.tech_stack_text}
                  onChange={(e) =>
                    setEditingDraft((prev) =>
                      prev ? { ...prev, tech_stack_text: e.target.value } : prev
                    )
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-xs text-[#111111]"
                  placeholder="React, TypeScript, Supabase, Tailwind CSS"
                />
              </div>
            </div>
          </div>

          {/* SECTION 4: FEATURES, SECURITY, INTEGRATIONS & RESULTS */}
          <div className="space-y-4 border-t border-[#E5E7EB] pt-6">
            <h4 className="font-display text-sm font-bold text-[#050814] uppercase tracking-wider">
              4. Features, Integrations, Security &amp; Real Results
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1">
                  Key Features (One per line)
                </label>
                <textarea
                  rows={4}
                  value={editingDraft.features_text}
                  onChange={(e) =>
                    setEditingDraft((prev) =>
                      prev ? { ...prev, features_text: e.target.value } : prev
                    )
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-xs text-[#111111]"
                  placeholder={'Role-based admin dashboard\nReal-time order tracking\nAutomated PDF invoices'}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1">
                  Security Features (One per line)
                </label>
                <textarea
                  rows={4}
                  value={editingDraft.security_features_text}
                  onChange={(e) =>
                    setEditingDraft((prev) =>
                      prev ? { ...prev, security_features_text: e.target.value } : prev
                    )
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-xs text-[#111111]"
                  placeholder={'PostgreSQL Row-Level Security (RLS)\nSigned private storage URLs\nStrict input validation'}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1">
                  Integrations (Comma-separated)
                </label>
                <input
                  type="text"
                  value={editingDraft.integrations_text}
                  onChange={(e) =>
                    setEditingDraft((prev) =>
                      prev ? { ...prev, integrations_text: e.target.value } : prev
                    )
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-xs text-[#111111]"
                  placeholder="Stripe, Resend, Supabase Realtime, Google Analytics"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1">
                  Responsive &amp; Device Support
                </label>
                <input
                  type="text"
                  value={editingDraft.responsive_support}
                  onChange={(e) =>
                    setEditingDraft((prev) =>
                      prev ? { ...prev, responsive_support: e.target.value } : prev
                    )
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-xs text-[#111111]"
                  placeholder="Desktop, Tablet, Mobile web, and PWA installable"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1">
                  Verified Project Results / Highlights (One per line — factual only)
                </label>
                <textarea
                  rows={3}
                  value={editingDraft.project_results_text}
                  onChange={(e) =>
                    setEditingDraft((prev) =>
                      prev ? { ...prev, project_results_text: e.target.value } : prev
                    )
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-xs text-[#111111]"
                  placeholder={'Unified 3 legacy workflows into one web platform\nReduced manual order entry steps'}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1">
                  Performance Notes
                </label>
                <textarea
                  rows={3}
                  value={editingDraft.performance_notes}
                  onChange={(e) =>
                    setEditingDraft((prev) =>
                      prev ? { ...prev, performance_notes: e.target.value } : prev
                    )
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-xs text-[#111111]"
                  placeholder="Code-split routes, lazy-loaded media, responsive WebP/AVIF thumbnails."
                />
              </div>
            </div>
          </div>

          {/* SECTION 5: VERIFIED LINKS */}
          <div className="space-y-4 border-t border-[#E5E7EB] pt-6">
            <h4 className="font-display text-sm font-bold text-[#050814] uppercase tracking-wider">
              5. External Links (Only Displayed If Provided)
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1">
                  Live Website / Demo URL
                </label>
                <input
                  type="url"
                  value={editingDraft.live_url}
                  onChange={(e) =>
                    setEditingDraft((prev) => (prev ? { ...prev, live_url: e.target.value } : prev))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-xs text-[#111111]"
                  placeholder="https://example.com"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1">
                  GitHub / Source Repository URL
                </label>
                <input
                  type="url"
                  value={editingDraft.github_url}
                  onChange={(e) =>
                    setEditingDraft((prev) =>
                      prev ? { ...prev, github_url: e.target.value } : prev
                    )
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-xs text-[#111111]"
                  placeholder="https://github.com/org/repo"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1">
                  YouTube Demo Video URL
                </label>
                <input
                  type="url"
                  value={editingDraft.youtube_url}
                  onChange={(e) =>
                    setEditingDraft((prev) =>
                      prev ? { ...prev, youtube_url: e.target.value } : prev
                    )
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-xs text-[#111111]"
                  placeholder="https://www.youtube.com/watch?v=..."
                />
              </div>
            </div>
          </div>

          {/* SECTION 6: MEDIA MANAGEMENT (THUMBNAIL, VIDEO, SCREENSHOTS, DESIGNS, DELIVERABLES) */}
          <div className="space-y-6 border-t border-[#E5E7EB] pt-6">
            <h4 className="font-display text-sm font-bold text-[#050814] uppercase tracking-wider flex items-center gap-2">
              <Film className="w-4 h-4 text-[#164BFF]" />
              <span>6. Media Gallery, Demo Video &amp; Deliverable Files</span>
            </h4>

            {/* Thumbnail & Demo Video Row */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Thumbnail */}
              <div className="p-4 rounded-2xl bg-[#F9FAFB] border border-[#E5E7EB] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#050814]">Main Project Thumbnail</span>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#164BFF] text-[#FFFFFF] text-[11px] font-semibold cursor-pointer hover:bg-[#123FE0]">
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {uploadingSlot === 'thumbnail' ? 'Uploading...' : 'Upload / Replace'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => void handleUploadAsset(e.target.files, 'thumbnail')}
                    />
                  </label>
                </div>
                <input
                  type="url"
                  value={editingDraft.cover_image}
                  onChange={(e) =>
                    setEditingDraft((prev) =>
                      prev ? { ...prev, cover_image: e.target.value } : prev
                    )
                  }
                  placeholder="Or paste thumbnail URL..."
                  className="w-full px-3 py-2 rounded-lg bg-[#FFFFFF] border border-[#E5E7EB] text-xs text-[#111111]"
                />
                {editingDraft.cover_image && (
                  <div className="relative rounded-xl overflow-hidden border border-[#E5E7EB] bg-[#050814] aspect-video">
                    <img
                      src={sanitizeImageSrc(editingDraft.cover_image) || undefined}
                      alt="Thumbnail preview"
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setEditingDraft((prev) => (prev ? { ...prev, cover_image: '' } : prev));
                      }}
                      className="absolute top-2 right-2 px-2.5 py-1 rounded-lg bg-black/75 text-white text-[11px] font-semibold hover:bg-[#DC2626]"
                    >
                      Remove
                    </button>
                  </div>
                )}
              </div>

              {/* Demo Video & Poster */}
              <div className="p-4 rounded-2xl bg-[#F9FAFB] border border-[#E5E7EB] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#050814]">
                    MP4 / WebM Demo Video &amp; Poster
                  </span>
                  <div className="flex items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#050814] text-[#FFFFFF] text-[11px] font-semibold cursor-pointer hover:bg-[#164BFF]">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingSlot === 'video' ? 'Uploading...' : 'Upload Video'}</span>
                      <input
                        type="file"
                        accept="video/mp4,video/webm,video/quicktime"
                        className="hidden"
                        onChange={(e) => void handleUploadAsset(e.target.files, 'video')}
                      />
                    </label>
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FFFFFF] border border-[#E5E7EB] text-[#111111] text-[11px] font-semibold cursor-pointer hover:border-[#164BFF]">
                      <ImageIcon className="w-3.5 h-3.5" />
                      <span>{uploadingSlot === 'poster' ? 'Uploading...' : 'Poster'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => void handleUploadAsset(e.target.files, 'poster')}
                      />
                    </label>
                  </div>
                </div>
                <input
                  type="url"
                  value={editingDraft.video_url}
                  onChange={(e) =>
                    setEditingDraft((prev) =>
                      prev ? { ...prev, video_url: e.target.value } : prev
                    )
                  }
                  placeholder="MP4 / WebM direct video URL..."
                  className="w-full px-3 py-2 rounded-lg bg-[#FFFFFF] border border-[#E5E7EB] text-xs text-[#111111]"
                />
                <input
                  type="url"
                  value={editingDraft.video_poster_url}
                  onChange={(e) =>
                    setEditingDraft((prev) =>
                      prev ? { ...prev, video_poster_url: e.target.value } : prev
                    )
                  }
                  placeholder="Optional video poster image URL..."
                  className="w-full px-3 py-2 rounded-lg bg-[#FFFFFF] border border-[#E5E7EB] text-xs text-[#111111]"
                />
                {editingDraft.video_url && (
                  <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#FFFFFF] border border-[#E5E7EB] text-xs">
                    <span className="truncate text-[#164BFF] font-mono">
                      {editingDraft.video_url}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingDraft((prev) => (prev ? { ...prev, video_url: '' } : prev));
                      }}
                      className="text-[#DC2626] font-semibold ml-2 shrink-0"
                    >
                      Remove
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Screenshots Gallery */}
            <div className="p-4 rounded-2xl bg-[#F9FAFB] border border-[#E5E7EB] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#050814]">
                  Project Screenshots ({editingDraft.gallery_images.length})
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1">
                    <input
                      type="url"
                      value={manualGalleryUrl}
                      onChange={(e) => setManualGalleryUrl(e.target.value)}
                      placeholder="Paste image URL..."
                      className="px-2.5 py-1.5 rounded-lg bg-[#FFFFFF] border border-[#E5E7EB] text-xs w-44"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const clean = manualGalleryUrl.trim();
                        if (!clean) return;
                        setEditingDraft((prev) =>
                          prev
                            ? { ...prev, gallery_images: [...prev.gallery_images, clean] }
                            : prev
                        );
                        setManualGalleryUrl('');
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-[#FFFFFF] border border-[#E5E7EB] text-xs font-semibold hover:border-[#164BFF]"
                    >
                      Add URL
                    </button>
                  </div>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#164BFF] text-[#FFFFFF] text-[11px] font-semibold cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {uploadingSlot === 'screenshot' ? 'Uploading...' : 'Upload Screenshots'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={(e) => void handleUploadAsset(e.target.files, 'screenshot')}
                    />
                  </label>
                </div>
              </div>

              {editingDraft.gallery_images.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {editingDraft.gallery_images.map((url, idx) => (
                    <div
                      key={`${url}-${idx}`}
                      className="relative rounded-xl overflow-hidden border border-[#E5E7EB] bg-[#050814] aspect-video"
                    >
                      <img
                        src={sanitizeImageSrc(url) || undefined}
                        alt={`Screenshot ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setEditingDraft((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  gallery_images: prev.gallery_images.filter((_, i) => i !== idx),
                                }
                              : prev
                          );
                        }}
                        className="absolute top-1.5 right-1.5 p-1 rounded-md bg-black/75 text-white hover:bg-[#DC2626]"
                        title="Remove Screenshot"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Design Previews & Deliverables Row */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Design Previews */}
              <div className="p-4 rounded-2xl bg-[#F9FAFB] border border-[#E5E7EB] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#050814]">
                    UI / Design Previews ({editingDraft.design_previews.length})
                  </span>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#050814] text-[#FFFFFF] text-[11px] font-semibold cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingSlot === 'design' ? 'Uploading...' : 'Upload Designs'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={(e) => void handleUploadAsset(e.target.files, 'design')}
                    />
                  </label>
                </div>
                <div className="flex items-center gap-1">
                  <input
                    type="url"
                    value={manualDesignUrl}
                    onChange={(e) => setManualDesignUrl(e.target.value)}
                    placeholder="Paste design preview URL..."
                    className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#FFFFFF] border border-[#E5E7EB] text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const clean = manualDesignUrl.trim();
                      if (!clean) return;
                      setEditingDraft((prev) =>
                        prev
                          ? { ...prev, design_previews: [...prev.design_previews, clean] }
                          : prev
                      );
                      setManualDesignUrl('');
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-[#FFFFFF] border border-[#E5E7EB] text-xs font-semibold hover:border-[#164BFF]"
                  >
                    Add
                  </button>
                </div>
                {editingDraft.design_previews.length > 0 && (
                  <div className="grid grid-cols-2 gap-2">
                    {editingDraft.design_previews.map((url, idx) => (
                      <div
                        key={`${url}-${idx}`}
                        className="relative rounded-lg overflow-hidden border border-[#E5E7EB] bg-[#050814] aspect-video"
                      >
                        <img
                          src={sanitizeImageSrc(url) || undefined}
                          alt={`Design ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setEditingDraft((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    design_previews: prev.design_previews.filter(
                                      (_, i) => i !== idx
                                    ),
                                  }
                                : prev
                            );
                          }}
                          className="absolute top-1 right-1 p-1 rounded bg-black/75 text-white hover:bg-[#DC2626]"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Project Documents / ZIP / APK Attachments */}
              <div className="p-4 rounded-2xl bg-[#F9FAFB] border border-[#E5E7EB] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#050814]">
                    Documents, ZIP &amp; APK Files ({editingDraft.attachments.length})
                  </span>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#050814] text-[#FFFFFF] text-[11px] font-semibold cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {uploadingSlot === 'deliverable' ? 'Uploading...' : 'Upload Deliverable'}
                    </span>
                    <input
                      type="file"
                      accept=".pdf,.doc,.docx,.zip,.apk,.png,.jpg,.webp"
                      multiple
                      className="hidden"
                      onChange={(e) => void handleUploadAsset(e.target.files, 'deliverable')}
                    />
                  </label>
                </div>

                {editingDraft.attachments.length === 0 ? (
                  <p className="text-xs text-[#6B7280]">
                    No downloadable documents or deliverable packages uploaded yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {editingDraft.attachments.map((att, idx) => (
                      <div
                        key={att.id || idx}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#FFFFFF] border border-[#E5E7EB] text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[#111111] truncate">{att.label}</p>
                          <p className="text-[10px] font-mono text-[#6B7280] uppercase">
                            {att.file_type || att.kind || 'file'}
                            {att.file_size_label ? ` · ${att.file_size_label}` : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingDraft((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    attachments: prev.attachments.filter((_, i) => i !== idx),
                                  }
                                : prev
                            );
                          }}
                          className="p-1.5 rounded-lg text-[#DC2626] hover:bg-[#FEF2F2]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-[#E5E7EB] pt-5">
            <button
              type="button"
              onClick={handleDiscardProjectDraft}
              className="px-4 py-2.5 rounded-xl bg-[#F5F5F5] border border-[#E5E7EB] text-xs font-semibold text-[#374151]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingProject}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#164BFF] hover:bg-[#123FE0] text-[#FFFFFF] text-xs font-semibold disabled:opacity-50"
            >
              {savingProject ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>{savingProject ? 'Saving...' : 'Save & Publish Changes'}</span>
            </button>
          </div>
        </form>
      )}

      {/* =====================================================================
          TAB 2: PROJECT CATEGORIES & TECHNOLOGIES
         ===================================================================== */}
      {activeTab === 'categories' && (
        <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-5 sm:p-6 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] pb-4">
            <div>
              <h3 className="font-display text-lg font-bold text-[#050814]">
                Project Categories &amp; Assigned Technologies
              </h3>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Categories automatically appear as showcase filters once they have at least one published project.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleSeedStandardCategories()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F5F5F5] border border-[#E5E7EB] text-xs font-semibold text-[#111111] hover:border-[#164BFF]"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#164BFF]" />
                <span>Seed Standard Categories</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setEditingCategory({
                    id: null,
                    name: '',
                    slug: '',
                    description: '',
                    technologies_text: '',
                    display_order: sortedCategories.length + 1,
                    is_published: true,
                  })
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#164BFF] text-[#FFFFFF] text-xs font-semibold hover:bg-[#123FE0]"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Category</span>
              </button>
            </div>
          </div>

          {editingCategory && (
            <form
              onSubmit={handleSaveCategory}
              className="p-5 rounded-2xl bg-[#F9FAFB] border border-[#164BFF]/30 space-y-4"
            >
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#374151] mb-1">
                    Category Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={editingCategory.name}
                    onChange={(e) =>
                      setEditingCategory((prev) =>
                        prev
                          ? {
                              ...prev,
                              name: e.target.value,
                              slug: prev.id ? prev.slug : slugifyProjectIdentifier(e.target.value),
                            }
                          : prev
                      )
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[#FFFFFF] border border-[#E5E7EB] text-xs"
                    placeholder="e.g., Full Stack Development"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#374151] mb-1">Slug</label>
                  <input
                    type="text"
                    value={editingCategory.slug}
                    onChange={(e) =>
                      setEditingCategory((prev) =>
                        prev ? { ...prev, slug: e.target.value } : prev
                      )
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[#FFFFFF] border border-[#E5E7EB] text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#374151] mb-1">
                    Display Order
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={editingCategory.display_order}
                    onChange={(e) =>
                      setEditingCategory((prev) =>
                        prev ? { ...prev, display_order: Number(e.target.value) || 1 } : prev
                      )
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[#FFFFFF] border border-[#E5E7EB] text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#374151] mb-1">
                    Assigned Technologies (Comma-separated)
                  </label>
                  <input
                    type="text"
                    value={editingCategory.technologies_text}
                    onChange={(e) =>
                      setEditingCategory((prev) =>
                        prev ? { ...prev, technologies_text: e.target.value } : prev
                      )
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[#FFFFFF] border border-[#E5E7EB] text-xs"
                    placeholder="React, TypeScript, Node.js, PostgreSQL"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#374151] mb-1">
                    Short Description
                  </label>
                  <input
                    type="text"
                    value={editingCategory.description}
                    onChange={(e) =>
                      setEditingCategory((prev) =>
                        prev ? { ...prev, description: e.target.value } : prev
                      )
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[#FFFFFF] border border-[#E5E7EB] text-xs"
                  />
                </div>
              </div>
              <div className="flex items-center justify-between pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#111111]">
                  <input
                    type="checkbox"
                    checked={editingCategory.is_published}
                    onChange={(e) =>
                      setEditingCategory((prev) =>
                        prev ? { ...prev, is_published: e.target.checked } : prev
                      )
                    }
                    className="w-4 h-4 accent-[#164BFF]"
                  />
                  <span>Published</span>
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingCategory(null)}
                    className="px-3.5 py-2 rounded-lg bg-[#FFFFFF] border border-[#E5E7EB] text-xs font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingCategory}
                    className="px-4 py-2 rounded-lg bg-[#164BFF] text-[#FFFFFF] text-xs font-semibold disabled:opacity-50"
                  >
                    {savingCategory ? 'Saving...' : 'Save Category'}
                  </button>
                </div>
              </div>
            </form>
          )}

          {sortedCategories.length === 0 ? (
            <div className="py-10 text-center bg-[#F9FAFB] rounded-2xl border border-[#E5E7EB]">
              <p className="text-xs text-[#6B7280]">
                No custom project categories in database yet. Click &ldquo;Seed Standard Categories&rdquo; or add one manually.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {sortedCategories.map((cat, idx) => {
                const count = sortedProjects.filter(
                  (p) =>
                    resolveProjectCategoryLabel(p, sortedCategories).toLowerCase() ===
                    cat.name.toLowerCase()
                ).length;

                return (
                  <div
                    key={cat.id}
                    className="p-4 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-[#050814] text-[#FFFFFF]">
                          #{cat.display_order || idx + 1}
                        </span>
                        <span className="font-display text-sm font-bold text-[#050814]">
                          {cat.name}
                        </span>
                        <span className="text-[11px] font-mono text-[#164BFF]">
                          {count} project{count === 1 ? '' : 's'}
                        </span>
                        {!cat.is_published && (
                          <span className="text-[10px] px-2 py-0.5 rounded bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]">
                            Hidden
                          </span>
                        )}
                      </div>
                      {cat.technologies && cat.technologies.length > 0 && (
                        <p className="text-xs text-[#4B5563]">
                          Tech: {cat.technologies.join(' · ')}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => void handleReorderCategory(idx, -1)}
                        className="p-2 rounded-lg bg-[#FFFFFF] border border-[#E5E7EB] disabled:opacity-35"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === sortedCategories.length - 1}
                        onClick={() => void handleReorderCategory(idx, 1)}
                        className="p-2 rounded-lg bg-[#FFFFFF] border border-[#E5E7EB] disabled:opacity-35"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setEditingCategory({
                            id: cat.id,
                            name: cat.name,
                            slug: cat.slug,
                            description: cat.description || '',
                            technologies_text: formatCommaList(cat.technologies),
                            display_order: cat.display_order || idx + 1,
                            is_published: cat.is_published !== false,
                          })
                        }
                        className="px-3 py-1.5 rounded-lg bg-[#050814] text-[#FFFFFF] text-xs font-semibold"
                      >
                        Edit
                      </button>
                      {confirmDeleteCategoryId === cat.id ? (
                        <div className="flex items-center gap-1 bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-2 py-1">
                          <button
                            type="button"
                            onClick={() => void handleDeleteCategory(cat)}
                            className="text-[11px] font-bold text-[#DC2626]"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteCategoryId(null)}
                            className="text-[11px] text-[#6B7280]"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteCategoryId(cat.id)}
                          className="p-2 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          TAB 3: CLIENT CUSTOMIZATION REQUESTS & QUOTATIONS
         ===================================================================== */}
      {activeTab === 'customizations' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          {/* Request List */}
          <div className="xl:col-span-5 bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-bold text-[#050814]">
                  Client Inquiries ({filteredRequests.length})
                </h3>
                <p className="text-[11px] text-[#6B7280]">
                  Source:{' '}
                  {requestsSource === 'dedicated_table'
                    ? 'project_customization_requests'
                    : 'contact_enquiries (pre-migration fallback)'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void loadCustomizationRequests()}
                className="p-2 rounded-lg bg-[#F5F5F5] border border-[#E5E7EB] hover:border-[#164BFF]"
                title="Refresh Requests"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingRequests ? 'animate-spin' : ''}`} />
              </button>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={requestSearch}
                onChange={(e) => setRequestSearch(e.target.value)}
                placeholder="Search code, project, or client..."
                className="flex-1 px-3 py-2 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-xs"
              />
              <select
                value={requestStatusFilter}
                onChange={(e) => setRequestStatusFilter(e.target.value)}
                className="px-3 py-2 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-xs"
              >
                <option value="all">All Statuses</option>
                {(Object.keys(CUSTOMIZATION_STATUS_LABELS) as CustomizationRequestStatus[]).map(
                  (st) => (
                    <option key={st} value={st}>
                      {CUSTOMIZATION_STATUS_LABELS[st].label}
                    </option>
                  )
                )}
              </select>
            </div>

            {loadingRequests ? (
              showRequestsSkeleton ? (
                <div
                  data-testid="nitrox-skeleton-admin-customization-requests"
                  className="space-y-2.5"
                >
                  {[0, 1, 2, 3].map((idx) => (
                    <div
                      key={idx}
                      className="rounded-xl bg-[#080E22] border border-[#164BFF]/25 p-4 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <SkeletonBlock className="h-3.5 w-24 rounded-md" accent="lime" />
                        <SkeletonBlock className="h-4 w-20 rounded-md" />
                      </div>
                      <SkeletonBlock className="h-4 w-2/3 rounded-md" accent="none" />
                    </div>
                  ))}
                </div>
              ) : (
                <SectionPendingPlaceholder minHeightClass="min-h-[200px]" />
              )
            ) : filteredRequests.length === 0 ? (
              <div className="py-12 text-center text-xs text-[#6B7280] bg-[#F9FAFB] rounded-xl border border-[#E5E7EB]">
                No customization requests match the current filter.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[640px] overflow-y-auto pr-1">
                {filteredRequests.map((req) => {
                  const isSel = selectedRequestId === req.id;
                  return (
                    <button
                      key={req.id}
                      type="button"
                      onClick={() => setSelectedRequestId(req.id)}
                      className={`w-full text-left p-4 rounded-xl border transition-colors space-y-1.5 ${
                        isSel
                          ? 'bg-[#050814] text-[#FFFFFF] border-[#164BFF]'
                          : 'bg-[#F9FAFB] text-[#111111] border-[#E5E7EB] hover:border-[#164BFF]/50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`font-mono text-[11px] font-bold ${
                            isSel ? 'text-[#B7FF00]' : 'text-[#164BFF]'
                          }`}
                        >
                          {req.request_code}
                        </span>
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                            isSel
                              ? 'bg-white/10 text-white'
                              : 'bg-[#EFF6FF] text-[#164BFF]'
                          }`}
                        >
                          {CUSTOMIZATION_STATUS_LABELS[req.status]?.label || req.status}
                        </span>
                      </div>
                      <p className="font-display text-sm font-bold truncate">{req.project_name}</p>
                      <p className={`text-xs truncate ${isSel ? 'text-white/70' : 'text-[#6B7280]'}`}>
                        {req.client_name} · {req.budget_range} · {req.expected_timeline}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Selected Request Detail & Response Workbench */}
          <div className="xl:col-span-7 bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-5 sm:p-6 shadow-sm">
            {!selectedRequest ? (
              <div className="h-full min-h-[360px] flex flex-col items-center justify-center text-center text-xs text-[#6B7280] space-y-2">
                <SlidersHorizontal className="w-8 h-8 text-[#9CA3AF]" />
                <p className="font-semibold text-[#111111]">
                  Select a customization request to inspect &amp; respond
                </p>
                <p className="max-w-sm">
                  Review client requirements, download private reference files, send a quotation, or convert approved inquiries into a live Service Order.
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E5E7EB] pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-[#050814] text-[#B7FF00]">
                        {selectedRequest.request_code}
                      </span>
                      <span className="text-xs font-semibold text-[#164BFF]">
                        {CUSTOMIZATION_STATUS_LABELS[selectedRequest.status]?.label ||
                          selectedRequest.status}
                      </span>
                      {selectedRequest.converted_order_code && (
                        <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0]">
                          Order: {selectedRequest.converted_order_code}
                        </span>
                      )}
                    </div>
                    <h3 className="font-display text-lg font-bold text-[#050814] mt-2">
                      {selectedRequest.project_name}
                    </h3>
                    <p className="text-xs text-[#4B5563]">
                      {selectedRequest.client_name} ({selectedRequest.client_email})
                      {selectedRequest.client_phone ? ` · ${selectedRequest.client_phone}` : ''}
                      {selectedRequest.company_name ? ` · ${selectedRequest.company_name}` : ''}
                    </p>
                  </div>

                  {!selectedRequest.converted_order_code && (
                    <button
                      type="button"
                      disabled={convertingOrder}
                      onClick={() => void handleConvertToOrder()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#050814] hover:bg-[#164BFF] text-[#FFFFFF] text-xs font-semibold transition-colors disabled:opacity-50"
                    >
                      {convertingOrder ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <ShoppingBag className="w-3.5 h-3.5 text-[#B7FF00]" />
                      )}
                      <span>
                        {convertingOrder ? 'Converting...' : 'Convert to Service Order'}
                      </span>
                    </button>
                  )}
                </div>

                {/* Structured Scope Summary */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB]">
                    <p className="text-[10px] font-mono uppercase text-[#6B7280]">Project Type</p>
                    <p className="font-semibold text-[#111111] mt-0.5">
                      {selectedRequest.project_type}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB]">
                    <p className="text-[10px] font-mono uppercase text-[#6B7280]">Budget Range</p>
                    <p className="font-semibold text-[#111111] mt-0.5">
                      {selectedRequest.budget_range}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB]">
                    <p className="text-[10px] font-mono uppercase text-[#6B7280]">Timeline</p>
                    <p className="font-semibold text-[#111111] mt-0.5">
                      {selectedRequest.expected_timeline}
                    </p>
                  </div>
                </div>

                <div className="space-y-3 text-xs">
                  <div className="p-4 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] space-y-2">
                    <p className="font-bold text-[#050814]">Detailed Requirements</p>
                    <p className="text-[#374151] whitespace-pre-line leading-relaxed">
                      {selectedRequest.requirements_notes}
                    </p>
                    {selectedRequest.required_modifications && (
                      <p className="text-[#374151] pt-2 border-t border-[#E5E7EB]">
                        <strong>Modifications:</strong> {selectedRequest.required_modifications}
                      </p>
                    )}
                    {selectedRequest.additional_functionality && (
                      <p className="text-[#374151]">
                        <strong>Additional Functionality:</strong>{' '}
                        {selectedRequest.additional_functionality}
                      </p>
                    )}
                    {selectedRequest.design_preferences && (
                      <p className="text-[#374151]">
                        <strong>Design Style:</strong> {selectedRequest.design_preferences}
                      </p>
                    )}
                    {selectedRequest.desired_features.length > 0 && (
                      <p className="text-[#374151]">
                        <strong>Desired Features:</strong>{' '}
                        {selectedRequest.desired_features.join(' · ')}
                      </p>
                    )}
                    {selectedRequest.preferred_technologies.length > 0 && (
                      <p className="text-[#374151]">
                        <strong>Preferred Tech:</strong>{' '}
                        {selectedRequest.preferred_technologies.join(' · ')}
                      </p>
                    )}
                    {selectedRequest.additional_message && (
                      <p className="text-[#374151]">
                        <strong>Message:</strong> {selectedRequest.additional_message}
                      </p>
                    )}
                  </div>

                  {/* Reference URL / Private File */}
                  {(selectedRequest.reference_url || selectedRequest.reference_file_path) && (
                    <div className="flex flex-wrap items-center gap-2">
                      {selectedRequest.reference_url && (
                        <a
                          href={selectedRequest.reference_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] text-[#164BFF] font-semibold"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Open Reference URL</span>
                        </a>
                      )}
                      {selectedRequest.reference_file_path && (
                        <button
                          type="button"
                          disabled={downloadingRefPath === selectedRequest.reference_file_path}
                          onClick={async () => {
                            if (!selectedRequest.reference_file_path) return;
                            setDownloadingRefPath(selectedRequest.reference_file_path);
                            const signed = await getSignedCustomizationAttachmentUrl(
                              selectedRequest.reference_file_path,
                              selectedRequest.reference_file_bucket || 'private-attachments'
                            );
                            setDownloadingRefPath(null);
                            if (signed.url) {
                              await triggerVerifiedDownload({
                                title: selectedRequest.reference_file_name || 'reference-file',
                                rawUrl: signed.url,
                              });
                            } else {
                              setFeedback({
                                type: 'err',
                                text: signed.error || 'Could not sign private reference file URL.',
                              });
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#050814] text-[#FFFFFF] font-semibold"
                        >
                          <Download className="w-3.5 h-3.5 text-[#B7FF00]" />
                          <span>
                            {downloadingRefPath === selectedRequest.reference_file_path
                              ? 'Generating Signed Link...'
                              : selectedRequest.reference_file_name || 'Download Reference File'}
                          </span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Admin Response & Quotation Controls */}
                <div className="border-t border-[#E5E7EB] pt-5 space-y-4">
                  <h4 className="font-display text-sm font-bold text-[#050814]">
                    Admin Status, Quotation &amp; Client Response
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#374151] mb-1">
                        Request Status
                      </label>
                      <select
                        value={reqEditStatus}
                        onChange={(e) =>
                          setReqEditStatus(e.target.value as CustomizationRequestStatus)
                        }
                        className="w-full px-3 py-2.5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-xs"
                      >
                        {(
                          Object.keys(CUSTOMIZATION_STATUS_LABELS) as CustomizationRequestStatus[]
                        ).map((st) => (
                          <option key={st} value={st}>
                            {CUSTOMIZATION_STATUS_LABELS[st].label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#374151] mb-1">
                        Quotation Amount (Visible to Client)
                      </label>
                      <input
                        type="text"
                        value={reqEditQuote}
                        onChange={(e) => setReqEditQuote(e.target.value)}
                        placeholder="e.g., $4,800 USD"
                        className="w-full px-3 py-2.5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-xs"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">
                      Client-Facing Response
                    </label>
                    <textarea
                      rows={3}
                      value={reqEditResponse}
                      onChange={(e) => setReqEditResponse(e.target.value)}
                      placeholder="Write a clear message visible inside the client's portal..."
                      className="w-full px-3 py-2.5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#374151] mb-1">
                        Quotation Breakdown / Scope Notes
                      </label>
                      <textarea
                        rows={2}
                        value={reqEditQuoteNotes}
                        onChange={(e) => setReqEditQuoteNotes(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#374151] mb-1">
                        Internal Admin Notes (Private)
                      </label>
                      <textarea
                        rows={2}
                        value={reqEditInternal}
                        onChange={(e) => setReqEditInternal(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-xs"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={savingRequest}
                      onClick={() => void handleSaveRequestUpdate()}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#164BFF] hover:bg-[#123FE0] text-[#FFFFFF] text-xs font-semibold disabled:opacity-50"
                    >
                      {savingRequest ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Save className="w-4 h-4" />
                      )}
                      <span>{savingRequest ? 'Saving...' : 'Save Response & Status'}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 4: CASE STUDIES (EXISTING CRUD MANAGER PRESERVED)
         ===================================================================== */}
      {activeTab === 'case_studies' && (
        <GenericCrudManager config={CRUD_MODULES.case_studies} onChanged={onChanged} />
      )}
    </div>
  );
}
