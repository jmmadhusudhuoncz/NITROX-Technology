import type { Project, Service, TeamMember } from '../types/database';

export const DEFAULT_SPECIALISTS_PAGE_SIZE = 8;

export interface SpecialistCategoryBucket {
  id: string;
  label: string;
  count: number;
}

export interface SpecialistFilterParams {
  query?: string;
  department?: string;
  category?: string;
}

export interface SpecialistPaginationResult<T> {
  items: T[];
  totalCount: number;
  visibleCount: number;
  remainingCount: number;
  hasMore: boolean;
}

/**
 * Classifies a team member into high-level discipline categories derived strictly
 * from their published Supabase department, role_title, and verified skills.
 * Returns only categories supported by actual record text (never invents skills).
 */
export function deriveSpecialistCategories(member: TeamMember): string[] {
  const text = [
    member.department || '',
    member.role_title || '',
    ...(member.skills || []),
  ]
    .join(' ')
    .toLowerCase();

  const matched: string[] = [];

  if (
    /\b(frontend|backend|full[\s-]?stack|software|web|react|typescript|javascript|python|java|android|api|database|supabase|sql|programming|cloud|devops|ai|machine learning|robotics|seo)\b/.test(
      text
    )
  ) {
    matched.push('Engineering & Development');
  }

  if (
    /\b(3d|ui\/ux|ui|ux|design|figma|blender|unity|unreal|game|motion|video|creative|prototype|illustration|graphic|logo|brand|photoshop)\b/.test(
      text
    )
  ) {
    matched.push('Design, 3D & Creative');
  }

  if (
    /\b(marketing|seo|social media|growth|content|brand|campaign|analytics|advertising|copywriting)\b/.test(
      text
    )
  ) {
    matched.push('Marketing & Growth');
  }

  if (
    /\b(project management|project planning|task management|coordination|cybersecurity|security|risk|audit|compliance|operations|scrum|agile)\b/.test(
      text
    )
  ) {
    matched.push('Management & Security');
  }

  // Fallback to the member's actual department name when a new custom specialty is added in Admin
  if (matched.length === 0 && member.department?.trim()) {
    matched.push(member.department.trim());
  }

  return matched;
}

/**
 * Dynamically builds the list of unique published departments from live Supabase team records.
 * Never hardcodes a fixed 4-department ceiling.
 */
export function extractDynamicDepartments(members: TeamMember[]): SpecialistCategoryBucket[] {
  const counts = new Map<string, number>();

  for (const m of members) {
    const dept = (m.department || '').trim();
    if (!dept) continue;
    counts.set(dept, (counts.get(dept) || 0) + 1);
  }

  return Array.from(counts.entries())
    .map(([label, count]) => ({
      id: label,
      label,
      count,
    }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

/**
 * Dynamically builds the list of discipline categories represented in the published team records.
 */
export function extractDynamicSpecialistCategories(
  members: TeamMember[]
): SpecialistCategoryBucket[] {
  const counts = new Map<string, number>();

  for (const m of members) {
    const cats = deriveSpecialistCategories(m);
    for (const c of cats) {
      counts.set(c, (counts.get(c) || 0) + 1);
    }
  }

  return Array.from(counts.entries())
    .map(([label, count]) => ({
      id: label,
      label,
      count,
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

/**
 * Dynamically derives service categories from live published services.
 */
export function extractDynamicServiceCategories(services: Service[]): string[] {
  const seen = new Set<string>();
  const ordered: string[] = [];

  for (const s of services) {
    if (!s.is_published) continue;
    const cat = (s.category_label || '').trim();
    if (cat && !seen.has(cat)) {
      seen.add(cat);
      ordered.push(cat);
    }
  }

  return ['All Categories', ...ordered];
}

/**
 * Filters published specialists by search query (name, designation, department, or verified skills),
 * department, and discipline category.
 */
export function filterSpecialists(
  members: TeamMember[],
  params: SpecialistFilterParams
): TeamMember[] {
  const q = (params.query || '').trim().toLowerCase();
  const dept = (params.department || 'all').trim();
  const cat = (params.category || 'all').trim();

  return members.filter((member) => {
    if (dept !== 'all' && dept !== '') {
      if ((member.department || '').trim().toLowerCase() !== dept.toLowerCase()) {
        return false;
      }
    }

    if (cat !== 'all' && cat !== '') {
      const memberCats = deriveSpecialistCategories(member);
      if (!memberCats.some((c) => c.toLowerCase() === cat.toLowerCase())) {
        return false;
      }
    }

    if (q) {
      const haystack = [
        member.full_name || '',
        member.role_title || '',
        member.department || '',
        ...(member.skills || []),
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) {
        return false;
      }
    }

    return true;
  });
}

/**
 * Paginates (Load More slice) any list of filtered specialists safely.
 */
export function paginateSpecialists<T>(
  items: T[],
  visibleLimit: number
): SpecialistPaginationResult<T> {
  const safeLimit = Math.max(1, Math.floor(visibleLimit));
  const sliced = items.slice(0, safeLimit);
  const remainingCount = Math.max(0, items.length - sliced.length);

  return {
    items: sliced,
    totalCount: items.length,
    visibleCount: sliced.length,
    remainingCount,
    hasMore: remainingCount > 0,
  };
}

/**
 * Resolves published projects linked to a specific specialist record.
 */
export function getSpecialistRelevantProjects(
  member: TeamMember,
  publishedProjects: Project[]
): Project[] {
  const slugSet = new Set((member.project_slugs || []).map((s) => s.toLowerCase()));
  const memberNameLower = (member.full_name || '').trim().toLowerCase();

  return publishedProjects.filter((proj) => {
    if (!proj.is_published) return false;
    if (proj.assigned_team_member_id && proj.assigned_team_member_id === member.id) {
      return true;
    }
    if (proj.slug && slugSet.has(proj.slug.toLowerCase())) {
      return true;
    }
    if (
      memberNameLower &&
      proj.assigned_member_name &&
      proj.assigned_member_name.toLowerCase().includes(memberNameLower)
    ) {
      return true;
    }
    return false;
  });
}

/**
 * Extracts verified, non-empty social links from a TeamMember record.
 */
export function getSpecialistVerifiedSocials(
  member: TeamMember
): Array<{ key: string; label: string; url: string }> {
  const entries: Array<{ key: string; label: string; url: string }> = [];
  const socials = (member.social_links || {}) as Record<string, unknown>;

  const github =
    (typeof socials.github === 'string' && socials.github.trim()) ||
    (member.github_url || '').trim();
  const linkedin =
    (typeof socials.linkedin === 'string' && socials.linkedin.trim()) ||
    (member.linkedin_url || '').trim();

  if (typeof socials.facebook === 'string' && socials.facebook.trim()) {
    entries.push({ key: 'facebook', label: 'Facebook', url: socials.facebook.trim() });
  }
  if (github) entries.push({ key: 'github', label: 'GitHub', url: github });
  if (linkedin) entries.push({ key: 'linkedin', label: 'LinkedIn', url: linkedin });
  if (typeof socials.youtube === 'string' && socials.youtube.trim()) {
    entries.push({ key: 'youtube', label: 'YouTube', url: socials.youtube.trim() });
  }
  if (typeof socials.x === 'string' && socials.x.trim()) {
    entries.push({ key: 'x', label: 'X', url: socials.x.trim() });
  }
  if (typeof socials.website === 'string' && socials.website.trim()) {
    entries.push({ key: 'website', label: 'Website', url: socials.website.trim() });
  }

  return entries;
}
