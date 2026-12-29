import type { LanguageDefinition } from '../i18n/languages';
import type { Project, Service, SiteSettings, TeamMember } from '../types/database';
import { sanitizePublicAgencyEmail } from '../data/baselineShowcase';
import {
  findMemberProfileResolution,
  resolveMemberCanonicalSlug,
  resolveMemberSocialLinksForDisplay,
} from './memberProfile';
import { sanitizeImageSrc } from './svgSanitizer';

export interface ResolvedSeoMeta {
  title: string;
  description: string;
  keywords: string;
  isProtectedRoute: boolean;
  canonicalPath: string;
  breadcrumbItems: Array<{ name: string; path: string }>;
  matchedService?: Service;
  matchedProject?: Project;
  matchedTeamMember?: TeamMember;
}

export const ROUTE_SEO_META: Record<
  string,
  { title: string; description: string; keywords: string; breadcrumbLabel: string }
> = {
  '/': {
    title:
      'NITROX Technology | International Software, 3D, UI/UX, Marketing & Cybersecurity Agency',
    description:
      'NITROX Technology is an international creative technology agency specializing in Full-Stack Web & Software Engineering, Android Apps, 3D & Game Systems, UI/UX Design, Digital Marketing, SEO, and Cybersecurity.',
    keywords:
      'NITROX Technology, software agency, full-stack web development, 3D design agency, UI UX design, Android app development, digital marketing, SEO agency, cybersecurity',
    breadcrumbLabel: 'Home',
  },
  '/about': {
    title: 'About NITROX Technology | Four-Department International Technology Agency',
    description:
      'Learn about NITROX Technology, our mission, four specialized agency departments, engineering leadership, and international delivery standards.',
    keywords:
      'About NITROX Technology, international technology agency, software engineering team, 3D design studio',
    breadcrumbLabel: 'About',
  },
  '/services': {
    title: '16 Agency Services | NITROX Technology — Web, 3D, UI/UX, Marketing & SEO',
    description:
      'Explore 16 professional technology services across Programming & SEO, Creative & 3D/UI-UX, Marketing & Graphics, and Project Management & Cybersecurity.',
    keywords:
      'web development services, custom software, Android app development, 3D modeling, game development, UI UX design, SEO services',
    breadcrumbLabel: 'Services',
  },
  '/solutions': {
    title: 'Industry Technology Solutions | NITROX Technology',
    description:
      'Discover custom full-stack software, enterprise web platforms, 3D interactive worlds, and brand growth systems engineered by NITROX Technology.',
    keywords:
      'NITROX solutions, enterprise software systems, SaaS engineering, digital brand transformation',
    breadcrumbLabel: 'Solutions',
  },
  '/development': {
    title: 'Engineering Process & Delivery Architecture | NITROX Technology',
    description:
      'Review NITROX Technology’s structured engineering workflow from technical discovery and UI/UX prototyping to production security and deployment.',
    keywords:
      'software engineering workflow, agency delivery process, security QA, full-stack architecture',
    breadcrumbLabel: 'Development Process',
  },
  '/skills': {
    title: 'Core Technologies, Frameworks & Creative Tools | NITROX Technology',
    description:
      'Explore the engineering languages, frameworks, 3D pipelines, design suites, and marketing analytics stacks used across NITROX Technology.',
    keywords:
      'React, TypeScript, Next.js, Node.js, Supabase, Blender, Figma, Unreal Engine, technical SEO tools',
    breadcrumbLabel: 'Skills & Stack',
  },
  '/projects': {
    title: 'Projects & Case Studies | NITROX Technology Portfolio',
    description:
      'Explore production software, 3D worlds, Android applications, and full-stack digital products engineered by NITROX Technology.',
    keywords:
      'NITROX Technology projects, Vyro Social, FormulaX Pro APK, CZ City 3D, software case studies',
    breadcrumbLabel: 'Projects',
  },
  '/team': {
    title: 'Our 4-Department Leadership Team | NITROX Technology',
    description:
      'Meet the four department heads leading NITROX Technology across Full-Stack & SEO, 3D & UI/UX, Marketing & Graphics, and Project Management & Cybersecurity.',
    keywords:
      'NITROX Technology team, Madhu, Jibon, Rocky, Bayazid, technology agency specialists',
    breadcrumbLabel: 'Our Teams',
  },
  '/experience': {
    title: 'Agency Experience & Delivery Milestones | NITROX Technology',
    description:
      'Explore key milestones, engineering track record, and verified achievements delivered by NITROX Technology worldwide.',
    keywords: 'NITROX Technology experience, delivery milestones, agency achievements',
    breadcrumbLabel: 'Experience',
  },
  '/certificates': {
    title: 'Verified Credentials & Certifications | NITROX Technology',
    description:
      'Review verified technical credentials, academic awards, and engineering certifications earned by NITROX Technology specialists.',
    keywords: 'NITROX Technology certificates, verified engineering credentials, agency awards',
    breadcrumbLabel: 'Certificates',
  },
  '/reviews': {
    title: 'Verified Client Reviews & Testimonials | NITROX Technology',
    description:
      'Read verified client testimonials and delivery reviews from organizations partnering with NITROX Technology.',
    keywords: 'NITROX Technology reviews, client testimonials, software agency ratings',
    breadcrumbLabel: 'Reviews',
  },
  '/contact': {
    title: 'Contact NITROX Technology | Start Your Software, 3D or Marketing Project',
    description:
      'Connect with NITROX Technology for enterprise web applications, Android APKs, 3D interactive systems, UI/UX design, and digital growth.',
    keywords: 'contact NITROX Technology, hire software agency, request project quotation',
    breadcrumbLabel: 'Contact',
  },
  '/order': {
    title: 'Order a Service or Book a Specialist | NITROX Technology',
    description:
      'Submit your service order, specialist booking, or custom project request directly without an account and receive an official Reference Code and Tracking Secret.',
    keywords: 'order software development, book technology specialist, request project quote',
    breadcrumbLabel: 'Order & Booking',
  },
  '/book': {
    title: 'Book a Department Specialist | NITROX Technology',
    description:
      'Book an engineering, 3D/UI-UX, marketing, or cybersecurity department specialist directly with NITROX Technology.',
    keywords: 'book specialist, hire full-stack developer, hire 3D designer, NITROX Technology',
    breadcrumbLabel: 'Book Specialist',
  },
  '/custom-project': {
    title: 'Request a Custom Technology Project | NITROX Technology',
    description:
      'Submit custom software, Android, 3D, or enterprise engineering briefs to NITROX Technology without creating an account.',
    keywords: 'custom software project quote, NITROX Technology agency brief',
    breadcrumbLabel: 'Custom Project',
  },
  '/track': {
    title: 'Track Your Request | NITROX Technology',
    description:
      'Track your service order, specialist booking, or custom project request progress, review quotations, and download deliverables securely.',
    keywords: 'NITROX Request Tracker, guest order tracking',
    breadcrumbLabel: 'Track Request',
  },
  '/track-request': {
    title: 'Track Your Request | NITROX Technology',
    description:
      'Track your service order, specialist booking, or custom project request progress, review quotations, and download deliverables securely.',
    keywords: 'NITROX Request Tracker, guest order tracking',
    breadcrumbLabel: 'Track Request',
  },
  '/portal': {
    title: 'Track Request | NITROX Technology',
    description:
      'Track your service order, specialist booking, or custom project request progress, review quotations, and download published deliverables with your Reference Code and Tracking Secret.',
    keywords: 'NITROX Request Tracker, guest order tracking',
    breadcrumbLabel: 'Track Request',
  },
  '/privacy-policy': {
    title: 'Privacy Policy | NITROX Technology',
    description: 'Read how NITROX Technology handles client submissions, project attachments, and privacy.',
    keywords: 'NITROX Technology privacy policy, data protection',
    breadcrumbLabel: 'Privacy Policy',
  },
  '/terms': {
    title: 'Terms & Conditions | NITROX Technology',
    description: 'Review NITROX Technology service delivery terms, intellectual property, and engagement conditions.',
    keywords: 'NITROX Technology terms and conditions',
    breadcrumbLabel: 'Terms & Conditions',
  },
  '/refund-policy': {
    title: 'Refund & Cancellation Policy | NITROX Technology',
    description: 'Review NITROX Technology project milestone refund and cancellation terms.',
    keywords: 'NITROX Technology refund policy',
    breadcrumbLabel: 'Refund Policy',
  },
  '/admin': {
    title: 'Admin Panel | NITROX Technology',
    description: 'NITROX Technology role-based administration and CMS management console.',
    keywords: 'NITROX Admin',
    breadcrumbLabel: 'Admin Panel',
  },
};

