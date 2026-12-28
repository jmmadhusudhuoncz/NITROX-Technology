import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  Search,
  Upload,
  ArrowUp,
  ArrowDown,
  AlertCircle,
  CheckCircle2,
  X,
  Eye,
  EyeOff,
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../lib/supabaseClient';
import { fetchAllTableRows, logStudioActivity } from '../lib/cmsService';
import { useSite } from '../context/SiteContext';
import { TechnologyIcon } from '../components/TechnologyIcon';
import {
  AdminTableSkeleton,
  SectionPendingPlaceholder,
} from '../components/NitroxSkeletons';
import { useDelayedSkeleton } from '../hooks/useDelayedSkeleton';
import {
  TECHNOLOGY_ICON_CATALOG,
  LEARNING_STATUS_OPTIONS,
  resolveTechnologyIconMeta,
  type TechIconProvider,
} from '../utils/technologyRegistry';
import { validateAndSanitizeSvg } from '../utils/svgSanitizer';
import { generateSlug } from '../utils/validation';
import {
  WEBSITE_MEDIA_BUCKET,
  deleteMediaFromStorage,
  uploadMediaWithFallback,
} from '../utils/storageHelper';
import {
  executeAdaptiveUpsert,
  executeAdaptiveDelete,
  getDeletedRecordIds,
} from '../utils/schemaAdapter';
import type {
  Skill,
  SkillCategory,
  SkillLearningStatus,
} from '../types/database';

