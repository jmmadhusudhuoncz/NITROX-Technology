import React, { useMemo, useState } from 'react';
import {
  Search,
  X,
  Calendar,
  User,
  Check,
  SlidersHorizontal,
  ChevronDown,
} from 'lucide-react';
import type { TeamMember, WebsiteSectionMedia } from '../../types/database';
import { resolveTeamMemberAvatarUrl } from '../../utils/agencyUpgrade';
import {
  DEFAULT_SPECIALISTS_PAGE_SIZE,
  extractDynamicDepartments,
  extractDynamicSpecialistCategories,
  filterSpecialists,
  paginateSpecialists,
} from '../../utils/specialistDirectory';
import { OptimizedImage } from '../OptimizedImage';
import { useSectionLoadState } from '../../hooks/useDelayedSkeleton';
import {
  SectionEmptyCard,
  SectionErrorRetryCard,
  SectionPendingPlaceholder,
  SpecialistDirectorySkeleton,
} from '../NitroxSkeletons';

interface SpecialistDirectorySectionProps {
  members: TeamMember[];
  sectionMedia: WebsiteSectionMedia[];
  selectedSpecialistId: string;
  onSelectForBooking: (member: TeamMember) => void;
  onInspectProfile: (member: TeamMember) => void;
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
}

export function SpecialistDirectorySection({
  members,
  sectionMedia,
  selectedSpecialistId,
  onSelectForBooking,
  onInspectProfile,
  isLoading = false,
  error = null,
  onRetry,
}: SpecialistDirectorySectionProps) {
  const directoryLoadState = useSectionLoadState({
    isLoading: Boolean(isLoading),
    hasData: !isLoading && members.length > 0,
    error,
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [visibleLimit, setVisibleLimit] = useState(DEFAULT_SPECIALISTS_PAGE_SIZE);

  const dynamicDepartments = useMemo(
    () => extractDynamicDepartments(members),
    [members]
  );

  const dynamicCategories = useMemo(
    () => extractDynamicSpecialistCategories(members),
    [members]
  );

  const filteredMembers = useMemo(
    () =>
      filterSpecialists(members, {
        query: searchQuery,
        department: departmentFilter,
        category: categoryFilter,
      }),
    [members, searchQuery, departmentFilter, categoryFilter]
  );

  const paginated = useMemo(
    () => paginateSpecialists(filteredMembers, visibleLimit),
    [filteredMembers, visibleLimit]
  );

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    departmentFilter !== 'all' ||
    categoryFilter !== 'all';

  const handleResetFilters = () => {
    setSearchQuery('');
    setDepartmentFilter('all');
    setCategoryFilter('all');
    setVisibleLimit(DEFAULT_SPECIALISTS_PAGE_SIZE);
  };

  return (
    <section
      aria-label="Specialist Directory"
      data-testid="dynamic-specialist-directory"
      className="space-y-5"
    >
      {/* Directory Header & Controls */}
      <div className="bg-[#FFFFFF] border border-[#050814]/10 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-1">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#050814] tracking-tight">
              Specialist Directory
            </h2>
            <p className="text-sm text-[#475569]">
              Browse published specialists by name, department, discipline, or skill.
            </p>
          </div>
          <p className="text-xs font-medium text-[#64748B] tabular-nums whitespace-nowrap shrink-0">
            {isLoading
              ? 'Loading specialists...'
              : `Showing ${paginated.visibleCount} of ${paginated.totalCount} ${
                  paginated.totalCount === 1 ? 'specialist' : 'specialists'
                }`}
          </p>
        </div>

        {/* Search + Department Filter */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-7 relative">
            <Search
              aria-hidden="true"
              className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <input
              type="search"
              data-testid="specialist-search-input"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setVisibleLimit(DEFAULT_SPECIALISTS_PAGE_SIZE);
              }}
              placeholder="Search by specialist name, role, or skill..."
              aria-label="Search specialists by name or skill"
              className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-[#F7F9FC] border border-[#050814]/12 text-sm text-[#050814] placeholder-[#64748B] focus:outline-none focus:bg-white focus:border-[#164BFF] transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-md text-[#64748B] hover:text-[#050814] flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="md:col-span-5 relative">
            <SlidersHorizontal
              aria-hidden="true"
              className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <select
              data-testid="specialist-department-select"
              aria-label="Filter specialists by department"
              value={departmentFilter}
              onChange={(e) => {
                setDepartmentFilter(e.target.value);
                setVisibleLimit(DEFAULT_SPECIALISTS_PAGE_SIZE);
              }}
              className="w-full appearance-none pl-10 pr-9 py-2.5 rounded-xl bg-[#F7F9FC] border border-[#050814]/12 text-sm text-[#050814] focus:outline-none focus:bg-white focus:border-[#164BFF] transition-colors cursor-pointer"
            >
              <option value="all">All Departments ({members.length})</option>
              {dynamicDepartments.map((dept) => (
                <option key={dept.id} value={dept.id}>
                  {dept.label} ({dept.count})
                </option>
              ))}
            </select>
            <ChevronDown
              aria-hidden="true"
              className="w-4 h-4 text-[#64748B] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
            />
          </div>
        </div>

        {/* Dynamic Category Filter Controls */}
        {dynamicCategories.length > 1 && (
          <div
            role="group"
            aria-label="Filter specialists by category"
            className="flex flex-wrap items-center gap-1.5 pt-1"
          >
            <button
              type="button"
              onClick={() => {
                setCategoryFilter('all');
                setVisibleLimit(DEFAULT_SPECIALISTS_PAGE_SIZE);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                categoryFilter === 'all'
                  ? 'bg-[#050814] text-white'
                  : 'bg-[#F7F9FC] text-[#475569] hover:text-[#050814] hover:bg-[#EDF2FA]'
              }`}
            >
              All Categories
            </button>
            {dynamicCategories.map((cat) => {
              const active = categoryFilter === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setCategoryFilter(cat.id);
                    setVisibleLimit(DEFAULT_SPECIALISTS_PAGE_SIZE);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#164BFF] text-white'
                      : 'bg-[#F7F9FC] text-[#475569] hover:text-[#050814] hover:bg-[#EDF2FA]'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="ml-auto px-2.5 py-1.5 text-xs font-semibold text-[#164BFF] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Reset filters
              </button>
            )}
          </div>
        )}
      </div>

      {/* Dynamic Responsive Specialist Grid: 4 cols xl, 3 cols lg, 2 cols sm/tablet/wide-mobile, 1 col narrow mobile */}
      {directoryLoadState === 'pending' ? (
        <SectionPendingPlaceholder minHeightClass="min-h-[340px]" />
      ) : directoryLoadState === 'skeleton' ? (
        <SpecialistDirectorySkeleton />
      ) : directoryLoadState === 'error' && onRetry ? (
        <SectionErrorRetryCard
          title="Unable to Load Specialist Directory"
          message={error}
          onRetry={onRetry}
          variant="light"
          testId="specialist-directory-error"
        />
      ) : directoryLoadState === 'empty' ? (
        <SectionEmptyCard
          title="No Specialists Published Yet"
          description="Use Auto-Assign Best Specialist in the booking form below, or try again once team profiles are published."
          variant="light"
          testId="specialist-directory-empty"
        />
      ) : paginated.items.length === 0 ? (
        <div
          data-testid="specialist-directory-empty"
          className="bg-[#FFFFFF] border border-[#050814]/10 rounded-2xl p-10 text-center space-y-3"
        >
          <p className="font-display text-lg font-bold text-[#050814]">
            No matching specialists found
          </p>
          <p className="text-sm text-[#475569] max-w-md mx-auto">
            Try clearing your search keyword or switching to another department or discipline.
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#164BFF] hover:bg-[#0E35C4] text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              Reset Filters
            </button>
          )}
        </div>
      ) : (
        <div
          data-testid="specialist-directory-grid"
          className="grid grid-cols-1 min-[480px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5"
        >
          {paginated.items.map((member, idx) => {
            const isSelected = selectedSpecialistId === member.id;
            const avatarUrl = resolveTeamMemberAvatarUrl(member, sectionMedia);
            const initials = (member.full_name || 'NT')
              .split(/\s+/)
              .slice(0, 2)
              .map((p) => p[0]?.toUpperCase() || '')
              .join('');
            const verifiedSkills = (member.skills || []).filter(
              (s) => s && s.trim().length > 0
            );
            const bioSnippet = (member.bio || '').trim();

            return (
              <article
                key={member.id}
                data-testid={`specialist-card-${member.specialist_slug || member.id}`}
                className={`flex flex-col justify-between bg-[#FFFFFF] rounded-2xl border transition-[border-color,box-shadow] duration-150 motion-reduce:transition-none overflow-hidden ${
                  isSelected
                    ? 'border-[#164BFF] ring-2 ring-[#164BFF]/15 shadow-sm'
                    : 'border-[#050814]/10 hover:border-[#164BFF]/45 shadow-xs'
                }`}
              >
                <div>
                  {/* Portrait Media Frame */}
                  <div className="relative aspect-[4/3.4] bg-[#050814] overflow-hidden">
                    {avatarUrl ? (
                      <OptimizedImage
                        src={avatarUrl}
                        alt={member.full_name}
                        priority={idx < 4}
                        preferSmall
                        sizes="(max-width: 480px) 100vw, (max-width: 1024px) 50vw, 25vw"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-top"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-[#050814] text-white font-display text-2xl font-bold">
                        {initials || 'NT'}
                      </div>
                    )}

                    {/* Subtle Teal hairline accent along bottom of portrait when selected */}
                    {isSelected && (
                      <div
                        aria-hidden="true"
                        className="absolute inset-x-0 bottom-0 h-1 bg-[#B7FF00]"
                      />
                    )}
                  </div>

                  {/* Card Details */}
                  <div className="p-4 space-y-2.5">
                    <div className="space-y-0.5 min-w-0">
                      {member.department && (
                        <p className="text-xs font-semibold text-[#164BFF] truncate">
                          {member.department}
                        </p>
                      )}
                      <h3 className="font-display text-base font-bold text-[#050814] truncate">
                        {member.full_name}
                      </h3>
                      {member.role_title && (
                        <p className="text-xs text-[#64748B] truncate">
                          {member.role_title}
                        </p>
                      )}
                    </div>

                    {bioSnippet && (
                      <p className="text-xs text-[#475569] leading-relaxed line-clamp-2 min-h-[38px]">
                        {bioSnippet}
                      </p>
                    )}

                    {verifiedSkills.length > 0 && (
                      <p className="text-[11px] text-[#64748B] leading-snug line-clamp-2 pt-1 border-t border-[#050814]/8">
                        {verifiedSkills.slice(0, 3).join(' · ')}
                        {verifiedSkills.length > 3 && ` · +${verifiedSkills.length - 3}`}
                      </p>
                    )}
                  </div>
                </div>

                {/* Card Actions */}
                <div className="px-4 pb-4 pt-2 flex items-center gap-2">
                  <button
                    type="button"
                    data-testid={`specialist-profile-btn-${member.specialist_slug || member.id}`}
                    onClick={() => onInspectProfile(member)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border border-[#050814]/12 bg-[#F7F9FC] hover:bg-white hover:border-[#164BFF] text-[#050814] text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <User className="w-3.5 h-3.5 text-[#475569] shrink-0" />
                    <span>Profile</span>
                  </button>
                  <button
                    type="button"
                    data-testid={`specialist-book-btn-${member.specialist_slug || member.id}`}
                    onClick={() => onSelectForBooking(member)}
                    className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                      isSelected
                        ? 'bg-[#050814] text-[#B7FF00]'
                        : 'bg-[#B7FF00] hover:bg-[#c5ff33] text-[#050814]'
                    }`}
                  >
                    {isSelected ? (
                      <>
                        <Check className="w-3.5 h-3.5 shrink-0" />
                        <span>Selected</span>
                      </>
                    ) : (
                      <>
                        <Calendar className="w-3.5 h-3.5 shrink-0" />
                        <span>Book Now</span>
                      </>
                    )}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Load More Pagination for Large Teams */}
      {paginated.hasMore && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            data-testid="specialist-load-more-btn"
            onClick={() =>
              setVisibleLimit((prev) => prev + DEFAULT_SPECIALISTS_PAGE_SIZE)
            }
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FFFFFF] hover:bg-[#F7F9FC] border border-[#050814]/15 hover:border-[#164BFF] text-xs sm:text-sm font-semibold text-[#050814] transition-colors cursor-pointer"
          >
            <span>Load More Specialists</span>
            <span className="text-[#64748B] tabular-nums">
              ({paginated.remainingCount} more)
            </span>
          </button>
        </div>
      )}
    </section>
  );
}
