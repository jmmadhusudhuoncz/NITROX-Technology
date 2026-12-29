import type {
  AboutAgencyPillars,
  AdminRoleAllowlistItem,
  AnimationSettings,
  CtaBlock,
  FooterSettings,
  HomeSectionConfigItem,
  NavigationItem,
  RobotSupportConfig,
  StudioAdminRole,
  TeamMember,
  WebsiteSectionMedia,
} from '../types/database';
import { sanitizeImageSrc } from './svgSanitizer';
import { unpackMemberExtendedProfile } from './memberProfile';
import { isSupabaseConfigured } from '../lib/supabaseClient';

/**
 * Primary top-level header navigation items:
 * Home | About | Projects | Services | Our Teams | Contact
 * (Reviews is displayed on its dedicated route rather than in the main nav bar)
 */
export const REQUIRED_AGENCY_NAV_ORDER: Array<{ label: string; href: string }> = [
  { label: 'Home', href: '/' },
  { label: 'About', href: '/about' },
  { label: 'Projects', href: '/projects' },
  { label: 'Services', href: '/services' },
  { label: 'Our Teams', href: '/team' },
  { label: 'Contact', href: '/contact' },
];

export const BASELINE_ANIMATION_SETTINGS: AnimationSettings = {
  page_transitions_enabled: true,
  page_transition_style: 'fade-slide',
  scroll_reveal_enabled: true,
  text_animations_enabled: true,
  card_tilt_enabled: true,
  parallax_enabled: true,
  scroll_progress_enabled: true,
  back_to_top_enabled: true,
  transition_duration_ms: 280,
};

export const BASELINE_CTA_BLOCKS: CtaBlock[] = [
  {
    id: 'cta-home-primary',
    eyebrow: 'Ready to Scale Your Digital Product',
    headline: "Let's Build Together",
    highlight_word: 'Together',
    description:
      'Scope your web platform, 3D or game interface, brand campaign, or secure full-stack system with our four specialized NITROX Technology departments.',
    primary_label: 'Order & Book a Project',
    primary_href: '/order',
    secondary_label: 'Explore Agency Solutions',
    secondary_href: '/solutions',
    placement: 'home',
    is_published: true,
    display_order: 1,
  },
];

export const BASELINE_FOOTER_SETTINGS: FooterSettings = {
  agency_description:
    'NITROX Technology is an international multi-department technology agency delivering full-stack engineering, technical SEO, 3D & interactive game UI/UX, digital marketing & graphic design, and cybersecurity-hardened project management.',
  copyright_text: 'NITROX Technology. All rights reserved.',
  show_quick_links: true,
  show_services_column: true,
  show_contact_column: true,
  show_social_icons: true,
  show_qr_card: true,
  location_label: 'Bangladesh · Serving Local & International Clients',
};

export const BASELINE_ABOUT_AGENCY_PILLARS: AboutAgencyPillars = {
  agency_introduction:
    'NITROX Technology is a multi-disciplinary international technology agency structured around four specialized departments: Programming & SEO; Creative & Design (3D, Game & UI/UX); Marketing & Graphics; and Project Management & Cybersecurity.',
  mission_statement:
    'To engineer high-performance digital platforms, immersive 3D and interactive experiences, and security-hardened software systems that accelerate measurable business growth for local and international clients.',
  vision_statement:
    'To establish an international benchmark for transparent, multi-department digital engineering where creative design, full-stack software, brand growth, and cybersecurity operate under one unified agency roof.',
  business_goals: [
    'Deliver production-ready web, software, 3D, and brand solutions with transparent milestone tracking and client portal visibility.',
    'Combine technical SEO, high-conversion UI/UX, and fast Core Web Vitals on every client deployment.',
    'Maintain zero-trust Row-Level Security (RLS), audited codebases, and reliable post-launch support across all client systems.',
    'Provide direct specialist collaboration across our four departments from initial quotation through final file delivery.',
  ],
  what_we_do: [
    'Full-Stack Web & Software Engineering (React, TypeScript, Supabase, PostgreSQL, REST APIs, Python, C/C++)',
    'Creative Direction, 3D Modeling, Game Development, Game Design & UI/UX Digital Product Design',
    'Graphic Design, Branding, Logo Design, Social Media Design & Digital Marketing Strategy',
    'Technical SEO, Search Architecture, Performance Optimization & AI/ML Fundamentals',
    'Project Management, Project Planning, Team Coordination, Cybersecurity Fundamentals & Risk Management',
  ],
  why_choose_us: [
    {
      title: 'Four Specialized Agency Departments',
      description:
        'Every project is backed by dedicated specialists in Programming & SEO, Creative & Design, Marketing & Graphics, and Project Management & Cybersecurity.',
    },
    {
      title: 'Live Client Portal & Order / Booking Tracking',
      description:
        'Clients order services or book specialists online, review formal quotations, track all 8 order statuses, exchange secure messages, and download deliverables in one portal.',
    },
    {
      title: 'Security-First Supabase Architecture',
      description:
        'We build on normalized PostgreSQL schemas, strict Row-Level Security policies, and role-protected administration panels.',
    },
    {
      title: 'Fast Native Performance on Mobile & Desktop',
      description:
        'Our interfaces are engineered for smooth 60fps native scrolling, lightweight motion reveals, and responsive ergonomics across mobile and desktop devices.',
    },
  ],
  working_process_summary:
    'Our agency executes a 7-stage engineering and creative lifecycle—01 Discover, 02 Plan, 03 Design, 04 Develop, 05 Test & Security Audit, 06 Launch, and 07 Maintain—tracked transparently inside your Client Portal.',
};

/**
 * Official Four-Member Agency Team & Four Professional Departments:
 * 1. Mr. Madhu Sudhuon Barman — Main Super Admin (Programming & SEO) — jmmadhusudhuoncz@gmail.com
 * 2. Mr. Jibon Barman — Agency Founder (Creative & Design) — jsjiboncb@gmail.com
 * 3. Mr. Rocky Chondor Dash — Department Head — Marketing & Graphics (Marketing & Graphics) — shishir.chondro909@gmail.com
 * 4. MD Bayazid Bostame — Department Head — Project Management & Cybersecurity — mdbayazidbostame@gmail.com
 */
