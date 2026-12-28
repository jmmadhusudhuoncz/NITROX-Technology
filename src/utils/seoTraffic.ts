import type {
  PageRecord,
  Project,
  Service,
  SiteSettings,
  TeamMember,
} from '../types/database';

export interface ResolvedSeoMetadata {
  title: string;
  description: string;
  keywords: string;
  canonicalUrl: string;
  ogTitle: string;
  ogDescription: string;
  ogImage: string;
  ogType: 'website' | 'article' | 'profile';
  twitterCard: 'summary_large_image';
  robots: 'index, follow' | 'noindex, nofollow';
  jsonLd: Record<string, unknown>;
}

export type GdprConsentState = 'undecided' | 'granted' | 'declined';

export interface PrivacyTrafficEvent {
  id: string;
  path: string;
  pageTitle: string;
  referrerDomain: string;
  viewportCategory: 'mobile' | 'tablet' | 'desktop';
  dateKey: string;
  timestamp: string;
}

export interface PrivacyTrafficSummary {
  consentState: GdprConsentState;
  dntRespectActive: boolean;
  totalPageviews: number;
  uniquePathsCount: number;
  uniquePaths: number;
  topPages: Array<{ path: string; title: string; views: number }>;
  viewportBreakdown: {
    mobile: number;
    tablet: number;
    desktop: number;
  };
  referrerBreakdown: Array<{ domain: string; count: number }>;
  recentEvents: PrivacyTrafficEvent[];
}

export const GDPR_CONSENT_STORAGE_KEY = 'nitrox_gdpr_analytics_consent_v1';
export const PRIVACY_TRAFFIC_STORAGE_KEY = 'nitrox_privacy_traffic_events_v1';
const MAX_STORED_EVENTS = 250;

/**
 * Strips query strings, hashes, order tracking codes, and email patterns from a URL path
 * so that recorded analytics paths never contain personal data (PII) or secret tokens.
 */
export function sanitizeAnalyticsPath(rawPath: string): string {
  const withoutQuery = (rawPath || '/').split('?')[0].split('#')[0].trim() || '/';
  const normalized = withoutQuery.startsWith('/') ? withoutQuery : `/${withoutQuery}`;
  // Mask any embedded email or order tracking token if ever present in a path segment
  return normalized
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[redacted-email]')
    .replace(/NTX-(?:BK-)?\d{4}-\d{4}/gi, '[order-code]')
    .replace(/\/+$/, '') || '/';
}

/**
 * Extracts only the hostname of an external referrer (never the full referrer URL or query string).
 */
export function extractSafeReferrerDomain(
  referrerUrl: string | null | undefined,
  currentOrigin?: string
): string {
  if (!referrerUrl || typeof referrerUrl !== 'string') return 'Direct / None';
  try {
    const parsed = new URL(referrerUrl);
    if (currentOrigin) {
      const originHost = new URL(currentOrigin).hostname;
      if (parsed.hostname === originHost) return 'Internal Navigation';
    }
    return parsed.hostname || 'Direct / None';
  } catch {
    return 'Direct / None';
  }
}

/**
 * Classifies viewport width into anonymous device category without fingerprinting.
 */
export function classifyViewportCategory(width: number): 'mobile' | 'tablet' | 'desktop' {
  if (width < 640) return 'mobile';
  if (width < 1024) return 'tablet';
  return 'desktop';
}

/**
 * Checks whether browser Do-Not-Track (DNT) or Global Privacy Control (GPC) is enabled.
 */
export function isBrowserPrivacySignalActive(env?: {
  doNotTrack?: string | null;
  globalPrivacyControl?: boolean;
}): boolean {
  if (env) {
    return env.doNotTrack === '1' || env.globalPrivacyControl === true;
  }
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  return nav.doNotTrack === '1' || nav.globalPrivacyControl === true;
}

/**
 * Evaluates whether privacy-respecting site traffic monitoring is permitted to record a pageview.
 * Strictly requires explicit 'granted' GDPR consent, a non-admin/non-portal public route,
 * and respects browser DNT/GPC signals unless the user explicitly opted in.
 */
