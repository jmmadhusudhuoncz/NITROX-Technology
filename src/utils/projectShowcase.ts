import type {
  CustomizationRequestStatus,
  Project,
  ProjectCategory,
  ProjectStatus,
} from '../types/database';
import { sanitizeSafeUrl } from './svgSanitizer';

export const STANDARD_PROJECT_CATEGORIES: Array<{
  slug: string;
  name: string;
  description: string;
  technologies: string[];
}> = [
  {
    slug: 'web-development',
    name: 'Web Development',
    description: 'Corporate websites, business portals, and custom web applications.',
    technologies: ['React', 'TypeScript', 'Tailwind CSS', 'Vite', 'HTML5', 'CSS3'],
  },
  {
    slug: 'frontend-development',
    name: 'Frontend Development',
    description: 'Responsive interactive user interfaces, component libraries, and modern SPAs.',
    technologies: ['React', 'TypeScript', 'JavaScript', 'Tailwind CSS', 'Next.js'],
  },
  {
    slug: 'backend-development',
    name: 'Backend Development',
    description: 'APIs, PostgreSQL database architecture, Row-Level Security, and cloud workflows.',
    technologies: ['Supabase', 'PostgreSQL', 'Node.js', 'Python', 'REST API'],
  },
  {
    slug: 'full-stack-development',
    name: 'Full Stack Development',
    description: 'End-to-end production platforms with CMS, portals, authentication, and storage.',
    technologies: ['React', 'TypeScript', 'Supabase', 'PostgreSQL', 'Node.js', 'Tailwind CSS'],
  },
  {
    slug: '3d-game-development',
    name: '3D & Game Development',
    description: '3D modeling, architectural visualization, game environments, and interactive HUDs.',
    technologies: ['Blender', 'Unreal Engine', 'Unity', 'C++', '3D Modeling'],
  },
  {
    slug: 'ui-ux-design',
    name: 'UI/UX Design',
    description: 'Design systems, interactive prototypes, wireframes, and conversion-focused flows.',
    technologies: ['Figma', 'Design Systems', 'Prototyping', 'Wireframing'],
  },
  {
    slug: 'graphic-design',
    name: 'Graphic Design',
    description: 'Brand visual identities, campaign visuals, product catalogs, and marketing kits.',
    technologies: ['Photoshop', 'Illustrator', 'Figma', 'Brand Identity'],
  },
  {
    slug: 'ai-machine-learning',
    name: 'AI & Machine Learning',
    description: 'Data pipelines, intelligent analytics, automation models, and telemetry systems.',
    technologies: ['Python', 'Machine Learning', 'Data Analytics', 'PostgreSQL'],
  },
  {
    slug: 'android-development',
    name: 'Android Development',
    description: 'Native Android applications, APK release builds, and mobile-first experiences.',
    technologies: ['Android', 'Kotlin', 'Java', 'Supabase', 'Firebase'],
  },
  {
    slug: 'robotics-engineering',
    name: 'Robotics & Engineering',
    description: 'Embedded telemetry, sensor systems, simulation visuals, and engineering dashboards.',
    technologies: ['C++', 'Python', 'Embedded Systems', 'CAD', 'Blender'],
  },
];

export const PROJECT_STATUS_META: Record<
  ProjectStatus,
  { label: string; toneClass: string }
> = {
  live: {
    label: 'Live',
    toneClass: 'text-[#B7FF00]',
  },
  completed: {
    label: 'Completed',
    toneClass: 'text-[#B7FF00]',
  },
  in_development: {
    label: 'In Development',
    toneClass: 'text-[#93C5FD]',
  },
  prototype: {
    label: 'Prototype',
    toneClass: 'text-white/80',
  },
  case_study: {
    label: 'Case Study',
    toneClass: 'text-[#93C5FD]',
  },
  coming_soon: {
    label: 'Coming Soon',
    toneClass: 'text-white/70',
  },
  archived: {
    label: 'Archived',
    toneClass: 'text-white/55',
  },
};

export const CUSTOMIZATION_STATUS_LABELS: Record<
  CustomizationRequestStatus,
  { label: string; badgeClass: string }