export const BASELINE_TEAM_MEMBERS: TeamMember[] = [
  {
    id: 'team-madhu',
    specialist_slug: 'madhu',
    full_name: 'Mr. Madhu Sudhuon Barman',
    role_title: 'Main Super Admin',
    department: 'Programming & SEO',
    bio: 'Leads full-stack software engineering, React & TypeScript application architecture, Supabase PostgreSQL backend development, API development, technical SEO optimization, and AI/ML fundamentals.',
    avatar_url: null,
    skills: [
      'Frontend Development',
      'Backend Development',
      'Full-Stack Development',
      'HTML',
      'CSS',
      'JavaScript',
      'TypeScript',
      'React',
      'Python',
      'C/C++',
      'SQL',
      'API Development',
      'Database Management',
      'Software Development',
      'SEO',
      'Technical Optimization',
      'AI/ML Fundamentals',
    ],
    tools: [
      'VS Code',
      'Vite',
      'Tailwind CSS',
      'Supabase',
      'PostgreSQL',
      'Git',
      'GitHub',
      'Docker',
    ],
    experience_summary:
      'Architects full-stack web applications, relational database schemas, search-engine-optimized page structures, and high-speed frontend builds.',
    project_slugs: ['nitrox-technologies', 'formulax-pro', 'vyro-sports'],
    admin_role_key: 'super_admin',
    authorized_email: 'jmmadhusudhuoncz@gmail.com',
    email: 'jmmadhusudhuoncz@gmail.com',
    linkedin_url: null,
    github_url: 'https://github.com/jmmadhusudhuoncz',
    social_links: {
      github: 'https://github.com/jmmadhusudhuoncz',
      facebook: 'https://www.facebook.com/share/1J5C83bF3j/',
      x: 'https://x.com/jmmadhusudhuonc',
      email: 'mailto:jmmadhusudhuoncz@gmail.com',
    },
    display_order: 1,
    is_published: true,
  },
  {
    id: 'team-jibon',
    specialist_slug: 'jibon',
    full_name: 'Mr. Jibon Barman',
    role_title: 'Agency Founder',
    department: '3D, Game Development & UI/UX Design',
    bio: 'Agency Founder leading creative direction, 3D modeling, 3D design, game development and game design concepts, UI/UX interface architecture, and digital product design.',
    avatar_url: null,
    skills: [
      '3D Modeling',
      '3D Design',
      'Game Development',
      'Game Design',
      'UI/UX Design',
      'Graphic Design',
      'Creative Direction',
      'Digital Product Design',
      'Visual Design',
    ],
    tools: [
      'Figma',
      'Blender',
      'Unreal Engine',
      'Unity',
      'Adobe After Effects',
      'Adobe Photoshop',
      'Adobe Illustrator',
    ],
    experience_summary:
      'Directs agency creative vision, 3D spatial modeling, game interface concepts, and glassmorphic UI/UX design systems across NITROX Technology platforms.',
    project_slugs: ['cz-disaster-defense-city', 'nitrox-3d-interactive-showcase', 'nitrox-technologies'],
    admin_role_key: 'creative_admin',
    authorized_email: 'jsjiboncb@gmail.com',
    email: 'jsjiboncb@gmail.com',
    linkedin_url: null,
    github_url: 'https://github.com/jmmadhusudhuoncz',
    social_links: {
      github: 'https://github.com/jmmadhusudhuoncz',
      facebook: 'https://www.facebook.com/share/1J5C83bF3j/',
      email: 'mailto:jsjiboncb@gmail.com',
    },
    display_order: 2,
    is_published: true,
  },
  {
    id: 'team-rocky',
    specialist_slug: 'rocky',
    full_name: 'Mr. Rocky Chondor Dash',
    role_title: 'Department Head — Marketing & Graphic Design',
    department: 'Marketing & Graphic Design',
    bio: 'Specializes in graphic design, branding, logo design, Adobe Photoshop & Illustrator workflows, social media design, digital marketing strategy, and visual communication.',
    avatar_url: null,
    skills: [
      'Graphic Design',
      'Branding',
      'Logo Design',
      'Adobe Photoshop',
      'Adobe Illustrator',
      'Social Media Design',
      'Digital Marketing',
      'Marketing Strategy',
      'Visual Communication',
    ],
    tools: [
      'Adobe Photoshop',
      'Adobe Illustrator',
      'CorelDRAW',
      'Canva',
      'Affinity Designer',
      'Figma',
    ],
    experience_summary:
      'Crafts brand identity systems, digital marketing assets, product showcase graphics, and growth-focused visual campaigns for agency clients.',
    project_slugs: ['vyro-sports', 'nitrox-technologies'],
    admin_role_key: 'marketing_admin',
    authorized_email: 'shishir.chondro909@gmail.com',
    email: 'shishir.chondro909@gmail.com',
    linkedin_url: null,
    github_url: null,
    social_links: {
      email: 'mailto:shishir.chondro909@gmail.com',
    },
    display_order: 3,
    is_published: true,
  },
  {
    id: 'team-bayazid',
    specialist_slug: 'bayazid',
    full_name: 'MD Bayazid Bostame',
    role_title: 'Department Head — Project Management & Cybersecurity',
    department: 'Project Management & Cybersecurity',
    bio: 'Oversees project management, project planning, task management, cross-department team coordination, cybersecurity fundamentals, security awareness, and risk management.',
    avatar_url: null,
    skills: [
      'Project Management',
      'Project Planning',
      'Task Management',
      'Team Coordination',
      'Cybersecurity Fundamentals',
      'Security Awareness',
      'Risk Management',
    ],
    tools: [
      'Supabase',
      'PostgreSQL',
      'GitHub',
      'Git',
      'Docker',
    ],
    experience_summary:
      'Coordinates client orders, milestone timelines, security audits, access control policies, and verified deliverable releases.',
    project_slugs: ['nitrox-technologies', 'formulax-pro', 'cz-disaster-defense-city'],
    admin_role_key: 'project_admin',
    authorized_email: 'mdbayazidbostame@gmail.com',
    email: 'mdbayazidbostame@gmail.com',
    linkedin_url: null,
    github_url: null,
    social_links: {
      email: 'mailto:mdbayazidbostame@gmail.com',
    },
    display_order: 4,
    is_published: true,
  },
];

export const BASELINE_ADMIN_ROLE_ALLOWLIST: AdminRoleAllowlistItem[] = [
  {
    id: 'allow-madhu',
    email: 'jmmadhusudhuoncz@gmail.com',
    member_name: 'Mr. Madhu Sudhuon Barman',
    department: 'Programming & SEO · Main Super Admin',
    role: 'super_admin',
    is_active: true,
    notes: 'Main Super Admin — Exclusive full control over global CMS, teams, services, projects, settings, SEO, database, security audit & admin RBAC',
  },
  {
    id: 'allow-jibon',
    email: 'jsjiboncb@gmail.com',
    member_name: 'Mr. Jibon Barman',
    department: 'Creative & Design · Agency Founder',
    role: 'creative_admin',
    is_active: true,
    notes: 'Creative Admin — Restricted workspace for Assigned Creative Projects, Assigned Client Orders, Relevant Client Messages, Assigned Deliverables, Task Status & Profile',
  },
  {
    id: 'allow-rocky',
    email: 'shishir.chondro909@gmail.com',
    member_name: 'Mr. Rocky Chondor Dash',
    department: 'Marketing & Graphics',
    role: 'marketing_admin',
    is_active: true,
    notes: 'Marketing Admin — Restricted workspace for Assigned Marketing Tasks, Assigned Client Orders, Relevant Client Messages, Assigned Deliverables, Task Status & Profile',
  },
  {
    id: 'allow-bayazid',
    email: 'mdbayazidbostame@gmail.com',
    member_name: 'MD Bayazid Bostame',
    department: 'Project Management & Cybersecurity',
    role: 'project_admin',
    is_active: true,
    notes: 'Project Management & Cybersecurity Admin — Restricted workspace for Assigned Projects, Assigned Orders, Relevant Client Messages, Security Tasks, Assigned Deliverables, Task Status & Profile',
  },
];

export const CANONICAL_AGENCY_ROLES: readonly StudioAdminRole[] = [
  'super_admin',
  'creative_admin',
  'marketing_admin',
  'project_admin',
] as const;

/**
 * Modules strictly reserved for the Main Super Admin (Mr. Madhu Sudhuon Barman).
 * These MUST NEVER appear in Department Admin navigation and MUST be rejected on
 * direct URL access and in Supabase RLS.
 */
export const SUPER_ADMIN_EXCLUSIVE_MODULES: readonly string[] = [
  'overview',
  'home_manager',
  'website_content',
  'about_manager',
  'team_manager',
  'orders_manager',
  'client_management',
  'contact_inquiries',
  'demo_media_library',
  'media_library',
  'video_animations',
  'file_asset_manager',
  'skills_manager',
  'deliverables_manager',
  'notifications_manager',
  'activity_logs',
  'careers_manager',
  'admin_accounts',
  'admin_permissions',
  'site_settings',
  'seo_legal',
  'database_storage',
  'security_audit',
  'navigation_manager',
  'quotations_manager',
  'testimonials_manager',
  'solutions_manager',
  'development_manager',
  'certificates_manager',
  'experience_manager',
  'achievements_manager',
  'faq_manager',
  'contact_social_manager',
  'animation_manager',
  'cta_manager',
  'footer_manager',
  'theme_appearance',
  'security_account',
  'campaigns_manager',
  'ads_manager',
  'bookings_manager',
  'data_management',
] as const;

export interface StudioRoleDefinition {
  role: StudioAdminRole;
  title: string;
  label: string;
  specialistName: string;
  memberName: string;
  department: string;
  dashboardPath: string;
  badgeColor: string;
  description: string;
  allowedModules: string[];
  featuredModules: string[];
}

export const STUDIO_ROLE_DEFINITIONS: Record<StudioAdminRole, StudioRoleDefinition> = {
  super_admin: {
    role: 'super_admin',
    title: 'Main Super Admin Dashboard',
    label: 'Main Super Admin',
    specialistName: 'Madhu',
    memberName: 'Mr. Madhu Sudhuon Barman',
    department: 'Programming, SEO & Full Platform Authority',
    dashboardPath: '/admin/super-admin',
    badgeColor: '#B7FF00',
    description:
      'Exclusive full-system authority over global website content, projects, services, teams, orders, clients, enquiries, media, tools & skills, careers, admin accounts, RBAC permissions, website settings, SEO, database & storage, activity logs, and security audit.',
    allowedModules: ['*'],
    featuredModules: [
      'home_manager',
      'projects_manager',
      'services_manager',
      'orders_manager',
      'admin_accounts',
      'security_audit',
    ],
  },
  creative_admin: {
    role: 'creative_admin',
    title: 'Creative Department Dashboard',
    label: 'Creative Admin',
    specialistName: 'Jibon',
    memberName: 'Mr. Jibon Barman',
    department: 'Creative, 3D, Game & UI/UX Direction',
    dashboardPath: '/admin/creative-admin',
    badgeColor: '#38BDF8',
    description:
      'Creative Department workspace: Projects Management, Services Management, Media File Manager, Assigned Creative Projects, Client Orders & Bookings, Client Messaging, Deliverables, Task Status, and Profile.',
    allowedModules: [
      'dept_dashboard',
      'projects_manager',
      'services_manager',
      'dept_media_manager',
      'dept_assigned_projects',
      'dept_assigned_orders',
      'dept_client_messages',
      'dept_assigned_deliverables',
      'dept_task_status',
      'dept_profile',
    ],
    featuredModules: [
      'projects_manager',
      'services_manager',
      'dept_media_manager',
      'dept_assigned_orders',
      'dept_client_messages',
      'dept_assigned_deliverables',
    ],
  },
  marketing_admin: {
    role: 'marketing_admin',
    title: 'Marketing Dashboard',
    label: 'Marketing Admin',
    specialistName: 'Rocky',
    memberName: 'Mr. Rocky Chondor Dash',
    department: 'Marketing & Graphic Design',
    dashboardPath: '/admin/marketing-admin',
    badgeColor: '#F472B6',
    description:
      'Marketing Department workspace: Projects Management, Services Management, Media File Manager, Assigned Marketing Tasks, Client Orders & Bookings, Client Messaging, Deliverables, Task Status, and Profile.',
    allowedModules: [
      'dept_dashboard',
      'projects_manager',
      'services_manager',
      'dept_media_manager',
      'dept_marketing_tasks',
      'dept_assigned_orders',
      'dept_client_messages',
      'dept_assigned_deliverables',
      'dept_task_status',
      'dept_profile',
    ],
    featuredModules: [
      'projects_manager',
      'services_manager',
      'dept_media_manager',
      'dept_marketing_tasks',
      'dept_assigned_orders',
      'dept_client_messages',
    ],
  },
  project_admin: {
    role: 'project_admin',
    title: 'Project Management & Cybersecurity Dashboard',
    label: 'Project & Security Admin',
    specialistName: 'Bayazid',
    memberName: 'MD Bayazid Bostame',
    department: 'Project Management & Cybersecurity',
    dashboardPath: '/admin/project-admin',
    badgeColor: '#F59E0B',
    description:
      'Project Management & Cybersecurity workspace: Projects Management, Services Management, Media File Manager, Assigned Projects, Client Orders & Bookings, Client Messaging, Security Tasks, Deliverables, Task Status, and Profile.',
    allowedModules: [
      'dept_dashboard',
      'projects_manager',
      'services_manager',
      'dept_media_manager',
      'dept_assigned_projects',
      'dept_assigned_orders',
      'dept_client_messages',
      'dept_security_tasks',
      'dept_assigned_deliverables',
      'dept_task_status',
      'dept_profile',
    ],
    featuredModules: [
      'projects_manager',
      'services_manager',
      'dept_media_manager',
      'dept_assigned_orders',
      'dept_security_tasks',
      'dept_client_messages',
    ],
  },
};

