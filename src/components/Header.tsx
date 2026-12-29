import {
  useState,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useCallback,
} from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Menu,
  X,
  ChevronDown,
  ArrowRight,
  ClipboardCheck,
  Search,
  Home,
} from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { useLanguage } from '../context/LanguageContext';
import { NitroxLogo } from './NitroxLogo';
import { playSubtleUiSound } from '../utils/soundEffects';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';
import {
  resolveRouteActiveHref,
  pickBestVisibleSection,
  computeIndicatorGeometry,
  getHomeSectionIdForHref,
  type SectionVisibilitySample,
  type IndicatorGeometry,
} from '../utils/navScrollSpy';
import { resolveAgencyNavigation, resolvePublicTeamDisplay } from '../utils/agencyUpgrade';
import { resolveMemberCanonicalSlug } from '../utils/memberProfile';
import { sanitizeNavigationUrl } from '../utils/securityHardening';

interface HeaderProps {
  currentPath: string;
  onNavigate: (path: string) => void;
}

interface DropdownLink {
  label: string;
  description: string;
  href: string;
}

interface SearchResultItem {
  id: string;
  category: 'Page' | 'Service' | 'Project' | 'Team' | 'Solution';
  title: string;
  subtitle: string;
  href: string;
}

const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function Header({ currentPath, onNavigate }: HeaderProps) {
  const { navigation, services, solutions, projects, teamMembers, settings } = useSite();
  const { t, translateNav, languageCode } = useLanguage();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const [mobileExpandedMenu, setMobileExpandedMenu] = useState<string | null>(null);
  const [isScrolled, setIsScrolled] = useState(false);
  const reducedMotion = usePrefersReducedMotion();
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const dropdownTimerRef = useRef<number | null>(null);
  const headerBarRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const progressBarFillRef = useRef<HTMLDivElement | null>(null);

  const searchableItems = useMemo<SearchResultItem[]>(() => {
    const pages: SearchResultItem[] = [
      {
        id: 'page-home',
        category: 'Page',
        title: 'Home — NITROX Technology Agency',
        subtitle: 'Empowering Brands Through Creative Solutions',
        href: '/',
      },
      {
        id: 'page-about',
        category: 'Page',
        title: 'About NITROX Technology — Ideas into Impact',
        subtitle: '4 specialized agency departments, mission, vision & capabilities',
        href: '/about',
      },
      {
        id: 'page-projects',
        category: 'Page',
        title: 'Featured Projects & Video Showcase',
        subtitle: 'Innovation in Every Project — case studies, video previews, APK & ZIP downloads',
        href: '/projects',
      },
      {
        id: 'page-services',
        category: 'Page',
        title: 'Comprehensive Technology Services (16 Services)',
        subtitle: 'Frontend, Backend, Full-Stack, Android, 3D Game, AI/ML, UI/UX, SEO & Cloud',
        href: '/services',
      },
      {
        id: 'page-team',
        category: 'Page',
        title: 'Meet Our Expert Team (4 Department Heads)',
        subtitle: 'Mr. Madhu Sudhuon Barman, Mr. Jibon Barman, Mr. Rocky Chondor Dash, MD Bayazid Bostame',
        href: '/team',
      },
      {
        id: 'page-reviews',
        category: 'Page',
        title: 'Client Reviews & Ratings',
        subtitle: 'What Our Clients Say — verified client reviews and project ratings',
        href: '/reviews',
      },
      {
        id: 'page-contact',
        category: 'Page',
        title: "Contact & Project Inquiry — Let's Work Together",
        subtitle: 'International project inquiry form connected to Supabase orders',
        href: '/contact',
      },
      {
        id: 'page-order',
        category: 'Page',
        title: 'Start a Project / Order a Service',
        subtitle: 'Simple 6-step service order and specialist booking system',
        href: '/order',
      },
      {
        id: 'page-portal',
        category: 'Page',
        title: 'Client Dashboard & Order Tracking',
        subtitle: 'My Orders, Order Status, Quotations, Project Updates, Deliverables & Support',
        href: '/portal',
      },
    ];

    const svcItems: SearchResultItem[] = services
      .filter((s) => s.is_published)
      .map((s) => ({
        id: `svc-${s.id}`,
        category: 'Service',
        title: s.name,
        subtitle: s.tagline || s.short_description || 'Agency Service',
        href: `/services/${s.slug}`,
      }));

    const projItems: SearchResultItem[] = projects
      .filter((p) => p.is_published)
      .map((p) => ({
        id: `proj-${p.id}`,
        category: 'Project',
        title: p.name,
        subtitle: `${p.category_name || 'Agency Project'} · ${(p.tech_stack || []).slice(0, 4).join(', ')}`,
        href: `/projects/${p.slug}`,
      }));

    const { publishedMembers } = resolvePublicTeamDisplay(teamMembers);
    const memberItems: SearchResultItem[] = (publishedMembers || []).map((m) => ({
      id: `team-${m.id}`,
      category: 'Team',
      title: `${m.full_name} — ${m.role_title}`,
      subtitle: `${m.department || ''} · ${(m.skills || []).slice(0, 4).join(', ')}`,
      href: `/team/${encodeURIComponent(resolveMemberCanonicalSlug(m))}`,
    }));

    const solItems: SearchResultItem[] = (solutions || [])
      .filter((s) => s.is_published)
      .map((s) => ({
        id: `sol-${s.id}`,
        category: 'Solution',
        title: s.title,
        subtitle: s.tagline || s.summary || 'Enterprise Solution',
        href: '/solutions',
      }));

    return [...svcItems, ...projItems, ...memberItems, ...solItems, ...pages];
  }, [services, projects, teamMembers, solutions]);

  const filteredSearchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return searchableItems.slice(0, 10);
    return searchableItems
      .filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.subtitle.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q)
      )
      .slice(0, 12);
  }, [searchableItems, searchQuery]);

  const headerItems = useMemo(() => {
    const raw = navigation.filter(
      (item) =>
        item.is_published &&
        (item.location === 'header' || item.location === 'both')
    );
    return resolveAgencyNavigation(raw);
  }, [navigation]);

  const navHrefs = useMemo(
    () => headerItems.map((item) => item.href),
    [headerItems]
  );

  const dropdownMenus = useMemo<Record<string, DropdownLink[]>>(() => {
    const publishedServices = services
      .filter((s) => s.is_published)
      .sort((a, b) => a.display_order - b.display_order)
      .slice(0, 4);

    const serviceItems: DropdownLink[] = [
      {
        label: t('nav.allServices'),
        description: 'Explore our software, 3D, design, AI, SEO, and cloud catalog.',
        href: '/services',
      },
      {
        label: t('nav.businessSolutions'),
        description: 'Ready-to-deploy digital transformation & growth architectures.',
        href: '/solutions',
      },
      {
        label: t('nav.workingProcess'),
        description: 'Our 7-stage engineering and quality delivery workflow.',
        href: '/development',
      },
      ...publishedServices.map((s) => ({
        label: s.name,
        description: s.tagline || s.short_description || '',
        href: `/services/${s.slug}`,
      })),
    ];

    const aboutItems: DropdownLink[] = [
      {
        label: t('nav.aboutNitrox'),
        description: 'Ideas into Impact — mission, vision, capabilities & 4 departments.',
        href: '/about',
      },
      {
        label: t('nav.workingProcess'),
        description: 'Structured 7-stage engineering, security, and delivery workflow.',
        href: '/development',
      },
      {
        label: t('nav.techEcosystem'),
        description: '15-category software, networking, 3D & engineering tools powering our work.',
        href: '/skills',
      },
      {
        label: t('nav.experience'),
        description: 'Verified chronological progression and delivery milestones.',
        href: '/experience',
      },
      {
        label: t('nav.certificates'),
        description: 'Verified credentials and technical achievements.',
        href: '/certificates',
      },
    ];

    const projectItems: DropdownLink[] = [
      {
        label: t('nav.projectLibrary'),
        description: 'Full case studies with galleries, demos, APK/ZIP downloads & reviews.',
        href: '/projects',
      },
      {
        label: t('nav.videoShowcase'),
        description: 'Watch automatic project video demonstrations on the homepage.',
        href: '/#section-projects',
      },
      {
        label: t('nav.orderSimilar'),
        description: 'Book a similar architecture with our specialized departments.',
        href: '/order',
      },
    ];

    return {
      '/services': serviceItems,
      '/about': aboutItems,
      '/projects': projectItems,
    };
  }, [services, t]);

  const isHomePage = currentPath === '/' || currentPath === '';
  const routeActiveHref = useMemo(
    () => resolveRouteActiveHref(currentPath, navHrefs),
    [currentPath, navHrefs]
  );

  const [scrollSpyHref, setScrollSpyHref] = useState<string>('/');
  const manualLockUntilRef = useRef<number>(0);
  const docHeightRef = useRef<number>(900);
  const maxScrollRef = useRef<number>(1);

  useEffect(() => {
    setOpenDropdown(null);
    setMobileOpen(false);
    setSearchOpen(false);
  }, [currentPath]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
        return;
      }
      if (e.key === 'Escape') {
        setOpenDropdown(null);
        setMobileOpen(false);
        setSearchOpen(false);
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      if (
        headerBarRef.current &&
        !headerBarRef.current.contains(e.target as Node)
      ) {
        setOpenDropdown(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, []);

  useEffect(() => {
    if (searchOpen) {
      window.setTimeout(() => {
        searchInputRef.current?.focus();
      }, 40);
    } else {
      setSearchQuery('');
    }
  }, [searchOpen]);

  useEffect(() => {
    if (isHomePage) {
      setScrollSpyHref('/');
    }
  }, [isHomePage]);

  // GPU-composited scroll progress update via DOM ref — avoids 60 React re-renders/sec and scrollHeight reflows
  useEffect(() => {
    let rafId = 0;

    const refreshDocumentMetrics = () => {
      const scrollHeight = document.documentElement.scrollHeight;
      docHeightRef.current = scrollHeight;
      maxScrollRef.current = Math.max(1, scrollHeight - window.innerHeight);
    };

    const updateScrollChrome = () => {
      rafId = 0;
      const y = window.scrollY || 0;
      const maxScroll = maxScrollRef.current;
      const nextScrolled = y > 20;
      setIsScrolled((prev) => (prev === nextScrolled ? prev : nextScrolled));

      if (progressBarFillRef.current) {
        const progress = Math.min(1, Math.max(0, y / maxScroll));
        progressBarFillRef.current.style.transform = `scaleX(${progress})`;
        progressBarFillRef.current.style.opacity = nextScrolled ? '0.95' : '0';
      }
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateScrollChrome);
      }
    };

    const onResize = () => {
      refreshDocumentMetrics();
      onScroll();
    };

    refreshDocumentMetrics();
    updateScrollChrome();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });

    let bodyObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && document.body) {
      bodyObserver = new ResizeObserver(() => {
        refreshDocumentMetrics();
      });
      bodyObserver.observe(document.body);
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      bodyObserver?.disconnect();
    };
  }, [currentPath]);

  // Lightweight IntersectionObserver scroll-spy without per-frame layout thrashing
  useEffect(() => {
    if (!isHomePage) return;

    const elements = Array.from(
      document.querySelectorAll<HTMLElement>('[data-nav-section]')
    ).filter((el) => {
      const href = el.getAttribute('data-nav-section');
      return Boolean(href && navHrefs.includes(href));
    });

    if (elements.length === 0) return;

    const visibilityMap = new Map<string, SectionVisibilitySample>();

    const evaluateActiveSection = () => {
      if (Date.now() < manualLockUntilRef.current) return;

      const samples = Array.from(visibilityMap.values());
      if (samples.length === 0) return;

      const scrollY = window.scrollY || 0;
      const docHeight = docHeightRef.current;
      const isAtBottom = scrollY + window.innerHeight >= docHeight - 64;

      const nextActive = pickBestVisibleSection(
        samples,
        window.innerHeight || 900,
        scrollY,
        isAtBottom
      );

      if (nextActive) {
        setScrollSpyHref((prev) => (prev === nextActive ? prev : nextActive));
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const href = entry.target.getAttribute('data-nav-section');
          if (!href) continue;
          visibilityMap.set(href, {
            href,
            isIntersecting: entry.isIntersecting,
            intersectionRatio: entry.intersectionRatio,
            top: entry.boundingClientRect.top,
            bottom: entry.boundingClientRect.bottom,
          });
        }
        evaluateActiveSection();
      },
      {
        root: null,
        rootMargin: '-88px 0px -22% 0px',
        threshold: [0, 0.15, 0.35, 0.65, 1],
      }
    );

    elements.forEach((el) => observer.observe(el));

    return () => {
      observer.disconnect();
    };
  }, [isHomePage, navHrefs]);

  const activeHref = isHomePage ? scrollSpyHref : routeActiveHref;

  const activeItem = useMemo(
    () => headerItems.find((item) => item.href === activeHref) || headerItems[0],
    [headerItems, activeHref]
  );

  const navRef = useRef<HTMLElement | null>(null);
  const itemWrapRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const [indicator, setIndicator] = useState<IndicatorGeometry | null>(null);
  const [enableIndicatorTransition, setEnableIndicatorTransition] =
    useState(false);

  const measureActiveIndicator = useCallback(() => {
    const navEl = navRef.current;
    const activeWrap = itemWrapRefs.current.get(activeHref);
    if (!navEl || !activeWrap) {
      setIndicator(null);
      return;
    }

    const navRect = navEl.getBoundingClientRect();
    const wrapRect = activeWrap.getBoundingClientRect();
    const offsetLeft = Math.max(0, Math.round(wrapRect.left - navRect.left));
    const offsetWidth = Math.max(0, Math.round(wrapRect.width));

    const nextGeom = computeIndicatorGeometry(offsetLeft, offsetWidth, 8);

    setIndicator((prev) => {
      if (
        prev &&
        prev.left === nextGeom.left &&
        prev.width === nextGeom.width &&
        prev.underlineLeft === nextGeom.underlineLeft &&
        prev.underlineWidth === nextGeom.underlineWidth
      ) {
        return prev;
      }
      return nextGeom;
    });
  }, [activeHref]);

  useLayoutEffect(() => {
    measureActiveIndicator();
    const raf = window.requestAnimationFrame(() => {
      setEnableIndicatorTransition(true);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [measureActiveIndicator, headerItems, languageCode]);

  useEffect(() => {
    const navEl = navRef.current;
    if (!navEl) return;

    const handleResize = () => measureActiveIndicator();
    window.addEventListener('resize', handleResize, { passive: true });

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(handleResize);
      resizeObserver.observe(navEl);
    }

    document.fonts?.ready?.then(handleResize).catch(() => {});

    return () => {
      window.removeEventListener('resize', handleResize);
      resizeObserver?.disconnect();
    };
  }, [measureActiveIndicator]);

  const handleNav = (href: string, isExternal = false, preferScrollOnHome = true) => {
    playSubtleUiSound('click');
    setMobileOpen(false);
    setOpenDropdown(null);
    setSearchOpen(false);

    if (isExternal) {
      const safeExternal = sanitizeNavigationUrl(href, { allowExternal: true });
      if (safeExternal) {
        window.location.assign(safeExternal);
      }
      return;
    }

    const behavior: ScrollBehavior = reducedMotion ? 'auto' : 'smooth';

    if (href.startsWith('/#')) {
      const targetId = href.replace('/#', '');
      if (isHomePage) {
        const targetEl = document.getElementById(targetId);
        if (targetEl) {
          targetEl.scrollIntoView({ behavior, block: 'start' });
          return;
        }
      } else {
        onNavigate('/');
        window.setTimeout(() => {
          document.getElementById(targetId)?.scrollIntoView({ behavior, block: 'start' });
        }, 120);
        return;
      }
    }

    if (href === '/' && isHomePage) {
      manualLockUntilRef.current = Date.now() + 700;
      setScrollSpyHref('/');
      window.scrollTo({ top: 0, behavior });
      return;
    }

    if (preferScrollOnHome && isHomePage) {
      const sectionId = getHomeSectionIdForHref(href);
      const sectionEl = sectionId ? document.getElementById(sectionId) : null;
      if (sectionEl) {
        manualLockUntilRef.current = Date.now() + 750;
        setScrollSpyHref(href);
        sectionEl.scrollIntoView({ behavior, block: 'start' });
        return;
      }
    }

    if (href === currentPath) {
      window.scrollTo({ top: 0, behavior });
      return;
    }

    onNavigate(href);
  };

  const handleDropdownEnter = (href: string) => {
    if (dropdownTimerRef.current) {
      window.clearTimeout(dropdownTimerRef.current);
      dropdownTimerRef.current = null;
    }
    setOpenDropdown(href);
  };

  const handleDropdownLeave = () => {
    dropdownTimerRef.current = window.setTimeout(() => {
      setOpenDropdown(null);
    }, 140);
  };

  const indicatorTransitionClass =
    enableIndicatorTransition && !reducedMotion
      ? 'transition-[transform,width,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]'
      : '';

  const showProgressBar =
    settings.animation_settings?.scroll_progress_enabled !== false;

  const renderDesktopNavItem = (item: (typeof headerItems)[number]) => {
    const isActive = item.href === activeHref;
    const subLinks = dropdownMenus[item.href];
    const hasDropdown = Boolean(subLinks && subLinks.length > 0);
    const isDropdownOpen = openDropdown === item.href;

    return (
      <div
        key={item.id}
        ref={(el) => {
          if (el) {
            itemWrapRefs.current.set(item.href, el);
          } else {
            itemWrapRefs.current.delete(item.href);
          }
        }}
        className="relative flex items-center shrink-0"
        onMouseEnter={
          hasDropdown ? () => handleDropdownEnter(item.href) : undefined
        }
        onMouseLeave={hasDropdown ? handleDropdownLeave : undefined}
      >
        <button
          type="button"
          onClick={() => handleNav(item.href, item.is_external, true)}
          aria-current={
            isActive ? (isHomePage ? 'location' : 'page') : undefined
          }
          className={`relative z-10 inline-flex items-center gap-1 xl:gap-1.5 px-2 xl:px-3.5 py-1.5 text-[11.5px] xl:text-[13px] rounded-full whitespace-nowrap shrink-0 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B7FF00]/80 cursor-pointer ${
            isActive
              ? 'text-[#050814] font-extrabold'
              : 'text-white/90 font-semibold hover:text-[#B7FF00]'
          }`}
        >
          {item.href === '/' && (
            <Home
              className={`w-3.5 h-3.5 ${
                isActive ? 'text-[#050814]' : 'text-[#B7FF00]'
              }`}
            />
          )}
          <span>{translateNav(item.href, item.label)}</span>
          {hasDropdown && (
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform duration-200 ${
                isDropdownOpen
                  ? 'rotate-180 text-[#050814]'
                  : isActive
                  ? 'text-[#050814]'
                  : 'opacity-70'
              }`}
            />
          )}
        </button>

        {/* Contextual Glass Dropdown Panel */}
        <AnimatePresence>
          {hasDropdown && isDropdownOpen && subLinks && (
            <motion.div
              initial={
                reducedMotion
                  ? { opacity: 1 }
                  : { opacity: 0, y: 8, scale: 0.98 }
              }
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={
                reducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, y: 6, scale: 0.98 }
              }
              transition={{ duration: 0.16, ease: EASE_OUT }}
              role="menu"
              aria-label={`${item.label} menu`}
              className="absolute left-0 top-full pt-3 z-50 w-72"
            >
              <div className="rounded-2xl nitrox-glass-surface border border-[#164BFF]/50 shadow-[0_24px_56px_rgba(5,8,20,0.88)] p-2 space-y-0.5">
                {subLinks.map((sub) => {
                  const isPrimaryItem =
                    sub.href === '/services' ||
                    sub.href === '/solutions' ||
                    sub.href === '/about' ||
                    sub.href === '/projects' ||
                    sub.href === '/order';
                  return (
                    <button
                      key={`${item.href}-${sub.href}-${sub.label}`}
                      type="button"
                      role="menuitem"
                      onClick={() => handleNav(sub.href, false, false)}
                      className="w-full text-left px-3.5 py-2.5 rounded-xl hover:bg-[#164BFF]/25 transition-colors group flex items-start justify-between gap-2 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div
                          className={`text-xs font-bold truncate transition-colors ${
                            isPrimaryItem
                              ? 'text-[#B7FF00]'
                              : 'text-white group-hover:text-[#B7FF00]'
                          }`}
                        >
                          {sub.label}
                        </div>
                        <p className="text-[11px] text-white/70 line-clamp-1 mt-0.5">
                          {sub.description}
                        </p>
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 text-[#B7FF00] opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all shrink-0 mt-0.5" />
                    </button>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  };

  return (
    <header
      className="sticky top-0 z-50 pt-2.5 sm:pt-3 px-3 sm:px-6 lg:px-8 transition-all duration-300"
      data-testid="floating-glass-header"
    >
      <div
        ref={headerBarRef}
        className={`max-w-7xl mx-auto rounded-2xl sm:rounded-full nitrox-glass-nav px-3 sm:px-4 xl:px-6 relative transition-all duration-300 ${
          isScrolled
            ? 'border-[#164BFF]/55 shadow-[0_20px_50px_rgba(5,8,20,0.85)]'
            : 'border-white/15'
        }`}
      >
        <div className="h-14 sm:h-[64px] flex items-center justify-between gap-2 xl:gap-4">
          {/* Zone 1 (Left): Official NITROX Technology Brand Wordmark */}
          <button
            type="button"
            onClick={() => handleNav('/', false, true)}
            data-testid="nav-centered-brand-logo"
            aria-label="NITROX Technology Home"
            className="group flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B7FF00] rounded-xl shrink-0 cursor-pointer"
          >
            <div dir="ltr" className="flex flex-col leading-none text-left">
              <span className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-white flex items-center">
                <span>NITRO</span>
                <span className="text-[#B7FF00] drop-shadow-[0_0_12px_rgba(183,255,0,0.55)]">
                  X
                </span>
              </span>
              <span className="text-[10px] sm:text-[11px] font-sans font-semibold tracking-[0.18em] text-white/85 mt-0.5">
                Technology
              </span>
            </div>
          </button>

          {/* Zone 2 (Center): Rounded Dark Glass Capsule with 6 Links */}
          <nav
            ref={navRef}
            className="relative hidden lg:flex items-center gap-0.5 px-1.5 xl:px-2 py-1.5 rounded-full bg-[#060C22]/85 border border-[#164BFF]/45 shadow-[inset_0_1px_1px_rgba(255,255,255,0.08)]"
            aria-label="Primary Navigation"
            data-active-section={activeHref}
          >
            {/* Sliding Neon Lime Active Pill Backdrop */}
            {indicator && indicator.width > 0 && (
              <span
                aria-hidden="true"
                data-testid="nav-active-pill"
                className={`pointer-events-none absolute top-1/2 h-8 left-0 rounded-full bg-[#B7FF00] shadow-[0_4px_18px_rgba(183,255,0,0.45)] ${indicatorTransitionClass}`}
                style={{
                  transform: `translate3d(${indicator.left}px, -50%, 0)`,
                  width: `${indicator.width}px`,
                }}
              />
            )}

            {/* Sliding Luminous Neon Lime Underline Indicator */}
            {indicator && indicator.width > 0 && (
              <span
                aria-hidden="true"
                data-testid="nav-active-indicator"
                className={`pointer-events-none absolute -bottom-1.5 left-0 h-[2px] rounded-full bg-[#B7FF00] ${indicatorTransitionClass}`}
                style={{
                  transform: `translate3d(${indicator.underlineLeft}px, 0, 0)`,
                  width: `${indicator.underlineWidth}px`,
                }}
              />
            )}

            {headerItems.map(renderDesktopNavItem)}
          </nav>

          {/* Zone 3 (Right): Search + Track Request + Neon Lime "Get a Quote ->" CTA */}
          <div className="hidden lg:flex items-center gap-1.5 xl:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label={t('nav.openSearch')}
              title={`${t('nav.openSearch')} (Ctrl+K)`}
              className="inline-flex items-center justify-center w-8 h-8 xl:w-9 xl:h-9 text-xs font-medium rounded-full bg-[#0B1536] hover:bg-[#164BFF]/35 border border-[#164BFF]/45 hover:border-[#B7FF00] text-white transition-colors shrink-0 cursor-pointer"
            >
              <Search className="w-3.5 h-3.5 xl:w-4 xl:h-4 text-[#B7FF00]" />
            </button>

            <button
              type="button"
              onClick={() => handleNav('/track', false, false)}
              title={t('nav.trackRequest')}
              className={`inline-flex items-center gap-1.5 px-3 xl:px-3.5 py-1.5 xl:py-2 text-[11.5px] xl:text-xs font-bold rounded-full border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                currentPath.startsWith('/track') || currentPath.startsWith('/portal') || currentPath.startsWith('/client')
                  ? 'bg-[#164BFF] border-[#B7FF00] text-white'
                  : 'bg-[#0B1536] hover:bg-[#164BFF]/35 border-[#164BFF]/45 hover:border-[#B7FF00] text-white/90'
              }`}
            >
              <ClipboardCheck className="w-3.5 h-3.5 text-[#B7FF00]" />
              <span>
                <span className="xl:hidden">{t('nav.trackShort')}</span>
                <span className="hidden xl:inline">{t('nav.trackRequest')}</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                isHomePage
                  ? handleNav('/#section-contact', false, true)
                  : handleNav('/order', false, false)
              }
              data-testid="header-get-quote-cta"
              className="inline-flex items-center justify-center gap-1.5 xl:gap-2 px-3 xl:px-5 py-2 xl:py-2.5 text-[11.5px] xl:text-[13px] font-extrabold tracking-wide bg-[#B7FF00] hover:bg-[#C8FF33] text-[#050814] rounded-full whitespace-nowrap shrink-0 shadow-[0_8px_24px_rgba(183,255,0,0.38)] hover:-translate-y-0.5 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B7FF00] cursor-pointer"
            >
              <span>{t('nav.getQuote')}</span>
              <ArrowRight className="w-3.5 h-3.5 xl:w-4 xl:h-4 nitrox-rtl-flip" />
            </button>
          </div>

          {/* Mobile Active Section Label + Search + Compact CTA + Hamburger Trigger */}
          <div className="lg:hidden flex items-center gap-1.5 min-w-0">
            {activeItem && (
              <span
                data-testid="mobile-active-section"
                className="text-[11px] font-mono font-bold text-[#B7FF00] max-w-[92px] truncate px-2 py-1 rounded-full bg-[#164BFF]/20 border border-[#164BFF]/35"
              >
                {translateNav(activeItem.href, activeItem.label)}
              </span>
            )}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Open Global Search"
              className="p-2 text-white border border-[#164BFF]/45 rounded-full bg-[#0B1536] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B7FF00]"
            >
              <Search className="w-4 h-4 text-[#B7FF00]" />
            </button>
            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              className="p-2 text-white border border-[#164BFF]/45 rounded-full bg-[#0B1536] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B7FF00]"
              aria-label="Toggle Navigation Menu"
              aria-expanded={mobileOpen}
            >
              {mobileOpen ? (
                <X className="w-5 h-5" />
              ) : (
                <Menu className="w-5 h-5" />
              )}
            </button>
          </div>
        </div>

        {/* Scroll Progress Hairline Bar */}
        {showProgressBar && (
          <div
            aria-hidden="true"
            data-testid="scroll-progress-bar"
            className="pointer-events-none absolute inset-x-6 bottom-0 h-[2px] overflow-hidden rounded-full bg-white/[0.04]"
          >
            <div
              ref={progressBarFillRef}
              className="h-full origin-left bg-gradient-to-r from-[#164BFF] via-[#B7FF00] to-[#164BFF] transition-opacity duration-300"
              style={{
                transform: 'scaleX(0)',
                opacity: 0,
              }}
            />
          </div>
        )}
      </div>

      {/* Global Search Modal (Ctrl+K) */}
      <AnimatePresence>
        {searchOpen && (
          <motion.div
            initial={reducedMotion ? { opacity: 1 } : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 z-[70] bg-[#050814]/92 md:backdrop-blur-md flex items-start justify-center pt-20 px-4"
            onClick={() => setSearchOpen(false)}
            role="dialog"
            aria-modal="true"
            aria-label="NITROX Global Search"
          >
            <motion.div
              initial={
                reducedMotion ? { opacity: 1 } : { opacity: 0, y: -10, scale: 0.98 }
              }
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={
                reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.98 }
              }
              transition={{ duration: 0.18, ease: EASE_OUT }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl rounded-3xl nitrox-glass-surface border border-[#164BFF]/55 shadow-[0_28px_70px_rgba(5,8,20,0.9)] overflow-hidden"
            >
              <div className="flex items-center gap-3 px-5 py-4 border-b border-white/10">
                <Search className="w-4 h-4 text-[#B7FF00] shrink-0" />
                <input
                  ref={searchInputRef}
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t('nav.searchPlaceholder')}
                  className="w-full bg-transparent text-sm text-white placeholder-white/45 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setSearchOpen(false)}
                  className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/15 text-[11px] font-mono text-white/80"
                >
                  ESC
                </button>
              </div>

              <div className="max-h-[62vh] overflow-y-auto p-2.5 space-y-1">
                {filteredSearchResults.length > 0 ? (
                  filteredSearchResults.map((res) => (
                    <button
                      key={res.id}
                      type="button"
                      onClick={() => handleNav(res.href, false, false)}
                      className="w-full text-left px-3.5 py-2.5 rounded-2xl hover:bg-[#164BFF]/25 transition-colors flex items-center justify-between gap-3 group cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded-md bg-[#B7FF00] text-[#050814] text-[10px] font-mono font-bold uppercase shrink-0">
                            {res.category}
                          </span>
                          <span className="text-xs sm:text-sm font-semibold text-white group-hover:text-[#B7FF00] truncate">
                            {res.title}
                          </span>
                        </div>
                        <p className="text-[11px] text-white/65 truncate mt-0.5">
                          {res.subtitle}
                        </p>
                      </div>
                      <ArrowRight className="w-4 h-4 text-[#B7FF00] opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all shrink-0 nitrox-rtl-flip" />
                    </button>
                  ))
                ) : (
                  <div className="py-10 text-center space-y-2">
                    <p className="text-sm font-semibold text-white">
                      {t('nav.searchEmpty')}
                    </p>
                    <p className="text-xs text-white/60">
                      Try searching for &ldquo;Web&rdquo;, &ldquo;3D&rdquo;, &ldquo;FormulaX&rdquo;, &ldquo;Vyro&rdquo;, &ldquo;SEO&rdquo;, or &ldquo;Order&rdquo;.
                    </p>
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Responsive Mobile Floating Glass Navigation Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={
              reducedMotion ? { opacity: 1 } : { opacity: 0, y: -8, scale: 0.98 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={
              reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.98 }
            }
            transition={{ duration: 0.18, ease: EASE_OUT }}
            className="lg:hidden mt-2 max-w-7xl mx-auto nitrox-glass-surface border border-[#164BFF]/55 rounded-3xl px-4 py-4 space-y-2 shadow-2xl max-h-[80vh] overflow-y-auto"
            role="navigation"
            aria-label="Mobile Navigation"
          >
            <div className="pb-2 mb-2 border-b border-white/10 flex items-center justify-between">
              <NitroxLogo size="sm" />
              <span className="text-[10px] font-mono text-[#B7FF00] uppercase">
                {t('nav.internationalAgency')}
              </span>
            </div>
            <div className="space-y-1">
              {headerItems.map((item) => {
                const isActive = item.href === activeHref;
                const subLinks = dropdownMenus[item.href];
                const hasSub = Boolean(subLinks && subLinks.length > 0);
                const isSubOpen = mobileExpandedMenu === item.href;
                const itemLabel = translateNav(item.href, item.label);

                return (
                  <div key={item.id} className="space-y-1">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleNav(item.href, item.is_external, true)}
                        aria-current={
                          isActive ? (isHomePage ? 'location' : 'page') : undefined
                        }
                        className={`flex-1 text-left px-3.5 py-2.5 text-sm rounded-xl transition-colors flex items-center justify-between ${
                          isActive
                            ? 'bg-[#B7FF00] text-[#050814] font-extrabold'
                            : 'text-white/90 font-medium hover:bg-[#164BFF]/25 hover:text-white'
                        }`}
                      >
                        <span className="truncate">{itemLabel}</span>
                      </button>
                      {hasSub && (
                        <button
                          type="button"
                          onClick={() =>
                            setMobileExpandedMenu(isSubOpen ? null : item.href)
                          }
                          aria-label={`Toggle ${itemLabel} submenu`}
                          aria-expanded={isSubOpen}
                          className="p-2.5 rounded-xl bg-[#164BFF]/20 text-white hover:text-[#B7FF00]"
                        >
                          <ChevronDown
                            className={`w-4 h-4 transition-transform duration-200 ${
                              isSubOpen ? 'rotate-180 text-[#B7FF00]' : ''
                            }`}
                          />
                        </button>
                      )}
                    </div>

                    {hasSub && isSubOpen && subLinks && (
                      <div className="pl-4 pr-1 py-1 space-y-1 border-l border-[#B7FF00]/45 ml-3">
                        {subLinks
                          .filter((sub) => {
                            if (
                              item.href === '/about' &&
                              (sub.href === '/development' ||
                                sub.href === '/skills' ||
                                sub.href === '/experience')
                            ) {
                              return false;
                            }
                            if (
                              item.href === '/services' &&
                              (sub.href === '/solutions' ||
                                sub.href === '/development')
                            ) {
                              return false;
                            }
                            return true;
                          })
                          .map((sub) => (
                          <button
                            key={`${sub.href}-${sub.label}`}
                            type="button"
                            onClick={() => handleNav(sub.href, false, false)}
                            className="w-full text-left px-3 py-2 rounded-lg text-xs text-white/85 hover:text-[#B7FF00] hover:bg-[#164BFF]/20 transition-colors"
                          >
                            {sub.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="pt-3 border-t border-white/10 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleNav('/track', false, false)}
                className="py-2.5 px-3 text-center text-xs font-semibold bg-[#164BFF]/20 border border-[#164BFF]/45 text-white rounded-full hover:border-[#B7FF00]"
              >
                {t('nav.trackRequest')}
              </button>
              <button
                type="button"
                onClick={() =>
                  isHomePage
                    ? handleNav('/#section-contact', false, true)
                    : handleNav('/order', false, false)
                }
                className="py-2.5 px-3 text-center text-xs font-extrabold bg-[#B7FF00] text-[#050814] rounded-full shadow-[0_6px_18px_rgba(183,255,0,0.3)] cursor-pointer"
              >
                {t('nav.getQuote')}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