export function canRecordPrivacyPageview(params: {
  consentState: GdprConsentState;
  path: string;
}): boolean {
  const { consentState, path } = params;
  if (consentState !== 'granted') return false;
  const clean = sanitizeAnalyticsPath(path).toLowerCase();
  if (
    clean === '/admin' ||
    clean.startsWith('/admin/') ||
    clean === '/studio' ||
    clean.startsWith('/studio/') ||
    clean === '/portal' ||
    clean.startsWith('/portal/')
  ) {
    return false;
  }
  return true;
}

/**
 * Aggregates anonymous pageview events into a GDPR-compliant traffic overview for the Admin SEO Manager.
 */
export function summarizePrivacyTraffic(
  events: PrivacyTrafficEvent[],
  consentState: GdprConsentState = 'undecided',
  dntRespectActive = false
): PrivacyTrafficSummary {
  const pageMap = new Map<string, { path: string; title: string; views: number }>();
  const referrerMap = new Map<string, number>();
  const viewportBreakdown = { mobile: 0, tablet: 0, desktop: 0 };

  for (const ev of events) {
    const cleanPath = sanitizeAnalyticsPath(ev.path);
    const existing = pageMap.get(cleanPath);
    if (existing) {
      existing.views += 1;
      if (ev.pageTitle) existing.title = ev.pageTitle;
    } else {
      pageMap.set(cleanPath, {
        path: cleanPath,
        title: ev.pageTitle || cleanPath,
        views: 1,
      });
    }

    if (
      ev.viewportCategory === 'mobile' ||
      ev.viewportCategory === 'tablet' ||
      ev.viewportCategory === 'desktop'
    ) {
      viewportBreakdown[ev.viewportCategory] += 1;
    }

    const refDomain = ev.referrerDomain || 'Direct / None';
    referrerMap.set(refDomain, (referrerMap.get(refDomain) || 0) + 1);
  }

  const topPages = Array.from(pageMap.values()).sort((a, b) => b.views - a.views);
  const referrerBreakdown = Array.from(referrerMap.entries())
    .map(([domain, count]) => ({ domain, count }))
    .sort((a, b) => b.count - a.count);

  return {
    consentState,
    dntRespectActive,
    totalPageviews: events.length,
    uniquePathsCount: pageMap.size,
    uniquePaths: pageMap.size,
    topPages,
    viewportBreakdown,
    referrerBreakdown,
    recentEvents: events.slice(0, 20),
  };
}

/**
 * Dynamically generates complete SEO metadata, OpenGraph, Twitter Cards, canonical URL,
 * robots directives, and Schema.org JSON-LD structured data for every route on the NITROX website.
 */