export const AGENCY_FOUR_ADMIN_ROLES = [
  {
    ...STUDIO_ROLE_DEFINITIONS.super_admin,
    defaultEmail: 'jmmadhusudhuoncz@gmail.com',
  },
  {
    ...STUDIO_ROLE_DEFINITIONS.creative_admin,
    defaultEmail: 'jsjiboncb@gmail.com',
  },
  {
    ...STUDIO_ROLE_DEFINITIONS.marketing_admin,
    defaultEmail: 'shishir.chondro909@gmail.com',
  },
  {
    ...STUDIO_ROLE_DEFINITIONS.project_admin,
    defaultEmail: 'mdbayazidbostame@gmail.com',
  },
] as const;

/**
 * Strictly parses one of the 4 canonical Supabase agency_admin_roles values.
 * Fail-closed: returns null for any unrecognized, empty, client, or viewer role.
 */
export function parseStrictAgencyAdminRole(
  role: string | null | undefined
): StudioAdminRole | null {
  const r = (role || '').trim().toLowerCase();
  if (
    r === 'super_admin' ||
    r === 'creative_admin' ||
    r === 'marketing_admin' ||
    r === 'project_admin'
  ) {
    return r;
  }
  return null;
}

/**
 * Normalizes canonical or legacy admin role strings.
 * Fail-closed: NEVER defaults unknown roles to 'super_admin' — returns null instead.
 */
export function normalizeStudioAdminRole(
  role: string | null | undefined
): StudioAdminRole | null {
  const strict = parseStrictAgencyAdminRole(role);
  if (strict) return strict;

  const r = (role || '').trim().toLowerCase();
  if (r === 'marketing_graphics_admin') return 'marketing_admin';
  if (r === 'pm_security_admin' || r === 'project_manager') return 'project_admin';
  if (r === 'creative' || r === 'editor') return 'creative_admin';
  return null;
}

export function resolveAdminRoleInfo(
  role: string | null | undefined
): StudioRoleDefinition | null {
  const normalized = parseStrictAgencyAdminRole(role);
  if (!normalized) return null;
  return STUDIO_ROLE_DEFINITIONS[normalized];
}

export function getDashboardPathForRole(role: StudioAdminRole): string {
  return STUDIO_ROLE_DEFINITIONS[role].dashboardPath;
}

export function getRoleForDashboardPath(pathname: string): StudioAdminRole | null {
  const clean = (pathname || '').split('?')[0].replace(/\/+$/, '').toLowerCase();
  if (
    clean === '/admin/super-admin' ||
    clean.startsWith('/admin/super-admin/') ||
    clean === '/studio/super-admin' ||
    clean.startsWith('/studio/super-admin/')
  ) {
    return 'super_admin';
  }
  if (
    clean === '/admin/creative-admin' ||
    clean.startsWith('/admin/creative-admin/') ||
    clean === '/studio/creative-admin' ||
    clean.startsWith('/studio/creative-admin/')
  ) {
    return 'creative_admin';
  }
  if (
    clean === '/admin/marketing-admin' ||
    clean.startsWith('/admin/marketing-admin/') ||
    clean === '/studio/marketing-admin' ||
    clean.startsWith('/studio/marketing-admin/')
  ) {
    return 'marketing_admin';
  }
  if (
    clean === '/admin/project-admin' ||
    clean.startsWith('/admin/project-admin/') ||
    clean === '/studio/project-admin' ||
    clean.startsWith('/studio/project-admin/')
  ) {
    return 'project_admin';
  }
  return null;
}

/**
 * Extracts a direct module slug requested via URL path or ?module= query parameter.
 * Examples:
 *   /studio/site_settings           -> 'site_settings'
 *   /admin/creative-admin/services_manager -> 'services_manager'
 *   /admin/marketing-admin?module=team_manager -> 'team_manager'
 */
export function extractRequestedModuleFromPath(fullPath: string): string | null {
  const [rawPathname, rawSearch] = (fullPath || '').split('?');
  if (rawSearch) {
    const params = new URLSearchParams(rawSearch);
    const modParam = (params.get('module') || '').trim().toLowerCase();
    if (modParam) return modParam;
  }

  const segments = rawPathname
    .replace(/\/+$/, '')
    .toLowerCase()
    .split('/')
    .filter(Boolean);

  if (segments.length < 2) return null;
  if (segments[0] !== 'admin' && segments[0] !== 'studio') return null;

  const roleSlugs = new Set([
    'super-admin',
    'creative-admin',
    'marketing-admin',
    'project-admin',
  ]);

  if (roleSlugs.has(segments[1])) {
    return segments[2] || null;
  }

  return segments[1] || null;
}

export function canAdminRoleAccessModule(
  role: string | null | undefined,
  moduleId: string
): boolean {
  const strict = parseStrictAgencyAdminRole(role);
  if (!strict) return false;
  const def = STUDIO_ROLE_DEFINITIONS[strict];
  if (def.allowedModules.includes('*')) return true;
  return def.allowedModules.includes(moduleId);
}

/**
 * Maps each Admin module to the exact Supabase roles permitted on the backend.
 * Mirrors PostgreSQL `public.can_access_admin_module()` (Migration 018):
 *   - All 4 active admins: Projects, Services, Authorized Media, Assigned Orders/Bookings,
 *     Client Messaging, Deliverables, Task Status, Profile.
 *   - Main Super Admin EXCLUSIVE: Homepage, About/Content, Teams, Global Settings,
 *     Admin Accounts, Role Permissions, Global Activity Logs, Database/Storage Config,
 *     Security Audit, SEO, Enquiries, Careers, Client Directory, Tools & Skills.
 */
export function getRequiredServerRolesForModule(moduleId: string): StudioAdminRole[] {
  switch (moduleId) {
    case 'dept_dashboard':
    case 'projects_manager':
    case 'services_manager':
    case 'dept_media_manager':
    case 'dept_assigned_orders':
    case 'dept_client_messages':
    case 'dept_assigned_deliverables':
    case 'dept_task_status':
    case 'dept_profile':
      return ['super_admin', 'creative_admin', 'marketing_admin', 'project_admin'];
    case 'dept_assigned_projects':
      return ['super_admin', 'creative_admin', 'project_admin'];
    case 'dept_marketing_tasks':
      return ['super_admin', 'marketing_admin'];
    case 'dept_security_tasks':
      return ['super_admin', 'project_admin'];
    default:
      // All Main Super Admin governance, global CMS, settings, teams, activity logs,
      // database/storage config, SEO, and admin RBAC modules: SUPER ADMIN ONLY
      return ['super_admin'];
  }
}

/**
 * Mirrors PostgreSQL `public.is_authorized_dept_media_path(bucket, path, is_delete)`.
 * Allows Department Admins to upload/replace/delete authorized content media while
 * protecting private enquiry/career buckets and system/brand/hero/team paths.
 */
export function isAuthorizedDepartmentMediaPath(
  bucket: string,
  storagePath: string,
  isDelete = false
): boolean {
  const b = (bucket || '').trim().toLowerCase();
  const p = (storagePath || '').trim().toLowerCase();
  if (!b || p.includes('..')) return false;

  const allowedBuckets = new Set([
    'website-media',
    'public-assets',
    'project-covers',
    'project-gallery',
    'project-videos',
  ]);
  if (!allowedBuckets.has(b)) return false;

  if (p.startsWith('system/') || p.startsWith('brand/')) return false;
  if (isDelete && (p.startsWith('hero/') || p.startsWith('team/'))) return false;
  return true;
}

