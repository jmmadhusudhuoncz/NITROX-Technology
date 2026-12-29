import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Code2,
  Database,
  Download,
  ExternalLink,
  FileArchive,
  FileCode,
  Github,
  Globe,
  Images,
  Layers,
  Maximize2,
  Palette,
  Play,
  Quote,
  Shield,
  SlidersHorizontal,
  Smartphone,
  Wrench,
  X,
} from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { TechnologyIcon } from '../components/TechnologyIcon';
import { ScrollReveal } from '../components/ScrollReveal';
import { MediaVideoPlayer } from '../components/MediaVideoPlayer';
import { OptimizedImage } from '../components/OptimizedImage';
import { ProjectCustomizationModal } from '../components/ProjectCustomizationModal';
import { PromotionalAdSlot } from '../components/PromotionalAdOverlay';
import { useSectionLoadState } from '../hooks/useDelayedSkeleton';
import {
  ProjectDetailSkeleton,
  SectionErrorRetryCard,
  SectionPendingPlaceholder,
} from '../components/NitroxSkeletons';
import { sanitizeImageSrc } from '../utils/svgSanitizer';
import { triggerVerifiedDownload } from '../utils/downloadHelper';
import { resolveProjectProof } from '../utils/projectProof';
import { resolveUniqueProjectMediaUrl } from '../utils/visualAssetAudit';
import {
  isPubliclyVisibleProject,
  parseSafeYouTubeEmbedUrl,
  PROJECT_STATUS_META,
  resolveProjectCategoryLabel,
  resolveStructuredDevelopmentInfo,
  resolveVerifiedExternalLink,
} from '../utils/projectShowcase';
import type { ProjectAttachment } from '../types/database';

interface ProjectDetailPageProps {
  slug: string;
  onNavigate: (path: string) => void;
}

function getAttachmentIcon(kind: ProjectAttachment['kind']) {
  switch (kind) {
    case 'APK':
      return Smartphone;
    case 'Source Code':
      return FileCode;
    case 'Design File':
      return Palette;
    default:
      return FileArchive;
  }
}

