import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Users,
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
  ShieldCheck,
  Mail,
  Sliders,
  RotateCcw,
  Sparkles,
  ExternalLink,
  Briefcase,
  GraduationCap,
  FolderGit2,
  Globe,
  Layers,
  UserCheck,
  Award,
} from 'lucide-react';
import { AdminHeroSpotlightManager } from './AdminHeroSpotlightManager';
import { AdminTeamCertificatesPanel } from './AdminTeamCertificatesPanel';
import { MemberPortfolioPage } from '../pages/MemberPortfolioPage';
import { useSite } from '../context/SiteContext';
import {
  AdminCardsGridSkeleton,
  SectionPendingPlaceholder,
} from '../components/NitroxSkeletons';
import { useDelayedSkeleton } from '../hooks/useDelayedSkeleton';
import { supabase, isSupabaseConfigured } from '../lib/supabaseClient';
import {
  logStudioActivity,
  fetchAdminRoleAllowlist,
  fetchAllWebsiteSectionMediaAdmin,
  fetchTableRowsWithStatus,
  fetchTeamMemberFullProfileBySlug,
  saveAdminRoleAllowlistItem,
  saveWebsiteSectionMedia,
  syncTeamMemberRelationalProfile,
} from '../lib/cmsService';
import {
  normalizeTeamMemberRow,
  normalizeStudioAdminRole,
  BASELINE_TEAM_MEMBERS,
  STUDIO_ROLE_DEFINITIONS,
  extractCanonicalTeamTokens,
} from '../utils/agencyUpgrade';
import {
  DEFAULT_MEMBER_SECTION_VISIBILITY,
  SUPPORTED_SOCIAL_PLATFORMS,
  VALID_MEMBER_SKILL_STATUSES,
  isMemberSlugAvailable,
  normalizeMemberSlug,
  packMemberExtendedProfileForStorage,
  resolveMemberCanonicalSlug,
} from '../utils/memberProfile';
import { sanitizeImageSrc, sanitizeSafeUrl } from '../utils/svgSanitizer';
import {
  WEBSITE_MEDIA_BUCKET,
  deleteMediaFromStorage,
  resolveWebsiteMediaUrl,
  uploadMediaWithFallback,
  verifyUploadedMediaReachable,
} from '../utils/storageHelper';
import {
  broadcastCmsUpdate,
  executeAdaptiveUpsert,
  executeAdaptiveDelete,
} from '../utils/schemaAdapter';
import { invalidateQueryCache } from '../utils/queryCache';
import type {
  AdminRoleAllowlistItem,
  MemberCredentialKind,
  MemberSkillStatus,
  MemberSocialPlatform,
  StudioAdminRole,
  TeamAvatarAdjust,
  TeamMember,
  TeamMemberCredentialEntry,
  TeamMemberExperienceEntry,
  TeamMemberProjectAssociation,
  TeamMemberSectionVisibility,
  TeamMemberSkillItem,
  TeamMemberSocialLinkItem,
  TeamMemberSpotlightMeta,
} from '../types/database';
import { isCircularBadgeAvatar } from '../components/TeamSection';

interface AdminTeamManagerProps {
  onChanged: () => Promise<void>;
  userRole?: string | null;
  initialSubTab?: 'roster' | 'hero_spotlight' | 'certificates';
}

type EditFormTab =
  | 'basic'
  | 'story'
  | 'skills'
  | 'projects'
  | 'credentials'
  | 'social';

const DEFAULT_PHOTO_ADJUST: TeamAvatarAdjust = {
  zoom: 1,
  offset_x: 0,
  offset_y: 0,
  fit: 'auto',
};

interface EditableProjectAssociationRow extends TeamMemberProjectAssociation {
  technologiesText: string;
}

interface TeamFormState {
  id?: string;
  full_name: string;
  specialist_slug: string;
  role_title: string;
  department: string;
  member_status: string;
  bio: string;
  short_intro: string;
  full_bio: string;
  avatar_url: string;
  initial_avatar_url?: string;
  avatar_adjust: TeamAvatarAdjust;
  intro_video_url: string;
  initial_intro_video_url?: string;
  skillsText: string;
  toolsText: string;
  experience_summary: string;
  professionalFocusText: string;
  responsibilitiesText: string;
  areasOfInterestText: string;
  projectSlugsText: string;
  admin_role_key: StudioAdminRole;
  authorized_email: string;
  portfolio_url: string;
  public_contact_email: string;
  public_phone: string;
  public_whatsapp: string;
  show_public_email: boolean;
  section_visibility: TeamMemberSectionVisibility;
  skill_items: TeamMemberSkillItem[];
  project_associations: EditableProjectAssociationRow[];
  experiences: TeamMemberExperienceEntry[];
  education_entries: TeamMemberCredentialEntry[];
  social_link_items: TeamMemberSocialLinkItem[];
  display_order: number;
  is_published: boolean;
  spotlight_meta?: TeamMemberSpotlightMeta | null;
}

const DEFAULT_ALLOWLIST_SLOTS: Array<{
  member_name: string;
  department: string;
  role: StudioAdminRole;
  email: string;
}> = [
  {
    member_name: 'Mr. Madhu Sudhuon Barman',
    department: 'Programming & SEO',
    role: 'super_admin',
    email: 'jmmadhusudhuoncz@gmail.com',
  },
  {
    member_name: 'Mr. Jibon Barman',
    department: 'Creative & Design',
    role: 'creative_admin',
    email: 'jsjiboncb@gmail.com',
  },
  {
    member_name: 'Mr. Rocky Chondor Dash',
    department: 'Marketing & Graphics',
    role: 'marketing_admin',
    email: 'shishir.chondro909@gmail.com',
  },
  {
    member_name: 'MD Bayazid Bostame',
    department: 'Project Management & Cybersecurity',
    role: 'project_admin',
    email: 'mdbayazidbostame@gmail.com',
  },
];

const VISIBILITY_TOGGLES: ReadonlyArray<{
  key: keyof TeamMemberSectionVisibility;
  label: string;
}> = [
  { key: 'about', label: 'About Me & Bio' },
  { key: 'skills', label: 'Skills & Tools' },
  { key: 'projects', label: 'Projects & Contributions' },
  { key: 'experience', label: 'Experience Timeline' },
  { key: 'education', label: 'Education' },
  { key: 'certifications', label: 'Certifications' },
  { key: 'training', label: 'Training & Workshops' },
  { key: 'achievements', label: 'Achievements & Highlights' },
  { key: 'social', label: 'Social Media Links' },
  { key: 'contact', label: 'Protected Contact Desk' },
];