export function resolvePageSeoMetadata(params: {
  currentPath?: string;
  pathname?: string;
  origin?: string;
  settings?: Partial<SiteSettings>;
  pages?: PageRecord[];
  services?: Service[];
  projects?: Project[];
  teamMembers?: TeamMember[];
}): ResolvedSeoMetadata {
  const {
    currentPath,
    pathname,
    origin = 'https://nitrox.technology',
    settings = {},
    pages = [],
    services = [],
    projects = [],
    teamMembers = [],
  } = params;

  const rawPath = currentPath || pathname || '/';
  const cleanPath = rawPath.split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';
  const safeOrigin = origin.replace(/\/+$/, '');
  const canonicalUrl = `${safeOrigin}${cleanPath === '/' ? '/' : cleanPath}`;

  const settingsRecord = settings as Record<string, unknown>;
  const settingsOgImage =
    typeof settingsRecord.og_image === 'string'
      ? settingsRecord.og_image
      : typeof settingsRecord.og_image_url === 'string'
        ? settingsRecord.og_image_url
        : '';
  const settingsSeoTitle =
    typeof settingsRecord.seo_title === 'string'
      ? settingsRecord.seo_title
      : typeof settingsRecord.meta_title === 'string'
        ? settingsRecord.meta_title
        : '';
  const settingsSeoDesc =
    typeof settingsRecord.seo_description === 'string'
      ? settingsRecord.seo_description
      : typeof settingsRecord.meta_description === 'string'
        ? settingsRecord.meta_description
        : '';
  const settingsSeoKeywords =
    typeof settingsRecord.seo_keywords === 'string'
      ? settingsRecord.seo_keywords
      : typeof settingsRecord.meta_keywords === 'string'
        ? settingsRecord.meta_keywords
        : '';

  const brandName = 'NITROX Technology';
  const defaultOgImage = `${safeOrigin}${
    settingsOgImage.startsWith('/') ? settingsOgImage : '/assets/nitrox-logo-official.png'
  }`;
  const defaultKeywords =
    settingsSeoKeywords ||
    'NITROX Technology, Creative Technology Agency, Empowering Brands Through Creative Solutions, Full-Stack Development, 3D Game Development, 3D Modeling, AI Machine Learning, UI UX Design, Graphic Design, SEO, Digital Marketing, Cloud Computing, Robotics Engineering';

  // Check if an explicit page row override exists in Supabase `public.pages`
  const pageSlugKey = cleanPath === '/' ? 'home' : cleanPath.replace(/^\/+/, '');
  const customPageRecord = pages.find(
    (p) =>
      p.is_published &&
      (p.slug === cleanPath || p.slug === pageSlugKey || `/${p.slug}` === cleanPath)
  );

  let title =
    settingsSeoTitle ||
    'NITROX Technology — Empowering Brands Through Creative Solutions';
  let description =
    settingsSeoDesc ||
    'NITROX Technology is an international technology agency delivering innovative digital solutions through development, design, AI, 3D technologies, and digital marketing.';
  let ogImage = defaultOgImage;
  let ogType: 'website' | 'article' | 'profile' = 'website';
  let noIndex = false;

  // Dynamic Route Matching
  if (cleanPath === '/' || cleanPath === '') {
    title =
      customPageRecord?.meta_title ||
      settingsSeoTitle ||
      'NITROX Technology — Empowering Brands Through Creative Solutions';
    description =
      customPageRecord?.meta_description ||
      settingsSeoDesc ||
      'NITROX Technology is an international technology agency delivering innovative digital solutions through full-stack development, UI/UX & graphic design, AI, 3D technologies, and digital marketing.';
  } else if (cleanPath === '/about') {
    title =
      customPageRecord?.meta_title ||
      'About NITROX Technology — Ideas into Impact | International Tech Agency';
    description =
      customPageRecord?.meta_description ||
      'Discover NITROX Technology: a four-department international creative technology agency specializing in Programming & SEO, 3D/Game/UI-UX Design, Marketing & Graphics, and Project Management & Cybersecurity.';
  } else if (cleanPath === '/services' || cleanPath === '/service') {
    title =
      customPageRecord?.meta_title ||
      '16 Comprehensive Technology Services | NITROX Technology Agency';
    description =
      customPageRecord?.meta_description ||
      'Explore all 16 NITROX Technology services: Frontend, Backend, Full-Stack, Software, Android, 3D Game Dev, 3D Modeling, AI/ML, Graphic Design, UI/UX, Robotics, SEO, Digital Marketing, Database, Cloud, and Video Editing.';
  } else if (cleanPath.startsWith('/services/')) {
    const slug = cleanPath.replace('/services/', '').trim();
    const matchedService = services.find((s) => s.slug === slug);
    if (matchedService) {
      title = `${matchedService.name} — Professional Agency Service | NITROX Technology`;
      description =
        matchedService.short_description ||
        matchedService.detailed_description ||
        `Order ${matchedService.name} from NITROX Technology. Delivered by our specialized international engineering, 3D, design, and marketing teams.`;
      if (matchedService.cover_image) {
        ogImage = matchedService.cover_image.startsWith('http')
          ? matchedService.cover_image
          : `${safeOrigin}${matchedService.cover_image}`;
      }
    } else {
      title = 'Agency Service Details | NITROX Technology';
      description =
        'Explore specialized software development, 3D, UI/UX, and digital marketing services from NITROX Technology.';
    }
  } else if (cleanPath === '/projects' || cleanPath === '/portfolio') {
    title =
      customPageRecord?.meta_title ||
      'Featured Projects & Innovation Portfolio | NITROX Technology';
    description =
      customPageRecord?.meta_description ||
      'Inspect NITROX Technology flagship projects, full-stack web platforms, 3D urban engineering models, Android apps, video previews, and downloadable APK/ZIP packages.';
  } else if (cleanPath.startsWith('/projects/') || cleanPath.startsWith('/portfolio/')) {
    const slug = cleanPath.replace(/^\/(projects|portfolio)\//, '').trim();
    const matchedProject = projects.find((p) => p.slug === slug);
    if (matchedProject) {
      title = `${matchedProject.name} — Case Study & Live Demo | NITROX Technology`;
      description =
        matchedProject.summary ||
        matchedProject.description ||
        `${matchedProject.name}: engineered by NITROX Technology using ${(matchedProject.tech_stack || []).slice(0, 5).join(', ')}.`;
      ogType = 'article';
      if (matchedProject.cover_image) {
        ogImage = matchedProject.cover_image.startsWith('http')
          ? matchedProject.cover_image
          : `${safeOrigin}${matchedProject.cover_image}`;
      }
    } else {
      title = 'Project Case Study | NITROX Technology';
      description = 'In-depth technical case study and interactive demonstration by NITROX Technology.';
    }
  } else if (cleanPath === '/team') {
    title =
      customPageRecord?.meta_title ||
      'Meet Our Expert Team — 4 Specialized Department Heads | NITROX Technology';
    description =
      customPageRecord?.meta_description ||
      'Meet the NITROX Technology leadership team: Mr. Madhu Sudhuon Barman (Programming & SEO), Mr. Jibon Barman (Agency Founder · 3D, Game & UI/UX), Mr. Rocky Chondor Dash (Marketing & Graphic Design), and MD Bayazid Bostame (Project Management & Cybersecurity).';
    ogType = 'profile';
  } else if (cleanPath === '/reviews' || cleanPath === '/testimonials') {
    title =
      customPageRecord?.meta_title ||
      'Verified Client Reviews & Testimonials | NITROX Technology';
    description =
      customPageRecord?.meta_description ||
      'Read verified client reviews and project ratings for NITROX Technology, or submit an authentic review for your completed agency project.';
  } else if (cleanPath === '/contact') {
    title =
      customPageRecord?.meta_title ||
      "Contact NITROX Technology — Let's Work Together | Project Inquiry";
    description =
      customPageRecord?.meta_description ||
      'Start your project with NITROX Technology. Submit an international project inquiry or contact our desk at nitroxtechnologybd@gmail.com and +8801866075871.';
  } else if (cleanPath === '/order' || cleanPath === '/book' || cleanPath === '/booking') {
    title = 'Order a Service or Book a Specialist | NITROX Technology';
    description =
      'Simple 6-step project order and specialist booking wizard. Select your service, describe your project, and receive an instant Order Tracking ID.';
  } else if (cleanPath === '/development') {
    title = 'Our 7-Stage Engineering & Delivery Workflow | NITROX Technology';
    description =
      'Explore how NITROX Technology discovers, architects, designs, develops, audits, launches, and scales software, 3D, and digital growth systems.';
  } else if (cleanPath === '/solutions' || cleanPath === '/solution') {
    title = 'Enterprise Digital Solutions & Growth Systems | NITROX Technology';
    description =
      'Turnkey full-stack platforms, 3D product ecosystems, brand identity packages, and technical SEO architectures by NITROX Technology.';
  } else if (cleanPath === '/skills' || cleanPath === '/tools') {
    title = 'Technology Stack & Engineering Tools Ecosystem | NITROX Technology';
    description =
      'Interactive 3D technology orbit and 14-domain engineering directory powering NITROX Technology projects.';
  } else if (cleanPath === '/experience') {
    title = 'Agency Experience & Delivery Milestones | NITROX Technology';
    description =
      'Chronological track record and engineering milestones achieved by NITROX Technology across software, 3D, and digital marketing.';
  } else if (cleanPath === '/certificates') {
    title = 'Verified Credentials & Technical Certifications | NITROX Technology';
    description =
      'Inspect verified technical certifications and engineering credentials earned by NITROX Technology specialists.';
  } else if (cleanPath === '/privacy-policy' || cleanPath === '/privacy') {
    title = 'Privacy Policy & GDPR Data Protection | NITROX Technology';
    description =
      'How NITROX Technology protects client data, enforces Row-Level Security, and respects user privacy and GDPR consent.';
  } else if (cleanPath === '/terms' || cleanPath === '/terms-and-conditions') {
    title = 'Terms & Conditions of Service | NITROX Technology';
    description =
      'Official service terms, project delivery governance, and intellectual property policies for NITROX Technology clients.';
  } else if (cleanPath === '/refund-policy' || cleanPath === '/refund') {
    title = 'Refund & Milestone Cancellation Policy | NITROX Technology';
    description =
      'Transparent milestone-based billing, quotation approval, and refund policies for NITROX Technology orders.';
  } else if (
    cleanPath === '/portal' ||
    cleanPath === '/client' ||
    cleanPath === '/dashboard' ||
    cleanPath === '/track' ||
    cleanPath === '/track-request'
  ) {
    title = 'Client Portal — Track Orders, Quotations & Deliverables | NITROX Technology';
    description =
      'Access your NITROX Technology Client Dashboard to track order status, review quotations, download deliverables, and message project leads.';
    noIndex = true;
  } else if (
    cleanPath === '/admin' ||
    cleanPath.startsWith('/admin/') ||
    cleanPath === '/studio' ||
    cleanPath.startsWith('/studio/')
  ) {
    title = 'NITROX Admin Panel — Role-Based Agency CMS';
    description = 'Protected NITROX Technology administration workspace.';
    noIndex = true;
  } else {
    title = '404 Page Not Found | NITROX Technology';
    description = 'The requested page could not be found on NITROX Technology.';
    noIndex = true;
  }

  if ((customPageRecord as { noindex?: boolean } | undefined)?.noindex) {
    noIndex = true;
  }
  if (customPageRecord?.og_image) {
    ogImage = customPageRecord.og_image.startsWith('http')
      ? customPageRecord.og_image
      : `${safeOrigin}${customPageRecord.og_image}`;
  }

  // Build Schema.org JSON-LD Graph
  const organizationSchema: Record<string, unknown> = {
    '@type': 'ProfessionalService',
    '@id': `${safeOrigin}/#organization`,
    name: brandName,
    url: safeOrigin,
    logo: `${safeOrigin}/assets/nitrox-logo-official.png`,
    image: ogImage,
    slogan: 'Empowering Brands Through Creative Solutions',
    description:
      'NITROX Technology is an international technology agency delivering innovative digital solutions through development, design, AI, 3D technologies, and digital marketing.',
    email: 'nitroxtechnologybd@gmail.com',
    telephone: '+8801866075871',
    address: {
      '@type': 'PostalAddress',
      addressCountry: 'BD',
    },
    member: (teamMembers.length > 0
      ? teamMembers.slice(0, 4)
      : [
          {
            full_name: 'Mr. Madhu Sudhuon Barman',
            role_title: 'Department Head — Programming & SEO',
          },
          {
            full_name: 'Mr. Jibon Barman',
            role_title: 'Agency Founder — 3D, Game Development & UI/UX Design',
          },
          {
            full_name: 'Mr. Rocky Chondor Dash',
            role_title: 'Department Head — Marketing & Graphic Design',
          },
          {
            full_name: 'MD Bayazid Bostame',
            role_title: 'Department Head — Project Management & Cybersecurity',
          },
        ]
    ).map((m) => ({
      '@type': 'Person',
      name: m.full_name,
      jobTitle: m.role_title,
    })),
  };

  const webPageSchema: Record<string, unknown> = {
    '@type': 'WebPage',
    '@id': `${canonicalUrl}#webpage`,
    url: canonicalUrl,
    name: title,
    description,
    isPartOf: {
      '@id': `${safeOrigin}/#organization`,
    },
  };

  const jsonLdGraph: Array<Record<string, unknown>> = [
    organizationSchema,
    webPageSchema,
  ];

  if (cleanPath.startsWith('/services/')) {
    const slug = cleanPath.replace('/services/', '').trim();
    const matchedService = services.find((s) => s.slug === slug);
    if (matchedService) {
      jsonLdGraph.push({
        '@type': 'Service',
        name: matchedService.name,
        description:
          matchedService.short_description ||
          matchedService.detailed_description ||
          description,
        provider: {
          '@id': `${safeOrigin}/#organization`,
        },
        serviceType: matchedService.category_label || 'Technology Agency Service',
        url: canonicalUrl,
      });
    }
  } else if (cleanPath.startsWith('/projects/') || cleanPath.startsWith('/portfolio/')) {
    const slug = cleanPath.replace(/^\/(projects|portfolio)\//, '').trim();
    const matchedProject = projects.find((p) => p.slug === slug);
    if (matchedProject) {
      jsonLdGraph.push({
        '@type': 'CreativeWork',
        name: matchedProject.name,
        headline: matchedProject.tagline || matchedProject.name,
        description: matchedProject.summary || matchedProject.description || description,
        creator: {
          '@id': `${safeOrigin}/#organization`,
        },
        keywords: (matchedProject.tech_stack || []).join(', '),
        url: canonicalUrl,
      });
    }
  }

  return {
    title,
    description,
    keywords: defaultKeywords,
    canonicalUrl,
    ogTitle: title,
    ogDescription: description,
    ogImage,
    ogType,
    twitterCard: 'summary_large_image',
    robots: noIndex ? 'noindex, nofollow' : 'index, follow',
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': jsonLdGraph,
    },
  };
}

/**
 * Browser storage helpers for GDPR consent and anonymous traffic monitoring.
 */
export function getStoredGdprConsent(): GdprConsentState {
  if (typeof window === 'undefined') return 'undecided';
  try {
    const raw = window.localStorage.getItem(GDPR_CONSENT_STORAGE_KEY);
    if (raw === 'granted' || raw === 'declined') return raw;
    return 'undecided';
  } catch {
    return 'undecided';
  }
}

export function setStoredGdprConsent(nextState: GdprConsentState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(GDPR_CONSENT_STORAGE_KEY, nextState);
    if (nextState !== 'granted') {
      window.localStorage.removeItem(PRIVACY_TRAFFIC_STORAGE_KEY);
    }
    window.dispatchEvent(new CustomEvent('nitrox:gdpr-consent-changed', { detail: nextState }));
  } catch {
    // Ignore storage quota errors
  }
}