/**
 * Mirrors PostgreSQL `public.department_matches_role()` for consistent department isolation.
 */
export function doesDepartmentTextMatchRole(
  role: StudioAdminRole,
  ...fields: Array<string | null | undefined>
): boolean {
  if (role === 'super_admin') return true;
  const combined = fields
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  if (!combined) return false;

  if (role === 'creative_admin') {
    return /(creative|3d|game|ui\/ux|ui-ux|design|jibon|team-jibon)/i.test(combined);
  }
  if (role === 'marketing_admin') {
    return /(marketing|graphic|brand|logo|social|campaign|rocky|team-rocky)/i.test(combined);
  }
  if (role === 'project_admin') {
    return /(project|cybersecurity|security|management|audit|qa|bayazid|team-bayazid)/i.test(
      combined
    );
  }
  return false;
}

export function isRecordAssignedToDepartmentRole(
  role: StudioAdminRole,
  record: {
    assigned_admin_role?: string | null;
    assigned_role?: string | null;
    assigned_department?: string | null;
    assigned_member_name?: string | null;
    preferred_department?: string | null;
    preferred_specialist_name?: string | null;
    specialist_department?: string | null;
    specialist_name?: string | null;
    service_name?: string | null;
  }
): boolean {
  if (role === 'super_admin') return true;
  const explicitRole = parseStrictAgencyAdminRole(
    record.assigned_admin_role || record.assigned_role
  );
  if (explicitRole) {
    return explicitRole === role;
  }
  return doesDepartmentTextMatchRole(
    role,
    record.assigned_department,
    record.assigned_member_name,
    record.preferred_department,
    record.preferred_specialist_name,
    record.specialist_department,
    record.specialist_name,
    record.service_name
  );
}

export interface AdminRouteGuardResult {
  allowed: boolean;
  redirectTo: string | null;
  blockedCrossRole: boolean;
  attemptedRole: StudioAdminRole | null;
  deniedModule?: string | null;
  requestedModule?: string | null;
  reason?: string;
}

/**
 * Evaluates whether the verified admin user is authorized for the current /admin/* or /studio/* route,
 * including direct URL module attempts (path segments or ?module= query params).
 */
export function evaluateAdminRouteGuard(params: {
  currentPath: string;
  verifiedRole: StudioAdminRole | null;
  serverVerified: boolean;
}): AdminRouteGuardResult {
  const { currentPath, verifiedRole, serverVerified } = params;

  if (!verifiedRole || !serverVerified) {
    return {
      allowed: false,
      redirectTo: currentPath.startsWith('/studio') ? '/studio' : '/admin',
      blockedCrossRole: false,
      attemptedRole: getRoleForDashboardPath(currentPath),
      reason: 'Access denied: Valid server-verified agency admin role required.',
    };
  }

  const expectedPath = getDashboardPathForRole(verifiedRole);
  const clean = (currentPath || '').split('?')[0].replace(/\/+$/, '').toLowerCase();
  const requestedModule = extractRequestedModuleFromPath(currentPath);

  // Check if a specific module was requested via URL or query string
  if (requestedModule && !canAdminRoleAccessModule(verifiedRole, requestedModule)) {
    return {
      allowed: false,
      redirectTo: expectedPath,
      blockedCrossRole: true,
      attemptedRole: getRoleForDashboardPath(clean),
      deniedModule: requestedModule,
      requestedModule,
      reason: `Access Denied (403): Module "${requestedModule}" is restricted and not permitted for your role (${verifiedRole}). Redirected to ${expectedPath}.`,
    };
  }

  if (clean === '/studio') {
    return {
      allowed: true,
      redirectTo: null,
      blockedCrossRole: false,
      attemptedRole: verifiedRole,
      requestedModule,
    };
  }

  if (clean === '/admin') {
    return {
      allowed: false,
      redirectTo: expectedPath,
      blockedCrossRole: false,
      attemptedRole: null,
      requestedModule,
      reason: `Redirecting ${STUDIO_ROLE_DEFINITIONS[verifiedRole].memberName} to ${expectedPath}`,
    };
  }

  const routeRole = getRoleForDashboardPath(clean);
  if (!routeRole) {
    return {
      allowed: false,
      redirectTo: expectedPath,
      blockedCrossRole: true,
      attemptedRole: null,
      deniedModule: requestedModule,
      requestedModule,
      reason: `Access Denied (403): Unauthorized admin route "${clean}" blocked. Redirected to your authorized dashboard (${expectedPath}).`,
    };
  }

  if (routeRole !== verifiedRole) {
    return {
      allowed: false,
      redirectTo: expectedPath,
      blockedCrossRole: true,
      attemptedRole: routeRole,
      deniedModule: requestedModule,
      requestedModule,
      reason: `Access Denied (403): Your role (${verifiedRole}) is not authorized for ${clean}. Redirected to ${expectedPath}.`,
    };
  }

  return {
    allowed: true,
    redirectTo: null,
    blockedCrossRole: false,
    attemptedRole: routeRole,
    requestedModule,
  };
}

/**
 * Detects self-role escalation or unauthorized role mutation attempts.
 */
export function isSelfRoleEscalationAttempt(params: {
  actorRole: StudioAdminRole | null;
  actorUserId: string;
  targetUserId: string;
  nextRole: StudioAdminRole;
}): boolean {
  const { actorRole, actorUserId, targetUserId, nextRole } = params;
  if (actorRole !== 'super_admin') {
    return true;
  }
  if (actorUserId === targetUserId && nextRole !== 'super_admin') {
    return true;
  }
  return false;
}

/**
 * Generates a unique, human-readable Order Tracking Code (e.g. NTX-2025-4829).
 */
export function generateOrderCode(now = new Date(), randomVal = Math.random()): string {
  const year = now.getUTCFullYear();
  const suffix = Math.floor(1000 + Math.abs(randomVal) * 9000)
    .toString()
    .slice(0, 4);
  return `NTX-${year}-${suffix}`;
}

/**
 * Generates a unique, human-readable Specialist Booking Code (e.g. NTX-BK-2025-6412).
 */
export function generateBookingCode(now = new Date(), randomVal = Math.random()): string {
  const year = now.getUTCFullYear();
  const suffix = Math.floor(1000 + Math.abs(randomVal) * 9000)
    .toString()
    .slice(0, 4);
  return `NTX-BK-${year}-${suffix}`;
}

export const CANONICAL_ORDER_STATUS_STEPS = [
  'Pending',
  'Reviewed',
  'Quoted',
  'Accepted',
  'In Progress',
  'Completed',
  'Rejected',
  'Cancelled',
] as const;

export type CanonicalDisplayOrderStatus = (typeof CANONICAL_ORDER_STATUS_STEPS)[number];

/**
 * Maps legacy or canonical DB order status strings into the 8 explicit Client Portal status labels.
 */
export function normalizeDisplayOrderStatus(
  status?: string | null,
  quotationStatus?: string | null
): CanonicalDisplayOrderStatus {
  const raw = (status || '').trim().toLowerCase();
  if (raw === 'cancelled') return 'Cancelled';
  if (raw === 'rejected') return 'Rejected';
  if (raw === 'completed') return 'Completed';
  if (raw === 'in_progress' || raw === 'in progress' || raw === 'qa_review') return 'In Progress';
  if (raw === 'accepted' || (quotationStatus || '').toLowerCase() === 'accepted') return 'Accepted';
  if (raw === 'quotation_sent' || raw === 'quoted' || (quotationStatus || '').toLowerCase() === 'sent') {
    return 'Quoted';
  }
  if (raw === 'under_review' || raw === 'reviewing' || raw === 'reviewed') return 'Reviewed';
  return 'Pending';
}

export const SIMPLE_PORTAL_STATUS_LABELS = [
  'Pending',
  'Confirmed',
  'In Progress',
  'Review',
  'Completed',
  'Cancelled',
] as const;

export type SimplePortalStatusLabel = (typeof SIMPLE_PORTAL_STATUS_LABELS)[number];

/**
 * Maps order/booking status strings into the 6 friendly Client Portal status labels:
 * Pending, Confirmed, In Progress, Review, Completed, Cancelled.
 */
export function normalizeSimplePortalStatus(
  status?: string | null,
  quotationStatus?: string | null
): SimplePortalStatusLabel {
  const raw = (status || '').trim().toLowerCase();
  const qRaw = (quotationStatus || '').trim().toLowerCase();
  if (raw === 'cancelled' || raw === 'rejected') return 'Cancelled';
  if (raw === 'completed') return 'Completed';
  if (
    raw === 'qa_review' ||
    raw === 'review' ||
    raw === 'under_review' ||
    raw === 'reviewing' ||
    raw === 'reviewed' ||
    raw === 'quotation_sent' ||
    raw === 'quoted' ||
    qRaw === 'sent'
  ) {
    return 'Review';
  }
  if (raw === 'in_progress' || raw === 'in progress') return 'In Progress';
  if (raw === 'accepted' || raw === 'confirmed' || qRaw === 'accepted') return 'Confirmed';
  return 'Pending';
}

