import type { SiteSettings } from '../types/database';

export type CustomContentPageTarget =
  | 'home'
  | 'about'
  | 'services'
  | 'solutions'
  | 'development'
  | 'skills'
  | 'projects'
  | 'team'
  | 'contact'
  | 'order'
  | 'global';

export interface CustomContentBlock {
  id: string;
  section_key: string;
  page_target: CustomContentPageTarget;
  eyebrow: string;
  title: string;
  body: string;
  cta_label?: string | null;
  cta_href?: string | null;
  display_order: number;
  is_published: boolean;
}

export interface WhyChooseItem {
  id: string;
  title: string;
  description: string;
}

export interface WebsiteContentConfig {
  hero_eyebrow: string;
  hero_headline: string;
  hero_subheadline: string;
  hero_primary_cta: string;
  hero_secondary_cta: string;
  agency_intro_eyebrow: string;
  agency_intro_heading: string;
  agency_intro_body: string;
  about_page_eyebrow: string;
  about_page_title: string;
  about_page_subtitle: string;
  mission_heading: string;
  mission_body: string;
  vision_heading: string;
  vision_body: string;
  why_choose_eyebrow: string;
  why_choose_heading: string;
  why_choose_subtitle: string;
  why_choose_items: WhyChooseItem[];
  departments_eyebrow: string;
  departments_heading: string;
  departments_subtitle: string;
  services_eyebrow: string;
  services_heading: string;
  services_subtitle: string;
  projects_eyebrow: string;
  projects_heading: string;
  projects_subtitle: string;
  team_eyebrow: string;
  team_heading: string;
  team_subtitle: string;
  tech_tools_eyebrow: string;
  tech_tools_heading: string;
  tech_tools_subtitle: string;
  skills_eyebrow: string;
  skills_heading: string;
  skills_subtitle: string;
  solutions_eyebrow: string;
  solutions_heading: string;
  solutions_subtitle: string;
  development_eyebrow: string;
  development_heading: string;
  development_subtitle: string;
  faq_eyebrow: string;
  faq_heading: string;
  faq_subtitle: string;
  contact_eyebrow: string;
  contact_heading: string;
  contact_subtitle: string;
  contact_form_instruction: string;
  order_page_title: string;
  order_page_subtitle: string;
  order_form_instruction: string;
  portal_page_title: string;
  portal_page_subtitle: string;
  portal_lookup_instruction: string;
  footer_tagline_line1: string;
  footer_tagline_line2: string;
  footer_description: string;
  status_loading_message: string;
  status_empty_message: string;
  status_error_message: string;
  status_success_message: string;
  custom_blocks: CustomContentBlock[];
}