export function getStoredTrafficEvents(): PrivacyTrafficEvent[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(PRIVACY_TRAFFIC_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function clearTrafficAnalyticsData(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(PRIVACY_TRAFFIC_STORAGE_KEY);
    window.dispatchEvent(new CustomEvent('nitrox:traffic-updated'));
  } catch {
    // Ignore storage errors
  }
}

export const getStoredPrivacyTrafficEvents = getStoredTrafficEvents;
export const clearStoredPrivacyTrafficEvents = clearTrafficAnalyticsData;

export function recordPrivacySafePageview(params: {
  path: string;
  pageTitle: string;
}): boolean {
  if (typeof window === 'undefined') return false;
  const consentState = getStoredGdprConsent();
  if (!canRecordPrivacyPageview({ consentState, path: params.path })) {
    return false;
  }

  try {
    const cleanPath = sanitizeAnalyticsPath(params.path);
    const existing = getStoredTrafficEvents();
    const now = new Date();

    // Prevent duplicate recording of the exact same path within 3 seconds
    const latest = existing[0];
    if (
      latest &&
      latest.path === cleanPath &&
      now.getTime() - new Date(latest.timestamp).getTime() < 3000
    ) {
      return false;
    }

    const newEvent: PrivacyTrafficEvent = {
      id: `pv-${now.getTime()}-${Math.random().toString(36).slice(2, 6)}`,
      path: cleanPath,
      pageTitle: (params.pageTitle || cleanPath).slice(0, 120),
      referrerDomain: extractSafeReferrerDomain(document.referrer, window.location.origin),
      viewportCategory: classifyViewportCategory(window.innerWidth || 1440),
      dateKey: now.toISOString().slice(0, 10),
      timestamp: now.toISOString(),
    };

    const updated = [newEvent, ...existing].slice(0, MAX_STORED_EVENTS);
    window.localStorage.setItem(PRIVACY_TRAFFIC_STORAGE_KEY, JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent('nitrox:traffic-updated'));
    return true;
  } catch {
    return false;
  }
}