/**
 * Default 7-section configuration for the NITROX Technology Home Page:
 * 01 Home -> 02 About -> 03 Projects -> 04 Services -> 05 Our Teams -> 06 Contact -> 07 Footer.
 */
export const BASELINE_HOME_SECTIONS_CONFIG: HomeSectionConfigItem[] = [
  {
    id: 'hero',
    number_label: '01',
    title: 'Home Section',
    subtitle: 'Interactive Hero + Human & 3D Robotic Hand showcase and department explorer.',
    cta_label: 'Start a Project',
    cta_href: '/order',
    order: 1,
    is_published: true,
  },
  {
    id: 'about_agency',
    number_label: '02',
    title: 'About Section',
    subtitle: 'Executive Agency Overview, specialized capabilities, and four department pillars.',
    cta_label: 'About NITROX',
    cta_href: '/about',
    order: 2,
    is_published: true,
  },
  {
    id: 'featured_projects',
    number_label: '03',
    title: 'Project Section',
    subtitle: '3D Coverflow project library and interactive project showcase video carousel.',
    cta_label: 'Browse Projects',
    cta_href: '/projects',
    order: 3,
    is_published: true,
  },
  {
    id: 'our_services',
    number_label: '04',
    title: 'Service Section',
    subtitle: 'Explore all full-stack engineering, creative 3D, AI, and digital business services.',
    cta_label: 'View All Services',
    cta_href: '/services',
    order: 4,
    is_published: true,
  },
  {
    id: 'teams',
    number_label: '05',
    title: 'Our Teams Section',
    subtitle: 'Meet our four specialized department leads in a single unified row.',
    cta_label: 'Meet Our Team',
    cta_href: '/team',
    order: 5,
    is_published: true,
  },
  {
    id: 'contact_section',
    number_label: '06',
    title: 'Contact Section',
    subtitle: 'Direct official contact desk, agency channels, and validated project inquiry form.',
    cta_label: 'Contact Us',
    cta_href: '/contact',
    order: 6,
    is_published: true,
  },
  {
    id: 'footer',
    number_label: '07',
    title: 'Footer',
    subtitle: 'Global agency links, official contact details, legal policies, and copyright.',
    cta_label: 'Contact Us',
    cta_href: '/contact',
    order: 7,
    is_published: true,
  },
];

const HOME_SECTION_LEGACY_ALIAS_MAP: Record<string, string> = {
  hero: 'hero',
  homepage_hero: 'hero',
  about_agency: 'about_agency',
  agency_overview: 'about_agency',
  agency_intro: 'about_agency',
  featured_projects: 'featured_projects',
  project_showcase: 'featured_projects',
  our_services: 'our_services',
  core_services: 'our_services',
  services_overview: 'our_services',
  teams: 'teams',
  agency_team: 'teams',
  team_preview: 'teams',
  team: 'teams',
  contact_section: 'contact_section',
  contact_inquiry: 'contact_section',
  contact_cta: 'contact_section',
  footer: 'footer',
};

const LEGACY_DEFAULT_SECTION_TITLES = new Set([
  'Hero Section',
  'Agency Introduction',
  'Services Overview',
  'Featured Projects',
  'Our Team Preview',
  'Contact / Project CTA',
]);

/**
 * Merges custom Home Page section settings with the 7 canonical sections and sorts by order.
 */
export function resolveHomeSectionsConfig(
  custom?: HomeSectionConfigItem[] | null
): HomeSectionConfigItem[] {
  if (!Array.isArray(custom) || custom.length === 0) {
    return BASELINE_HOME_SECTIONS_CONFIG.map((item) => ({ ...item }));
  }

  const byId = new Map<string, HomeSectionConfigItem>();
  for (const item of custom) {
    if (item && typeof item.id === 'string') {
      const canonicalId = HOME_SECTION_LEGACY_ALIAS_MAP[item.id] || item.id;
      const existing = byId.get(canonicalId);
      // Prefer exact canonical ID match over legacy alias if both are present
      if (!existing || item.id === canonicalId) {
        byId.set(canonicalId, item);
      }
    }
  }

  const merged = BASELINE_HOME_SECTIONS_CONFIG.map((base) => {
    const match = byId.get(base.id);
    if (!match) return { ...base };
    const cleanMatchTitle = typeof match.title === 'string' ? match.title.trim() : '';
    const useBaseTitle =
      !cleanMatchTitle ||
      (match.id !== base.id && LEGACY_DEFAULT_SECTION_TITLES.has(cleanMatchTitle));
    return {
      ...base,
      ...match,
      id: base.id,
      title: useBaseTitle ? base.title : cleanMatchTitle,
      subtitle: typeof match.subtitle === 'string' ? match.subtitle : base.subtitle,
      order: typeof match.order === 'number' && Number.isFinite(match.order) ? match.order : base.order,
      is_published: match.is_published !== false,
    };
  });

  return merged
    .sort((a, b) => a.order - b.order)
    .map((item, idx) => ({
      ...item,
      order: idx + 1,
      number_label: String(idx + 1).padStart(2, '0'),
    }));
}

export const BASELINE_ROBOT_SUPPORT_CONFIG: RobotSupportConfig = {
  is_enabled: true,
  assistant_name: 'NITROX Robot Assistant',
  assistant_tagline: 'Interactive Agency Guide & Support',
  welcome_message:
    'Your interactive guide to NITROX Technology services, ordering, specialist booking, project deliverables, and direct support.',
  mascot_video_url: '',
  greeting_title: 'NITROX Agency Help & Support Center',
  greeting_subtitle:
    'Your interactive guide to NITROX Technology services, ordering, specialist booking, project deliverables, and direct support.',
  emergency_notice:
    'Need urgent deployment or security assistance? Reach NITROX Technology directly on WhatsApp (+8801866075871) or Official Email (nitroxtechnologybd@gmail.com).',
  whatsapp_number: '+8801866075871',
  support_email: 'nitroxtechnologybd@gmail.com',
  knowledge_items: [
    {
      id: 'rk-1',
      category: 'Navigation',
      question: 'How do I navigate and use the NITROX Technology website?',
      answer:
        'Use the top navigation bar to explore Home, About Agency, Services (5 categories), Projects (with 3D Coverflow & live demos), Our Team (4 departments), Tools & Tech, and Contact. Click "Order / Book" to start a project or schedule a consultation, and "Client Portal" to track your orders and bookings.',
      action_label: 'Explore Services Catalog',
      action_href: '/services',
      display_order: 1,
      is_published: true,
    },
    {
      id: 'rk-2',
      category: 'Services',
      question: 'What services does NITROX Technology offer across its 5 categories?',
      answer:
        'We deliver across 5 agency categories: (A) Development (Websites, Frontend, Backend, Full-Stack, Web Apps, APIs, Databases, Software), (B) Design & Creative (UI/UX, Graphic Design, Branding, Social Media, 3D Modeling & 3D Design), (C) AI & Technology (AI/ML, Computer Vision, Automation, Consulting), (D) Digital Business (SEO, Digital Marketing, Content Production), and (E) Engineering (Robotics, Prototyping, Engineering Projects).',
      action_label: 'Browse All 5 Categories',
      action_href: '/services',
      display_order: 2,
      is_published: true,
    },
    {
      id: 'rk-3',
      category: 'Ordering',
      question: 'How does Option A: Order a Service work?',
      answer:
        'On the Order & Book page (/order), choose Option A (Order a Service): (1) Choose your service, (2) Describe your project, (3) Optionally select your preferred specialist, (4) Upload reference files, (5) Enter your budget, (6) Enter your preferred deadline, (7) Provide contact details, and (8) Review & submit to receive a tracking code.',
      action_label: 'Order a Service Now',
      action_href: '/order?mode=order',
      display_order: 3,
      is_published: true,
    },
    {
      id: 'rk-4',
      category: 'Booking',
      question: 'How does Option B: Book a Specialist work?',
      answer:
        'On the Order & Book page (/order?mode=book), switch to Option B (Book a Specialist): (1) Select one of our 4 department heads (Mr. Madhu Sudhuon Barman, Mr. Jibon Barman, Mr. Rocky Chondor Dash, or MD Bayazid Bostame), (2) Review their real profile and skills, (3) Choose your consultation type, (4) Select an available date and time, (5) Enter meeting details, and (6) Submit your booking request.',
      action_label: 'Book a Specialist',
      action_href: '/order?mode=book',
      display_order: 4,
      is_published: true,
    },
    {
      id: 'rk-5',
      category: 'Projects',
      question: 'How do I explore the Project Showcase and download project packages?',
      answer:
        'Visit Projects (/projects) or interact with the 3D Coverflow Carousel on the Home Page. Click any project to inspect its multi-image gallery, video preview, technologies, assigned specialist, and downloadable ZIP, APK, Source Code, or Design File packages.',
      action_label: 'Open Project Library',
      action_href: '/projects',
      display_order: 5,
      is_published: true,
    },
    {
      id: 'rk-6',
      category: 'Portal',
      question: 'How do I check my Order Status, Quotations, Bookings, and File Deliveries?',
      answer:
        'Open the Client Portal (/portal) and sign in with your Email & Password or Google account. You can track all 8 order statuses (Pending, Reviewed, Quoted, Accepted, In Progress, Completed, Rejected, Cancelled), view your Specialist Bookings, message admins securely, and download completed deliverables.',
      action_label: 'Go to Client Portal',
      action_href: '/portal',
      display_order: 6,
      is_published: true,
    },
  ],
  support_videos: [],
};

