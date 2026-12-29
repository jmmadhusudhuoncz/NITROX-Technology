import type {
  SkillCategory,
  Skill,
  SkillLearningStatus,
  DevelopmentSection,
  DemoProject,
  Project,
  CaseStudy,
  Service,
  AgencySolution,
  Department,
  FaqItem,
  OrbitStackSettings,
  Certificate,
  ExperienceMilestone,
  Achievement,
  CarouselSettings,
  ContactChannel,
  ThemeSettings,
  ContactFormSettings,
  DevelopmentStep,
} from '../types/database';
const nitroxCover = '';
const vyroCover = '';
const formulaxCover = '';
const roboticsCover = '';
const czCityCover = '';
const founderPortrait = '';

export {
  nitroxCover,
  vyroCover,
  formulaxCover,
  roboticsCover,
  czCityCover,
  founderPortrait,
};

export const BASELINE_CONTACT_CHANNELS: ContactChannel[] = [
  {
    id: 'ch-whatsapp',
    platform: 'whatsapp',
    label: 'WhatsApp Direct',
    value: '+8801866075871',
    url: 'https://wa.me/8801866075871',
    username: '+8801866075871',
    icon_key: 'whatsapp',
    channel_type: 'direct',
    display_order: 1,
    is_enabled: true,
  },
  {
    id: 'ch-email',
    platform: 'email',
    label: 'Agency Email',
    value: 'nitroxtechnologybd@gmail.com',
    url: 'mailto:nitroxtechnologybd@gmail.com',
    username: 'nitroxtechnologybd@gmail.com',
    icon_key: 'email',
    channel_type: 'direct',
    display_order: 2,
    is_enabled: true,
  },
  {
    id: 'ch-facebook',
    platform: 'facebook',
    label: 'Facebook',
    value: 'NITROX Technology Official',
    url: 'https://www.facebook.com/share/1J5C83bF3j/',
    username: 'Official Page',
    icon_key: 'facebook',
    channel_type: 'social',
    display_order: 3,
    is_enabled: true,
  },
  {
    id: 'ch-github',
    platform: 'github',
    label: 'GitHub',
    value: 'NITROX Engineering',
    url: 'https://github.com/jmmadhusudhuoncz',
    username: 'jmmadhusudhuoncz',
    icon_key: 'github',
    channel_type: 'social',
    display_order: 4,
    is_enabled: true,
  },
  {
    id: 'ch-x',
    platform: 'x',
    label: 'X',
    value: '@jmmadhusudhuonc',
    url: 'https://x.com/jmmadhusudhuonc',
    username: '@jmmadhusudhuonc',
    icon_key: 'x',
    channel_type: 'social',
    display_order: 5,
    is_enabled: true,
  },
];

export const BASELINE_THEME_SETTINGS: ThemeSettings = {
  accent_color: '#164BFF',
  accent_bright: '#B7FF00',
  light_surface: '#FFFFFF',
  dark_surface: '#050814',
  display_font: 'Space Grotesk',
  body_font: 'Inter',
  enable_animations: true,
  respect_reduced_motion: true,
};

export const BASELINE_CONTACT_FORM_SETTINGS: ContactFormSettings = {
  enabled: true,
  heading: "LET'S ENGINEER YOUR NEXT DIGITAL PRODUCT.",
  subheadline:
    'Share your project requirements, timeline, and business objectives. Every inquiry is stored securely in the NITROX Technology Supabase platform and routed to our specialized agency departments.',
  submit_label: 'Submit Agency Inquiry',
  require_privacy_consent: true,
  budget_options: [
    'Under $500 / BDT 50,000',
    '$500 – $1,500',
    '$1,500 – $5,000',
    '$5,000 – $15,000',
    'Custom Enterprise / Ongoing Retainer',
  ],
  timeline_options: [
    'Urgent (1 – 2 Weeks)',
    'Standard (3 – 6 Weeks)',
    'Full Platform (2 – 3 Months)',
    'Flexible / Long-Term Partnership',
  ],
  success_message:
    'Thank you! Your inquiry has been securely recorded in the NITROX Technology system. Our department leads will review your brief and respond shortly.',
};

export const BASELINE_DEVELOPMENT_STEPS: DevelopmentStep[] = [
  {
    id: 'step-1',
    step_number: '01',
    title: 'Discover',
    tag: 'DISCOVERY & SCOPE',
    icon: 'Compass',
    summary:
      'Understanding business goals, target users, functional requirements, and technical constraints across our four agency departments.',
    deliverables: [
      'Project Brief & Scope Matrix',
      'User Persona & Journey Map',
      'Technical & Creative Feasibility Review',
    ],
    display_order: 1,
    is_published: true,
  },
  {
    id: 'step-2',
    step_number: '02',
    title: 'Plan',
    tag: 'ARCHITECTURE & SCHEMA',
    icon: 'FileText',
    summary:
      'Designing the relational PostgreSQL database schema, storage buckets, API boundaries, SEO architecture, and milestone roadmap.',
    deliverables: [
      'Normalized PostgreSQL Schema',
      'Row-Level Security (RLS) Blueprint',
      'Sprint & Milestone Delivery Plan',
    ],
    display_order: 2,
    is_published: true,
  },
  {
    id: 'step-3',
    step_number: '03',
    title: 'Design',
    tag: 'UI/UX, 3D & BRANDING',
    icon: 'Palette',
    summary:
      'Crafting high-contrast editorial & dark-glass user interfaces, brand graphic systems, 3D/game concepts, and interactive motion.',
    deliverables: [
      'Responsive Desktop & Mobile UI Systems',
      'Brand & Graphic Design Assets',
      '3D Models & Interactive Motion Specs',
    ],
    display_order: 3,
    is_published: true,
  },
  {
    id: 'step-4',
    step_number: '04',
    title: 'Develop',
    tag: 'FULL-STACK & SEO BUILD',
    icon: 'Code2',
    summary:
      'Engineering modular React + TypeScript frontend views, Supabase backend integration, technical SEO structures, and role-based Admin CMS.',
    deliverables: [
      'Production React + TypeScript Codebase',
      'Live Supabase CMS & Auth Wiring',
      'Technical SEO & Schema Markup',
    ],
    display_order: 4,
    is_published: true,
  },
  {
    id: 'step-5',
    step_number: '05',
    title: 'Test & Audit',
    tag: 'QA & CYBERSECURITY',
    icon: 'ShieldCheck',
    summary:
      'Executing automated unit tests, cross-viewport Android & desktop checks, form validation, and Row-Level Security auditing.',
    deliverables: [
      'Automated Unit & E2E Test Suite',
      'Desktop & Android Mobile Viewport QA',
      'RLS & Input Sanitization Security Audit',
    ],
    display_order: 5,
    is_published: true,
  },
  {
    id: 'step-6',
    step_number: '06',
    title: 'Launch',
    tag: 'PRODUCTION DEPLOY',
    icon: 'Rocket',
    summary:
      'Deploying to production infrastructure with custom domain SSL, Open Graph metadata, sitemap, and private Request Tracker deliverable handover.',
    deliverables: [
      'Production Build & Edge Hosting',
      'Open Graph, JSON-LD & Sitemap.xml',
      'Secret-Protected Deliverable Package',
    ],
    display_order: 6,
    is_published: true,
  },
  {
    id: 'step-7',
    step_number: '07',
    title: 'Maintain',
    tag: 'CONTINUOUS EVOLUTION',
    icon: 'Wrench',
    summary:
      'Ongoing feature expansions, database backups, security patches, marketing campaign updates, and performance monitoring.',
    deliverables: [
      'Continuous CMS Content Updates',
      'Database & Security Monitoring',
      'Iterative Feature Releases',
    ],
    display_order: 7,
    is_published: true,
  },
];

export const BASELINE_PRIVACY_POLICY = `# Privacy Policy — NITROX Technology

Effective Date: 2025

NITROX Technology respects your privacy and handles client, partner, and visitor information with strict security standards.

## 1. Information We Collect
When you submit a project inquiry, service order, specialist booking, or custom project request, we collect only the details you voluntarily provide: your name, email address, optional phone/WhatsApp number, organization name, project scope, budget/timeline preferences, and optional project brief attachments.

## 2. How We Use Information
Submitted inquiry and order data is used strictly to review your request, prepare project quotations, coordinate with your assigned NITROX Technology specialist, and deliver completed project files. We never sell or rent your personal data to third parties.

## 3. Data Storage & Security
Orders, messages, and private attachments are stored in our Supabase PostgreSQL database and private storage buckets protected by Row-Level Security (RLS) policies, accessible via a private Reference Code and Tracking Secret or to authorized NITROX Technology administrators.

## 4. Direct Contact
To request updates or deletion of your inquiry or request information, contact NITROX Technology at nitroxtechnologybd@gmail.com or via WhatsApp at +8801866075871.`;

export const BASELINE_TERMS_CONDITIONS = `# Terms & Conditions — NITROX Technology

Effective Date: 2025

Welcome to NITROX Technology. By accessing this website, using the Request Tracker, or engaging our digital agency services, you agree to the following terms.

## 1. Scope of Agency Services
NITROX Technology provides custom web development, full-stack software engineering, technical SEO, UI/UX design, graphic design, digital marketing assets, 3D & game concept modeling, and cybersecurity-audited project delivery. Specific project deliverables, milestones, timelines, and pricing are defined in individual project quotations inside the Request Tracker.

## 2. Intellectual Property & Demos
Original brand assets, the NITROX Technology logo, and showcase projects remain the intellectual property of NITROX Technology unless explicitly transferred under a signed client agreement. Concept demonstrations labeled "DEMO" represent architectural showcases rather than third-party client contracts.

## 3. Responsible Use
Visitors and clients agree not to misuse booking forms, attempt unauthorized access to the protected Admin Panel (/admin), or upload malicious files.

## 4. Contact Information
Questions regarding these terms may be directed to NITROX Technology at nitroxtechnologybd@gmail.com or +8801866075871.`;

const PRIVATE_ADMIN_GMAILS = new Set([
  'jmmadhusudhuoncz@gmail.com',
  'jsjiboncb@gmail.com',
  'shishir.chondro909@gmail.com',
  'mdbayazidbostame@gmail.com',
]);

export function sanitizePublicAgencyEmail(rawEmail?: string | null): string {
  const trimmed = (rawEmail || '').trim();
  const lower = trimmed.toLowerCase();
  if (
    !trimmed ||
    PRIVATE_ADMIN_GMAILS.has(lower) ||
    lower === 'contact@nitrox.tech' ||
    lower === 'nitroxtechnoogybd@gmail.com'
  ) {
    return 'nitroxtechnologybd@gmail.com';
  }
  return trimmed;
}

export const BASELINE_CAROUSEL_SETTINGS: CarouselSettings = {
  autoplay: true,
  direction: 'ltr',
  speed_ms: 4200,
  infinite_loop: true,
  pause_on_hover: true,
  visible_cards: 5,
  perspective_px: 1300,
};

export const BASELINE_ORBIT_SETTINGS: OrbitStackSettings = {
  id: 'default-orbit-settings',
  section_title: "TOOLS FOR WHAT'S NEXT.",
  section_subtitle:
    'The technologies, creative software and engineering tools powering our work.',
  core_title: 'NITROX',
  core_subtitle: 'TECHNOLOGY',
  orbit_speed_multiplier: 1.0,
  auto_rotate: true,
  pause_on_hover: true,
  show_labels: true,
  show_orbits: true,
  enable_parallax: true,
  updated_at: new Date().toISOString(),
};

export const BASELINE_SKILL_CATEGORIES: SkillCategory[] = [
  {
    id: 'cat-prog',
    name: 'Programming & Development',
    slug: 'programming-development',
    description: 'VS Code, Acode, Android Studio, Python, TypeScript, JavaScript, HTML5, CSS3, C++, C, C#, Java, and SQL.',
    icon: 'Code2',
    display_order: 1,
    is_published: true,
    created_at: new Date().toISOString(),
  },
  {
    id: 'cat-front-back',
    name: 'Frontend & Backend',
    slug: 'frontend-backend',
    description: 'React, Node.js, Vite, Tailwind CSS, Framer Motion, and REST APIs.',
    icon: 'Layout',
    display_order: 2,
    is_published: true,
    created_at: new Date().toISOString(),
  },
  {
    id: 'cat-db-cloud',
    name: 'Database & Cloud',
    slug: 'database-cloud',
    description: 'Supabase, Firebase, PostgreSQL, Row-Level Security, and Cloud Storage.',
    icon: 'Database',
    display_order: 3,
    is_published: true,
    created_at: new Date().toISOString(),
  },
  {
    id: 'cat-graphic-design',
    name: 'Graphic Design & Branding',
    slug: 'graphic-design-branding',
    description: 'Adobe Photoshop, Adobe Illustrator, CorelDRAW, Canva, and brand visual identity systems.',
    icon: 'Palette',
    display_order: 4,
    is_published: true,
    created_at: new Date().toISOString(),
  },
  {
    id: 'cat-ui-ux',
    name: 'UI/UX & Product Design',
    slug: 'ui-ux-product-design',
    description: 'Figma, interactive prototyping, design systems, Android UI, and installable PWA experiences.',
    icon: 'Smartphone',
    display_order: 5,
    is_published: true,
    created_at: new Date().toISOString(),
  },
  {
    id: 'cat-3d',
    name: '3D Modeling & Visualization',
    slug: '3d-modeling-visualization',
    description: 'Blender 3D hard-surface modeling, architectural visualization, lighting, and spatial rendering.',
    icon: 'Box',
    display_order: 6,
    is_published: true,
    created_at: new Date().toISOString(),
  },
  {
    id: 'cat-game',
    name: 'Game Development',
    slug: 'game-development',
    description: 'Unity and Unreal Engine interactive 3D worlds, tactical HUD/UI systems, and gameplay prototyping.',
    icon: 'Gamepad2',
    display_order: 7,
    is_published: true,
    created_at: new Date().toISOString(),
  },
  {
    id: 'cat-video-motion',
    name: 'Video Editing & Motion Graphics',
    slug: 'video-editing-motion-graphics',
    description: 'Adobe After Effects, Adobe Premiere Pro, CapCut, and DaVinci Resolve motion graphics and color grading.',
    icon: 'Film',
    display_order: 8,
    is_published: true,
    created_at: new Date().toISOString(),
  },
  {
    id: 'cat-ai-ml',
    name: 'AI & Machine Learning',
    slug: 'ai-machine-learning',
    description: 'Python, TensorFlow, PyTorch, and OpenCV intelligent automation and computer vision workflows.',
    icon: 'BrainCircuit',
    display_order: 9,
    is_published: true,
    created_at: new Date().toISOString(),
  },
  {
    id: 'cat-robotics',
    name: 'Robotics & Electronics',
    slug: 'robotics-electronics',
    description: 'Arduino IDE, PlatformIO, KiCad, ROS, embedded microcontroller systems, and space engineering concepts.',
    icon: 'Cpu',
    display_order: 10,
    is_published: true,
    created_at: new Date().toISOString(),
  },
  {
    id: 'cat-seo-marketing',
    name: 'SEO & Digital Marketing',
    slug: 'seo-digital-marketing',
    description: 'Google Search Console, Google Analytics, Ahrefs, and Semrush technical SEO and growth intelligence.',
    icon: 'TrendingUp',
    display_order: 11,
    is_published: true,
    created_at: new Date().toISOString(),
  },
  {
    id: 'cat-pm-collab',
    name: 'Project Management & Collaboration',
    slug: 'project-management-collaboration',
    description: 'Trello, Notion, and Jira agile sprint tracking, milestone planning, and technical documentation.',
    icon: 'Kanban',
    display_order: 12,
    is_published: true,
    created_at: new Date().toISOString(),
  },
  {
    id: 'cat-devops',
    name: 'Version Control & DevOps',
    slug: 'version-control-devops',
    description: 'GitHub, Git, Docker, Vercel, and Netlify continuous integration and global edge deployment.',
    icon: 'GitBranch',
    display_order: 13,
    is_published: true,
    created_at: new Date().toISOString(),
  },
  {
    id: 'cat-comm',
    name: 'Communication & Productivity',
    slug: 'communication-productivity',
    description: 'Slack and Discord real-time agency coordination, client channels, and rapid feedback loops.',
    icon: 'MessageSquare',
    display_order: 14,
    is_published: true,
    created_at: new Date().toISOString(),
  },
  {
    id: 'cat-networking',
    name: 'Networking & Cloud Infrastructure',
    slug: 'networking',
    description: 'Cloudflare CDN, Nginx reverse proxies, HTTPS/TLS encryption, TCP/IP & DNS routing, and WireGuard secure tunnels.',
    icon: 'Network',
    display_order: 15,
    is_published: true,
    created_at: new Date().toISOString(),
  },
];

