import type { DemoProject, Project, SiteVideoAnimation, WebsiteSectionMedia } from '../types/database';
import { sanitizeVideoUrl } from './videoAnimation';
import { sanitizeImageSrc, sanitizeSafeUrl } from './svgSanitizer';

export interface ProjectVideoSlide {
  id: string;
  projectSlug: string | null;
  title: string;
  tagline: string;
  description: string;
  category: string;
  status: string;
  videoUrl: string;
  posterUrl: string;
  techStack: string[];
  keyOutcomes: string[];
  liveUrl: string | null;
  department: string;
}

const VERIFIED_PROJECT_VIDEO_POOL: Array<{
  videoUrl: string;
  posterUrl: string;
}> = [];

const STATIC_MEDIA_BASELINE_TIMESTAMP = '2026-01-15T00:00:00.000Z';
const STATIC_VIDEO_BASELINE_TIMESTAMP = '2025-01-01T00:00:00.000Z';

function isCustomSectionMediaVideo(item: WebsiteSectionMedia): boolean {
  const url = (item.media_url || '').trim();
  if (!item.id.startsWith('wsm-')) return true;
  if (url && !url.startsWith('/assets/')) return true;
  return Boolean(
    item.updated_at &&
      item.updated_at !== STATIC_MEDIA_BASELINE_TIMESTAMP &&
      item.updated_at !== item.created_at
  );
}

function isCustomSiteVideoEntry(item: SiteVideoAnimation): boolean {
  const url = (item.video_url || '').trim();
  if (!item.id.startsWith('vid-')) return true;
  if (url && !url.startsWith('/assets/')) return true;
  return Boolean(
    item.updated_at &&
      item.updated_at !== STATIC_VIDEO_BASELINE_TIMESTAMP &&
      item.updated_at !== item.created_at
  );
}

/**
 * Builds the ordered list of Project Video Showcase slides from live Supabase projects,
 * Admin-uploaded demo/media items, and section video placements.
 *
 * Priority order ensures newly uploaded Featured Project CMS videos and custom project
 * animations appear immediately instead of being buried behind fallback-only project rows:
 * 1) Published projects with explicit project-level or matching demo video URLs
 * 2) Published custom/admin-uploaded `featured_projects` WebsiteSectionMedia videos
 * 3) Enabled `'projects'` / custom `SiteVideoAnimation` entries
 * 4) Published standalone `demoProjects` with explicit video URLs
 * 5) Remaining published projects (using unused project/custom videos before static pool fallbacks)
 * 6) Remaining baseline published `featured_projects` WebsiteSectionMedia videos
 */
