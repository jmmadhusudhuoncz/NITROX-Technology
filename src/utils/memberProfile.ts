import type {
  MemberCredentialKind,
  MemberSkillStatus,
  MemberSocialPlatform,
  Project,
  TeamMember,
  TeamMemberCredentialEntry,
  TeamMemberExperienceEntry,
  TeamMemberProjectAssociation,
  TeamMemberSectionVisibility,
  TeamMemberSkillItem,
  TeamMemberSocialLinkItem,
} from '../types/database';
import { extractCanonicalTeamTokens } from './agencyUpgrade';
import { sanitizeImageSrc, sanitizeSafeUrl } from './svgSanitizer';

export const DEFAULT_MEMBER_SECTION_VISIBILITY: TeamMemberSectionVisibility = {
  about: true,
  skills: true,
  projects: true,
  experience: true,
  education: true,
  certifications: true,
  training: true,
  achievements: true,
  social: true,
  contact: true,
};

export const VALID_MEMBER_SKILL_STATUSES: readonly MemberSkillStatus[] = [
  'Learning',
  'Practicing',
  'Building Projects',
  'Experienced',
] as const;

export const SUPPORTED_SOCIAL_PLATFORMS: ReadonlyArray<{
  platform: MemberSocialPlatform;
  label: string;
  placeholder: string;
}> = [
  { platform: 'github', label: 'GitHub', placeholder: 'https://github.com/username' },
  { platform: 'linkedin', label: 'LinkedIn', placeholder: 'https://linkedin.com/in/username' },
  { platform: 'facebook', label: 'Facebook', placeholder: 'https://facebook.com/username' },
  { platform: 'instagram', label: 'Instagram', placeholder: 'https://instagram.com/username' },
  { platform: 'x', label: 'X (Twitter)', placeholder: 'https://x.com/username' },
  { platform: 'youtube', label: 'YouTube', placeholder: 'https://youtube.com/@channel' },
  { platform: 'behance', label: 'Behance', placeholder: 'https://behance.net/username' },
  { platform: 'dribbble', label: 'Dribbble', placeholder: 'https://dribbble.com/username' },
  { platform: 'portfolio', label: 'Personal Portfolio', placeholder: 'https://example.com' },
  { platform: 'email', label: 'Public Contact Email', placeholder: 'mailto:contact@example.com' },
] as const;

export interface MemberProfileResolution {
  member: TeamMember | null;
  status: 'found' | 'unpublished' | 'not_found';
}

export interface ResolvedMemberProjectDisplay {
  id: string;
  project: Project;
  association: TeamMemberProjectAssociation | null;
  title: string;
  slug: string;
  category: string;
  shortDescription: string;
  thumbnail: string | null;
  memberRole: string | null;
  contribution: string | null;
  technologies: string[];
  demoUrl: string | null;
  githubUrl: string | null;
  videoUrl: string | null;
}

export interface ResolvedMemberSocialLink {
  id: string;
  platform: MemberSocialPlatform;
  label: string;
  url: string;
  display_order: number;
}