const TEAM_HONORIFIC_TOKENS = new Set([
  'mr',
  'mrs',
  'ms',
  'dr',
  'md',
  'eng',
  'engr',
  'jm',
]);

/**
 * Extracts normalized lowercase name tokens while stripping honorific prefixes
 * ("Mr.", "Md.", "Dr.", etc.) so slugs and matching never collide on "mr".
 */
export function extractCanonicalTeamTokens(fullName?: string | null): string[] {
  if (!fullName || typeof fullName !== 'string') return [];
  return fullName
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !TEAM_HONORIFIC_TOKENS.has(t));
}

export function isLivePersistedTeamMember(
  member: Pick<TeamMember, 'id' | 'created_at' | 'updated_at'>
): boolean {
  const id = String(member.id || '');
  if (!id || id.startsWith('team-') || id.startsWith('legacy-')) return false;
  return (
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) ||
    Boolean(member.created_at || member.updated_at)
  );
}

/**
 * Normalizes a Supabase `public.team_members` row into our strict TeamMember type.
 */
export function normalizeTeamMemberRow(
  row: Record<string, unknown>,
  idx = 0
): TeamMember {
  const rawSocials =
    row.social_links && typeof row.social_links === 'object' && !Array.isArray(row.social_links)
      ? (row.social_links as Record<string, unknown>)
      : {};

  const socialLinks: TeamMember['social_links'] = {
    github:
      typeof rawSocials.github === 'string' && rawSocials.github.trim()
        ? rawSocials.github.trim()
        : typeof row.github_url === 'string' && row.github_url.trim()
        ? row.github_url.trim()
        : undefined,
    linkedin:
      typeof rawSocials.linkedin === 'string' && rawSocials.linkedin.trim()
        ? rawSocials.linkedin.trim()
        : typeof row.linkedin_url === 'string' && row.linkedin_url.trim()
        ? row.linkedin_url.trim()
        : undefined,
    x:
      typeof rawSocials.x === 'string' && rawSocials.x.trim()
        ? rawSocials.x.trim()
        : undefined,
    facebook:
      typeof rawSocials.facebook === 'string' && rawSocials.facebook.trim()
        ? rawSocials.facebook.trim()
        : undefined,
    instagram:
      typeof rawSocials.instagram === 'string' && rawSocials.instagram.trim()
        ? rawSocials.instagram.trim()
        : undefined,
    youtube:
      typeof rawSocials.youtube === 'string' && rawSocials.youtube.trim()
        ? rawSocials.youtube.trim()
        : undefined,
    behance:
      typeof rawSocials.behance === 'string' && rawSocials.behance.trim()
        ? rawSocials.behance.trim()
        : undefined,
    dribbble:
      typeof rawSocials.dribbble === 'string' && rawSocials.dribbble.trim()
        ? rawSocials.dribbble.trim()
        : undefined,
    portfolio:
      typeof rawSocials.portfolio === 'string' && rawSocials.portfolio.trim()
        ? rawSocials.portfolio.trim()
        : undefined,
    website:
      typeof rawSocials.website === 'string' && rawSocials.website.trim()
        ? rawSocials.website.trim()
        : undefined,
    email:
      typeof rawSocials.email === 'string' && rawSocials.email.trim()
        ? rawSocials.email.trim()
        : undefined,
  };

  const skills = Array.isArray(row.skills)
    ? row.skills.map((s) => String(s).trim()).filter(Boolean)
    : [];

  const tools = Array.isArray(row.tools)
    ? row.tools.map((t) => String(t).trim()).filter(Boolean)
    : [];

  const projectSlugs = Array.isArray(row.project_slugs)
    ? row.project_slugs.map((p) => String(p).trim()).filter(Boolean)
    : [];

  const fullName = String(row.name || row.full_name || '').trim() || 'Team Member';

  const rawAdjust =
    row.avatar_adjust && typeof row.avatar_adjust === 'object'
      ? (row.avatar_adjust as Record<string, unknown>)
      : rawSocials._avatar_adjust && typeof rawSocials._avatar_adjust === 'object'
      ? (rawSocials._avatar_adjust as Record<string, unknown>)
      : null;

  const parsedFit = rawAdjust?.fit;
  const avatarAdjust = rawAdjust
    ? {
        zoom:
          typeof rawAdjust.zoom === 'number' && Number.isFinite(rawAdjust.zoom)
            ? Math.min(2, Math.max(0.5, rawAdjust.zoom))
            : 1,
        offset_x:
          typeof rawAdjust.offset_x === 'number' && Number.isFinite(rawAdjust.offset_x)
            ? Math.min(50, Math.max(-50, rawAdjust.offset_x))
            : 0,
        offset_y:
          typeof rawAdjust.offset_y === 'number' && Number.isFinite(rawAdjust.offset_y)
            ? Math.min(50, Math.max(-50, rawAdjust.offset_y))
            : 0,
        fit: (parsedFit === 'contain' ||
        parsedFit === 'cover' ||
        parsedFit === 'circle' ||
        parsedFit === 'auto'
          ? parsedFit
          : 'auto') as 'auto' | 'contain' | 'cover' | 'circle',
      }
    : null;

  if (avatarAdjust) {
    socialLinks._avatar_adjust = avatarAdjust;
  }

  const rawSpotlight =
    row.spotlight_meta && typeof row.spotlight_meta === 'object'
      ? (row.spotlight_meta as Record<string, unknown>)
      : rawSocials._spotlight && typeof rawSocials._spotlight === 'object'
      ? (rawSocials._spotlight as Record<string, unknown>)
      : null;

  const spotlightMeta: TeamMember['spotlight_meta'] = rawSpotlight
    ? {
        enabled: rawSpotlight.enabled !== false,
        greeting_text:
          typeof rawSpotlight.greeting_text === 'string'
            ? rawSpotlight.greeting_text
            : undefined,
        highlighted_name:
          typeof rawSpotlight.highlighted_name === 'string'
            ? rawSpotlight.highlighted_name
            : undefined,
        role_headline:
          typeof rawSpotlight.role_headline === 'string'
            ? rawSpotlight.role_headline
            : undefined,
        quote:
          typeof rawSpotlight.quote === 'string' ? rawSpotlight.quote : undefined,
        stat_value:
          typeof rawSpotlight.stat_value === 'string'
            ? rawSpotlight.stat_value
            : undefined,
        stat_label:
          typeof rawSpotlight.stat_label === 'string'
            ? rawSpotlight.stat_label
            : undefined,
        experience_title:
          typeof rawSpotlight.experience_title === 'string'
            ? rawSpotlight.experience_title
            : undefined,
        experience_subtitle:
          typeof rawSpotlight.experience_subtitle === 'string'
            ? rawSpotlight.experience_subtitle
            : undefined,
        star_rating:
          typeof rawSpotlight.star_rating === 'number' &&
          Number.isFinite(rawSpotlight.star_rating)
            ? Math.min(5, Math.max(1, Math.round(rawSpotlight.star_rating)))
            : undefined,
        portfolio_url:
          typeof rawSpotlight.portfolio_url === 'string'
            ? rawSpotlight.portfolio_url
            : undefined,
        hire_url:
          typeof rawSpotlight.hire_url === 'string'
            ? rawSpotlight.hire_url
            : undefined,
      }
    : null;

  if (spotlightMeta) {
    socialLinks._spotlight = spotlightMeta;
  }

  const unpacked = unpackMemberExtendedProfile(row);
  if (rawSocials._profile && typeof rawSocials._profile === 'object') {
    socialLinks._profile = rawSocials._profile as Record<string, unknown>;
  }

  return {
    id: String(row.id || `team-${idx + 1}`),
    specialist_slug:
      unpacked.specialist_slug ||
      extractCanonicalTeamTokens(fullName)[0] ||
      fullName.toLowerCase().split(/\s+/)[0],
    full_name: fullName,
    role_title: String(row.position || row.role_title || '').trim() || 'Department Lead',
    department: String(row.department || 'NITROX Technology').trim(),
    bio:
      typeof row.biography === 'string' && row.biography.trim()
        ? row.biography
        : typeof row.bio === 'string' && row.bio.trim()
        ? row.bio
        : null,
    short_intro: unpacked.short_intro || null,
    full_bio: unpacked.full_bio || null,
    member_status: unpacked.member_status || null,
    professional_focus: unpacked.professional_focus || [],
    responsibilities: unpacked.responsibilities || [],
    areas_of_interest: unpacked.areas_of_interest || [],
    section_visibility: unpacked.section_visibility,
    show_public_email: Boolean(unpacked.show_public_email),
    avatar_url:
      typeof row.profile_image === 'string' && row.profile_image.trim()
        ? row.profile_image.trim()
        : typeof row.avatar_url === 'string' && row.avatar_url.trim()
        ? row.avatar_url.trim()
        : null,
    avatar_adjust: avatarAdjust,
    spotlight_meta: spotlightMeta,
    intro_video_url:
      typeof row.intro_video_url === 'string' && row.intro_video_url.trim()
        ? row.intro_video_url.trim()
        : null,
    skills,
    tools,
    experience_summary:
      typeof row.experience_summary === 'string' ? row.experience_summary : null,
    project_slugs: projectSlugs,
    skill_items: unpacked.skill_items || [],
    project_associations: unpacked.project_associations || [],
    experiences: unpacked.experiences || [],
    education_entries: unpacked.education_entries || [],
    social_link_items: unpacked.social_link_items || [],
    admin_role_key:
      typeof row.admin_role_key === 'string' ? row.admin_role_key : null,
    authorized_email:
      typeof row.authorized_email === 'string'
        ? row.authorized_email
        : typeof row.email === 'string'
        ? row.email
        : null,
    email:
      typeof row.email === 'string'
        ? row.email
        : typeof row.authorized_email === 'string'
        ? row.authorized_email
        : null,
    portfolio_url:
      unpacked.portfolio_url ||
      socialLinks.portfolio ||
      socialLinks.website ||
      (typeof row.portfolio_url === 'string' && row.portfolio_url.trim()
        ? row.portfolio_url.trim()
        : null),
    public_contact_email:
      unpacked.public_contact_email ||
      (typeof row.public_contact_email === 'string' && row.public_contact_email.trim()
        ? row.public_contact_email.trim()
        : null) ||
      (unpacked.show_public_email && typeof socialLinks.email === 'string'
        ? socialLinks.email.replace(/^mailto:/i, '').trim() || null
        : null),
    public_phone:
      unpacked.public_phone ||
      (typeof row.public_phone === 'string' && row.public_phone.trim()
        ? row.public_phone.trim()
        : null) ||
      (typeof socialLinks.phone === 'string' && socialLinks.phone.trim()
        ? socialLinks.phone.trim()
        : null),
    public_whatsapp:
      unpacked.public_whatsapp ||
      (typeof row.public_whatsapp === 'string' && row.public_whatsapp.trim()
        ? row.public_whatsapp.trim()
        : null) ||
      (typeof socialLinks.whatsapp === 'string' && socialLinks.whatsapp.trim()
        ? socialLinks.whatsapp.trim()
        : null),
    linkedin_url: socialLinks.linkedin || null,
    github_url: socialLinks.github || null,
    social_links: socialLinks,
    display_order: typeof row.display_order === 'number' ? row.display_order : idx + 1,
    is_published: row.is_published !== false,
    created_at: typeof row.created_at === 'string' ? row.created_at : undefined,
    updated_at: typeof row.updated_at === 'string' ? row.updated_at : undefined,
  };
}

