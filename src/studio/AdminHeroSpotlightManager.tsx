import React, { useEffect, useState } from 'react';
import {
  Sparkles,
  Plus,
  Edit3,
  Trash2,
  Eye,
  EyeOff,
  ArrowUp,
  ArrowDown,
  Upload,
  Save,
  X,
  CheckCircle2,
  AlertCircle,
  Clock,
  Star,
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../lib/supabaseClient';
import { fetchTableRowsWithStatus, logStudioActivity } from '../lib/cmsService';
import { useSite } from '../context/SiteContext';
import {
  AdminCardsGridSkeleton,
  SectionPendingPlaceholder,
} from '../components/NitroxSkeletons';
import { useDelayedSkeleton } from '../hooks/useDelayedSkeleton';
import {
  BASELINE_TEAM_MEMBERS,
  extractCanonicalTeamTokens,
  normalizeTeamMemberRow,
} from '../utils/agencyUpgrade';
import {
  DEFAULT_HERO_SPOTLIGHT_SETTINGS,
  resolveHeroSpotlightSettings,
  resolveHeroSpotlightSlides,
} from '../utils/heroSpotlight';
import {
  WEBSITE_MEDIA_BUCKET,
  deleteMediaFromStorage,
  uploadMediaWithFallback,
  verifyUploadedMediaReachable,
} from '../utils/storageHelper';
import {
  executeAdaptiveDelete,
  executeAdaptiveUpsert,
  saveAdaptiveSiteSettings,
} from '../utils/schemaAdapter';
import { sanitizeImageSrc } from '../utils/svgSanitizer';
import type {
  HeroSpotlightSettings,
  TeamAvatarAdjust,
  TeamMember,
  TeamMemberSpotlightMeta,
} from '../types/database';

interface AdminHeroSpotlightManagerProps {
  onChanged: () => Promise<void>;
}

const DEFAULT_AVATAR_ADJUST: TeamAvatarAdjust = {
  zoom: 1,
  offset_x: 0,
  offset_y: 0,
  fit: 'auto',
};

interface SpotlightMemberForm {
  id?: string;
  full_name: string;
  department: string;
  role_title: string;
  avatar_url: string;
  initial_avatar_url?: string;
  avatar_adjust: TeamAvatarAdjust;
  bio: string;
  experience_summary: string;
  skillsText: string;
  toolsText: string;
  projectSlugsText: string;
  github: string;
  linkedin: string;
  facebook: string;
  x: string;
  website: string;
  display_order: number;
  is_published: boolean;
  existingSocialLinks?: TeamMember['social_links'];
  existingAdminRoleKey?: string | null;
  existingAuthorizedEmail?: string | null;
  // Spotlight-specific fields stored in social_links._spotlight
  spotlight_enabled: boolean;
  greeting_text: string;
  highlighted_name: string;
  role_headline: string;
  quote: string;
  stat_value: string;
  stat_label: string;
  experience_title: string;
  experience_subtitle: string;
  star_rating: number;
  portfolio_url: string;
  hire_url: string;
}

const DEPARTMENT_PRESETS = [
  'Programming & SEO',
  '3D, Game Development & UI/UX Design',
  'Marketing & Graphic Design',
  'Project Management & Cybersecurity',
];

function createEmptySpotlightForm(
  nextOrder: number,
  defaultGreeting: string
): SpotlightMemberForm {
  return {
    full_name: '',
    department: 'Marketing & Graphic Design',
    role_title: 'Department Specialist',
    avatar_url: '',
    avatar_adjust: { ...DEFAULT_AVATAR_ADJUST },
    bio: '',
    experience_summary: '',
    skillsText: '',
    toolsText: '',
    projectSlugsText: '',
    github: '',
    linkedin: '',
    facebook: '',
    x: '',
    website: '',
    display_order: nextOrder,
    is_published: true,
    spotlight_enabled: true,
    greeting_text: defaultGreeting || 'Hello!',
    highlighted_name: '',
    role_headline: '',
    quote: '',
    stat_value: '',
    stat_label: '',
    experience_title: '',
    experience_subtitle: '',
    star_rating: 5,
    portfolio_url: '',
    hire_url: '',
  };
}

export function AdminHeroSpotlightManager({
  onChanged,
}: AdminHeroSpotlightManagerProps) {
  const { settings, projects, sectionMedia } = useSite();
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const showSkeleton = useDelayedSkeleton(loading, 160);
  const [globalConfig, setGlobalConfig] = useState<HeroSpotlightSettings>(() =>
    resolveHeroSpotlightSettings(settings.hero_spotlight_settings)
  );
  const [savingGlobal, setSavingGlobal] = useState(false);
  const [editing, setEditing] = useState<SpotlightMemberForm | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<TeamMember | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [savingMember, setSavingMember] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'ok' | 'err';
    msg: string;
  } | null>(null);

  useEffect(() => {
    setGlobalConfig(resolveHeroSpotlightSettings(settings.hero_spotlight_settings));
  }, [settings.hero_spotlight_settings]);

  const loadMembers = async () => {
    if (!isSupabaseConfigured || !supabase) {
      setMembers(BASELINE_TEAM_MEMBERS);
      setLoading(false);
      return;
    }
    setLoading(true);
    const res = await fetchTableRowsWithStatus<Record<string, unknown>>(
      'team_members',
      'display_order',
      true
    );
    setLoading(false);
    if (res.error) {
      setFeedback({ type: 'err', msg: res.error });
      setMembers(BASELINE_TEAM_MEMBERS);
      return;
    }
    const normalized = res.rows
      .map((r, idx) => normalizeTeamMemberRow(r, idx))
      .sort((a, b) => a.display_order - b.display_order);
    setMembers(normalized);
  };

  useEffect(() => {
    void loadMembers();
  }, []);

  const previewSlides = resolveHeroSpotlightSlides(
    members,
    sectionMedia,
    projects,
    globalConfig
  );

  const handleSaveGlobal = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingGlobal(true);
    setFeedback(null);
    const sanitized = resolveHeroSpotlightSettings(globalConfig);
    const res = await saveAdaptiveSiteSettings({
      hero_spotlight_settings: sanitized,
    });
    setSavingGlobal(false);
    if (!res.success) {
      setFeedback({
        type: 'err',
        msg: res.error || 'Could not save Hero Spotlight rotation settings.',
      });
      return;
    }
    await onChanged();
    setFeedback({
      type: 'ok',
      msg: `Hero Spotlight settings saved (${(
        sanitized.interval_ms / 1000
      ).toFixed(0)}s auto-rotate ${sanitized.auto_rotate ? 'ON' : 'OFF'}).`,
    });
  };

  const openEditMember = (member: TeamMember) => {
    setFeedback(null);
    const meta = member.spotlight_meta || member.social_links?._spotlight || {};
    const resolvedSlide = previewSlides.find((s) => s.memberId === member.id);
    const existingAdjust = member.avatar_adjust || member.social_links?._avatar_adjust;

    setEditing({
      id: member.id.startsWith('team-') ? undefined : member.id,
      full_name: member.full_name,
      department: member.department || 'Programming & SEO',
      role_title: member.role_title || 'Department Specialist',
      avatar_url: member.avatar_url || resolvedSlide?.avatarUrl || '',
      initial_avatar_url: member.avatar_url || '',
      avatar_adjust: existingAdjust
        ? {
            zoom: typeof existingAdjust.zoom === 'number' ? existingAdjust.zoom : 1,
            offset_x:
              typeof existingAdjust.offset_x === 'number' ? existingAdjust.offset_x : 0,
            offset_y:
              typeof existingAdjust.offset_y === 'number' ? existingAdjust.offset_y : 0,
            fit: existingAdjust.fit || 'auto',
          }
        : { ...DEFAULT_AVATAR_ADJUST },
      bio: member.bio || '',
      experience_summary: member.experience_summary || '',
      skillsText: (member.skills || []).join(', '),
      toolsText: (member.tools || []).join(', '),
      projectSlugsText: (member.project_slugs || []).join(', '),
      github: member.social_links?.github || member.github_url || '',
      linkedin: member.social_links?.linkedin || member.linkedin_url || '',
      facebook: member.social_links?.facebook || '',
      x: member.social_links?.x || '',
      website: member.social_links?.website || '',
      display_order: member.display_order || 1,
      is_published: member.is_published !== false,
      existingSocialLinks: member.social_links,
      existingAdminRoleKey: member.admin_role_key,
      existingAuthorizedEmail: member.authorized_email,
      spotlight_enabled: meta.enabled !== false,
      greeting_text: meta.greeting_text || globalConfig.greeting_text,
      highlighted_name:
        meta.highlighted_name || resolvedSlide?.highlightedName || '',
      role_headline: meta.role_headline || resolvedSlide?.roleHeadline || '',
      quote: meta.quote || member.experience_summary || member.bio || '',
      stat_value: meta.stat_value || '',
      stat_label: meta.stat_label || '',
      experience_title:
        meta.experience_title || resolvedSlide?.experienceTitle || '',
      experience_subtitle:
        meta.experience_subtitle || resolvedSlide?.experienceSubtitle || '',
      star_rating: meta.star_rating ?? 5,
      portfolio_url: meta.portfolio_url || '',
      hire_url: meta.hire_url || '',
    });
  };

  const handlePhotoUpload = async (file: File | null) => {
    if (!file || !editing) return;
    setUploadingPhoto(true);
    setFeedback(null);
    const upRes = await uploadMediaWithFallback(file, {
      preferredBucket: WEBSITE_MEDIA_BUCKET,
      folder: 'team',
    });
    if (!upRes.success || !upRes.publicUrl) {
      setUploadingPhoto(false);
      setFeedback({ type: 'err', msg: upRes.error || 'Photo upload failed.' });
      return;
    }
    const reachCheck = await verifyUploadedMediaReachable(upRes.publicUrl);
    setUploadingPhoto(false);
    if (!reachCheck.reachable) {
      await deleteMediaFromStorage(upRes.publicUrl);
      setFeedback({
        type: 'err',
        msg: reachCheck.error || 'Uploaded photo could not be verified publicly.',
      });
      return;
    }
    setEditing((prev) =>
      prev
        ? {
            ...prev,
            avatar_url: upRes.publicUrl || '',
            avatar_adjust: { ...DEFAULT_AVATAR_ADJUST },
          }
        : prev
    );
    setFeedback({
      type: 'ok',
      msg: 'Portrait uploaded and auto-adjusted. Save to publish live to Hero 6s Spotlight and Portfolio page.',
    });
  };

  const handleSaveMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (!editing.full_name.trim() || !editing.department.trim()) {
      setFeedback({
        type: 'err',
        msg: 'Member full name and department are required.',
      });
      return;
    }
    setSavingMember(true);
    setFeedback(null);

    const skills = editing.skillsText
      .split(/[\n,]/)
      .map((s) => s.trim())
      .filter(Boolean);

    const tools = editing.toolsText
      .split(/[\n,]/)
      .map((s) => s.trim())
      .filter(Boolean);

    const project_slugs = editing.projectSlugsText
      .split(/[\n,]/)
      .map((s) => s.trim())
      .filter(Boolean);

    const spotlightMeta: TeamMemberSpotlightMeta = {
      enabled: editing.spotlight_enabled,
      greeting_text: editing.greeting_text.trim() || undefined,
      highlighted_name: editing.highlighted_name.trim() || undefined,
      role_headline: editing.role_headline.trim() || undefined,
      quote: editing.quote.trim() || undefined,
      stat_value: editing.stat_value.trim() || undefined,
      stat_label: editing.stat_label.trim() || undefined,
      experience_title: editing.experience_title.trim() || undefined,
      experience_subtitle: editing.experience_subtitle.trim() || undefined,
      star_rating: Math.min(5, Math.max(1, Math.round(editing.star_rating || 5))),
      portfolio_url: editing.portfolio_url.trim() || undefined,
      hire_url: editing.hire_url.trim() || undefined,
    };

    const nextAvatarUrl = editing.avatar_url.trim() || null;
    const derivedSlug =
      extractCanonicalTeamTokens(editing.full_name)[0] ||
      editing.full_name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-');

    const social_links: Record<string, unknown> = {
      ...(editing.existingSocialLinks || {}),
      _avatar_adjust: {
        zoom: Number(editing.avatar_adjust.zoom.toFixed(2)),
        offset_x: Math.round(editing.avatar_adjust.offset_x),
        offset_y: Math.round(editing.avatar_adjust.offset_y),
        fit: editing.avatar_adjust.fit,
      },
      _spotlight: spotlightMeta,
    };

    if (editing.github.trim()) social_links.github = editing.github.trim();
    else delete social_links.github;

    if (editing.linkedin.trim()) social_links.linkedin = editing.linkedin.trim();
    else delete social_links.linkedin;

    if (editing.facebook.trim()) social_links.facebook = editing.facebook.trim();
    else delete social_links.facebook;

    if (editing.x.trim()) social_links.x = editing.x.trim();
    else delete social_links.x;

    if (editing.website.trim()) social_links.website = editing.website.trim();
    else delete social_links.website;

    const payload: Record<string, unknown> = {
      name: editing.full_name.trim(),
      full_name: editing.full_name.trim(),
      position: editing.role_title.trim() || editing.department.trim(),
      role_title: editing.role_title.trim() || editing.department.trim(),
      department: editing.department.trim(),
      biography: editing.bio.trim() || editing.quote.trim(),
      bio: editing.bio.trim() || editing.quote.trim(),
      profile_image: nextAvatarUrl,
      avatar_url: nextAvatarUrl,
      avatar_adjust: social_links._avatar_adjust,
      skills,
      tools,
      experience_summary:
        editing.experience_summary.trim() || editing.quote.trim() || null,
      project_slugs,
      admin_role_key: editing.existingAdminRoleKey || null,
      authorized_email: editing.existingAuthorizedEmail || null,
      specialist_slug: derivedSlug,
      spotlight_meta: spotlightMeta,
      social_links,
      display_order: Number(editing.display_order) || 1,
      is_published: editing.is_published,
      updated_at: new Date().toISOString(),
    };

    const res = await executeAdaptiveUpsert('team_members', payload, editing.id);
    if (!res.success) {
      if (nextAvatarUrl && nextAvatarUrl !== (editing.initial_avatar_url || '')) {
        await deleteMediaFromStorage(nextAvatarUrl);
      }
      setSavingMember(false);
      setFeedback({
        type: 'err',
        msg: res.error || 'Could not save Hero Spotlight card.',
      });
      return;
    }

    if (
      editing.initial_avatar_url &&
      editing.initial_avatar_url !== (nextAvatarUrl || '')
    ) {
      await deleteMediaFromStorage(editing.initial_avatar_url);
    }

    await logStudioActivity(
      editing.id ? 'update_spotlight' : 'create_spotlight',
      'team_members',
      String(res.data?.id || editing.id || '')
    );
    setSavingMember(false);
    setEditing(null);
    await loadMembers();
    await onChanged();
    setFeedback({
      type: 'ok',
      msg: 'Hero Spotlight member card, bio/career/skills/account links, and portrait auto-adjust synced live.',
    });
  };

  const handleToggleSpotlightVisibility = async (member: TeamMember) => {
    const existingMeta =
      member.spotlight_meta || member.social_links?._spotlight || {};
    const nextEnabled = existingMeta.enabled === false;
    const nextMeta: TeamMemberSpotlightMeta = {
      ...existingMeta,
      enabled: nextEnabled,
    };

    const res = await executeAdaptiveUpsert(
      'team_members',
      {
        ...member,
        name: member.full_name,
        position: member.role_title,
        spotlight_meta: nextMeta,
        social_links: {
          ...(member.social_links || {}),
          _spotlight: nextMeta,
        },
      },
      member.id
    );
    if (!res.success) {
      setFeedback({
        type: 'err',
        msg: res.error || 'Could not toggle spotlight visibility.',
      });
      return;
    }
    await loadMembers();
    await onChanged();
    setFeedback({
      type: 'ok',
      msg: `${member.full_name} is now ${
        nextEnabled ? 'included in' : 'hidden from'
      } the Hero 6-second rotation.`,
    });
  };

  const handleReorder = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= members.length) return;
    const current = members[index];
    const swap = members[targetIdx];
    const [r1, r2] = await Promise.all([
      executeAdaptiveUpsert(
        'team_members',
        {
          ...current,
          name: current.full_name,
          position: current.role_title,
          display_order: targetIdx + 1,
        },
        current.id
      ),
      executeAdaptiveUpsert(
        'team_members',
        {
          ...swap,
          name: swap.full_name,
          position: swap.role_title,
          display_order: index + 1,
        },
        swap.id
      ),
    ]);
    if (!r1.success || !r2.success) {
      setFeedback({
        type: 'err',
        msg: r1.error || r2.error || 'Could not reorder spotlight slides.',
      });
      return;
    }
    await loadMembers();
    await onChanged();
  };

  const handleDelete = async (member: TeamMember) => {
    setConfirmDelete(null);
    const res = await executeAdaptiveDelete('team_members', member.id);
    if (!res.success) {
      setFeedback({
        type: 'err',
        msg: res.error || 'Could not delete member from Hero Spotlight.',
      });
      return;
    }
    if (member.avatar_url) {
      await deleteMediaFromStorage(member.avatar_url);
    }
    await logStudioActivity('delete_spotlight', 'team_members', member.id);
    await loadMembers();
    await onChanged();
    setFeedback({
      type: 'ok',
      msg: `Deleted ${member.full_name} from Team & Hero 6-second Spotlight.`,
    });
  };

  return (
    <div className="space-y-6" data-testid="admin-hero-spotlight-manager">
      {/* Header + Add CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#B7FF00]" />
            <span>Hero 6-Second Department &amp; Member Spotlight System</span>
          </h2>
          <p className="text-xs text-[#9AA7B4] mt-1">
            Add, edit, reorder, hide, or delete department member spotlight cards, portraits (auto-adjusted), bio, skills, career summary, projects, and account links. Every active member automatically cycles every{' '}
            {Math.round(globalConfig.interval_ms / 1000)} seconds.
          </p>
        </div>
        <button
          type="button"
          data-testid="spotlight-add-member-btn"
          onClick={() => {
            setFeedback(null);
            setEditing(
              createEmptySpotlightForm(
                members.length + 1,
                globalConfig.greeting_text
              )
            );
          }}
          className="px-4 py-2.5 rounded-xl bg-[#B7FF00] hover:bg-[#c8ff33] text-[#050814] font-bold text-xs inline-flex items-center gap-2 shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add Member Spotlight</span>
        </button>
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-xl flex items-center gap-2.5 text-xs ${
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

      {/* Global Rotation Timing & Behavior Settings */}
      <form
        onSubmit={handleSaveGlobal}
        className="bg-[#0B1226] border border-[#164BFF]/40 rounded-2xl p-5 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#B7FF00]" />
            <h3 className="font-display text-sm font-bold text-white">
              Global Rotation Timer &amp; Behavior
            </h3>
          </div>
          <span className="text-[11px] font-mono text-[#B7FF00]">
            {previewSlides.length} active slides in loop
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <label className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-[#050814]/70 px-3.5 py-2.5 text-xs text-white cursor-pointer">
            <input
              type="checkbox"
              checked={globalConfig.enabled}
              onChange={(e) =>
                setGlobalConfig((p) => ({ ...p, enabled: e.target.checked }))
              }
              className="accent-[#B7FF00]"
            />
            <span>Show Hero Spotlight</span>
          </label>

          <label className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-[#050814]/70 px-3.5 py-2.5 text-xs text-white cursor-pointer">
            <input
              type="checkbox"
              checked={globalConfig.auto_rotate}
              onChange={(e) =>
                setGlobalConfig((p) => ({ ...p, auto_rotate: e.target.checked }))
              }
              className="accent-[#B7FF00]"
            />
            <span>Auto-Rotate Members</span>
          </label>

          <label className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-[#050814]/70 px-3.5 py-2.5 text-xs text-white cursor-pointer">
            <input
              type="checkbox"
              checked={globalConfig.pause_on_hover}
              onChange={(e) =>
                setGlobalConfig((p) => ({
                  ...p,
                  pause_on_hover: e.target.checked,
                }))
              }
              className="accent-[#B7FF00]"
            />
            <span>Pause on Hover</span>
          </label>

          <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#050814]/70 px-3.5 py-2">
            <span className="text-[11px] font-mono text-[#9AA7B4] shrink-0">
              Interval (sec):
            </span>
            <input
              type="number"
              min={4}
              max={30}
              step={0.5}
              value={Number((globalConfig.interval_ms / 1000).toFixed(1))}
              onChange={(e) => {
                const sec = Number(e.target.value);
                setGlobalConfig((p) => ({
                  ...p,
                  interval_ms: Number.isFinite(sec)
                    ? Math.round(sec * 1000)
                    : DEFAULT_HERO_SPOTLIGHT_SETTINGS.interval_ms,
                }));
              }}
              className="w-full bg-transparent text-xs font-mono font-bold text-[#B7FF00] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="w-full sm:max-w-xs">
            <label className="block text-[11px] font-mono text-[#9AA7B4] mb-1">
              Default Top Greeting Badge Text
            </label>
            <input
              type="text"
              value={globalConfig.greeting_text}
              onChange={(e) =>
                setGlobalConfig((p) => ({
                  ...p,
                  greeting_text: e.target.value,
                }))
              }
              placeholder="Hello!"
              className="w-full px-3 py-2 rounded-lg bg-[#050814] border border-white/15 text-xs text-white"
            />
          </div>

          <button
            type="submit"
            disabled={savingGlobal}
            className="px-4 py-2 rounded-lg bg-[#164BFF] hover:bg-[#295bff] text-white font-bold text-xs inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer shrink-0"
          >
            <Save className="w-3.5 h-3.5" />
            <span>
              {savingGlobal ? 'Saving Settings...' : 'Save Rotation Settings'}
            </span>
          </button>
        </div>
      </form>

      {confirmDelete && (
        <div className="p-4 rounded-xl bg-red-500/15 border border-red-500/40 flex items-center justify-between gap-3 text-xs text-red-200">
          <span>
            Confirm deleting <strong>{confirmDelete.full_name}</strong> from
            Team &amp; Hero Spotlight?
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmDelete(null)}
              className="px-3 py-1 rounded bg-white/10 text-white font-semibold"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleDelete(confirmDelete)}
              className="px-3 py-1 rounded bg-red-600 text-white font-semibold"
            >
              Confirm Delete
            </button>
          </div>
        </div>
      )}

      {/* Add / Edit Spotlight Card Form */}
      {editing && (
        <form
          onSubmit={handleSaveMember}
          data-testid="spotlight-member-form"
          className="bg-[#0B1226] border border-[#B7FF00]/45 rounded-2xl p-6 space-y-5"
        >
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <h3 className="font-display text-base font-bold text-[#B7FF00]">
              {editing.id
                ? `Edit Hero Spotlight & Portfolio — ${editing.full_name}`
                : 'Add New Member to Hero 6-Second Spotlight & Portfolio'}
            </h3>
            <button
              type="button"
              onClick={() => setEditing(null)}
              aria-label="Close spotlight editor"
              className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-[#B8C2CC]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                Member Full Name *
              </label>
              <input
                type="text"
                required
                value={editing.full_name}
                onChange={(e) =>
                  setEditing({ ...editing, full_name: e.target.value })
                }
                placeholder="e.g. Mr. Rocky Chondor Dash"
                className="w-full px-3.5 py-2 bg-[#050814] border border-white/15 rounded-lg text-xs text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                Department *
              </label>
              <input
                type="text"
                list="nitrox-dept-presets"
                required
                value={editing.department}
                onChange={(e) =>
                  setEditing({ ...editing, department: e.target.value })
                }
                placeholder="Marketing & Graphic Design"
                className="w-full px-3.5 py-2 bg-[#050814] border border-white/15 rounded-lg text-xs text-white"
              />
              <datalist id="nitrox-dept-presets">
                {DEPARTMENT_PRESETS.map((dept) => (
                  <option key={dept} value={dept} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                Official Position / Role Title
              </label>
              <input
                type="text"
                value={editing.role_title}
                onChange={(e) =>
                  setEditing({ ...editing, role_title: e.target.value })
                }
                placeholder="Department Head"
                className="w-full px-3.5 py-2 bg-[#050814] border border-white/15 rounded-lg text-xs text-white"
              />
            </div>
          </div>

          {/* Spotlight Visual Text Overrides */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                Highlighted Name (&ldquo;I&apos;m ___&rdquo;)
              </label>
              <input
                type="text"
                value={editing.highlighted_name}
                onChange={(e) =>
                  setEditing({ ...editing, highlighted_name: e.target.value })
                }
                placeholder="e.g. Madhu Sudhuon"
                className="w-full px-3.5 py-2 bg-[#050814] border border-white/15 rounded-lg text-xs text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                Hero 2nd-Line Role Headline
              </label>
              <input
                type="text"
                value={editing.role_headline}
                onChange={(e) =>
                  setEditing({ ...editing, role_headline: e.target.value })
                }
                placeholder="e.g. Marketing & Graphic Design Lead"
                className="w-full px-3.5 py-2 bg-[#050814] border border-white/15 rounded-lg text-xs text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                Greeting Badge Text
              </label>
              <input
                type="text"
                value={editing.greeting_text}
                onChange={(e) =>
                  setEditing({ ...editing, greeting_text: e.target.value })
                }
                placeholder="Hello!"
                className="w-full px-3.5 py-2 bg-[#050814] border border-white/15 rounded-lg text-xs text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                Hero Left-Side Quote
              </label>
              <textarea
                rows={2}
                value={editing.quote}
                onChange={(e) =>
                  setEditing({ ...editing, quote: e.target.value })
                }
                placeholder="Short summary shown beside portrait in Hero..."
                className="w-full px-3.5 py-2 bg-[#050814] border border-white/15 rounded-lg text-xs text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                  Left Metric Value
                </label>
                <input
                  type="text"
                  value={editing.stat_value}
                  onChange={(e) =>
                    setEditing({ ...editing, stat_value: e.target.value })
                  }
                  placeholder="Auto (e.g. 9+)"
                  className="w-full px-3.5 py-2 bg-[#050814] border border-white/15 rounded-lg text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                  Left Metric Label
                </label>
                <input
                  type="text"
                  value={editing.stat_label}
                  onChange={(e) =>
                    setEditing({ ...editing, stat_label: e.target.value })
                  }
                  placeholder="Core Capabilities"
                  className="w-full px-3.5 py-2 bg-[#050814] border border-white/15 rounded-lg text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                  Right Badge Heading
                </label>
                <input
                  type="text"
                  value={editing.experience_title}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      experience_title: e.target.value,
                    })
                  }
                  placeholder="e.g. Software & SEO"
                  className="w-full px-3.5 py-2 bg-[#050814] border border-white/15 rounded-lg text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                  Right Badge Subtitle
                </label>
                <input
                  type="text"
                  value={editing.experience_subtitle}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      experience_subtitle: e.target.value,
                    })
                  }
                  placeholder="Department Specialist"
                  className="w-full px-3.5 py-2 bg-[#050814] border border-white/15 rounded-lg text-xs text-white"
                />
              </div>
            </div>
          </div>

          {/* Bio, Career, Skills, Tools & Projects for Portfolio Page */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-white/10">
            <div>
              <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                Full Member Bio (Shown on Portfolio Page)
              </label>
              <textarea
                rows={3}
                value={editing.bio}
                onChange={(e) =>
                  setEditing({ ...editing, bio: e.target.value })
                }
                placeholder="Complete specialist biography..."
                className="w-full px-3.5 py-2 bg-[#050814] border border-white/15 rounded-lg text-xs text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                Career &amp; Engineering Experience (Shown on Portfolio Page)
              </label>
              <textarea
                rows={3}
                value={editing.experience_summary}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    experience_summary: e.target.value,
                  })
                }
                placeholder="Career history, leadership focus, and technical delivery..."
                className="w-full px-3.5 py-2 bg-[#050814] border border-white/15 rounded-lg text-xs text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                Core Skills (comma separated)
              </label>
              <input
                type="text"
                value={editing.skillsText}
                onChange={(e) =>
                  setEditing({ ...editing, skillsText: e.target.value })
                }
                placeholder="React, TypeScript, Technical SEO"
                className="w-full px-3.5 py-2 bg-[#050814] border border-white/15 rounded-lg text-xs text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                Software &amp; Tools (comma separated)
              </label>
              <input
                type="text"
                value={editing.toolsText}
                onChange={(e) =>
                  setEditing({ ...editing, toolsText: e.target.value })
                }
                placeholder="Figma, Photoshop, Supabase"
                className="w-full px-3.5 py-2 bg-[#050814] border border-white/15 rounded-lg text-xs text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                Assigned Project Slugs (comma separated)
              </label>
              <input
                type="text"
                value={editing.projectSlugsText}
                onChange={(e) =>
                  setEditing({ ...editing, projectSlugsText: e.target.value })
                }
                placeholder="nitrox-technologies, vyro-sports"
                className="w-full px-3.5 py-2 bg-[#050814] border border-white/15 rounded-lg text-xs text-white"
              />
            </div>
          </div>

          {/* Account Links */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div>
              <label className="block text-[11px] font-mono text-[#B8C2CC] mb-1">
                GitHub URL
              </label>
              <input
                type="text"
                value={editing.github}
                onChange={(e) =>
                  setEditing({ ...editing, github: e.target.value })
                }
                placeholder="https://github.com/..."
                className="w-full px-3 py-2 bg-[#050814] border border-white/15 rounded-lg text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-mono text-[#B8C2CC] mb-1">
                LinkedIn URL
              </label>
              <input
                type="text"
                value={editing.linkedin}
                onChange={(e) =>
                  setEditing({ ...editing, linkedin: e.target.value })
                }
                placeholder="https://linkedin.com/in/..."
                className="w-full px-3 py-2 bg-[#050814] border border-white/15 rounded-lg text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-mono text-[#B8C2CC] mb-1">
                Facebook URL
              </label>
              <input
                type="text"
                value={editing.facebook}
                onChange={(e) =>
                  setEditing({ ...editing, facebook: e.target.value })
                }
                placeholder="https://facebook.com/..."
                className="w-full px-3 py-2 bg-[#050814] border border-white/15 rounded-lg text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-mono text-[#B8C2CC] mb-1">
                X / Twitter URL
              </label>
              <input
                type="text"
                value={editing.x}
                onChange={(e) => setEditing({ ...editing, x: e.target.value })}
                placeholder="https://x.com/..."
                className="w-full px-3 py-2 bg-[#050814] border border-white/15 rounded-lg text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-mono text-[#B8C2CC] mb-1">
                Personal Website URL
              </label>
              <input
                type="text"
                value={editing.website}
                onChange={(e) =>
                  setEditing({ ...editing, website: e.target.value })
                }
                placeholder="https://..."
                className="w-full px-3 py-2 bg-[#050814] border border-white/15 rounded-lg text-xs text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                Custom Portfolio URL (blank = Member Portfolio)
              </label>
              <input
                type="text"
                value={editing.portfolio_url}
                onChange={(e) =>
                  setEditing({ ...editing, portfolio_url: e.target.value })
                }
                placeholder="Auto (/team/slug)"
                className="w-full px-3.5 py-2 bg-[#050814] border border-white/15 rounded-lg text-xs text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                Photo Fit Mode (Auto Recommended)
              </label>
              <select
                value={editing.avatar_adjust.fit}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    avatar_adjust: {
                      ...editing.avatar_adjust,
                      fit: e.target.value as TeamAvatarAdjust['fit'],
                    },
                  })
                }
                className="w-full px-3.5 py-2 bg-[#050814] border border-white/15 rounded-lg text-xs text-white"
              >
                <option value="auto">Auto-Adjust Portrait</option>
                <option value="cover">Fill Arch (Cover Top)</option>
                <option value="contain">Fit Cutout (Contain Bottom)</option>
                <option value="circle">Circular Badge Frame</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                  Stars (1-5)
                </label>
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={editing.star_rating}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      star_rating: Number(e.target.value) || 5,
                    })
                  }
                  className="w-full px-3.5 py-2 bg-[#050814] border border-white/15 rounded-lg text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                  Order #
                </label>
                <input
                  type="number"
                  min={1}
                  value={editing.display_order}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      display_order: Number(e.target.value) || 1,
                    })
                  }
                  className="w-full px-3.5 py-2 bg-[#050814] border border-white/15 rounded-lg text-xs text-white"
                />
              </div>
            </div>
          </div>

          {/* Portrait Upload & Preview */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
            <div>
              <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                Member Portrait Image (Upload or URL — Auto-Adjusted)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={editing.avatar_url}
                  onChange={(e) =>
                    setEditing({ ...editing, avatar_url: e.target.value })
                  }
                  placeholder="/assets/... or https://..."
                  className="flex-1 px-3.5 py-2 bg-[#050814] border border-white/15 rounded-lg text-xs text-white"
                />
                <label className="px-3.5 py-2 rounded-lg bg-[#164BFF] hover:bg-[#295bff] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadingPhoto ? 'Uploading...' : 'Upload'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploadingPhoto}
                    className="hidden"
                    onChange={(e) =>
                      void handlePhotoUpload(e.target.files?.[0] || null)
                    }
                  />
                </label>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <label className="flex items-center gap-2 text-xs text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={editing.spotlight_enabled}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      spotlight_enabled: e.target.checked,
                    })
                  }
                  className="accent-[#B7FF00]"
                />
                <span>Include in Hero 6s Rotation</span>
              </label>
              <label className="flex items-center gap-2 text-xs text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={editing.is_published}
                  onChange={(e) =>
                    setEditing({ ...editing, is_published: e.target.checked })
                  }
                  className="accent-[#B7FF00]"
                />
                <span>Published Publicly</span>
              </label>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-white/10">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="px-4 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-[#B8C2CC]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingMember}
              className="px-5 py-2 rounded-lg bg-[#B7FF00] hover:bg-[#c8ff33] text-[#050814] font-bold text-xs inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>
                {savingMember ? 'Saving...' : 'Save Hero Spotlight Card'}
              </span>
            </button>
          </div>
        </form>
      )}

      {/* Spotlight Member Cards Roster */}
      <div className="bg-[#0B1226] border border-white/10 rounded-2xl overflow-hidden">
        {loading ? (
          showSkeleton ? (
            <div className="p-5">
              <AdminCardsGridSkeleton
                count={4}
                columnsClass="grid-cols-1 md:grid-cols-2"
                testId="nitrox-skeleton-admin-spotlight"
              />
            </div>
          ) : (
            <SectionPendingPlaceholder minHeightClass="min-h-[220px]" />
          )
        ) : (
          <div className="divide-y divide-white/8">
            {members.map((member, idx) => {
              const slide = previewSlides.find((s) => s.memberId === member.id);
              const meta =
                member.spotlight_meta || member.social_links?._spotlight;
              const isSpotlightVisible =
                member.is_published !== false && meta?.enabled !== false;
              const safeImg = sanitizeImageSrc(
                member.avatar_url || slide?.avatarUrl || ''
              );

              return (
                <div
                  key={member.id}
                  data-testid={`spotlight-admin-row-${member.specialist_slug || idx}`}
                  className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-4 min-w-0">
                    {safeImg ? (
                      <img
                        src={safeImg}
                        alt={member.full_name}
                        className="w-14 h-14 rounded-2xl object-cover object-top border border-[#164BFF] bg-[#050814] shrink-0"
                      />
                    ) : (
                      <div className="w-14 h-14 rounded-2xl bg-[#164BFF]/20 border border-[#164BFF]/50 text-[#B7FF00] flex items-center justify-center font-display font-bold shrink-0">
                        {member.full_name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="font-display text-sm font-bold text-white">
                          I&apos;m{' '}
                          <span className="text-[#B7FF00]">
                            {meta?.highlighted_name ||
                              slide?.highlightedName ||
                              member.full_name}
                          </span>
                        </h4>
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[#164BFF]/25 text-white border border-[#164BFF]/50">
                          {member.department}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${
                            isSpotlightVisible
                              ? 'bg-[#B7FF00]/20 text-[#B7FF00]'
                              : 'bg-white/10 text-[#9AA7B4]'
                          }`}
                        >
                          {isSpotlightVisible ? 'In 6s Loop' : 'Hidden'}
                        </span>
                      </div>
                      <p className="text-xs text-white/80">
                        {meta?.role_headline ||
                          slide?.roleHeadline ||
                          member.role_title}{' '}
                        · Order #{member.display_order}
                      </p>
                      <p className="text-[11px] text-[#9AA7B4] line-clamp-1">
                        {meta?.quote || slide?.quote || member.bio}
                      </p>
                      <div className="flex items-center gap-2 text-[11px] text-[#B7FF00]">
                        <span className="inline-flex items-center gap-0.5">
                          <Star className="w-3 h-3 fill-[#B7FF00]" />
                          {meta?.star_rating ?? 5}/5
                        </span>
                        <span className="text-white/30">·</span>
                        <span className="text-white/70">
                          {meta?.experience_title || slide?.experienceTitle}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleReorder(idx, -1)}
                      disabled={idx === 0}
                      aria-label={`Move ${member.full_name} earlier in 6s spotlight`}
                      className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-[#B8C2CC] disabled:opacity-30"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleReorder(idx, 1)}
                      disabled={idx === members.length - 1}
                      aria-label={`Move ${member.full_name} later in 6s spotlight`}
                      className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-[#B8C2CC] disabled:opacity-30"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleSpotlightVisibility(member)}
                      aria-label={`Toggle Hero Spotlight visibility for ${member.full_name}`}
                      title={
                        meta?.enabled === false
                          ? 'Include in Hero 6s Spotlight'
                          : 'Hide from Hero 6s Spotlight'
                      }
                      className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-[#B7FF00]"
                    >
                      {meta?.enabled === false ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditMember(member)}
                      aria-label={`Edit ${member.full_name} Hero Spotlight`}
                      className="p-2 rounded-lg bg-white/5 hover:bg-[#164BFF] text-white"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(member)}
                      aria-label={`Delete ${member.full_name}`}
                      className="p-2 rounded-lg bg-white/5 hover:bg-red-500/20 text-red-400"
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
    </div>
  );
}
