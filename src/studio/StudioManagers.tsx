import React, { useState, useEffect, useCallback } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  Search,
  Download,
  Star,
  Upload,
  CheckCircle2,
  AlertCircle,
  X,
  Lock,
  Globe,
  FileText,
  ExternalLink,
  ArrowUp,
  ArrowDown,
  RefreshCw,
  Eye,
  Copy,
  Folder,
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../lib/supabaseClient';
import {
  fetchTableRowsWithStatus,
  logStudioActivity,
  exportEnquiriesToCsv,
} from '../lib/cmsService';
import {
  getAdminPrivateFileSignedUrl,
  deleteAdminRequestFile,
} from '../lib/guestOrderService';
import {
  AdminCardsGridSkeleton,
  AdminTableSkeleton,
  SectionPendingPlaceholder,
} from '../components/NitroxSkeletons';
import { useDelayedSkeleton } from '../hooks/useDelayedSkeleton';
import { OptimizedImage } from '../components/OptimizedImage';
import type {
  ContactEnquiry,
  EnquiryStatus,
  AssetLibraryItem,
  AppRelease,
  AssetVisibility,
  StudioAdminRole,
} from '../types/database';
import type { CrudModuleConfig, FieldDef } from './moduleConfigs';
import { generateSlug } from '../utils/validation';
import { isAuthorizedDepartmentMediaPath } from '../utils/agencyUpgrade';
import { triggerVerifiedDownload } from '../utils/downloadHelper';
import {
  WEBSITE_MEDIA_BUCKET,
  normalizeBucketId,
  resolveWebsiteMediaUrl,
  uploadMediaWithFallback,
  deleteMediaFromStorage,
  verifyUploadedMediaReachable,
} from '../utils/storageHelper';
import {
  executeAdaptiveUpsert,
  executeAdaptiveDelete,
} from '../utils/schemaAdapter';
import { useSite } from '../context/SiteContext';
import {
  computeMediaUsageLocations,
  extractFileFormatLabel,
  formatFileSizeLabel,
  inferMediaTypeFromMimeOrUrl,
} from '../utils/websiteMediaCms';

const ADMIN_LIST_PAGE_SIZE = 25;