export function normalizeMemberSlug(raw: string | null | undefined): string {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function resolveMemberCanonicalSlug(
  member: Pick<TeamMember, 'id' | 'specialist_slug' | 'full_name'>
): string {
  const explicit = normalizeMemberSlug(member.specialist_slug);
  if (explicit) return explicit;
  const tokens = extractCanonicalTeamTokens(member.full_name);
  if (tokens.length > 0) return tokens[0];
  const fromName = normalizeMemberSlug(member.full_name);
  if (fromName) return fromName;
  return normalizeMemberSlug(member.id) || member.id;
}

export function isMemberSlugAvailable(
  members: TeamMember[],
  candidateSlug: string,
  excludeId?: string
): boolean {
  const normalized = normalizeMemberSlug(candidateSlug);
  if (!normalized) return false;
  return !members.some((m) => {
    if (excludeId && m.id === excludeId) return false;
    return resolveMemberCanonicalSlug(m) === normalized;
  });
}

export function findMemberProfileResolution(
  members: TeamMember[],
  slugOrId: string,
  options?: { includeUnpublished?: boolean }
): MemberProfileResolution {
  let decoded = '';
  try {
    decoded = decodeURIComponent(slugOrId || '').trim().toLowerCase();
  } catch {
    decoded = (slugOrId || '').trim().toLowerCase();
  }
  const normalizedNeedle = normalizeMemberSlug(decoded);
  if (!decoded && !normalizedNeedle) {
    return { member: null, status: 'not_found' };
  }

  const matched = members.find((m) => {
    const idLower = (m.id || '').trim().toLowerCase();
    const explicitSlug = normalizeMemberSlug(m.specialist_slug);
    const canonicalSlug = resolveMemberCanonicalSlug(m);
    const fullNameSlug = normalizeMemberSlug(m.full_name);
    const tokens = extractCanonicalTeamTokens(m.full_name).map((t) => t.toLowerCase());

    return (
      idLower === decoded ||
      (explicitSlug !== '' && explicitSlug === normalizedNeedle) ||
      (canonicalSlug !== '' && canonicalSlug === normalizedNeedle) ||
      (fullNameSlug !== '' && fullNameSlug === normalizedNeedle) ||
      tokens.includes(decoded) ||
      tokens.includes(normalizedNeedle)
    );
  });

  if (!matched) {
    return { member: null, status: 'not_found' };
  }

  if (matched.is_published === false && !options?.includeUnpublished) {
    return { member: null, status: 'unpublished' };
  }

  return { member: matched, status: 'found' };
}

export function resolveMemberSectionVisibility(
  member?: Partial<TeamMember> | null
): TeamMemberSectionVisibility {
  const vis = member?.section_visibility || {};
  return {
    about: vis.about !== false,
    skills: vis.skills !== false,
    projects: vis.projects !== false,
    experience: vis.experience !== false,
    education: vis.education !== false,
    certifications: vis.certifications !== false,
    training: vis.training !== false,
    achievements: vis.achievements !== false,
    social: vis.social !== false,
    contact: vis.contact !== false,
  };
}

export function isValidMemberSkillStatus(value: unknown): value is MemberSkillStatus {
  return (
    typeof value === 'string' &&
    (VALID_MEMBER_SKILL_STATUSES as readonly string[]).includes(value)
  );
}

/**
 * Resolves verified skills & optional status tags set by Admin.
 * NEVER fabricates percentage bars or synthetic proficiency ratings.
 */
export function resolveMemberSkillsForDisplay(
  member: TeamMember
): TeamMemberSkillItem[] {
  const structured = Array.isArray(member.skill_items) ? member.skill_items : [];
  if (structured.length > 0) {
    return structured
      .filter((item) => item && item.is_visible !== false && item.skill_name.trim() !== '')
      .map((item, idx) => ({
        id: item.id || `skill-${idx + 1}`,
        team_member_id: item.team_member_id || member.id,
        skill_name: item.skill_name.trim(),
        skill_category: (item.skill_category || 'Core Skill').trim(),
        skill_description: item.skill_description?.trim() || null,
        skill_status: isValidMemberSkillStatus(item.skill_status)
          ? item.skill_status
          : null,
        display_order: typeof item.display_order === 'number' ? item.display_order : idx + 1,
        is_visible: item.is_visible !== false,
      }))
      .sort((a, b) => a.display_order - b.display_order);
  }

  return (member.skills || [])
    .map((s) => s.trim())
    .filter(Boolean)
    .map((skillName, idx) => ({
      id: `legacy-skill-${idx + 1}`,
      team_member_id: member.id,
      skill_name: skillName,
      skill_category: member.department?.trim() || 'Core Capability',
      skill_description: null,
      skill_status: null,
      display_order: idx + 1,
      is_visible: true,
    }));
}

/**
 * Resolves real, published agency projects linked to this member via Admin associations
 * (`project_associations`) or legacy assignment fields (`project_slugs`, `assigned_team_member_id`).
 * Never generates fake projects or exposes draft/hidden projects.
 */
export function resolveMemberProjectsForDisplay(
  member: TeamMember,
  allProjects: Project[]
): ResolvedMemberProjectDisplay[] {
  const publishedProjects = (allProjects || []).filter(
    (p) => p && p.is_published !== false && p.is_hidden !== true
  );

  const byId = new Map<string, Project>();
  const bySlug = new Map<string, Project>();
  for (const proj of publishedProjects) {
    byId.set(proj.id, proj);
    if (proj.slug) {
      bySlug.set(proj.slug.trim().toLowerCase(), proj);
    }
  }

  const results: ResolvedMemberProjectDisplay[] = [];
  const seenProjectKeys = new Set<string>();

  const pushProject = (
    proj: Project,
    association: TeamMemberProjectAssociation | null
  ) => {
    const key = proj.id || proj.slug;
    if (!key || seenProjectKeys.has(key)) return;
    seenProjectKeys.add(key);

    const demoCandidate = proj.demo_url || proj.live_url || proj.demo_preview_url || null;
    const safeDemo = demoCandidate ? sanitizeSafeUrl(demoCandidate, '') : '';
    const safeGithub = proj.github_url ? sanitizeSafeUrl(proj.github_url, '') : '';
    const safeVideo = proj.video_url ? sanitizeSafeUrl(proj.video_url, '') : '';
    const techList =
      association?.technologies && association.technologies.length > 0
        ? association.technologies
        : proj.tech_stack || [];

    results.push({
      id: association?.id || `proj-link-${proj.id}`,
      project: proj,
      association,
      title: proj.name,
      slug: proj.slug,
      category: proj.category_name || 'Agency Project',
      shortDescription: proj.summary || proj.tagline || '',
      thumbnail: sanitizeImageSrc(proj.cover_image),
      memberRole: association?.member_role?.trim() || null,
      contribution: association?.contribution?.trim() || null,
      technologies: techList,
      demoUrl: safeDemo || null,
      githubUrl: safeGithub || null,
      videoUrl: safeVideo || null,
    });
  };

  // 1. Structured Admin project associations take priority & preserve custom role/contribution
  const associations = Array.isArray(member.project_associations)
    ? [...member.project_associations]
        .filter((a) => a && a.is_visible !== false)
        .sort((a, b) => (a.display_order || 99) - (b.display_order || 99))
    : [];

  for (const assoc of associations) {
    const proj =
      (assoc.project_id && byId.get(assoc.project_id)) ||
      (assoc.project_slug && bySlug.get(assoc.project_slug.trim().toLowerCase())) ||
      undefined;
    if (proj) {
      pushProject(proj, assoc);
    }
  }

  // 2. Also link published projects assigned to this member directly or via project_slugs
  const slugSet = new Set(
    (member.project_slugs || []).map((s) => s.trim().toLowerCase()).filter(Boolean)
  );
  const memberNameLower = (member.full_name || '').trim().toLowerCase();
  const memberTokens = extractCanonicalTeamTokens(member.full_name);

  for (const proj of publishedProjects) {
    const isDirectIdMatch = Boolean(
      proj.assigned_team_member_id && proj.assigned_team_member_id === member.id
    );
    const isSlugMatch = Boolean(proj.slug && slugSet.has(proj.slug.trim().toLowerCase()));
    const assignedNameLower = (proj.assigned_member_name || '').trim().toLowerCase();
    const isNameMatch = Boolean(
      assignedNameLower &&
        ((memberNameLower && assignedNameLower.includes(memberNameLower)) ||
          memberTokens.some((tok) => tok.length >= 3 && assignedNameLower.includes(tok)))
    );

    if (isDirectIdMatch || isSlugMatch || isNameMatch) {
      pushProject(proj, null);
    }
  }

  return results;
}

export function resolveMemberExperiences(
  member: TeamMember
): TeamMemberExperienceEntry[] {
  const list = Array.isArray(member.experiences) ? member.experiences : [];
  return list
    .filter(
      (entry) =>
        entry &&
        entry.is_visible !== false &&
        (entry.role_title.trim() !== '' || entry.organization.trim() !== '')
    )
    .sort((a, b) => (a.display_order || 99) - (b.display_order || 99));
}

export function resolveMemberCredentialsByKind(
  member: TeamMember,
  kind: MemberCredentialKind
): TeamMemberCredentialEntry[] {
  const list = Array.isArray(member.education_entries) ? member.education_entries : [];
  return list
    .filter(
      (entry) =>
        entry &&
        entry.is_visible !== false &&
        entry.entry_type === kind &&
        entry.title.trim() !== ''
    )
    .map((entry) => {
      const safeUrl = entry.credential_url
        ? sanitizeSafeUrl(entry.credential_url, '')
        : '';
      return {
        ...entry,
        credential_url: safeUrl || null,
      };
    })
    .sort((a, b) => (a.display_order || 99) - (b.display_order || 99));
}

function normalizeEmailToMailto(rawEmailOrMailto: string): string {
  const trimmed = rawEmailOrMailto.trim();
  if (!trimmed) return '';
  if (trimmed.toLowerCase().startsWith('mailto:')) {
    return sanitizeSafeUrl(trimmed, '');
  }
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return sanitizeSafeUrl(`mailto:${trimmed}`, '');
  }
  return '';
}