const RAW_SKILLS: Array<{
  id: string;
  category_id: string;
  category_name: string;
  name: string;
  slug: string;
  description: string;
  icon: string;
  icon_provider: 'simple-icons' | 'fa6' | 'lucide' | 'custom-svg';
  icon_key: string;
  learning_status: SkillLearningStatus;
  assigned_members: string[];
  related_projects: string[];
  is_featured: boolean;
  orbit_ring: number;
  orbit_angle: number;
  orbit_speed: number;
}> = [
  // 1. Programming & Development (Ring 1)
  { id: 'sk-vscode', category_id: 'cat-prog', category_name: 'Programming & Development', name: 'VS Code', slug: 'vs-code', description: 'Primary desktop IDE for TypeScript, React, SQL migrations, and multi-repository engineering.', icon: 'BrandVSCode', icon_provider: 'custom-svg', icon_key: 'BrandVSCode', learning_status: 'Actively Used', assigned_members: ['Madhu', 'Jibon', 'Bayazid'], related_projects: ['NITROX Technology Agency Platform', 'FormulaX Pro', 'Vyro Sports'], is_featured: true, orbit_ring: 1, orbit_angle: 0, orbit_speed: 1.15 },
  { id: 'sk-acode', category_id: 'cat-prog', category_name: 'Programming & Development', name: 'Acode', slug: 'acode', description: 'Lightweight mobile code editor for rapid on-device web inspection, hotfixes, and portable development.', icon: 'BrandAcode', icon_provider: 'custom-svg', icon_key: 'BrandAcode', learning_status: 'Actively Used', assigned_members: ['Madhu', 'Jibon'], related_projects: ['NITROX Technology Agency Platform', 'Vyro Sports'], is_featured: true, orbit_ring: 1, orbit_angle: 40, orbit_speed: 1.15 },
  { id: 'sk-android-studio', category_id: 'cat-prog', category_name: 'Programming & Development', name: 'Android Studio', slug: 'android-studio', description: 'Official Android IDE for building, profiling, and packaging APK/AAB mobile applications.', icon: 'BrandAndroidStudio', icon_provider: 'custom-svg', icon_key: 'BrandAndroidStudio', learning_status: 'Actively Used', assigned_members: ['Madhu', 'Jibon'], related_projects: ['FormulaX Pro', 'Vyro Sports'], is_featured: true, orbit_ring: 1, orbit_angle: 80, orbit_speed: 1.15 },
  { id: 'sk-ts', category_id: 'cat-prog', category_name: 'Programming & Development', name: 'TypeScript', slug: 'typescript', description: 'Strict static typing, domain modeling, and scalable full-stack agency architecture.', icon: 'SiTypescript', icon_provider: 'simple-icons', icon_key: 'SiTypescript', learning_status: 'Actively Used', assigned_members: ['Madhu'], related_projects: ['NITROX Technology Agency Platform', 'FormulaX Pro', 'Vyro Sports'], is_featured: true, orbit_ring: 1, orbit_angle: 120, orbit_speed: 1.15 },
  { id: 'sk-js', category_id: 'cat-prog', category_name: 'Programming & Development', name: 'JavaScript', slug: 'javascript', description: 'ES2024+ asynchronous programming, DOM orchestration, and interactive web logic.', icon: 'SiJavascript', icon_provider: 'simple-icons', icon_key: 'SiJavascript', learning_status: 'Actively Used', assigned_members: ['Madhu', 'Jibon'], related_projects: ['NITROX Technology Agency Platform', 'FormulaX Pro', 'Vyro Sports'], is_featured: true, orbit_ring: 1, orbit_angle: 160, orbit_speed: 1.15 },
  { id: 'sk-py', category_id: 'cat-prog', category_name: 'Programming & Development', name: 'Python', slug: 'python', description: 'Automation scripting, backend data pipelines, and machine learning experimentation.', icon: 'SiPython', icon_provider: 'simple-icons', icon_key: 'SiPython', learning_status: 'Actively Used', assigned_members: ['Madhu', 'Bayazid'], related_projects: ['FormulaX Pro', 'NITROX Technology Agency Platform'], is_featured: true, orbit_ring: 1, orbit_angle: 200, orbit_speed: 1.15 },
  { id: 'sk-html', category_id: 'cat-prog', category_name: 'Programming & Development', name: 'HTML5', slug: 'html5', description: 'Semantic document architecture, accessible markup, and SEO-friendly web layouts.', icon: 'SiHtml5', icon_provider: 'simple-icons', icon_key: 'SiHtml5', learning_status: 'Actively Used', assigned_members: ['Madhu', 'Jibon'], related_projects: ['NITROX Technology Agency Platform', 'Vyro Sports'], is_featured: true, orbit_ring: 1, orbit_angle: 240, orbit_speed: 1.15 },
  { id: 'sk-css', category_id: 'cat-prog', category_name: 'Programming & Development', name: 'CSS3', slug: 'css3', description: 'Responsive grid layouts, glassmorphism surfaces, fluid typography, and animations.', icon: 'SiCss', icon_provider: 'simple-icons', icon_key: 'SiCss', learning_status: 'Actively Used', assigned_members: ['Madhu', 'Jibon'], related_projects: ['NITROX Technology Agency Platform', 'Vyro Sports'], is_featured: true, orbit_ring: 1, orbit_angle: 280, orbit_speed: 1.15 },
  { id: 'sk-cpp', category_id: 'cat-prog', category_name: 'Programming & Development', name: 'C++', slug: 'cpp', description: 'Systems programming, performance algorithms, Unreal scripting, and embedded firmware.', icon: 'SiCplusplus', icon_provider: 'simple-icons', icon_key: 'SiCplusplus', learning_status: 'Familiar', assigned_members: ['Madhu', 'Jibon'], related_projects: ['Cyber Tactical Arena', 'FormulaX Pro'], is_featured: true, orbit_ring: 1, orbit_angle: 320, orbit_speed: 1.15 },
  { id: 'sk-cs', category_id: 'cat-prog', category_name: 'Programming & Development', name: 'C#', slug: 'csharp', description: 'Object-oriented game logic and interactive Unity 3D scene scripting.', icon: 'SiSharp', icon_provider: 'simple-icons', icon_key: 'SiSharp', learning_status: 'Familiar', assigned_members: ['Jibon', 'Madhu'], related_projects: ['Cyber Tactical Arena'], is_featured: false, orbit_ring: 1, orbit_angle: 340, orbit_speed: 1.15 },

  // 2. Frontend & Backend (Ring 2)
  { id: 'sk-react', category_id: 'cat-front-back', category_name: 'Frontend & Backend', name: 'React', slug: 'react', description: 'Component-driven web applications, custom hooks, and modular UI state architecture.', icon: 'SiReact', icon_provider: 'simple-icons', icon_key: 'SiReact', learning_status: 'Actively Used', assigned_members: ['Madhu', 'Jibon'], related_projects: ['NITROX Technology Agency Platform', 'FormulaX Pro', 'Vyro Sports'], is_featured: true, orbit_ring: 2, orbit_angle: 0, orbit_speed: 0.95 },
  { id: 'sk-nodejs', category_id: 'cat-front-back', category_name: 'Frontend & Backend', name: 'Node.js', slug: 'nodejs', description: 'JavaScript runtime for backend services, API orchestration, build pipelines, and CLI tooling.', icon: 'BrandNodejs', icon_provider: 'custom-svg', icon_key: 'BrandNodejs', learning_status: 'Actively Used', assigned_members: ['Madhu'], related_projects: ['NITROX Technology Agency Platform', 'Vyro Sports'], is_featured: true, orbit_ring: 2, orbit_angle: 72, orbit_speed: 0.95 },
  { id: 'sk-vite', category_id: 'cat-front-back', category_name: 'Frontend & Backend', name: 'Vite', slug: 'vite', description: 'Ultra-fast frontend bundling, ES module hot replacement, and optimized production builds.', icon: 'SiVite', icon_provider: 'simple-icons', icon_key: 'SiVite', learning_status: 'Actively Used', assigned_members: ['Madhu'], related_projects: ['NITROX Technology Agency Platform', 'FormulaX Pro', 'Vyro Sports'], is_featured: true, orbit_ring: 2, orbit_angle: 144, orbit_speed: 0.95 },
  { id: 'sk-tailwind', category_id: 'cat-front-back', category_name: 'Frontend & Backend', name: 'Tailwind CSS', slug: 'tailwind-css', description: 'Utility-first design tokens, dark carbon glassmorphism themes, and responsive grid systems.', icon: 'SiTailwindcss', icon_provider: 'simple-icons', icon_key: 'SiTailwindcss', learning_status: 'Actively Used', assigned_members: ['Madhu', 'Jibon'], related_projects: ['NITROX Technology Agency Platform', 'FormulaX Pro', 'Vyro Sports'], is_featured: true, orbit_ring: 2, orbit_angle: 216, orbit_speed: 0.95 },
  { id: 'sk-motion', category_id: 'cat-front-back', category_name: 'Frontend & Backend', name: 'Framer Motion', slug: 'framer-motion', description: 'Choreographed UI transitions, spring physics, and hardware-accelerated layout reveals.', icon: 'SiFramer', icon_provider: 'simple-icons', icon_key: 'SiFramer', learning_status: 'Actively Used', assigned_members: ['Jibon', 'Madhu'], related_projects: ['NITROX Technology Agency Platform', 'Vyro Sports'], is_featured: true, orbit_ring: 2, orbit_angle: 288, orbit_speed: 0.95 },

  // 3. Database & Cloud (Ring 2 / Ring 3)
  { id: 'sk-supa', category_id: 'cat-db-cloud', category_name: 'Database & Cloud', name: 'Supabase', slug: 'supabase', description: 'PostgreSQL cloud platform with Authentication, Row-Level Security (RLS), and Storage buckets.', icon: 'SiSupabase', icon_provider: 'simple-icons', icon_key: 'SiSupabase', learning_status: 'Actively Used', assigned_members: ['Madhu', 'Bayazid'], related_projects: ['NITROX Technology Agency Platform', 'FormulaX Pro'], is_featured: true, orbit_ring: 3, orbit_angle: 0, orbit_speed: 0.82 },
  { id: 'sk-fb', category_id: 'cat-db-cloud', category_name: 'Database & Cloud', name: 'Firebase', slug: 'firebase', description: 'Real-time cloud database, mobile authentication, and application hosting services.', icon: 'SiFirebase', icon_provider: 'simple-icons', icon_key: 'SiFirebase', learning_status: 'Actively Used', assigned_members: ['Madhu'], related_projects: ['FormulaX Pro', 'Vyro Sports'], is_featured: true, orbit_ring: 3, orbit_angle: 60, orbit_speed: 0.82 },
  { id: 'sk-pg', category_id: 'cat-db-cloud', category_name: 'Database & Cloud', name: 'PostgreSQL', slug: 'postgresql', description: 'Enterprise relational database modeling, indexing, SQL functions, and RBAC security policies.', icon: 'SiPostgresql', icon_provider: 'simple-icons', icon_key: 'SiPostgresql', learning_status: 'Actively Used', assigned_members: ['Madhu', 'Bayazid'], related_projects: ['NITROX Technology Agency Platform'], is_featured: true, orbit_ring: 3, orbit_angle: 120, orbit_speed: 0.82 },

  // 4. Graphic Design & Branding (Ring 3)
  { id: 'sk-ps', category_id: 'cat-graphic-design', category_name: 'Graphic Design & Branding', name: 'Adobe Photoshop', slug: 'adobe-photoshop', description: 'High-resolution digital compositing, key art retouching, and marketing campaign visuals.', icon: 'BrandPhotoshop', icon_provider: 'custom-svg', icon_key: 'BrandPhotoshop', learning_status: 'Actively Used', assigned_members: ['Rocky', 'Jibon'], related_projects: ['Vyro Sports', 'CZ Futuristic City', 'NITROX Technology Agency Platform'], is_featured: true, orbit_ring: 3, orbit_angle: 180, orbit_speed: 0.82 },
  { id: 'sk-ai-ill', category_id: 'cat-graphic-design', category_name: 'Graphic Design & Branding', name: 'Adobe Illustrator', slug: 'adobe-illustrator', description: 'Precision vector brand identity systems, custom logos, iconography, and scalable artwork.', icon: 'BrandIllustrator', icon_provider: 'custom-svg', icon_key: 'BrandIllustrator', learning_status: 'Actively Used', assigned_members: ['Rocky', 'Jibon'], related_projects: ['NITROX Technology Agency Platform', 'Vyro Sports'], is_featured: true, orbit_ring: 3, orbit_angle: 240, orbit_speed: 0.82 },
  { id: 'sk-corel', category_id: 'cat-graphic-design', category_name: 'Graphic Design & Branding', name: 'CorelDRAW', slug: 'coreldraw', description: 'Vector illustration, print-ready packaging layout, and commercial brand collateral.', icon: 'SiCoreldraw', icon_provider: 'simple-icons', icon_key: 'SiCoreldraw', learning_status: 'Actively Used', assigned_members: ['Rocky'], related_projects: ['Vyro Sports'], is_featured: true, orbit_ring: 3, orbit_angle: 285, orbit_speed: 0.82 },
  { id: 'sk-canva', category_id: 'cat-graphic-design', category_name: 'Graphic Design & Branding', name: 'Canva', slug: 'canva', description: 'Rapid social media creative kits, pitch decks, and digital ad campaign variations.', icon: 'SiCanva', icon_provider: 'simple-icons', icon_key: 'SiCanva', learning_status: 'Actively Used', assigned_members: ['Rocky'], related_projects: ['Vyro Sports', 'NITROX Technology Agency Platform'], is_featured: true, orbit_ring: 3, orbit_angle: 330, orbit_speed: 0.82 },

  // 5. UI/UX & Product Design (Ring 4)
  { id: 'sk-figma', category_id: 'cat-ui-ux', category_name: 'UI/UX & Product Design', name: 'Figma', slug: 'figma', description: 'Collaborative UI/UX design systems, interactive wireframes, and component design tokens.', icon: 'SiFigma', icon_provider: 'simple-icons', icon_key: 'SiFigma', learning_status: 'Actively Used', assigned_members: ['Jibon', 'Rocky'], related_projects: ['NITROX Technology Agency Platform', 'FormulaX Pro', 'Vyro Sports'], is_featured: true, orbit_ring: 4, orbit_angle: 0, orbit_speed: 0.7 },
  { id: 'sk-android', category_id: 'cat-ui-ux', category_name: 'UI/UX & Product Design', name: 'Android', slug: 'android', description: 'Mobile interface architecture, touch ergonomics, and native Android APK experience design.', icon: 'SiAndroid', icon_provider: 'simple-icons', icon_key: 'SiAndroid', learning_status: 'Actively Used', assigned_members: ['Jibon', 'Madhu'], related_projects: ['FormulaX Pro', 'Vyro Sports'], is_featured: true, orbit_ring: 4, orbit_angle: 50, orbit_speed: 0.7 },
  { id: 'sk-pwa', category_id: 'cat-ui-ux', category_name: 'UI/UX & Product Design', name: 'PWA', slug: 'pwa', description: 'Installable Progressive Web Applications with offline caching and native-like mobile shells.', icon: 'SiPwa', icon_provider: 'simple-icons', icon_key: 'SiPwa', learning_status: 'Actively Used', assigned_members: ['Madhu', 'Jibon'], related_projects: ['NITROX Technology Agency Platform', 'FormulaX Pro'], is_featured: true, orbit_ring: 4, orbit_angle: 100, orbit_speed: 0.7 },

  // 6. 3D Modeling & Visualization (Ring 4)
  { id: 'sk-blender', category_id: 'cat-3d', category_name: '3D Modeling & Visualization', name: 'Blender', slug: 'blender', description: 'Hard-surface 3D modeling, futuristic architectural concepts, Physically Based Rendering (PBR), and lighting.', icon: 'SiBlender', icon_provider: 'simple-icons', icon_key: 'SiBlender', learning_status: 'Actively Used', assigned_members: ['Jibon'], related_projects: ['CZ Futuristic City', 'Cyber Tactical Arena'], is_featured: true, orbit_ring: 4, orbit_angle: 150, orbit_speed: 0.7 },

  // 7. Game Development (Ring 4)
  { id: 'sk-unity', category_id: 'cat-game', category_name: 'Game Development', name: 'Unity', slug: 'unity', description: 'Interactive 3D scene assembly, tactical HUD/UI systems, and cross-platform gameplay prototyping.', icon: 'SiUnity', icon_provider: 'simple-icons', icon_key: 'SiUnity', learning_status: 'Familiar', assigned_members: ['Jibon'], related_projects: ['Cyber Tactical Arena'], is_featured: true, orbit_ring: 4, orbit_angle: 205, orbit_speed: 0.7 },
  { id: 'sk-unreal', category_id: 'cat-game', category_name: 'Game Development', name: 'Unreal Engine', slug: 'unreal-engine', description: 'High-fidelity real-time 3D environments, Lumen lighting studies, and futuristic world building.', icon: 'SiUnrealengine', icon_provider: 'simple-icons', icon_key: 'SiUnrealengine', learning_status: 'Familiar', assigned_members: ['Jibon'], related_projects: ['CZ Futuristic City', 'Cyber Tactical Arena'], is_featured: true, orbit_ring: 4, orbit_angle: 255, orbit_speed: 0.7 },

  // 8. Video Editing & Motion Graphics (Ring 4 / Ring 5)
  { id: 'sk-ae', category_id: 'cat-video-motion', category_name: 'Video Editing & Motion Graphics', name: 'Adobe After Effects', slug: 'adobe-after-effects', description: 'Cinematic motion graphics, visual effects compositing, and animated agency brand reveals.', icon: 'BrandAfterEffects', icon_provider: 'custom-svg', icon_key: 'BrandAfterEffects', learning_status: 'Actively Used', assigned_members: ['Jibon', 'Rocky'], related_projects: ['NITROX Technology Agency Platform', 'CZ Futuristic City'], is_featured: true, orbit_ring: 4, orbit_angle: 310, orbit_speed: 0.7 },
  { id: 'sk-premiere', category_id: 'cat-video-motion', category_name: 'Video Editing & Motion Graphics', name: 'Adobe Premiere Pro', slug: 'adobe-premiere-pro', description: 'Multi-track timeline video editing, audio mastering, and promotional showcase production.', icon: 'BrandPremierePro', icon_provider: 'custom-svg', icon_key: 'BrandPremierePro', learning_status: 'Actively Used', assigned_members: ['Rocky', 'Jibon'], related_projects: ['Vyro Sports', 'CZ Futuristic City'], is_featured: true, orbit_ring: 5, orbit_angle: 0, orbit_speed: 0.58 },
  { id: 'sk-capcut', category_id: 'cat-video-motion', category_name: 'Video Editing & Motion Graphics', name: 'CapCut', slug: 'capcut', description: 'Fast short-form social reels, dynamic captions, and high-conversion marketing video cuts.', icon: 'BrandCapCut', icon_provider: 'custom-svg', icon_key: 'BrandCapCut', learning_status: 'Actively Used', assigned_members: ['Rocky'], related_projects: ['Vyro Sports'], is_featured: true, orbit_ring: 5, orbit_angle: 40, orbit_speed: 0.58 },
  { id: 'sk-davinci', category_id: 'cat-video-motion', category_name: 'Video Editing & Motion Graphics', name: 'DaVinci Resolve', slug: 'davinci-resolve', description: 'Node-based cinema color grading, Fusion visual effects, and high-dynamic-range finishing.', icon: 'BrandDaVinciResolve', icon_provider: 'custom-svg', icon_key: 'BrandDaVinciResolve', learning_status: 'Familiar', assigned_members: ['Jibon', 'Rocky'], related_projects: ['CZ Futuristic City'], is_featured: true, orbit_ring: 5, orbit_angle: 80, orbit_speed: 0.58 },

  // 9. AI & Machine Learning (Ring 5)
  { id: 'sk-tensorflow', category_id: 'cat-ai-ml', category_name: 'AI & Machine Learning', name: 'TensorFlow', slug: 'tensorflow', description: 'Machine learning model training, inference pipelines, and intelligent data classification.', icon: 'BrandTensorFlow', icon_provider: 'custom-svg', icon_key: 'BrandTensorFlow', learning_status: 'Familiar', assigned_members: ['Madhu'], related_projects: ['FormulaX Pro'], is_featured: true, orbit_ring: 5, orbit_angle: 120, orbit_speed: 0.58 },
  { id: 'sk-pytorch', category_id: 'cat-ai-ml', category_name: 'AI & Machine Learning', name: 'PyTorch', slug: 'pytorch', description: 'Deep neural network experimentation, tensor computation, and applied AI research.', icon: 'BrandPyTorch', icon_provider: 'custom-svg', icon_key: 'BrandPyTorch', learning_status: 'Planned', assigned_members: ['Madhu'], related_projects: ['FormulaX Pro'], is_featured: true, orbit_ring: 5, orbit_angle: 160, orbit_speed: 0.58 },
  { id: 'sk-opencv', category_id: 'cat-ai-ml', category_name: 'AI & Machine Learning', name: 'OpenCV', slug: 'opencv', description: 'Real-time computer vision, image processing, and object detection pipelines.', icon: 'BrandOpenCV', icon_provider: 'custom-svg', icon_key: 'BrandOpenCV', learning_status: 'Familiar', assigned_members: ['Madhu'], related_projects: ['FormulaX Pro'], is_featured: true, orbit_ring: 5, orbit_angle: 200, orbit_speed: 0.58 },

  // 10. Robotics & Electronics (Ring 5)
  { id: 'sk-arduino', category_id: 'cat-robotics', category_name: 'Robotics & Electronics', name: 'Arduino IDE', slug: 'arduino-ide', description: 'Microcontroller firmware development, sensor telemetry, and hardware actuator control.', icon: 'SiArduino', icon_provider: 'simple-icons', icon_key: 'SiArduino', learning_status: 'Familiar', assigned_members: ['Madhu', 'Jibon'], related_projects: ['FormulaX Pro'], is_featured: true, orbit_ring: 5, orbit_angle: 240, orbit_speed: 0.58 },
  { id: 'sk-platformio', category_id: 'cat-robotics', category_name: 'Robotics & Electronics', name: 'PlatformIO', slug: 'platformio', description: 'Professional embedded systems ecosystem for cross-board C/C++ firmware engineering.', icon: 'BrandPlatformIO', icon_provider: 'custom-svg', icon_key: 'BrandPlatformIO', learning_status: 'Familiar', assigned_members: ['Madhu'], related_projects: ['FormulaX Pro'], is_featured: true, orbit_ring: 5, orbit_angle: 280, orbit_speed: 0.58 },
  { id: 'sk-kicad', category_id: 'cat-robotics', category_name: 'Robotics & Electronics', name: 'KiCad', slug: 'kicad', description: 'Electronic schematic capture and multi-layer PCB layout design for hardware prototypes.', icon: 'BrandKiCad', icon_provider: 'custom-svg', icon_key: 'BrandKiCad', learning_status: 'Planned', assigned_members: ['Jibon', 'Madhu'], related_projects: ['CZ Futuristic City'], is_featured: true, orbit_ring: 5, orbit_angle: 315, orbit_speed: 0.58 },
  { id: 'sk-ros', category_id: 'cat-robotics', category_name: 'Robotics & Electronics', name: 'ROS', slug: 'ros', description: 'Robot Operating System middleware for autonomous navigation and sensor simulation.', icon: 'BrandROS', icon_provider: 'custom-svg', icon_key: 'BrandROS', learning_status: 'Planned', assigned_members: ['Madhu'], related_projects: ['CZ Futuristic City'], is_featured: true, orbit_ring: 5, orbit_angle: 345, orbit_speed: 0.58 },

  // 11. SEO & Digital Marketing (Ring 6)
  { id: 'sk-gsc', category_id: 'cat-seo-marketing', category_name: 'SEO & Digital Marketing', name: 'Google Search Console', slug: 'google-search-console', description: 'Search indexing diagnostics, Core Web Vitals monitoring, and organic keyword visibility.', icon: 'BrandGoogleSearchConsole', icon_provider: 'custom-svg', icon_key: 'BrandGoogleSearchConsole', learning_status: 'Actively Used', assigned_members: ['Madhu', 'Rocky'], related_projects: ['NITROX Technology Agency Platform', 'Vyro Sports'], is_featured: true, orbit_ring: 6, orbit_angle: 0, orbit_speed: 0.46 },
  { id: 'sk-ga4', category_id: 'cat-seo-marketing', category_name: 'SEO & Digital Marketing', name: 'Google Analytics', slug: 'google-analytics', description: 'Conversion funnel telemetry, audience retention analysis, and campaign attribution.', icon: 'BrandGoogleAnalytics', icon_provider: 'custom-svg', icon_key: 'BrandGoogleAnalytics', learning_status: 'Actively Used', assigned_members: ['Rocky', 'Madhu'], related_projects: ['NITROX Technology Agency Platform', 'Vyro Sports'], is_featured: true, orbit_ring: 6, orbit_angle: 28, orbit_speed: 0.46 },
  { id: 'sk-ahrefs', category_id: 'cat-seo-marketing', category_name: 'SEO & Digital Marketing', name: 'Ahrefs', slug: 'ahrefs', description: 'Backlink authority auditing, competitive keyword research, and technical site crawls.', icon: 'BrandAhrefs', icon_provider: 'custom-svg', icon_key: 'BrandAhrefs', learning_status: 'Actively Used', assigned_members: ['Madhu', 'Rocky'], related_projects: ['NITROX Technology Agency Platform', 'Vyro Sports'], is_featured: true, orbit_ring: 6, orbit_angle: 56, orbit_speed: 0.46 },
  { id: 'sk-semrush', category_id: 'cat-seo-marketing', category_name: 'SEO & Digital Marketing', name: 'Semrush', slug: 'semrush', description: 'Search market intelligence, SERP position tracking, and content optimization workflows.', icon: 'BrandSemrush', icon_provider: 'custom-svg', icon_key: 'BrandSemrush', learning_status: 'Actively Used', assigned_members: ['Rocky', 'Madhu'], related_projects: ['NITROX Technology Agency Platform', 'Vyro Sports'], is_featured: true, orbit_ring: 6, orbit_angle: 84, orbit_speed: 0.46 },

  // 12. Project Management & Collaboration (Ring 6)
  { id: 'sk-trello', category_id: 'cat-pm-collab', category_name: 'Project Management & Collaboration', name: 'Trello', slug: 'trello', description: 'Visual Kanban boards for creative asset pipelines, client deliverables, and review stages.', icon: 'BrandTrello', icon_provider: 'custom-svg', icon_key: 'BrandTrello', learning_status: 'Actively Used', assigned_members: ['Bayazid', 'Rocky', 'Jibon'], related_projects: ['NITROX Technology Agency Platform', 'Vyro Sports'], is_featured: true, orbit_ring: 6, orbit_angle: 112, orbit_speed: 0.46 },
  { id: 'sk-notion', category_id: 'cat-pm-collab', category_name: 'Project Management & Collaboration', name: 'Notion', slug: 'notion', description: 'Centralized agency knowledge base, architecture RFCs, and client project roadmaps.', icon: 'BrandNotion', icon_provider: 'custom-svg', icon_key: 'BrandNotion', learning_status: 'Actively Used', assigned_members: ['Bayazid', 'Jibon', 'Madhu', 'Rocky'], related_projects: ['NITROX Technology Agency Platform', 'FormulaX Pro'], is_featured: true, orbit_ring: 6, orbit_angle: 140, orbit_speed: 0.46 },
  { id: 'sk-jira', category_id: 'cat-pm-collab', category_name: 'Project Management & Collaboration', name: 'Jira', slug: 'jira', description: 'Agile sprint planning, issue tracking, and security audit release checklists.', icon: 'BrandJira', icon_provider: 'custom-svg', icon_key: 'BrandJira', learning_status: 'Familiar', assigned_members: ['Bayazid', 'Madhu'], related_projects: ['NITROX Technology Agency Platform'], is_featured: true, orbit_ring: 6, orbit_angle: 168, orbit_speed: 0.46 },

  // 13. Version Control & DevOps (Ring 6)
  { id: 'sk-github', category_id: 'cat-devops', category_name: 'Version Control & DevOps', name: 'GitHub', slug: 'github', description: 'Source code repositories, pull-request code reviews, and automated CI/CD actions.', icon: 'SiGithub', icon_provider: 'simple-icons', icon_key: 'SiGithub', learning_status: 'Actively Used', assigned_members: ['Madhu', 'Jibon', 'Bayazid'], related_projects: ['NITROX Technology Agency Platform', 'FormulaX Pro', 'Vyro Sports'], is_featured: true, orbit_ring: 6, orbit_angle: 196, orbit_speed: 0.46 },
  { id: 'sk-git', category_id: 'cat-devops', category_name: 'Version Control & DevOps', name: 'Git', slug: 'git', description: 'Distributed version control, feature branching, and cryptographic commit history.', icon: 'SiGit', icon_provider: 'simple-icons', icon_key: 'SiGit', learning_status: 'Actively Used', assigned_members: ['Madhu', 'Jibon'], related_projects: ['NITROX Technology Agency Platform', 'FormulaX Pro', 'Vyro Sports'], is_featured: true, orbit_ring: 6, orbit_angle: 224, orbit_speed: 0.46 },
  { id: 'sk-docker', category_id: 'cat-devops', category_name: 'Version Control & DevOps', name: 'Docker', slug: 'docker', description: 'Isolated container environments and reproducible multi-service deployments.', icon: 'SiDocker', icon_provider: 'simple-icons', icon_key: 'SiDocker', learning_status: 'Familiar', assigned_members: ['Madhu', 'Bayazid'], related_projects: ['NITROX Technology Agency Platform'], is_featured: true, orbit_ring: 6, orbit_angle: 252, orbit_speed: 0.46 },
  { id: 'sk-vercel', category_id: 'cat-devops', category_name: 'Version Control & DevOps', name: 'Vercel', slug: 'vercel', description: 'Zero-configuration frontend cloud deployment, edge functions, and instant preview URLs.', icon: 'BrandVercel', icon_provider: 'custom-svg', icon_key: 'BrandVercel', learning_status: 'Actively Used', assigned_members: ['Madhu'], related_projects: ['NITROX Technology Agency Platform', 'Vyro Sports'], is_featured: true, orbit_ring: 6, orbit_angle: 280, orbit_speed: 0.46 },
  { id: 'sk-netlify', category_id: 'cat-devops', category_name: 'Version Control & DevOps', name: 'Netlify', slug: 'netlify', description: 'Global edge CDN hosting, automated branch previews, and static asset acceleration.', icon: 'SiNetlify', icon_provider: 'simple-icons', icon_key: 'SiNetlify', learning_status: 'Actively Used', assigned_members: ['Madhu', 'Jibon'], related_projects: ['NITROX Technology Agency Platform', 'FormulaX Pro'], is_featured: true, orbit_ring: 6, orbit_angle: 308, orbit_speed: 0.46 },

  // 14. Communication & Productivity (Ring 6)
  { id: 'sk-slack', category_id: 'cat-comm', category_name: 'Communication & Productivity', name: 'Slack', slug: 'slack', description: 'Department channels, automated deployment alerts, and structured client communication.', icon: 'BrandSlack', icon_provider: 'custom-svg', icon_key: 'BrandSlack', learning_status: 'Actively Used', assigned_members: ['Bayazid', 'Jibon', 'Madhu', 'Rocky'], related_projects: ['NITROX Technology Agency Platform'], is_featured: true, orbit_ring: 6, orbit_angle: 332, orbit_speed: 0.46 },
  { id: 'sk-discord', category_id: 'cat-comm', category_name: 'Communication & Productivity', name: 'Discord', slug: 'discord', description: 'Low-latency voice rooms, live screen-share design reviews, and community support hubs.', icon: 'BrandDiscord', icon_provider: 'custom-svg', icon_key: 'BrandDiscord', learning_status: 'Actively Used', assigned_members: ['Jibon', 'Madhu', 'Rocky', 'Bayazid'], related_projects: ['Cyber Tactical Arena', 'NITROX Technology Agency Platform'], is_featured: true, orbit_ring: 6, orbit_angle: 350, orbit_speed: 0.46 },

  // 15. Networking & Cloud Infrastructure (Ring 6)
  { id: 'sk-cloudflare', category_id: 'cat-networking', category_name: 'Networking & Cloud Infrastructure', name: 'Cloudflare', slug: 'cloudflare', description: 'Global DNS routing, edge caching, DDoS mitigation, and SSL/TLS termination.', icon: 'BrandCloudflare', icon_provider: 'custom-svg', icon_key: 'BrandCloudflare', learning_status: 'Actively Used', assigned_members: ['Madhu', 'Bayazid'], related_projects: ['NITROX Technology Agency Platform'], is_featured: true, orbit_ring: 6, orbit_angle: 14, orbit_speed: 0.46 },
  { id: 'sk-nginx', category_id: 'cat-networking', category_name: 'Networking & Cloud Infrastructure', name: 'Nginx', slug: 'nginx', description: 'High-concurrency reverse proxy routing, HTTP/2 load balancing, and static asset serving.', icon: 'BrandNginx', icon_provider: 'custom-svg', icon_key: 'BrandNginx', learning_status: 'Familiar', assigned_members: ['Madhu', 'Bayazid'], related_projects: ['NITROX Technology Agency Platform'], is_featured: true, orbit_ring: 6, orbit_angle: 42, orbit_speed: 0.46 },
  { id: 'sk-https-tls', category_id: 'cat-networking', category_name: 'Networking & Cloud Infrastructure', name: 'HTTPS / TLS', slug: 'https-tls', description: 'End-to-end transport encryption, HSTS enforcement, and automated certificate management.', icon: 'Lock', icon_provider: 'lucide', icon_key: 'Lock', learning_status: 'Actively Used', assigned_members: ['Bayazid', 'Madhu'], related_projects: ['NITROX Technology Agency Platform', 'FormulaX Pro'], is_featured: true, orbit_ring: 6, orbit_angle: 70, orbit_speed: 0.46 },
  { id: 'sk-tcp-ip-dns', category_id: 'cat-networking', category_name: 'Networking & Cloud Infrastructure', name: 'TCP/IP & DNS', slug: 'tcp-ip-dns', description: 'Domain DNS architecture, SPF/DKIM/DMARC records, latency diagnostics, and API routing.', icon: 'Network', icon_provider: 'lucide', icon_key: 'Network', learning_status: 'Actively Used', assigned_members: ['Madhu', 'Bayazid'], related_projects: ['NITROX Technology Agency Platform'], is_featured: true, orbit_ring: 6, orbit_angle: 98, orbit_speed: 0.46 },
  { id: 'sk-wireguard', category_id: 'cat-networking', category_name: 'Networking & Cloud Infrastructure', name: 'WireGuard', slug: 'wireguard', description: 'Lightweight encrypted peer-to-peer tunnels for private staging and admin infrastructure.', icon: 'Shield', icon_provider: 'lucide', icon_key: 'Shield', learning_status: 'Familiar', assigned_members: ['Bayazid'], related_projects: ['NITROX Technology Agency Platform'], is_featured: false, orbit_ring: 6, orbit_angle: 126, orbit_speed: 0.46 },
];