export function normalizeSeoPath(rawPath: string): string {
  const withoutQuery = (rawPath || '/').split('?')[0].split('#')[0].trim();
  if (!withoutQuery || withoutQuery === '/') return '/';
  return withoutQuery.length > 1 && withoutQuery.endsWith('/')
    ? withoutQuery.slice(0, -1)
    : withoutQuery;
}

export function isProtectedSeoPath(rawPath: string, explicitNoIndex = false): boolean {
  if (explicitNoIndex) return true;
  const clean = normalizeSeoPath(rawPath).toLowerCase();
  return (
    clean === '/admin' ||
    clean.startsWith('/admin/') ||
    clean === '/studio' ||
    clean.startsWith('/studio/') ||
    clean === '/track' ||
    clean.startsWith('/track/') ||
    clean === '/track-request' ||
    clean.startsWith('/track-request/') ||
    clean === '/portal' ||
    clean.startsWith('/portal/') ||
    clean === '/client' ||
    clean.startsWith('/client/') ||
    clean === '/dashboard' ||
    clean.startsWith('/dashboard/') ||
    clean === '/auth' ||
    clean.startsWith('/auth/')
  );
}

export function resolveAbsoluteAssetUrl(urlOrPath: string | undefined | null, origin: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const trimmed = (urlOrPath || '').trim();
  if (!trimmed) {
    return `${cleanOrigin}/assets/nitrox-logo-official.png`;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return `${cleanOrigin}${trimmed.startsWith('/') ? trimmed : `/${trimmed}`}`;
}

export function resolveRouteSeoMeta(params: {
  currentPath: string;
  title?: string;
  description?: string;
  noIndex?: boolean;
  settings: SiteSettings;
  services: Service[];
  projects: Project[];
  teamMembers?: TeamMember[];
}): ResolvedSeoMeta {
  const cleanPath = normalizeSeoPath(params.currentPath);
  let protectedRoute = isProtectedSeoPath(cleanPath, params.noIndex);

  let canonicalPath = cleanPath;
  if (cleanPath === '/service') canonicalPath = '/services';
  if (cleanPath === '/portfolio') canonicalPath = '/projects';
  if (cleanPath === '/solution') canonicalPath = '/solutions';
  if (cleanPath === '/tools') canonicalPath = '/skills';
  if (cleanPath === '/testimonials') canonicalPath = '/reviews';
  if (cleanPath === '/booking') canonicalPath = '/order';

  const metaEntry = ROUTE_SEO_META[canonicalPath] || ROUTE_SEO_META[cleanPath];
  let resolvedTitle =
    params.title ||
    metaEntry?.title ||
    params.settings.seo_defaults?.meta_title ||
    'NITROX Technology | International Software, 3D, UI/UX & Digital Growth Agency';
  let resolvedDescription =
    params.description ||
    metaEntry?.description ||
    params.settings.seo_defaults?.meta_description ||
    'International creative technology agency delivering full-stack web, software, Android, 3D, UI/UX, branding, marketing, and SEO systems.';
  let resolvedKeywords =
    metaEntry?.keywords ||
    (Array.isArray(params.settings.seo_defaults?.keywords)
      ? params.settings.seo_defaults.keywords.join(', ')
      : '') ||
    'NITROX Technology, software agency, full-stack web, 3D design, UI/UX, SEO';

  const breadcrumbItems: Array<{ name: string; path: string }> = [
    { name: 'Home', path: '/' },
  ];

  let matchedService: Service | undefined;
  let matchedProject: Project | undefined;
  let matchedTeamMember: TeamMember | undefined;

  if (cleanPath.startsWith('/services/')) {
    const rawSlug = cleanPath.replace('/services/', '').trim();
    const normalizedSlug = rawSlug === 'seo-digital-marketing' ? 'seo' : rawSlug;
    matchedService =
      params.services.find((s) => s.slug === normalizedSlug) ||
      params.services.find((s) => s.slug === rawSlug);
    canonicalPath = matchedService
      ? `/services/${matchedService.slug}`
      : `/services/${normalizedSlug}`;
    breadcrumbItems.push({ name: 'Services', path: '/services' });
    if (matchedService) {
      resolvedTitle = `${matchedService.name} | NITROX Technology Agency Service`;
      resolvedDescription =
        matchedService.short_description ||
        matchedService.tagline ||
        resolvedDescription;
      breadcrumbItems.push({ name: matchedService.name, path: `/services/${matchedService.slug}` });
    }
  } else if (cleanPath.startsWith('/projects/') || cleanPath.startsWith('/portfolio/')) {
    const slug = cleanPath.replace('/projects/', '').replace('/portfolio/', '').trim();
    matchedProject = params.projects.find((p) => p.slug === slug);
    canonicalPath = matchedProject ? `/projects/${matchedProject.slug}` : `/projects/${slug}`;
    breadcrumbItems.push({ name: 'Projects', path: '/projects' });
    if (matchedProject) {
      resolvedTitle = `${matchedProject.name} — Case Study | NITROX Technology`;
      resolvedDescription =
        matchedProject.summary || matchedProject.tagline || resolvedDescription;
      breadcrumbItems.push({ name: matchedProject.name, path: canonicalPath });
    }
  } else if (cleanPath.startsWith('/team/') || cleanPath.startsWith('/member/')) {
    const slug = cleanPath.replace('/team/', '').replace('/member/', '').trim();
    const resolution = findMemberProfileResolution(params.teamMembers || [], slug);
    if (resolution.status === 'found' && resolution.member) {
      matchedTeamMember = resolution.member;
      const canonicalSlug = resolveMemberCanonicalSlug(matchedTeamMember);
      canonicalPath = `/team/${canonicalSlug}`;
      breadcrumbItems.push({ name: 'Our Teams', path: '/team' });
      resolvedTitle = `${matchedTeamMember.full_name} — ${matchedTeamMember.role_title} | NITROX Technology`;
      resolvedDescription =
        matchedTeamMember.short_intro ||
        matchedTeamMember.bio ||
        matchedTeamMember.experience_summary ||
        `${matchedTeamMember.full_name} leads ${matchedTeamMember.department} at NITROX Technology.`;
      resolvedKeywords = `${matchedTeamMember.full_name}, ${matchedTeamMember.department}, NITROX Technology, ${(matchedTeamMember.skills || []).slice(0, 6).join(', ')}`;
      breadcrumbItems.push({ name: matchedTeamMember.full_name, path: canonicalPath });
    } else {
      // Unpublished or nonexistent profile pages must never be indexed in SEO
      protectedRoute = true;
      canonicalPath = `/team/${slug}`;
      resolvedTitle = 'Team Member Profile | NITROX Technology';
      resolvedDescription =
        'Requested NITROX Technology team member profile is currently unavailable or unpublished.';
    }
  } else if (canonicalPath !== '/') {
    breadcrumbItems.push({
      name: metaEntry?.breadcrumbLabel || canonicalPath.replace(/^\//, '').replace(/-/g, ' '),
      path: canonicalPath,
    });
  }

  const fullTitle = resolvedTitle.includes('NITROX')
    ? resolvedTitle
    : `${resolvedTitle} | NITROX Technology`;

  return {
    title: fullTitle,
    description: resolvedDescription,
    keywords: resolvedKeywords,
    isProtectedRoute: protectedRoute,
    canonicalPath,
    breadcrumbItems,
    matchedService,
    matchedProject,
    matchedTeamMember,
  };
}

export function buildHreflangAlternates(params: {
  origin: string;
  canonicalPath: string;
  languages: readonly LanguageDefinition[];
  isProtectedRoute: boolean;
}): Array<{ hreflang: string; href: string }> {
  if (params.isProtectedRoute) return [];
  const cleanOrigin = params.origin.replace(/\/+$/, '');
  const baseUrl = `${cleanOrigin}${params.canonicalPath === '/' ? '/' : params.canonicalPath}`;
  const seen = new Set<string>();
  const alternates: Array<{ hreflang: string; href: string }> = [];

  for (const lang of params.languages) {
    if (lang.isEnabled === false) continue;
    const hreflang = (lang.bcp47 || lang.code).trim();
    if (!hreflang || seen.has(hreflang.toLowerCase())) continue;
    seen.add(hreflang.toLowerCase());
    alternates.push({
      hreflang,
      href: lang.code === 'en' ? baseUrl : `${baseUrl}?lang=${encodeURIComponent(lang.code)}`,
    });
  }

  alternates.push({
    hreflang: 'x-default',
    href: baseUrl,
  });

  return alternates;
}

export function buildUnifiedStructuredDataGraph(params: {
  origin: string;
  seo: ResolvedSeoMeta;
  settings: SiteSettings;
  languages: readonly LanguageDefinition[];
}): Record<string, unknown> {
  const cleanOrigin = params.origin.replace(/\/+$/, '');
  const logoUrl = resolveAbsoluteAssetUrl('/assets/nitrox-logo-official.png', cleanOrigin);
  const ogImageUrl = resolveAbsoluteAssetUrl(params.settings.seo_defaults?.og_image, cleanOrigin);
  const email = sanitizePublicAgencyEmail(params.settings.contact_email);
  const telephone =
    params.settings.whatsapp_number || params.settings.contact_phone || '+8801866075871';
  const canonicalUrl = `${cleanOrigin}${params.seo.canonicalPath === '/' ? '' : params.seo.canonicalPath}`;
  const inLanguage = params.languages.map((l) => l.bcp47 || l.code);

  const graph: Array<Record<string, unknown>> = [
    {
      '@type': 'Organization',
      '@id': `${cleanOrigin}/#organization`,
      name: 'NITROX Technology',
      url: cleanOrigin,
      logo: {
        '@type': 'ImageObject',
        url: logoUrl,
      },
      email,
      telephone,
      slogan: 'Empowering Brands Through Creative Solutions',
      department: [
        { '@type': 'Organization', name: 'Programming & SEO Department' },
        { '@type': 'Organization', name: 'Creative & 3D / UI-UX Department' },
        { '@type': 'Organization', name: 'Marketing & Graphics Department' },
        { '@type': 'Organization', name: 'Project Management & Cybersecurity Department' },
      ],
    },
    {
      '@type': 'WebSite',
      '@id': `${cleanOrigin}/#website`,
      name: 'NITROX Technology',
      url: cleanOrigin,
      publisher: { '@id': `${cleanOrigin}/#organization` },
      inLanguage,
    },
    {
      '@type': 'ProfessionalService',
      '@id': `${cleanOrigin}/#professional-service`,
      name: 'NITROX Technology',
      url: canonicalUrl,
      image: ogImageUrl,
      email,
      telephone,
      description: params.seo.description,
      provider: { '@id': `${cleanOrigin}/#organization` },
    },
  ];

  if (!params.seo.isProtectedRoute && params.seo.breadcrumbItems.length > 0) {
    graph.push({
      '@type': 'BreadcrumbList',
      itemListElement: params.seo.breadcrumbItems.map((item, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        name: item.name,
        item: `${cleanOrigin}${item.path === '/' ? '/' : item.path}`,
      })),
    });
  }

  if (params.seo.matchedService) {
    graph.push({
      '@type': 'Service',
      name: params.seo.matchedService.name,
      description: params.seo.description,
      serviceType: params.seo.matchedService.category_label || params.seo.matchedService.tagline || 'Technology Service',
      url: canonicalUrl,
      provider: { '@id': `${cleanOrigin}/#organization` },
    });
  }

  if (params.seo.matchedProject) {
    graph.push({
      '@type': 'CreativeWork',
      name: params.seo.matchedProject.name,
      description: params.seo.description,
      url: canonicalUrl,
      creator: { '@id': `${cleanOrigin}/#organization` },
    });
  }

  if (params.seo.matchedTeamMember && !params.seo.isProtectedRoute) {
    const m = params.seo.matchedTeamMember;
    const safeAvatar = sanitizeImageSrc(m.avatar_url);
    const sameAs = resolveMemberSocialLinksForDisplay(m)
      .filter((s) => s.platform !== 'email' && /^https?:\/\//i.test(s.url))
      .map((s) => s.url);

    graph.push({
      '@type': 'Person',
      name: m.full_name,
      jobTitle: m.role_title,
      description: params.seo.description,
      url: canonicalUrl,
      worksFor: { '@id': `${cleanOrigin}/#organization` },
      ...(safeAvatar
        ? { image: resolveAbsoluteAssetUrl(safeAvatar, cleanOrigin) }
        : {}),
      ...(m.skills && m.skills.length > 0 ? { knowsAbout: m.skills.slice(0, 12) } : {}),
      ...(sameAs.length > 0 ? { sameAs } : {}),
    });
  }

  return {
    '@context': 'https://schema.org',
    '@graph': graph,
  };
}