const DEFAULT_PLATFORM_LABELS: Record<MemberSocialPlatform, string> = {
  github: 'GitHub',
  linkedin: 'LinkedIn',
  facebook: 'Facebook',
  instagram: 'Instagram',
  x: 'X',
  youtube: 'YouTube',
  behance: 'Behance',
  dribbble: 'Dribbble',
  portfolio: 'Portfolio',
  email: 'Email',
};

/**
 * Resolves verified, Admin-approved public social media links.
 * Strictly blocks unsafe URLs and NEVER exposes private `authorized_email`
 * unless explicitly approved for public display (`show_public_email === true`
 * or an explicit public `social_link_items` / `social_links.email` entry).
 */
export function resolveMemberSocialLinksForDisplay(
  member: TeamMember
): ResolvedMemberSocialLink[] {
  const items = Array.isArray(member.social_link_items)
    ? member.social_link_items
    : [];

  if (items.length > 0) {
    const resolved: ResolvedMemberSocialLink[] = [];
    const sorted = [...items]
      .filter((item) => item && item.is_public !== false && item.url.trim() !== '')
      .sort((a, b) => (a.display_order || 99) - (b.display_order || 99));

    for (let i = 0; i < sorted.length; i += 1) {
      const item = sorted[i];
      if (item.platform === 'email' && member.show_public_email === false) {
        continue;
      }
      const safeUrl =
        item.platform === 'email'
          ? normalizeEmailToMailto(item.url)
          : sanitizeSafeUrl(item.url, '');
      if (!safeUrl || safeUrl === '#') continue;

      resolved.push({
        id: item.id || `social-${i + 1}`,
        platform: item.platform,
        label: item.label?.trim() || DEFAULT_PLATFORM_LABELS[item.platform] || 'Link',
        url: safeUrl,
        display_order: item.display_order || i + 1,
      });
    }
    if (
      member.portfolio_url &&
      !resolved.some((r) => r.platform === 'portfolio')
    ) {
      const safePort = sanitizeSafeUrl(member.portfolio_url, '');
      if (safePort && safePort !== '#') {
        resolved.push({
          id: 'social-portfolio',
          platform: 'portfolio',
          label: DEFAULT_PLATFORM_LABELS.portfolio,
          url: safePort,
          display_order: resolved.length + 1,
        });
      }
    }
    if (
      member.show_public_email === true &&
      member.public_contact_email &&
      !resolved.some((r) => r.platform === 'email')
    ) {
      const safeMail = normalizeEmailToMailto(member.public_contact_email);
      if (safeMail) {
        resolved.push({
          id: 'social-email',
          platform: 'email',
          label: DEFAULT_PLATFORM_LABELS.email,
          url: safeMail,
          display_order: resolved.length + 1,
        });
      }
    }
    return resolved;
  }

  const sl = (member.social_links || {}) as Record<string, unknown>;
  const candidates: Array<{ platform: MemberSocialPlatform; rawUrl?: unknown }> = [
    { platform: 'github', rawUrl: sl.github || member.github_url },
    { platform: 'linkedin', rawUrl: sl.linkedin || member.linkedin_url },
    { platform: 'facebook', rawUrl: sl.facebook },
    { platform: 'instagram', rawUrl: sl.instagram },
    { platform: 'x', rawUrl: sl.x },
    { platform: 'youtube', rawUrl: sl.youtube },
    { platform: 'behance', rawUrl: sl.behance },
    { platform: 'dribbble', rawUrl: sl.dribbble },
    { platform: 'portfolio', rawUrl: member.portfolio_url || sl.portfolio || sl.website },
  ];

  // Never leak authorized_email unless explicitly enabled or set as public social email
  if (member.show_public_email === true) {
    const publicEmail =
      (typeof member.public_contact_email === 'string' && member.public_contact_email.trim()) ||
      (typeof sl.email === 'string' && sl.email.trim()) ||
      (typeof member.email === 'string' &&
        member.email.trim() &&
        member.email.trim().toLowerCase() !==
          (member.authorized_email || '').trim().toLowerCase()
        ? member.email.trim()
        : '');
    if (publicEmail) {
      candidates.push({ platform: 'email', rawUrl: publicEmail });
    }
  }

  const output: ResolvedMemberSocialLink[] = [];
  for (let i = 0; i < candidates.length; i += 1) {
    const entry = candidates[i];
    if (typeof entry.rawUrl !== 'string' || !entry.rawUrl.trim()) continue;
    const safeUrl =
      entry.platform === 'email'
        ? normalizeEmailToMailto(entry.rawUrl)
        : sanitizeSafeUrl(entry.rawUrl, '');
    if (!safeUrl || safeUrl === '#') continue;
    output.push({
      id: `social-${entry.platform}`,
      platform: entry.platform,
      label: DEFAULT_PLATFORM_LABELS[entry.platform],
      url: safeUrl,
      display_order: i + 1,
    });
  }
  return output;
}