export const BASELINE_SKILLS: Skill[] = RAW_SKILLS.map((s, idx) => ({
  ...s,
  level_label: s.learning_status,
  custom_icon_url: null,
  custom_svg: null,
  icon_size: 20,
  is_published: true,
  display_order: idx + 1,
  orbit_size: 46,
  glow_color: '#B7FF00',
  created_at: new Date().toISOString(),
}));

export const BASELINE_DEVELOPMENT_SECTIONS: DevelopmentSection[] = [
  {
    id: 'dev-front',
    title: 'Web, Full-Stack & Technical SEO Engineering',
    slug: 'web-frontend-engineering',
    short_description:
      'High-performance web platforms built with React, TypeScript, Vite, Tailwind CSS, Supabase PostgreSQL, and search-engine-optimized architectures.',
    full_description:
      'Led by our Programming & SEO department, we architect responsive, accessible, and fast-loading web applications with structured data and clean Core Web Vitals.',
    icon: 'Layout',
    image_url: '/assets/agency/software-engineering.jpg',
    technologies: ['React', 'TypeScript', 'Vite', 'Tailwind CSS', 'Supabase', 'PostgreSQL', 'Technical SEO'],
    highlights: [
      'Component-driven architecture with strict TypeScript contracts',
      'Technical SEO, Schema.org JSON-LD, and Open Graph metadata orchestration',
      'Responsive desktop, tablet, and Android mobile viewports',
    ],
    display_order: 1,
    is_published: true,
    created_at: new Date().toISOString(),
  },
  {
    id: 'dev-design',
    title: 'Creative Direction, 3D, Game & UI/UX Systems',
    slug: 'ui-ux-graphic-design-3d-modeling',
    short_description:
      'Glassmorphic product UI/UX, hard-surface 3D modeling, interactive game HUD/UI concepts, and choreographed motion systems.',
    full_description:
      'Led by our Founder & Creative / 3D / Game / UI-UX department, we combine spatial 3D modeling, tactical game interface design, and high-contrast web UI.',
    icon: 'Box',
    image_url: '/assets/agency/3d-game-studio.jpg',
    technologies: ['UI/UX Systems', 'Blender 3D', 'Unreal Engine', 'Unity 3D', 'Game UI / HUD', 'Figma', '3D Web Motion'],
    highlights: [
      'Editorial light and deep carbon-glass UI design systems',
      'Custom 3D spatial modeling, game interfaces, and architectural visualization',
      'Interactive 3D coverflow and elliptical orbital showcases',
    ],
    display_order: 2,
    is_published: true,
    created_at: new Date().toISOString(),
  },
  {
    id: 'dev-marketing',
    title: 'Brand Identity, Graphic Design & Digital Marketing',
    slug: 'brand-graphic-design-marketing',
    short_description:
      'Cohesive brand identity systems, high-impact marketing graphics, social media campaign kits, and conversion-focused visual storytelling.',
    full_description:
      'Led by our Marketing & Graphic Design department, we craft visual identities and campaign assets that position brands for measurable digital growth.',
    icon: 'Palette',
    image_url: '/assets/agency/uiux-brand-design.jpg',
    technologies: ['Photoshop', 'Illustrator', 'Figma', 'Digital Marketing', 'Brand & Media Kits'],
    highlights: [
      'Complete brand identity guidelines, logos, and typography systems',
      'Digital marketing visuals, product showcases, and campaign creative',
      'Multi-format vector and high-resolution asset delivery packages',
    ],
    display_order: 3,
    is_published: true,
    created_at: new Date().toISOString(),
  },
  {
    id: 'dev-security',
    title: 'Project Management, Cybersecurity & RLS Architecture',
    slug: 'full-stack-supabase-architecture',
    short_description:
      'Agile milestone management, zero-trust Row-Level Security (RLS) policies, RBAC admin portals, and security-audited client deliveries.',
    full_description:
      'Led by our Project Management & Cybersecurity department, every platform undergoes strict access-control verification, input sanitization, and structured milestone QA.',
    icon: 'Database',
    image_url: '/assets/agency/robotics-cloud-network.jpg',
    technologies: ['Cybersecurity & RLS', 'RBAC & OAuth', 'Supabase', 'PostgreSQL', 'Agile Delivery'],
    highlights: [
      'Zero-trust Row-Level Security (RLS) separating public reads, client orders, and 4-role admin writes',
      'Client Dashboard with real-time progress tracking, quotation review, and signed-URL deliverables',
      'Input validation, SVG/URL sanitization, and automated regression testing',
    ],
    display_order: 4,
    is_published: true,
    created_at: new Date().toISOString(),
  },
];