export function ProjectDetailPage({ slug, onNavigate }: ProjectDetailPageProps) {
  const {
    projects,
    projectCategories,
    caseStudies,
    testimonials,
    appReleases,
    sectionMedia,
    initialLoading,
    dataError,
    refreshBundle,
  } = useSite();

  const normalizedSlug =
    slug === 'nitrox-technology' ? 'nitrox-technologies' : slug;
  const project = projects.find(
    (p) => p.slug === normalizedSlug || p.slug === slug
  );

  const [activeGalleryIdx, setActiveGalleryIdx] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);
  const [customizeOpen, setCustomizeOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('customize') === '1';
  });

  useEffect(() => {
    setActiveGalleryIdx(0);
    setLightboxOpen(false);
  }, [slug]);

  useEffect(() => {
    if (!lightboxOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxOpen]);

  const relatedProjects = useMemo(
    () =>
      projects
        .filter((p) => isPubliclyVisibleProject(p) && p.id !== project?.id)
        .slice(0, 3),
    [projects, project?.id]
  );

  const projectReleases = useMemo(
    () => appReleases.filter((r) => r.project_id === project?.id && r.is_published),
    [appReleases, project?.id]
  );

  const detailLoadState = useSectionLoadState({
    isLoading: initialLoading,
    hasData: !initialLoading && Boolean(project && isPubliclyVisibleProject(project)),
    error: dataError,
  });

  if (detailLoadState === 'pending') {
    return (
      <div className="min-h-[70vh] bg-[#050814] text-white py-10 sm:py-16">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <SectionPendingPlaceholder minHeightClass="min-h-[60vh]" />
        </div>
      </div>
    );
  }

  if (detailLoadState === 'skeleton') {
    return <ProjectDetailSkeleton />;
  }

  if (detailLoadState === 'error') {
    return (
      <div className="min-h-[70vh] bg-[#050814] text-white flex items-center justify-center p-6 sm:p-10">
        <div className="max-w-lg w-full">
          <SectionErrorRetryCard
            title="Unable to Load Project Details"
            message={dataError || 'Could not reach Supabase to load this project.'}
            onRetry={() => void refreshBundle()}
            testId="project-detail-error"
          />
        </div>
      </div>
    );
  }

  if (!project || !isPubliclyVisibleProject(project)) {
    return (
      <div className="min-h-[70vh] bg-[#050814] text-white flex flex-col items-center justify-center p-8 text-center">
        <div className="max-w-md w-full rounded-2xl bg-[#0A1128] border border-white/15 p-8 space-y-4">
          <h1 className="font-display text-2xl font-extrabold text-white">
            Project Not Found
          </h1>
          <p className="text-sm text-white/70">
            This project may have been moved, unpublished, or removed.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('/projects')}
            className="px-5 py-2.5 rounded-xl bg-[#B7FF00] text-[#050814] text-xs font-extrabold cursor-pointer"
          >
            Back to Featured Projects
          </button>
        </div>
      </div>
    );
  }

  const categoryLabel = resolveProjectCategoryLabel(project, projectCategories);
  const statusMeta = PROJECT_STATUS_META[project.status] || {
    label: 'Completed',
    toneClass: 'text-[#B7FF00]',
  };
  const proof = resolveProjectProof(project, caseStudies, testimonials);

  // Merge cover, gallery screenshots, and design previews cleanly without duplicates
  const allGalleryImages = Array.from(
    new Set(
      [
        ...proof.galleryImages,
        ...(Array.isArray(project.design_previews)
          ? project.design_previews.map((u) => sanitizeImageSrc(u)).filter((u): u is string => Boolean(u))
          : []),
      ].filter(Boolean)
    )
  );
  const fallbackUniqueCover = resolveUniqueProjectMediaUrl(project, 0, sectionMedia);
  const activeImage =
    allGalleryImages[activeGalleryIdx] ||
    sanitizeImageSrc(project.cover_image) ||
    fallbackUniqueCover ||
    '';

  const devInfo = resolveStructuredDevelopmentInfo(project);
  const devGroups = [
    { label: 'Frontend Technologies', items: devInfo.frontend, icon: Code2 },
    { label: 'Backend Technologies', items: devInfo.backend, icon: Layers },
    { label: 'Database Technologies', items: devInfo.database, icon: Database },
    { label: 'Frameworks & Libraries', items: devInfo.frameworks, icon: Wrench },
    { label: 'Tools & Software', items: devInfo.tools, icon: Palette },
    { label: 'Development Skills', items: devInfo.skills, icon: CheckCircle2 },
  ].filter((g) => g.items.length > 0);

  const liveUrl =
    resolveVerifiedExternalLink(project.live_url) ||
    resolveVerifiedExternalLink(project.demo_url) ||
    resolveVerifiedExternalLink(project.demo_preview_url);
  const githubUrl = resolveVerifiedExternalLink(project.github_url);
  const youtubeEmbed =
    parseSafeYouTubeEmbedUrl(project.youtube_url) ||
    parseSafeYouTubeEmbedUrl(project.video_url);
  const uploadedVideoUrl =
    project.video_url && !parseSafeYouTubeEmbedUrl(project.video_url)
      ? project.video_url.trim()
      : null;
  const videoPoster =
    sanitizeImageSrc(project.video_poster_url) ||
    sanitizeImageSrc(project.cover_image) ||
    fallbackUniqueCover ||
    activeImage ||
    undefined;

  const hasDemoOrMedia = Boolean(liveUrl || githubUrl || youtubeEmbed || uploadedVideoUrl);

  const mainFeatures = proof.featuresList;
  const integrations = Array.isArray(project.integrations) ? project.integrations.filter(Boolean) : [];
  const securityFeatures = Array.isArray(project.security_features)
    ? project.security_features.filter(Boolean)
    : [];
  const projectResults =
    Array.isArray(project.project_results) && project.project_results.length > 0
      ? project.project_results.filter(Boolean)
      : proof.outcomesList;

  const attachments: ProjectAttachment[] = Array.isArray(project.attachments)
    ? project.attachments
    : [];
  const linkedCaseStudy = proof.linkedCaseStudy;
  const verifiedQuote =
    project.client_review_quote || proof.matchedTestimonial?.quote || null;
  const verifiedAuthor =
    project.client_review_author || proof.matchedTestimonial?.author_name || null;
  const verifiedRole =
    project.client_review_role ||
    [proof.matchedTestimonial?.author_role, proof.matchedTestimonial?.company_name]
      .filter(Boolean)
      .join(' · ') ||
    null;

  return (
    <div className="min-h-screen bg-[#050814] text-white py-10 sm:py-16">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        {/* Top Bar: Back + Customize CTA */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
          <button
            type="button"
            onClick={() => onNavigate('/projects')}
            className="inline-flex items-center gap-2 text-xs font-mono font-bold text-white/75 hover:text-[#B7FF00] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Featured Projects</span>
          </button>

          <button
            type="button"
            onClick={() => setCustomizeOpen(true)}
            data-testid="customize-this-project-top-btn"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#B7FF00] hover:bg-[#C8FF33] text-[#050814] text-xs sm:text-sm font-extrabold transition-colors cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>Customize This Project</span>
          </button>
        </div>

        {/* A. PROJECT OVERVIEW */}
        <section
          aria-labelledby="project-overview-heading"
          className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
        >
          <div className="lg:col-span-7 space-y-5">
            {/* Unboxed Metadata Line */}
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono text-white/65">
              <span className="text-[#B7FF00] font-bold">{categoryLabel}</span>
              <span aria-hidden="true">·</span>
              <span className={statusMeta.toneClass}>{statusMeta.label}</span>
              {(project.completion_date || project.release_year) && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Calendar className="w-3.5 h-3.5 text-[#164BFF]" />
                    <span>{project.completion_date || project.release_year}</span>
                  </span>
                </>
              )}
            </div>

            <h1
              id="project-overview-heading"
              className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-white leading-[1.06] text-balance"
            >
              {project.name}
            </h1>

            {project.tagline && (
              <p className="text-base sm:text-lg font-medium text-[#B7FF00]/95 leading-snug">
                {project.tagline}
              </p>
            )}

            <p className="text-sm sm:text-base text-white/80 leading-relaxed">
              {project.description || project.summary}
            </p>

            {(project.objectives || project.problem_statement) && (
              <div className="rounded-2xl bg-[#0A1128] border border-white/12 p-5 space-y-2">
                <h2 className="text-xs font-mono font-bold text-[#B7FF00]">
                  Project Objectives
                </h2>
                <p className="text-sm text-white/80 leading-relaxed">
                  {project.objectives || project.problem_statement}
                </p>
              </div>
            )}

            {/* Primary Actions */}
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setCustomizeOpen(true)}
                data-testid="customize-this-project-btn"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#B7FF00] hover:bg-[#C8FF33] text-[#050814] text-sm font-extrabold transition-colors cursor-pointer"
              >
                <SlidersHorizontal className="w-4 h-4" />
                <span>Customize This Project</span>
              </button>

              {liveUrl && (
                <a
                  href={liveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#164BFF] hover:bg-[#2456FF] text-white text-sm font-bold transition-colors"
                >
                  <Globe className="w-4 h-4 text-[#B7FF00]" />
                  <span>Live Website</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}

              {githubUrl && (
                <a
                  href={githubUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#0A1128] hover:bg-white/10 border border-white/15 text-white text-sm font-bold transition-colors"
                >
                  <Github className="w-4 h-4 text-[#B7FF00]" />
                  <span>GitHub Repository</span>
                </a>
              )}
            </div>
          </div>

          {/* Primary Showcase Image */}
          <div className="lg:col-span-5 space-y-3">
            <div className="relative rounded-2xl overflow-hidden bg-[#0A1128] border border-white/12 aspect-[16/10]">
              {activeImage ? (
                <>
                  <OptimizedImage
                    src={activeImage}
                    alt={`${project.name} preview`}
                    priority
                    withSkeleton
                    referrerPolicy="no-referrer"
                    sizes="(max-width: 1024px) 100vw, 480px"
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setLightboxOpen(true)}
                    aria-label="Open fullscreen image preview"
                    className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#050814]/85 hover:bg-[#164BFF] border border-white/20 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Maximize2 className="w-3.5 h-3.5 text-[#B7FF00]" />
                    <span>Expand</span>
                  </button>
                </>
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center">
                  <Layers className="w-10 h-10 text-[#164BFF] mb-2" />
                  <span className="text-sm font-bold text-white/75">{project.name}</span>
                </div>
              )}
            </div>

            {allGalleryImages.length > 1 && (
              <div className="grid grid-cols-4 gap-2">
                {allGalleryImages.slice(0, 8).map((imgUrl, idx) => (
                  <button
                    key={`${imgUrl}-${idx}`}
                    type="button"
                    onClick={() => setActiveGalleryIdx(idx)}
                    aria-label={`View screenshot ${idx + 1}`}
                    className={`aspect-[16/10] rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${
                      activeGalleryIdx === idx
                        ? 'border-[#B7FF00]'
                        : 'border-white/10 opacity-70 hover:opacity-100'
                    }`}
                  >
                    <OptimizedImage
                      src={imgUrl}
                      alt=""
                      preferSmall
                      referrerPolicy="no-referrer"
                      sizes="110px"
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* B. DEVELOPMENT INFORMATION */}
        <ScrollReveal>
          <section
            aria-labelledby="dev-info-heading"
            className="rounded-2xl bg-[#0A1128] border border-white/12 p-6 sm:p-8 space-y-6"
          >
            <div className="space-y-1.5 border-b border-white/10 pb-4">
              <span className="text-xs font-mono font-bold text-[#B7FF00]">
                01. DEVELOPMENT INFORMATION
              </span>
              <h2
                id="dev-info-heading"
                className="font-display text-2xl sm:text-3xl font-extrabold text-white"
              >
                Architecture, Process &amp; Technical Stack
              </h2>
            </div>

            {(project.development_process || project.solution_architecture) && (
              <div className="space-y-2">
                <h3 className="text-xs font-mono font-bold text-white/65">
                  Development Process &amp; Architecture
                </h3>
                <p className="text-sm sm:text-base text-white/80 leading-relaxed">
                  {project.development_process || project.solution_architecture}
                </p>
              </div>
            )}

            {devGroups.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {devGroups.map((group) => {
                  const Icon = group.icon;
                  return (
                    <div
                      key={group.label}
                      className="rounded-xl bg-[#050814] border border-white/10 p-4 space-y-3"
                    >
                      <div className="flex items-center gap-2 text-xs font-mono font-bold text-[#B7FF00]">
                        <Icon className="w-4 h-4 text-[#164BFF]" />
                        <span>{group.label}</span>
                      </div>
                      <ul className="space-y-2">
                        {group.items.map((tech) => (
                          <li
                            key={tech}
                            className="flex items-center gap-2 text-xs sm:text-sm text-white/90 font-medium"
                          >
                            <TechnologyIcon name={tech} size={14} colored />
                            <span>{tech}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </ScrollReveal>

        {/* C. PROJECT GALLERY & DELIVERABLE FILES */}
        {(allGalleryImages.length > 0 || attachments.length > 0 || projectReleases.length > 0) && (
          <ScrollReveal>
            <section
              aria-labelledby="project-gallery-heading"
              className="space-y-6"
            >
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="space-y-1">
                  <span className="text-xs font-mono font-bold text-[#B7FF00]">
                    02. PROJECT GALLERY &amp; ASSETS
                  </span>
                  <h2
                    id="project-gallery-heading"
                    className="font-display text-2xl sm:text-3xl font-extrabold text-white"
                  >
                    Screenshots, UI Previews &amp; Files
                  </h2>
                </div>
                {allGalleryImages.length > 0 && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-mono text-white/60 tabular-nums">
                    <Images className="w-3.5 h-3.5 text-[#164BFF]" />
                    <span>{allGalleryImages.length} Visuals</span>
                  </span>
                )}
              </div>

              {allGalleryImages.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {allGalleryImages.map((imgUrl, idx) => (
                    <button
                      key={`${imgUrl}-grid-${idx}`}
                      type="button"
                      onClick={() => {
                        setActiveGalleryIdx(idx);
                        setLightboxOpen(true);
                      }}
                      className="group relative aspect-[16/10] rounded-2xl overflow-hidden bg-[#0A1128] border border-white/12 hover:border-[#164BFF] transition-all cursor-pointer"
                    >
                      <OptimizedImage
                        src={imgUrl}
                        alt={`${project.name} gallery visual ${idx + 1}`}
                        smoothReveal
                        withSkeleton
                        referrerPolicy="no-referrer"
                        sizes="(max-width: 768px) 100vw, (max-width: 1280px) 50vw, 380px"
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                      <span className="absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded-lg bg-[#050814]/85 text-white text-[11px] font-mono opacity-90 group-hover:bg-[#164BFF]">
                        View Full
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {/* Uploaded Project Files (ZIP / APK / Documents / Design Files) */}
              {(attachments.length > 0 || projectReleases.length > 0) && (
                <div className="rounded-2xl bg-[#0A1128] border border-white/12 p-6 space-y-4">
                  <h3 className="font-display text-lg font-bold text-white">
                    Uploaded Project Files &amp; Packages
                  </h3>

                  {downloadNotice && (
                    <div className="p-3 rounded-xl bg-[#B7FF00]/15 border border-[#B7FF00]/40 text-xs text-[#B7FF00] flex items-center justify-between gap-2">
                      <span>{downloadNotice}</span>
                      <button
                        type="button"
                        onClick={() => setDownloadNotice(null)}
                        className="text-white hover:underline cursor-pointer"
                      >
                        Dismiss
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {attachments.map((att) => {
                      const AttIcon = getAttachmentIcon(att.kind || att.file_type);
                      const fileTypeLabel = att.kind || att.file_type || 'File';
                      return (
                        <div
                          key={att.id}
                          className="rounded-xl bg-[#050814] border border-white/10 p-4 flex flex-col justify-between gap-3"
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-xs font-mono text-white/60">
                              <span className="inline-flex items-center gap-1.5 text-[#B7FF00] font-semibold">
                                <AttIcon className="w-3.5 h-3.5" />
                                <span>{fileTypeLabel}</span>
                              </span>
                              {(att.file_size_label || att.file_size) && (
                                <span className="tabular-nums">
                                  {att.file_size_label || att.file_size}
                                </span>
                              )}
                            </div>
                            <p className="text-sm font-bold text-white">{att.label}</p>
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await triggerVerifiedDownload({
                                title: att.label,
                                fileKind: String(fileTypeLabel),
                                rawUrl: att.url || att.file_url || '',
                                projectSlug: project.slug,
                                versionLabel: att.version || '1.0.0',
                                fileSizeLabel: att.file_size_label || att.file_size,
                              });
                              setDownloadNotice(res.message);
                            }}
                            className="w-full py-2 px-3 rounded-lg bg-[#164BFF] hover:bg-[#2456FF] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5 text-[#B7FF00]" />
                            <span>Download {fileTypeLabel}</span>
                          </button>
                        </div>
                      );
                    })}

                    {projectReleases.map((rel) => (
                      <div
                        key={rel.id}
                        className="rounded-xl bg-[#050814] border border-[#164BFF]/40 p-4 flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <span className="text-xs font-mono font-bold text-[#B7FF00]">
                            {rel.platform} · v{rel.version}
                          </span>
                          <p className="text-sm font-bold text-white">{rel.app_name}</p>
                          <p className="text-xs font-mono text-white/60">{rel.file_size_label}</p>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await triggerVerifiedDownload({
                              title: rel.app_name,
                              fileKind: rel.platform,
                              rawUrl: rel.file_url,
                              projectSlug: project.slug,
                              versionLabel: rel.version,
                              fileSizeLabel: rel.file_size_label,
                            });
                            setDownloadNotice(res.message);
                          }}
                          className="w-full py-2 px-3 rounded-lg bg-[#B7FF00] text-[#050814] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download Release</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          </ScrollReveal>
        )}

        {/* D. DEMO & MEDIA (ONLY DISPLAY ADMIN-PROVIDED LINKS AND VIDEOS) */}
        {hasDemoOrMedia && (
          <ScrollReveal>
            <section
              aria-labelledby="demo-media-heading"
              className="rounded-2xl bg-[#0A1128] border border-white/12 p-6 sm:p-8 space-y-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
                <div className="space-y-1">
                  <span className="text-xs font-mono font-bold text-[#B7FF00]">
                    03. DEMO &amp; MEDIA
                  </span>
                  <h2
                    id="demo-media-heading"
                    className="font-display text-2xl sm:text-3xl font-extrabold text-white"
                  >
                    Live Preview &amp; Walkthrough Video
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {liveUrl && (
                    <a
                      href={liveUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#164BFF] hover:bg-[#2456FF] text-white text-xs font-bold"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-[#B7FF00]" />
                      <span>Open Live Website</span>
                    </a>
                  )}
                  {githubUrl && (
                    <a
                      href={githubUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#050814] hover:bg-white/10 border border-white/15 text-white text-xs font-bold"
                    >
                      <Github className="w-3.5 h-3.5 text-[#B7FF00]" />
                      <span>Public GitHub Repo</span>
                    </a>
                  )}
                </div>
              </div>

              {youtubeEmbed && (
                <div className="rounded-2xl overflow-hidden border border-white/12 bg-[#050814] aspect-video">
                  <iframe
                    src={youtubeEmbed}
                    title={`${project.name} Demo Video`}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    loading="lazy"
                    referrerPolicy="strict-origin-when-cross-origin"
                    className="w-full h-full border-0"
                  />
                </div>
              )}

              {uploadedVideoUrl && (
                <MediaVideoPlayer
                  videoUrl={uploadedVideoUrl}
                  posterUrl={videoPoster}
                  title={`${project.name} — Walkthrough Video`}
                  badgeLabel="DEMO VIDEO"
                  aspectClassName="aspect-video"
                />
              )}

              {!youtubeEmbed && !uploadedVideoUrl && (
                <p className="text-sm text-white/70 flex items-center gap-2">
                  <Play className="w-4 h-4 text-[#164BFF]" />
                  <span>Use the verified live website or repository links above to explore this project.</span>
                </p>
              )}
            </section>
          </ScrollReveal>
        )}

        {/* E. PROJECT FEATURES & F. PROJECT RESULTS */}
        <ScrollReveal>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* E. Project Features */}
            <section
              aria-labelledby="project-features-heading"
              className="lg:col-span-7 rounded-2xl bg-[#0A1128] border border-white/12 p-6 sm:p-8 space-y-6"
            >
              <div className="space-y-1 border-b border-white/10 pb-4">
                <span className="text-xs font-mono font-bold text-[#B7FF00]">
                  04. PROJECT FEATURES
                </span>
                <h2
                  id="project-features-heading"
                  className="font-display text-2xl font-extrabold text-white"
                >
                  Functionalities &amp; Technical Capabilities
                </h2>
              </div>

              {mainFeatures.length > 0 && (
                <ul className="space-y-3">
                  {mainFeatures.map((feat) => (
                    <li
                      key={feat}
                      className="flex items-start gap-2.5 text-sm text-white/85 leading-relaxed"
                    >
                      <CheckCircle2 className="w-4 h-4 text-[#B7FF00] shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              )}

              {integrations.length > 0 && (
                <div className="pt-4 border-t border-white/10 space-y-2">
                  <h3 className="text-xs font-mono font-bold text-white/65">Integrations</h3>
                  <p className="text-sm text-white/85">{integrations.join(' · ')}</p>
                </div>
              )}

              {project.responsive_support && (
                <div className="pt-4 border-t border-white/10 space-y-1.5">
                  <h3 className="text-xs font-mono font-bold text-white/65">Responsive Support</h3>
                  <p className="text-sm text-white/85 leading-relaxed">
                    {project.responsive_support}
                  </p>
                </div>
              )}

              {securityFeatures.length > 0 && (
                <div className="pt-4 border-t border-white/10 space-y-2.5">
                  <h3 className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-[#B7FF00]">
                    <Shield className="w-3.5 h-3.5" />
                    <span>Security Features</span>
                  </h3>
                  <ul className="space-y-2">
                    {securityFeatures.map((sec) => (
                      <li key={sec} className="text-sm text-white/85 flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#164BFF] shrink-0 mt-0.5" />
                        <span>{sec}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>

            {/* F. Project Results */}
            <section
              aria-labelledby="project-results-heading"
              className="lg:col-span-5 rounded-2xl bg-[#0A1128] border border-white/12 p-6 sm:p-8 space-y-6 flex flex-col justify-between"
            >
              <div className="space-y-5">
                <div className="space-y-1 border-b border-white/10 pb-4">
                  <span className="text-xs font-mono font-bold text-[#B7FF00]">
                    05. PROJECT RESULTS
                  </span>
                  <h2
                    id="project-results-heading"
                    className="font-display text-2xl font-extrabold text-white"
                  >
                    Completed Outcomes
                  </h2>
                </div>

                {projectResults.length > 0 ? (
                  <ul className="space-y-3">
                    {projectResults.map((resItem) => (
                      <li
                        key={resItem}
                        className="flex items-start gap-2.5 text-sm text-white/85 leading-relaxed"
                      >
                        <CheckCircle2 className="w-4 h-4 text-[#B7FF00] shrink-0 mt-0.5" />
                        <span>{resItem}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-white/70">
                    Project deliverables and architecture milestones have been completed as
                    specified in the project overview.
                  </p>
                )}

                {project.performance_notes && (
                  <div className="rounded-xl bg-[#050814] border border-white/10 p-4 space-y-1.5">
                    <h3 className="text-xs font-mono font-bold text-[#B7FF00]">
                      Verified Performance Notes
                    </h3>
                    <p className="text-xs sm:text-sm text-white/80 leading-relaxed">
                      {project.performance_notes}
                    </p>
                  </div>
                )}

                {linkedCaseStudy && linkedCaseStudy.executive_summary && (
                  <div className="rounded-xl bg-[#050814] border border-[#164BFF]/40 p-4 space-y-2">
                    <span className="text-[11px] font-mono font-bold text-[#B7FF00]">
                      LINKED CASE STUDY · {linkedCaseStudy.client_industry}
                    </span>
                    <p className="text-xs sm:text-sm text-white/80 leading-relaxed">
                      {linkedCaseStudy.executive_summary}
                    </p>
                  </div>
                )}

                {verifiedQuote && verifiedAuthor && (
                  <blockquote className="rounded-xl bg-[#164BFF]/20 border border-[#164BFF]/50 p-4 space-y-2">
                    <Quote className="w-4 h-4 text-[#B7FF00]" />
                    <p className="text-sm text-white/95 leading-relaxed">
                      &ldquo;{verifiedQuote}&rdquo;
                    </p>
                    <footer className="text-xs font-mono text-white/70">
                      — <strong className="text-[#B7FF00]">{verifiedAuthor}</strong>
                      {verifiedRole ? ` · ${verifiedRole}` : ''}
                    </footer>
                  </blockquote>
                )}
              </div>
            </section>
          </div>
        </ScrollReveal>

        {/* PROMINENT CUSTOMIZATION CTA BAND */}
        <ScrollReveal>
          <section className="rounded-2xl bg-gradient-to-r from-[#0A1438] via-[#102975] to-[#0A1438] border border-[#164BFF]/70 p-7 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <span className="text-xs font-mono font-bold text-[#B7FF00]">
                TAILORED TO YOUR BUSINESS
              </span>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white leading-tight">
                Want a Customized Version of {project.name}?
              </h2>
              <p className="text-sm text-white/80 leading-relaxed">
                Select your desired features, preferred technologies, design direction, timeline,
                and budget. Submit directly without creating an account and track your quotation
                with your private Reference Code and Tracking Secret.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCustomizeOpen(true)}
              data-testid="customize-this-project-cta-btn"
              className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-xl bg-[#B7FF00] hover:bg-[#C8FF33] text-[#050814] text-sm font-extrabold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span>Customize This Project</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </section>
        </ScrollReveal>

        {/* Optional Project Page Promotion Slot (renders only when scheduled by Admin) */}
        <PromotionalAdSlot
          placement="project_page_promotion"
          currentPath={`/projects/${project.slug}`}
          onNavigate={onNavigate}
          variant="dark"
        />

        {/* Related Published Projects */}
        {relatedProjects.length > 0 && (
          <section className="pt-6 border-t border-white/10 space-y-5">
            <h2 className="font-display text-xl sm:text-2xl font-extrabold text-white">
              More Featured Projects
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {relatedProjects.map((rel) => {
                const relCover = sanitizeImageSrc(rel.cover_image);
                return (
                  <article
                    key={rel.id}
                    onClick={() => onNavigate(`/projects/${rel.slug}`)}
                    className="group rounded-2xl bg-[#0A1128] border border-white/12 hover:border-[#164BFF] overflow-hidden cursor-pointer transition-all hover:-translate-y-0.5"
                  >
                    <div className="aspect-[16/10] bg-[#070D20] overflow-hidden">
                      {relCover ? (
                        <OptimizedImage
                          src={relCover}
                          alt={rel.name}
                          smoothReveal
                          withSkeleton
                          referrerPolicy="no-referrer"
                          sizes="(max-width: 768px) 100vw, 360px"
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <Layers className="w-7 h-7 text-[#164BFF]" />
                        </div>
                      )}
                    </div>
                    <div className="p-4 space-y-1.5">
                      <p className="text-[11px] font-mono text-[#B7FF00]">
                        {resolveProjectCategoryLabel(rel, projectCategories)}
                      </p>
                      <h3 className="font-display text-base font-extrabold text-white group-hover:text-[#B7FF00] transition-colors">
                        {rel.name}
                      </h3>
                      <p className="text-xs text-white/70 line-clamp-2">{rel.summary}</p>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}
      </div>

      {/* Fullscreen Image Lightbox */}
      {lightboxOpen &&
        activeImage &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Project image lightbox"
            className="fixed inset-0 z-[95] bg-[#050814]/95 flex items-center justify-center p-4"
            onClick={() => setLightboxOpen(false)}
          >
            <button
              type="button"
              onClick={() => setLightboxOpen(false)}
              aria-label="Close lightbox"
              className="absolute top-5 right-5 w-11 h-11 rounded-xl bg-white/10 hover:bg-[#B7FF00] text-white hover:text-[#050814] flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            {allGalleryImages.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveGalleryIdx((i) =>
                      i === 0 ? allGalleryImages.length - 1 : i - 1
                    );
                  }}
                  aria-label="Previous image"
                  className="absolute left-4 sm:left-8 w-11 h-11 rounded-xl bg-white/10 hover:bg-[#164BFF] text-white flex items-center justify-center cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveGalleryIdx((i) => (i + 1) % allGalleryImages.length);
                  }}
                  aria-label="Next image"
                  className="absolute right-4 sm:right-8 w-11 h-11 rounded-xl bg-white/10 hover:bg-[#164BFF] text-white flex items-center justify-center cursor-pointer"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </>
            )}

            <div
              onClick={(e) => e.stopPropagation()}
              className="max-w-5xl w-full max-h-[85vh] flex flex-col items-center gap-3"
            >
              <img
                src={activeImage}
                alt={`${project.name} full preview ${activeGalleryIdx + 1}`}
                referrerPolicy="no-referrer"
                className="max-h-[78vh] w-auto object-contain rounded-xl border border-white/15"
              />
              <p className="text-xs font-mono text-white/75">
                {project.name} · Image {activeGalleryIdx + 1} of {allGalleryImages.length}
              </p>
            </div>
          </div>,
          document.body
        )}

      {/* Project Customization Workflow Modal */}
      <ProjectCustomizationModal
        isOpen={customizeOpen}
        initialProject={project}
        allProjects={projects}
        onClose={() => setCustomizeOpen(false)}
        onNavigate={onNavigate}
      />
    </div>
  );
}