export function packMemberExtendedProfileForStorage(
  member: Partial<TeamMember>
): Record<string, unknown> {
  return {
    specialist_slug: member.specialist_slug || null,
    portfolio_url: member.portfolio_url || null,
    public_contact_email: member.public_contact_email || null,
    public_phone: member.public_phone || null,
    public_whatsapp: member.public_whatsapp || null,
    short_intro: member.short_intro || null,
    full_bio: member.full_bio || null,
    member_status: member.member_status || null,
    professional_focus: Array.isArray(member.professional_focus)
      ? member.professional_focus
      : [],
    responsibilities: Array.isArray(member.responsibilities)
      ? member.responsibilities
      : [],
    areas_of_interest: Array.isArray(member.areas_of_interest)
      ? member.areas_of_interest
      : [],
    section_visibility: member.section_visibility || DEFAULT_MEMBER_SECTION_VISIBILITY,
    show_public_email: Boolean(member.show_public_email),
    skill_items: Array.isArray(member.skill_items) ? member.skill_items : [],
    project_associations: Array.isArray(member.project_associations)
      ? member.project_associations
      : [],
    experiences: Array.isArray(member.experiences) ? member.experiences : [],
    education_entries: Array.isArray(member.education_entries)
      ? member.education_entries
      : [],
    social_link_items: Array.isArray(member.social_link_items)
      ? member.social_link_items
      : [],
  };
}