// -----------------------------------------------------------------------------
// 1. Generic CRUD Manager (Used across Services, Projects, Demos, Skills,
//    Certificates, Experience Milestones, Achievements, Testimonials, FAQs, Navigation)
// -----------------------------------------------------------------------------
export function GenericCrudManager({
  config,
  onChanged,
}: {
  config: CrudModuleConfig;
  onChanged?: () => Promise<void>;
}) {
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(true);
  const showSkeleton = useDelayedSkeleton(loading, 160);
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [editingRow, setEditingRow] = useState<Record<string, unknown> | null>(
    null
  );
  const [previewRow, setPreviewRow] = useState<Record<string, unknown> | null>(
    null
  );
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [relationOptions, setRelationOptions] = useState<
    Record<string, { value: string; label: string }[]>
  >({});
  const [saving, setSaving] = useState(false);
  const [uploadingField, setUploadingField] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const initialMediaUrlsRef = React.useRef<string[]>([]);
  const sessionUploadedUrlsRef = React.useRef<string[]>([]);

  const collectMediaUrls = useCallback(
    (rowObj: Record<string, unknown> | null): string[] => {
      if (!rowObj) return [];
      const urls: string[] = [];
      for (const f of config.fields) {
        if (f.type === 'image' || f.type === 'video') {
          const val = String(rowObj[f.key] || '').trim();
          if (val) urls.push(val);
        }
      }
      return urls;
    },
    [config.fields]
  );

  const openEditorForRow = useCallback(
    (rowObj: Record<string, unknown>) => {
      initialMediaUrlsRef.current = collectMediaUrls(rowObj);
      sessionUploadedUrlsRef.current = [];
      setEditingRow(rowObj);
    },
    [collectMediaUrls]
  );

  const loadRows = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const { rows: data, error } = await fetchTableRowsWithStatus<Record<string, unknown>>(
        config.table,
        config.orderBy,
        config.ascending
      );
      setRows(data);
      if (error) {
        setErrorMsg(`Database read notice (${config.table}): ${error}`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to fetch records.');
    } finally {
      setLoading(false);
    }
  }, [config]);

  useEffect(() => {
    void loadRows();
  }, [loadRows]);

  // Load relation dropdown options
  useEffect(() => {
    const loadRelations = async () => {
      if (!isSupabaseConfigured || !supabase) return;
      const relFields = config.fields.filter((f) => f.relationTable);
      const map: Record<string, { value: string; label: string }[]> = {};
      for (const f of relFields) {
        if (!f.relationTable) continue;
        const { data } = await supabase.from(f.relationTable).select('*');
        if (data) {
          map[f.key] = (data as Record<string, unknown>[]).map((r) => ({
            value: String(r.id),
            label: String(
              r[f.relationLabelKey || 'name'] || r.title || r.id
            ),
          }));
        }
      }
      setRelationOptions(map);
    };
    void loadRelations();
  }, [config.fields]);

  const handleOpenNew = () => {
    setErrorMsg(null);
    setFeedbackMsg(null);
    const blank: Record<string, unknown> = {};
    for (const f of config.fields) {
      if (f.type === 'boolean') blank[f.key] = true;
      else if (f.type === 'number') blank[f.key] = rows.length + 1;
      else if (f.type === 'json-array') blank[f.key] = [];
      else if (f.type === 'select' && f.options && f.options.length > 0)
        blank[f.key] = f.options[0].value;
      else blank[f.key] = '';
    }
    openEditorForRow(blank);
  };

  const handleFileUpload = async (field: FieldDef, file: File | null) => {
    if (!file || !editingRow) return;
    setUploadingField(field.key);
    setErrorMsg(null);

    const uploadRes = await uploadMediaWithFallback(file, {
      preferredBucket: WEBSITE_MEDIA_BUCKET,
      folder: config.table,
    });

    if (!uploadRes.success || !uploadRes.publicUrl) {
      setUploadingField(null);
      setErrorMsg(uploadRes.error || `Upload error (${WEBSITE_MEDIA_BUCKET})`);
      return;
    }

    const reach = await verifyUploadedMediaReachable(uploadRes.publicUrl);
    setUploadingField(null);
    if (!reach.reachable) {
      await deleteMediaFromStorage(uploadRes.publicUrl);
      setErrorMsg(
        reach.error ||
          `Uploaded ${field.label} URL is not publicly reachable from Storage.`
      );
      return;
    }

    sessionUploadedUrlsRef.current.push(uploadRes.publicUrl);
    const isPdfUpload =
      file.type === 'application/pdf' ||
      /\.pdf$/i.test(file.name) ||
      uploadRes.publicUrl.startsWith('data:application/pdf') ||
      /\.pdf(\?.*)?$/i.test(uploadRes.publicUrl);

    setEditingRow((prev) => {
      if (!prev) return prev;
      const next: Record<string, unknown> = {
        ...prev,
        [field.key]: uploadRes.publicUrl,
      };
      if (config.table === 'certificates' && field.key === 'file_url') {
        next.file_type = isPdfUpload ? 'pdf' : 'image';
      }
      return next;
    });
    setFeedbackMsg(
      `Uploaded ${isPdfUpload ? 'PDF document' : 'media'} to ${WEBSITE_MEDIA_BUCKET} and verified public URL. Click Save to apply.`
    );
  };

  const handleClearMediaField = (field: FieldDef) => {
    if (!editingRow) return;
    setEditingRow((prev) => (prev ? { ...prev, [field.key]: '' } : prev));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRow) return;
    setSaving(true);
    setErrorMsg(null);
    setFeedbackMsg(null);

    const payload = { ...editingRow };
    const id = payload.id ? String(payload.id) : undefined;
    delete payload.id;
    delete payload.created_at;

    for (const f of config.fields) {
      if (f.relationTable && !payload[f.key]) {
        payload[f.key] = null;
      }
    }

    const res = await executeAdaptiveUpsert(config.table, payload, id);
    if (!res.success) {
      setSaving(false);
      const initialSet = new Set(initialMediaUrlsRef.current);
      for (const orphanUrl of sessionUploadedUrlsRef.current) {
        if (!initialSet.has(orphanUrl)) {
          await deleteMediaFromStorage(orphanUrl);
        }
      }
      sessionUploadedUrlsRef.current = [];
      setErrorMsg(res.error || 'Failed to save record.');
      return;
    }

    // Clean up replaced old Storage objects only after DB commit succeeds
    const finalUrls = new Set(collectMediaUrls(payload));
    const savedId = String(res.data?.id || id || '');
    for (const oldUrl of initialMediaUrlsRef.current) {
      if (!finalUrls.has(oldUrl)) {
        const stillUsed = rows.some(
          (r) => String(r.id || '') !== savedId && collectMediaUrls(r).includes(oldUrl)
        );
        if (!stillUsed) {
          await deleteMediaFromStorage(oldUrl);
        }
      }
    }
    initialMediaUrlsRef.current = [];
    sessionUploadedUrlsRef.current = [];

    await logStudioActivity(
      id ? 'update' : 'create',
      config.table,
      savedId
    );
    setSaving(false);
    setEditingRow(null);
    setFeedbackMsg(`${config.singular} saved and published to website.`);
    await loadRows();
    if (onChanged) await onChanged();
  };

  const handleDelete = async (id: string) => {
    setErrorMsg(null);
    setConfirmDeleteId(null);
    const targetRow = rows.find((r) => String(r.id) === String(id));
    const res = await executeAdaptiveDelete(config.table, id);
    if (res.success) {
      if (targetRow) {
        for (const f of config.fields) {
          if (f.type === 'image' || f.type === 'video') {
            const mediaVal = String(targetRow[f.key] || '').trim();
            if (mediaVal) {
              await deleteMediaFromStorage(mediaVal);
            }
          }
        }
      }
      await logStudioActivity('delete', config.table, id);
      setFeedbackMsg(`Deleted ${config.singular} record.`);
      await loadRows();
      if (onChanged) await onChanged();
    } else {
      setErrorMsg(res.error || 'Failed to delete record.');
    }
  };

  const handleTogglePublished = async (row: Record<string, unknown>) => {
    if (!row.id) return;
    const nextVal = !row.is_published;
    const res = await executeAdaptiveUpsert(
      config.table,
      { ...row, is_published: nextVal },
      String(row.id)
    );
    if (!res.success && res.error) {
      setErrorMsg(res.error);
      return;
    }
    setFeedbackMsg(
      `${String(row.name || row.title || config.singular)} is now ${
        nextVal ? 'Published' : 'Hidden'
      }.`
    );
    await loadRows();
    if (onChanged) await onChanged();
  };

  const supportsReorder = config.orderBy === 'display_order';

  const handleReorder = async (index: number, direction: -1 | 1) => {
    if (!supportsReorder) return;
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= filteredRows.length) return;
    const a = filteredRows[index];
    const b = filteredRows[targetIdx];
    if (!a.id || !b.id) return;
    const orderA = Number(a.display_order ?? index + 1);
    const orderB = Number(b.display_order ?? targetIdx + 1);
    const [r1, r2] = await Promise.all([
      executeAdaptiveUpsert(config.table, { ...a, display_order: orderB }, String(a.id)),
      executeAdaptiveUpsert(config.table, { ...b, display_order: orderA }, String(b.id)),
    ]);
    if (!r1.success || !r2.success) {
      setErrorMsg(r1.error || r2.error || 'Failed to reorder items.');
      return;
    }
    await loadRows();
    if (onChanged) await onChanged();
  };

  const filteredRows = rows.filter((r) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return Object.values(r).some((v) =>
      String(v ?? '')
        .toLowerCase()
        .includes(q)
    );
  });

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / ADMIN_LIST_PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const pageOffset = (safePage - 1) * ADMIN_LIST_PAGE_SIZE;
  const paginatedRows = filteredRows.slice(
    pageOffset,
    pageOffset + ADMIN_LIST_PAGE_SIZE
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, config.table]);

  return (
    <div className="space-y-6 text-[#111111]">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-gray-200 rounded-xl p-5 shadow-xs">
        <div>
          <h1 className="text-xl font-bold text-[#111111]">
            {config.title}
          </h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Table: <code className="font-mono text-gray-700">public.{config.table}</code> • {rows.length} record(s)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search ${config.title}...`}
              className="pl-9 pr-3 py-2 bg-[#F5F5F5] border border-gray-300 rounded-lg text-xs text-[#111111] placeholder-gray-400 focus:outline-none focus:border-[#111111]"
            />
          </div>

          <button
            type="button"
            onClick={handleOpenNew}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#111111] hover:bg-neutral-800 text-white font-semibold text-xs transition"
          >
            <Plus className="w-4 h-4" />
            <span>Add {config.singular}</span>
          </button>
        </div>
      </div>

      {feedbackMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{feedbackMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackMsg(null)}
            className="text-emerald-700 hover:text-emerald-900 font-semibold"
          >
            Dismiss
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span className="break-words">{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadRows()}
            className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-100 hover:bg-red-200 text-red-800 font-semibold text-[11px]"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Destructive Action Confirmation Banner */}
      {confirmDeleteId && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-red-800">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            <span>
              <strong>Confirm Delete:</strong> Are you sure you want to permanently delete this{' '}
              {config.singular.toLowerCase()}? This action will update the public website immediately.
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmDeleteId(null)}
              className="px-3 py-1.5 rounded-lg border border-gray-300 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleDelete(confirmDeleteId)}
              className="px-3.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-xs font-semibold text-white"
            >
              Confirm Delete
            </button>
          </div>
        </div>
      )}

      {/* Preview Drawer / Modal */}
      {previewRow && (
        <div className="bg-white border border-gray-300 rounded-xl p-6 space-y-4 shadow-md">
          <div className="flex items-center justify-between border-b border-gray-200 pb-3">
            <div className="flex items-center gap-2">
              <Eye className="w-4 h-4 text-[#111111]" />
              <h2 className="text-base font-bold text-[#111111]">
                Preview: {String(previewRow.name || previewRow.title || previewRow.label || config.singular)}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setPreviewRow(null)}
              className="p-1.5 rounded-lg bg-gray-100 text-gray-600 hover:text-[#111111]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            {(Boolean(previewRow.cover_image) ||
              Boolean(previewRow.image_url) ||
              Boolean(previewRow.file_url) ||
              Boolean(previewRow.video_url)) && (
              <div className="space-y-3">
                {Boolean(previewRow.cover_image || previewRow.image_url || previewRow.file_url) && (() => {
                  const previewMediaUrl = resolveWebsiteMediaUrl(
                    String(previewRow.cover_image || previewRow.image_url || previewRow.file_url || ''),
                    WEBSITE_MEDIA_BUCKET
                  );
                  const isPdfPreview =
                    previewRow.file_type === 'pdf' ||
                    previewMediaUrl.startsWith('data:application/pdf') ||
                    /\.pdf(\?.*)?$/i.test(previewMediaUrl);
                  if (isPdfPreview) {
                    return (
                      <div className="space-y-2">
                        <iframe
                          src={previewMediaUrl}
                          title={String(previewRow.title || 'PDF Preview')}
                          className="w-full h-64 rounded-lg border border-gray-200 bg-gray-100"
                        />
                        <a
                          href={previewMediaUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#164BFF] hover:underline"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>Open PDF in New Tab</span>
                        </a>
                      </div>
                    );
                  }
                  return (
                    <OptimizedImage
                      src={previewMediaUrl}
                      alt="Preview"
                      preferSmall
                      sizes="380px"
                      className="w-full h-48 object-cover rounded-lg border border-gray-200 bg-gray-100"
                    />
                  );
                })()}
                {Boolean(previewRow.video_url) && (
                  <video
                    src={resolveWebsiteMediaUrl(
                      String(previewRow.video_url || ''),
                      WEBSITE_MEDIA_BUCKET
                    )}
                    preload="none"
                    controls
                    muted
                    playsInline
                    className="w-full h-48 object-cover rounded-lg border border-gray-200 bg-black"
                  />
                )}
              </div>
            )}
            <div className="space-y-2">
              {Object.entries(previewRow)
                .filter(([k, v]) => v !== null && v !== '' && !['id', 'cover_image', 'image_url', 'file_url', 'certificate_url', 'video_url'].includes(k))
                .slice(0, 10)
                .map(([key, value]) => (
                  <div key={key} className="border-b border-gray-100 pb-1.5">
                    <span className="font-mono text-[10px] uppercase text-gray-500 block">
                      {key.replace(/_/g, ' ')}
                    </span>
                    <span className="text-gray-900 font-medium break-words">
                      {Array.isArray(value) ? value.join(', ') : String(value)}
                    </span>
                  </div>
                ))}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-200">
            {config.previewPathPrefix && Boolean(previewRow.slug) && (
              <a
                href={`${config.previewPathPrefix}${String(previewRow.slug)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-gray-300 bg-white text-xs font-semibold text-[#111111] hover:bg-gray-50"
              >
                <span>Open Public Page</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
            <button
              type="button"
              onClick={() => {
                openEditorForRow(previewRow);
                setPreviewRow(null);
              }}
              className="px-4 py-1.5 rounded-lg bg-[#111111] text-white text-xs font-semibold"
            >
              Edit This {config.singular}
            </button>
          </div>
        </div>
      )}

      {/* Editor Modal / Drawer */}
      {editingRow && (
        <form
          onSubmit={handleSave}
          className="bg-white border border-gray-300 rounded-xl p-6 space-y-5 shadow-md"
        >
          <div className="flex items-center justify-between border-b border-gray-200 pb-3">
            <h2 className="text-lg font-bold text-[#111111]">
              {editingRow.id
                ? `Edit ${config.singular}`
                : `Create ${config.singular}`}
            </h2>
            <button
              type="button"
              onClick={() => setEditingRow(null)}
              className="p-1.5 rounded-lg bg-gray-100 text-gray-600 hover:text-[#111111]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {config.fields.map((field) => {
              const val = editingRow[field.key];

              if (field.type === 'boolean') {
                return (
                  <label
                    key={field.key}
                    className="flex items-center gap-2.5 text-xs font-medium text-[#111111] cursor-pointer pt-2"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(val)}
                      onChange={(e) =>
                        setEditingRow({
                          ...editingRow,
                          [field.key]: e.target.checked,
                        })
                      }
                      className="h-4 w-4 rounded border-gray-300 text-[#111111] focus:ring-[#111111]"
                    />
                    <span>{field.label}</span>
                  </label>
                );
              }

              if (field.type === 'textarea' || field.type === 'json-array') {
                const displayVal =
                  field.type === 'json-array'
                    ? Array.isArray(val)
                      ? val
                          .map((entry) => {
                            if (
                              entry &&
                              typeof entry === 'object' &&
                              'metric' in entry &&
                              'label' in entry
                            ) {
                              const rec = entry as { metric?: unknown; label?: unknown };
                              return `${String(rec.metric ?? '').trim()} | ${String(rec.label ?? '').trim()}`;
                            }
                            return typeof entry === 'string'
                              ? entry
                              : JSON.stringify(entry);
                          })
                          .join('\n')
                      : String(val ?? '')
                    : String(val ?? '');

                return (
                  <div key={field.key} className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      {field.label} {field.required ? '*' : ''}
                    </label>
                    <textarea
                      rows={3}
                      required={field.required}
                      value={displayVal}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setEditingRow({
                          ...editingRow,
                          [field.key]:
                            field.type === 'json-array'
                              ? raw
                                  .split('\n')
                                  .map((s) => s.trim())
                                  .filter(Boolean)
                              : raw,
                        });
                      }}
                      className="w-full px-3.5 py-2 bg-[#F5F5F5] border border-gray-300 rounded-lg text-xs text-[#111111] focus:outline-none focus:bg-white focus:border-[#111111]"
                    />
                  </div>
                );
              }

              if (field.type === 'select') {
                const opts = field.relationTable
                  ? relationOptions[field.key] || []
                  : field.options || [];
                return (
                  <div key={field.key}>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      {field.label}
                    </label>
                    <select
                      value={String(val ?? '')}
                      onChange={(e) =>
                        setEditingRow({
                          ...editingRow,
                          [field.key]: e.target.value,
                        })
                      }
                      className="w-full px-3.5 py-2 bg-[#F5F5F5] border border-gray-300 rounded-lg text-xs text-[#111111] focus:bg-white focus:border-[#111111]"
                    >
                      <option value="">— Select —</option>
                      {opts.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              }

              if (field.type === 'image' || field.type === 'video') {
                const rawMediaUrl = String(val ?? '').trim();
                const resolvedPreviewUrl = rawMediaUrl
                  ? resolveWebsiteMediaUrl(rawMediaUrl, WEBSITE_MEDIA_BUCKET)
                  : '';
                const isVideoMedia =
                  field.type === 'video' ||
                  rawMediaUrl.startsWith('data:video/') ||
                  /\.(mp4|webm)(\?.*)?$/i.test(rawMediaUrl);
                const isPdfMedia =
                  rawMediaUrl.startsWith('data:application/pdf') ||
                  /\.pdf(\?.*)?$/i.test(rawMediaUrl);

                return (
                  <div key={field.key} className="sm:col-span-2 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-semibold text-gray-700">
                        {field.label}
                      </label>
                      <span className="text-[10px] font-mono text-gray-500">
                        Bucket: {WEBSITE_MEDIA_BUCKET}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={String(val ?? '')}
                        onChange={(e) => {
                          const nextUrlVal = e.target.value;
                          const nextRow: Record<string, unknown> = {
                            ...editingRow,
                            [field.key]: nextUrlVal,
                          };
                          if (config.table === 'certificates' && field.key === 'file_url') {
                            const trimmed = nextUrlVal.trim();
                            if (
                              trimmed.startsWith('data:application/pdf') ||
                              /\.pdf(\?.*)?$/i.test(trimmed)
                            ) {
                              nextRow.file_type = 'pdf';
                            } else if (
                              /\.(png|jpe?g|webp|svg|avif)(\?.*)?$/i.test(trimmed) ||
                              trimmed.startsWith('data:image/')
                            ) {
                              nextRow.file_type = 'image';
                            }
                          }
                          setEditingRow(nextRow);
                        }}
                        placeholder={
                          field.type === 'video'
                            ? 'https://... or upload MP4/WebM to website-media'
                            : 'https://... or upload image/PDF to website-media'
                        }
                        className="flex-1 px-3.5 py-2 bg-[#F5F5F5] border border-gray-300 rounded-lg text-xs text-[#111111] focus:bg-white focus:border-[#111111]"
                      />
                      <label className="px-3.5 py-2 rounded-lg bg-[#111111] hover:bg-neutral-800 text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5">
                        <Upload className="w-3.5 h-3.5" />
                        <span>
                          {uploadingField === field.key
                            ? 'Uploading...'
                            : rawMediaUrl
                            ? field.type === 'video'
                              ? 'Replace Video'
                              : 'Replace File'
                            : field.type === 'video'
                            ? 'Upload Video'
                            : 'Upload File'}
                        </span>
                        <input
                          type="file"
                          accept={
                            field.type === 'video'
                              ? 'video/mp4,video/webm'
                              : 'image/png,image/jpeg,image/webp,image/svg+xml,application/pdf'
                          }
                          onChange={(e) =>
                            void handleFileUpload(
                              field,
                              e.target.files?.[0] || null
                            )
                          }
                          className="hidden"
                        />
                      </label>
                      {rawMediaUrl && (
                        <button
                          type="button"
                          onClick={() => void handleClearMediaField(field)}
                          title="Remove & delete from storage"
                          className="px-2.5 py-2 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-medium inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove</span>
                        </button>
                      )}
                    </div>

                    {resolvedPreviewUrl && (
                      <div className="p-2.5 rounded-xl bg-[#F5F5F5] border border-gray-200 flex items-center gap-3">
                        {isVideoMedia ? (
                          <video
                            src={resolvedPreviewUrl}
                            preload="none"
                            controls
                            muted
                            playsInline
                            className="h-24 w-40 rounded-lg object-cover bg-black border border-gray-300"
                          />
                        ) : isPdfMedia ? (
                          <div className="h-16 w-24 rounded-lg bg-white border border-gray-300 flex items-center justify-center text-xs font-mono text-gray-700">
                            PDF Document
                          </div>
                        ) : (
                          <OptimizedImage
                            src={resolvedPreviewUrl}
                            alt={field.label}
                            preferSmall
                            sizes="160px"
                            className="h-20 w-32 rounded-lg object-cover bg-white border border-gray-300"
                          />
                        )}
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="text-[11px] font-semibold text-gray-800">
                            Live Media Preview ({WEBSITE_MEDIA_BUCKET})
                          </p>
                          <p className="text-[10px] font-mono text-gray-500 truncate">
                            {resolvedPreviewUrl.startsWith('data:')
                              ? 'Inline encoded media asset'
                              : resolvedPreviewUrl}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                );
              }

              return (
                <div key={field.key}>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    {field.label} {field.required ? '*' : ''}
                  </label>
                  <input
                    type={field.type === 'number' ? 'number' : 'text'}
                    required={field.required}
                    placeholder={field.placeholder}
                    value={String(val ?? '')}
                    onChange={(e) => {
                      const nextVal =
                        field.type === 'number'
                          ? Number(e.target.value)
                          : e.target.value;
                      const updated: Record<string, unknown> = {
                        ...editingRow,
                        [field.key]: nextVal,
                      };
                      const slugField = config.fields.find(
                        (sf) => sf.slugFrom === field.key
                      );
                      if (
                        slugField &&
                        !editingRow.id &&
                        typeof nextVal === 'string'
                      ) {
                        updated[slugField.key] = generateSlug(nextVal);
                      }
                      setEditingRow(updated);
                    }}
                    className="w-full px-3.5 py-2 bg-[#F5F5F5] border border-gray-300 rounded-lg text-xs text-[#111111] focus:outline-none focus:bg-white focus:border-[#111111]"
                  />
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-gray-200">
            <button
              type="button"
              onClick={() => setEditingRow(null)}
              className="px-4 py-2 rounded-lg border border-gray-300 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-lg bg-[#111111] hover:bg-neutral-800 text-white font-semibold text-xs"
            >
              {saving ? 'Saving...' : `Save ${config.singular}`}
            </button>
          </div>
        </form>
      )}

      {/* Records Table */}
      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-xs">
        {loading ? (
          showSkeleton ? (
            <div className="p-4">
              <AdminTableSkeleton
                rows={6}
                columns={Math.max(3, Math.min(6, config.displayColumns.length))}
              />
            </div>
          ) : (
            <SectionPendingPlaceholder minHeightClass="min-h-[220px]" />
          )
        ) : filteredRows.length === 0 ? (
          <div className="p-8 text-center text-xs text-gray-500">
            No database records found in{' '}
            <code className="font-mono text-[#111111]">public.{config.table}</code>.
            Click &ldquo;Add {config.singular}&rdquo; above to create one.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-gray-200 bg-[#F5F5F5] text-gray-600 font-semibold uppercase text-[11px]">
                  {config.displayColumns.map((col) => (
                    <th key={col.key} className="py-3 px-4">
                      {col.label}
                    </th>
                  ))}
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {paginatedRows.map((row, localIdx) => {
                  const idx = pageOffset + localIdx;
                  const rowId = String(row.id || idx);
                  return (
                    <tr
                      key={rowId}
                      className="hover:bg-gray-50 transition-colors"
                    >
                      {config.displayColumns.map((col) => {
                        const cellVal =
                          row[col.key] ??
                          (col.key === 'name' ? row.title : undefined);
                        if (col.type === 'boolean') {
                          return (
                            <td key={col.key} className="py-3 px-4">
                              <button
                                type="button"
                                onClick={() =>
                                  col.key === 'is_published' &&
                                  void handleTogglePublished(row)
                                }
                                className={`px-2.5 py-1 rounded-md text-[10px] font-semibold uppercase ${
                                  cellVal
                                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                    : 'bg-gray-100 text-gray-600 border border-gray-200'
                                }`}
                              >
                                {col.key === 'is_published'
                                  ? cellVal
                                    ? 'Published'
                                    : 'Draft'
                                  : cellVal
                                  ? 'Yes'
                                  : 'No'}
                              </button>
                            </td>
                          );
                        }
                        return (
                          <td
                            key={col.key}
                            className="py-3 px-4 text-[#111111] font-medium max-w-xs truncate"
                          >
                            {String(cellVal ?? '—')}
                          </td>
                        );
                      })}
                      <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                        {supportsReorder && (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleReorder(idx, -1)}
                              disabled={idx === 0}
                              className="p-1.5 rounded border border-gray-200 bg-white hover:bg-gray-100 text-gray-700 disabled:opacity-30"
                              title="Move Up"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleReorder(idx, 1)}
                              disabled={idx === filteredRows.length - 1}
                              className="p-1.5 rounded border border-gray-200 bg-white hover:bg-gray-100 text-gray-700 disabled:opacity-30"
                              title="Move Down"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => setPreviewRow(row)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-gray-200 bg-white hover:bg-gray-100 text-gray-700 font-medium"
                          title="Preview"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Preview</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditorForRow(row)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-gray-300 bg-[#F5F5F5] hover:bg-[#111111] text-[#111111] hover:text-white font-medium transition"
                          title="Edit"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        {Boolean(row.id) && (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(String(row.id))}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-red-200 bg-red-50 hover:bg-red-600 text-red-700 hover:text-white font-medium transition"
                            title="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {!loading && filteredRows.length > ADMIN_LIST_PAGE_SIZE && (
          <div className="px-4 py-3 border-t border-gray-200 bg-[#FAFAFA] flex items-center justify-between text-xs text-gray-600">
            <span>
              Showing {pageOffset + 1}–{Math.min(pageOffset + ADMIN_LIST_PAGE_SIZE, filteredRows.length)} of{' '}
              {filteredRows.length}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="px-2.5 py-1 rounded border border-gray-300 bg-white text-[#111111] font-semibold disabled:opacity-40"
              >
                Prev
              </button>
              <span className="font-mono text-[11px]">
                Page {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="px-2.5 py-1 rounded border border-gray-300 bg-white text-[#111111] font-semibold disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// -----------------------------------------------------------------------------
// 2. Contact Inquiries Manager (Statuses: New, Contacted, In Progress,
//    Completed, Archived + Mark Important + Detail View + CSV Export)
// -----------------------------------------------------------------------------
const ENQUIRY_STATUS_OPTIONS: { value: EnquiryStatus; label: string }[] = [
  { value: 'new', label: 'New' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'archived', label: 'Archived' },
];

export function EnquiriesManager() {
  const [enquiries, setEnquiries] = useState<ContactEnquiry[]>([]);
  const [loading, setLoading] = useState(true);
  const showSkeleton = useDelayedSkeleton(loading, 160);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedEnquiry, setSelectedEnquiry] = useState<ContactEnquiry | null>(
    null
  );
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [notesDraft, setNotesDraft] = useState('');
  const [savingAction, setSavingAction] = useState(false);
  const [creatingOpen, setCreatingOpen] = useState(false);
  const [newForm, setNewForm] = useState({
    name: '',
    email: '',
    phone: '',
    company: '',
    service_interest: '',
    budget_range: '',
    message: '',
  });
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [enquiryPreviewUrl, setEnquiryPreviewUrl] = useState<string | null>(null);

  const loadEnquiries = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const { rows: data, error } = await fetchTableRowsWithStatus<ContactEnquiry>(
        'contact_enquiries',
        'created_at',
        false
      );
      setEnquiries(data);
      if (error) setErrorMsg(`Inquiries error: ${error}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load inquiries.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadEnquiries();
  }, [loadEnquiries]);

  useEffect(() => {
    let active = true;
    setEnquiryPreviewUrl(null);
    const rawPath = (selectedEnquiry?.attachment_url || '').trim();
    const attachName = (selectedEnquiry?.attachment_name || rawPath).toLowerCase();
    const isImage = /\.(png|jpe?g|webp)$/i.test(attachName);
    if (!rawPath || !isImage) return;

    if (rawPath.startsWith('https://') || rawPath.startsWith('http://')) {
      setEnquiryPreviewUrl(rawPath);
      return;
    }

    void getAdminPrivateFileSignedUrl(rawPath).then((res) => {
      if (active && res.ok && res.signedUrl) {
        setEnquiryPreviewUrl(res.signedUrl);
      }
    });
    return () => {
      active = false;
    };
  }, [selectedEnquiry]);

  const handleCreateEnquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setFeedbackMsg(null);
    if (
      newForm.name.trim().length < 2 ||
      !newForm.email.includes('@') ||
      newForm.message.trim().length < 5
    ) {
      setErrorMsg('Please enter a valid client name, email address, and message.');
      return;
    }
    setSavingAction(true);
    const res = await executeAdaptiveUpsert('contact_enquiries', {
      name: newForm.name.trim(),
      email: newForm.email.trim(),
      phone: newForm.phone.trim() || null,
      company: newForm.company.trim() || null,
      service_interest: newForm.service_interest.trim() || null,
      subject: newForm.service_interest.trim() || 'Manual Admin Enquiry',
      budget_range: newForm.budget_range.trim() || null,
      message: newForm.message.trim(),
      status: 'new',
      enquiry_status: 'new',
      is_important: false,
    });
    setSavingAction(false);
    if (!res.success) {
      setErrorMsg(res.error || 'Failed to log contact enquiry.');
      return;
    }
    await logStudioActivity('create', 'contact_enquiries', String(res.data?.id || ''));
    setNewForm({
      name: '',
      email: '',
      phone: '',
      company: '',
      service_interest: '',
      budget_range: '',
      message: '',
    });
    setCreatingOpen(false);
    setFeedbackMsg('New contact enquiry logged successfully.');
    await loadEnquiries();
  };

  const handleStatusChange = async (id: string, nextStatus: EnquiryStatus) => {
    setErrorMsg(null);
    setFeedbackMsg(null);
    const res = await executeAdaptiveUpsert(
      'contact_enquiries',
      { status: nextStatus, enquiry_status: nextStatus },
      id
    );
    if (!res.success) {
      setErrorMsg(res.error || 'Failed to update enquiry status.');
      return;
    }
    await logStudioActivity('update', 'contact_enquiries', id);
    await loadEnquiries();
    if (selectedEnquiry?.id === id) {
      setSelectedEnquiry({ ...selectedEnquiry, status: nextStatus });
    }
    setFeedbackMsg(`Enquiry status updated to "${nextStatus}".`);
  };

  const handleToggleImportant = async (enq: ContactEnquiry) => {
    setErrorMsg(null);
    const nextImportant = !enq.is_important;
    const res = await executeAdaptiveUpsert(
      'contact_enquiries',
      { ...enq, is_important: nextImportant },
      enq.id
    );
    if (!res.success) {
      setErrorMsg(res.error || 'Failed to update priority flag.');
      return;
    }
    await loadEnquiries();
    if (selectedEnquiry?.id === enq.id) {
      setSelectedEnquiry({ ...selectedEnquiry, is_important: nextImportant });
    }
  };

  const handleSaveNotes = async () => {
    if (!selectedEnquiry) return;
    setSavingAction(true);
    setErrorMsg(null);
    setFeedbackMsg(null);
    const res = await executeAdaptiveUpsert(
      'contact_enquiries',
      { ...selectedEnquiry, internal_notes: notesDraft, admin_notes: notesDraft },
      selectedEnquiry.id
    );
    setSavingAction(false);
    if (!res.success) {
      setErrorMsg(res.error || 'Failed to save admin notes.');
      return;
    }
    await logStudioActivity('update', 'contact_enquiries', selectedEnquiry.id);
    setSelectedEnquiry({ ...selectedEnquiry, internal_notes: notesDraft });
    setFeedbackMsg('Internal admin notes saved.');
    await loadEnquiries();
  };

  const handleDeleteEnquiry = async (id: string) => {
    setConfirmDeleteId(null);
    setErrorMsg(null);
    setFeedbackMsg(null);
    const target = enquiries.find((item) => item.id === id) || selectedEnquiry;
    if (
      target?.attachment_url &&
      !target.attachment_url.startsWith('http://') &&
      !target.attachment_url.startsWith('https://')
    ) {
      await deleteAdminRequestFile('', target.attachment_url).catch(() => {});
    }
    const res = await executeAdaptiveDelete('contact_enquiries', id);
    if (!res.success) {
      setErrorMsg(res.error || 'Failed to delete enquiry.');
      return;
    }
    await logStudioActivity('delete', 'contact_enquiries', id);
    if (selectedEnquiry?.id === id) setSelectedEnquiry(null);
    setFeedbackMsg('Contact enquiry permanently deleted.');
    await loadEnquiries();
  };

  const handleDownloadEnquiryAttachment = async (enq: ContactEnquiry) => {
    const rawPath = (enq.attachment_url || '').trim();
    if (!rawPath) return;
    setErrorMsg(null);
    setFeedbackMsg(null);

    if (rawPath.startsWith('https://') || rawPath.startsWith('http://')) {
      const dl = await triggerVerifiedDownload({
        title: enq.attachment_name || 'Enquiry Attachment',
        fileKind: 'Attachment',
        rawUrl: rawPath,
      });
      setFeedbackMsg(dl.message);
      return;
    }

    const signed = await getAdminPrivateFileSignedUrl(rawPath);
    if (!signed.ok || !signed.signedUrl) {
      setErrorMsg(signed.error || 'Unable to generate temporary signed URL for this attachment.');
      return;
    }
    const dl = await triggerVerifiedDownload({
      title: enq.attachment_name || rawPath.split('/').pop() || 'Enquiry Attachment',
      fileKind: 'Private Attachment',
      rawUrl: signed.signedUrl,
    });
    setFeedbackMsg(dl.message);
  };

  const handleExportCsv = () => {
    const csvContent = exportEnquiriesToCsv(enquiries);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `nitrox-inquiries-${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const filtered = enquiries.filter((e) => {
    const matchesStatus =
      statusFilter === 'all'
        ? true
        : statusFilter === 'important'
          ? Boolean(e.is_important)
          : e.status === statusFilter;
    if (!matchesStatus) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.trim().toLowerCase();
    return (
      (e.name || '').toLowerCase().includes(q) ||
      (e.email || '').toLowerCase().includes(q) ||
      (e.company || '').toLowerCase().includes(q) ||
      (e.service_interest || '').toLowerCase().includes(q) ||
      (e.message || '').toLowerCase().includes(q)
    );
  });

  const totalEnquiryPages = Math.max(1, Math.ceil(filtered.length / ADMIN_LIST_PAGE_SIZE));
  const safeEnquiryPage = Math.min(currentPage, totalEnquiryPages);
  const enquiryOffset = (safeEnquiryPage - 1) * ADMIN_LIST_PAGE_SIZE;
  const paginatedEnquiries = filtered.slice(
    enquiryOffset,
    enquiryOffset + ADMIN_LIST_PAGE_SIZE
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [statusFilter, searchQuery]);

  return (
    <div className="space-y-6 text-[#111111]" data-testid="studio-enquiries-manager">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-gray-200 rounded-xl p-5">
        <div>
          <h1 className="text-xl font-bold text-[#111111]">
            Contact Messages &amp; Inquiries
          </h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Create, search, triage, annotate, delete, and export incoming NITROX Technology client enquiries.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setCreatingOpen((prev) => !prev);
              setErrorMsg(null);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#164BFF] hover:bg-[#0E35C4] text-white font-semibold text-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{creatingOpen ? 'Close Form' : 'Log Enquiry'}</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#111111] hover:bg-neutral-800 text-white font-semibold text-xs cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Create Manual Contact Enquiry Form */}
      {creatingOpen && (
        <form
          onSubmit={handleCreateEnquiry}
          className="bg-white border border-[#164BFF]/40 rounded-xl p-5 space-y-4 shadow-xs"
        >
          <div className="flex items-center justify-between border-b border-gray-200 pb-3">
            <h2 className="text-sm font-bold text-[#111111]">
              Log New Contact Enquiry
            </h2>
            <button
              type="button"
              onClick={() => setCreatingOpen(false)}
              className="p-1 rounded hover:bg-gray-100 text-gray-500"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <input
              type="text"
              required
              placeholder="Client Name *"
              value={newForm.name}
              onChange={(e) => setNewForm((p) => ({ ...p, name: e.target.value }))}
              className="px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs text-[#111111]"
            />
            <input
              type="email"
              required
              placeholder="Client Email *"
              value={newForm.email}
              onChange={(e) => setNewForm((p) => ({ ...p, email: e.target.value }))}
              className="px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs text-[#111111]"
            />
            <input
              type="text"
              placeholder="Phone / WhatsApp"
              value={newForm.phone}
              onChange={(e) => setNewForm((p) => ({ ...p, phone: e.target.value }))}
              className="px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs text-[#111111]"
            />
            <input
              type="text"
              placeholder="Company / Organization"
              value={newForm.company}
              onChange={(e) => setNewForm((p) => ({ ...p, company: e.target.value }))}
              className="px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs text-[#111111]"
            />
            <input
              type="text"
              placeholder="Service Interest (e.g. Full-Stack Web)"
              value={newForm.service_interest}
              onChange={(e) =>
                setNewForm((p) => ({ ...p, service_interest: e.target.value }))
              }
              className="px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs text-[#111111]"
            />
            <input
              type="text"
              placeholder="Budget Range (e.g. $1,500 - $5,000)"
              value={newForm.budget_range}
              onChange={(e) =>
                setNewForm((p) => ({ ...p, budget_range: e.target.value }))
              }
              className="px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs text-[#111111]"
            />
          </div>
          <textarea
            rows={3}
            required
            placeholder="Project inquiry details or client message *"
            value={newForm.message}
            onChange={(e) => setNewForm((p) => ({ ...p, message: e.target.value }))}
            className="w-full px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs text-[#111111]"
          />
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreatingOpen(false)}
              className="px-3.5 py-2 rounded-lg border border-gray-300 bg-white text-xs font-semibold text-gray-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingAction}
              className="px-4 py-2 rounded-lg bg-[#111111] hover:bg-neutral-800 disabled:opacity-50 text-white text-xs font-semibold"
            >
              {savingAction ? 'Saving...' : 'Save Enquiry'}
            </button>
          </div>
        </form>
      )}

      {/* Status Filter Tabs + Search Input */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'all', label: `All (${enquiries.length})` },
            { id: 'new', label: 'New' },
            { id: 'contacted', label: 'Contacted' },
            { id: 'in_progress', label: 'In Progress' },
            { id: 'completed', label: 'Completed' },
            { id: 'archived', label: 'Archived' },
            { id: 'important', label: '★ Important' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setStatusFilter(t.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                statusFilter === t.id
                  ? 'bg-[#111111] text-white'
                  : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-50'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-64">
          <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search enquiries..."
            className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-white border border-gray-200 text-xs text-[#111111] focus:outline-none focus:border-[#164BFF]"
          />
        </div>
      </div>

      {feedbackMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            {feedbackMsg}
          </span>
          <button
            type="button"
            onClick={() => setFeedbackMsg(null)}
            className="underline font-semibold"
          >
            Dismiss
          </button>
        </div>
      )}

      {confirmDeleteId && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-300 flex items-center justify-between gap-3 text-xs text-red-800">
          <span>Are you sure you want to permanently delete this contact message?</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmDeleteId(null)}
              className="px-3 py-1 rounded border border-gray-300 bg-white text-gray-700 font-semibold"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleDeleteEnquiry(confirmDeleteId)}
              className="px-3 py-1 rounded bg-red-600 text-white font-semibold"
            >
              Confirm Delete
            </button>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadEnquiries()}
            className="px-2.5 py-1 rounded-lg bg-red-100 text-red-800 font-semibold text-[11px]"
          >
            Retry
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Inquiries List */}
        <div className="lg:col-span-7 bg-white border border-gray-200 rounded-xl overflow-hidden">
          {loading ? (
            showSkeleton ? (
              <div className="p-4">
                <AdminTableSkeleton rows={6} columns={3} testId="nitrox-skeleton-admin-enquiries" />
              </div>
            ) : (
              <SectionPendingPlaceholder minHeightClass="min-h-[240px]" />
            )
          ) : filtered.length === 0 ? (
            <div className="p-8 text-center text-xs text-gray-500">
              No inquiries match the selected filter.
            </div>
          ) : (
            <div className="divide-y divide-gray-200">
              {paginatedEnquiries.map((enq) => (
                <div
                  key={enq.id}
                  onClick={() => {
                    setSelectedEnquiry(enq);
                    setNotesDraft(enq.internal_notes || '');
                  }}
                  className={`p-4 cursor-pointer transition-colors flex items-start justify-between gap-4 ${
                    selectedEnquiry?.id === enq.id
                      ? 'bg-[#F5F5F5]'
                      : 'hover:bg-gray-50'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleToggleImportant(enq);
                        }}
                        className={
                          enq.is_important
                            ? 'text-amber-500'
                            : 'text-gray-300 hover:text-amber-400'
                        }
                        title="Mark Important"
                      >
                        <Star className="w-4 h-4 fill-current" />
                      </button>
                      <span className="text-sm font-bold text-[#111111] truncate">
                        {enq.name}
                      </span>
                      <span className="text-[10px] font-mono font-semibold uppercase text-gray-600">
                        · {enq.status}
                      </span>
                    </div>
                    <p className="text-xs text-gray-600 font-mono truncate">
                      {enq.email} {enq.company ? `· ${enq.company}` : ''}
                    </p>
                    <p className="text-xs text-gray-700 line-clamp-2">
                      {enq.message}
                    </p>
                  </div>

                  <span className="text-[10px] font-mono text-gray-500 shrink-0 tabular-nums">
                    {new Date(enq.created_at).toLocaleDateString()}
                  </span>
                </div>
              ))}
            </div>
          )}
          {!loading && filtered.length > ADMIN_LIST_PAGE_SIZE && (
            <div className="px-4 py-3 border-t border-gray-200 bg-[#FAFAFA] flex items-center justify-between text-xs text-gray-600">
              <span>
                Showing {enquiryOffset + 1}–{Math.min(enquiryOffset + ADMIN_LIST_PAGE_SIZE, filtered.length)} of{' '}
                {filtered.length}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safeEnquiryPage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="px-2.5 py-1 rounded border border-gray-300 bg-white text-[#111111] font-semibold disabled:opacity-40"
                >
                  Prev
                </button>
                <span className="font-mono text-[11px]">
                  {safeEnquiryPage} / {totalEnquiryPages}
                </span>
                <button
                  type="button"
                  disabled={safeEnquiryPage >= totalEnquiryPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalEnquiryPages, p + 1))}
                  className="px-2.5 py-1 rounded border border-gray-300 bg-white text-[#111111] font-semibold disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Selected Inquiry Detail Inspector */}
        <div className="lg:col-span-5">
          {selectedEnquiry ? (
            <div className="bg-white border border-gray-300 rounded-xl p-6 space-y-4 shadow-xs">
              <div className="flex items-start justify-between gap-2 border-b border-gray-200 pb-3">
                <div className="min-w-0">
                  <h2 className="text-lg font-bold text-[#111111] truncate">
                    {selectedEnquiry.name}
                  </h2>
                  <a
                    href={`mailto:${encodeURIComponent(selectedEnquiry.email)}?subject=${encodeURIComponent(`Re: NITROX Technology Inquiry`)}`}
                    className="text-xs font-mono text-[#164BFF] hover:underline truncate block"
                  >
                    {selectedEnquiry.email}
                  </a>
                </div>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(selectedEnquiry.id)}
                  className="p-1.5 rounded bg-red-50 text-red-600 hover:bg-red-100 border border-red-200 cursor-pointer"
                  title="Delete Inquiry"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-gray-500 block">Phone:</span>
                  <span className="text-[#111111] font-medium">
                    {selectedEnquiry.phone || '—'}
                  </span>
                </div>
                <div>
                  <span className="text-gray-500 block">Company:</span>
                  <span className="text-[#111111] font-medium">
                    {selectedEnquiry.company || '—'}
                    {selectedEnquiry.country ? ` · ${selectedEnquiry.country}` : ''}
                  </span>
                </div>
                <div>
                  <span className="text-gray-500 block">Service:</span>
                  <span className="text-[#111111] font-medium">
                    {selectedEnquiry.service_interest ||
                      selectedEnquiry.subject ||
                      '—'}
                  </span>
                </div>
                <div>
                  <span className="text-gray-500 block">Budget / Timeline:</span>
                  <span className="text-[#111111] font-medium">
                    {selectedEnquiry.budget_range || '—'}{' '}
                    {selectedEnquiry.project_timeline
                      ? `(${selectedEnquiry.project_timeline})`
                      : ''}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Update Status
                </label>
                <select
                  value={selectedEnquiry.status}
                  onChange={(e) =>
                    void handleStatusChange(
                      selectedEnquiry.id,
                      e.target.value as EnquiryStatus
                    )
                  }
                  className="w-full px-3 py-2 bg-[#F5F5F5] border border-gray-300 rounded-lg text-xs text-[#111111]"
                >
                  {ENQUIRY_STATUS_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="p-3.5 rounded-xl bg-[#F5F5F5] border border-gray-200 text-xs text-[#111111] whitespace-pre-wrap leading-relaxed">
                {selectedEnquiry.message}
              </div>

              {selectedEnquiry.attachment_url && (
                <div className="p-3.5 rounded-xl bg-[#EEF3FD] border border-[#164BFF]/25 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <span className="text-[10px] font-mono font-semibold uppercase text-[#164BFF] block">
                        Private Attachment · {new Date(selectedEnquiry.created_at).toLocaleString()}
                      </span>
                      <span className="font-semibold text-[#111111] truncate block">
                        {selectedEnquiry.attachment_name ||
                          selectedEnquiry.attachment_url.split('/').pop() ||
                          'Reference Attachment'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDownloadEnquiryAttachment(selectedEnquiry)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#164BFF] hover:bg-[#0E35C4] text-white font-semibold shrink-0 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download</span>
                    </button>
                  </div>
                  {enquiryPreviewUrl && (
                    <div className="rounded-lg overflow-hidden border border-[#164BFF]/20 bg-white">
                      <img
                        src={enquiryPreviewUrl}
                        alt={selectedEnquiry.attachment_name || 'Private enquiry image preview'}
                        className="w-full max-h-48 object-contain bg-[#F8FAFC]"
                      />
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-gray-700">
                  Internal Admin Notes
                </label>
                <textarea
                  rows={3}
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  className="w-full px-3 py-2 bg-[#F5F5F5] border border-gray-300 rounded-lg text-xs text-[#111111]"
                />
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={savingAction}
                    onClick={() => void handleSaveNotes()}
                    className="px-4 py-1.5 rounded-lg bg-[#111111] hover:bg-neutral-800 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                  >
                    {savingAction ? 'Saving...' : 'Save Notes'}
                  </button>
                  <a
                    href={`mailto:${encodeURIComponent(selectedEnquiry.email)}?subject=${encodeURIComponent('Re: Your Inquiry with NITROX Technology')}`}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#164BFF] hover:underline"
                  >
                    <span>Reply via Email</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-white border border-gray-200 rounded-xl p-8 text-center text-xs text-gray-500">
              Select a contact message on the left to inspect its full details, status, and notes.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// -----------------------------------------------------------------------------
// 3. Media Library & Multi-Bucket Asset Manager
// -----------------------------------------------------------------------------
const STORAGE_BUCKETS = [
  {
    id: WEBSITE_MEDIA_BUCKET,
    label: 'Website Media — Public Images, Videos & Approved Files (website-media)',
    public: true,
  },
  { id: 'public-assets', label: 'Public Assets (public-assets)', public: true },
  { id: 'project-assets', label: 'Project Assets & Releases (project-assets)', public: true },
  { id: 'design-library', label: 'Design Library (design-library)', public: true },
  { id: 'model-library', label: '3D Model Library (model-library)', public: true },
  {
    id: 'private-attachments',
    label: 'Private Attachments (private-attachments)',
    public: false,
  },
];

const MEDIA_FOLDERS = [
  { id: 'all', label: 'All Folders' },
  { id: 'projects', label: 'Projects Media' },
  { id: 'services', label: 'Services Media' },
  { id: 'deliverables', label: 'Client Deliverables' },
  { id: 'documents', label: 'PDFs & Project Files' },
  { id: 'uploads', label: 'General Uploads' },
] as const;

export function AssetLibraryManager({
  userRole = 'super_admin',
}: {
  userRole?: StudioAdminRole;
} = {}) {
  const { settings, projects, demoProjects, services, teamMembers, testimonials, videoAnimations, sectionMedia, refreshBundle } =
    useSite();
  const isSuperAdmin = userRole === 'super_admin';
  const availableBuckets = isSuperAdmin
    ? STORAGE_BUCKETS
    : STORAGE_BUCKETS.filter((b) => b.public);

  const [assets, setAssets] = useState<AssetLibraryItem[]>([]);
  const [loadingAssets, setLoadingAssets] = useState(true);
  const showAssetsSkeleton = useDelayedSkeleton(loadingAssets, 160);
  const [selectedBucket, setSelectedBucket] = useState<string>(WEBSITE_MEDIA_BUCKET);
  const [selectedFolder, setSelectedFolder] = useState<string>('projects');
  const [filterFolder, setFilterFolder] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [visibility, setVisibility] = useState<AssetVisibility>('public');
  const [title, setTitle] = useState('');
  const [assetDescription, setAssetDescription] = useState('');
  const [assetAltText, setAssetAltText] = useState('');
  const [uploading, setUploading] = useState(false);
  const [replacingId, setReplacingId] = useState<string | null>(null);
  const [confirmDeleteAsset, setConfirmDeleteAsset] = useState<AssetLibraryItem | null>(null);
  const [editingAsset, setEditingAsset] = useState<AssetLibraryItem | null>(null);
  const [previewAsset, setPreviewAsset] = useState<{
    asset: AssetLibraryItem;
    url: string;
    usedIn: string[];
  } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [assetError, setAssetError] = useState<string | null>(null);

  const loadAssets = useCallback(async () => {
    setLoadingAssets(true);
    setAssetError(null);
    try {
      const { rows: data, error } = await fetchTableRowsWithStatus<AssetLibraryItem>(
        'asset_library',
        'created_at',
        false
      );
      const scoped = isSuperAdmin
        ? data
        : data.filter((item) => {
            if (item.visibility === 'private') return false;
            const bucket = normalizeBucketId(item.bucket_name || WEBSITE_MEDIA_BUCKET, false);
            return isAuthorizedDepartmentMediaPath(bucket, item.storage_path || '', false);
          });
      setAssets(scoped);
      if (error) setAssetError(`Storage index notice: ${error}`);
    } catch (err) {
      setAssetError(err instanceof Error ? err.message : 'Unable to load assets.');
    } finally {
      setLoadingAssets(false);
    }
  }, [isSuperAdmin]);

  useEffect(() => {
    void loadAssets();
  }, [loadAssets]);

  const handleUpload = async (file: File | null) => {
    if (!file) return;
    setUploading(true);
    setFeedback(null);
    setAssetError(null);

    const bucketInfo = availableBuckets.find((b) => b.id === selectedBucket);
    const isPub = isSuperAdmin
      ? bucketInfo
        ? bucketInfo.public
        : visibility === 'public'
      : true;
    const targetBucket = normalizeBucketId(selectedBucket, !isPub);
    const folderSafe = selectedFolder.replace(/[^a-z0-9_-]/gi, '').toLowerCase() || 'uploads';

    if (!isSuperAdmin && !isAuthorizedDepartmentMediaPath(targetBucket, `${folderSafe}/${file.name}`, false)) {
      setUploading(false);
      setAssetError('Permission denied: Uploads to restricted buckets or protected system folders require Main Super Admin.');
      return;
    }

    const uploadRes = await uploadMediaWithFallback(file, {
      preferredBucket: targetBucket,
      folder: folderSafe,
      isPrivate: !isPub,
      maxSizeMb: 100,
    });

    if (!uploadRes.success) {
      setUploading(false);
      setAssetError(uploadRes.error || 'Upload failed.');
      return;
    }

    const bucketUsed = uploadRes.bucketUsed || targetBucket;
    const storagePath = uploadRes.storagePath || `${folderSafe}/${file.name}`;
    const publicUrl = isPub ? uploadRes.publicUrl || null : null;

    const dbRes = await executeAdaptiveUpsert('asset_library', {
      title: title.trim() || file.name,
      name: title.trim() || file.name,
      description: assetDescription.trim(),
      alt_text: assetAltText.trim() || title.trim() || file.name,
      file_name: file.name,
      bucket_name: bucketUsed,
      bucket_id: bucketUsed,
      storage_path: storagePath,
      file_path: storagePath,
      folder: folderSafe,
      department_role: userRole,
      public_url: publicUrl,
      file_url: publicUrl || storagePath,
      mime_type: file.type || 'application/octet-stream',
      file_size_bytes: file.size,
      file_size: file.size,
      category: folderSafe,
      tags: [folderSafe, userRole],
      visibility: isPub ? 'public' : 'private',
      is_public: isPub,
    });

    setUploading(false);
    if (!dbRes.success) {
      if (uploadRes.publicUrl) {
        await deleteMediaFromStorage(uploadRes.publicUrl, uploadRes.storagePath);
      }
      setAssetError(dbRes.error || 'Uploaded file, but failed to index in Asset Library.');
      return;
    }

    await logStudioActivity('create', 'asset_library', String(dbRes.data?.id || ''), {
      bucket: bucketUsed,
      folder: folderSafe,
      file_name: file.name,
      role: userRole,
    });
    setTitle('');
    setAssetDescription('');
    setAssetAltText('');
    setFeedback(
      `File uploaded to "${bucketUsed}/${folderSafe}" and indexed in Media Library.`
    );
    await loadAssets();
    await refreshBundle({ silent: true });
  };

  const handleSaveAssetEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAsset) return;
    const normalizedBucket = normalizeBucketId(
      editingAsset.bucket_name || WEBSITE_MEDIA_BUCKET,
      editingAsset.visibility === 'private'
    );
    if (
      !isSuperAdmin &&
      !isAuthorizedDepartmentMediaPath(normalizedBucket, editingAsset.storage_path || '', false)
    ) {
      setAssetError('Permission denied: Protected system/brand assets cannot be edited by Department Admins.');
      return;
    }

    const dbRes = await executeAdaptiveUpsert(
      'asset_library',
      {
        ...editingAsset,
        name: editingAsset.title,
      },
      editingAsset.id
    );
    if (!dbRes.success) {
      setAssetError(dbRes.error || 'Failed to save metadata.');
      return;
    }
    await logStudioActivity('update', 'asset_library', editingAsset.id, {
      action: 'edit_metadata',
      title: editingAsset.title,
      role: userRole,
    });
    setEditingAsset(null);
    setFeedback(`Updated metadata for "${editingAsset.title}".`);
    await loadAssets();
    await refreshBundle({ silent: true });
  };

  const handleReplaceAsset = async (
    asset: AssetLibraryItem,
    file: File | null
  ) => {
    if (!file) return;
    setReplacingId(asset.id);
    setFeedback(null);
    setAssetError(null);

    const isPub = isSuperAdmin ? asset.visibility !== 'private' : true;
    const targetBucket = normalizeBucketId(
      asset.bucket_name || WEBSITE_MEDIA_BUCKET,
      !isPub
    );
    const folderFromPath =
      (asset.storage_path || '').includes('/')
        ? (asset.storage_path || '').split('/')[0]
        : 'uploads';

    if (
      !isSuperAdmin &&
      !isAuthorizedDepartmentMediaPath(targetBucket, asset.storage_path || `${folderFromPath}/${file.name}`, false)
    ) {
      setReplacingId(null);
      setAssetError('Permission denied: Protected system/brand assets can only be replaced by Main Super Admin.');
      return;
    }

    const previousUrl =
      asset.public_url ||
      ((asset as unknown as Record<string, unknown>).file_url as string) ||
      `${targetBucket}/${asset.storage_path}`;

    const uploadRes = await uploadMediaWithFallback(file, {
      preferredBucket: targetBucket,
      folder: folderFromPath || 'uploads',
      isPrivate: !isPub,
      maxSizeMb: 100,
    });

    if (!uploadRes.success) {
      setReplacingId(null);
      setAssetError(uploadRes.error || 'Replacement upload failed.');
      return;
    }

    const bucketUsed = uploadRes.bucketUsed || targetBucket;
    const storagePath = uploadRes.storagePath || `${folderFromPath}/${file.name}`;
    const publicUrl = isPub ? uploadRes.publicUrl || null : null;

    const dbRes = await executeAdaptiveUpsert(
      'asset_library',
      {
        ...asset,
        file_name: file.name,
        bucket_name: bucketUsed,
        bucket_id: bucketUsed,
        storage_path: storagePath,
        file_path: storagePath,
        public_url: publicUrl,
        file_url: publicUrl || storagePath,
        mime_type: file.type || asset.mime_type || 'application/octet-stream',
        file_size_bytes: file.size,
        file_size: file.size,
      },
      asset.id
    );

    setReplacingId(null);
    if (!dbRes.success) {
      if (uploadRes.publicUrl) await deleteMediaFromStorage(uploadRes.publicUrl);
      setAssetError(dbRes.error || 'Failed to update replaced asset record.');
      return;
    }

    // Delete replaced Storage object ONLY after DB save succeeded
    if (previousUrl && previousUrl !== (publicUrl || storagePath)) {
      await deleteMediaFromStorage(previousUrl);
    }

    await logStudioActivity('update', 'asset_library', asset.id, {
      action: 'replace_media',
      bucket: bucketUsed,
      file_name: file.name,
      role: userRole,
    });
    setFeedback(`Replaced "${asset.title}" in "${bucketUsed}".`);
    await loadAssets();
    await refreshBundle({ silent: true });
  };

  const handleOpenAsset = async (asset: AssetLibraryItem) => {
    const normalizedBucket = normalizeBucketId(
      asset.bucket_name || WEBSITE_MEDIA_BUCKET,
      asset.visibility === 'private'
    );
    const res = await triggerVerifiedDownload({
      title: asset.title || asset.file_name,
      fileKind: (asset.file_name || '').toLowerCase().endsWith('.apk') ? 'APK' : 'ZIP',
      rawUrl:
        asset.public_url ||
        ((asset as unknown as Record<string, unknown>).file_url as string | null),
      bucketName: normalizedBucket,
      storagePath: asset.storage_path,
      fileSizeLabel: `${((asset.file_size_bytes || 0) / 1024).toFixed(1)} KB`,
    });
    setFeedback(res.message);
  };

  const handleCopyUrl = async (asset: AssetLibraryItem, resolvedUrl: string) => {
    if (!resolvedUrl) return;
    try {
      await navigator.clipboard.writeText(resolvedUrl);
      setCopiedId(asset.id);
      setFeedback(`Copied media URL for "${asset.title}" — paste into any Project or Service.`);
      window.setTimeout(() => setCopiedId((prev) => (prev === asset.id ? null : prev)), 2500);
    } catch {
      setFeedback(`Media URL: ${resolvedUrl}`);
    }
  };

  const handleDeleteAsset = async (asset: AssetLibraryItem) => {
    setConfirmDeleteAsset(null);
    const normalizedBucket = normalizeBucketId(
      asset.bucket_name || WEBSITE_MEDIA_BUCKET,
      asset.visibility === 'private'
    );

    if (
      !isSuperAdmin &&
      !isAuthorizedDepartmentMediaPath(normalizedBucket, asset.storage_path || '', true)
    ) {
      setAssetError(
        'Permission denied: Protected system, brand, homepage hero, and team media cannot be deleted by Department Admins.'
      );
      return;
    }

    // Delete DB record first before removing Storage object
    const delRes = await executeAdaptiveDelete('asset_library', asset.id);
    if (!delRes.success) {
      setAssetError(delRes.error || 'Unable to delete asset record.');
      return;
    }
    await deleteMediaFromStorage(normalizedBucket, asset.storage_path);
    if (asset.public_url) {
      await deleteMediaFromStorage(asset.public_url);
    }
    await logStudioActivity('delete', 'asset_library', asset.id, {
      title: asset.title,
      bucket: normalizedBucket,
      storage_path: asset.storage_path,
      role: userRole,
    });
    setFeedback(`Deleted "${asset.title}" from ${normalizedBucket}.`);
    await loadAssets();
    await refreshBundle({ silent: true });
  };

  const filteredAssets = assets.filter((asset) => {
    const folderTag = (
      ((asset as unknown as Record<string, unknown>).folder as string) ||
      asset.category ||
      (asset.storage_path || '').split('/')[0] ||
      'uploads'
    ).toLowerCase();
    if (filterFolder !== 'all' && !folderTag.includes(filterFolder)) {
      return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      return (
        (asset.title || '').toLowerCase().includes(q) ||
        (asset.file_name || '').toLowerCase().includes(q) ||
        folderTag.includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-6 text-[#111111]">
      <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-3">
        <div>
          <h1 className="text-xl font-bold text-[#111111]">
            Media &amp; File Manager
          </h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Upload, organize, copy URLs for Projects &amp; Services, replace, and manage authorized images, videos, PDFs, and project archives in{' '}
            <code className="font-mono text-[#111111]">website-media</code>.
            {!isSuperAdmin && (
              <span>
                {' '}Protected brand, system, homepage hero, team, and private enquiry buckets remain Main Super Admin exclusive.
              </span>
            )}
          </p>
        </div>
        <div className="p-3.5 rounded-xl bg-[#F4F7FF] border border-[#164BFF]/20">
          <p className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#164BFF] mb-2">
            Recommended Media Specifications
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 text-[11px]">
            <div className="p-2 rounded-lg bg-white border border-gray-200">
              <p className="font-bold text-[#111111]">Hero Images</p>
              <p className="text-gray-500 font-mono">1920×1080 WebP</p>
            </div>
            <div className="p-2 rounded-lg bg-white border border-gray-200">
              <p className="font-bold text-[#111111]">Project Thumbnails</p>
              <p className="text-gray-500 font-mono">1200×800 WebP</p>
            </div>
            <div className="p-2 rounded-lg bg-white border border-gray-200">
              <p className="font-bold text-[#111111]">Project Videos</p>
              <p className="text-gray-500 font-mono">MP4 H.264</p>
            </div>
            <div className="p-2 rounded-lg bg-white border border-gray-200">
              <p className="font-bold text-[#111111]">Service Images</p>
              <p className="text-gray-500 font-mono">1200×900 WebP</p>
            </div>
            <div className="p-2 rounded-lg bg-white border border-gray-200">
              <p className="font-bold text-[#111111]">Documents</p>
              <p className="text-gray-500 font-mono">PDF</p>
            </div>
            <div className="p-2 rounded-lg bg-white border border-gray-200">
              <p className="font-bold text-[#111111]">Project Files</p>
              <p className="text-gray-500 font-mono">ZIP / APK</p>
            </div>
            <div className="p-2 rounded-lg bg-white border border-gray-200">
              <p className="font-bold text-[#111111]">Logos</p>
              <p className="text-gray-500 font-mono">SVG / PNG</p>
            </div>
          </div>
        </div>
      </div>

      {confirmDeleteAsset && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-300 flex items-center justify-between gap-3 text-xs text-red-800">
          <span>
            Confirm permanent deletion of <strong>{confirmDeleteAsset.title}</strong> from storage?
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmDeleteAsset(null)}
              className="px-3 py-1 rounded border border-gray-300 bg-white text-gray-700 font-semibold"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleDeleteAsset(confirmDeleteAsset)}
              className="px-3 py-1 rounded bg-red-600 text-white font-semibold"
            >
              Confirm Delete
            </button>
          </div>
        </div>
      )}

      {/* Upload Box */}
      <div className="bg-white border border-gray-200 rounded-xl p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Asset Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Project Cover or Service Brochure PDF"
              className="w-full px-3.5 py-2 bg-[#F5F5F5] border border-gray-300 rounded-lg text-xs text-[#111111]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Organize Folder
            </label>
            <select
              value={selectedFolder}
              onChange={(e) => setSelectedFolder(e.target.value)}
              className="w-full px-3.5 py-2 bg-[#F5F5F5] border border-gray-300 rounded-lg text-xs text-[#111111]"
            >
              {MEDIA_FOLDERS.filter((f) => f.id !== 'all').map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label} ({f.id}/)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Target Storage Bucket
            </label>
            <select
              value={selectedBucket}
              onChange={(e) => setSelectedBucket(e.target.value)}
              className="w-full px-3.5 py-2 bg-[#F5F5F5] border border-gray-300 rounded-lg text-xs text-[#111111]"
            >
              {availableBuckets.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Access Mode
            </label>
            <select
              value={isSuperAdmin ? visibility : 'public'}
              disabled={!isSuperAdmin}
              onChange={(e) =>
                setVisibility(e.target.value as AssetVisibility)
              }
              className="w-full px-3.5 py-2 bg-[#F5F5F5] border border-gray-300 rounded-lg text-xs text-[#111111] disabled:opacity-70"
            >
              <option value="public">Public Asset (website-media)</option>
              {isSuperAdmin && (
                <option value="private">Private (Signed Link Only)</option>
              )}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Media Description
            </label>
            <input
              type="text"
              value={assetDescription}
              onChange={(e) => setAssetDescription(e.target.value)}
              placeholder="Brief usage notes for this media asset..."
              className="w-full px-3.5 py-2 bg-[#F5F5F5] border border-gray-300 rounded-lg text-xs text-[#111111]"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Alt Text (SEO &amp; Accessibility)
            </label>
            <input
              type="text"
              value={assetAltText}
              onChange={(e) => setAssetAltText(e.target.value)}
              placeholder="Descriptive alt text..."
              className="w-full px-3.5 py-2 bg-[#F5F5F5] border border-gray-300 rounded-lg text-xs text-[#111111]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <label className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#111111] hover:bg-neutral-800 text-white font-semibold text-xs cursor-pointer">
            <Upload className="w-4 h-4" />
            <span>{uploading ? 'Uploading media...' : 'Select & Upload File (Image, Video, PDF, ZIP, APK)'}</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml,video/mp4,video/webm,application/pdf,application/zip,.zip,.apk"
              onChange={(e) => void handleUpload(e.target.files?.[0] || null)}
              className="hidden"
            />
          </label>
          {feedback && (
            <span className="text-xs text-emerald-700 flex items-center gap-1.5 font-medium">
              <CheckCircle2 className="w-4 h-4" />
              {feedback}
            </span>
          )}
        </div>
      </div>

      {/* Folder Organization & Search Toolbar */}
      <div className="bg-white border border-gray-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {MEDIA_FOLDERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilterFolder(f.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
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
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter media by name or folder..."
            className="pl-8 pr-3 py-1.5 bg-[#F5F5F5] border border-gray-300 rounded-lg text-xs text-[#111111] w-full sm:w-56"
          />
        </div>
      </div>

      {assetError && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center justify-between gap-3">
          <span>{assetError}</span>
          <button
            type="button"
            onClick={() => void loadAssets()}
            className="px-2.5 py-1 rounded-lg bg-red-100 text-red-800 font-semibold text-[11px]"
          >
            Retry
          </button>
        </div>
      )}

      {/* Assets Grid */}
      {loadingAssets ? (
        showAssetsSkeleton ? (
          <AdminCardsGridSkeleton count={6} testId="nitrox-skeleton-admin-assets" />
        ) : (
          <SectionPendingPlaceholder minHeightClass="min-h-[240px]" />
        )
      ) : filteredAssets.length === 0 ? (
        <div className="bg-white border border-gray-200 rounded-xl p-8 text-center text-xs text-gray-500">
          No media assets match this folder or filter. Use the upload box above to store images, videos, PDFs, or project files in{' '}
          <code className="font-mono text-[#111111]">website-media</code>.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredAssets.map((asset) => {
            const normalizedBucket = normalizeBucketId(
              asset.bucket_name || WEBSITE_MEDIA_BUCKET,
              asset.visibility === 'private'
            );
            const rawAssetUrl =
              asset.public_url ||
              ((asset as unknown as Record<string, unknown>).file_url as string) ||
              asset.storage_path ||
              '';
            const previewUrl =
              asset.visibility === 'private'
                ? ''
                : resolveWebsiteMediaUrl(rawAssetUrl, normalizedBucket);
            const isVideo =
              asset.mime_type?.startsWith('video/') ||
              previewUrl.startsWith('data:video/') ||
              /\.(mp4|webm)(\?.*)?$/i.test(previewUrl);
            const isImage =
              asset.mime_type?.startsWith('image/') ||
              previewUrl.startsWith('data:image/') ||
              /\.(png|jpe?g|webp|svg|gif)(\?.*)?$/i.test(previewUrl);
            const canDeleteThisAsset =
              isSuperAdmin ||
              isAuthorizedDepartmentMediaPath(normalizedBucket, asset.storage_path || '', true);

            return (
              <div
                key={asset.id}
                className="bg-white border border-gray-200 rounded-xl p-4 flex flex-col justify-between space-y-3 shadow-xs"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[10px] font-mono">
                    <span className="px-2 py-0.5 rounded bg-gray-100 text-gray-800 border border-gray-200 truncate max-w-[160px]">
                      {normalizedBucket}/{(asset.storage_path || '').split('/')[0] || 'uploads'}
                    </span>
                    <span className="inline-flex items-center gap-1 text-gray-600">
                      {asset.visibility === 'private' ? (
                        <>
                          <Lock className="w-3 h-3 text-amber-600" />
                          <span>Private</span>
                        </>
                      ) : (
                        <>
                          <Globe className="w-3 h-3 text-emerald-600" />
                          <span>Public</span>
                        </>
                      )}
                    </span>
                  </div>

                  {previewUrl && isVideo ? (
                    <video
                      src={previewUrl}
                      preload="none"
                      controls
                      muted
                      playsInline
                      className="w-full h-32 object-cover rounded-lg bg-black border border-gray-200"
                    />
                  ) : previewUrl && isImage ? (
                    <OptimizedImage
                      src={previewUrl}
                      alt={asset.title}
                      preferSmall
                      sizes="(max-width: 768px) 100vw, 320px"
                      className="w-full h-32 object-cover rounded-lg bg-[#F5F5F5] border border-gray-200"
                    />
                  ) : (
                    <div className="w-full h-24 rounded-lg bg-[#F5F5F5] border border-gray-200 flex items-center justify-center text-gray-400">
                      <FileText className="w-7 h-7" />
                    </div>
                  )}

                  <h3 className="text-sm font-bold text-[#111111] truncate">
                    {asset.title}
                  </h3>
                  {asset.description && (
                    <p className="text-[11px] text-gray-600 line-clamp-2">
                      {asset.description}
                    </p>
                  )}
                  <p className="text-[11px] font-mono text-gray-500 truncate">
                    {extractFileFormatLabel(asset.mime_type, previewUrl || asset.file_name)} •{' '}
                    {formatFileSizeLabel(asset.file_size_bytes)} •{' '}
                    {new Date(asset.created_at).toLocaleDateString()}
                  </p>
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {computeMediaUsageLocations(asset, {
                      settings,
                      projects,
                      demoProjects,
                      services,
                      teamMembers,
                      testimonials,
                      videoAnimations,
                      sectionMedia,
                    })
                      .slice(0, 2)
                      .map((loc) => (
                        <span
                          key={loc}
                          className="px-2 py-0.5 rounded bg-[#F4F7FF] text-[#164BFF] text-[10px] font-medium truncate max-w-[180px]"
                        >
                          {loc}
                        </span>
                      ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between pt-2 border-t border-gray-200 gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewAsset({
                          asset,
                          url: previewUrl || rawAssetUrl,
                          usedIn: computeMediaUsageLocations(asset, {
                            settings,
                            projects,
                            demoProjects,
                            services,
                            teamMembers,
                            testimonials,
                            videoAnimations,
                            sectionMedia,
                          }),
                        })
                      }
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#111111] hover:underline"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Preview</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingAsset({ ...asset })}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-gray-700 hover:text-[#111111]"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleOpenAsset(asset)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#111111] hover:underline"
                    >
                      <span>Open</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                    {previewUrl && (
                      <button
                        type="button"
                        onClick={() => void handleCopyUrl(asset, previewUrl)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#164BFF] hover:underline"
                        title="Copy media URL to attach to Projects or Services"
                      >
                        <Copy className="w-3 h-3" />
                        <span>{copiedId === asset.id ? 'Copied!' : 'Copy URL'}</span>
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <label
                      title="Replace media file in website-media"
                      className="px-2 py-1 rounded border border-gray-300 bg-[#F5F5F5] hover:bg-gray-200 text-[11px] font-medium text-[#111111] cursor-pointer inline-flex items-center gap-1"
                    >
                      <Upload className="w-3 h-3" />
                      <span>{replacingId === asset.id ? '...' : 'Replace'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/svg+xml,video/mp4,video/webm,application/pdf,application/zip,.zip,.apk"
                        onChange={(e) =>
                          void handleReplaceAsset(asset, e.target.files?.[0] || null)
                        }
                        className="hidden"
                      />
                    </label>
                    {canDeleteThisAsset && (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteAsset(asset)}
                        aria-label={`Delete ${asset.title}`}
                        className="p-1.5 rounded border border-red-200 bg-red-50 hover:bg-red-100 text-red-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {previewAsset && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Preview ${previewAsset.asset.title}`}
        >
          <div className="bg-white rounded-2xl max-w-2xl w-full overflow-hidden border border-gray-200 shadow-xl">
            <div className="flex items-center justify-between px-5 py-3 border-b border-gray-200">
              <h3 className="text-sm font-bold text-[#111111] truncate">
                {previewAsset.asset.title}
              </h3>
              <button
                type="button"
                onClick={() => setPreviewAsset(null)}
                aria-label="Close preview"
                className="p-1.5 rounded-lg hover:bg-gray-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-[#050814] p-4 flex items-center justify-center max-h-[60vh]">
              {inferMediaTypeFromMimeOrUrl(previewAsset.asset.mime_type, previewAsset.url) ===
              'video' ? (
                <video
                  src={previewAsset.url}
                  controls
                  autoPlay
                  playsInline
                  preload="metadata"
                  className="max-h-[52vh] rounded"
                />
              ) : inferMediaTypeFromMimeOrUrl(previewAsset.asset.mime_type, previewAsset.url) ===
                'image' ? (
                <OptimizedImage
                  src={previewAsset.url}
                  alt={previewAsset.asset.alt_text || previewAsset.asset.title}
                  priority
                  className="max-h-[52vh] object-contain rounded"
                />
              ) : (
                <FileText className="w-12 h-12 text-white/70" />
              )}
            </div>
            <div className="px-5 py-3 text-xs text-gray-600 space-y-1">
              {previewAsset.asset.description && <p>{previewAsset.asset.description}</p>}
              {previewAsset.usedIn.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {previewAsset.usedIn.map((u) => (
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

      {editingAsset && (
        <div
          className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Edit Asset Metadata"
        >
          <form
            onSubmit={(e) => void handleSaveAssetEdit(e)}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 border border-gray-200 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#111111]">Edit Media Metadata</h3>
              <button
                type="button"
                onClick={() => setEditingAsset(null)}
                aria-label="Close edit dialog"
                className="p-1.5 rounded-lg hover:bg-gray-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Title</label>
                <input
                  type="text"
                  required
                  value={editingAsset.title}
                  onChange={(e) => setEditingAsset({ ...editingAsset, title: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Alt Text</label>
                <input
                  type="text"
                  value={editingAsset.alt_text || ''}
                  onChange={(e) => setEditingAsset({ ...editingAsset, alt_text: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={editingAsset.description || ''}
                  onChange={(e) =>
                    setEditingAsset({ ...editingAsset, description: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingAsset(null)}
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
    </div>
  );
}

// -----------------------------------------------------------------------------
// 4. File & Release Package Manager (APK, AAB, ZIP, Docs, 3D Models)
// -----------------------------------------------------------------------------
export function ReleasesManager() {
  const [releases, setReleases] = useState<AppRelease[]>([]);
  const [loadingReleases, setLoadingReleases] = useState(true);
  const showReleasesSkeleton = useDelayedSkeleton(loadingReleases, 160);
  const [releaseError, setReleaseError] = useState<string | null>(null);
  const [appName, setAppName] = useState('');
  const [version, setVersion] = useState('1.0.0');
  const [platform, setPlatform] =
    useState<AppRelease['platform']>('android_apk');
  const [releaseNotes, setReleaseNotes] = useState('');
  const [uploading, setUploading] = useState(false);

  const loadReleases = useCallback(async () => {
    setLoadingReleases(true);
    setReleaseError(null);
    try {
      const { rows: data, error } = await fetchTableRowsWithStatus<AppRelease>(
        'app_releases',
        'released_at',
        false
      );
      setReleases(data);
      if (error) setReleaseError(`Releases notice: ${error}`);
    } catch (err) {
      setReleaseError(err instanceof Error ? err.message : 'Unable to load releases.');
    } finally {
      setLoadingReleases(false);
    }
  }, []);

  useEffect(() => {
    void loadReleases();
  }, [loadReleases]);

  const handleUploadRelease = async (file: File | null) => {
    if (!file) return;
    setUploading(true);
    setReleaseError(null);

    const upRes = await uploadMediaWithFallback(file, {
      preferredBucket: WEBSITE_MEDIA_BUCKET,
      folder: 'releases',
      maxSizeMb: 100,
    });

    if (!upRes.success) {
      setReleaseError(upRes.error || 'Failed to upload release package.');
      setUploading(false);
      return;
    }

    const dbRes = await executeAdaptiveUpsert('app_releases', {
      app_name: appName.trim() || file.name,
      platform,
      version,
      build_number: releases.length + 1,
      release_notes: releaseNotes,
      file_url: upRes.publicUrl || upRes.storagePath || '',
      file_size_label: `${(file.size / (1024 * 1024)).toFixed(2)} MB`,
      visibility: 'public',
      is_published: true,
    });
    if (!dbRes.success) {
      if (upRes.publicUrl) {
        await deleteMediaFromStorage(upRes.publicUrl, upRes.storagePath);
      }
      setReleaseError(dbRes.error || 'Uploaded release file, but failed to save release record to Supabase.');
      setUploading(false);
      return;
    }
    setAppName('');
    setReleaseNotes('');
    await loadReleases();
    setUploading(false);
  };

  return (
    <div className="space-y-6 text-[#111111]">
      <div className="bg-white border border-gray-200 rounded-xl p-5">
        <h1 className="text-xl font-bold text-[#111111]">
          File &amp; Application Release Manager
        </h1>
        <p className="text-xs text-gray-500 mt-0.5">
          Manage downloadable APK, AAB, ZIP source archives, 3D model packages,
          and technical documentation.
        </p>
      </div>

      <div className="bg-white border border-gray-200 rounded-xl p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Package / App Name
            </label>
            <input
              type="text"
              value={appName}
              onChange={(e) => setAppName(e.target.value)}
              placeholder="e.g. NITROX Android Companion"
              className="w-full px-3.5 py-2 bg-[#F5F5F5] border border-gray-300 rounded-lg text-xs text-[#111111]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Version Tag
            </label>
            <input
              type="text"
              value={version}
              onChange={(e) => setVersion(e.target.value)}
              placeholder="1.0.0"
              className="w-full px-3.5 py-2 bg-[#F5F5F5] border border-gray-300 rounded-lg text-xs text-[#111111]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Package Format
            </label>
            <select
              value={platform}
              onChange={(e) =>
                setPlatform(e.target.value as AppRelease['platform'])
              }
              className="w-full px-3.5 py-2 bg-[#F5F5F5] border border-gray-300 rounded-lg text-xs text-[#111111]"
            >
              <option value="android_apk">Android APK</option>
              <option value="android_aab">Android App Bundle (AAB)</option>
              <option value="web_bundle">ZIP / Web Source Archive</option>
              <option value="documentation">PDF / Technical Documentation</option>
              <option value="windows">Windows Build</option>
            </select>
          </div>
        </div>

        <label className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#111111] hover:bg-neutral-800 text-white font-semibold text-xs cursor-pointer">
          <Upload className="w-4 h-4" />
          <span>{uploading ? 'Uploading Package...' : 'Upload Release Package'}</span>
          <input
            type="file"
            onChange={(e) =>
              void handleUploadRelease(e.target.files?.[0] || null)
            }
            className="hidden"
          />
        </label>
      </div>

      {releaseError && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
          {releaseError}
        </div>
      )}

      <div className="bg-white border border-gray-200 rounded-xl divide-y divide-gray-200">
        {loadingReleases ? (
          showReleasesSkeleton ? (
            <div className="p-4">
              <AdminTableSkeleton rows={4} columns={3} testId="nitrox-skeleton-admin-releases" />
            </div>
          ) : (
            <SectionPendingPlaceholder minHeightClass="min-h-[180px]" />
          )
        ) : releases.length === 0 ? (
          <div className="p-8 text-center text-xs text-gray-500">
            No downloadable packages uploaded yet.
          </div>
        ) : (
          releases.map((rel) => (
            <div
              key={rel.id}
              className="p-4 flex items-center justify-between gap-4 text-xs"
            >
              <div>
                <p className="text-sm font-bold text-[#111111]">
                  {rel.app_name} (v{rel.version})
                </p>
                <p className="font-mono text-gray-500">
                  {rel.platform} • {rel.file_size_label}
                </p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await triggerVerifiedDownload({
                    title: rel.app_name,
                    fileKind: rel.platform,
                    rawUrl: rel.file_url,
                    versionLabel: rel.version,
                    fileSizeLabel: rel.file_size_label,
                  });
                }}
                className="px-3.5 py-1.5 rounded-lg bg-[#111111] text-white font-semibold inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download</span>
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