export function buildProjectVideoSlides(
  projects: Project[],
  demoProjects: DemoProject[] = [],
  videoAnimations: SiteVideoAnimation[] = [],
  sectionMedia: WebsiteSectionMedia[] = []
): ProjectVideoSlide[] {
  const publishedProjects = (projects || [])
    .filter((p) => p.is_published)
    .sort((a, b) => a.display_order - b.display_order);

  const publishedDemos = (demoProjects || [])
    .filter((d) => d.is_published)
    .sort((a, b) => a.display_order - b.display_order);

  const enabledAnimations = (videoAnimations || [])
    .filter((v) => v.is_enabled && Boolean(sanitizeVideoUrl(v.video_url)))
    .sort((a, b) => a.display_order - b.display_order);

  const projectSectionAnimations = enabledAnimations.filter(
    (v) => v.section === 'projects' || isCustomSiteVideoEntry(v)
  );

  const publishedSectionVideos = (sectionMedia || [])
    .filter(
      (item) =>
        item.section_key === 'featured_projects' &&
        item.media_type === 'video' &&
        item.is_published !== false &&
        item.is_deleted !== true &&
        Boolean(sanitizeVideoUrl(item.media_url))
    )
    .sort((a, b) => {
      if (Boolean(a.is_primary) !== Boolean(b.is_primary)) {
        return a.is_primary ? -1 : 1;
      }
      return (a.display_order || 0) - (b.display_order || 0);
    });

  const customSectionVideos = publishedSectionVideos.filter(isCustomSectionMediaVideo);
  const baselineSectionVideos = publishedSectionVideos.filter((v) => !isCustomSectionMediaVideo(v));

  const slides: ProjectVideoSlide[] = [];
  const usedVideoUrls = new Set<string>();
  const usedSlugs = new Set<string>();
  const fallbackOnlyProjects: Array<{
    project: Project;
    matchingDemo: DemoProject | undefined;
    idx: number;
  }> = [];

  // 1) Published projects with explicit project or matching demo videos
  publishedProjects.forEach((project, idx) => {
    const directVideo =
      sanitizeVideoUrl(project.video_url) ||
      (Array.isArray(project.video_urls) && project.video_urls.length > 0
        ? sanitizeVideoUrl(project.video_urls[0])
        : null);

    const matchingDemo = publishedDemos.find(
      (d) =>
        (d.slug === project.slug ||
          d.title.toLowerCase().includes(project.name.toLowerCase())) &&
        Boolean(sanitizeVideoUrl(d.video_url))
    );

    const demoVideo = matchingDemo ? sanitizeVideoUrl(matchingDemo.video_url) : null;
    const explicitVideoUrl = directVideo || demoVideo;

    if (!explicitVideoUrl) {
      fallbackOnlyProjects.push({ project, matchingDemo, idx });
      return;
    }

    const resolvedPosterUrl =
      sanitizeImageSrc(project.cover_image) ||
      (matchingDemo ? sanitizeImageSrc(matchingDemo.cover_image || matchingDemo.preview_image) : null) ||
      (VERIFIED_PROJECT_VIDEO_POOL.length > 0
        ? VERIFIED_PROJECT_VIDEO_POOL[idx % VERIFIED_PROJECT_VIDEO_POOL.length].posterUrl
        : '');

    usedVideoUrls.add(explicitVideoUrl);
    if (project.slug) {
      usedSlugs.add(project.slug);
    }

    slides.push({
      id: `video-slide-${project.id}`,
      projectSlug: project.slug || null,
      title: project.name,
      tagline: project.tagline || project.category_name || 'Agency Engineering Showcase',
      description:
        project.summary ||
        project.description ||
        'Engineered by NITROX Technology across full-stack software, 3D visualization, UI/UX, and security.',
      category: project.category_name || 'Digital Product Engineering',
      status: project.status || 'Active',
      videoUrl: explicitVideoUrl,
      posterUrl: resolvedPosterUrl,
      techStack: Array.isArray(project.tech_stack) ? project.tech_stack.slice(0, 6) : [],
      keyOutcomes: Array.isArray(project.key_outcomes)
        ? project.key_outcomes.slice(0, 3)
        : [],
      liveUrl: project.live_url ? sanitizeSafeUrl(project.live_url) : null,
      department: project.assigned_department || 'Multi-Department Delivery',
    });
  });

  // 2) Custom/admin-uploaded Featured Projects CMS videos (shown BEFORE fallback-only projects)
  customSectionVideos.forEach((item, idx) => {
    const safeVid = sanitizeVideoUrl(item.media_url);
    if (!safeVid || usedVideoUrls.has(safeVid)) return;
    usedVideoUrls.add(safeVid);
    const poolFallback =
      VERIFIED_PROJECT_VIDEO_POOL.length > 0
        ? VERIFIED_PROJECT_VIDEO_POOL[idx % VERIFIED_PROJECT_VIDEO_POOL.length]
        : null;
    slides.push({
      id: `wsm-video-${item.id}`,
      projectSlug: null,
      title: item.title || 'Featured Project Motion Reel',
      tagline: 'Website Media Manager · Featured Video',
      description:
        item.description ||
        'Published video asset managed dynamically through the NITROX Website Media Manager.',
      category: 'Featured Showcase',
      status: 'Published Media',
      videoUrl: safeVid,
      posterUrl: sanitizeImageSrc(item.thumbnail_url) || poolFallback?.posterUrl || '',
      techStack: [],
      keyOutcomes: [],
      liveUrl: null,
      department: 'NITROX Media CMS',
    });
  });

  // 3) Enabled project-section / custom site video animations
  projectSectionAnimations.forEach((anim, idx) => {
    const safeVid = sanitizeVideoUrl(anim.video_url);
    if (!safeVid || usedVideoUrls.has(safeVid)) return;
    usedVideoUrls.add(safeVid);
    const poolFallback =
      VERIFIED_PROJECT_VIDEO_POOL.length > 0
        ? VERIFIED_PROJECT_VIDEO_POOL[idx % VERIFIED_PROJECT_VIDEO_POOL.length]
        : null;
    slides.push({
      id: `anim-video-${anim.id}`,
      projectSlug: null,
      title: anim.title || 'Agency Motion Showcase',
      tagline: `Video Animation Manager · ${anim.section.toUpperCase()}`,
      description:
        anim.visual_theme ||
        anim.animation_style ||
        'Published motion showcase managed via NITROX Video Animation Manager.',
      category: 'Featured Motion',
      status: 'Live Animation',
      videoUrl: safeVid,
      posterUrl:
        sanitizeImageSrc(anim.poster_url || anim.fallback_image_url) || poolFallback?.posterUrl || '',
      techStack: [],
      keyOutcomes: [],
      liveUrl: null,
      department: 'NITROX Motion Engine',
    });
  });

  // 4) Standalone Admin-uploaded video demos from Demo & Media Library
  publishedDemos.forEach((demo, idx) => {
    const safeDemoVideo = sanitizeVideoUrl(demo.video_url);
    if (!safeDemoVideo) return;
    if (demo.slug && usedSlugs.has(demo.slug)) return;
    if (usedVideoUrls.has(safeDemoVideo) && slides.length >= 4) return;

    const poolFallback =
      VERIFIED_PROJECT_VIDEO_POOL.length > 0
        ? VERIFIED_PROJECT_VIDEO_POOL[idx % VERIFIED_PROJECT_VIDEO_POOL.length]
        : null;

    usedVideoUrls.add(safeDemoVideo);
    slides.push({
      id: `demo-slide-${demo.id}`,
      projectSlug: null,
      title: demo.title,
      tagline: demo.badge_text || demo.category || 'Interactive Demo Showcase',
      description:
        demo.short_description ||
        demo.full_description ||
        'Live visual demonstration uploaded through the NITROX Technology Admin Media Library.',
      category: demo.category || 'Interactive Media',
      status: demo.badge_text || 'Live Demo',
      videoUrl: safeDemoVideo,
      posterUrl:
        sanitizeImageSrc(demo.cover_image || demo.preview_image) ||
        poolFallback?.posterUrl ||
        '',
      techStack: Array.isArray(demo.technologies) ? demo.technologies.slice(0, 6) : [],
      keyOutcomes: [],
      liveUrl: demo.demo_url ? sanitizeSafeUrl(demo.demo_url) : null,
      department: 'NITROX Creative & Engineering',
    });
  });

  // 5) Remaining published projects without direct video URLs
  fallbackOnlyProjects.forEach(({ project, matchingDemo, idx }) => {
    const animPool =
      projectSectionAnimations.length > 0 ? projectSectionAnimations : enabledAnimations;
    const animFallback =
      animPool.length > 0 ? animPool[idx % animPool.length] : undefined;
    const poolFallback =
      VERIFIED_PROJECT_VIDEO_POOL.length > 0
        ? VERIFIED_PROJECT_VIDEO_POOL[idx % VERIFIED_PROJECT_VIDEO_POOL.length]
        : null;

    const resolvedVideoUrl =
      (animFallback ? sanitizeVideoUrl(animFallback.video_url) : null) ||
      poolFallback?.videoUrl ||
      null;

    if (!resolvedVideoUrl) return;

    const resolvedPosterUrl =
      sanitizeImageSrc(project.cover_image) ||
      (matchingDemo ? sanitizeImageSrc(matchingDemo.cover_image || matchingDemo.preview_image) : null) ||
      (animFallback ? sanitizeImageSrc(animFallback.poster_url || animFallback.fallback_image_url) : null) ||
      poolFallback?.posterUrl ||
      '';

    usedVideoUrls.add(resolvedVideoUrl);
    if (project.slug) {
      usedSlugs.add(project.slug);
    }

    slides.push({
      id: `video-slide-${project.id}`,
      projectSlug: project.slug || null,
      title: project.name,
      tagline: project.tagline || project.category_name || 'Agency Engineering Showcase',
      description:
        project.summary ||
        project.description ||
        'Engineered by NITROX Technology across full-stack software, 3D visualization, UI/UX, and security.',
      category: project.category_name || 'Digital Product Engineering',
      status: project.status || 'Active',
      videoUrl: resolvedVideoUrl,
      posterUrl: resolvedPosterUrl,
      techStack: Array.isArray(project.tech_stack) ? project.tech_stack.slice(0, 6) : [],
      keyOutcomes: Array.isArray(project.key_outcomes)
        ? project.key_outcomes.slice(0, 3)
        : [],
      liveUrl: project.live_url ? sanitizeSafeUrl(project.live_url) : null,
      department: project.assigned_department || 'Multi-Department Delivery',
    });
  });

  // 6) Remaining baseline Featured Projects videos not yet included
  baselineSectionVideos.forEach((item, idx) => {
    const safeVid = sanitizeVideoUrl(item.media_url);
    if (!safeVid || usedVideoUrls.has(safeVid)) return;
    usedVideoUrls.add(safeVid);
    const poolFallback =
      VERIFIED_PROJECT_VIDEO_POOL.length > 0
        ? VERIFIED_PROJECT_VIDEO_POOL[idx % VERIFIED_PROJECT_VIDEO_POOL.length]
        : null;
    slides.push({
      id: `wsm-video-${item.id}`,
      projectSlug: null,
      title: item.title || 'Featured Project Motion Reel',
      tagline: 'Website Media Manager · Featured Video',
      description:
        item.description ||
        'Published video asset managed dynamically through the NITROX Website Media Manager.',
      category: 'Featured Showcase',
      status: 'Published Media',
      videoUrl: safeVid,
      posterUrl: sanitizeImageSrc(item.thumbnail_url) || poolFallback?.posterUrl || '',
      techStack: [],
      keyOutcomes: [],
      liveUrl: null,
      department: 'NITROX Media CMS',
    });
  });

  return slides;
}

