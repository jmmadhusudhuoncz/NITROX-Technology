import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Calendar,
  ShoppingBag,
  FolderGit2,
  Globe,
  ArrowUpRight,
} from 'lucide-react';
import type { Project, TeamMember, WebsiteSectionMedia } from '../../types/database';
import { resolveTeamMemberAvatarUrl } from '../../utils/agencyUpgrade';
import {
  getSpecialistRelevantProjects,
  getSpecialistVerifiedSocials,
} from '../../utils/specialistDirectory';
import { sanitizeSafeUrl } from '../../utils/svgSanitizer';
import { OptimizedImage } from '../OptimizedImage';
import { SocialPlatformIcon } from '../TechnologyIcon';

interface SpecialistProfileModalProps {
  member: TeamMember | null;
  sectionMedia: WebsiteSectionMedia[];
  publishedProjects: Project[];
  onClose: () => void;
  onBookSpecialist: (member: TeamMember) => void;
  onOrderWithSpecialist: (member: TeamMember) => void;
  onNavigate: (path: string) => void;
}

export function SpecialistProfileModal({
  member,
  sectionMedia,
  publishedProjects,
  onClose,
  onBookSpecialist,
  onOrderWithSpecialist,
  onNavigate,
}: SpecialistProfileModalProps) {
  useEffect(() => {
    if (!member || typeof window === 'undefined') return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [member, onClose]);

  if (!member || typeof document === 'undefined') return null;

  const avatarUrl = resolveTeamMemberAvatarUrl(member, sectionMedia);
  const initials = (member.full_name || 'NT')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
  const verifiedSkills = (member.skills || []).filter((s) => s && s.trim().length > 0);
  const relevantProjects = getSpecialistRelevantProjects(member, publishedProjects);
  const verifiedSocials = getSpecialistVerifiedSocials(member);
  const bioText = (member.bio || '').trim();
  const experienceText = (member.experience_summary || '').trim();

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="specialist-profile-modal-title"
      data-testid="specialist-profile-modal"
      onClick={onClose}
      className="fixed inset-0 z-[85] bg-[#050814]/70 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-2xl bg-[#FFFFFF] text-[#050814] border border-[#050814]/12 shadow-xl"
      >
        {/* Header Band */}
        <div className="p-6 sm:p-7 border-b border-[#050814]/10 flex items-start justify-between gap-4">
          <div className="flex items-start gap-4 min-w-0">
            <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl bg-[#050814] overflow-hidden shrink-0 border border-[#050814]/10 flex items-center justify-center">
              {avatarUrl ? (
                <OptimizedImage
                  src={avatarUrl}
                  alt={member.full_name}
                  preferSmall
                  sizes="96px"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-top"
                />
              ) : (
                <span className="font-display text-xl font-bold text-white">
                  {initials || 'NT'}
                </span>
              )}
            </div>

            <div className="min-w-0 space-y-1">
              {(member.department || member.role_title) && (
                <p className="text-xs font-medium text-[#164BFF] flex flex-wrap items-center gap-1.5">
                  {member.department && <span>{member.department}</span>}
                  {member.department && member.role_title && (
                    <span aria-hidden="true" className="text-[#050814]/30">
                      ·
                    </span>
                  )}
                  {member.role_title && (
                    <span className="text-[#475569]">{member.role_title}</span>
                  )}
                </p>
              )}
              <h2
                id="specialist-profile-modal-title"
                className="font-display text-2xl font-bold text-[#050814] tracking-tight leading-snug"
              >
                {member.full_name}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close specialist profile"
            className="w-10 h-10 rounded-lg border border-[#050814]/10 text-[#475569] hover:text-[#050814] hover:bg-[#F7F9FC] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 sm:p-7 space-y-6">
          {bioText && (
            <section className="space-y-1.5">
              <h3 className="text-xs font-semibold text-[#64748B]">Biography</h3>
              <p className="text-sm text-[#334155] leading-relaxed">{bioText}</p>
            </section>
          )}

          {experienceText && experienceText !== bioText && (
            <section className="space-y-1.5 pt-1 border-t border-[#050814]/8">
              <h3 className="text-xs font-semibold text-[#64748B] pt-3">
                Department Focus
              </h3>
              <p className="text-sm text-[#334155] leading-relaxed">{experienceText}</p>
            </section>
          )}

          {verifiedSkills.length > 0 && (
            <section className="space-y-2 pt-1 border-t border-[#050814]/8">
              <h3 className="text-xs font-semibold text-[#64748B] pt-3">
                Verified Skills
              </h3>
              <p className="text-sm text-[#050814] leading-relaxed">
                {verifiedSkills.map((skill, idx) => (
                  <React.Fragment key={skill}>
                    {idx > 0 && (
                      <span aria-hidden="true" className="mx-2 text-[#050814]/25">
                        ·
                      </span>
                    )}
                    <span>{skill}</span>
                  </React.Fragment>
                ))}
              </p>
            </section>
          )}

          {relevantProjects.length > 0 && (
            <section className="space-y-2.5 pt-1 border-t border-[#050814]/8">
              <h3 className="text-xs font-semibold text-[#64748B] pt-3">
                Relevant Projects
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {relevantProjects.map((proj) => (
                  <button
                    key={proj.id}
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigate(`/projects/${proj.slug}`);
                    }}
                    className="p-3 rounded-xl border border-[#050814]/10 hover:border-[#164BFF] bg-[#F7F9FC] hover:bg-white text-left flex items-center justify-between gap-2 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0 flex items-center gap-2">
                      <FolderGit2 className="w-4 h-4 text-[#164BFF] shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#050814] truncate">
                          {proj.name}
                        </p>
                        {proj.category_name && (
                          <p className="text-[11px] text-[#64748B] truncate">
                            {proj.category_name}
                          </p>
                        )}
                      </div>
                    </div>
                    <ArrowUpRight className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                  </button>
                ))}
              </div>
            </section>
          )}

          {verifiedSocials.length > 0 && (
            <section className="space-y-2 pt-1 border-t border-[#050814]/8">
              <h3 className="text-xs font-semibold text-[#64748B] pt-3">Links</h3>
              <div className="flex flex-wrap items-center gap-2">
                {verifiedSocials.map((item) => {
                  const safeHref = sanitizeSafeUrl(item.url);
                  return (
                    <a
                      key={item.key}
                      href={safeHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#050814]/12 hover:border-[#164BFF] text-xs font-medium text-[#050814] hover:text-[#164BFF] transition-colors"
                    >
                      {item.key === 'website' ? (
                        <Globe className="w-3.5 h-3.5" />
                      ) : (
                        <SocialPlatformIcon platform={item.key} size={13} colored />
                      )}
                      <span>{item.label}</span>
                    </a>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 sm:px-7 bg-[#F7F9FC] border-t border-[#050814]/10 flex flex-wrap items-center justify-end gap-3 rounded-b-2xl">
          <button
            type="button"
            onClick={() => {
              onOrderWithSpecialist(member);
              onClose();
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#050814]/15 bg-white hover:border-[#164BFF] text-[#050814] text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4 text-[#164BFF]" />
            <span>Order a Service</span>
          </button>
          <button
            type="button"
            data-testid="modal-book-specialist-btn"
            onClick={() => {
              onBookSpecialist(member);
              onClose();
            }}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#B7FF00] hover:bg-[#c5ff33] text-[#050814] text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Calendar className="w-4 h-4" />
            <span>Book Consultation</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