export function AdminTechIconManager({
  onChanged,
}: {
  onChanged?: () => Promise<void>;
}) {
  const { skillCategories: contextCategories, skills: contextSkills, projects: contextProjects } = useSite();

  const [rows, setRows] = useState<Skill[]>(contextSkills);
  const [categories, setCategories] = useState<SkillCategory[]>(contextCategories);
  const [loading, setLoading] = useState(true);
  const showSkeleton = useDelayedSkeleton(loading, 160);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [iconPickerSearch, setIconPickerSearch] = useState('');

  const [editing, setEditing] = useState<Partial<Skill> | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [svgError, setSvgError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(
    null
  );

  const availableProjectTitles = useMemo(() => {
    const defaults = [
      'NITROX Technology Agency Platform',
      'FormulaX Pro',
      'Vyro Sports',
      'CZ Futuristic City',
      'Cyber Tactical Arena',
    ];
    const fromCms = (contextProjects || []).map((p) => p.name).filter(Boolean);
    return Array.from(new Set([...defaults, ...fromCms]));
  }, [contextProjects]);

  const loadData = useCallback(async () => {
    setLoading(true);
    const [skillRows, catRows] = await Promise.all([
      fetchAllTableRows<Skill>('skills', 'display_order', true),
      fetchAllTableRows<SkillCategory>('skill_categories', 'display_order', true),
    ]);
    // Merge DB rows with context/baseline 14 categories and 47+ tools
    const mergedCats = [...contextCategories];
    const catSlugs = new Set(mergedCats.map((c) => c.slug));
    for (const dbCat of catRows) {
      if (!catSlugs.has(dbCat.slug)) {
        mergedCats.push(dbCat);
      }
    }
    setCategories(mergedCats);

    const deletedSkillIds = getDeletedRecordIds('skills');
    if (skillRows.length > 0) {
      const existingNames = new Set(skillRows.map((s) => s.name.toLowerCase()));
      const additions = contextSkills.filter(
        (b) => !existingNames.has(b.name.toLowerCase()) && !deletedSkillIds.has(b.id)
      );
      setRows([...skillRows, ...additions].filter((s) => !deletedSkillIds.has(s.id)));
    } else {
      setRows(contextSkills.filter((s) => !deletedSkillIds.has(s.id)));
    }
    setLoading(false);
  }, [contextCategories, contextSkills]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const categoryNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) map.set(c.id, c.name);
    return map;
  }, [categories]);

  const handleOpenNew = () => {
    setFeedback(null);
    setSvgError(null);
    setEditing({
      name: '',
      slug: '',
      category_id: categories[0]?.id || '',
      icon: 'SiReact',
      icon_key: 'SiReact',
      icon_provider: 'simple-icons',
      icon_size: 20,
      learning_status: 'Actively Used',
      level_label: 'Actively Used',
      assigned_members: ['Madhu'],
      related_projects: ['NITROX Technology Agency Platform'],
      description: '',
      orbit_ring: 1,
      orbit_angle: 0,
      orbit_speed: 1.0,
      display_order: rows.length + 1,
      is_featured: true,
      is_published: true,
    });
  };

  const handleUploadCustomImage = async (file: File | null) => {
    if (!file || !editing || !isSupabaseConfigured || !supabase) return;
    setUploading(true);
    setFeedback(null);
    setSvgError(null);

    // If user uploaded an SVG file, sanitize and store as safe custom_svg directly!
    if (file.type === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg')) {
      const rawText = await file.text();
      const res = validateAndSanitizeSvg(rawText);
      setUploading(false);
      if (!res.valid) {
        setSvgError(res.error || 'Invalid SVG file.');
        return;
      }
      setEditing({
        ...editing,
        icon_provider: 'custom-svg',
        custom_svg: res.sanitizedSvg,
      });
      setFeedback({ type: 'ok', msg: 'Custom SVG validated & sanitized.' });
      return;
    }

    const uploadRes = await uploadMediaWithFallback(file, {
      preferredBucket: WEBSITE_MEDIA_BUCKET,
      folder: 'icons',
    });

    setUploading(false);
    if (!uploadRes.success || !uploadRes.publicUrl) {
      setFeedback({ type: 'err', msg: uploadRes.error || 'Upload failed.' });
      return;
    }

    setEditing({
      ...editing,
      icon_provider: 'custom-image',
      custom_icon_url: uploadRes.publicUrl,
    });
    setFeedback({
      type: 'ok',
      msg: `Uploaded icon image to ${uploadRes.bucketUsed || WEBSITE_MEDIA_BUCKET}.`,
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setFeedback(null);
    setSvgError(null);

    let cleanSvg: string | null = editing.custom_svg || null;
    if (editing.icon_provider === 'custom-svg' && editing.custom_svg) {
      const res = validateAndSanitizeSvg(editing.custom_svg);
      if (!res.valid) {
        setSvgError(res.error || 'Invalid SVG markup.');
        return;
      }
      cleanSvg = res.sanitizedSvg;
    }

    setSaving(true);

    const status = (editing.learning_status || 'Actively Used') as SkillLearningStatus;
    const payload: Record<string, unknown> = {
      name: (editing.name || '').trim(),
      slug: (editing.slug || generateSlug(editing.name || '')).trim(),
      category_id: editing.category_id || null,
      icon: editing.icon_key || editing.icon || 'Code2',
      icon_provider: editing.icon_provider || 'simple-icons',
      icon_key: editing.icon_key || editing.icon || 'Code2',
      custom_icon_url: editing.custom_icon_url || null,
      custom_svg: cleanSvg,
      icon_size: Number(editing.icon_size) || 20,
      learning_status: status,
      level_label: status,
      assigned_members: Array.isArray(editing.assigned_members)
        ? editing.assigned_members
        : ['Madhu'],
      related_projects: Array.isArray(editing.related_projects)
        ? editing.related_projects
        : ['NITROX Technology Agency Platform'],
      description: (editing.description || '').trim(),
      orbit_ring: Math.min(6, Math.max(1, Number(editing.orbit_ring) || 1)),
      orbit_angle: Number(editing.orbit_angle) || 0,
      orbit_speed: Number(editing.orbit_speed) || 1.0,
      display_order: Number(editing.display_order) || rows.length + 1,
      is_featured: Boolean(editing.is_featured),
      is_published: editing.is_published !== false,
    };

    const res = await executeAdaptiveUpsert('skills', payload, editing.id);

    setSaving(false);

    if (!res.success) {
      setFeedback({ type: 'err', msg: res.error || 'Could not save technology.' });
      return;
    }

    await logStudioActivity(editing.id ? 'update' : 'create', 'skills', editing.id);
    setEditing(null);
    await loadData();
    if (onChanged) await onChanged();
    setFeedback({ type: 'ok', msg: 'Technology saved and synced to 3D Orbit & Skills Matrix.' });
  };

  const handleDelete = async (id: string) => {
    const targetSkill = rows.find((r) => r.id === id);
    const res = await executeAdaptiveDelete('skills', id);
    if (res.success) {
      if (targetSkill?.custom_icon_url) {
        await deleteMediaFromStorage(targetSkill.custom_icon_url);
      }
      await logStudioActivity('delete', 'skills', id);
      await loadData();
      if (onChanged) await onChanged();
      setFeedback({ type: 'ok', msg: 'Removed technology from 3D Orbit & Skills Matrix.' });
    } else {
      setFeedback({ type: 'err', msg: res.error || 'Could not delete technology.' });
    }
  };

  const handleTogglePublished = async (row: Skill) => {
    const res = await executeAdaptiveUpsert(
      'skills',
      { ...row, is_published: !row.is_published },
      row.id
    );
    if (!res.success) {
      setFeedback({ type: 'err', msg: res.error || 'Could not update publish status.' });
      return;
    }
    await loadData();
    if (onChanged) await onChanged();
  };

  const handleReorder = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= filteredRows.length) return;
    const a = filteredRows[index];
    const b = filteredRows[targetIdx];
    const orderA = a.display_order ?? index + 1;
    const orderB = b.display_order ?? targetIdx + 1;
    const [r1, r2] = await Promise.all([
      executeAdaptiveUpsert('skills', { ...a, display_order: orderB }, a.id),
      executeAdaptiveUpsert('skills', { ...b, display_order: orderA }, b.id),
    ]);
    if (!r1.success || !r2.success) {
      setFeedback({ type: 'err', msg: r1.error || r2.error || 'Could not reorder technologies.' });
      return;
    }
    await loadData();
    if (onChanged) await onChanged();
  };

  const filteredRows = useMemo(() => {
    return rows.filter((r) => {
      if (categoryFilter !== 'all' && r.category_id !== categoryFilter) {
        return false;
      }
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        r.name.toLowerCase().includes(q) ||
        (r.description || '').toLowerCase().includes(q) ||
        (r.learning_status || r.level_label || '').toLowerCase().includes(q)
      );
    });
  }, [rows, categoryFilter, searchQuery]);

  const filteredIconCatalog = useMemo(() => {
    if (!iconPickerSearch.trim()) return TECHNOLOGY_ICON_CATALOG;
    const q = iconPickerSearch.toLowerCase();
    return TECHNOLOGY_ICON_CATALOG.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.iconKey.toLowerCase().includes(q) ||
        item.aliases.some((a) => a.includes(q))
    );
  }, [iconPickerSearch]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">
            Technology Icon &amp; Skills Manager
          </h1>
          <p className="text-xs text-[#7C8794] mt-0.5">
            Assign verified Simple Icons brand SVGs, upload sanitized custom SVGs or PNGs,
            configure 3D Orbit rings, and set honest learning statuses across all 9 domains.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenNew}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#B7FF00] hover:bg-[#B7FF00] text-[#080D12] font-bold text-xs"
        >
          <Plus className="w-4 h-4" />
          <span>Add Technology</span>
        </button>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl flex items-center gap-2 text-xs ${
            feedback.type === 'ok'
              ? 'bg-[#22C55E]/10 border border-[#22C55E]/30 text-[#22C55E]'
              : 'bg-[#EF4444]/10 border border-[#EF4444]/30 text-[#EF4444]'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.msg}</span>
        </div>
      )}

      {/* Editor Drawer */}
      {editing && (
        <form
          onSubmit={handleSave}
          className="bg-[#111820] border border-[#B7FF00]/40 rounded-2xl p-6 space-y-5 shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-[#080D12] border border-[#B7FF00]/40 flex items-center justify-center">
                <TechnologyIcon
                  name={editing.name || 'Tech'}
                  iconKey={editing.icon_key || editing.icon}
                  iconProvider={editing.icon_provider}
                  customIconUrl={editing.custom_icon_url}
                  customSvg={editing.custom_svg}
                  size={Math.min(32, Math.max(16, Number(editing.icon_size) || 22))}
                  colored
                />
              </div>
              <div>
                <h2 className="font-display text-lg font-bold text-white">
                  {editing.id ? `Edit ${editing.name}` : 'Add New Technology'}
                </h2>
                <p className="text-[11px] font-mono text-[#B7FF00]">
                  Live Icon Preview • Provider: {editing.icon_provider || 'simple-icons'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="p-1.5 rounded-lg bg-white/5 text-[#7C8794] hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                Technology Name *
              </label>
              <input
                type="text"
                required
                value={editing.name || ''}
                onChange={(e) => {
                  const val = e.target.value;
                  const meta = resolveTechnologyIconMeta(val);
                  setEditing({
                    ...editing,
                    name: val,
                    slug: editing.id ? editing.slug : generateSlug(val),
                    ...(meta && meta.key !== 'generic' && !editing.id
                      ? { icon_provider: meta.provider, icon_key: meta.iconKey, icon: meta.iconKey }
                      : {}),
                  });
                }}
                placeholder="e.g. TypeScript, Supabase, Blender"
                className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                Skill Category (9 Domains)
              </label>
              <select
                value={editing.category_id || ''}
                onChange={(e) =>
                  setEditing({ ...editing, category_id: e.target.value })
                }
                className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
              >
                <option value="">— Select Category —</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                Honest Learning Status
              </label>
              <select
                value={editing.learning_status || editing.level_label || 'Building Projects'}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    learning_status: e.target.value as SkillLearningStatus,
                    level_label: e.target.value,
                  })
                }
                className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
              >
                {LEARNING_STATUS_OPTIONS.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                Icon Provider
              </label>
              <select
                value={editing.icon_provider || 'simple-icons'}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    icon_provider: e.target.value as TechIconProvider,
                  })
                }
                className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
              >
                <option value="simple-icons">Simple Icons (Brand SVG)</option>
                <option value="fa6">FontAwesome 6 (e.g. FaJava)</option>
                <option value="lucide">Lucide Engineering Icon</option>
                <option value="custom-svg">Custom Sanitized SVG</option>
                <option value="custom-image">Uploaded Custom Image</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                Icon Size ({editing.icon_size || 20}px)
              </label>
              <input
                type="range"
                min={14}
                max={36}
                value={editing.icon_size || 20}
                onChange={(e) =>
                  setEditing({ ...editing, icon_size: Number(e.target.value) })
                }
                className="w-full accent-[#B7FF00] mt-2"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[10px] font-mono text-[#B8C2CC] mb-1">
                  Ring (1-6)
                </label>
                <input
                  type="number"
                  min={1}
                  max={6}
                  value={editing.orbit_ring ?? 1}
                  onChange={(e) =>
                    setEditing({ ...editing, orbit_ring: Number(e.target.value) })
                  }
                  className="w-full px-2 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono text-[#B8C2CC] mb-1">
                  Angle°
                </label>
                <input
                  type="number"
                  min={0}
                  max={360}
                  value={editing.orbit_angle ?? 0}
                  onChange={(e) =>
                    setEditing({ ...editing, orbit_angle: Number(e.target.value) })
                  }
                  className="w-full px-2 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono text-[#B8C2CC] mb-1">
                  Order
                </label>
                <input
                  type="number"
                  value={editing.display_order ?? 1}
                  onChange={(e) =>
                    setEditing({ ...editing, display_order: Number(e.target.value) })
                  }
                  className="w-full px-2 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                />
              </div>
            </div>
          </div>

          {/* Verified Icon Picker Grid */}
          {(editing.icon_provider === 'simple-icons' ||
            editing.icon_provider === 'fa6' ||
            editing.icon_provider === 'lucide' ||
            !editing.icon_provider) && (
            <div className="bg-[#0B1218] border border-white/10 rounded-xl p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="text-xs font-mono font-bold text-[#B7FF00]">
                  Select Verified Brand Logo Icon
                </span>
                <input
                  type="search"
                  value={iconPickerSearch}
                  onChange={(e) => setIconPickerSearch(e.target.value)}
                  placeholder="Filter icons (e.g. React, Python, Docker)..."
                  className="px-3 py-1.5 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white sm:w-64"
                />
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-8 gap-2 max-h-48 overflow-y-auto pr-1">
                {filteredIconCatalog.map((item) => {
                  const selected = editing.icon_key === item.iconKey;
                  return (
                    <button
                      key={item.iconKey + item.label}
                      type="button"
                      onClick={() =>
                        setEditing({
                          ...editing,
                          icon_provider: item.provider,
                          icon_key: item.iconKey,
                          icon: item.iconKey,
                        })
                      }
                      className={`p-2 rounded-xl flex flex-col items-center gap-1.5 text-[10px] border transition-colors ${
                        selected
                          ? 'bg-[#B7FF00]/20 border-[#B7FF00] text-white font-bold'
                          : 'bg-[#111820] border-white/10 text-[#B8C2CC] hover:border-white/30'
                      }`}
                    >
                      <TechnologyIcon
                        name={item.label}
                        iconKey={item.iconKey}
                        iconProvider={item.provider}
                        size={18}
                        colored
                      />
                      <span className="truncate w-full text-center">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Custom SVG / Image Upload Panel */}
          {(editing.icon_provider === 'custom-svg' ||
            editing.icon_provider === 'custom-image') && (
            <div className="bg-[#0B1218] border border-white/10 rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-mono font-bold text-[#B7FF00]">
                  Upload Custom SVG or PNG Icon (Sanitized &amp; Sandboxed)
                </span>
                <label className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#B7FF00] text-[#080D12] text-xs font-bold cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploading ? 'Uploading...' : 'Upload SVG / Image'}</span>
                  <input
                    type="file"
                    accept=".svg,image/svg+xml,image/png,image/webp,image/jpeg"
                    onChange={(e) =>
                      void handleUploadCustomImage(e.target.files?.[0] || null)
                    }
                    className="hidden"
                  />
                </label>
              </div>

              {editing.icon_provider === 'custom-svg' ? (
                <div>
                  <label className="block text-[11px] font-mono text-[#B8C2CC] mb-1">
                    SVG Markup (Scripts &amp; Event Handlers Are Automatically Stripped)
                  </label>
                  <textarea
                    rows={3}
                    value={editing.custom_svg || ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEditing({ ...editing, custom_svg: val });
                      if (val.trim()) {
                        const check = validateAndSanitizeSvg(val);
                        setSvgError(check.valid ? null : check.error || 'Invalid SVG');
                      } else {
                        setSvgError(null);
                      }
                    }}
                    placeholder='<svg viewBox="0 0 24 24">...</svg>'
                    className="w-full px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs font-mono text-white"
                  />
                  {svgError && (
                    <p className="text-xs text-[#EF4444] mt-1">{svgError}</p>
                  )}
                </div>
              ) : (
                <div>
                  <label className="block text-[11px] font-mono text-[#B8C2CC] mb-1">
                    Custom Icon Image URL
                  </label>
                  <input
                    type="url"
                    value={editing.custom_icon_url || ''}
                    onChange={(e) =>
                      setEditing({ ...editing, custom_icon_url: e.target.value })
                    }
                    placeholder="https://..."
                    className="w-full px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                  />
                </div>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
              Engineering &amp; Software Description
            </label>
            <textarea
              rows={2}
              value={editing.description || ''}
              onChange={(e) =>
                setEditing({ ...editing, description: e.target.value })
              }
              className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
            />
          </div>

          {/* Assign Tool to Team Specialists & Connect with Projects */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            <div className="p-3.5 rounded-xl bg-[#0B1218] border border-white/10 space-y-2">
              <label className="block text-xs font-mono font-bold text-[#B7FF00]">
                Assign to Team Members (4 Agency Specialists)
              </label>
              <div className="flex flex-wrap gap-2">
                {['Madhu', 'Jibon', 'Rocky', 'Bayazid'].map((memberName) => {
                  const currentList = Array.isArray(editing.assigned_members)
                    ? editing.assigned_members
                    : [];
                  const isAssigned = currentList.includes(memberName);
                  return (
                    <button
                      key={memberName}
                      type="button"
                      onClick={() => {
                        const next = isAssigned
                          ? currentList.filter((m) => m !== memberName)
                          : [...currentList, memberName];
                        setEditing({ ...editing, assigned_members: next });
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-mono transition-all border ${
                        isAssigned
                          ? 'bg-[#B7FF00]/25 text-[#B7FF00] border-[#B7FF00] font-bold'
                          : 'bg-[#080D12] text-[#94A3B8] border-white/10 hover:text-white'
                      }`}
                    >
                      {isAssigned ? '✓ ' : '+ '}
                      {memberName}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#0B1218] border border-white/10 space-y-2">
              <label className="block text-xs font-mono font-bold text-[#38BDF8]">
                Connect Tool / Skill with Agency Projects
              </label>
              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                {availableProjectTitles.map((projTitle) => {
                  const currentProjs = Array.isArray(editing.related_projects)
                    ? editing.related_projects
                    : [];
                  const isLinked = currentProjs.includes(projTitle);
                  return (
                    <button
                      key={projTitle}
                      type="button"
                      onClick={() => {
                        const next = isLinked
                          ? currentProjs.filter((p) => p !== projTitle)
                          : [...currentProjs, projTitle];
                        setEditing({ ...editing, related_projects: next });
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] transition-all border ${
                        isLinked
                          ? 'bg-[#38BDF8]/20 text-[#7DD3FC] border-[#38BDF8]/60 font-semibold'
                          : 'bg-[#080D12] text-[#94A3B8] border-white/10 hover:text-white'
                      }`}
                    >
                      {isLinked ? '✓ ' : '+ '}
                      {projTitle}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-white/10">
            <div className="flex items-center gap-5 text-xs text-white">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editing.is_published !== false}
                  onChange={(e) =>
                    setEditing({ ...editing, is_published: e.target.checked })
                  }
                />
                <span>Visible on Public Orbit &amp; Skills Page</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(editing.is_featured)}
                  onChange={(e) =>
                    setEditing({ ...editing, is_featured: e.target.checked })
                  }
                />
                <span>Featured</span>
              </label>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-lg bg-white/5 text-xs text-[#B8C2CC]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-lg bg-[#B7FF00] hover:bg-[#B7FF00] text-[#080D12] font-bold text-xs"
              >
                {saving ? 'Saving...' : 'Save Technology'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Search & Category Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold ${
              categoryFilter === 'all'
                ? 'bg-[#B7FF00] text-[#080D12]'
                : 'bg-[#111820] text-[#B8C2CC] border border-white/10'
            }`}
          >
            All ({rows.length})
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategoryFilter(c.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                categoryFilter === c.id
                  ? 'bg-[#B7FF00] text-[#080D12] font-bold'
                  : 'bg-[#111820] text-[#B8C2CC] border border-white/10'
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#7C8794] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search technologies..."
            className="pl-8 pr-3 py-1.5 bg-[#111820] border border-white/15 rounded-lg text-xs text-white"
          />
        </div>
      </div>

      {/* Live Technology Icon Table */}
      <div className="bg-[#111820] border border-white/10 rounded-2xl overflow-hidden">
        {loading ? (
          showSkeleton ? (
            <div className="p-4">
              <AdminTableSkeleton rows={6} columns={5} testId="nitrox-skeleton-admin-tech" />
            </div>
          ) : (
            <SectionPendingPlaceholder minHeightClass="min-h-[240px]" />
          )
        ) : filteredRows.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#7C8794]">
            No skills found in database. Click &ldquo;Add Technology&rdquo; or run{' '}
            <code className="text-white font-mono">006_complete_cms_and_contacts.sql</code>.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-white/10 bg-[#0B1218] text-[#7C8794] font-mono uppercase text-[10px]">
                  <th className="py-3 px-4">Icon &amp; Name</th>
                  <th className="py-3 px-4">Domain</th>
                  <th className="py-3 px-4">Learning Status</th>
                  <th className="py-3 px-4">Ring</th>
                  <th className="py-3 px-4">Visible</th>
                  <th className="py-3 px-4 text-right">Reorder &amp; Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filteredRows.map((row, idx) => (
                  <tr key={row.id} className="hover:bg-white/[0.02]">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-lg bg-[#080D12] border border-white/10 flex items-center justify-center shrink-0">
                          <TechnologyIcon
                            name={row.name}
                            iconKey={row.icon_key || row.icon}
                            iconProvider={row.icon_provider}
                            customIconUrl={row.custom_icon_url}
                            customSvg={row.custom_svg}
                            size={18}
                            colored
                          />
                        </span>
                        <div>
                          <p className="font-bold text-white">{row.name}</p>
                          <p className="text-[10px] font-mono text-[#7C8794]">
                            {row.icon_provider || 'simple-icons'} • {row.icon_key || row.icon}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-[#B8C2CC]">
                      {categoryNameById.get(row.category_id || '') ||
                        row.category_name ||
                        '—'}
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#B7FF00]/15 text-[#B7FF00]">
                        {row.learning_status || row.level_label || 'Building Projects'}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-[#B8C2CC]">
                      R0{row.orbit_ring || 1}
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => void handleTogglePublished(row)}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                          row.is_published
                            ? 'bg-[#22C55E]/15 text-[#22C55E]'
                            : 'bg-white/10 text-[#7C8794]'
                        }`}
                      >
                        {row.is_published ? (
                          <>
                            <Eye className="w-3 h-3" /> ON
                          </>
                        ) : (
                          <>
                            <EyeOff className="w-3 h-3" /> HIDDEN
                          </>
                        )}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-1">
                      <button
                        type="button"
                        onClick={() => void handleReorder(idx, -1)}
                        disabled={idx === 0}
                        title="Move Up"
                        className="p-1.5 rounded bg-white/5 hover:bg-white/10 text-[#B8C2CC] disabled:opacity-30"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleReorder(idx, 1)}
                        disabled={idx === filteredRows.length - 1}
                        title="Move Down"
                        className="p-1.5 rounded bg-white/5 hover:bg-white/10 text-[#B8C2CC] disabled:opacity-30"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSvgError(null);
                          setEditing(row);
                        }}
                        title="Edit Technology"
                        className="p-1.5 rounded bg-white/5 hover:bg-[#B7FF00]/20 text-[#B8C2CC] hover:text-[#B7FF00]"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(row.id)}
                        title="Delete Technology"
                        className="p-1.5 rounded bg-white/5 hover:bg-[#EF4444]/20 text-[#B8C2CC] hover:text-[#EF4444]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