/**
 * Ensures the header navigation list always contains all required agency links
 * (including Solutions, Our Team, Tools & Tech, Reviews), while respecting CMS ordering.
 */
export function resolveAgencyNavigation(items: NavigationItem[]): NavigationItem[] {
  const published = items
    .filter((item) => item.is_published)
    .sort((a, b) => a.display_order - b.display_order);

  if (published.length === 0) {
    return REQUIRED_AGENCY_NAV_ORDER.map((entry, idx) => ({
      id: `nav-agency-${idx + 1}`,
      label: entry.label,
      href: entry.href,
      location: 'both',
      display_order: idx + 1,
      is_published: true,
      is_external: false,
      created_at: new Date().toISOString(),
    }));
  }

  const byHref = new Map<string, NavigationItem>();
  for (const item of published) {
    byHref.set(item.href, item);
  }

  return REQUIRED_AGENCY_NAV_ORDER.map((req, idx) => {
    const existing = byHref.get(req.href);
    return {
      id: existing?.id || `nav-agency-${idx + 1}`,
      label: req.label,
      href: req.href,
      location: existing?.location || 'both',
      display_order: idx + 1,
      is_published: true,
      is_external: false,
      created_at: existing?.created_at || new Date().toISOString(),
    };
  });
}

/**
 * Matches a live TeamMember record by ID, admin role key, specialist slug, or honorific-safe name tokens.
 */
export function findMatchingTeamMember(
  members: TeamMember[],
  criteria: {
    memberId?: string | null;
    roleKey?: string | null;
    leadName?: string | null;
    specialistSlug?: string | null;
  }
): TeamMember | undefined {
  if (!Array.isArray(members) || members.length === 0) return undefined;
  const { memberId, roleKey, leadName, specialistSlug } = criteria;

  if (memberId) {
    const byId = members.find((m) => m.id === memberId);
    if (byId) return byId;
  }
  if (roleKey) {
    const byRole = members.find((m) => m.admin_role_key === roleKey);
    if (byRole) return byRole;
  }

  const targetTokens = new Set<string>([
    ...extractCanonicalTeamTokens(leadName),
    ...(specialistSlug ? extractCanonicalTeamTokens(specialistSlug) : []),
  ]);

  if (leadName) {
    const lowerLead = leadName.trim().toLowerCase();
    const exactName = members.find((m) => m.full_name.trim().toLowerCase() === lowerLead);
    if (exactName) return exactName;
  }

  if (targetTokens.size > 0) {
    const bySlugOrToken = members.find((m) => {
      const mSlug = (m.specialist_slug || '').trim().toLowerCase();
      if (mSlug && targetTokens.has(mSlug)) return true;
      const mTokens = extractCanonicalTeamTokens(m.full_name);
      return mTokens.some((tok) => targetTokens.has(tok));
    });
    if (bySlugOrToken) return bySlugOrToken;
  }

  return undefined;
}

const UNTOUCHED_TEAM_BASELINE_CREATED_AT = '2026-01-15T00:00:00.000Z';

function isUntouchedBaselineTeamSlotMedia(item: WebsiteSectionMedia): boolean {
  return (
    item.id.startsWith('wsm-team-') &&
    (item.media_url || '').startsWith('/assets/aistudio/') &&
    item.created_at === UNTOUCHED_TEAM_BASELINE_CREATED_AT &&
    item.updated_at === UNTOUCHED_TEAM_BASELINE_CREATED_AT
  );
}

/**
 * Resolves the authoritative avatar URL for a TeamMember across Cards, Modals, and Robot Showcase:
 * - Never lets untouched static baseline `wsm-team-*` entries overwrite a live `team_members.avatar_url`
 *   (or resurrect a deleted `avatar_url: null` on a live DB row).
 * - If a custom non-baseline `website_section_media` `teams/member_*` record exists, picks whichever
 *   of `member` vs `slotMatch` was updated more recently (defaulting to `member.avatar_url`).
 */
export function resolveTeamMemberAvatarUrl(
  member: Pick<
    TeamMember,
    'id' | 'full_name' | 'specialist_slug' | 'admin_role_key' | 'avatar_url' | 'updated_at'
  >,
  sectionMedia?: WebsiteSectionMedia[] | null
): string | null {
  const rawAvatar = sanitizeImageSrc(member.avatar_url);
  const memberAvatar =
    rawAvatar && !rawAvatar.startsWith('/assets/aistudio/') ? rawAvatar : null;
  const memberTokens = extractCanonicalTeamTokens(member.full_name);
  const memberSlug = (member.specialist_slug || '').trim().toLowerCase();

  const publishedSlots = (sectionMedia || []).filter(
    (m) =>
      m.section_key === 'teams' &&
      m.is_published !== false &&
      m.is_deleted !== true &&
      Boolean((m.media_url || '').trim()) &&
      !(m.media_url || '').startsWith('/assets/aistudio/') &&
      (m.slot_key || '').toLowerCase().startsWith('member_')
  );

  const slotMatch = publishedSlots.find((m) => {
    const keyName = (m.slot_key || '').toLowerCase().replace(/^member_/, '').trim();
    if (!keyName) return false;
    if (memberSlug && (keyName === memberSlug || memberSlug.includes(keyName))) return true;
    return memberTokens.some((tok) => tok === keyName || keyName.includes(tok));
  });

  if (slotMatch && !isUntouchedBaselineTeamSlotMedia(slotMatch)) {
    const slotAvatar = sanitizeImageSrc(slotMatch.media_url);
    if (slotAvatar) {
      const slotTs = Date.parse(slotMatch.updated_at || slotMatch.created_at || '');
      const memberTs = Date.parse(member.updated_at || '');
      if (
        !memberAvatar ||
        (Number.isFinite(slotTs) && (!Number.isFinite(memberTs) || slotTs > memberTs))
      ) {
        // Respect explicit deletion if live member row was updated strictly after the slot
        if (!memberAvatar && Number.isFinite(memberTs) && Number.isFinite(slotTs) && memberTs >= slotTs) {
          return null;
        }
        return slotAvatar;
      }
    }
  }

  return memberAvatar;
}

/**
 * Resolves the agency Team roster for public display.
 * When live Supabase is configured (or allowBaselineFallback === false), Supabase is the single source of truth
 * and empty/partial DB rosters NEVER silently resurrect BASELINE_TEAM_MEMBERS.
 */
