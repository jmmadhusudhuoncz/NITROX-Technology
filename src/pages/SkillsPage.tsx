import React, { useMemo, useState } from 'react';
import {
  Search,
  Sparkles,
  ArrowRight,
  Orbit,
  Users,
  FolderKanban,
} from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { EllipticalTechOrbit } from '../components/EllipticalTechOrbit';
import { SkillConstellation } from '../components/SkillConstellation';
import { TechnologyIcon, resolveTechnologyIconMeta } from '../components/TechnologyIcon';
import { OptimizedImage } from '../components/OptimizedImage';
import { CreativeArrowGraphic } from '../components/AgencyMotion';
import { resolveSectionSlotVisualUrl } from '../utils/visualAssetAudit';
import { useSectionLoadState } from '../hooks/useDelayedSkeleton';
import {
  SectionEmptyCard,
  SectionErrorRetryCard,
  SectionPendingPlaceholder,
  ServiceGridSkeleton,
} from '../components/NitroxSkeletons';

interface SkillsPageProps {
  onNavigate?: (path: string) => void;
}

const STATUS_BADGE_COLORS: Record<string, { bg: string; border: string; text: string }> = {
  'Actively Used': {
    bg: 'rgba(22, 75, 255, 0.10)',
    border: 'rgba(22, 75, 255, 0.35)',
    text: '#164BFF',
  },
  Familiar: {
    bg: 'rgba(14, 165, 233, 0.12)',
    border: 'rgba(14, 165, 233, 0.35)',
    text: '#0284C7',
  },
  Planned: {
    bg: 'rgba(147, 51, 234, 0.12)',
    border: 'rgba(147, 51, 234, 0.35)',
    text: '#7E22CE',
  },
  Experienced: {
    bg: 'rgba(22, 75, 255, 0.10)',
    border: 'rgba(22, 75, 255, 0.35)',
    text: '#164BFF',
  },
  'Building Projects': {
    bg: 'rgba(16, 185, 129, 0.12)',
    border: 'rgba(16, 185, 129, 0.35)',
    text: '#059669',
  },
  Practicing: {
    bg: 'rgba(14, 165, 233, 0.12)',
    border: 'rgba(14, 165, 233, 0.35)',
    text: '#0284C7',
  },
  Learning: {
    bg: 'rgba(217, 119, 6, 0.12)',
    border: 'rgba(217, 119, 6, 0.35)',
    text: '#B45309',
  },
  Exploring: {
    bg: 'rgba(147, 51, 234, 0.12)',
    border: 'rgba(147, 51, 234, 0.35)',
    text: '#7E22CE',
  },
};