export const BASELINE_WEBSITE_CONTENT: WebsiteContentConfig = {
  hero_eyebrow:
    'FULL-STACK ENGINEERING • 3D & GAME UI • BRAND GROWTH • CYBERSECURITY',
  hero_headline: 'ENGINEERING SCALABLE DIGITAL PLATFORMS & 3D EXPERIENCES.',
  hero_subheadline:
    'NITROX Technology is a multidisciplinary creative technology agency building fast web platforms, mobile apps, interactive 3D and game interfaces, brand campaigns, and security-hardened software for ambitious teams worldwide.',
  hero_primary_cta: 'Order & Book a Project',
  hero_secondary_cta: 'Explore Agency Work',

  agency_intro_eyebrow: '02 / ABOUT NITROX TECHNOLOGY',
  agency_intro_heading: 'Turning Complex Ideas Into Measurable Impact.',
  agency_intro_body:
    'NITROX Technology brings software engineering, 3D and product design, digital marketing, and cybersecurity-guided delivery together under one roof. Instead of juggling disconnected freelancers, you work directly with specialized department leads from discovery through launch.',

  about_page_eyebrow: 'ABOUT NITROX TECHNOLOGY',
  about_page_title: 'Built Around Clarity, Craft & Production Reliability.',
  about_page_subtitle:
    'Four specialized departments working in sync—combining full-stack web engineering, interactive 3D and UI/UX systems, graphic design and marketing, and structured cybersecurity governance.',

  mission_heading: 'Our Mission',
  mission_body:
    'To craft reliable web software, intuitive product interfaces, 3D visuals, and search-ready digital experiences that solve practical operational problems and support sustainable growth.',

  vision_heading: 'Our Vision',
  vision_body:
    'To set a transparent standard for creative technology delivery—where clean code, expressive design, measurable marketing, and dependable data security work seamlessly together.',

  why_choose_eyebrow: 'WHY CHOOSE NITROX TECHNOLOGY',
  why_choose_heading: 'Direct Specialists. Transparent Milestones. Zero Guesswork.',
  why_choose_subtitle:
    'We keep communication direct, architectures maintainable, and every phase visible from initial quotation to final deliverable handover.',
  why_choose_items: [
    {
      id: 'why-1',
      title: 'Four Specialized Departments',
      description:
        'Work directly with dedicated leads across Programming & SEO, Creative 3D & UI/UX, Marketing & Graphics, and Project Management & Cybersecurity.',
    },
    {
      id: 'why-2',
      title: 'Live Request Tracking Without Friction',
      description:
        'Submit service orders, specialist bookings, or custom scopes without creating an account, then track status updates, quotations, and deliverables via private tracking code.',
    },
    {
      id: 'why-3',
      title: 'Security & Clean Code Built In',
      description:
        'Relational PostgreSQL schemas, strict Row-Level Security policies, sanitized inputs, and role-gated access controls are engineered from day one.',
    },
    {
      id: 'why-4',
      title: 'Responsive Across Desktop & Mobile',
      description:
        'Every interface is tested across desktop and Android viewports for crisp readability, smooth motion performance, and accessible navigation.',
    },
  ],

  departments_eyebrow: 'OUR FOUR DEPARTMENTS',
  departments_heading: 'Specialized Teams Aligned Around Your Product.',
  departments_subtitle:
    'Each department focuses on a clear discipline while sharing unified standards for timelines, quality assurance, and client transparency.',

  services_eyebrow: '04 / AGENCY CAPABILITIES',
  services_heading: '16 Specialized Technology & Creative Services.',
  services_subtitle:
    'From frontend interfaces, backend APIs, cloud architecture, and database security to 3D modeling, UI/UX, SEO, digital marketing, and video production—choose the exact capability your project needs.',

  projects_eyebrow: '03 / NITROX TECHNOLOGY WORK',
  projects_heading: 'Featured Projects & Technical Showcases.',
  projects_subtitle:
    'Explore live platforms, architectural concepts, 3D builds, and downloadable project kits crafted across our engineering and creative studios.',

  team_eyebrow: '05 / LEADERSHIP & SPECIALISTS',
  team_heading: 'Meet the Department Leads Behind NITROX Technology.',
  team_subtitle:
    'Four focused leads uniting full-stack engineering and SEO, 3D and UI/UX design, visual marketing, and cybersecurity project delivery.',

  tech_tools_eyebrow: 'TECHNOLOGY & TOOLS ECOSYSTEM',
  tech_tools_heading: "TOOLS FOR WHAT'S NEXT.",
  tech_tools_subtitle:
    'Every language, framework, 3D pipeline, marketing suite, networking layer, and DevOps tool powering our production builds.',

  skills_eyebrow: 'SKILLS & SPECIALIZATIONS',
  skills_heading: 'Practical Depth Across Code, Design, Cloud & Growth.',
  skills_subtitle:
    'Inspect the technical stacks, creative suites, networking infrastructure, and specialist ownership behind every NITROX Technology deliverable.',

  solutions_eyebrow: 'INTEGRATED AGENCY SOLUTIONS',
  solutions_heading: 'End-to-End Architectures Tailored to Real Workflows.',
  solutions_subtitle:
    'Multi-discipline solution packages combining engineering, 3D visualization, brand identity, and cybersecurity auditing into one cohesive delivery.',

  development_eyebrow: 'ENGINEERING & DELIVERY WORKFLOW',
  development_heading: 'How We Turn Ideas Into Production Releases.',
  development_subtitle:
    'A clear 7-stage process covering discovery, schema planning, UI/UX and 3D design, full-stack coding, security testing, launch, and continuous maintenance.',

  faq_eyebrow: 'FREQUENTLY ASKED QUESTIONS',
  faq_heading: 'Clear Answers Before We Start Building.',
  faq_subtitle:
    'Everything you need to know about our four departments, service ordering, specialist consultations, request tracking, and security practices.',

  contact_eyebrow: '06 / START A CONVERSATION',
  contact_heading: "LET'S WORK TOGETHER.",
  contact_subtitle:
    'Share your project goals, preferred timeline, and scope. Every message is logged cleanly and routed to the right NITROX Technology lead.',
  contact_form_instruction:
    'Tell us what you are building, choose an estimated budget and timeline if helpful, and attach optional briefs—we respond promptly with clear next steps.',

  order_page_title: 'Order a Service or Book a Specialist',
  order_page_subtitle:
    'No account required. Submit your project brief or book a 1-on-1 department consultation and receive an instant private Reference Code and Tracking Secret.',
  order_form_instruction:
    'Fill in your contact details, choose your service or specialist, outline your goals, and optionally upload reference files (PDF, PNG, JPG, ZIP).',

  portal_page_title: 'NITROX Request Tracker',
  portal_page_subtitle:
    'Enter your official Reference Code and Tracking Secret to review live milestone updates, approve quotations, and download completed project deliverables.',
  portal_lookup_instruction:
    'Keep your Reference Code (e.g. NTX-...) and private Tracking Secret safe—you can inspect status history and files anytime.',

  footer_tagline_line1: 'Innovative Technology.',
  footer_tagline_line2: 'Better Tomorrow.',
  footer_description:
    'NITROX Technology is an international creative technology agency delivering full-stack engineering, 3D and UI/UX design, digital marketing, SEO, cloud networking, and security-audited project management.',

  status_loading_message: 'Loading live NITROX Technology records…',
  status_empty_message: 'No published records match this view yet.',
  status_error_message:
    'Unable to reach the live data service right now. Please retry in a moment.',
  status_success_message:
    'Your request has been saved securely. Our team will follow up shortly.',

  custom_blocks: [],
};