function nextLocalId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function splitLinesOrCommas(raw: string): string[] {
  return raw
    .split(/[\n,]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function splitLinesOnly(raw: string): string[] {
  return raw
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
}

function buildInitialSocialLinkItems(member: TeamMember): TeamMemberSocialLinkItem[] {
  if (Array.isArray(member.social_link_items) && member.social_link_items.length > 0) {
    return member.social_link_items.map((item, idx) => ({
      ...item,
      id: item.id || nextLocalId('social'),
      display_order: typeof item.display_order === 'number' ? item.display_order : idx + 1,
      is_public: item.is_public !== false,
    }));
  }

  const sl = member.social_links || {};
  const list: TeamMemberSocialLinkItem[] = [];
  const push = (platform: MemberSocialPlatform, url: unknown, label?: string) => {
    if (typeof url !== 'string' || !url.trim()) return;
    list.push({
      id: nextLocalId('social'),
      platform,
      label: label || SUPPORTED_SOCIAL_PLATFORMS.find((p) => p.platform === platform)?.label || platform,
      url: url.trim(),
      is_public: true,
      display_order: list.length + 1,
    });
  };

  push('github', sl.github || member.github_url);
  push('linkedin', sl.linkedin || member.linkedin_url);
  push('facebook', sl.facebook);
  push('instagram', sl.instagram);
  push('x', sl.x);
  push('youtube', sl.youtube);
  push('behance', sl.behance);
  push('dribbble', sl.dribbble);
  push('portfolio', sl.portfolio || sl.website);
  push('email', sl.email);

  return list;
}

function createEmptyForm(nextOrder: number): TeamFormState {
  return {
    full_name: '',
    specialist_slug: '',
    role_title: '',
    department: 'Programming & SEO',
    member_status: '',
    bio: '',
    short_intro: '',
    full_bio: '',
    avatar_url: '',
    avatar_adjust: { ...DEFAULT_PHOTO_ADJUST },
    intro_video_url: '',
    skillsText: '',
    toolsText: '',
    experience_summary: '',
    professionalFocusText: '',
    responsibilitiesText: '',
    areasOfInterestText: '',
    projectSlugsText: '',
    admin_role_key: 'super_admin',
    authorized_email: '',
    portfolio_url: '',
    public_contact_email: '',
    public_phone: '',
    public_whatsapp: '',
    show_public_email: false,
    section_visibility: { ...DEFAULT_MEMBER_SECTION_VISIBILITY },
    skill_items: [],
    project_associations: [],
    experiences: [],
    education_entries: [],
    social_link_items: [],
    display_order: nextOrder,
    is_published: true,
  };
}

function formStateFromMember(member: TeamMember): TeamFormState {
  const existingAdjust = member.avatar_adjust || member.social_links?._avatar_adjust;
  const skillItems: TeamMemberSkillItem[] =
    Array.isArray(member.skill_items) && member.skill_items.length > 0
      ? member.skill_items.map((item, idx) => ({
          ...item,
          id: item.id || nextLocalId('skill'),
          display_order: typeof item.display_order === 'number' ? item.display_order : idx + 1,
          is_visible: item.is_visible !== false,
        }))
      : (member.skills || []).map((skillName, idx) => ({
          id: nextLocalId('skill'),
          skill_name: skillName,
          skill_category: member.department || 'Core Skill',
          skill_description: '',
          skill_status: null,
          display_order: idx + 1,
          is_visible: true,
        }));

  const projAssocs: EditableProjectAssociationRow[] = (
    Array.isArray(member.project_associations) ? member.project_associations : []
  ).map((a, idx) => ({
    ...a,
    id: a.id || nextLocalId('proj'),
    technologies: Array.isArray(a.technologies) ? a.technologies : [],
    technologiesText: Array.isArray(a.technologies) ? a.technologies.join(', ') : '',
    display_order: typeof a.display_order === 'number' ? a.display_order : idx + 1,
    is_visible: a.is_visible !== false,
  }));

  return {
    id: member.id.startsWith('team-') ? undefined : member.id,
    full_name: member.full_name,
    specialist_slug: resolveMemberCanonicalSlug(member),
    role_title: member.role_title,
    department: member.department || 'Programming & SEO',
    member_status: member.member_status || '',
    bio: member.bio || '',
    short_intro: member.short_intro || '',
    full_bio: member.full_bio || '',
    avatar_url: member.avatar_url || '',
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
      : { ...DEFAULT_PHOTO_ADJUST },
    intro_video_url: member.intro_video_url || '',
    initial_intro_video_url: member.intro_video_url || '',
    skillsText: (member.skills || []).join(', '),
    toolsText: (member.tools || []).join(', '),
    experience_summary: member.experience_summary || '',
    professionalFocusText: (member.professional_focus || []).join('\n'),
    responsibilitiesText: (member.responsibilities || []).join('\n'),
    areasOfInterestText: (member.areas_of_interest || []).join('\n'),
    projectSlugsText: (member.project_slugs || []).join(', '),
    admin_role_key: normalizeStudioAdminRole(member.admin_role_key) || 'creative_admin',
    authorized_email: member.authorized_email || '',
    portfolio_url:
      member.portfolio_url ||
      member.social_links?.portfolio ||
      member.social_links?.website ||
      '',
    public_contact_email:
      member.public_contact_email ||
      (member.show_public_email && member.social_links?.email
        ? member.social_links.email.replace(/^mailto:/i, '').trim()
        : ''),
    public_phone: member.public_phone || member.social_links?.phone || '',
    public_whatsapp: member.public_whatsapp || member.social_links?.whatsapp || '',
    show_public_email: Boolean(member.show_public_email),
    section_visibility: {
      ...DEFAULT_MEMBER_SECTION_VISIBILITY,
      ...(member.section_visibility || {}),
    },
    skill_items: skillItems,
    project_associations: projAssocs,
    experiences: (Array.isArray(member.experiences) ? member.experiences : []).map((exp, idx) => ({
      ...exp,
      id: exp.id || nextLocalId('exp'),
      display_order: typeof exp.display_order === 'number' ? exp.display_order : idx + 1,
      is_visible: exp.is_visible !== false,
    })),
    education_entries: (Array.isArray(member.education_entries) ? member.education_entries : []).map(
      (edu, idx) => ({
        ...edu,
        id: edu.id || nextLocalId('edu'),
        display_order: typeof edu.display_order === 'number' ? edu.display_order : idx + 1,
        is_visible: edu.is_visible !== false,
      })
    ),
    social_link_items: buildInitialSocialLinkItems(member),
    display_order: member.display_order || 1,
    is_published: member.is_published,
    spotlight_meta: member.spotlight_meta || member.social_links?._spotlight || null,
  };
}

function buildDraftMemberFromForm(form: TeamFormState): TeamMember {
  const canonicalSlug =
    normalizeMemberSlug(form.specialist_slug) ||
    normalizeMemberSlug(extractCanonicalTeamTokens(form.full_name)[0]) ||
    normalizeMemberSlug(form.full_name) ||
    'specialist';

  const normalizedSkills = form.skill_items
    .map((s, idx) => ({
      ...s,
      skill_name: s.skill_name.trim(),
      skill_category: s.skill_category.trim() || 'Core Skill',
      skill_description: s.skill_description?.trim() || null,
      skill_status: s.skill_status || null,
      display_order: idx + 1,
    }))
    .filter((s) => s.skill_name !== '');

  const visibleSkillNames = normalizedSkills
    .filter((s) => s.is_visible !== false)
    .map((s) => s.skill_name);

  const legacySkills = splitLinesOrCommas(form.skillsText);
  const skills = legacySkills.length > 0 ? legacySkills : visibleSkillNames;
  const tools = splitLinesOrCommas(form.toolsText);

  const normalizedProjects: TeamMemberProjectAssociation[] = form.project_associations
    .filter((p) => p.project_slug.trim() !== '' || p.project_id)
    .map((p, idx) => ({
      id: p.id,
      project_id: p.project_id || null,
      project_slug: p.project_slug.trim(),
      member_role: p.member_role?.trim() || null,
      contribution: p.contribution?.trim() || null,
      technologies: splitLinesOrCommas(p.technologiesText),
      display_order: idx + 1,
      is_visible: p.is_visible !== false,
    }));

  const mergedProjectSlugs = Array.from(
    new Set([
      ...splitLinesOrCommas(form.projectSlugsText),
      ...normalizedProjects
        .filter((p) => p.is_visible !== false && p.project_slug)
        .map((p) => p.project_slug),
    ])
  );

  const normalizedSocialItems: TeamMemberSocialLinkItem[] = form.social_link_items
    .filter((item) => item.url.trim() !== '')
    .map((item, idx) => {
      const rawUrl = item.url.trim();
      const safeUrl =
        item.platform === 'email'
          ? rawUrl.startsWith('mailto:')
            ? rawUrl
            : rawUrl.includes('@')
            ? `mailto:${rawUrl}`
            : ''
          : sanitizeSafeUrl(rawUrl, '');
      return {
        ...item,
        label: item.label?.trim() || null,
        url: safeUrl || rawUrl,
        display_order: idx + 1,
      };
    });

  const social_links: TeamMember['social_links'] = {};
  for (const item of normalizedSocialItems) {
    if (item.is_public === false || !item.url) continue;
    if (item.platform === 'github') social_links.github = item.url;
    if (item.platform === 'linkedin') social_links.linkedin = item.url;
    if (item.platform === 'facebook') social_links.facebook = item.url;
    if (item.platform === 'instagram') social_links.instagram = item.url;
    if (item.platform === 'x') social_links.x = item.url;
    if (item.platform === 'youtube') social_links.youtube = item.url;
    if (item.platform === 'behance') social_links.behance = item.url;
    if (item.platform === 'dribbble') social_links.dribbble = item.url;
    if (item.platform === 'portfolio') {
      social_links.portfolio = item.url;
      social_links.website = item.url;
    }
    if (item.platform === 'email' && form.show_public_email) {
      social_links.email = item.url;
    }
  }

  const cleanPortfolioUrl = form.portfolio_url.trim()
    ? sanitizeSafeUrl(form.portfolio_url.trim(), '') || ''
    : '';
  const cleanPublicEmail = form.public_contact_email.trim();
  const cleanPublicPhone = form.public_phone.trim();
  const cleanPublicWhatsapp = form.public_whatsapp.trim();

  if (cleanPortfolioUrl) {
    social_links.portfolio = cleanPortfolioUrl;
    social_links.website = cleanPortfolioUrl;
    if (!normalizedSocialItems.some((item) => item.platform === 'portfolio')) {
      normalizedSocialItems.push({
        id: nextLocalId('social-portfolio'),
        platform: 'portfolio',
        label: 'Portfolio',
        url: cleanPortfolioUrl,
        is_public: true,
        display_order: normalizedSocialItems.length + 1,
      });
    }
  }
  if (form.show_public_email && cleanPublicEmail) {
    const mailHref = cleanPublicEmail.startsWith('mailto:')
      ? cleanPublicEmail
      : `mailto:${cleanPublicEmail}`;
    social_links.email = mailHref;
    if (!normalizedSocialItems.some((item) => item.platform === 'email')) {
      normalizedSocialItems.push({
        id: nextLocalId('social-email'),
        platform: 'email',
        label: 'Email',
        url: mailHref,
        is_public: true,
        display_order: normalizedSocialItems.length + 1,
      });
    }
  }
  if (cleanPublicPhone) {
    social_links.phone = cleanPublicPhone;
  }
  if (cleanPublicWhatsapp) {
    social_links.whatsapp = cleanPublicWhatsapp;
  }

  social_links._avatar_adjust = {
    zoom: Number(form.avatar_adjust.zoom.toFixed(2)),
    offset_x: Math.round(form.avatar_adjust.offset_x),
    offset_y: Math.round(form.avatar_adjust.offset_y),
    fit: form.avatar_adjust.fit,
  };
  if (form.spotlight_meta) {
    social_links._spotlight = form.spotlight_meta;
  }

  const normalizedExperiences = form.experiences
    .filter((exp) => exp.role_title.trim() !== '' || exp.organization.trim() !== '')
    .map((exp, idx) => ({
      ...exp,
      role_title: exp.role_title.trim(),
      organization: exp.organization.trim(),
      period_label: exp.period_label?.trim() || null,
      location: exp.location?.trim() || null,
      description: exp.description?.trim() || null,
      display_order: idx + 1,
    }));

  const normalizedEducation = form.education_entries
    .filter((edu) => edu.title.trim() !== '')
    .map((edu, idx) => ({
      ...edu,
      title: edu.title.trim(),
      institution: edu.institution.trim(),
      period_label: edu.period_label?.trim() || null,
      description: edu.description?.trim() || null,
      credential_url: edu.credential_url?.trim()
        ? sanitizeSafeUrl(edu.credential_url.trim(), '') || null
        : null,
      display_order: idx + 1,
    }));

  const draftProfileFields: Partial<TeamMember> = {
    specialist_slug: canonicalSlug,
    short_intro: form.short_intro.trim() || null,
    full_bio: form.full_bio.trim() || null,
    member_status: form.member_status.trim() || null,
    professional_focus: splitLinesOnly(form.professionalFocusText),
    responsibilities: splitLinesOnly(form.responsibilitiesText),
    areas_of_interest: splitLinesOrCommas(form.areasOfInterestText),
    section_visibility: form.section_visibility,
    show_public_email: form.show_public_email,
    portfolio_url: cleanPortfolioUrl || null,
    public_contact_email: cleanPublicEmail || null,
    public_phone: cleanPublicPhone || null,
    public_whatsapp: cleanPublicWhatsapp || null,
    skill_items: normalizedSkills,
    project_associations: normalizedProjects,
    experiences: normalizedExperiences,
    education_entries: normalizedEducation,
    social_link_items: normalizedSocialItems,
  };

  social_links._profile = packMemberExtendedProfileForStorage(draftProfileFields);

  return {
    id: form.id || `draft-${canonicalSlug}`,
    full_name: form.full_name.trim() || 'Team Specialist',
    role_title: form.role_title.trim() || 'Specialist',
    department: form.department.trim() || 'Programming & SEO',
    bio: form.bio.trim(),
    avatar_url: form.avatar_url.trim() || null,
    avatar_adjust: social_links._avatar_adjust,
    spotlight_meta: form.spotlight_meta || null,
    intro_video_url: form.intro_video_url.trim() || null,
    skills,
    tools,
    experience_summary: form.experience_summary.trim() || null,
    project_slugs: mergedProjectSlugs,
    admin_role_key: form.admin_role_key,
    authorized_email: form.authorized_email.trim().toLowerCase() || null,
    specialist_slug: canonicalSlug,
    github_url: social_links.github || null,
    linkedin_url: social_links.linkedin || null,
    social_links,
    display_order: Number(form.display_order) || 1,
    is_published: form.is_published,
    created_at: new Date().toISOString(),
    ...draftProfileFields,
  };
}

export function AdminTeamManager({
  onChanged,
  userRole,
  initialSubTab = 'roster',
}: AdminTeamManagerProps) {
  const { projects: siteProjects } = useSite();
  const [activeSubTab, setActiveSubTab] = useState<
    'roster' | 'hero_spotlight' | 'certificates'
  >(initialSubTab);
  const [certFocusMemberId, setCertFocusMemberId] = useState<string | null>(null);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [allowlist, setAllowlist] = useState<AdminRoleAllowlistItem[]>([]);
  const [loading, setLoading] = useState(true);
  const showSkeleton = useDelayedSkeleton(loading, 160);
  const [editing, setEditing] = useState<TeamFormState | null>(null);
  const [editTab, setEditTab] = useState<EditFormTab>('basic');
  const [previewMember, setPreviewMember] = useState<TeamMember | null>(null);
  const [confirmDeleteMember, setConfirmDeleteMember] = useState<TeamMember | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [uploadingCredentialId, setUploadingCredentialId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savingAllowlist, setSavingAllowlist] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(
    null
  );

  useEffect(() => {
    setActiveSubTab(initialSubTab);
  }, [initialSubTab]);

  const isSuperAdmin = userRole === 'super_admin';

  const slugConflict = useMemo(() => {
    if (!editing) return false;
    const candidate = normalizeMemberSlug(editing.specialist_slug);
    if (!candidate) return false;
    return !isMemberSlugAvailable(members, candidate, editing.id);
  }, [editing, members]);

  const loadMembersAndRoles = async () => {
    if (!isSupabaseConfigured || !supabase) {
      setMembers(BASELINE_TEAM_MEMBERS);
      setLoading(false);
      return;
    }
    setLoading(true);
    const [teamResult, allowRows] = await Promise.all([
      fetchTableRowsWithStatus<Record<string, unknown>>(
        'team_members',
        'display_order',
        true
      ),
      fetchAdminRoleAllowlist(),
    ]);
    setLoading(false);

    if (teamResult.error) {
      setFeedback({ type: 'err', msg: teamResult.error });
      setMembers([]);
    } else {
      const normalized = teamResult.rows.map((row, idx) =>
        normalizeTeamMemberRow(row, idx)
      );
      setMembers(
        normalized.sort((a, b) => a.display_order - b.display_order)
      );
    }

    if (allowRows.length > 0) {
      setAllowlist(allowRows);
    } else {
      setAllowlist(
        DEFAULT_ALLOWLIST_SLOTS.map((slot, idx) => ({
          id: `slot-${idx + 1}`,
          email: slot.email,
          role: slot.role,
          member_name: slot.member_name,
          department: slot.department,
          is_active: true,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        }))
      );
    }
  };

  useEffect(() => {
    void loadMembersAndRoles();
  }, []);

  const openEdit = async (member: TeamMember) => {
    setFeedback(null);
    setEditTab('basic');
    setEditing(formStateFromMember(member));

    // Hydrate normalized relational child tables if Migration 030 has been applied
    const canonicalSlug = resolveMemberCanonicalSlug(member);
    try {
      const hydrated = await fetchTeamMemberFullProfileBySlug(canonicalSlug, {
        includeUnpublished: true,
      });
      if (hydrated.member && hydrated.member.id === member.id) {
        setEditing((prev) => {
          if (!prev || prev.id !== (member.id.startsWith('team-') ? undefined : member.id)) {
            return prev;
          }
          const enriched = formStateFromMember({
            ...member,
            skill_items: hydrated.member?.skill_items?.length
              ? hydrated.member.skill_items
              : member.skill_items,
            project_associations: hydrated.member?.project_associations?.length
              ? hydrated.member.project_associations
              : member.project_associations,
            experiences: hydrated.member?.experiences?.length
              ? hydrated.member.experiences
              : member.experiences,
            education_entries: hydrated.member?.education_entries?.length
              ? hydrated.member.education_entries
              : member.education_entries,
            social_link_items: hydrated.member?.social_link_items?.length
              ? hydrated.member.social_link_items
              : member.social_link_items,
          });
          return enriched;
        });
      }
    } catch {
      // Non-fatal: embedded _profile remains loaded
    }
  };

  const openPreviewForMember = async (member: TeamMember) => {
    const canonicalSlug = resolveMemberCanonicalSlug(member);
    try {
      const hydrated = await fetchTeamMemberFullProfileBySlug(canonicalSlug, {
        includeUnpublished: true,
      });
      setPreviewMember(hydrated.member || member);
    } catch {
      setPreviewMember(member);
    }
  };

  const handlePhotoUpload = async (file: File | null) => {
    if (!file || !editing) return;
    setUploading(true);
    setFeedback(null);
    const upRes = await uploadMediaWithFallback(file, {
      preferredBucket: WEBSITE_MEDIA_BUCKET,
      folder: 'team',
    });

    if (!upRes.success || !upRes.publicUrl) {
      setUploading(false);
      setFeedback({
        type: 'err',
        msg: upRes.error || 'Photo upload failed.',
      });
      return;
    }

    const reachCheck = await verifyUploadedMediaReachable(upRes.publicUrl);
    setUploading(false);
    if (!reachCheck.reachable) {
      await deleteMediaFromStorage(upRes.publicUrl);
      setFeedback({
        type: 'err',
        msg: reachCheck.error || 'Uploaded photo URL could not be verified as publicly readable.',
      });
      return;
    }

    setEditing((prev) =>
      prev ? { ...prev, avatar_url: upRes.publicUrl || '' } : prev
    );
    setFeedback({
      type: 'ok',
      msg: `Uploaded and verified specialist photo in "${upRes.bucketUsed || WEBSITE_MEDIA_BUCKET}". Click Save Specialist to publish.`,
    });
  };

  const handleRemovePhoto = () => {
    if (!editing) return;
    setEditing((prev) => (prev ? { ...prev, avatar_url: '' } : prev));
  };

  const handleVideoUpload = async (file: File | null) => {
    if (!file || !editing) return;
    setUploadingVideo(true);
    setFeedback(null);
    const upRes = await uploadMediaWithFallback(file, {
      preferredBucket: WEBSITE_MEDIA_BUCKET,
      folder: 'team-videos',
    });

    if (!upRes.success || !upRes.publicUrl) {
      setUploadingVideo(false);
      setFeedback({
        type: 'err',
        msg: upRes.error || 'Introduction video upload failed.',
      });
      return;
    }

    const reachCheck = await verifyUploadedMediaReachable(upRes.publicUrl);
    setUploadingVideo(false);
    if (!reachCheck.reachable) {
      await deleteMediaFromStorage(upRes.publicUrl);
      setFeedback({
        type: 'err',
        msg: reachCheck.error || 'Uploaded video URL could not be verified as publicly readable.',
      });
      return;
    }

    setEditing((prev) =>
      prev ? { ...prev, intro_video_url: upRes.publicUrl || '' } : prev
    );
    setFeedback({
      type: 'ok',
      msg: `Uploaded and verified specialist introduction video in "${upRes.bucketUsed || WEBSITE_MEDIA_BUCKET}". Click Save Specialist to publish.`,
    });
  };

  const handleCredentialFileUpload = async (
    entryId: string,
    file: File | null
  ) => {
    if (!file || !editing) return;
    setUploadingCredentialId(entryId);
    setFeedback(null);

    const upRes = await uploadMediaWithFallback(file, {
      preferredBucket: WEBSITE_MEDIA_BUCKET,
      folder: 'certificates',
    });

    if (!upRes.success || !upRes.publicUrl) {
      setUploadingCredentialId(null);
      setFeedback({
        type: 'err',
        msg: upRes.error || 'Credential file upload failed.',
      });
      return;
    }

    const reachCheck = await verifyUploadedMediaReachable(upRes.publicUrl);
    setUploadingCredentialId(null);

    if (!reachCheck.reachable) {
      await deleteMediaFromStorage(upRes.publicUrl);
      setFeedback({
        type: 'err',
        msg:
          reachCheck.error ||
          'Uploaded credential URL could not be verified as publicly readable.',
      });
      return;
    }

    setEditing((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        education_entries: prev.education_entries.map((item) =>
          item.id === entryId
            ? { ...item, credential_url: upRes.publicUrl || '' }
            : item
        ),
      };
    });
    setFeedback({
      type: 'ok',
      msg: `Uploaded credential file to "${upRes.bucketUsed || WEBSITE_MEDIA_BUCKET}". Click Save Department Specialist to publish.`,
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (!editing.full_name.trim() || !editing.role_title.trim()) {
      setFeedback({ type: 'err', msg: 'Full name and role title are required.' });
      return;
    }

    const draft = buildDraftMemberFromForm(editing);
    const derivedSlug = draft.specialist_slug || resolveMemberCanonicalSlug(draft);

    if (!isMemberSlugAvailable(members, derivedSlug, editing.id)) {
      setFeedback({
        type: 'err',
        msg: `Profile slug "/team/${derivedSlug}" is already assigned to another specialist. Choose a unique profile slug.`,
      });
      return;
    }

    setSaving(true);
    setFeedback(null);

    const nextAvatarUrl = draft.avatar_url || null;
    const nextVideoUrl = draft.intro_video_url || null;

    const fullPayload: Record<string, unknown> = {
      name: draft.full_name,
      full_name: draft.full_name,
      position: draft.role_title,
      role_title: draft.role_title,
      department: draft.department || 'Programming & SEO',
      biography: draft.bio || '',
      bio: draft.bio || '',
      short_intro: draft.short_intro || null,
      full_bio: draft.full_bio || null,
      member_status: draft.member_status || null,
      professional_focus: draft.professional_focus || [],
      responsibilities: draft.responsibilities || [],
      areas_of_interest: draft.areas_of_interest || [],
      section_visibility: draft.section_visibility || DEFAULT_MEMBER_SECTION_VISIBILITY,
      show_public_email: Boolean(draft.show_public_email),
      profile_image: nextAvatarUrl,
      avatar_url: nextAvatarUrl,
      avatar_adjust: draft.avatar_adjust,
      spotlight_meta: editing.spotlight_meta || undefined,
      intro_video_url: nextVideoUrl,
      skills: draft.skills,
      tools: draft.tools,
      experience_summary: draft.experience_summary || null,
      project_slugs: draft.project_slugs,
      admin_role_key: draft.admin_role_key,
      authorized_email: draft.authorized_email || null,
      portfolio_url: draft.portfolio_url || null,
      public_contact_email: draft.public_contact_email || null,
      public_phone: draft.public_phone || null,
      public_whatsapp: draft.public_whatsapp || null,
      specialist_slug: derivedSlug,
      social_links: draft.social_links,
      skill_items: draft.skill_items,
      project_associations: draft.project_associations,
      experiences: draft.experiences,
      education_entries: draft.education_entries,
      social_link_items: draft.social_link_items,
      display_order: Number(draft.display_order) || 1,
      is_published: draft.is_published,
      updated_at: new Date().toISOString(),
    };

    const res = await executeAdaptiveUpsert('team_members', fullPayload, editing.id);

    if (!res.success) {
      if (nextAvatarUrl && nextAvatarUrl !== (editing.initial_avatar_url || '')) {
        await deleteMediaFromStorage(nextAvatarUrl);
      }
      if (nextVideoUrl && nextVideoUrl !== (editing.initial_intro_video_url || '')) {
        await deleteMediaFromStorage(nextVideoUrl);
      }
      setSaving(false);
      setFeedback({ type: 'err', msg: res.error || 'Could not save team member.' });
      return;
    }

    const savedId = String(res.data?.id || editing.id || '');
    const persistedAvatar =
      (res.data?.avatar_url ? String(res.data.avatar_url).trim() : null) ||
      (res.data?.profile_image ? String(res.data.profile_image).trim() : null);

    if (nextAvatarUrl && persistedAvatar !== nextAvatarUrl) {
      setSaving(false);
      setFeedback({
        type: 'err',
        msg: 'Database write succeeded without persisting the new team photo reference. Check Supabase team_members column permissions.',
      });
      return;
    }

    // Sync normalized relational profile tables if Migration 030 exists
    await syncTeamMemberRelationalProfile(savedId, draft, siteProjects);

    // Keep matching Teams slot in WebsiteSectionMedia synchronized
    try {
      const allSecMedia = await fetchAllWebsiteSectionMediaAdmin(false);
      const memberTokens = extractCanonicalTeamTokens(editing.full_name);
      const matchingSlot = allSecMedia.find((m) => {
        if (m.section_key !== 'teams') return false;
        const slot = (m.slot_key || '').toLowerCase();
        if (!slot.startsWith('member_')) return false;
        const keyName = slot.replace('member_', '');
        return (
          keyName === derivedSlug ||
          memberTokens.some((tok) => tok === keyName || keyName.includes(tok))
        );
      });
      if (matchingSlot) {
        await saveWebsiteSectionMedia({
          ...matchingSlot,
          title: `Team Portrait — ${draft.full_name}`,
          alt_text: `${draft.full_name} — ${draft.department || 'NITROX'}`,
          media_url: nextAvatarUrl || '',
          thumbnail_url: nextAvatarUrl || '',
          is_published: Boolean(nextAvatarUrl) && draft.is_published,
        });
      }
    } catch {
      // Non-fatal
    }

    invalidateQueryCache('public_bundle');
    broadcastCmsUpdate('team_members', editing.id ? 'update' : 'create');

    // Delete replaced Storage assets ONLY after DB save & confirmation succeeded
    if (
      editing.initial_avatar_url &&
      editing.initial_avatar_url !== (nextAvatarUrl || '')
    ) {
      await deleteMediaFromStorage(editing.initial_avatar_url);
    }
    if (
      editing.initial_intro_video_url &&
      editing.initial_intro_video_url !== (nextVideoUrl || '')
    ) {
      await deleteMediaFromStorage(editing.initial_intro_video_url);
    }

    await logStudioActivity(
      editing.id ? 'update' : 'create',
      'team_members',
      savedId
    );
    setSaving(false);
    setEditing(null);
    await loadMembersAndRoles();
    await onChanged();
    setFeedback({
      type: 'ok',
      msg: `Department specialist & dedicated profile "/team/${derivedSlug}" saved and verified in Supabase.`,
    });
  };

  const handleSaveAllowlistRow = async (row: AdminRoleAllowlistItem) => {
    setSavingAllowlist(row.role);
    setFeedback(null);
    const res = await saveAdminRoleAllowlistItem({
      id: row.id?.startsWith('slot-') ? undefined : row.id,
      email: row.email,
      role: row.role,
      member_name: row.member_name,
      department: row.department,
      is_active: row.is_active,
    });
    setSavingAllowlist(null);

    if (!res.success) {
      setFeedback({
        type: 'err',
        msg:
          res.error ||
          'Could not save Gmail role mapping. Run migration 009_agency_business_platform.sql in Supabase first.',
      });
      return;
    }

    await loadMembersAndRoles();
    setFeedback({
      type: 'ok',
      msg: `Authorized Gmail (${row.email}) mapped to ${row.member_name} (${row.role}).`,
    });
  };

  const handleTogglePublish = async (member: TeamMember) => {
    const res = await executeAdaptiveUpsert(
      'team_members',
      {
        ...member,
        name: member.full_name,
        position: member.role_title,
        is_published: !member.is_published,
      },
      member.id
    );
    if (!res.success) {
      setFeedback({ type: 'err', msg: res.error || 'Could not update publish status.' });
      return;
    }
    invalidateQueryCache('public_bundle');
    broadcastCmsUpdate('team_members', 'update');
    await logStudioActivity('toggle_publish', 'team_members', member.id);
    await loadMembersAndRoles();
    await onChanged();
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
        msg: r1.error || r2.error || 'Could not reorder team specialists.',
      });
      return;
    }
    invalidateQueryCache('public_bundle');
    broadcastCmsUpdate('team_members', 'reorder');
    await loadMembersAndRoles();
    await onChanged();
  };

  const handleDelete = async (member: TeamMember) => {
    setConfirmDeleteMember(null);
    const res = await executeAdaptiveDelete('team_members', member.id);
    if (!res.success) {
      setFeedback({ type: 'err', msg: res.error || 'Could not delete team member.' });
      return;
    }
    if (editing?.id === member.id) {
      setEditing(null);
    }
    try {
      const allSecMedia = await fetchAllWebsiteSectionMediaAdmin(false);
      const memberTokens = extractCanonicalTeamTokens(member.full_name);
      const derivedSlug = normalizeMemberSlug(member.specialist_slug || member.full_name);
      const matchingSlot = allSecMedia.find((m) => {
        if (m.section_key !== 'teams') return false;
        const slot = (m.slot_key || '').toLowerCase();
        if (!slot.startsWith('member_')) return false;
        const keyName = slot.replace('member_', '');
        return (
          keyName === derivedSlug ||
          memberTokens.some((tok) => tok === keyName || keyName.includes(tok))
        );
      });
      if (matchingSlot) {
        await saveWebsiteSectionMedia({
          ...matchingSlot,
          is_published: false,
          is_deleted: true,
        });
      }
    } catch {
      // Non-fatal
    }
    if (member.avatar_url) {
      await deleteMediaFromStorage(member.avatar_url);
    }
    if (member.intro_video_url) {
      await deleteMediaFromStorage(member.intro_video_url);
    }
    invalidateQueryCache('public_bundle');
    broadcastCmsUpdate('team_members', 'delete');
    await logStudioActivity('delete', 'team_members', member.id);
    await loadMembersAndRoles();
    await onChanged();
    setFeedback({ type: 'ok', msg: `Removed ${member.full_name} from Team Manager.` });
  };

  const moveArrayItem = <T,>(arr: T[], idx: number, dir: -1 | 1): T[] => {
    const target = idx + dir;
    if (target < 0 || target >= arr.length) return arr;
    const next = [...arr];
    const [picked] = next.splice(idx, 1);
    next.splice(target, 0, picked);
    return next;
  };

  return (
    <div className="max-w-5xl space-y-8">
      {/* Sub-navigation between Team Roster & Hero Spotlight Manager */}
      <div className="flex flex-wrap items-center gap-2 border-b border-white/10 pb-3">
        <button
          type="button"
          onClick={() => setActiveSubTab('roster')}
          className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer ${
            activeSubTab === 'roster'
              ? 'bg-[#164BFF] text-white'
              : 'bg-white/5 text-[#9AA7B4] hover:text-white border border-white/10'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>Team Roster &amp; Member Profiles</span>
        </button>
        <button
          type="button"
          data-testid="team-tab-hero-spotlight"
          onClick={() => setActiveSubTab('hero_spotlight')}
          className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer ${
            activeSubTab === 'hero_spotlight'
              ? 'bg-[#B7FF00] text-[#050814]'
              : 'bg-white/5 text-[#9AA7B4] hover:text-white border border-white/10'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Hero 6s Spotlight System</span>
        </button>
        <button
          type="button"
          data-testid="team-tab-certificates"
          onClick={() => setActiveSubTab('certificates')}
          className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer ${
            activeSubTab === 'certificates'
              ? 'bg-[#B7FF00] text-[#050814]'
              : 'bg-white/5 text-[#9AA7B4] hover:text-white border border-white/10'
          }`}
        >
          <Award className="w-3.5 h-3.5" />
          <span>Certificates &amp; Credentials</span>
        </button>
      </div>

      {activeSubTab === 'hero_spotlight' ? (
        <AdminHeroSpotlightManager
          onChanged={async () => {
            await loadMembersAndRoles();
            await onChanged();
          }}
        />
      ) : activeSubTab === 'certificates' ? (
        <AdminTeamCertificatesPanel
          members={members}
          initialMemberId={certFocusMemberId}
          onChanged={async () => {
            await loadMembersAndRoles();
            await onChanged();
          }}
        />
      ) : (
        <>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="font-display text-2xl font-bold text-white flex items-center gap-2.5">
                <Users className="w-6 h-6 text-[#B7FF00]" />
                <span>Agency Team Roster &amp; Individual Profiles</span>
              </h1>
              <p className="text-xs text-[#7C8794] mt-1">
                Manage Our Teams cards, dedicated member profile URLs (/team/:slug), structured skills, linked projects, experience, credentials, social links, and authorized Admin roles.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setFeedback(null);
                setEditTab('basic');
                setEditing(createEmptyForm(members.length + 1));
              }}
              className="px-4 py-2.5 rounded-xl bg-[#B7FF00] hover:bg-[#C8FF33] text-[#080D12] font-bold text-xs inline-flex items-center gap-2 shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Team Specialist</span>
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

          {confirmDeleteMember && (
            <div className="p-4 rounded-xl bg-red-500/15 border border-red-500/40 flex items-center justify-between gap-3 text-xs text-red-200">
              <span>
                Confirm deletion of <strong>{confirmDeleteMember.full_name}</strong> from Team Management?
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteMember(null)}
                  className="px-3 py-1 rounded bg-white/10 text-white font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(confirmDeleteMember)}
                  className="px-3 py-1 rounded bg-red-600 text-white font-semibold"
                >
                  Confirm Delete
                </button>
              </div>
            </div>
          )}

          {/* 4-Admin Role & Individual Gmail Mapping Panel (Super Admin only) */}
          {isSuperAdmin && (
            <div className="bg-[#111820] border border-[#B7FF00]/35 rounded-2xl p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-3">
                <div>
                  <span className="text-[10px] font-mono font-bold uppercase text-[#B7FF00]">
                    FOUR SEPARATE AUTHORIZED ADMIN ACCOUNTS (RBAC ALLOWLIST)
                  </span>
                  <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-[#B7FF00]" />
                    <span>Map Jibon, Madhu, Rocky &amp; Bayazid to Individual Admin Gmails</span>
                  </h2>
                </div>
                <span className="text-[11px] font-mono text-[#9AA7B4]">
                  Each admin logs in with their own Gmail + individual password
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {allowlist.map((slot, idx) => {
                  const roleInfo = Object.values(STUDIO_ROLE_DEFINITIONS).find(
                    (r) => r.role === slot.role
                  );
                  return (
                    <div
                      key={slot.id || `slot-${idx}`}
                      className="p-4 rounded-xl bg-[#080D12] border border-white/10 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-[10px] font-mono font-bold uppercase text-[#B7FF00]">
                            {roleInfo?.label || slot.role}
                          </p>
                          <p className="font-display text-sm font-bold text-white">
                            {slot.member_name} — {slot.department}
                          </p>
                        </div>
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-[#B7FF00]/20 text-[#B7FF00]">
                          {slot.role}
                        </span>
                      </div>

                      {roleInfo && (
                        <p className="text-[11px] text-[#7C8794] leading-snug">
                          {roleInfo.description}
                        </p>
                      )}

                      <div className="flex items-center gap-2">
                        <div className="relative flex-1">
                          <Mail className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#B7FF00]" />
                          <input
                            type="email"
                            value={slot.email}
                            onChange={(e) => {
                              const val = e.target.value;
                              setAllowlist((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, email: val } : item
                                )
                              );
                            }}
                            placeholder="specialist@gmail.com"
                            className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#111820] border border-white/15 text-xs text-white font-mono"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={savingAllowlist === slot.role}
                          onClick={() => void handleSaveAllowlistRow(slot)}
                          className="px-3 py-1.5 rounded-lg bg-[#B7FF00] hover:bg-[#C8FF33] text-[#080D12] font-bold text-xs shrink-0"
                        >
                          {savingAllowlist === slot.role ? 'Saving...' : 'Save Gmail'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Editor Form */}
          {editing && (
            <form
              onSubmit={handleSave}
              data-testid="admin-team-profile-editor"
              className="bg-[#111820] border border-[#B7FF00]/40 rounded-2xl p-6 space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
                <div>
                  <h2 className="font-display text-base font-bold text-[#B7FF00]">
                    {editing.id
                      ? `Edit Specialist & Profile — ${editing.full_name || 'Member'}`
                      : 'Add / Sync Department Specialist Profile'}
                  </h2>
                  <p className="text-[11px] font-mono text-[#7C8794]">
                    Public URL: /team/
                    {normalizeMemberSlug(editing.specialist_slug) ||
                      normalizeMemberSlug(editing.full_name) ||
                      'slug'}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewMember(buildDraftMemberFromForm(editing))}
                    data-testid="admin-preview-draft-profile-btn"
                    className="px-3.5 py-1.5 rounded-lg bg-[#164BFF]/20 hover:bg-[#164BFF] text-white border border-[#164BFF]/50 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-[#B7FF00]" />
                    <span>Preview Profile</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditing(null)}
                    aria-label="Close editor"
                    className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-[#B8C2CC]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Editor Section Sub-Tabs */}
              <div className="flex flex-wrap gap-1.5 border-b border-white/10 pb-3">
                {(
                  [
                    { id: 'basic', label: 'Basic & Photo', icon: Users },
                    { id: 'story', label: 'About, Focus & Visibility', icon: UserCheck },
                    { id: 'skills', label: `Skills (${editing.skill_items.length}) & Tools`, icon: Layers },
                    { id: 'projects', label: `Linked Projects (${editing.project_associations.length})`, icon: FolderGit2 },
                    { id: 'credentials', label: `Experience & Credentials (${editing.experiences.length + editing.education_entries.length})`, icon: GraduationCap },
                    { id: 'social', label: `Social Links (${editing.social_link_items.length})`, icon: Globe },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = editTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setEditTab(tab.id)}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#B7FF00] text-[#050814]'
                          : 'bg-[#080D12] text-[#9AA7B4] hover:text-white border border-white/10'
                      }`}
                    >
                      <Icon className="w-3 h-3" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* TAB 1: BASIC INFO, SLUG, PHOTO & CARD BIO */}
              {editTab === 'basic' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                      Specialist Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={editing.full_name}
                      onChange={(e) => {
                        const val = e.target.value;
                        const shouldAutoSlug =
                          !editing.id &&
                          (!editing.specialist_slug ||
                            editing.specialist_slug ===
                              normalizeMemberSlug(editing.full_name));
                        setEditing({
                          ...editing,
                          full_name: val,
                          specialist_slug: shouldAutoSlug
                            ? normalizeMemberSlug(extractCanonicalTeamTokens(val)[0] || val)
                            : editing.specialist_slug,
                        });
                      }}
                      placeholder="e.g. Mr. Madhu Sudhuon Barman"
                      className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-mono text-[#B8C2CC]">
                        Unique Profile Slug (/team/...) *
                      </label>
                      {slugConflict ? (
                        <span className="text-[10px] font-mono text-red-400">
                          Already used
                        </span>
                      ) : editing.specialist_slug ? (
                        <span className="text-[10px] font-mono text-[#B7FF00]">
                          Available
                        </span>
                      ) : null}
                    </div>
                    <input
                      type="text"
                      value={editing.specialist_slug}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          specialist_slug: e.target.value
                            .toLowerCase()
                            .replace(/[^a-z0-9-]+/g, '-'),
                        })
                      }
                      placeholder="e.g. madhu"
                      className={`w-full px-3.5 py-2 bg-[#080D12] border rounded-lg text-xs font-mono text-white ${
                        slugConflict ? 'border-red-500' : 'border-white/15'
                      }`}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                      Role Title *
                    </label>
                    <input
                      type="text"
                      required
                      value={editing.role_title}
                      onChange={(e) => setEditing({ ...editing, role_title: e.target.value })}
                      placeholder="e.g. Director of Full-Stack Programming & Technical SEO"
                      className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                      Agency Department
                    </label>
                    <input
                      type="text"
                      value={editing.department}
                      onChange={(e) => setEditing({ ...editing, department: e.target.value })}
                      placeholder="e.g. Programming & SEO"
                      className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                      Optional Profile Status Tag (Blank = Hidden)
                    </label>
                    <input
                      type="text"
                      value={editing.member_status}
                      onChange={(e) =>
                        setEditing({ ...editing, member_status: e.target.value })
                      }
                      placeholder="e.g. Available for Collaboration / Leading Delivery"
                      className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                      Mapped Admin Role
                    </label>
                    <select
                      value={editing.admin_role_key}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          admin_role_key: e.target.value as StudioAdminRole,
                        })
                      }
                      className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                    >
                      <option value="super_admin">Main Super Admin — Madhu (Programming &amp; SEO)</option>
                      <option value="creative_admin">Creative Admin — Jibon (Creative, 3D &amp; UI/UX)</option>
                      <option value="marketing_admin">Marketing Admin — Rocky (Marketing &amp; Graphics)</option>
                      <option value="project_admin">Project Manager Admin — Bayazid (PM &amp; Cybersecurity)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                      Private Authorized Admin Gmail (Never Shown Publicly)
                    </label>
                    <input
                      type="email"
                      value={editing.authorized_email}
                      onChange={(e) =>
                        setEditing({ ...editing, authorized_email: e.target.value })
                      }
                      placeholder="specialist@gmail.com"
                      className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                      Portfolio Website URL (Optional)
                    </label>
                    <input
                      type="url"
                      value={editing.portfolio_url}
                      onChange={(e) =>
                        setEditing({ ...editing, portfolio_url: e.target.value })
                      }
                      placeholder="https://portfolio.example.com"
                      className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                      Public Contact Email (Shown Only When Enabled)
                    </label>
                    <input
                      type="email"
                      value={editing.public_contact_email}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          public_contact_email: e.target.value,
                        })
                      }
                      placeholder="contact@example.com"
                      className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                      Public Contact Phone (Optional)
                    </label>
                    <input
                      type="text"
                      value={editing.public_phone}
                      onChange={(e) =>
                        setEditing({ ...editing, public_phone: e.target.value })
                      }
                      placeholder="+880..."
                      className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                      Public WhatsApp (Optional)
                    </label>
                    <input
                      type="text"
                      value={editing.public_whatsapp}
                      onChange={(e) =>
                        setEditing({ ...editing, public_whatsapp: e.target.value })
                      }
                      placeholder="+880... or https://wa.me/..."
                      className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                    />
                  </div>

                  <div className="sm:col-span-2 flex flex-wrap items-center gap-6">
                    <label className="inline-flex items-center gap-2 text-xs text-white cursor-pointer py-1.5">
                      <input
                        type="checkbox"
                        checked={editing.is_published}
                        onChange={(e) =>
                          setEditing({ ...editing, is_published: e.target.checked })
                        }
                        className="accent-[#B7FF00] w-4 h-4"
                      />
                      <span className="font-semibold">
                        Published publicly (Team card &amp; /team/{editing.specialist_slug || 'slug'})
                      </span>
                    </label>
                    <label className="inline-flex items-center gap-2 text-xs text-[#B8C2CC] cursor-pointer py-1.5">
                      <input
                        type="checkbox"
                        checked={editing.show_public_email}
                        onChange={(e) =>
                          setEditing({
                            ...editing,
                            show_public_email: e.target.checked,
                          })
                        }
                        className="accent-[#B7FF00] w-4 h-4"
                      />
                      <span>Display Public Contact Email on Profile</span>
                    </label>
                  </div>

                  {/* Profile Photo Upload + Live Photo Adjust & Card Preview */}
                  <div className="sm:col-span-2 space-y-3 pt-2 border-t border-white/10">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-mono text-[#B8C2CC]">
                        Profile Photo (Upload or URL) &amp; Photo Framing Adjust
                      </label>
                      <span className="text-[10px] font-mono text-[#B7FF00]">
                        Bucket: {WEBSITE_MEDIA_BUCKET}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      {editing.avatar_url && (
                        <img
                          src={
                            resolveWebsiteMediaUrl(
                              sanitizeImageSrc(editing.avatar_url) || editing.avatar_url,
                              WEBSITE_MEDIA_BUCKET
                            )
                          }
                          alt="Profile preview"
                          className="w-11 h-11 rounded-xl object-cover border border-[#B7FF00]/40"
                        />
                      )}
                      <input
                        type="text"
                        value={editing.avatar_url}
                        onChange={(e) =>
                          setEditing({ ...editing, avatar_url: e.target.value })
                        }
                        placeholder="/assets/... or https://..."
                        className="flex-1 px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                      />
                      <label className="px-3.5 py-2 rounded-lg bg-[#17202B] hover:bg-[#B7FF00] text-white hover:text-[#080D12] text-xs font-bold cursor-pointer inline-flex items-center gap-1.5">
                        <Upload className="w-3.5 h-3.5" />
                        <span>
                          {uploading
                            ? 'Uploading...'
                            : editing.avatar_url
                            ? 'Replace Photo'
                            : 'Upload Photo'}
                        </span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/svg+xml"
                          onChange={(e) =>
                            void handlePhotoUpload(e.target.files?.[0] || null)
                          }
                          className="hidden"
                        />
                      </label>
                      {editing.avatar_url && (
                        <button
                          type="button"
                          onClick={() => void handleRemovePhoto()}
                          className="px-2.5 py-2 rounded-lg bg-white/5 hover:bg-[#EF4444]/20 text-[#9AA7B4] hover:text-[#EF4444] text-xs font-mono"
                        >
                          Remove
                        </button>
                      )}
                    </div>

                    {/* Photo Adjust Controls + Live Compact Pillar Card Preview */}
                    <div
                      data-testid="admin-photo-adjust-panel"
                      className="rounded-2xl bg-[#080D12] border border-[#164BFF]/40 p-4 grid grid-cols-1 md:grid-cols-12 gap-5 items-center"
                    >
                      <div className="md:col-span-5 flex flex-col items-center">
                        <span className="text-[10px] font-mono uppercase tracking-wider text-[#B7FF00] mb-2">
                          Live Card &amp; Bio Preview
                        </span>
                        <div className="w-[184px]">
                          {(() => {
                            const previewUrl = editing.avatar_url
                              ? resolveWebsiteMediaUrl(
                                  sanitizeImageSrc(editing.avatar_url) || editing.avatar_url,
                                  WEBSITE_MEDIA_BUCKET
                                )
                              : null;
                            const previewFit =
                              editing.avatar_adjust.fit === 'auto'
                                ? isCircularBadgeAvatar(previewUrl)
                                  ? 'circle'
                                  : 'contain'
                                : editing.avatar_adjust.fit;
                            const previewVars = {
                              '--avatar-scale': String(editing.avatar_adjust.zoom),
                              '--avatar-x': `${editing.avatar_adjust.offset_x}%`,
                              '--avatar-y': `${editing.avatar_adjust.offset_y}%`,
                            } as React.CSSProperties;

                            return (
                              <>
                                <div className="relative h-[222px] w-full overflow-hidden bg-[#050814]">
                                  <div className="absolute left-0 top-0 bottom-0 w-[56%] rounded-tl-[28px] bg-gradient-to-b from-[#164BFF] via-[#1342E3] to-[#0B2BAE] overflow-hidden">
                                    <span className="nitrox-team-pillar-text pointer-events-none select-none absolute left-1.5 top-4 font-display text-[28px] font-black tracking-tight leading-none">
                                      Directors
                                    </span>
                                  </div>
                                  <div className="relative z-10 w-full h-full flex items-end justify-center overflow-hidden">
                                    {previewUrl ? (
                                      previewFit === 'circle' ? (
                                        <div className="w-full h-full flex items-center justify-center pb-10 pt-3 px-3">
                                          <img
                                            src={previewUrl}
                                            alt="Adjusted preview"
                                            style={previewVars}
                                            className="w-[78%] aspect-square object-cover nitrox-circular-avatar-clip nitrox-adjustable-avatar"
                                          />
                                        </div>
                                      ) : previewFit === 'cover' ? (
                                        <img
                                          src={previewUrl}
                                          alt="Adjusted preview"
                                          style={previewVars}
                                          className="w-full h-full object-cover object-top nitrox-adjustable-avatar"
                                        />
                                      ) : (
                                        <img
                                          src={previewUrl}
                                          alt="Adjusted preview"
                                          style={previewVars}
                                          className="w-[94%] h-[88%] object-contain object-bottom nitrox-adjustable-avatar"
                                        />
                                      )
                                    ) : (
                                      <div className="w-full h-full flex items-center justify-center text-xs font-mono text-white/50">
                                        No Photo
                                      </div>
                                    )}
                                  </div>
                                  <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-[44%] bg-gradient-to-t from-[#164BFF] via-[#164BFF]/92 via-42% to-transparent" />
                                  <div className="absolute inset-x-0 bottom-0 z-30 px-2.5 pb-2 pt-6 text-left">
                                    <p className="font-display text-xs font-extrabold text-white truncate">
                                      {editing.full_name || 'Specialist Name'}
                                    </p>
                                    <p className="text-[10px] font-semibold text-[#B7FF00] truncate">
                                      {editing.department || editing.role_title || 'Department'}
                                    </p>
                                  </div>
                                </div>
                                <p className="mt-2 text-[10px] text-white/75 leading-snug line-clamp-3 text-left">
                                  {editing.bio || 'Bio text will appear right here below the team card.'}
                                </p>
                              </>
                            );
                          })()}
                        </div>
                      </div>

                      <div className="md:col-span-7 space-y-3.5">
                        <div className="flex items-center justify-between">
                          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-white">
                            <Sliders className="w-3.5 h-3.5 text-[#B7FF00]" />
                            <span>Photo Adjust Controls</span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setEditing({
                                ...editing,
                                avatar_adjust: { ...DEFAULT_PHOTO_ADJUST },
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/8 hover:bg-[#164BFF] text-[10px] font-mono text-white transition-colors cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Reset Adjust</span>
                          </button>
                        </div>

                        <div className="space-y-1.5">
                          <label className="block text-[11px] font-mono text-[#B8C2CC]">
                            Photo Fit Style
                          </label>
                          <div className="grid grid-cols-4 gap-1.5">
                            {(
                              [
                                { id: 'auto', label: 'Auto' },
                                { id: 'contain', label: 'Cutout' },
                                { id: 'cover', label: 'Fill' },
                                { id: 'circle', label: 'Circle' },
                              ] as const
                            ).map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() =>
                                  setEditing({
                                    ...editing,
                                    avatar_adjust: {
                                      ...editing.avatar_adjust,
                                      fit: opt.id,
                                    },
                                  })
                                }
                                className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                                  editing.avatar_adjust.fit === opt.id
                                    ? 'bg-[#B7FF00] text-[#050814]'
                                    : 'bg-white/5 hover:bg-white/10 text-white/80'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px] font-mono">
                            <label htmlFor="team-photo-zoom" className="text-[#B8C2CC]">
                              Photo Size / Zoom
                            </label>
                            <span className="text-[#B7FF00] font-bold tabular-nums">
                              {Math.round(editing.avatar_adjust.zoom * 100)}%
                            </span>
                          </div>
                          <input
                            id="team-photo-zoom"
                            type="range"
                            min={0.6}
                            max={1.8}
                            step={0.02}
                            value={editing.avatar_adjust.zoom}
                            onChange={(e) =>
                              setEditing({
                                ...editing,
                                avatar_adjust: {
                                  ...editing.avatar_adjust,
                                  zoom: parseFloat(e.target.value),
                                },
                              })
                            }
                            className="w-full accent-[#B7FF00] cursor-pointer"
                          />
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px] font-mono">
                            <label htmlFor="team-photo-x" className="text-[#B8C2CC]">
                              Move Left / Right (X)
                            </label>
                            <span className="text-[#B7FF00] font-bold tabular-nums">
                              {editing.avatar_adjust.offset_x > 0
                                ? `+${editing.avatar_adjust.offset_x}%`
                                : `${editing.avatar_adjust.offset_x}%`}
                            </span>
                          </div>
                          <input
                            id="team-photo-x"
                            type="range"
                            min={-40}
                            max={40}
                            step={1}
                            value={editing.avatar_adjust.offset_x}
                            onChange={(e) =>
                              setEditing({
                                ...editing,
                                avatar_adjust: {
                                  ...editing.avatar_adjust,
                                  offset_x: parseInt(e.target.value, 10),
                                },
                              })
                            }
                            className="w-full accent-[#B7FF00] cursor-pointer"
                          />
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px] font-mono">
                            <label htmlFor="team-photo-y" className="text-[#B8C2CC]">
                              Move Up / Down (Y)
                            </label>
                            <span className="text-[#B7FF00] font-bold tabular-nums">
                              {editing.avatar_adjust.offset_y > 0
                                ? `+${editing.avatar_adjust.offset_y}%`
                                : `${editing.avatar_adjust.offset_y}%`}
                            </span>
                          </div>
                          <input
                            id="team-photo-y"
                            type="range"
                            min={-40}
                            max={40}
                            step={1}
                            value={editing.avatar_adjust.offset_y}
                            onChange={(e) =>
                              setEditing({
                                ...editing,
                                avatar_adjust: {
                                  ...editing.avatar_adjust,
                                  offset_y: parseInt(e.target.value, 10),
                                },
                              })
                            }
                            className="w-full accent-[#B7FF00] cursor-pointer"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Optional Introduction Video */}
                  <div className="sm:col-span-2 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-mono text-[#B8C2CC]">
                        Team Introduction Video (Optional MP4/WebM)
                      </label>
                      <span className="text-[10px] font-mono text-[#B7FF00]">
                        Bucket: {WEBSITE_MEDIA_BUCKET}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <input
                        type="text"
                        value={editing.intro_video_url}
                        onChange={(e) =>
                          setEditing({ ...editing, intro_video_url: e.target.value })
                        }
                        placeholder="https://... or upload MP4/WebM introduction video"
                        className="flex-1 px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                      />
                      <label className="px-3.5 py-2 rounded-lg bg-[#17202B] hover:bg-[#B7FF00] text-white hover:text-[#080D12] text-xs font-bold cursor-pointer inline-flex items-center gap-1.5">
                        <Upload className="w-3.5 h-3.5" />
                        <span>
                          {uploadingVideo
                            ? 'Uploading...'
                            : editing.intro_video_url
                            ? 'Replace Video'
                            : 'Upload Video'}
                        </span>
                        <input
                          type="file"
                          accept="video/mp4,video/webm"
                          onChange={(e) =>
                            void handleVideoUpload(e.target.files?.[0] || null)
                          }
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="sm:col-span-2">
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-mono text-[#B7FF00] font-bold">
                        Card Summary Biography (Shown below the Team Card on Home &amp; Our Teams)
                      </label>
                      <span className="text-[10px] font-mono text-[#9AA7B4]">
                        {editing.bio.length} chars
                      </span>
                    </div>
                    <textarea
                      rows={3}
                      value={editing.bio}
                      onChange={(e) => setEditing({ ...editing, bio: e.target.value })}
                      placeholder="Write a concise 2-3 line biography shown directly below this member's card..."
                      className="w-full px-3.5 py-2 bg-[#080D12] border border-[#164BFF]/50 focus:border-[#B7FF00] rounded-lg text-xs text-white outline-none"
                    />
                  </div>
                </div>
              )}

              {/* TAB 2: ABOUT STORY, FOCUS AREAS, RESPONSIBILITIES & VISIBILITY */}
              {editTab === 'story' && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-mono text-[#B7FF00] mb-1">
                      Short Intro Headline (Shown at top of Profile Page About section)
                    </label>
                    <input
                      type="text"
                      value={editing.short_intro}
                      onChange={(e) =>
                        setEditing({ ...editing, short_intro: e.target.value })
                      }
                      placeholder="e.g. Building scalable TypeScript systems and search-optimized web architecture at NITROX."
                      className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                      Detailed Profile Bio (Full casual-professional story on Profile Page)
                    </label>
                    <textarea
                      rows={4}
                      value={editing.full_bio}
                      onChange={(e) => setEditing({ ...editing, full_bio: e.target.value })}
                      placeholder="Write a personal, authentic overview of background, day-to-day craft, and team role..."
                      className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                      Department Experience Focus (Shown in Engineering Focus highlight box)
                    </label>
                    <textarea
                      rows={2}
                      value={editing.experience_summary}
                      onChange={(e) =>
                        setEditing({ ...editing, experience_summary: e.target.value })
                      }
                      placeholder="e.g. Full-stack TypeScript & Supabase architecture, technical SEO audits..."
                      className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                        Professional Focus (one per line)
                      </label>
                      <textarea
                        rows={4}
                        value={editing.professionalFocusText}
                        onChange={(e) =>
                          setEditing({ ...editing, professionalFocusText: e.target.value })
                        }
                        placeholder="Web Architecture&#10;Technical SEO&#10;Performance Optimization"
                        className="w-full px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                        Key Responsibilities (one per line)
                      </label>
                      <textarea
                        rows={4}
                        value={editing.responsibilitiesText}
                        onChange={(e) =>
                          setEditing({ ...editing, responsibilitiesText: e.target.value })
                        }
                        placeholder="Lead frontend & database reviews&#10;Architect client delivery pipelines"
                        className="w-full px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                        Areas of Interest (one per line or comma)
                      </label>
                      <textarea
                        rows={4}
                        value={editing.areasOfInterestText}
                        onChange={(e) =>
                          setEditing({ ...editing, areasOfInterestText: e.target.value })
                        }
                        placeholder="Edge Runtime Systems&#10;Core Web Vitals&#10;Open Source Tooling"
                        className="w-full px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                      />
                    </div>
                  </div>

                  {/* Section Visibility Toggles + Public Email Privacy Toggle */}
                  <div className="p-4 rounded-xl bg-[#080D12] border border-white/10 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-mono font-bold text-[#B7FF00]">
                        Profile Section Visibility Controls
                      </span>
                      <label className="inline-flex items-center gap-2 text-xs text-white cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editing.show_public_email}
                          onChange={(e) =>
                            setEditing({
                              ...editing,
                              show_public_email: e.target.checked,
                            })
                          }
                          className="accent-[#B7FF00]"
                        />
                        <span>Allow approved public email link on profile</span>
                      </label>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
                      {VISIBILITY_TOGGLES.map((item) => (
                        <label
                          key={item.key}
                          className="inline-flex items-center gap-2 px-2.5 py-2 rounded-lg bg-[#111820] border border-white/10 text-[11px] text-white cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={editing.section_visibility[item.key] !== false}
                            onChange={(e) =>
                              setEditing({
                                ...editing,
                                section_visibility: {
                                  ...editing.section_visibility,
                                  [item.key]: e.target.checked,
                                },
                              })
                            }
                            className="accent-[#B7FF00]"
                          />
                          <span className="truncate">{item.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: STRUCTURED SKILLS & TOOLS */}
              {editTab === 'skills' && (
                <div className="space-y-5">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                        Team Card Focus Skills Summary (comma-separated, shown on Team Cards)
                      </label>
                      <input
                        type="text"
                        value={editing.skillsText}
                        onChange={(e) => setEditing({ ...editing, skillsText: e.target.value })}
                        placeholder="React, TypeScript, Technical SEO, UI/UX Design"
                        className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                        Department Tools &amp; Software (comma-separated)
                      </label>
                      <input
                        type="text"
                        value={editing.toolsText}
                        onChange={(e) => setEditing({ ...editing, toolsText: e.target.value })}
                        placeholder="Figma, Blender 3D, Unreal Engine, Photoshop, Illustrator"
                        className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                      />
                    </div>
                  </div>

                  <div className="space-y-3 pt-2 border-t border-white/10">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-xs font-mono font-bold text-[#B7FF00]">
                          Structured Profile Skills (Optional Status Tag — Zero Synthetic Percentages)
                        </h3>
                        <p className="text-[11px] text-[#7C8794]">
                          Group skills by category and optionally tag a real focus stage (Learning, Practicing, Building Projects, Experienced).
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setEditing({
                            ...editing,
                            skill_items: [
                              ...editing.skill_items,
                              {
                                id: nextLocalId('skill'),
                                skill_name: '',
                                skill_category: editing.department || 'Core Skill',
                                skill_description: '',
                                skill_status: null,
                                display_order: editing.skill_items.length + 1,
                                is_visible: true,
                              },
                            ],
                          })
                        }
                        className="px-3 py-1.5 rounded-lg bg-[#B7FF00] hover:bg-[#C8FF33] text-[#080D12] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Skill Item</span>
                      </button>
                    </div>

                    {editing.skill_items.length === 0 ? (
                      <p className="text-xs text-[#7C8794] p-4 rounded-xl bg-[#080D12] border border-white/10">
                        No structured skill items yet. Click &ldquo;Add Skill Item&rdquo; or use the comma-separated Focus Skills field above.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {editing.skill_items.map((item, idx) => (
                          <div
                            key={item.id}
                            className="p-3.5 rounded-xl bg-[#080D12] border border-white/10 grid grid-cols-1 md:grid-cols-12 gap-2.5 items-start"
                          >
                            <div className="md:col-span-3">
                              <input
                                type="text"
                                value={item.skill_name}
                                onChange={(e) => {
                                  const next = [...editing.skill_items];
                                  next[idx] = { ...item, skill_name: e.target.value };
                                  setEditing({ ...editing, skill_items: next });
                                }}
                                placeholder="Skill name *"
                                className="w-full px-3 py-1.5 rounded-lg bg-[#111820] border border-white/15 text-xs text-white"
                              />
                            </div>
                            <div className="md:col-span-3">
                              <input
                                type="text"
                                value={item.skill_category}
                                onChange={(e) => {
                                  const next = [...editing.skill_items];
                                  next[idx] = { ...item, skill_category: e.target.value };
                                  setEditing({ ...editing, skill_items: next });
                                }}
                                placeholder="Category (e.g. Frontend)"
                                className="w-full px-3 py-1.5 rounded-lg bg-[#111820] border border-white/15 text-xs text-white"
                              />
                            </div>
                            <div className="md:col-span-2">
                              <select
                                value={item.skill_status || ''}
                                onChange={(e) => {
                                  const next = [...editing.skill_items];
                                  next[idx] = {
                                    ...item,
                                    skill_status: (e.target.value || null) as MemberSkillStatus | null,
                                  };
                                  setEditing({ ...editing, skill_items: next });
                                }}
                                className="w-full px-2.5 py-1.5 rounded-lg bg-[#111820] border border-white/15 text-xs text-white"
                              >
                                <option value="">No status tag</option>
                                {VALID_MEMBER_SKILL_STATUSES.map((st) => (
                                  <option key={st} value={st}>
                                    {st}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div className="md:col-span-3">
                              <input
                                type="text"
                                value={item.skill_description || ''}
                                onChange={(e) => {
                                  const next = [...editing.skill_items];
                                  next[idx] = { ...item, skill_description: e.target.value };
                                  setEditing({ ...editing, skill_items: next });
                                }}
                                placeholder="Optional context note"
                                className="w-full px-3 py-1.5 rounded-lg bg-[#111820] border border-white/15 text-xs text-white"
                              />
                            </div>
                            <div className="md:col-span-1 flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  const next = [...editing.skill_items];
                                  next[idx] = { ...item, is_visible: !item.is_visible };
                                  setEditing({ ...editing, skill_items: next });
                                }}
                                title={item.is_visible ? 'Visible' : 'Hidden'}
                                className="p-1.5 rounded bg-white/5 text-[#B7FF00]"
                              >
                                {item.is_visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3 text-[#7C8794]" />}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setEditing({
                                    ...editing,
                                    skill_items: editing.skill_items.filter((_, i) => i !== idx),
                                  })
                                }
                                title="Remove skill"
                                className="p-1.5 rounded bg-white/5 hover:bg-red-500/20 text-red-400"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 4: LINKED PROJECTS & CONTRIBUTIONS */}
              {editTab === 'projects' && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                      Assigned Project Slugs Summary (comma-separated, powers quick Team Card chips)
                    </label>
                    <input
                      type="text"
                      value={editing.projectSlugsText}
                      onChange={(e) =>
                        setEditing({ ...editing, projectSlugsText: e.target.value })
                      }
                      placeholder="nitrox-technologies, formulax-pro, vyro-social-platform"
                      className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
                    <div>
                      <h3 className="text-xs font-mono font-bold text-[#B7FF00]">
                        Detailed Project Contributions (Linked to Existing Agency Projects)
                      </h3>
                      <p className="text-[11px] text-[#7C8794]">
                        Link existing Projects and specify this member&apos;s exact role, contribution notes, and stack. Only published projects appear publicly.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setEditing({
                          ...editing,
                          project_associations: [
                            ...editing.project_associations,
                            {
                              id: nextLocalId('proj'),
                              project_id: siteProjects[0]?.id || null,
                              project_slug: siteProjects[0]?.slug || '',
                              member_role: '',
                              contribution: '',
                              technologies: [],
                              technologiesText: '',
                              display_order: editing.project_associations.length + 1,
                              is_visible: true,
                            },
                          ],
                        })
                      }
                      className="px-3 py-1.5 rounded-lg bg-[#B7FF00] hover:bg-[#C8FF33] text-[#080D12] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Link Project</span>
                    </button>
                  </div>

                  {editing.project_associations.length === 0 ? (
                    <p className="text-xs text-[#7C8794] p-4 rounded-xl bg-[#080D12] border border-white/10">
                      No custom project contribution cards added yet. Existing projects assigned by team member ID or slug still show automatically.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {editing.project_associations.map((assoc, idx) => (
                        <div
                          key={assoc.id}
                          className="p-4 rounded-xl bg-[#080D12] border border-white/10 space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <select
                              value={assoc.project_slug}
                              onChange={(e) => {
                                const selectedSlug = e.target.value;
                                const matched = siteProjects.find((p) => p.slug === selectedSlug);
                                const next = [...editing.project_associations];
                                next[idx] = {
                                  ...assoc,
                                  project_slug: selectedSlug,
                                  project_id: matched?.id || null,
                                  technologiesText:
                                    assoc.technologiesText ||
                                    (matched?.tech_stack || []).slice(0, 5).join(', '),
                                };
                                setEditing({ ...editing, project_associations: next });
                              }}
                              className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg bg-[#111820] border border-white/15 text-xs text-white"
                            >
                              <option value="">Select agency project...</option>
                              {siteProjects.map((p) => (
                                <option key={p.id} value={p.slug}>
                                  {p.name} ({p.slug}){p.is_published ? '' : ' [Draft]'}
                                </option>
                              ))}
                            </select>

                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  setEditing({
                                    ...editing,
                                    project_associations: moveArrayItem(
                                      editing.project_associations,
                                      idx,
                                      -1
                                    ),
                                  })
                                }
                                disabled={idx === 0}
                                className="p-1.5 rounded bg-white/5 text-[#B8C2CC] disabled:opacity-30"
                              >
                                <ArrowUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setEditing({
                                    ...editing,
                                    project_associations: moveArrayItem(
                                      editing.project_associations,
                                      idx,
                                      1
                                    ),
                                  })
                                }
                                disabled={idx === editing.project_associations.length - 1}
                                className="p-1.5 rounded bg-white/5 text-[#B8C2CC] disabled:opacity-30"
                              >
                                <ArrowDown className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const next = [...editing.project_associations];
                                  next[idx] = { ...assoc, is_visible: !assoc.is_visible };
                                  setEditing({ ...editing, project_associations: next });
                                }}
                                className="p-1.5 rounded bg-white/5 text-[#B7FF00]"
                              >
                                {assoc.is_visible ? (
                                  <Eye className="w-3 h-3" />
                                ) : (
                                  <EyeOff className="w-3 h-3 text-[#7C8794]" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setEditing({
                                    ...editing,
                                    project_associations: editing.project_associations.filter(
                                      (_, i) => i !== idx
                                    ),
                                  })
                                }
                                className="p-1.5 rounded bg-white/5 hover:bg-red-500/20 text-red-400"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <input
                              type="text"
                              value={assoc.member_role || ''}
                              onChange={(e) => {
                                const next = [...editing.project_associations];
                                next[idx] = { ...assoc, member_role: e.target.value };
                                setEditing({ ...editing, project_associations: next });
                              }}
                              placeholder="Member's Role (e.g. Lead Developer)"
                              className="w-full px-3 py-1.5 rounded-lg bg-[#111820] border border-white/15 text-xs text-white"
                            />
                            <input
                              type="text"
                              value={assoc.technologiesText}
                              onChange={(e) => {
                                const next = [...editing.project_associations];
                                next[idx] = { ...assoc, technologiesText: e.target.value };
                                setEditing({ ...editing, project_associations: next });
                              }}
                              placeholder="Technologies used (comma-separated)"
                              className="w-full px-3 py-1.5 rounded-lg bg-[#111820] border border-white/15 text-xs text-white"
                            />
                          </div>

                          <textarea
                            rows={2}
                            value={assoc.contribution || ''}
                            onChange={(e) => {
                              const next = [...editing.project_associations];
                              next[idx] = { ...assoc, contribution: e.target.value };
                              setEditing({ ...editing, project_associations: next });
                            }}
                            placeholder="Brief description of what this specialist contributed..."
                            className="w-full px-3 py-1.5 rounded-lg bg-[#111820] border border-white/15 text-xs text-white"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 5: OPTIONAL EXPERIENCE, EDUCATION, CERTIFICATIONS, TRAINING, ACHIEVEMENTS */}
              {editTab === 'credentials' && (
                <div className="space-y-6">
                  {/* Experience */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-mono font-bold text-[#B7FF00] inline-flex items-center gap-1.5">
                        <Briefcase className="w-3.5 h-3.5" />
                        <span>Experience Timeline (Optional — Hidden when empty)</span>
                      </h3>
                      <button
                        type="button"
                        onClick={() =>
                          setEditing({
                            ...editing,
                            experiences: [
                              ...editing.experiences,
                              {
                                id: nextLocalId('exp'),
                                role_title: '',
                                organization: 'NITROX Technology',
                                period_label: '',
                                location: '',
                                description: '',
                                is_current: false,
                                display_order: editing.experiences.length + 1,
                                is_visible: true,
                              },
                            ],
                          })
                        }
                        className="px-3 py-1.5 rounded-lg bg-[#B7FF00] hover:bg-[#C8FF33] text-[#080D12] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Experience</span>
                      </button>
                    </div>

                    {editing.experiences.map((exp, idx) => (
                      <div
                        key={exp.id}
                        className="p-3.5 rounded-xl bg-[#080D12] border border-white/10 space-y-2.5"
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                          <input
                            type="text"
                            value={exp.role_title}
                            onChange={(e) => {
                              const next = [...editing.experiences];
                              next[idx] = { ...exp, role_title: e.target.value };
                              setEditing({ ...editing, experiences: next });
                            }}
                            placeholder="Role title *"
                            className="px-3 py-1.5 rounded-lg bg-[#111820] border border-white/15 text-xs text-white"
                          />
                          <input
                            type="text"
                            value={exp.organization}
                            onChange={(e) => {
                              const next = [...editing.experiences];
                              next[idx] = { ...exp, organization: e.target.value };
                              setEditing({ ...editing, experiences: next });
                            }}
                            placeholder="Organization *"
                            className="px-3 py-1.5 rounded-lg bg-[#111820] border border-white/15 text-xs text-white"
                          />
                          <input
                            type="text"
                            value={exp.period_label || ''}
                            onChange={(e) => {
                              const next = [...editing.experiences];
                              next[idx] = { ...exp, period_label: e.target.value };
                              setEditing({ ...editing, experiences: next });
                            }}
                            placeholder="Period (e.g. 2023 – Present)"
                            className="px-3 py-1.5 rounded-lg bg-[#111820] border border-white/15 text-xs text-white"
                          />
                          <div className="flex items-center justify-between gap-2">
                            <label className="inline-flex items-center gap-1.5 text-[11px] text-white cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(exp.is_current)}
                                onChange={(e) => {
                                  const next = [...editing.experiences];
                                  next[idx] = { ...exp, is_current: e.target.checked };
                                  setEditing({ ...editing, experiences: next });
                                }}
                                className="accent-[#B7FF00]"
                              />
                              <span>Current</span>
                            </label>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  const next = [...editing.experiences];
                                  next[idx] = { ...exp, is_visible: !exp.is_visible };
                                  setEditing({ ...editing, experiences: next });
                                }}
                                className="p-1.5 rounded bg-white/5 text-[#B7FF00]"
                              >
                                {exp.is_visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3 text-[#7C8794]" />}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setEditing({
                                    ...editing,
                                    experiences: editing.experiences.filter((_, i) => i !== idx),
                                  })
                                }
                                className="p-1.5 rounded bg-white/5 hover:bg-red-500/20 text-red-400"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        </div>
                        <textarea
                          rows={2}
                          value={exp.description || ''}
                          onChange={(e) => {
                            const next = [...editing.experiences];
                            next[idx] = { ...exp, description: e.target.value };
                            setEditing({ ...editing, experiences: next });
                          }}
                          placeholder="Real responsibilities & achievements in this role (optional)..."
                          className="w-full px-3 py-1.5 rounded-lg bg-[#111820] border border-white/15 text-xs text-white"
                        />
                      </div>
                    ))}
                  </div>

                  {/* Education / Certifications / Training / Achievements */}
                  <div className="space-y-3 pt-4 border-t border-white/10">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-mono font-bold text-[#B7FF00] inline-flex items-center gap-1.5">
                        <GraduationCap className="w-3.5 h-3.5" />
                        <span>Education, Certifications, Training &amp; Achievements (Optional)</span>
                      </h3>
                      <button
                        type="button"
                        onClick={() =>
                          setEditing({
                            ...editing,
                            education_entries: [
                              ...editing.education_entries,
                              {
                                id: nextLocalId('edu'),
                                entry_type: 'education',
                                title: '',
                                institution: '',
                                period_label: '',
                                description: '',
                                credential_url: '',
                                display_order: editing.education_entries.length + 1,
                                is_visible: true,
                              },
                            ],
                          })
                        }
                        className="px-3 py-1.5 rounded-lg bg-[#164BFF] hover:bg-[#123FE0] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Credential / Entry</span>
                      </button>
                    </div>

                    {editing.education_entries.map((entry, idx) => (
                      <div
                        key={entry.id}
                        className="p-3.5 rounded-xl bg-[#080D12] border border-white/10 space-y-2.5"
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                          <div className="sm:col-span-3">
                            <select
                              value={entry.entry_type}
                              onChange={(e) => {
                                const next = [...editing.education_entries];
                                next[idx] = {
                                  ...entry,
                                  entry_type: e.target.value as MemberCredentialKind,
                                };
                                setEditing({ ...editing, education_entries: next });
                              }}
                              className="w-full px-2.5 py-1.5 rounded-lg bg-[#111820] border border-white/15 text-xs text-white"
                            >
                              <option value="education">Education</option>
                              <option value="certification">Certification</option>
                              <option value="training">Training</option>
                              <option value="achievement">Achievement</option>
                            </select>
                          </div>
                          <div className="sm:col-span-4">
                            <input
                              type="text"
                              value={entry.title}
                              onChange={(e) => {
                                const next = [...editing.education_entries];
                                next[idx] = { ...entry, title: e.target.value };
                                setEditing({ ...editing, education_entries: next });
                              }}
                              placeholder="Degree, Certificate, or Highlight *"
                              className="w-full px-3 py-1.5 rounded-lg bg-[#111820] border border-white/15 text-xs text-white"
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <input
                              type="text"
                              value={entry.institution}
                              onChange={(e) => {
                                const next = [...editing.education_entries];
                                next[idx] = { ...entry, institution: e.target.value };
                                setEditing({ ...editing, education_entries: next });
                              }}
                              placeholder="Institution / Issuer *"
                              className="w-full px-3 py-1.5 rounded-lg bg-[#111820] border border-white/15 text-xs text-white"
                            />
                          </div>
                          <div className="sm:col-span-2 flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                const next = [...editing.education_entries];
                                next[idx] = { ...entry, is_visible: !entry.is_visible };
                                setEditing({ ...editing, education_entries: next });
                              }}
                              className="p-1.5 rounded bg-white/5 text-[#B7FF00]"
                            >
                              {entry.is_visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3 text-[#7C8794]" />}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setEditing({
                                  ...editing,
                                  education_entries: editing.education_entries.filter(
                                    (_, i) => i !== idx
                                  ),
                                })
                              }
                              className="p-1.5 rounded bg-white/5 hover:bg-red-500/20 text-red-400"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <input
                            type="text"
                            value={entry.period_label || ''}
                            onChange={(e) => {
                              const next = [...editing.education_entries];
                              next[idx] = { ...entry, period_label: e.target.value };
                              setEditing({ ...editing, education_entries: next });
                            }}
                            placeholder="Year / Period (optional)"
                            className="px-3 py-1.5 rounded-lg bg-[#111820] border border-white/15 text-xs text-white"
                          />
                          <div className="flex items-center gap-2">
                            <input
                              type="url"
                              value={entry.credential_url || ''}
                              onChange={(e) => {
                                const next = [...editing.education_entries];
                                next[idx] = { ...entry, credential_url: e.target.value };
                                setEditing({ ...editing, education_entries: next });
                              }}
                              placeholder="Credential URL or upload Image/PDF"
                              className="flex-1 min-w-0 px-3 py-1.5 rounded-lg bg-[#111820] border border-white/15 text-xs text-white"
                            />
                            <label className="px-2.5 py-1.5 rounded-lg bg-[#164BFF] hover:bg-[#123FE0] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0">
                              <Upload className="w-3 h-3 text-[#B7FF00]" />
                              <span>
                                {uploadingCredentialId === entry.id
                                  ? 'Uploading...'
                                  : 'Upload'}
                              </span>
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp,image/svg+xml,application/pdf"
                                onChange={(e) =>
                                  void handleCredentialFileUpload(
                                    entry.id,
                                    e.target.files?.[0] || null
                                  )
                                }
                                className="hidden"
                              />
                            </label>
                          </div>
                        </div>

                        <input
                          type="text"
                          value={entry.description || ''}
                          onChange={(e) => {
                            const next = [...editing.education_entries];
                            next[idx] = { ...entry, description: e.target.value };
                            setEditing({ ...editing, education_entries: next });
                          }}
                          placeholder="Short description or focus notes (optional)"
                          className="w-full px-3 py-1.5 rounded-lg bg-[#111820] border border-white/15 text-xs text-white"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* TAB 6: APPROVED SOCIAL LINKS */}
              {editTab === 'social' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-mono font-bold text-[#B7FF00]">
                        Public Social &amp; Portfolio Links (10 Supported Platforms)
                      </h3>
                      <p className="text-[11px] text-[#7C8794]">
                        Only valid URLs marked Public appear on the member profile page. Private Admin Gmail is never leaked here.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setEditing({
                          ...editing,
                          social_link_items: [
                            ...editing.social_link_items,
                            {
                              id: nextLocalId('social'),
                              platform: 'github',
                              label: 'GitHub',
                              url: '',
                              is_public: true,
                              display_order: editing.social_link_items.length + 1,
                            },
                          ],
                        })
                      }
                      className="px-3 py-1.5 rounded-lg bg-[#B7FF00] hover:bg-[#C8FF33] text-[#080D12] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Social Link</span>
                    </button>
                  </div>

                  {editing.social_link_items.length === 0 ? (
                    <p className="text-xs text-[#7C8794] p-4 rounded-xl bg-[#080D12] border border-white/10">
                      No social links configured yet. Click &ldquo;Add Social Link&rdquo; to add GitHub, LinkedIn, Behance, Dribbble, YouTube, X, Instagram, Facebook, Portfolio, or an approved Contact Email.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {editing.social_link_items.map((link, idx) => (
                        <div
                          key={link.id}
                          className="p-3.5 rounded-xl bg-[#080D12] border border-white/10 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center"
                        >
                          <div className="sm:col-span-3">
                            <select
                              value={link.platform}
                              onChange={(e) => {
                                const platform = e.target.value as MemberSocialPlatform;
                                const meta = SUPPORTED_SOCIAL_PLATFORMS.find(
                                  (p) => p.platform === platform
                                );
                                const next = [...editing.social_link_items];
                                next[idx] = {
                                  ...link,
                                  platform,
                                  label: link.label || meta?.label || platform,
                                };
                                setEditing({ ...editing, social_link_items: next });
                              }}
                              className="w-full px-2.5 py-1.5 rounded-lg bg-[#111820] border border-white/15 text-xs text-white"
                            >
                              {SUPPORTED_SOCIAL_PLATFORMS.map((p) => (
                                <option key={p.platform} value={p.platform}>
                                  {p.label}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="sm:col-span-3">
                            <input
                              type="text"
                              value={link.label || ''}
                              onChange={(e) => {
                                const next = [...editing.social_link_items];
                                next[idx] = { ...link, label: e.target.value };
                                setEditing({ ...editing, social_link_items: next });
                              }}
                              placeholder="Custom label"
                              className="w-full px-3 py-1.5 rounded-lg bg-[#111820] border border-white/15 text-xs text-white"
                            />
                          </div>

                          <div className="sm:col-span-4">
                            <input
                              type="text"
                              value={link.url}
                              onChange={(e) => {
                                const next = [...editing.social_link_items];
                                next[idx] = { ...link, url: e.target.value };
                                setEditing({ ...editing, social_link_items: next });
                              }}
                              placeholder={
                                SUPPORTED_SOCIAL_PLATFORMS.find(
                                  (p) => p.platform === link.platform
                                )?.placeholder || 'https://...'
                              }
                              className="w-full px-3 py-1.5 rounded-lg bg-[#111820] border border-white/15 text-xs text-white"
                            />
                          </div>

                          <div className="sm:col-span-2 flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                const next = [...editing.social_link_items];
                                next[idx] = { ...link, is_public: !link.is_public };
                                setEditing({ ...editing, social_link_items: next });
                              }}
                              title={link.is_public ? 'Public' : 'Hidden'}
                              className="px-2 py-1 rounded bg-white/5 text-[10px] font-mono text-[#B7FF00]"
                            >
                              {link.is_public ? 'Public' : 'Hidden'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setEditing({
                                  ...editing,
                                  social_link_items: editing.social_link_items.filter(
                                    (_, i) => i !== idx
                                  ),
                                })
                              }
                              className="p-1.5 rounded bg-white/5 hover:bg-red-500/20 text-red-400"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setPreviewMember(buildDraftMemberFromForm(editing))}
                  className="px-4 py-2 rounded-lg bg-[#164BFF]/20 hover:bg-[#164BFF] text-white border border-[#164BFF]/50 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-[#B7FF00]" />
                  <span>Preview Before Publishing</span>
                </button>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setEditing(null)}
                    className="px-4 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-[#B8C2CC]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving || slugConflict}
                    className="px-5 py-2 rounded-lg bg-[#B7FF00] hover:bg-[#C8FF33] text-[#080D12] font-bold text-xs inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{saving ? 'Saving...' : 'Save Department Specialist'}</span>
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Team Members List */}
          <div className="bg-[#111820] border border-white/10 rounded-2xl overflow-hidden">
            {loading ? (
              showSkeleton ? (
                <div className="p-5">
                  <AdminCardsGridSkeleton
                    count={4}
                    columnsClass="grid-cols-1 md:grid-cols-2"
                    testId="nitrox-skeleton-admin-team"
                  />
                </div>
              ) : (
                <SectionPendingPlaceholder minHeightClass="min-h-[240px]" />
              )
            ) : members.length === 0 ? (
              <div className="p-8 text-center space-y-3">
                <p className="text-sm font-semibold text-white">
                  No team specialists in Supabase yet
                </p>
                <p className="text-xs text-[#9AA7B4] max-w-md mx-auto">
                  Add your first specialist using the &ldquo;+ Add Team Specialist&rdquo; button above to publish them to Home, Our Teams, and their dedicated profile page.
                </p>
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setFeedback(null);
                      setEditTab('basic');
                      setEditing(createEmptyForm(1));
                    }}
                    className="px-4 py-2 rounded-lg bg-[#B7FF00] hover:bg-[#C8FF33] text-[#080D12] font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add First Team Specialist</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="divide-y divide-white/8">
                {members.map((member, idx) => {
                  const avatar = member.avatar_url ? sanitizeImageSrc(member.avatar_url) : null;
                  const canonicalSlug = resolveMemberCanonicalSlug(member);
                  return (
                    <div
                      key={member.id}
                      className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="flex items-start gap-4 min-w-0">
                        {avatar ? (
                          <img
                            src={avatar}
                            alt={member.full_name}
                            className="w-14 h-14 rounded-2xl object-cover border border-[#B7FF00]/40 shrink-0"
                          />
                        ) : (
                          <div className="w-14 h-14 rounded-2xl bg-[#080D12] border border-white/10 text-[#B7FF00] flex items-center justify-center font-display font-bold shrink-0">
                            {member.full_name.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-display text-base font-bold text-white">
                              {member.full_name}
                            </h3>
                            {member.department && (
                              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[#B7FF00]/15 text-[#B7FF00]">
                                {member.department}
                              </span>
                            )}
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${
                                member.is_published
                                  ? 'bg-[#B7FF00]/20 text-[#B7FF00]'
                                  : 'bg-white/10 text-[#9AA7B4]'
                              }`}
                            >
                              {member.is_published ? 'Published' : 'Draft'}
                            </span>
                            <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-[#164BFF]/20 text-white/85">
                              /team/{canonicalSlug}
                            </span>
                          </div>
                          <p className="text-xs font-mono text-[#B7FF00]">
                            {member.role_title} · Order #{member.display_order}
                          </p>
                          {member.tools && member.tools.length > 0 && (
                            <p className="text-[11px] font-mono text-[#9AA7B4] truncate">
                              Tools: {member.tools.join(', ')}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setCertFocusMemberId(member.id);
                            setActiveSubTab('certificates');
                          }}
                          title={`Certificates & Credentials for ${member.full_name}`}
                          aria-label={`Upload or manage certificates for ${member.full_name}`}
                          className="p-2 rounded-lg bg-[#B7FF00]/15 hover:bg-[#B7FF00] text-[#B7FF00] hover:text-[#080D12] cursor-pointer"
                        >
                          <Award className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void openPreviewForMember(member)}
                          title={`Preview /team/${canonicalSlug}`}
                          aria-label={`Preview ${member.full_name} profile page`}
                          className="p-2 rounded-lg bg-[#164BFF]/20 hover:bg-[#164BFF] text-white cursor-pointer"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleReorder(idx, -1)}
                          disabled={idx === 0}
                          aria-label={`Move ${member.full_name} up`}
                          className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-[#B8C2CC] disabled:opacity-30"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleReorder(idx, 1)}
                          disabled={idx === members.length - 1}
                          aria-label={`Move ${member.full_name} down`}
                          className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-[#B8C2CC] disabled:opacity-30"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleTogglePublish(member)}
                          aria-label={`Toggle publish for ${member.full_name}`}
                          className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-[#B7FF00]"
                        >
                          {member.is_published ? (
                            <Eye className="w-3.5 h-3.5" />
                          ) : (
                            <EyeOff className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => void openEdit(member)}
                          aria-label={`Edit ${member.full_name}`}
                          className="p-2 rounded-lg bg-white/5 hover:bg-[#B7FF00] text-white hover:text-[#080D12]"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteMember(member)}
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
        </>
      )}

      {/* Admin Live Profile Preview Portal (Allows Inspecting Published & Draft Profiles Safely) */}
      {previewMember &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            data-testid="admin-member-profile-preview-overlay"
            className="fixed inset-0 z-[95] bg-[#050814] overflow-y-auto"
          >
            <MemberPortfolioPage
              slug={resolveMemberCanonicalSlug(previewMember)}
              previewMember={previewMember}
              isAdminPreview
              onNavigate={() => {}}
              onClosePreview={() => setPreviewMember(null)}
            />
          </div>,
          document.body
        )}
    </div>
  );
}