export function unpackMemberExtendedProfile(
  rawRow: Record<string, unknown>
): Partial<TeamMember> {
  const sl =
    rawRow.social_links && typeof rawRow.social_links === 'object'
      ? (rawRow.social_links as Record<string, unknown>)
      : {};
  const embeddedProfile =
    sl._profile && typeof sl._profile === 'object'
      ? (sl._profile as Record<string, unknown>)
      : {};
  const embeddedExt =
    sl._ext && typeof sl._ext === 'object'
      ? (sl._ext as Record<string, unknown>)
      : {};

  const pickString = (key: string): string | null => {
    const val =
      rawRow[key] !== undefined
        ? rawRow[key]
        : embeddedProfile[key] !== undefined
        ? embeddedProfile[key]
        : embeddedExt[key];
    return typeof val === 'string' && val.trim() ? val.trim() : null;
  };

  const pickStringArray = (key: string): string[] => {
    const val =
      rawRow[key] !== undefined
        ? rawRow[key]
        : embeddedProfile[key] !== undefined
        ? embeddedProfile[key]
        : embeddedExt[key];
    return Array.isArray(val)
      ? val.map((item) => String(item).trim()).filter(Boolean)
      : [];
  };

  const pickObjectArray = <T>(key: string): T[] => {
    const val =
      rawRow[key] !== undefined
        ? rawRow[key]
        : embeddedProfile[key] !== undefined
        ? embeddedProfile[key]
        : embeddedExt[key];
    return Array.isArray(val) ? (val as T[]) : [];
  };

  const rawVis =
    (rawRow.section_visibility && typeof rawRow.section_visibility === 'object'
      ? (rawRow.section_visibility as Partial<TeamMemberSectionVisibility>)
      : null) ||
    (embeddedProfile.section_visibility &&
    typeof embeddedProfile.section_visibility === 'object'
      ? (embeddedProfile.section_visibility as Partial<TeamMemberSectionVisibility>)
      : null);

  const rawShowPublicEmail =
    rawRow.show_public_email !== undefined
      ? rawRow.show_public_email
      : embeddedProfile.show_public_email;

  return {
    specialist_slug: pickString('specialist_slug'),
    portfolio_url:
      pickString('portfolio_url') ||
      (typeof sl.portfolio === 'string' && sl.portfolio.trim() ? sl.portfolio.trim() : null) ||
      (typeof sl.website === 'string' && sl.website.trim() ? sl.website.trim() : null),
    public_contact_email: pickString('public_contact_email'),
    public_phone:
      pickString('public_phone') ||
      (typeof sl.phone === 'string' && sl.phone.trim() ? sl.phone.trim() : null),
    public_whatsapp:
      pickString('public_whatsapp') ||
      (typeof sl.whatsapp === 'string' && sl.whatsapp.trim() ? sl.whatsapp.trim() : null),
    short_intro: pickString('short_intro'),
    full_bio: pickString('full_bio'),
    member_status: pickString('member_status'),
    professional_focus: pickStringArray('professional_focus'),
    responsibilities: pickStringArray('responsibilities'),
    areas_of_interest: pickStringArray('areas_of_interest'),
    section_visibility: rawVis
      ? { ...DEFAULT_MEMBER_SECTION_VISIBILITY, ...rawVis }
      : { ...DEFAULT_MEMBER_SECTION_VISIBILITY },
    show_public_email: rawShowPublicEmail === true,
    skill_items: pickObjectArray<TeamMemberSkillItem>('skill_items'),
    project_associations: pickObjectArray<TeamMemberProjectAssociation>(
      'project_associations'
    ),
    experiences: pickObjectArray<TeamMemberExperienceEntry>('experiences'),
    education_entries: pickObjectArray<TeamMemberCredentialEntry>('education_entries'),
    social_link_items: pickObjectArray<TeamMemberSocialLinkItem>('social_link_items'),
  };
}