function cleanStr(val: unknown, fallback: string): string {
  return typeof val === 'string' && val.trim() ? val.trim() : fallback;
}

export function normalizeCustomContentBlocks(raw: unknown): CustomContentBlock[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => ({
      id: cleanStr(item.id, `custom-block-${idx + 1}`),
      section_key: cleanStr(item.section_key, `custom_section_${idx + 1}`),
      page_target: (
        [
          'home',
          'about',
          'services',
          'solutions',
          'development',
          'skills',
          'projects',
          'team',
          'contact',
          'order',
          'global',
        ].includes(String(item.page_target || '').toLowerCase())
          ? String(item.page_target).toLowerCase()
          : 'home'
      ) as CustomContentPageTarget,
      eyebrow: typeof item.eyebrow === 'string' ? item.eyebrow.trim() : '',
      title: cleanStr(item.title, 'Custom Agency Highlight'),
      body: typeof item.body === 'string' ? item.body.trim() : '',
      cta_label:
        typeof item.cta_label === 'string' && item.cta_label.trim()
          ? item.cta_label.trim()
          : null,
      cta_href:
        typeof item.cta_href === 'string' && item.cta_href.trim()
          ? item.cta_href.trim()
          : null,
      display_order:
        typeof item.display_order === 'number' && Number.isFinite(item.display_order)
          ? item.display_order
          : idx + 1,
      is_published: item.is_published !== false,
    }))
    .sort((a, b) => a.display_order - b.display_order);
}