> = {
  pending: {
    label: 'Pending Review',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  under_review: {
    label: 'Under Review',
    badgeClass: 'bg-blue-50 text-blue-800 border-blue-200',
  },
  quoted: {
    label: 'Quotation Sent',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  },
  approved: {
    label: 'Approved',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  converted_to_order: {
    label: 'Converted to Order',
    badgeClass: 'bg-[#050814] text-[#B7FF00] border-[#164BFF]',
  },
  rejected: {
    label: 'Declined',
    badgeClass: 'bg-red-50 text-red-700 border-red-200',
  },
  archived: {
    label: 'Archived',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
  },
};

export const CUSTOMIZATION_PROJECT_TYPES = [
  'Web Application / Platform',
  'Business Website & CMS',
  'Full-Stack SaaS Product',
  'E-Commerce & Brand Storefront',
  'Android Mobile App',
  '3D Visualization / Game System',
  'UI/UX & Brand Design System',
  'AI / Analytics / Telemetry Dashboard',
  'Custom Multi-Department Build',
] as const;

export const CUSTOMIZATION_BUDGET_RANGES = [
  'Under $500 / BDT 50,000',
  '$500 – $1,500',
  '$1,500 – $5,000',
  '$5,000 – $15,000',
  '$15,000+ / Custom Enterprise',
  'Flexible — Request Quotation',
] as const;

export const CUSTOMIZATION_TIMELINES = [
  'Urgent (1 – 2 Weeks)',
  'Standard (3 – 6 Weeks)',
  'Full Platform (2 – 3 Months)',
  'Ongoing Partnership / Flexible',
] as const;

export const CUSTOMIZATION_DESIGN_PREFERENCES = [
  'Modern Corporate Dark & Blue',
  'Clean Minimalist Light Editorial',
  'Match My Existing Brand Guidelines',
  'Custom UI/UX Redesign from Scratch',
  'Same Layout Style as Selected Project',
] as const;

/**
 * Determines whether a project should be visible on the public website.
 */
export function isPubliclyVisibleProject(project: Project): boolean {
  if (!project) return false;
  if (project.is_published === false) return false;
  if (project.is_hidden === true) return false;
  if (project.publish_status === 'draft') return false;
  if (project.status === 'archived') return false;
  return true;
}

/**
 * Maps legacy or free-form project category strings cleanly to a display category name.
 */
export function resolveProjectCategoryLabel(
  project: Project,
  categories: ProjectCategory[] = []
): string {
  if (project.category_id && categories.length > 0) {
    const matched = categories.find((c) => c.id === project.category_id);
    if (matched?.name?.trim()) return matched.name.trim();
  }
  const raw = (project.category_name || '').trim();
  if (raw) return raw;
  return 'Full Stack Development';
}

/**
 * Returns ONLY categories that have at least one published, visible project,
 * ordered by configured `projectCategories` display_order first, then alphabetically.
 */
export function getActiveProjectFilterCategories(
  projects: Project[],
  categories: ProjectCategory[] = []
): Array<{ name: string; count: number }> {
  const visible = projects.filter(isPubliclyVisibleProject);
  const countMap = new Map<string, number>();

  for (const proj of visible) {
    const label = resolveProjectCategoryLabel(proj, categories);
    countMap.set(label, (countMap.get(label) || 0) + 1);
  }

  const orderedCategoryNames = categories
    .filter((c) => c.is_published !== false)
    .sort((a, b) => (a.display_order || 0) - (b.display_order || 0))
    .map((c) => c.name.trim());

  const seen = new Set<string>();
  const result: Array<{ name: string; count: number }> = [
    { name: 'All Projects', count: visible.length },
  ];

  // First include explicitly ordered DB categories that contain published projects
  for (const name of orderedCategoryNames) {
    const count = countMap.get(name);
    if (count && count > 0 && !seen.has(name)) {
      seen.add(name);
      result.push({ name, count });
    }
  }

  // Next include any remaining category names present on published projects
  for (const [name, count] of countMap.entries()) {
    if (count > 0 && !seen.has(name)) {
      seen.add(name);
      result.push({ name, count });
    }
  }

  return result;
}

/**
 * Filters published projects by selected category name.
 */
export function filterPublicProjectsByCategory(
  projects: Project[],
  selectedCategory: string,
  categories: ProjectCategory[] = []
): Project[] {
  const visible = projects
    .filter(isPubliclyVisibleProject)
    .sort((a, b) => (a.display_order || 0) - (b.display_order || 0));

  if (!selectedCategory || selectedCategory === 'All Projects' || selectedCategory === 'All') {
    return visible;
  }
  return visible.filter(
    (p) => resolveProjectCategoryLabel(p, categories) === selectedCategory
  );
}

/**
 * Asymmetric casual grid tile span & aspect profile for desktop (12-column grid),
 * tablet (2-column grid), and mobile (1-column grid) with zero orphaned trailing gaps.
 */
export interface AsymmetricCardLayoutSpec {
  gridSpanClass: string;
  aspectClass: string;
  isWide: boolean;
  isTall: boolean;
}

export function computeAsymmetricProjectCardLayout(
  index: number,
  total: number
): AsymmetricCardLayoutSpec {
  if (total <= 1) {
    return {
      gridSpanClass: 'md:col-span-2 lg:col-span-12',
      aspectClass: 'aspect-[16/9] lg:aspect-[21/9]',
      isWide: true,
      isTall: false,
    };
  }

  if (total === 2) {
    return index === 0
      ? {
          gridSpanClass: 'md:col-span-1 lg:col-span-7',
          aspectClass: 'aspect-[16/10]',
          isWide: true,
          isTall: false,
        }
      : {
          gridSpanClass: 'md:col-span-1 lg:col-span-5',
          aspectClass: 'aspect-[4/3] lg:aspect-[16/11]',
          isWide: false,
          isTall: true,
        };
  }

  if (total === 3) {
    if (index === 0) {
      return {
        gridSpanClass: 'md:col-span-2 lg:col-span-7',
        aspectClass: 'aspect-[16/10]',
        isWide: true,
        isTall: false,
      };
    }
    if (index === 1) {
      return {
        gridSpanClass: 'md:col-span-1 lg:col-span-5',
        aspectClass: 'aspect-[4/3] lg:aspect-[16/11]',
        isWide: false,
        isTall: true,
      };
    }
    return {
      gridSpanClass: 'md:col-span-1 lg:col-span-12',
      aspectClass: 'aspect-[16/9] lg:aspect-[21/9]',
      isWide: true,
      isTall: false,
    };
  }

  // Natural alternating asymmetric editorial rhythm:
  // Row 1: 7 + 5
  // Row 2: 5 + 7
  // Row 3+: 4 + 4 + 4 (or balanced pair 6 + 6 / 7 + 5 at tail)
  if (index === 0) {
    return {
      gridSpanClass: 'md:col-span-1 lg:col-span-7',
      aspectClass: 'aspect-[16/10]',
      isWide: true,
      isTall: false,
    };
  }
  if (index === 1) {
    return {
      gridSpanClass: 'md:col-span-1 lg:col-span-5',
      aspectClass: 'aspect-[4/3] lg:aspect-[16/11]',
      isWide: false,
      isTall: true,
    };
  }

  const remaining = total - 2;
  const relIdx = index - 2;

  if (remaining === 2) {
    return relIdx === 0
      ? {
          gridSpanClass: 'md:col-span-1 lg:col-span-5',
          aspectClass: 'aspect-[4/3] lg:aspect-[16/11]',
          isWide: false,
          isTall: true,
        }
      : {
          gridSpanClass: 'md:col-span-1 lg:col-span-7',
          aspectClass: 'aspect-[16/10]',
          isWide: true,
          isTall: false,
        };
  }

  if (remaining === 3) {
    return {
      gridSpanClass: 'md:col-span-1 lg:col-span-4',
      aspectClass: 'aspect-[16/10]',
      isWide: false,
      isTall: false,
    };
  }

  if (remaining === 4) {
    const pattern: Array<AsymmetricCardLayoutSpec> = [
      { gridSpanClass: 'md:col-span-1 lg:col-span-5', aspectClass: 'aspect-[4/3] lg:aspect-[16/11]', isWide: false, isTall: true },
      { gridSpanClass: 'md:col-span-1 lg:col-span-7', aspectClass: 'aspect-[16/10]', isWide: true, isTall: false },
      { gridSpanClass: 'md:col-span-1 lg:col-span-7', aspectClass: 'aspect-[16/10]', isWide: true, isTall: false },
      { gridSpanClass: 'md:col-span-1 lg:col-span-5', aspectClass: 'aspect-[4/3] lg:aspect-[16/11]', isWide: false, isTall: true },
    ];
    return pattern[relIdx] || {
      gridSpanClass: 'md:col-span-1 lg:col-span-6',
      aspectClass: 'aspect-[16/10]',
      isWide: false,
      isTall: false,
    };
  }

  // 5+ remaining: rows of 3 (4+4+4) with clean tail balancing
  const mod3 = remaining % 3;
  if (mod3 === 1 && relIdx >= remaining - 4) {
    return {
      gridSpanClass: 'md:col-span-1 lg:col-span-6',
      aspectClass: 'aspect-[16/10]',
      isWide: false,
      isTall: false,
    };
  }
  if (mod3 === 2 && relIdx >= remaining - 2) {
    return relIdx === remaining - 2
      ? {
          gridSpanClass: 'md:col-span-1 lg:col-span-7',
          aspectClass: 'aspect-[16/10]',
          isWide: true,
          isTall: false,
        }
      : {
          gridSpanClass: 'md:col-span-1 lg:col-span-5',
          aspectClass: 'aspect-[4/3] lg:aspect-[16/11]',
          isWide: false,
          isTall: true,
        };
  }

  return {
    gridSpanClass: 'md:col-span-1 lg:col-span-4',
    aspectClass: 'aspect-[16/10]',
    isWide: false,
    isTall: false,
  };
}

/**
 * Safely parses a YouTube URL (watch, youtu.be, shorts, embed) and returns an
 * embeddable privacy-enhanced URL (`https://www.youtube-nocookie.com/embed/...`),
 * or `null` if not a valid YouTube URL.
 */
export function parseSafeYouTubeEmbedUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
    let videoId: string | null = null;

    if (host === 'youtu.be') {
      videoId = parsed.pathname.split('/').filter(Boolean)[0] || null;
    } else if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
      if (parsed.pathname === '/watch') {
        videoId = parsed.searchParams.get('v');
      } else if (parsed.pathname.startsWith('/embed/')) {
        videoId = parsed.pathname.replace('/embed/', '').split('/')[0] || null;
      } else if (parsed.pathname.startsWith('/shorts/')) {
        videoId = parsed.pathname.replace('/shorts/', '').split('/')[0] || null;
      }
    }

    if (videoId && /^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
      return `https://www.youtube-nocookie.com/embed/${videoId}?rel=0&modestbranding=1`;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Classifies a project's structured development technologies into logical layers
 * (Frontend, Backend, Database, Frameworks/Libraries, Tools/Software, Skills)
 * using explicit admin-configured arrays first and falling back cleanly to
 * categorizing `tech_stack` without inventing unverified technologies.
 */
export interface StructuredProjectTechStack {
  frontend: string[];
  backend: string[];
  database: string[];
  frameworks: string[];
  tools: string[];
  skills: string[];
}

const FRONTEND_MATCH = /^(react|typescript|javascript|html5?|css3?|tailwind|next\.?js|vue|svelte|angular|vite|framer motion|sass|bootstrap|ui\/ux|3d web motion)/i;
const BACKEND_MATCH = /^(node\.?js|express|python|fastapi|django|go|rust|java|kotlin|c\+\+|php|laravel|supabase|firebase|graphql|rest api|edge functions)/i;
const DATABASE_MATCH = /^(postgresql|postgres|mysql|mongodb|sqlite|redis|supabase|firestore|prisma|drizzle|sql)/i;
const FRAMEWORK_MATCH = /^(react|next\.?js|tailwind|framer motion|vite|express|django|fastapi|flutter|unity|unreal engine|three\.?js|tensorflow|pytorch)/i;
const TOOLS_MATCH = /^(figma|blender|photoshop|illustrator|after effects|premiere|git|github|docker|vercel|linux|android studio|vs code|unreal engine|unity|cad)/i;

function cleanStringList(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of input) {
    const val = typeof item === 'string' ? item.trim() : '';
    if (val && !seen.has(val.toLowerCase())) {
      seen.add(val.toLowerCase());
      out.push(val);
    }
  }
  return out;
}

export function resolveStructuredDevelopmentInfo(
  project: Project
): StructuredProjectTechStack {
  const stack = cleanStringList(project.tech_stack);

  const explicitFrontend = cleanStringList(project.frontend_technologies);
  const explicitBackend = cleanStringList(project.backend_technologies);
  const explicitDatabase = cleanStringList(project.database_technologies);
  const explicitFrameworks = cleanStringList(project.frameworks_libraries);
  const explicitTools = cleanStringList(project.tools_software);
  const explicitSkills = cleanStringList(project.development_skills);

  const frontend =
    explicitFrontend.length > 0
      ? explicitFrontend
      : stack.filter((t) => FRONTEND_MATCH.test(t));

  const backend =
    explicitBackend.length > 0
      ? explicitBackend
      : stack.filter((t) => BACKEND_MATCH.test(t));

  const database =
    explicitDatabase.length > 0
      ? explicitDatabase
      : stack.filter((t) => DATABASE_MATCH.test(t));

  const frameworks =
    explicitFrameworks.length > 0
      ? explicitFrameworks
      : stack.filter((t) => FRAMEWORK_MATCH.test(t));

  const tools =
    explicitTools.length > 0
      ? explicitTools
      : stack.filter((t) => TOOLS_MATCH.test(t));

  const usedInLayers = new Set(
    [...frontend, ...backend, ...database, ...frameworks, ...tools].map((s) =>
      s.toLowerCase()
    )
  );
  const remainingSkills = stack.filter((t) => !usedInLayers.has(t.toLowerCase()));
  const skills =
    explicitSkills.length > 0
      ? explicitSkills
      : remainingSkills.length > 0
      ? remainingSkills
      : stack.slice(0, 6);

  return {
    frontend,
    backend,
    database,
    frameworks,
    tools,
    skills,
  };
}

/**
 * Validates external URL strictly for project links (only http/https or internal `/...`).
 */
export function resolveVerifiedExternalLink(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '#' || trimmed === '/') return null;
  const safe = sanitizeSafeUrl(trimmed);
  if (!safe) return null;
  if (/^https?:\/\//i.test(safe)) return safe;
  return null;
}

/**
 * Generates a unique human-readable Project Customization Request code.
 */
export function generateCustomizationRequestCode(): string {
  const stamp = Date.now().toString(36).toUpperCase().slice(-5);
  const rand = Math.random().toString(36).toUpperCase().slice(2, 5);
  return `NTX-CUST-${stamp}${rand}`;
}

export interface CustomizationFormDraft {
  client_name: string;
  client_email: string;
  client_phone: string;
  company_name: string;
  project_slug: string;
  project_name: string;
  project_type: string;
  desired_features: string[];
  preferred_technologies: string[];
  design_preferences: string;
  additional_functionality: string;
  required_modifications: string;
  reference_url: string;
  budget_range: string;
  expected_timeline: string;
  requirements_notes: string;
  additional_message: string;
}

export function validateCustomizationDraft(draft: CustomizationFormDraft): {
  valid: boolean;
  errors: Record<string, string>;
} {
  const errors: Record<string, string> = {};

  if (!draft.client_name.trim() || draft.client_name.trim().length < 2) {
    errors.client_name = 'Please enter your full name (at least 2 characters).';
  }
  const emailTrim = draft.client_email.trim();
  if (!emailTrim || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrim)) {
    errors.client_email = 'Please enter a valid email address.';
  }
  if (!draft.project_slug.trim() || !draft.project_name.trim()) {
    errors.project_name = 'Please select a project to customize.';
  }
  if (!draft.project_type.trim()) {
    errors.project_type = 'Please choose a project type.';
  }
  if (!draft.budget_range.trim()) {
    errors.budget_range = 'Please select an estimated budget range.';
  }
  if (!draft.expected_timeline.trim()) {
    errors.expected_timeline = 'Please select an expected delivery timeline.';
  }
  if (!draft.requirements_notes.trim() || draft.requirements_notes.trim().length < 12) {
    errors.requirements_notes =
      'Please describe your customization requirements (at least 12 characters).';
  }
  if (draft.reference_url.trim()) {
    const safeRef = resolveVerifiedExternalLink(draft.reference_url.trim());
    if (!safeRef) {
      errors.reference_url =
        'Reference URL must start with https:// or http://.';
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Generates a URL-safe slug from a project or category name.
 */
export function slugifyProjectIdentifier(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}