export function resolvePublicTeamDisplay(
  members: TeamMember[],
  options?: { allowBaselineFallback?: boolean }
): {
  publishedMembers: TeamMember[];
  showPendingSecondSlot: boolean;
} {
  const allowBaselineFallback = options?.allowBaselineFallback ?? !isSupabaseConfigured;
  const published = members
    .filter((m) => m.is_published)
    .sort((a, b) => a.display_order - b.display_order);

  if (!allowBaselineFallback) {
    return {
      publishedMembers: published,
      showPendingSecondSlot: false,
    };
  }

  if (published.length === 0) {
    return {
      publishedMembers: BASELINE_TEAM_MEMBERS,
      showPendingSecondSlot: false,
    };
  }

  const upgradeCanonicalMember = (m: TeamMember, baseMatch?: TeamMember): TeamMember => {
    if (!baseMatch) return m;
    const isLiveRow = isLivePersistedTeamMember(m);
    const shortNames = [
      'madhu',
      'jibon',
      'rocky',
      'bayazid',
      'jm madhu sudhuon burman',
    ];
    const isShortOrLegacyName = shortNames.includes(m.full_name.trim().toLowerCase());
    const hasLegacyBrokenImage = Boolean(
      m.avatar_url &&
        (m.avatar_url.includes('25449') ||
          m.avatar_url.includes('25451') ||
          m.avatar_url.includes('25472') ||
          m.avatar_url.includes('1796580222474_25139'))
    );
    const resolvedAvatar =
      m.avatar_url && !hasLegacyBrokenImage
        ? m.avatar_url
        : isLiveRow && !hasLegacyBrokenImage
        ? null
        : baseMatch.avatar_url;

    const isStaleDefaultDepartment =
      baseMatch.specialist_slug !== 'madhu' &&
      (!m.department ||
        m.department.trim() === 'Programming & SEO' ||
        m.department.trim() === 'NITROX Technology');

    return {
      ...baseMatch,
      ...m,
      full_name: isShortOrLegacyName ? baseMatch.full_name : m.full_name,
      role_title: isShortOrLegacyName ? baseMatch.role_title : m.role_title || baseMatch.role_title,
      department:
        isShortOrLegacyName || isStaleDefaultDepartment
          ? baseMatch.department
          : m.department || baseMatch.department,
      avatar_url: resolvedAvatar,
      avatar_adjust: m.avatar_adjust || m.social_links?._avatar_adjust || baseMatch.avatar_adjust || null,
      bio: m.bio && m.bio.trim() ? m.bio : baseMatch.bio,
      authorized_email:
        m.authorized_email && !m.authorized_email.endsWith('@nitrox.tech')
          ? m.authorized_email
          : baseMatch.authorized_email,
      email:
        m.email && !m.email.endsWith('@nitrox.tech')
          ? m.email
          : m.authorized_email && !m.authorized_email.endsWith('@nitrox.tech')
          ? m.authorized_email
          : baseMatch.email || baseMatch.authorized_email,
      skills:
        isShortOrLegacyName || !m.skills || m.skills.length < baseMatch.skills.length
          ? baseMatch.skills
          : m.skills,
      tools: m.tools && m.tools.length > 0 ? m.tools : baseMatch.tools || [],
      project_slugs:
        m.project_slugs && m.project_slugs.length > 0
          ? m.project_slugs
          : baseMatch.project_slugs || [],
      experience_summary:
        m.experience_summary || baseMatch.experience_summary || null,
      display_order:
        typeof m.display_order === 'number' && m.display_order > 0
          ? m.display_order
          : baseMatch.display_order,
    };
  };

  const matchCanonicalBaseline = (m: TeamMember): TeamMember | undefined => {
    const tokens = extractCanonicalTeamTokens(m.full_name);
    const lower = m.full_name.trim().toLowerCase();
    const emailLower = (m.authorized_email || m.email || '').trim().toLowerCase();

    // Exact match by canonical name, slug, canonical token, or official director email
    const identityMatch = BASELINE_TEAM_MEMBERS.find(
      (b) =>
        b.full_name.toLowerCase() === lower ||
        (b.specialist_slug &&
          (m.specialist_slug === b.specialist_slug ||
            tokens.includes(b.specialist_slug))) ||
        (emailLower &&
          b.authorized_email &&
          emailLower === b.authorized_email.toLowerCase())
    );
    if (identityMatch) return identityMatch;

    // Only fall back to admin_role_key when no other published record already holds that director's identity
    if (m.admin_role_key) {
      const roleCandidate = BASELINE_TEAM_MEMBERS.find(
        (b) => b.admin_role_key === m.admin_role_key
      );
      if (roleCandidate) {
        const anotherRowMatchesDirector = published.some((other) => {
          if (other.id === m.id) return false;
          const otherTokens = extractCanonicalTeamTokens(other.full_name);
          const otherLower = other.full_name.trim().toLowerCase();
          return (
            otherLower === roleCandidate.full_name.toLowerCase() ||
            (roleCandidate.specialist_slug &&
              (other.specialist_slug === roleCandidate.specialist_slug ||
                otherTokens.includes(roleCandidate.specialist_slug)))
          );
        });
        if (!anotherRowMatchesDirector) {
          return roleCandidate;
        }
      }
    }

    return undefined;
  };

  const hasFourDepartments = published.length >= 4;
  if (hasFourDepartments) {
    const enriched = published.map((m) => upgradeCanonicalMember(m, matchCanonicalBaseline(m)));
    return {
      publishedMembers: enriched.sort((a, b) => a.display_order - b.display_order),
      showPendingSecondSlot: false,
    };
  }

  const merged: TeamMember[] = [...BASELINE_TEAM_MEMBERS];
  for (const dbMember of published) {
    const lowerName = dbMember.full_name.toLowerCase();
    const dbTokens = extractCanonicalTeamTokens(dbMember.full_name);
    const matchIdx = merged.findIndex(
      (b) =>
        (b.admin_role_key && dbMember.admin_role_key === b.admin_role_key) ||
        lowerName === b.full_name.toLowerCase() ||
        (b.specialist_slug &&
          (dbMember.specialist_slug === b.specialist_slug ||
            dbTokens.includes(b.specialist_slug)))
    );
    if (matchIdx >= 0) {
      if (lowerName.includes('madhu') && lowerName.includes('burman') && published.length === 1) {
        continue;
      }
      merged[matchIdx] = upgradeCanonicalMember(dbMember, merged[matchIdx]);
    } else {
      merged.push(dbMember);
    }
  }

  return {
    publishedMembers: merged.sort((a, b) => a.display_order - b.display_order),
    showPendingSecondSlot: false,
  };
}

/**
 * Resolves the active published CTA block for a given placement (e.g. 'home').
 */
export function resolveActiveCtaBlock(
  blocks: CtaBlock[] | undefined,
  placement: CtaBlock['placement'] = 'home'
): CtaBlock | null {
  const source = blocks && blocks.length > 0 ? blocks : BASELINE_CTA_BLOCKS;
  const published = source
    .filter((b) => b.is_published)
    .sort((a, b) => a.display_order - b.display_order);

  const exact = published.find((b) => b.placement === placement);
  if (exact) return exact;
  return published.find((b) => b.placement === 'global') || published[0] || null;
}

/**
 * Computes clamped 3D tilt rotation angles (in degrees) from pointer offset ratios [-0.5, 0.5].
 */
export function computeCardTiltAngles(
  normX: number,
  normY: number,
  maxDeg = 4.5
): { rotateX: number; rotateY: number } {
  const cx = Math.max(-0.5, Math.min(0.5, Number.isFinite(normX) ? normX : 0));
  const cy = Math.max(-0.5, Math.min(0.5, Number.isFinite(normY) ? normY : 0));
  return {
    rotateX: Number((-cy * 2 * maxDeg).toFixed(2)),
    rotateY: Number((cx * 2 * maxDeg).toFixed(2)),
  };
}

/**
 * Resolves Framer Motion page transition variants based on CMS AnimationSettings & reduced motion.
 */
export function getPageTransitionMotion(
  settings: AnimationSettings | undefined,
  reducedMotion: boolean
): {
  initial: Record<string, number>;
  animate: Record<string, number>;
  exit: Record<string, number>;
  duration: number;
} {
  const cfg = { ...BASELINE_ANIMATION_SETTINGS, ...(settings || {}) };
  if (reducedMotion || !cfg.page_transitions_enabled) {
    return {
      initial: { opacity: 1, y: 0, scale: 1 },
      animate: { opacity: 1, y: 0, scale: 1 },
      exit: { opacity: 1, y: 0, scale: 1 },
      duration: 0,
    };
  }

  const duration = Math.max(0.14, Math.min(0.45, (cfg.transition_duration_ms || 260) / 1000));

  if (cfg.page_transition_style === 'scale-fade') {
    return {
      initial: { opacity: 0, y: 6, scale: 0.99 },
      animate: { opacity: 1, y: 0, scale: 1 },
      exit: { opacity: 0, y: -4, scale: 0.995 },
      duration,
    };
  }

  if (cfg.page_transition_style === 'minimal') {
    return {
      initial: { opacity: 0, y: 0, scale: 1 },
      animate: { opacity: 1, y: 0, scale: 1 },
      exit: { opacity: 0, y: 0, scale: 1 },
      duration: Math.min(duration, 0.2),
    };
  }

  return {
    initial: { opacity: 0, y: 8, scale: 0.996 },
    animate: { opacity: 1, y: 0, scale: 1 },
    exit: { opacity: 0, y: -6, scale: 0.998 },
    duration,
  };
}