export function resolveWebsiteContent(
  settings?: Partial<SiteSettings> | null
): WebsiteContentConfig {
  const raw =
    settings?.website_content && typeof settings.website_content === 'object'
      ? settings.website_content
      : ({} as Partial<WebsiteContentConfig>);

  const rawWhy = Array.isArray(raw.why_choose_items)
    ? raw.why_choose_items
        .filter((item): item is WhyChooseItem =>
          Boolean(item && typeof item.title === 'string' && item.title.trim())
        )
        .map((item, idx) => ({
          id: cleanStr(item.id, `why-${idx + 1}`),
          title: item.title.trim(),
          description: (item.description || '').trim(),
        }))
    : [];

  return {
    hero_eyebrow: cleanStr(
      raw.hero_eyebrow,
      settings?.hero_badge || BASELINE_WEBSITE_CONTENT.hero_eyebrow
    ),
    hero_headline: cleanStr(
      raw.hero_headline,
      settings?.hero_headline || BASELINE_WEBSITE_CONTENT.hero_headline
    ),
    hero_subheadline: cleanStr(
      raw.hero_subheadline,
      settings?.hero_subheadline || BASELINE_WEBSITE_CONTENT.hero_subheadline
    ),
    hero_primary_cta: cleanStr(
      raw.hero_primary_cta,
      settings?.hero_cta_primary_text || BASELINE_WEBSITE_CONTENT.hero_primary_cta
    ),
    hero_secondary_cta: cleanStr(
      raw.hero_secondary_cta,
      settings?.hero_cta_secondary_text || BASELINE_WEBSITE_CONTENT.hero_secondary_cta
    ),
    agency_intro_eyebrow: cleanStr(
      raw.agency_intro_eyebrow,
      BASELINE_WEBSITE_CONTENT.agency_intro_eyebrow
    ),
    agency_intro_heading: cleanStr(
      raw.agency_intro_heading,
      BASELINE_WEBSITE_CONTENT.agency_intro_heading
    ),
    agency_intro_body: cleanStr(
      raw.agency_intro_body,
      settings?.company_overview || BASELINE_WEBSITE_CONTENT.agency_intro_body
    ),
    about_page_eyebrow: cleanStr(
      raw.about_page_eyebrow,
      BASELINE_WEBSITE_CONTENT.about_page_eyebrow
    ),
    about_page_title: cleanStr(
      raw.about_page_title,
      BASELINE_WEBSITE_CONTENT.about_page_title
    ),
    about_page_subtitle: cleanStr(
      raw.about_page_subtitle,
      BASELINE_WEBSITE_CONTENT.about_page_subtitle
    ),
    mission_heading: cleanStr(
      raw.mission_heading,
      BASELINE_WEBSITE_CONTENT.mission_heading
    ),
    mission_body: cleanStr(
      raw.mission_body,
      settings?.mission_statement || BASELINE_WEBSITE_CONTENT.mission_body
    ),
    vision_heading: cleanStr(
      raw.vision_heading,
      BASELINE_WEBSITE_CONTENT.vision_heading
    ),
    vision_body: cleanStr(
      raw.vision_body,
      settings?.vision_statement || BASELINE_WEBSITE_CONTENT.vision_body
    ),
    why_choose_eyebrow: cleanStr(
      raw.why_choose_eyebrow,
      BASELINE_WEBSITE_CONTENT.why_choose_eyebrow
    ),
    why_choose_heading: cleanStr(
      raw.why_choose_heading,
      BASELINE_WEBSITE_CONTENT.why_choose_heading
    ),
    why_choose_subtitle: cleanStr(
      raw.why_choose_subtitle,
      BASELINE_WEBSITE_CONTENT.why_choose_subtitle
    ),
    why_choose_items:
      rawWhy.length > 0 ? rawWhy : BASELINE_WEBSITE_CONTENT.why_choose_items,
    departments_eyebrow: cleanStr(
      raw.departments_eyebrow,
      BASELINE_WEBSITE_CONTENT.departments_eyebrow
    ),
    departments_heading: cleanStr(
      raw.departments_heading,
      BASELINE_WEBSITE_CONTENT.departments_heading
    ),
    departments_subtitle: cleanStr(
      raw.departments_subtitle,
      BASELINE_WEBSITE_CONTENT.departments_subtitle
    ),
    services_eyebrow: cleanStr(
      raw.services_eyebrow,
      BASELINE_WEBSITE_CONTENT.services_eyebrow
    ),
    services_heading: cleanStr(
      raw.services_heading,
      BASELINE_WEBSITE_CONTENT.services_heading
    ),
    services_subtitle: cleanStr(
      raw.services_subtitle,
      BASELINE_WEBSITE_CONTENT.services_subtitle
    ),
    projects_eyebrow: cleanStr(
      raw.projects_eyebrow,
      BASELINE_WEBSITE_CONTENT.projects_eyebrow
    ),
    projects_heading: cleanStr(
      raw.projects_heading,
      BASELINE_WEBSITE_CONTENT.projects_heading
    ),
    projects_subtitle: cleanStr(
      raw.projects_subtitle,
      BASELINE_WEBSITE_CONTENT.projects_subtitle
    ),
    team_eyebrow: cleanStr(
      raw.team_eyebrow,
      BASELINE_WEBSITE_CONTENT.team_eyebrow
    ),
    team_heading: cleanStr(
      raw.team_heading,
      BASELINE_WEBSITE_CONTENT.team_heading
    ),
    team_subtitle: cleanStr(
      raw.team_subtitle,
      BASELINE_WEBSITE_CONTENT.team_subtitle
    ),
    tech_tools_eyebrow: cleanStr(
      raw.tech_tools_eyebrow,
      BASELINE_WEBSITE_CONTENT.tech_tools_eyebrow
    ),
    tech_tools_heading: cleanStr(
      raw.tech_tools_heading,
      BASELINE_WEBSITE_CONTENT.tech_tools_heading
    ),
    tech_tools_subtitle: cleanStr(
      raw.tech_tools_subtitle,
      BASELINE_WEBSITE_CONTENT.tech_tools_subtitle
    ),
    skills_eyebrow: cleanStr(
      raw.skills_eyebrow,
      BASELINE_WEBSITE_CONTENT.skills_eyebrow
    ),
    skills_heading: cleanStr(
      raw.skills_heading,
      BASELINE_WEBSITE_CONTENT.skills_heading
    ),
    skills_subtitle: cleanStr(
      raw.skills_subtitle,
      BASELINE_WEBSITE_CONTENT.skills_subtitle
    ),
    solutions_eyebrow: cleanStr(
      raw.solutions_eyebrow,
      BASELINE_WEBSITE_CONTENT.solutions_eyebrow
    ),
    solutions_heading: cleanStr(
      raw.solutions_heading,
      BASELINE_WEBSITE_CONTENT.solutions_heading
    ),
    solutions_subtitle: cleanStr(
      raw.solutions_subtitle,
      BASELINE_WEBSITE_CONTENT.solutions_subtitle
    ),
    development_eyebrow: cleanStr(
      raw.development_eyebrow,
      BASELINE_WEBSITE_CONTENT.development_eyebrow
    ),
    development_heading: cleanStr(
      raw.development_heading,
      BASELINE_WEBSITE_CONTENT.development_heading
    ),
    development_subtitle: cleanStr(
      raw.development_subtitle,
      BASELINE_WEBSITE_CONTENT.development_subtitle
    ),
    faq_eyebrow: cleanStr(
      raw.faq_eyebrow,
      BASELINE_WEBSITE_CONTENT.faq_eyebrow
    ),
    faq_heading: cleanStr(
      raw.faq_heading,
      BASELINE_WEBSITE_CONTENT.faq_heading
    ),
    faq_subtitle: cleanStr(
      raw.faq_subtitle,
      BASELINE_WEBSITE_CONTENT.faq_subtitle
    ),
    contact_eyebrow: cleanStr(
      raw.contact_eyebrow,
      BASELINE_WEBSITE_CONTENT.contact_eyebrow
    ),
    contact_heading: cleanStr(
      raw.contact_heading,
      BASELINE_WEBSITE_CONTENT.contact_heading
    ),
    contact_subtitle: cleanStr(
      raw.contact_subtitle,
      BASELINE_WEBSITE_CONTENT.contact_subtitle
    ),
    contact_form_instruction: cleanStr(
      raw.contact_form_instruction,
      BASELINE_WEBSITE_CONTENT.contact_form_instruction
    ),
    order_page_title: cleanStr(
      raw.order_page_title,
      BASELINE_WEBSITE_CONTENT.order_page_title
    ),
    order_page_subtitle: cleanStr(
      raw.order_page_subtitle,
      BASELINE_WEBSITE_CONTENT.order_page_subtitle
    ),
    order_form_instruction: cleanStr(
      raw.order_form_instruction,
      BASELINE_WEBSITE_CONTENT.order_form_instruction
    ),
    portal_page_title: cleanStr(
      raw.portal_page_title,
      BASELINE_WEBSITE_CONTENT.portal_page_title
    ),
    portal_page_subtitle: cleanStr(
      raw.portal_page_subtitle,
      BASELINE_WEBSITE_CONTENT.portal_page_subtitle
    ),
    portal_lookup_instruction: cleanStr(
      raw.portal_lookup_instruction,
      BASELINE_WEBSITE_CONTENT.portal_lookup_instruction
    ),
    footer_tagline_line1: cleanStr(
      raw.footer_tagline_line1,
      BASELINE_WEBSITE_CONTENT.footer_tagline_line1
    ),
    footer_tagline_line2: cleanStr(
      raw.footer_tagline_line2,
      BASELINE_WEBSITE_CONTENT.footer_tagline_line2
    ),
    footer_description: cleanStr(
      raw.footer_description,
      settings?.footer_settings?.agency_description ||
        BASELINE_WEBSITE_CONTENT.footer_description
    ),
    status_loading_message: cleanStr(
      raw.status_loading_message,
      BASELINE_WEBSITE_CONTENT.status_loading_message
    ),
    status_empty_message: cleanStr(
      raw.status_empty_message,
      BASELINE_WEBSITE_CONTENT.status_empty_message
    ),
    status_error_message: cleanStr(
      raw.status_error_message,
      BASELINE_WEBSITE_CONTENT.status_error_message
    ),
    status_success_message: cleanStr(
      raw.status_success_message,
      BASELINE_WEBSITE_CONTENT.status_success_message
    ),
    custom_blocks: normalizeCustomContentBlocks(raw.custom_blocks),
  };
}

export function getPublishedCustomBlocksForPage(
  content: WebsiteContentConfig,
  pageTarget: CustomContentPageTarget
): CustomContentBlock[] {
  return (content.custom_blocks || [])
    .filter(
      (b) =>
        b.is_published &&
        (b.page_target === pageTarget || b.page_target === 'global')
    )
    .sort((a, b) => a.display_order - b.display_order);
}