export const SkillsPage: React.FC<SkillsPageProps> = ({ onNavigate }) => {
  const {
    skills,
    skillCategories,
    orbitSettings,
    sectionMedia,
    initialLoading,
    dataError,
    refreshBundle,
  } = useSite();
  const [selectedCat, setSelectedCat] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const techHeroVisualUrl = useMemo(
    () =>
      resolveSectionSlotVisualUrl(
        'why_nitrox',
        'tech_ecosystem',
        sectionMedia,
        '/assets/agency/tech-ecosystem.jpg'
      ),
    [sectionMedia]
  );

  const publishedCategories = useMemo(
    () => skillCategories.filter((c) => c.is_published !== false),
    [skillCategories]
  );

  const publishedSkills = useMemo(
    () => skills.filter((s) => s.is_published !== false),
    [skills]
  );

  const skillsLoadState = useSectionLoadState({
    isLoading: initialLoading,
    hasData: publishedSkills.length > 0,
    error: dataError,
  });

  const filteredSkills = useMemo(() => {
    return publishedSkills.filter((sk) => {
      const matchCat = selectedCat === 'all' || sk.category_id === selectedCat;
      const q = searchQuery.trim().toLowerCase();
      if (!q) return matchCat;
      const catName =
        sk.category_name ||
        publishedCategories.find((c) => c.id === sk.category_id)?.name ||
        '';
      const matchSearch =
        sk.name.toLowerCase().includes(q) ||
        (sk.description || '').toLowerCase().includes(q) ||
        catName.toLowerCase().includes(q);
      return matchCat && matchSearch;
    });
  }, [publishedSkills, publishedCategories, selectedCat, searchQuery]);

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#050814] py-10 sm:py-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
        {/* Royal Blue Hero Header */}
        <div className="relative overflow-hidden rounded-[32px] bg-[#164BFF] text-white p-7 sm:p-10 lg:p-12 shadow-[0_24px_65px_rgba(22, 75, 255,0.32)]">
          {techHeroVisualUrl && (
            <OptimizedImage
              src={techHeroVisualUrl}
              alt=""
              referrerPolicy="no-referrer"
              className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-20"
            />
          )}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-20 w-80 h-80 rounded-full bg-[#B7FF00]/22 blur-[110px]"
          />
          <div className="relative z-10 space-y-3 max-w-3xl">
            <div className="inline-flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-[0.2em] text-[#B7FF00]">
              <Orbit className="w-3.5 h-3.5" />
              <span>07 · TECHNOLOGY &amp; TOOLS OVERVIEW</span>
            </div>
            <div className="flex items-center gap-4">
              <h1 className="text-3xl sm:text-5xl font-display font-extrabold text-white tracking-tight uppercase">
                {orbitSettings.section_title || "TOOLS FOR WHAT'S NEXT."}
              </h1>
              <CreativeArrowGraphic
                variant="lime"
                className="hidden sm:block w-14 h-9 shrink-0"
              />
            </div>
            <p className="text-sm sm:text-base text-white/90 max-w-2xl leading-relaxed">
              {orbitSettings.section_subtitle ||
                'The technologies, creative software and engineering tools powering our work.'}
            </p>
          </div>
        </div>

        {/* 1. Interactive 3D Elliptical Orbiting Tool System */}
        <EllipticalTechOrbit
          skills={publishedSkills}
          categories={publishedCategories}
          settings={orbitSettings}
          onNavigate={onNavigate}
        />

        {/* 2. Interactive 7-Domain Skill Constellation */}
        <SkillConstellation onNavigate={onNavigate} />

        {/* 3. Categorized Technology Cards */}
        <section className="space-y-6 pt-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="text-2xl sm:text-3xl font-display font-extrabold text-[#050814]">
                Complete {publishedCategories.length || 15}-Category Agency Software &amp; Tools Catalog
              </h2>
              <p className="text-sm text-[#050814]/70 mt-1">
                Every tool displays its official brand vector logo, active workflow status, assigned team specialists, and related agency projects.
              </p>
            </div>

            {/* Search input */}
            <div className="relative w-full md:w-72">
              <Search className="w-4 h-4 text-[#164BFF] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search software, IDE, or engine..."
                className="w-full pl-10 pr-4 py-2.5 rounded-full bg-[#F4F7FF] border border-[#050814]/12 text-sm text-[#050814] placeholder-[#050814]/50 focus:outline-none focus:border-[#164BFF]"
              />
            </div>
          </div>

          {/* Category Filter Tabs */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSelectedCat('all')}
              className={`px-4 py-2 rounded-full text-xs font-mono font-bold uppercase tracking-wider transition-all ${
                selectedCat === 'all'
                  ? 'bg-[#164BFF] text-white shadow-sm'
                  : 'bg-[#F4F7FF] text-[#050814]/80 hover:text-[#164BFF] border border-[#050814]/10'
              }`}
            >
              All Categories ({publishedSkills.length})
            </button>
            {publishedCategories.map((cat) => {
              const count = publishedSkills.filter((s) => s.category_id === cat.id).length;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCat(cat.id)}
                  className={`px-3.5 py-2 rounded-full text-xs font-mono font-semibold uppercase tracking-wider transition-all ${
                    selectedCat === cat.id
                      ? 'bg-[#B7FF00] text-[#050814] font-extrabold'
                      : 'bg-[#F4F7FF] text-[#050814]/80 hover:text-[#164BFF] border border-[#050814]/10'
                  }`}
                >
                  {cat.name} ({count})
                </button>
              );
            })}
          </div>

          {/* Cards Grid */}
          {skillsLoadState === 'pending' ? (
            <SectionPendingPlaceholder minHeightClass="min-h-[280px]" />
          ) : skillsLoadState === 'skeleton' ? (
            <ServiceGridSkeleton
              columns={4}
              count={8}
              testId="nitrox-skeleton-skills"
            />
          ) : skillsLoadState === 'error' ? (
            <SectionErrorRetryCard
              title="Unable to load skills catalog"
              message={dataError}
              onRetry={() => void refreshBundle({ silent: false })}
              variant="light"
              testId="skills-error"
            />
          ) : skillsLoadState === 'empty' || filteredSkills.length === 0 ? (
            <SectionEmptyCard
              title={
                publishedSkills.length === 0
                  ? 'No published technologies or skills yet'
                  : 'No skills match your filter'
              }
              description={
                publishedSkills.length === 0
                  ? 'Published tools and skills from the Admin Panel will appear here.'
                  : 'Try clearing the search query or selecting another category.'
              }
              variant="light"
              testId="skills-empty"
            />
          ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filteredSkills.map((skill) => {
              const meta = resolveTechnologyIconMeta(
                skill.icon_key || skill.name,
                skill.icon
              );
              const catName =
                skill.category_name ||
                publishedCategories.find((c) => c.id === skill.category_id)?.name ||
                meta.category;
              const status = skill.learning_status || skill.level_label || 'Actively Used';
              const badge =
                STATUS_BADGE_COLORS[status] || STATUS_BADGE_COLORS['Actively Used'];

              const members = Array.isArray(skill.assigned_members)
                ? skill.assigned_members.filter(Boolean)
                : [];
              const relatedProjects = Array.isArray(skill.related_projects)
                ? skill.related_projects.filter(Boolean)
                : [];

              return (
                <div
                  key={skill.id}
                  className="group relative editorial-card rounded-2xl p-5 flex flex-col justify-between transition-all duration-300 hover:-translate-y-0.5"
                >
                  <div className="space-y-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <TechnologyIcon
                        name={skill.name}
                        icon={skill.icon}
                        iconProvider={skill.icon_provider}
                        iconKey={skill.icon_key}
                        customIconUrl={skill.custom_icon_url}
                        customSvg={skill.custom_svg}
                        brandColor={meta.brandColor}
                        size={26}
                        withBadge
                        badgeClassName="w-12 h-12 rounded-2xl"
                      />

                      <span
                        className="px-2.5 py-1 rounded-full text-[11px] font-mono font-bold border"
                        style={{
                          backgroundColor: badge.bg,
                          borderColor: badge.border,
                          color: badge.text,
                        }}
                      >
                        {status}
                      </span>
                    </div>

                    <div>
                      <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#164BFF] block">
                        {catName}
                      </span>
                      <h3 className="text-base font-display font-extrabold text-[#050814] mt-0.5 group-hover:text-[#164BFF] transition-colors">
                        {skill.name}
                      </h3>
                      {skill.description && (
                        <p className="text-xs text-[#050814]/70 mt-1.5 leading-relaxed line-clamp-2">
                          {skill.description}
                        </p>
                      )}
                    </div>
                  </div>

                  {(members.length > 0 || relatedProjects.length > 0) && (
                    <div className="pt-3 mt-4 border-t border-[#050814]/8 space-y-1.5">
                      {members.length > 0 && (
                        <div className="flex items-center justify-between text-[11px] text-[#050814]/70">
                          <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[#050814]/60">
                            <Users className="w-3 h-3 text-[#164BFF]" />
                            Team:
                          </span>
                          <span className="text-xs font-semibold text-[#050814] truncate max-w-[160px]">
                            {members.join(', ')}
                          </span>
                        </div>
                      )}
                      {relatedProjects.length > 0 && (
                        <div className="flex items-center justify-between text-[11px] text-[#050814]/70">
                          <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[#050814]/60">
                            <FolderKanban className="w-3 h-3 text-[#164BFF]" />
                            Used in:
                          </span>
                          <span className="text-[11px] text-[#050814]/80 truncate max-w-[160px]">
                            {relatedProjects[0]}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          )}
        </section>

        {/* CTA to Development & Projects */}
        {onNavigate && (
          <div className="rounded-3xl bg-[#164BFF] text-white p-8 flex flex-col sm:flex-row items-center justify-between gap-6 shadow-xl">
            <div className="space-y-1.5 text-center sm:text-left">
              <div className="text-xs font-mono font-bold uppercase tracking-widest text-[#B7FF00] flex items-center justify-center sm:justify-start gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                Applied Agency Engineering
              </div>
              <h3 className="text-xl font-display font-extrabold text-white">
                See How We Apply These Technologies in Real Client Projects
              </h3>
              <p className="text-sm text-white/85">
                Explore our Development domains, live project showcases, and four-department team profiles.
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate('/development')}
                className="px-5 py-3 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-mono font-bold uppercase tracking-wider border border-white/20 transition-all"
              >
                Development
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/projects')}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#B7FF00] hover:bg-white text-[#050814] font-extrabold text-xs font-mono uppercase tracking-wider transition-all"
              >
                <span>View Projects</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