export const BASELINE_PROJECTS: Project[] = [
  {
    id: 'proj-nitrox',
    category_id: 'cat-web',
    category_name: 'Full-Stack Agency Platform',
    name: 'NITROX Technology Platform',
    slug: 'nitrox-technologies',
    tagline: 'Multi-Department Agency Platform, Guest Order & Tracking System, 3D Orbital Showcase & 4-Role Admin Studio',
    summary:
      'The official full-stack agency platform for NITROX Technology featuring an interactive Guest Order & Booking Engine, Secret-Protected Request Tracker, 3D Coverflow Project Library, 3D Elliptical Tech Orbit, and a 4-Role RBAC Supabase Admin Studio.',
    description:
      'NITROX Technology Platform is a complete production business agency system engineered collaboratively across our four departments. It pairs a high-contrast glassmorphic public experience with a secret-protected Request Tracker and a role-protected Supabase PostgreSQL backend.',
    problem_statement:
      'Technology agencies require a unified digital platform where clients can explore verified work, preview department specialists, book services, review quotations, and receive secure file deliverables without fragmented tools.',
    solution_architecture:
      'Engineered with React 19, TypeScript, Tailwind CSS, and Supabase PostgreSQL with Row-Level Security (RLS), four role-based Admin accounts, and signed-URL cloud storage buckets.',
    key_outcomes: [
      'Interactive 3D Coverflow Project Carousel & 3D Elliptical Orbiting Tech Stack',
      'End-to-end Guest Order Wizard with live Specialist Profile Previews',
      'Centralized 4-Role RBAC Admin Studio (/admin) & Secret-Protected Request Tracker (/track)',
    ],
    features: [
      '3D Perspective Coverflow Project Carousel',
      '3D Elliptical Orbiting Tech Stack with NITROX Core',
      '4-Role RBAC Protected Admin Studio (/admin)',
      'Guest Order Wizard & Secret-Protected Request Tracker (/track)',
      'Multi-bucket File, Release & Deliverable Vault',
    ],
    tech_stack: ['React', 'TypeScript', 'Vite', 'Tailwind CSS', 'Framer Motion', 'Supabase', 'PostgreSQL', 'Technical SEO', 'Cybersecurity & RLS'],
    status: 'live',
    client_region: 'Bangladesh & International',
    release_year: '2025',
    cover_image: null,
    gallery_images: [],
    video_url: null,
    demo_preview_url: '/',
    live_url: '/',
    demo_url: '/projects',
    github_url: 'https://github.com/jmmadhusudhuoncz',
    download_url: '/order?project=nitrox-technologies',
    assigned_team_member_id: 'team-madhu',
    assigned_member_name: 'Madhu',
    assigned_department: 'Programming & SEO',
    attachments: [
      {
        id: 'att-nitrox-arch',
        label: 'Agency Platform Architecture & SQL Schema Package',
        file_type: 'Source Code',
        file_url: '/projects/nitrox-technologies',
        file_size: '2.4 MB',
      },
      {
        id: 'att-nitrox-ui',
        label: 'NVIDIA-Green Glassmorphism UI Token Specification',
        file_type: 'Design File',
        file_url: '/projects/nitrox-technologies',
        file_size: '4.1 MB',
      },
    ],
    display_order: 1,
    is_featured: true,
    is_published: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'proj-cz-city',
    category_id: 'cat-3d',
    category_name: '3D Architecture & Smart City',
    name: 'CZ Disaster Defense City',
    slug: 'cz-disaster-defense-city',
    tagline: 'Futuristic Disaster-Resilient Smart City 3D Model, Spatial Architecture & Sensor Telemetry Grid',
    summary:
      'An engineering concept and hard-surface 3D architectural visualization of a resilient smart city equipped with automated flood barriers, seismic sensors, and emergency microgrids.',
    description:
      'CZ Disaster Defense City explores how 3D urban modeling, civil defense infrastructure, embedded sensor telemetry, and command-center UI design work together to protect populations from severe natural hazards.',
    problem_statement:
      'Rapidly growing urban regions face climate and seismic risks that require integrated 3D spatial planning and early-warning telemetry interfaces.',
    solution_architecture:
      'Combines hard-surface 3D structural modeling in Blender with an interactive command-center visualization of modular flood, storm, and seismic defense zones.',
    key_outcomes: [
      '3D spatial model of modular flood, storm, and seismic defense rings',
      'Integrated sensor telemetry architecture for early hazard detection',
      'High-contrast command-center visualization bridging 3D assets and engineering UI',
    ],
    features: [
      '3D Urban Resilience & Defense Zone Modeling',
      'Automated Flood & Seismic Sensor Grid Concept',
      'Emergency Power & Microgrid Routing Overview',
      'Interactive Multi-Angle 3D Render Gallery',
    ],
    tech_stack: ['Blender 3D', 'UI/UX Systems', '3D Web Motion', 'Robotics & Embedded', 'C++'],
    status: 'case_study',
    client_region: 'R&D & 3D Architecture',
    release_year: '2025',
    cover_image: null,
    gallery_images: [],
    video_url: null,
    demo_preview_url: '/projects/cz-disaster-defense-city',
    live_url: null,
    demo_url: '/projects/cz-disaster-defense-city',
    github_url: null,
    download_url: null,
    assigned_team_member_id: 'team-jibon',
    assigned_member_name: 'Jibon',
    assigned_department: 'Founder & Creative / 3D / Game / UI/UX',
    attachments: [
      {
        id: 'att-cz-3d',
        label: 'CZ Defense City 3D Render & Spatial Blueprint Archive',
        file_type: 'ZIP',
        file_url: '/order?project=cz-disaster-defense-city',
        file_size: '18.6 MB',
      },
      {
        id: 'att-cz-design',
        label: 'Smart City Command UI & Telemetry Layout Spec',
        file_type: 'Design File',
        file_url: '/order?project=cz-disaster-defense-city',
        file_size: '6.2 MB',
      },
    ],
    display_order: 2,
    is_featured: true,
    is_published: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'proj-vyro',
    category_id: 'cat-web',
    category_name: 'Brand Commerce & Marketing',
    name: 'VYRO Sports',
    slug: 'vyro-sports',
    tagline: 'Athletic Performance Brand Platform, Digital Catalog, Graphic Identity & Storefront UX',
    summary:
      'A high-energy digital commerce and athletic brand showcase engineered for VYRO Sports with dynamic product filtering, bold graphic identity, and responsive mobile flows.',
    description:
      'VYRO Sports delivers a fast, modern athletic product experience designed to showcase performance apparel, gear specifications, campaign visuals, and streamlined customer ordering across desktop and mobile devices.',
    problem_statement:
      'Sports and athletic brands need cohesive visual identity, high-conversion product graphics, and fast mobile catalogs with zero layout lag.',
    solution_architecture:
      'Built through collaboration between our Marketing & Graphic Design and Programming & SEO departments using React, Tailwind CSS, custom brand visual kits, and Supabase catalog data.',
    key_outcomes: [
      'Responsive athletic catalog with instant category and specification filtering',
      'Cohesive brand visual identity, campaign banners, and product showcase graphics',
      'Mobile-first storefront UX optimized for fast loading on Android and desktop',
    ],
    features: [
      'Dynamic Sports Product Catalog & Filtering',
      'Brand Identity & Campaign Visual Asset System',
      'Interactive Product Variant & Spec Inspector',
      'Mobile-First Responsive Storefront UI',
    ],
    tech_stack: ['React', 'TypeScript', 'Tailwind CSS', 'Photoshop', 'Illustrator', 'Figma', 'Supabase'],
    status: 'completed',
    client_region: 'Global Digital Brand',
    release_year: '2025',
    cover_image: null,
    gallery_images: [],
    video_url: null,
    demo_preview_url: '/projects/vyro-sports',
    live_url: null,
    demo_url: '/projects/vyro-sports',
    github_url: null,
    download_url: null,
    assigned_team_member_id: 'team-rocky',
    assigned_member_name: 'Rocky',
    assigned_department: 'Marketing & Graphic Design',
    attachments: [
      {
        id: 'att-vyro-brand',
        label: 'VYRO Sports Brand Identity & Graphic Asset Kit',
        file_type: 'Design File',
        file_url: '/order?project=vyro-sports',
        file_size: '12.4 MB',
      },
      {
        id: 'att-vyro-apk',
        label: 'VYRO Mobile PWA & Android Preview Package',
        file_type: 'APK',
        file_url: '/order?project=vyro-sports',
        file_size: '8.9 MB',
      },
    ],
    display_order: 3,
    is_featured: true,
    is_published: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'proj-formulax',
    category_id: 'cat-ai',
    category_name: 'Telemetry & Secure Analytics',
    name: 'FormulaX Pro',
    slug: 'formulax-pro',
    tagline: 'High-Speed Motorsport Telemetry Dashboard, Lap Analytics & Security-Audited Data Pipeline',
    summary:
      'An engineering-grade motorsport analytics and telemetry visualization platform tracking lap deltas, tire degradation, aerodynamics, and race strategy.',
    description:
      'FormulaX Pro brings precision engineering visualization to high-speed racing telemetry. It synthesizes sector splits, velocity curves, and pit-window simulations into a security-hardened command dashboard.',
    problem_statement:
      'Complex telemetry streams require clear visual hierarchy, role-gated data integrity, and responsive real-time rendering so race engineers can interpret metrics at a glance.',
    solution_architecture:
      'Designed with dark-glass telemetry cards, strict TypeScript domain models, Python analytics scripts, and role-verified data access controls.',
    key_outcomes: [
      'Real-time lap delta and sector split comparison interface',
      'Aerodynamic load and tire thermal state visualization panels',
      'Audited access control and structured milestone QA verification',
    ],
    features: [
      'Live Sector Split & Lap Delta Telemetry',
      'Tire Thermal & Degradation Modeling UI',
      'Race Strategy & Pit Window Calculator',
      'High-Contrast Dark Glass Cockpit Interface',
    ],
    tech_stack: ['React', 'TypeScript', 'Tailwind CSS', 'Python', 'Cybersecurity & RLS', 'Agile Delivery'],
    status: 'completed',
    client_region: 'Engineering Showcase',
    release_year: '2025',
    cover_image: null,
    gallery_images: [],
    video_url: null,
    demo_preview_url: '/projects/formulax-pro',
    live_url: null,
    demo_url: '/projects/formulax-pro',
    github_url: null,
    download_url: null,
    assigned_team_member_id: 'team-bayazid',
    assigned_member_name: 'Bayazid',
    assigned_department: 'Project Management & Cybersecurity',
    attachments: [
      {
        id: 'att-fx-zip',
        label: 'FormulaX Telemetry UI & Security Audit Bundle',
        file_type: 'ZIP',
        file_url: '/order?project=formulax-pro',
        file_size: '5.7 MB',
      },
      {
        id: 'att-fx-src',
        label: 'Telemetry Data Model & TypeScript Source Modules',
        file_type: 'Source Code',
        file_url: '/order?project=formulax-pro',
        file_size: '1.9 MB',
      },
    ],
    display_order: 4,
    is_featured: true,
    is_published: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'proj-3d-game-ui',
    category_id: 'cat-3d',
    category_name: '3D & Interactive Game UI/UX',
    name: 'NITROX 3D & Interactive Game HUD System',
    slug: 'nitrox-3d-interactive-showcase',
    tagline: 'Tactical Sci-Fi Game HUD, 3D Hard-Surface Assets & Interactive WebGL/Engine UI System',
    summary:
      'An interactive 3D and game UI/UX concept system featuring tactical HUD overlays, 3D equipment inspection renders, and responsive menu choreography.',
    description:
      'Created by our Creative / 3D / Game / UI-UX department, this showcase demonstrates modular game interface kits, 3D hard-surface prop modeling, and fluid menu transitions ready for Unreal Engine, Unity, or web-based interactive experiences.',
    problem_statement:
      'Interactive games and 3D applications require HUD and menu systems that remain crisp, readable, and responsive across desktop monitors and mobile screens.',
    solution_architecture:
      'Combines Blender 3D hard-surface asset renders, Figma vector HUD components, and hardware-accelerated motion state machines.',
    key_outcomes: [
      'Modular tactical HUD overlay and inventory inspection interface',
      'Hard-surface 3D concept assets optimized for real-time engine import',
      'Zero-lag interactive menu transitions for desktop and Android viewports',
    ],
    features: [
      'Tactical Game HUD & Telemetry Overlay System',
      '3D Hard-Surface Asset & Prop Showcase',
      'Interactive Loadout & Mission Briefing Screens',
      'Cross-Platform Desktop & Mobile Touch Ergonomics',
    ],
    tech_stack: ['Blender 3D', 'Unreal Engine', 'Unity 3D', 'Game UI / HUD', 'Figma', 'Framer Motion'],
    status: 'live',
    client_region: 'Global Creative Showcase',
    release_year: '2025',
    cover_image: null,
    gallery_images: [],
    video_url: null,
    demo_preview_url: '/projects/nitrox-3d-interactive-showcase',
    live_url: null,
    demo_url: '/projects/nitrox-3d-interactive-showcase',
    github_url: null,
    download_url: null,
    assigned_team_member_id: 'team-jibon',
    assigned_member_name: 'Jibon',
    assigned_department: 'Founder & Creative / 3D / Game / UI/UX',
    attachments: [
      {
        id: 'att-game-design',
        label: 'Game HUD & UI Component Design System',
        file_type: 'Design File',
        file_url: '/order?project=nitrox-3d-interactive-showcase',
        file_size: '14.2 MB',
      },
      {
        id: 'att-game-zip',
        label: '3D Concept Render & Asset Preview Package',
        file_type: 'ZIP',
        file_url: '/order?project=nitrox-3d-interactive-showcase',
        file_size: '22.0 MB',
      },
    ],
    display_order: 5,
    is_featured: true,
    is_published: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
];

export const BASELINE_CASE_STUDIES: CaseStudy[] = [
  {
    id: 'cs-nitrox-platform',
    project_id: 'proj-nitrox',
    title: 'NITROX Technology Agency Platform Architecture',
    slug: 'nitrox-technologies-case-study',
    client_industry: 'Full-Stack Agency Platform & Request Tracker',
    executive_summary:
      'Unified multi-department agency platform connecting interactive project showcases, specialist booking, client order tracking, and role-based Supabase administration.',
    engineering_challenges:
      'Coordinating four agency departments, dynamic media galleries, and trackable client quotations behind strict database access boundaries without fragmented third-party tools.',
    architecture_overview:
      'React 19 + TypeScript SPA backed by Supabase PostgreSQL, Row-Level Security (RLS), four role-gated Admin workspaces, and multi-bucket cloud storage sync.',
    measurable_impact: [
      { metric: '4 Departments', label: 'Unified Multi-Role Studio Workflows' },
      { metric: '6-Step Flow', label: 'Client Order & Specialist Booking System' },
      { metric: 'RLS + RBAC', label: 'Audited PostgreSQL Security Policies' },
    ],
    cover_image: nitroxCover,
    is_published: true,
    created_at: new Date().toISOString(),
  },
  {
    id: 'cs-cz-defense-city',
    project_id: 'proj-cz-city',
    title: 'CZ Disaster Defense City Spatial Case Study',
    slug: 'cz-disaster-defense-city-case-study',
    client_industry: '3D Spatial Architecture & Sensor Concept',
    executive_summary:
      'Hard-surface 3D architectural visualization and telemetry command interface modeling urban flood, storm, and seismic defense zones.',
    engineering_challenges:
      'Translating complex multi-ring urban resilience geometry and embedded sensor states into a readable command-center layout.',
    architecture_overview:
      'Combines Blender hard-surface structural renders with modular command UI grids and C++ / embedded sensor zone schematics.',
    measurable_impact: [
      { metric: 'Multi-Ring 3D', label: 'Modular Urban Defense Zones' },
      { metric: 'Sensor Grid', label: 'Flood, Storm & Seismic Telemetry' },
      { metric: '3 Visual Renders', label: 'Cross-Viewport Concept Gallery' },
    ],
    cover_image: czCityCover,
    is_published: true,
    created_at: new Date().toISOString(),
  },
  {
    id: 'cs-vyro-sports',
    project_id: 'proj-vyro',
    title: 'VYRO Sports Brand & Storefront Architecture',
    slug: 'vyro-sports-case-study',
    client_industry: 'Athletic Brand Identity & E-Commerce UI',
    executive_summary:
      'Cohesive athletic brand kit and mobile-first product catalog interface pairing bold visual design with instant gear filtering.',
    engineering_challenges:
      'Delivering unified brand typography, custom product graphics, and responsive specification inspection across mobile and desktop viewports.',
    architecture_overview:
      'Jointly delivered by Marketing & Graphic Design and Programming & SEO using React, Tailwind CSS, Adobe vector/raster brand assets, and catalog state filters.',
    measurable_impact: [
      { metric: 'Mobile-First', label: 'Responsive Gear Filtering Catalog' },
      { metric: 'Brand System', label: 'Vector & Campaign Asset Kit' },
      { metric: 'APK + Web', label: 'Cross-Platform Storefront Preview' },
    ],
    cover_image: vyroCover,
    is_published: true,
    created_at: new Date().toISOString(),
  },
  {
    id: 'cs-formulax-pro',
    project_id: 'proj-formulax',
    title: 'FormulaX Pro Telemetry & Security Case Study',
    slug: 'formulax-pro-case-study',
    client_industry: 'Telemetry Analytics & Data Visualization',
    executive_summary:
      'Dark-glass telemetry interface organizing lap deltas, aerodynamic load panels, and pit-window calculations under verified access controls.',
    engineering_challenges:
      'Surfacing dense motorsport sector splits and thermal data cleanly without clutter while enforcing strict TypeScript schema integrity.',
    architecture_overview:
      'Modular TypeScript analytical models, Python processing concepts, dark glass dashboard components, and role-verified access checks.',
    measurable_impact: [
      { metric: 'Sector Deltas', label: 'Structured Lap & Pit Window UI' },
      { metric: 'Strict Types', label: 'Verified TypeScript Data Models' },
      { metric: 'Role-Gated', label: 'Security-Audited Delivery Bundle' },
    ],
    cover_image: formulaxCover,
    is_published: true,
    created_at: new Date().toISOString(),
  },
  {
    id: 'cs-3d-game-hud',
    project_id: 'proj-3d-game-ui',
    title: 'NITROX 3D & Interactive Game HUD System',
    slug: 'nitrox-3d-interactive-showcase-case-study',
    client_industry: '3D Assets & Interactive Game UI/UX',
    executive_summary:
      'Modular sci-fi tactical HUD component system paired with hard-surface 3D prop studies built for Unreal Engine, Unity, and interactive web views.',
    engineering_challenges:
      'Maintaining readable tactical overlays, sharp silhouettes, and low-latency transitions across wide desktop monitors and compact mobile touch screens.',
    architecture_overview:
      'Blender hard-surface renders integrated with Figma vector HUD layouts and reduced-motion-friendly interface transitions.',
    measurable_impact: [
      { metric: 'Modular HUD', label: 'Engine-Ready Menu & Inventory UI' },
      { metric: '3D Hard-Surface', label: 'Blender Prop & Lighting Studies' },
      { metric: 'Cross-Screen', label: 'Desktop & Touch Viewport Parity' },
    ],
    cover_image: roboticsCover,
    is_published: true,
    created_at: new Date().toISOString(),
  },
];

export const BASELINE_DEMO_PROJECTS: DemoProject[] = [
  {
    id: 'demo-ai-dash',
    title: 'AI Workflow & Analytics Command Center — DEMO',
    slug: 'ai-assistant-dashboard-demo',
    category: 'AI / ML & Full-Stack Interface',
    short_description:
      'Concept demonstration of an intelligent workflow assistant dashboard with prompt history, model analytics, and task automation panels.',
    full_description:
      'An agency concept demonstration exploring clean UI patterns for AI-assisted team productivity, telemetry charts, and data summarization.',
    cover_image: null,
    video_url: null,
    technologies: ['React', 'TypeScript', 'Tailwind CSS', 'Python', 'AI / ML Workflows'],
    demo_url: '/order?demo=ai-assistant-dashboard-demo',
    github_url: 'https://github.com/jmmadhusudhuoncz',
    badge_text: 'DEMO',
    is_featured: true,
    is_published: true,
    display_order: 1,
    created_at: new Date().toISOString(),
  },
  {
    id: 'demo-ecom',
    title: 'Multi-Vendor E-Commerce & Brand Storefront — DEMO',
    slug: 'e-commerce-application-demo',
    category: 'Web Commerce & Brand UX',
    short_description:
      'Concept storefront architecture demonstrating real-time cart state, multi-faceted product filtering, and responsive checkout flows.',
    full_description:
      'A demonstration of modern full-stack e-commerce patterns backed by PostgreSQL product catalogs, technical SEO, and responsive glass UI components.',
    cover_image: null,
    video_url: null,
    technologies: ['React', 'TypeScript', 'Tailwind CSS', 'Supabase', 'PostgreSQL', 'Technical SEO'],
    demo_url: '/order?demo=e-commerce-application-demo',
    github_url: 'https://github.com/jmmadhusudhuoncz',
    badge_text: 'DEMO',
    is_featured: true,
    is_published: true,
    display_order: 2,
    created_at: new Date().toISOString(),
  },
  {
    id: 'demo-3d-game',
    title: '3D Tactical Game HUD & Interactive Lobby — DEMO',
    slug: '3d-tactical-game-hud-demo',
    category: '3D / Game UI & Motion',
    short_description:
      'Interactive game lobby and tactical HUD concept showcasing 3D character/asset framing, mission selection, and sci-fi telemetry.',
    full_description:
      'Designed by our Creative / 3D / Game / UI-UX department to demonstrate high-contrast game menus, loadout screens, and 3D render integration.',
    cover_image: null,
    video_url: null,
    technologies: ['Blender 3D', 'Unreal Engine', 'Unity 3D', 'Game UI / HUD', 'Figma'],
    demo_url: '/order?demo=3d-tactical-game-hud-demo',
    github_url: 'https://github.com/jmmadhusudhuoncz',
    badge_text: 'DEMO',
    is_featured: true,
    is_published: true,
    display_order: 3,
    created_at: new Date().toISOString(),
  },
  {
    id: 'demo-android',
    title: 'Android & Installable PWA Client Super-App — DEMO',
    slug: 'android-application-ui-demo',
    category: 'Android & Mobile UX',
    short_description:
      'Mobile application interface concept showcasing ergonomic touch navigation, adaptive dark/light cards, and offline PWA states.',
    full_description:
      'A mobile-first UI/UX and Android application concept demonstrating clean hierarchy, smooth gesture transitions, and APK/PWA packaging readiness.',
    cover_image: null,
    video_url: null,
    technologies: ['Android & APK', 'UI/UX Systems', 'React', 'Supabase'],
    demo_url: '/order?demo=android-application-ui-demo',
    github_url: 'https://github.com/jmmadhusudhuoncz',
    badge_text: 'DEMO',
    is_featured: true,
    is_published: true,
    display_order: 4,
    created_at: new Date().toISOString(),
  },
];

export const BASELINE_SOLUTIONS: AgencySolution[] = [
  {
    id: 'sol-fullstack-seo',
    title: 'Enterprise Web, SaaS & Technical SEO Platforms',
    slug: 'enterprise-web-saas-seo-platforms',
    department: 'Programming & SEO',
    specialist_name: 'Madhu',
    target_audience: 'SaaS Teams, Startups & Digital Platforms',
    tagline: 'Custom React + Supabase Web Platforms Engineered for Search Visibility & Speed',
    summary:
      'Complete full-stack web applications, SaaS dashboards, and dynamic CMS websites built with strict TypeScript, PostgreSQL, and search-engine-optimized architectures.',
    description:
      'Complete full-stack web applications, SaaS dashboards, and dynamic CMS websites built with strict TypeScript, PostgreSQL, and search-engine-optimized architectures.',
    problem_solved:
      'Replaces slow, static, or hard-to-maintain websites with a fast, database-driven platform that ranks cleanly on search engines and scales with your business.',
    deliverables: [
      'Custom React + TypeScript Frontend & Responsive Mobile UI',
      'Normalized Supabase PostgreSQL Database & REST API Layer',
      'Technical SEO, Schema.org JSON-LD, OpenGraph & Sitemap Automation',
      'Role-Protected Admin CMS Panel for Live Content Updates',
    ],
    key_deliverables: [
      'Custom React + TypeScript Frontend & Responsive Mobile UI',
      'Normalized Supabase PostgreSQL Database & REST API Layer',
      'Technical SEO, Schema.org JSON-LD, OpenGraph & Sitemap Automation',
      'Role-Protected Admin CMS Panel for Live Content Updates',
    ],
    technologies: ['React', 'TypeScript', 'Vite', 'Tailwind CSS', 'Supabase', 'PostgreSQL', 'Technical SEO'],
    icon_name: 'Code2',
    cover_image: '/assets/agency/software-engineering.jpg',
    cta_label: 'Book with Programming & SEO',
    display_order: 1,
    is_featured: true,
    is_published: true,
  },
  {
    id: 'sol-3d-game-uiux',
    title: '3D Visualization, Game UI/UX & Interactive Product Systems',
    slug: '3d-visualization-game-ui-ux-systems',
    department: 'Founder & Creative / 3D / Game / UI/UX',
    specialist_name: 'Jibon',
    target_audience: 'Game Studios, Product Innovators & Interactive Brands',
    tagline: 'Immersive 3D Concept Models, Tactical Game HUDs & Glassmorphic Design Systems',
    summary:
      'High-impact 3D hard-surface modeling, interactive game UI/HUD design, architectural visualizations, and next-generation product interfaces.',
    description:
      'High-impact 3D hard-surface modeling, interactive game UI/HUD design, architectural visualizations, and next-generation product interfaces.',
    problem_solved:
      'Helps game studios, hardware innovators, and technology brands stand out with custom 3D spatial assets and intuitive, high-contrast user interfaces.',
    deliverables: [
      'Complete Figma UI/UX Design System & Interactive Prototypes',
      'Custom 3D Hard-Surface Models & High-Resolution Renders (Blender)',
      'Game HUD, Lobby, Inventory & Telemetry Interface Kits (Unreal/Unity Ready)',
      '3D Perspective Web Showcases & Choreographed Motion Systems',
    ],
    key_deliverables: [
      'Complete Figma UI/UX Design System & Interactive Prototypes',
      'Custom 3D Hard-Surface Models & High-Resolution Renders (Blender)',
      'Game HUD, Lobby, Inventory & Telemetry Interface Kits (Unreal/Unity Ready)',
      '3D Perspective Web Showcases & Choreographed Motion Systems',
    ],
    technologies: ['Figma', 'Blender 3D', 'Unreal Engine', 'Unity 3D', 'Game UI / HUD', 'UI/UX Systems', 'Framer Motion'],
    icon_name: 'Box',
    cover_image: '/assets/agency/3d-game-studio.jpg',
    cta_label: 'Book with Creative / 3D / UI-UX',
    display_order: 2,
    is_featured: true,
    is_published: true,
  },
  {
    id: 'sol-brand-marketing',
    title: 'Brand Identity, Graphic Design & Digital Growth Campaigns',
    slug: 'brand-identity-graphic-design-marketing',
    department: 'Marketing & Graphic Design',
    specialist_name: 'Rocky',
    target_audience: 'Consumer Brands, Businesses & Product Launches',
    tagline: 'Cohesive Visual Branding, Marketing Creative & Conversion-Driven Digital Assets',
    summary:
      'End-to-end brand identity design, social media campaign kits, product presentation graphics, and digital marketing visual systems.',
    description:
      'End-to-end brand identity design, social media campaign kits, product presentation graphics, and digital marketing visual systems.',
    problem_solved:
      'Eliminates fragmented brand visuals by establishing a unified, recognizable graphic identity across your website, social channels, and marketing campaigns.',
    deliverables: [
      'Brand Logo, Color Palette & Typography Style Guide',
      'High-Conversion Social Media & Digital Ad Creative Kits',
      'Product Showcase Banners, Pitch Deck Visuals & Infographics',
      'Source Vector & Raster Design Files (Illustrator, Photoshop, Figma)',
    ],
    key_deliverables: [
      'Brand Logo, Color Palette & Typography Style Guide',
      'High-Conversion Social Media & Digital Ad Creative Kits',
      'Product Showcase Banners, Pitch Deck Visuals & Infographics',
      'Source Vector & Raster Design Files (Illustrator, Photoshop, Figma)',
    ],
    technologies: ['Photoshop', 'Illustrator', 'Figma', 'Digital Marketing', 'Brand & Media Kits'],
    icon_name: 'Palette',
    cover_image: '/assets/agency/uiux-brand-design.jpg',
    cta_label: 'Book with Marketing & Graphics',
    display_order: 3,
    is_featured: true,
    is_published: true,
  },
  {
    id: 'sol-pm-cybersecurity',
    title: 'Cybersecurity Hardening, RLS Auditing & Managed Agile Delivery',
    slug: 'cybersecurity-rls-managed-delivery',
    department: 'Project Management & Cybersecurity',
    specialist_name: 'Bayazid',
    target_audience: 'Data-Sensitive Platforms & Multi-Role Systems',
    tagline: 'Zero-Trust Database Security, RBAC Access Control & Structured Milestone QA',
    summary:
      'Comprehensive security audits, Supabase Row-Level Security (RLS) policy engineering, multi-role authentication hardening, and end-to-end project management.',
    description:
      'Comprehensive security audits, Supabase Row-Level Security (RLS) policy engineering, multi-role authentication hardening, and end-to-end project management.',
    problem_solved:
      'Protects your application and client data against unauthorized access, broken access control, and injection risks while keeping delivery milestones on schedule.',
    deliverables: [
      'PostgreSQL Row-Level Security (RLS) Audit & Policy Implementation',
      'Multi-Role RBAC Authentication & Private Storage Bucket Hardening',
      'Input Validation, URL/SVG Sanitization & OWASP Security Review',
      'Dedicated Agile Sprint Tracking, Quotation Scoping & Release QA',
    ],
    key_deliverables: [
      'PostgreSQL Row-Level Security (RLS) Audit & Policy Implementation',
      'Multi-Role RBAC Authentication & Private Storage Bucket Hardening',
      'Input Validation, URL/SVG Sanitization & OWASP Security Review',
      'Dedicated Agile Sprint Tracking, Quotation Scoping & Release QA',
    ],
    technologies: ['Cybersecurity & RLS', 'RBAC & OAuth', 'Supabase', 'PostgreSQL', 'Agile Delivery'],
    icon_name: 'ShieldCheck',
    cover_image: '/assets/agency/robotics-cloud-network.jpg',
    cta_label: 'Book Security & PM Consultation',
    display_order: 4,
    is_featured: true,
    is_published: true,
  },
];

export const BASELINE_SERVICES: Service[] = [
  {
    id: 'srv-1-frontend',
    category_id: 'cat-a-development',
    category_label: 'A. Development',
    name: 'Frontend Development',
    slug: 'frontend-development',
    tagline: 'Responsive React, TypeScript & Modern Web Interfaces',
    short_description:
      'Fast, accessible websites and web applications built with React, TypeScript, HTML5, CSS3, and Tailwind CSS.',
    detailed_description:
      'Led by Mr. Madhu Sudhuon Barman (Programming & SEO), our frontend builds focus on clean component architecture, snappy page loads, zero layout shift, and consistent behavior across desktop, tablet, and Android devices.',
    icon_name: 'Layout',
    cover_image: nitroxCover,
    video_url: null,
    deliverables: [
      'Custom Responsive Desktop, Tablet & Android Mobile UI',
      'Modular React & TypeScript Component Architecture',
      'Interactive Framer Motion & 3D Perspective Sections',
      'Semantic HTML5, CSS3 & Accessibility Compliance',
    ],
    client_benefits: [
      'Faster page load times that keep visitors engaged on mobile and desktop',
      'Clean, typed codebase that is straightforward for future teams to maintain',
      'Consistent layouts with zero horizontal overflow across screen sizes',
    ],
    project_examples: ['NITROX Technology Platform', 'VYRO Sports'],
    starting_price: 'Custom Quotation Request',
    delivery_estimate: '1 – 3 Weeks',
    technologies: ['HTML5', 'CSS3', 'JavaScript', 'TypeScript', 'React', 'Vite', 'Tailwind CSS', 'Framer Motion'],
    process_steps: [
      { step: '01', title: 'UI Architecture & Scope', description: 'Structuring pages, responsive breakpoints, and reusable component tokens.' },
      { step: '02', title: 'Frontend Build', description: 'Developing clean TypeScript components with smooth, reduced-motion-safe motion.' },
      { step: '03', title: 'QA & Production Deploy', description: 'Testing across desktop and mobile viewports before launch.' },
    ],
    cta_label: 'Order Service',
    cta_href: '/order?service=Frontend+Development',
    display_order: 1,
    is_featured: true,
    is_published: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'srv-2-backend',
    category_id: 'cat-a-development',
    category_label: 'A. Development',
    name: 'Backend Development',
    slug: 'backend-development',
    tagline: 'Secure REST APIs, Server Logic, Authentication & Microservices',
    short_description:
      'Dependable backend APIs, server-side workflows, webhook pipelines, and role-based authentication systems.',
    detailed_description:
      'We design structured backend APIs, server endpoints, webhook integrations, and role-gated authentication layers using Node.js, TypeScript, Python, PostgreSQL, and Supabase.',
    icon_name: 'Server',
    cover_image: formulaxCover,
    video_url: null,
    deliverables: [
      'REST API Endpoints & Server-Side Business Logic',
      'Multi-Role Authentication (RBAC) & OAuth 2.0 Integration',
      'Input Validation, Rate Limiting & Security Hardening',
      'API Contracts & Integration Test Verification',
    ],
    client_benefits: [
      'Predictable API performance backed by strict input validation',
      'Clear separation between public endpoints and role-protected admin actions',
      'Ready-to-scale data pipelines without brittle third-party workarounds',
    ],
    project_examples: ['NITROX Technology Platform', 'FormulaX Pro'],
    starting_price: 'Custom Quotation Request',
    delivery_estimate: '2 – 4 Weeks',
    technologies: ['Node.js', 'TypeScript', 'Python', 'Supabase', 'PostgreSQL', 'REST APIs'],
    process_steps: [
      { step: '01', title: 'API Contract & Auth Design', description: 'Defining endpoints, data payloads, and role permission rules.' },
      { step: '02', title: 'Server Engineering', description: 'Building validated handlers, webhooks, and access guards.' },
      { step: '03', title: 'Load & Security Testing', description: 'Verifying authorization boundaries and response reliability.' },
    ],
    cta_label: 'Order Service',
    cta_href: '/order?service=Backend+Development',
    display_order: 2,
    is_featured: true,
    is_published: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'srv-3-fullstack',
    category_id: 'cat-a-development',
    category_label: 'A. Development',
    name: 'Full-Stack Development',
    slug: 'full-stack-web-development',
    tagline: 'End-to-End Web Applications, Admin Panels & Client Trackers',
    short_description:
      'Complete web applications combining React frontends, Supabase PostgreSQL databases, RBAC admin studios, and request trackers.',
    detailed_description:
      'Our flagship full-stack service connects polished public interfaces with real-time PostgreSQL databases, role-protected CMS dashboards, and secure file workflows—giving you a single cohesive web product.',
    icon_name: 'Code2',
    cover_image: nitroxCover,
    video_url: null,
    deliverables: [
      'Complete Full-Stack Web Application & Custom Admin Panel',
      'Secret-Protected Request Tracker & Order Workflow System',
      'PostgreSQL Database Schema & Row-Level Security (RLS)',
      'Cloud Storage Buckets & Production Deployment',
    ],
    client_benefits: [
      'Manage your site content, orders, and files directly from one admin panel',
      'End-to-end consistency between UI states, APIs, and database rules',
      'Single accountable engineering lead from blueprint through launch',
    ],
    project_examples: ['NITROX Technology Platform', 'VYRO Sports', 'FormulaX Pro'],
    starting_price: 'Custom Quotation Request',
    delivery_estimate: '3 – 6 Weeks',
    technologies: ['React', 'TypeScript', 'Node.js', 'Supabase', 'PostgreSQL', 'Tailwind CSS'],
    process_steps: [
      { step: '01', title: 'Full-Stack Blueprint', description: 'Modeling database schemas, UI flows, and RBAC roles.' },
      { step: '02', title: 'Integrated Engineering', description: 'Connecting frontend, backend, auth, and storage buckets.' },
      { step: '03', title: 'Security Audit & Launch', description: 'Verifying RLS policies and deploying to production.' },
    ],
    cta_label: 'Order Service',
    cta_href: '/order?service=Full-Stack+Development',
    display_order: 3,
    is_featured: true,
    is_published: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'srv-4-software',
    category_id: 'cat-a-development',
    category_label: 'A. Development',
    name: 'Software Development',
    slug: 'software-development',
    tagline: 'Custom Business Software, Internal Tools & Operations Systems',
    short_description:
      'Tailored business software, operations dashboards, telemetry tools, and workflow automation built around your requirements.',
    detailed_description:
      'We build custom software applications in TypeScript, Python, C++, and C# tailored to your team workflows, data processing needs, reporting exports, and security standards.',
    icon_name: 'Cpu',
    cover_image: formulaxCover,
    video_url: null,
    deliverables: [
      'Custom Software Architecture & Modular Source Code',
      'Role-Gated Operations & Analytics Dashboards',
      'Data Export, Reporting & Workflow Automation',
      'Technical Documentation & Handover Walkthrough',
    ],
    client_benefits: [
      'Eliminate repetitive manual spreadsheets and fragmented workflows',
      'Own clean, documented software tailored to your exact operational rules',
      'Verified core calculations backed by automated unit tests',
    ],
    project_examples: ['FormulaX Pro', 'NITROX Technology Platform'],
    starting_price: 'Custom Quotation Request',
    delivery_estimate: '4 – 8 Weeks',
    technologies: ['TypeScript', 'Python', 'C++', 'C#', 'React', 'PostgreSQL'],
    process_steps: [
      { step: '01', title: 'Requirements & Systems Spec', description: 'Mapping operational workflows and core data structures.' },
      { step: '02', title: 'Iterative Software Build', description: 'Engineering core modules with automated unit testing.' },
      { step: '03', title: 'QA & Release Packaging', description: 'Delivering verified builds and documented source code.' },
    ],
    cta_label: 'Order Service',
    cta_href: '/order?service=Software+Development',
    display_order: 4,
    is_featured: true,
    is_published: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'srv-5-android',
    category_id: 'cat-a-development',
    category_label: 'A. Development',
    name: 'Android Development',
    slug: 'android-development',
    tagline: 'Android Applications, APK/AAB Packaging & Installable Mobile PWAs',
    short_description:
      'Mobile-first Android applications, installable Progressive Web Apps (PWAs), and responsive mobile experiences.',
    detailed_description:
      'We craft responsive Android applications and installable PWAs built with Android Studio and modern web stacks—complete with offline caching, cloud sync, and clean APK/AAB release builds.',
    icon_name: 'Smartphone',
    cover_image: vyroCover,
    video_url: null,
    deliverables: [
      'Android Application Build & Signed APK / AAB Package',
      'Installable Progressive Web App (PWA) with Offline Support',
      'Thumb-First Mobile Navigation & Responsive Cards',
      'Cloud Authentication & Real-Time Data Sync',
    ],
    client_benefits: [
      'Smooth, responsive performance even on everyday mid-range Android devices',
      'Ready-to-distribute APK/AAB packages or instant browser-installable PWAs',
      'Consistent real-time sync with your central database and web platform',
    ],
    project_examples: ['Android & Installable PWA Client Super-App — DEMO', 'VYRO Sports'],
    starting_price: 'Custom Quotation Request',
    delivery_estimate: '3 – 5 Weeks',
    technologies: ['Android Studio', 'React', 'TypeScript', 'PWA', 'Supabase'],
    process_steps: [
      { step: '01', title: 'Mobile UX & Screen Architecture', description: 'Designing thumb-friendly mobile flows and screen states.' },
      { step: '02', title: 'App Build & Cloud Sync', description: 'Implementing mobile views, auth, and backend integration.' },
      { step: '03', title: 'APK Packaging & Device QA', description: 'Testing on Android viewports and packaging release builds.' },
    ],
    cta_label: 'Order Service',
    cta_href: '/order?service=Android+Development',
    display_order: 5,
    is_featured: true,
    is_published: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'srv-6-3d-game',
    category_id: 'cat-b-design-creative',
    category_label: 'B. Design & Creative',
    name: '3D Game Development',
    slug: '3d-game-development',
    tagline: 'Interactive 3D Game Systems, Tactical HUDs & Unity / Unreal Mechanics',
    short_description:
      'Interactive 3D gameplay prototypes, tactical game HUD/UI kits, lobby menus, and engine-ready Unity and Unreal systems.',
    detailed_description:
      'Led by Agency Founder Mr. Jibon Barman, we build interactive 3D game prototypes, responsive tactical HUDs, inventory menus, and clean engine-ready scenes for Unity, Unreal Engine, and WebGL.',
    icon_name: 'Gamepad2',
    cover_image: roboticsCover,
    video_url: null,
    deliverables: [
      'Interactive 3D Game Environments & Gameplay Prototypes',
      'Tactical Game HUD, Inventory & Mission Briefing UI Kits',
      'Engine-Ready Assets for Unity 3D & Unreal Engine',
      'Optimized Lighting, Shaders & Interactive Menus',
    ],
    client_benefits: [
      'Crisp, readable HUD and lobby interfaces tailored for player immersion',
      'Cleanly structured Unity/Unreal assets ready for production expansion',
      'Playable prototypes that help validate mechanics and pitch ideas early',
    ],
    project_examples: ['NITROX 3D & Interactive Game HUD System', '3D Tactical Game HUD & Interactive Lobby — DEMO'],
    starting_price: 'Custom Quotation Request',
    delivery_estimate: '3 – 6 Weeks',
    technologies: ['Unity', 'Unreal Engine', 'C#', 'C++', 'Blender', 'Figma'],
    process_steps: [
      { step: '01', title: 'Game Design & HUD Blueprint', description: 'Defining core mechanics, scene layout, and player HUD.' },
      { step: '02', title: '3D Asset & Engine Integration', description: 'Importing 3D models, scripting logic, and interactive menus.' },
      { step: '03', title: 'Playtest & Build Export', description: 'Tuning frame pacing and delivering clean project packages.' },
    ],
    cta_label: 'Order Service',
    cta_href: '/order?service=3D+Game+Development',
    display_order: 6,
    is_featured: true,
    is_published: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'srv-7-3d-modeling',
    category_id: 'cat-b-design-creative',
    category_label: 'B. Design & Creative',
    name: '3D Modeling',
    slug: '3d-modeling',
    tagline: 'Hard-Surface 3D Modeling, Smart-City Concepts & Product Visualization',
    short_description:
      'Detailed 3D modeling in Blender, architectural and smart-city concepts, hard-surface assets, and studio product renders.',
    detailed_description:
      'Our 3D studio crafts custom hard-surface models, architectural concepts like CZ Disaster Defense City, photorealistic product visualizations, and lightweight GLB/FBX assets ready for web or game engines.',
    icon_name: 'Box',
    cover_image: czCityCover,
    video_url: null,
    deliverables: [
      'Custom 3D Models & Spatial Scenes (.blend, .fbx, .glb)',
      'Smart-City & Architectural 3D Concept Visualizations',
      'High-Resolution Multi-Angle Product & Environment Renders',
      'PBR Materials, UV Unwrapping & Studio Lighting Setup',
    ],
    client_benefits: [
      'Present physical products or architectural ideas clearly before manufacturing',
      'Clean topology and PBR texturing ready for Blender, Unreal, or Three.js',
      'High-resolution stills and turntables formatted for web and pitch decks',
    ],
    project_examples: ['CZ Disaster Defense City', 'NITROX 3D & Interactive Game HUD System'],
    starting_price: 'Custom Quotation Request',
    delivery_estimate: '1 – 4 Weeks',
    technologies: ['Blender', 'Unreal Engine', 'Unity', 'Adobe After Effects'],
    process_steps: [
      { step: '01', title: 'Concept & 3D Blocking', description: 'Establishing 3D proportions, topology, and camera framing.' },
      { step: '02', title: 'Detailing, Materials & Lighting', description: 'Applying PBR shaders, textures, and balanced lighting.' },
      { step: '03', title: 'High-Res Render & Export', description: 'Delivering 3D source files and rendered visual packs.' },
    ],
    cta_label: 'Order Service',
    cta_href: '/order?service=3D+Modeling',
    display_order: 7,
    is_featured: true,
    is_published: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'srv-8-ai-ml',
    category_id: 'cat-c-ai-technology',
    category_label: 'C. AI & Technology',
    name: 'AI & Machine Learning',
    slug: 'ai-machine-learning',
    tagline: 'AI Workflow Integration, Python ML Pipelines, Computer Vision & Automation',
    short_description:
      'Practical AI API integration, Python machine learning workflows, computer vision tools, and smart business automation.',
    detailed_description:
      'We help teams integrate AI capabilities responsibly into real software—building Python data pipelines, computer vision workflows with OpenCV, and clean web dashboards with human-in-the-loop controls.',
    icon_name: 'BrainCircuit',
    cover_image: formulaxCover,
    video_url: null,
    deliverables: [
      'AI & Machine Learning API / Workflow Integration',
      'Python Data Processing, Analytics & Computer Vision Scripts',
      'Interactive AI Command Center & Telemetry UI',
      'Security-Audited Server Proxy & Data Pipeline Architecture',
    ],
    client_benefits: [
      'Automate repetitive classification, summarization, and inspection tasks',
      'Keep private API keys and user data secured on server-side boundaries',
      'Practical workflows built for reliability rather than brittle demos',
    ],
    project_examples: ['AI Workflow & Analytics Command Center — DEMO', 'FormulaX Pro'],
    starting_price: 'Custom Quotation Request',
    delivery_estimate: '2 – 5 Weeks',
    technologies: ['Python', 'TensorFlow', 'PyTorch', 'OpenCV', 'TypeScript', 'Supabase'],
    process_steps: [
      { step: '01', title: 'Use-Case & Data Evaluation', description: 'Defining automation goals, inputs, and validation checks.' },
      { step: '02', title: 'Pipeline & Dashboard Build', description: 'Developing Python/TypeScript workflows and UI controls.' },
      { step: '03', title: 'Validation & Handover', description: 'Testing model outputs, fallback behavior, and security guards.' },
    ],
    cta_label: 'Order Service',
    cta_href: '/order?service=AI+%26+Machine+Learning',
    display_order: 8,
    is_featured: true,
    is_published: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'srv-9-graphic-design',
    category_id: 'cat-b-design-creative',
    category_label: 'B. Design & Creative',
    name: 'Graphic Design',
    slug: 'graphic-design',
    tagline: 'Brand Visual Identity, Logo Systems, Marketing Kits & Campaign Graphics',
    short_description:
      'Distinctive brand identity systems, logos, social media campaign visuals, product showcase banners, and print-ready artwork.',
    detailed_description:
      'Led by Mr. Rocky Chondor Dash (Marketing & Graphic Design), we design cohesive logos, color systems, social campaign packs, and crisp vector/raster assets tailored to your audience.',
    icon_name: 'Palette',
    cover_image: vyroCover,
    video_url: null,
    deliverables: [
      'Logo Design, Brand Color Palette & Typography Guidelines',
      'Social Media Campaign Graphics & Digital Ad Creative Kits',
      'Product Showcase Banners, Pitch Deck Visuals & Posters',
      'Editable Source Files (Photoshop, Illustrator, CorelDRAW)',
    ],
    client_benefits: [
      'Stand out with a unified visual identity across web, print, and social feeds',
      'Receive scalable vector files and organized templates for rapid reuse',
      'Clear hierarchy and contrast designed to earn immediate attention',
    ],
    project_examples: ['VYRO Sports', 'NITROX Technology Brand Identity'],
    starting_price: 'Custom Quotation Request',
    delivery_estimate: '3 – 10 Days',
    technologies: ['Adobe Photoshop', 'Adobe Illustrator', 'CorelDRAW', 'Canva', 'Figma'],
    process_steps: [
      { step: '01', title: 'Brand & Visual Brief', description: 'Aligning on brand voice, target audience, and visual tone.' },
      { step: '02', title: 'Concept & Graphic Creation', description: 'Crafting vector logos, campaign layouts, and brand assets.' },
      { step: '03', title: 'Multi-Format Export', description: 'Delivering print-ready, web-optimized, and editable source files.' },
    ],
    cta_label: 'Order Service',
    cta_href: '/order?service=Graphic+Design',
    display_order: 9,
    is_featured: true,
    is_published: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'srv-10-ui-ux',
    category_id: 'cat-b-design-creative',
    category_label: 'B. Design & Creative',
    name: 'UI/UX Design',
    slug: 'ui-ux-design',
    tagline: 'Figma Design Systems, Interactive Prototypes & Web / Mobile Product UX',
    short_description:
      'User-centered UI/UX design in Figma, interactive clickable prototypes, reusable design systems, and clean developer handoff.',
    detailed_description:
      'Collaboratively shaped by Mr. Jibon Barman and Mr. Rocky Chondor Dash, our UI/UX process turns complex product workflows into intuitive, accessible web and mobile interfaces.',
    icon_name: 'Layers',
    cover_image: nitroxCover,
    video_url: null,
    deliverables: [
      'Complete Figma UI/UX Design System & Component Library',
      'Interactive Clickable Desktop & Mobile Prototypes',
      'User Journey Maps, Wireframes & Information Architecture',
      'Developer Handoff Specs with Responsive Breakpoints',
    ],
    client_benefits: [
      'Validate user flows and catch usability friction before engineering begins',
      'Consistent spacing, typography, and component states across every screen',
      'Clean Figma handoff that speeds up frontend implementation',
    ],
    project_examples: ['NITROX Technology Platform', 'VYRO Sports', 'FormulaX Pro'],
    starting_price: 'Custom Quotation Request',
    delivery_estimate: '1 – 3 Weeks',
    technologies: ['Figma', 'Framer Motion', 'Adobe Photoshop', 'Adobe Illustrator'],
    process_steps: [
      { step: '01', title: 'UX Research & Wireframing', description: 'Mapping user journeys, screen hierarchy, and key flows.' },
      { step: '02', title: 'High-Fidelity Figma UI', description: 'Designing reusable components, color tokens, and screen states.' },
      { step: '03', title: 'Prototype & Dev Handoff', description: 'Delivering clickable prototypes and inspection specifications.' },
    ],
    cta_label: 'Order Service',
    cta_href: '/order?service=UI%2FUX+Design',
    display_order: 10,
    is_featured: true,
    is_published: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'srv-11-robotics',
    category_id: 'cat-e-engineering',
    category_label: 'E. Engineering',
    name: 'Robotics Engineering',
    slug: 'robotics-engineering',
    tagline: 'Embedded Systems, Arduino/C++ Control Logic & Hardware/Software Prototyping',
    short_description:
      'Robotics control architecture, Arduino and C/C++ embedded firmware prototyping, sensor telemetry UIs, and 3D chassis modeling.',
    detailed_description:
      'We bridge embedded C/C++ firmware, KiCad schematics, real-time web telemetry dashboards, and 3D mechanical modeling in Blender for robotics R&D and smart-system prototypes.',
    icon_name: 'Rocket',
    cover_image: roboticsCover,
    video_url: null,
    deliverables: [
      'Embedded Control Logic & Firmware (C / C++ / Arduino / PlatformIO)',
      '3D Mechanical & Structural Prototype Modeling (Blender)',
      'Live Sensor Telemetry & Command Dashboard UI',
      'Schematic Overview & Engineering Documentation',
    ],
    client_benefits: [
      'Unified hardware-to-dashboard workflow linking sensors with live web telemetry',
      'Clear mechanical 3D visualizations prior to physical fabrication',
      'Modular firmware structured cleanly for iterative testing',
    ],
    project_examples: ['CZ Disaster Defense City', 'FormulaX Pro'],
    starting_price: 'Custom Quotation Request',
    delivery_estimate: '2 – 6 Weeks',
    technologies: ['Arduino IDE', 'PlatformIO', 'KiCad', 'ROS', 'C++', 'Blender'],
    process_steps: [
      { step: '01', title: 'System & Sensor Spec', description: 'Defining hardware constraints, actuators, and telemetry formats.' },
      { step: '02', title: 'Firmware & 3D Prototype', description: 'Writing embedded control code and modeling 3D enclosures.' },
      { step: '03', title: 'Telemetry & Verification', description: 'Connecting command interfaces and testing reliability.' },
    ],
    cta_label: 'Order Service',
    cta_href: '/order?service=Robotics+Engineering',
    display_order: 11,
    is_featured: true,
    is_published: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'srv-12-cloud',
    category_id: 'cat-e-engineering',
    category_label: 'E. Cloud & Infrastructure',
    name: 'Cloud Computing',
    slug: 'cloud-computing',
    tagline: 'Cloud Architecture, Edge CDN, Networking & Automated Deployment Pipelines',
    short_description:
      'Reliable cloud infrastructure, CI/CD pipelines, Cloudflare edge routing, SSL/TLS networking, and hardened storage environments.',
    detailed_description:
      'We configure and harden production cloud environments—combining Cloudflare DNS/CDN routing, Nginx reverse proxies, automated GitHub CI/CD deploys, and public/private storage buckets.',
    icon_name: 'Cloud',
    cover_image: null,
    video_url: null,
    deliverables: [
      'Cloud Infrastructure, DNS & Edge CDN Architecture Setup',
      'Automated CI/CD Deployment Pipelines & HTTPS / TLS Security',
      'Public & Private Cloud Storage Bucket Architecture',
      'Access Control, Environment & Resilience Hardening',
    ],
    client_benefits: [
      'Low-latency global asset delivery powered by edge caching and HTTPS/TLS',
      'Repeatable automated deployments without fragile manual server uploads',
      'Strict isolation between public media assets and private client files',
    ],
    project_examples: ['NITROX Technology Platform', 'FormulaX Pro'],
    starting_price: 'Custom Quotation Request',
    delivery_estimate: '1 – 3 Weeks',
    technologies: ['Cloudflare', 'Nginx', 'Docker', 'HTTPS / TLS', 'Supabase', 'GitHub'],
    process_steps: [
      { step: '01', title: 'Cloud & Network Blueprint', description: 'Designing DNS topology, compute tiers, and security boundaries.' },
      { step: '02', title: 'Provisioning & CI/CD', description: 'Configuring cloud services, SSL, CDN, and automated deploys.' },
      { step: '03', title: 'Resilience Verification', description: 'Validating latency, access policies, and failover behavior.' },
    ],
    cta_label: 'Get Quote',
    cta_href: '/order?service=Cloud+Computing',
    display_order: 12,
    is_featured: true,
    is_published: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'srv-13-digital-marketing',
    category_id: 'cat-d-digital-business',
    category_label: 'D. Growth & Marketing',
    name: 'Digital Marketing',
    slug: 'digital-marketing',
    tagline: 'Multi-Channel Campaigns, Audience Growth & Conversion-Focused Creative',
    short_description:
      'Targeted digital marketing strategies, social media campaign execution, ad creative systems, and funnel analytics.',
    detailed_description:
      'Led by Mr. Rocky Chondor Dash (Marketing & Graphic Design), we pair strategic audience positioning with cohesive campaign visuals and analytics tracking to turn attention into qualified leads.',
    icon_name: 'TrendingUp',
    cover_image: vyroCover,
    video_url: null,
    deliverables: [
      'Multi-Channel Digital Campaign & Launch Strategy',
      'High-Conversion Social Media & Display Ad Creative Kits',
      'Landing Page Messaging & Conversion Funnel Alignment',
      'Google Analytics (GA4) Attribution & Performance Reporting',
    ],
    client_benefits: [
      'Consistent brand messaging and visuals across every social and ad channel',
      'Clear visibility into which campaigns drive real inquiries and orders',
      'Creative assets formatted cleanly for modern mobile feeds and web placements',
    ],
    project_examples: ['VYRO Sports', 'NITROX Technology Platform'],
    starting_price: 'Custom Quotation Request',
    delivery_estimate: '1 – 4 Weeks',
    technologies: ['Google Analytics', 'Semrush', 'Adobe Photoshop', 'Canva', 'Figma'],
    process_steps: [
      { step: '01', title: 'Audience & Funnel Review', description: 'Clarifying campaign goals, target personas, and messaging hooks.' },
      { step: '02', title: 'Campaign & Creative Rollout', description: 'Producing ad visuals, landing alignment, and tracking tags.' },
      { step: '03', title: 'Analytics & Refinement', description: 'Reviewing conversion metrics and optimizing active campaigns.' },
    ],
    cta_label: 'Get Quote',
    cta_href: '/order?service=Digital+Marketing',
    display_order: 13,
    is_featured: true,
    is_published: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'srv-14-seo',
    category_id: 'cat-d-digital-business',
    category_label: 'D. Growth & Marketing',
    name: 'SEO',
    slug: 'seo',
    tagline: 'Technical SEO Architecture, Schema.org JSON-LD & Core Web Vitals Optimization',
    short_description:
      'Technical search engineering, semantic HTML structure, Schema.org JSON-LD markup, keyword architecture, and search indexing.',
    detailed_description:
      'Led by Mr. Madhu Sudhuon Barman (Programming & SEO), we engineer search-friendly site architectures with clean canonical URLs, Schema.org structured data, fast Core Web Vitals, and Search Console verification.',
    icon_name: 'Globe',
    cover_image: nitroxCover,
    video_url: null,
    deliverables: [
      'Technical SEO Audit, Crawlability & Canonical URL Fixes',
      'Schema.org JSON-LD Structured Data & OpenGraph Cards',
      'Core Web Vitals Speed & Semantic Content Optimization',
      'Google Search Console, Sitemap.xml & Keyword Mapping',
    ],
    client_benefits: [
      'Stronger organic discoverability built directly into your site code and metadata',
      'Rich search snippets with clean OpenGraph and JSON-LD structured data',
      'Sustainable search health without spammy tactics or keyword stuffing',
    ],
    project_examples: ['NITROX Technology Platform', 'VYRO Sports'],
    starting_price: 'Custom Quotation Request',
    delivery_estimate: '1 – 3 Weeks',
    technologies: ['Google Search Console', 'Ahrefs', 'Semrush', 'Google Analytics', 'HTML5'],
    process_steps: [
      { step: '01', title: 'Technical Crawl & Keyword Audit', description: 'Identifying indexing gaps, metadata issues, and search intent.' },
      { step: '02', title: 'On-Page & Schema Implementation', description: 'Deploying structured data, clean headings, and speed fixes.' },
      { step: '03', title: 'Search Console Monitoring', description: 'Verifying sitemap coverage, Core Web Vitals, and rankings.' },
    ],
    cta_label: 'Get Quote',
    cta_href: '/order?service=SEO',
    display_order: 14,
    is_featured: true,
    is_published: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'srv-15-database',
    category_id: 'cat-a-development',
    category_label: 'A. Development',
    name: 'Database Management',
    slug: 'database-management',
    tagline: 'PostgreSQL / Supabase Schema Architecture, RLS Security & Query Optimization',
    short_description:
      'Normalized PostgreSQL and Supabase database modeling, zero-trust Row-Level Security (RLS) policies, migrations, and query tuning.',
    detailed_description:
      'Jointly engineered by our Programming & SEO and Project Management & Cybersecurity leads, we design dependable relational schemas with clean SQL migrations and strict Row-Level Security.',
    icon_name: 'Database',
    cover_image: null,
    video_url: null,
    deliverables: [
      'Normalized PostgreSQL / Supabase Relational Schema & Migrations',
      'Zero-Trust Row-Level Security (RLS) Policy Engineering',
      'Role-Based Access Control (RBAC) & SQL Helper Functions',
      'Indexing, Query Performance Tuning & Backup Strategy',
    ],
    client_benefits: [
      'Protect user, order, and business records at the database row level',
      'Eliminate slow queries and inconsistent schema updates with idempotent migrations',
      'Audit-ready role separation between guests, clients, and department admins',
    ],
    project_examples: ['NITROX Technology Platform', 'FormulaX Pro'],
    starting_price: 'Custom Quotation Request',
    delivery_estimate: '1 – 3 Weeks',
    technologies: ['PostgreSQL', 'Supabase', 'SQL', 'Firebase', 'Docker'],
    process_steps: [
      { step: '01', title: 'Relational Data Modeling', description: 'Designing normalized tables, foreign keys, and constraints.' },
      { step: '02', title: 'RLS & Security Hardening', description: 'Enforcing per-role and per-client data isolation rules.' },
      { step: '03', title: 'Migration & Audit Verification', description: 'Testing SQL migrations and query execution speed.' },
    ],
    cta_label: 'Get Quote',
    cta_href: '/order?service=Database+Management',
    display_order: 15,
    is_featured: true,
    is_published: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'srv-16-video-editing',
    category_id: 'cat-b-design-creative',
    category_label: 'B. Design & Creative',
    name: 'Video Editing',
    slug: 'video-editing',
    tagline: 'Commercial Video Editing, Motion Graphics, Product Showreels & Social Cuts',
    short_description:
      'Crisp commercial video editing, software and 3D product showreels, motion typography, color grading, and social video cuts.',
    detailed_description:
      'Our creative media team edits product walkthrough reels, brand promo videos, animated kinetic titles, and color-graded social cuts optimized for fast, sharp playback across web and mobile.',
    icon_name: 'Video',
    cover_image: roboticsCover,
    video_url: null,
    deliverables: [
      'Edited Product Demos, Brand Commercials & Agency Showreels',
      'Custom Motion Graphics, Lower Thirds & Kinetic Typography',
      'Color Grading, Sound Mixing & Audio Mastering',
      'Web-Optimized MP4 / WebM & Multi-Aspect Social Exports',
    ],
    client_benefits: [
      'Showcase software, 3D builds, and physical products clearly in seconds',
      'Lightweight web/mobile video exports that load fast without buffering',
      'Consistent color grading and motion language matched to your brand',
    ],
    project_examples: ['NITROX Technology Platform', 'VYRO Sports'],
    starting_price: 'Custom Quotation Request',
    delivery_estimate: '3 – 10 Days',
    technologies: ['Adobe Premiere Pro', 'Adobe After Effects', 'DaVinci Resolve', 'CapCut'],
    process_steps: [
      { step: '01', title: 'Storyboard & Script Alignment', description: 'Structuring pacing, visual story beats, and brand tone.' },
      { step: '02', title: 'Editing, Motion & Color Grade', description: 'Cutting footage, adding motion titles, and balancing audio.' },
      { step: '03', title: 'Review & Multi-Format Export', description: 'Delivering master renders and lightweight web/mobile cuts.' },
    ],
    cta_label: 'Get Quote',
    cta_href: '/order?service=Video+Editing',
    display_order: 16,
    is_featured: true,
    is_published: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
];

export const BASELINE_DEPARTMENTS: Department[] = [
  {
    id: 'dept-jibon',
    name: 'Founder & Creative / 3D / Game / UI/UX',
    slug: 'creative-3d-game-uiux',
    tagline: 'Led by Jibon — 3D Modeling, Game UI/HUD, Interactive Motion & Product UI/UX',
    description:
      'Directs agency creative vision, glassmorphic UI/UX design systems, hard-surface 3D modeling in Blender, and interactive game UI concepts for Unreal, Unity, and web.',
    icon_name: 'Box',
    accent_color: '#B7FF00',
    capabilities: [
      'UI/UX Design Systems & Figma Prototyping',
      'Hard-Surface 3D Modeling & Architectural Visualization',
      'Tactical Game HUD, Menu & Interactive UI Concepts',
      '3D Web Motion & Choreographed Brand Experiences',
    ],
    technologies: ['Figma', 'Blender 3D', 'Unreal Engine', 'Unity 3D', 'Game UI / HUD', 'Framer Motion'],
    active_focus: '3D Spatial Assets, Game UI & Product Design Systems',
    display_order: 1,
    is_published: true,
    created_at: new Date().toISOString(),
  },
  {
    id: 'dept-madhu',
    name: 'Programming & Technical SEO',
    slug: 'programming-and-seo',
    tagline: 'Led by Madhu — Full-Stack Web Engineering, Supabase PostgreSQL & Technical SEO',
    description:
      'Architects production React and TypeScript web applications, normalized Supabase PostgreSQL databases, REST APIs, and search-engine-optimized digital platforms.',
    icon_name: 'Code2',
    accent_color: '#164BFF',
    capabilities: [
      'Full-Stack React, TypeScript & Vite Web Applications',
      'Supabase PostgreSQL Schemas & Cloud Storage Pipelines',
      'Technical SEO, Schema.org JSON-LD & Core Web Vitals',
      'Custom Software, Python Automation & AI/ML Integration',
    ],
    technologies: ['React', 'TypeScript', 'JavaScript', 'Python', 'Supabase', 'PostgreSQL', 'Technical SEO'],
    active_focus: 'Full-Stack Web Platforms & Search Performance',
    display_order: 2,
    is_published: true,
    created_at: new Date().toISOString(),
  },
  {
    id: 'dept-rocky',
    name: 'Marketing & Graphic Design',
    slug: 'marketing-and-graphic-design',
    tagline: 'Led by Rocky — Brand Visual Identity, Graphic Systems & Digital Marketing',
    description:
      'Creates distinctive brand visual identities, high-conversion marketing graphics, social media campaign kits, and product presentation media.',
    icon_name: 'Palette',
    accent_color: '#B7FF00',
    capabilities: [
      'Brand Identity, Logo & Visual Style Guidelines',
      'Digital Marketing Strategy & Social Media Campaign Kits',
      'Product Showcase Graphics, Banners & Pitch Deck Media',
      'High-Resolution Vector & Raster Asset Production',
    ],
    technologies: ['Photoshop', 'Illustrator', 'Figma', 'Digital Marketing', 'Brand & Media Kits'],
    active_focus: 'Brand Growth, Campaign Creative & Visual Identity',
    display_order: 3,
    is_published: true,
    created_at: new Date().toISOString(),
  },
  {
    id: 'dept-bayazid',
    name: 'Project Management & Cybersecurity',
    slug: 'project-management-and-cybersecurity',
    tagline: 'Led by Bayazid — Agile Delivery, RLS Security Auditing & Quality Assurance',
    description:
      'Oversees client orders, milestone scoping, application security hardening, PostgreSQL Row-Level Security (RLS) policy auditing, and verified deliverable releases.',
    icon_name: 'Rocket',
    accent_color: '#164BFF',
    capabilities: [
      'Agile Project Management, Quotation Scoping & Milestone QA',
      'PostgreSQL Row-Level Security (RLS) & RBAC Auditing',
      'Input Validation, URL/SVG Sanitization & Security Reviews',
      'Secure Request Tracker File Delivery & Release Coordination',
    ],
    technologies: ['Cybersecurity & RLS', 'RBAC & OAuth', 'Supabase', 'PostgreSQL', 'Agile Delivery'],
    active_focus: 'Zero-Trust Application Security & Client Delivery',
    display_order: 4,
    is_published: true,
    created_at: new Date().toISOString(),
  },
];

export const BASELINE_EXPERIENCE_MILESTONES: ExperienceMilestone[] = [
  {
    id: 'exp-1',
    title: 'Core Engineering & Creative Foundations',
    period_label: 'Phase 01 • Foundation',
    description:
      'Established NITROX Technology core capabilities across programming languages (TypeScript, JavaScript, Python, C++, C#), UI/UX design systems, and 3D concept modeling.',
    category: 'Agency Foundation',
    icon: 'Compass',
    image_url: '/assets/agency/about-agency.jpg',
    display_order: 1,
    is_published: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'exp-2',
    title: 'Full-Stack Web & Technical SEO Architecture',
    period_label: 'Phase 02 • Programming & SEO',
    description:
      'Engineered production React + TypeScript web applications backed by Supabase PostgreSQL, technical SEO structured data, and fast Core Web Vitals.',
    category: 'Programming & SEO',
    icon: 'Code2',
    image_url: '/assets/agency/software-engineering.jpg',
    display_order: 2,
    is_published: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'exp-3',
    title: '3D Spatial Modeling, Game UI & Smart City Concepts',
    period_label: 'Phase 03 • 3D / Game / UI-UX',
    description:
      'Developed hard-surface 3D architectural models including CZ Disaster Defense City, tactical game HUD interfaces, and interactive 3D coverflow/orbital web components.',
    category: 'Creative / 3D / Game',
    icon: 'Layers',
    image_url: '/assets/agency/3d-game-studio.jpg',
    display_order: 3,
    is_published: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'exp-4',
    title: 'Brand Identity, Graphic Systems & Digital Commerce',
    period_label: 'Phase 04 • Marketing & Graphics',
    description:
      'Expanded agency deliverables into cohesive brand identity kits, athletic commerce platforms like VYRO Sports, and high-conversion marketing visuals.',
    category: 'Marketing & Design',
    icon: 'BrainCircuit',
    image_url: '/assets/agency/uiux-brand-design.jpg',
    display_order: 4,
    is_published: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'exp-5',
    title: 'Four-Department Agency & RBAC Client Platform',
    period_label: 'Phase 05 • Security & Agency Scale',
    description:
      'Structured NITROX Technology into four specialized departments led by Jibon, Madhu, Rocky, and Bayazid with an integrated Guest Order & Request Tracker and 4-Role RBAC Admin Studio.',
    category: 'PM & Cybersecurity',
    icon: 'Rocket',
    image_url: '/assets/agency/robotics-cloud-network.jpg',
    display_order: 5,
    is_published: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
];

export const BASELINE_CERTIFICATES: Certificate[] = [];

export const BASELINE_ACHIEVEMENTS: Achievement[] = [
  {
    id: 'ach-1',
    title: 'Four-Department International Agency Architecture',
    category: 'Agency Structure',
    metric_label: '4 Specialized Departments',
    description:
      'Unified Creative/3D/Game/UI-UX, Programming & SEO, Marketing & Graphic Design, and Project Management & Cybersecurity into one collaborative platform.',
    date_label: '2025',
    icon: 'Rocket',
    is_verified: true,
    display_order: 1,
    is_published: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'ach-2',
    title: 'Multi-Domain Agency Project Library & Concept Demos',
    category: 'Project Delivery',
    metric_label: '5 Real + 4 Demo Showcases',
    description:
      'Published full case studies with multi-image galleries, assigned department specialists, and downloadable packages across web, 3D, commerce, and telemetry.',
    date_label: '2025',
    icon: 'Layers',
    is_verified: true,
    display_order: 2,
    is_published: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'ach-3',
    title: 'Zero-Trust RLS & 4-Role RBAC Admin Studio',
    category: 'Security & Engineering',
    metric_label: '4 Role-Gated Admin Accounts',
    description:
      'Implemented individual Gmail role-based access control, authenticated Client Dashboard order tracking, and signed-URL deliverable vaults on Supabase.',
    date_label: '2025',
    icon: 'Cpu',
    is_verified: true,
    display_order: 3,
    is_published: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
];

export const BASELINE_FAQS: FaqItem[] = [
  {
    id: 'faq-1',
    category_id: 'fc-services',
    category_name: 'Agency Departments',
    question: 'How is NITROX Technology organized across its four departments?',
    answer:
      'NITROX Technology operates through four specialized departments: (1) Founder & Creative / 3D / Game / UI-UX led by Jibon, (2) Programming & SEO led by Madhu, (3) Marketing & Graphic Design led by Rocky, and (4) Project Management & Cybersecurity led by Bayazid.',
    display_order: 1,
    is_published: true,
  },
  {
    id: 'faq-2',
    category_id: 'fc-ordering',
    category_name: 'Ordering & Booking',
    question: 'How do I book a service, choose a specialist, or request a quotation?',
    answer:
      'Visit our Order & Book page (/order) to select a service or reference demo project, choose your preferred NITROX specialist (and preview their skills and projects before submitting), upload reference files, set your budget and deadline, and request a formal quotation.',
    display_order: 2,
    is_published: true,
  },
  {
    id: 'faq-3',
    category_id: 'fc-portal',
    category_name: 'Request Tracking',
    question: 'How do I track my order progress and download completed project files?',
    answer:
      'Open the Track Request page (/track) using the private Reference Code and Tracking Secret generated immediately when you submitted your order, booking, or custom brief—no account or password required. You can view live progress, review quotations, and download deliverables directly.',
    display_order: 3,
    is_published: true,
  },
  {
    id: 'faq-4',
    category_id: 'fc-collab',
    category_name: 'International Clients',
    question: 'Do you work with both Bangladesh and international clients?',
    answer:
      'Yes. NITROX Technology is based in Bangladesh and collaborates with startups, enterprises, and creative teams globally with transparent milestone tracking and English communication.',
    display_order: 4,
    is_published: true,
  },
  {
    id: 'faq-5',
    category_id: 'fc-delivery',
    category_name: 'Security & Admin CMS',
    question: 'How does NITROX Technology secure client applications and admin panels?',
    answer:
      'Our Project Management & Cybersecurity department enforces PostgreSQL Row-Level Security (RLS), role-based access control (RBAC), input and SVG sanitization, and private cloud storage buckets with time-limited signed URLs.',
    display_order: 5,
    is_published: true,
  },
  {
    id: 'faq-6',
    category_id: 'fc-support',
    category_name: 'Maintenance',
    question: 'Do you provide post-launch maintenance, SEO updates, and ongoing support?',
    answer:
      'Yes. Stage 07 of our agency workflow covers continuous maintenance, technical SEO monitoring, security updates, marketing creative refreshes, and iterative feature expansions after launch.',
    display_order: 6,
    is_published: true,
  },
];
