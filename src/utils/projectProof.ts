import type { CaseStudy, Project, Testimonial } from '../types/database';

export interface ResolvedProjectProof {
  galleryImages: string[];
  featuresList: string[];
  outcomesList: string[];
  linkedCaseStudy: CaseStudy | null;
  matchedTestimonial: Testimonial | null;
}

const SLUG_ALIASES: Record<string, string> = {
  'nitrox-technology': 'nitrox-technologies',
  'nitrox-technology-platform': 'nitrox-technologies',
};

/**
 * Resolves verified project proof strictly from CMS/database records without
 * inventing client names, fake financials, or unverified outcome metrics.
 */
export function resolveProjectProof(
  project: Project,
  caseStudies: CaseStudy[] = [],
  testimonials: Testimonial[] = []
): ResolvedProjectProof {
  const galleryImages: string[] = [];
  if (project.cover_image) {
    galleryImages.push(project.cover_image);
  }
  for (const img of project.gallery_images || []) {
    if (img && !galleryImages.includes(img)) {
      galleryImages.push(img);
    }
  }

  const featuresList = Array.isArray(project.features)
    ? project.features.map((f) => f.trim()).filter(Boolean)
    : [];

  const outcomesList = Array.isArray(project.key_outcomes)
    ? project.key_outcomes.map((o) => o.trim()).filter(Boolean)
    : [];

  const canonicalSlug =
    SLUG_ALIASES[project.slug.toLowerCase()] || project.slug.toLowerCase();

  const publishedStudies = caseStudies.filter((cs) => cs.is_published !== false);
  const linkedCaseStudy =
    publishedStudies.find((cs) => cs.project_id && cs.project_id === project.id) ||
    publishedStudies.find(
      (cs) =>
        cs.slug.toLowerCase() === canonicalSlug ||
        cs.slug.toLowerCase() === `${canonicalSlug}-case-study` ||
        cs.title.toLowerCase().includes(project.name.toLowerCase())
    ) ||
    null;

  const publishedTestimonials = testimonials.filter((t) => t.is_published !== false);
  const matchedTestimonial =
    publishedTestimonials.find((t) => {
      const refSlug = (t.project_reference || '').trim().toLowerCase();
      const projName = (t.project_name || '').trim().toLowerCase();
      return (
        (refSlug && (refSlug === project.slug.toLowerCase() || refSlug === canonicalSlug)) ||
        (projName && projName === project.name.toLowerCase())
      );
    }) || null;

  return {
    galleryImages,
    featuresList,
    outcomesList,
    linkedCaseStudy,
    matchedTestimonial,
  };
}