/**
 * Computes the next slide index and horizontal animation direction:
 * - direction = 1: current slide exits left (-100%), next slide enters from right (+100%)
 * - direction = -1: current slide exits right (+100%), previous slide enters from left (-100%)
 */
export function computeNextCarouselSlide(
  currentIndex: number,
  totalSlides: number,
  action: 'next' | 'prev' | number
): { nextIndex: number; direction: 1 | -1 } {
  const safeTotal = Math.max(1, totalSlides);
  const safeCurrent = ((currentIndex % safeTotal) + safeTotal) % safeTotal;

  if (action === 'next') {
    return {
      nextIndex: (safeCurrent + 1) % safeTotal,
      direction: 1,
    };
  }

  if (action === 'prev') {
    return {
      nextIndex: (safeCurrent - 1 + safeTotal) % safeTotal,
      direction: -1,
    };
  }

  const target = ((action % safeTotal) + safeTotal) % safeTotal;
  return {
    nextIndex: target,
    direction: target >= safeCurrent ? 1 : -1,
  };
}

export interface CarouselAutoplayInput {
  isInViewport: boolean;
  isUserPaused: boolean;
  prefersReducedMotion: boolean;
  hasVideoError: boolean;
}

/**
 * Determines whether the active carousel video should actively play.
 * Videos only autoplay when inside the viewport, not paused by the user,
 * and when reduced-motion is not active.
 */
export function shouldAutoplayCarouselVideo(input: CarouselAutoplayInput): boolean {
  if (!input.isInViewport) return false;
  if (input.isUserPaused) return false;
  if (input.prefersReducedMotion) return false;
  if (input.hasVideoError) return false;
  return true;
}
