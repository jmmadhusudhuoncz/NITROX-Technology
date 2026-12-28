import { useState, useEffect, useCallback, Suspense } from 'react';
import { AlertCircle, RefreshCw, X, ArrowUpRight } from 'lucide-react';
import { SiteProvider, useSite } from './context/SiteContext';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { Header } from './components/Header';
import { PromoAnnouncementBar } from './components/PromoAnnouncementBar';
import { PWAStatusBars } from './components/PWAControls';
import { PromotionalAdPopup } from './components/PromotionalAdOverlay';
import { Footer } from './components/Footer';
import { SeoHead } from './components/SeoHead';
import { PageTransitionShell, BackToTopButton } from './components/AgencyMotion';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HomePage } from './pages/HomePage';
import { resolveHomeSectionsConfig } from './utils/agencyUpgrade';
import { lazyWithRetry } from './utils/chunkRecovery';
import {
  NitroxRouteSkeleton,
  SectionPendingPlaceholder,
} from './components/NitroxSkeletons';
import { useDelayedSkeleton } from './hooks/useDelayedSkeleton';
import { ROUTE_SKELETON_FLASH_DELAY_MS } from './utils/skeletonLifecycle';
import { stripBasePath, withBasePath } from './utils/basePath';

const AboutPage = lazyWithRetry(
  () => import('./pages/AboutPage').then((m) => ({ default: m.AboutPage })),
  'AboutPage'
);
const ServicesPage = lazyWithRetry(
  () => import('./pages/ServicesPage').then((m) => ({ default: m.ServicesPage })),
  'ServicesPage'
);
const ServiceDetailPage = lazyWithRetry(
  () => import('./pages/ServiceDetailPage').then((m) => ({ default: m.ServiceDetailPage })),
  'ServiceDetailPage'
);
const DevelopmentPage = lazyWithRetry(
  () => import('./pages/DevelopmentPage').then((m) => ({ default: m.DevelopmentPage })),
  'DevelopmentPage'
);
const PortfolioPage = lazyWithRetry(
  () => import('./pages/PortfolioPage').then((m) => ({ default: m.PortfolioPage })),
  'PortfolioPage'
);
const ProjectDetailPage = lazyWithRetry(
  () => import('./pages/ProjectDetailPage').then((m) => ({ default: m.ProjectDetailPage })),
  'ProjectDetailPage'
);
const SkillsPage = lazyWithRetry(
  () => import('./pages/SkillsPage').then((m) => ({ default: m.SkillsPage })),
  'SkillsPage'
);
const TeamPage = lazyWithRetry(
  () => import('./pages/TeamPage').then((m) => ({ default: m.TeamPage })),
  'TeamPage'
);
const MemberPortfolioPage = lazyWithRetry(
  () => import('./pages/MemberPortfolioPage').then((m) => ({ default: m.MemberPortfolioPage })),
  'MemberPortfolioPage'
);
const CertificatesPage = lazyWithRetry(
  () => import('./pages/CertificatesPage').then((m) => ({ default: m.CertificatesPage })),
  'CertificatesPage'
);
const ExperiencePage = lazyWithRetry(
  () => import('./pages/ExperiencePage').then((m) => ({ default: m.ExperiencePage })),
  'ExperiencePage'
);
const ContactPage = lazyWithRetry(
  () => import('./pages/ContactPage').then((m) => ({ default: m.ContactPage })),
  'ContactPage'
);
const LegalPage = lazyWithRetry(
  () => import('./pages/LegalPage').then((m) => ({ default: m.LegalPage })),
  'LegalPage'
);
const SolutionsPage = lazyWithRetry(
  () => import('./pages/SolutionsPage').then((m) => ({ default: m.SolutionsPage })),
  'SolutionsPage'
);
const ReviewsPage = lazyWithRetry(
  () => import('./pages/ReviewsPage').then((m) => ({ default: m.ReviewsPage })),
  'ReviewsPage'
);
const OrderBookingPage = lazyWithRetry(
  () => import('./pages/OrderBookingPage').then((m) => ({ default: m.OrderBookingPage })),
  'OrderBookingPage'
);
const ClientPortalPage = lazyWithRetry(
  () => import('./pages/ClientPortalPage').then((m) => ({ default: m.ClientPortalPage })),
  'ClientPortalPage'
);
const StudioPage = lazyWithRetry(
  () => import('./studio/StudioPage').then((m) => ({ default: m.StudioPage })),
  'StudioPage'
);

function RouteLoadingFallback() {
  const { t } = useLanguage();
  const showSkeleton = useDelayedSkeleton(true, ROUTE_SKELETON_FLASH_DELAY_MS);
  if (!showSkeleton) {
    return (
      <div className="min-h-[72vh] w-full bg-[#050814]">
        <SectionPendingPlaceholder minHeightClass="min-h-[72vh]" />
      </div>
    );
  }
  return <NitroxRouteSkeleton label={t('common.loadingView')} />;
}

function AppRouter() {
  const { dataError, refreshBundle, settings } = useSite();
  const { t, language, languageCode } = useLanguage();

  const [currentPath, setCurrentPath] = useState<string>(() => {
    return stripBasePath(window.location.pathname || '/');
  });
  const [currentSearch, setCurrentSearch] = useState<string>(() => {
    return window.location.search || '';
  });
  const [dismissedDataError, setDismissedDataError] = useState(false);

  // Reset dismissed error banner if a new error arrives
  useEffect(() => {
    if (dataError) setDismissedDataError(false);
  }, [dataError]);

  const navigate = useCallback(
    (path: string) => {
      const cleanPath = path.startsWith('/') ? path : `/${path}`;
      const [pathnameOnly, queryPart] = cleanPath.split('?');
      const appPathOnly = stripBasePath(pathnameOnly || '/');
      const targetIsAdmin =
        appPathOnly === '/admin' ||
        appPathOnly.startsWith('/admin/') ||
        appPathOnly === '/studio' ||
        appPathOnly.startsWith('/studio/');

      const params = new URLSearchParams(queryPart || '');
      if (!targetIsAdmin && languageCode && languageCode !== 'en' && !params.has('lang')) {
        params.set('lang', languageCode);
      } else if (targetIsAdmin) {
        params.delete('lang');
      }
      const nextSearch = params.toString() ? `?${params.toString()}` : '';
      const nextBrowserUrl = `${withBasePath(appPathOnly)}${nextSearch}`;

      if (nextBrowserUrl !== window.location.pathname + window.location.search) {
        window.history.pushState({}, '', nextBrowserUrl);
      }
      setCurrentPath(appPathOnly);
      setCurrentSearch(nextSearch);
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [languageCode]
  );

  useEffect(() => {
    const handlePopState = () => {
      const nextPath = stripBasePath(window.location.pathname || '/');
      setCurrentPath(nextPath);
      setCurrentSearch(window.location.search || '');
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const isAdminRoute =
    currentPath === '/admin' ||
    currentPath.startsWith('/admin/') ||
    currentPath === '/studio' ||
    currentPath.startsWith('/studio/');

  // Keep Admin Panel strictly isolated in LTR English while public routes reflect active language
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (isAdminRoute) {
      document.documentElement.lang = 'en';
      document.documentElement.dir = 'ltr';
      document.documentElement.dataset.nitroxLang = 'en';
    } else {
      document.documentElement.lang = language.bcp47 || language.code;
      document.documentElement.dir = language.direction;
      document.documentElement.dataset.nitroxLang = language.code;
    }
  }, [isAdminRoute, language]);

  // Protected Admin Panel (/admin and /studio alias) renders its own isolated workspace
  if (isAdminRoute) {
    return (
      <ErrorBoundary
        title="NITROX Admin Panel Recovery"
        onNavigateHome={() => navigate('/')}
      >
        <SeoHead currentPath={currentPath} noIndex />
        <Suspense fallback={<RouteLoadingFallback />}>
          <StudioPage currentPath={currentPath} onNavigate={navigate} />
        </Suspense>
      </ErrorBoundary>
    );
  }

  const renderPage = () => {
    if (currentPath === '/' || currentPath === '') {
      return <HomePage onNavigate={navigate} />;
    }
    if (currentPath === '/about') {
      return <AboutPage onNavigate={navigate} />;
    }
    if (currentPath === '/services' || currentPath === '/service') {
      return <ServicesPage onNavigate={navigate} />;
    }
    if (currentPath.startsWith('/services/')) {
      const slug = currentPath.replace('/services/', '').trim();
      return <ServiceDetailPage slug={slug} onNavigate={navigate} />;
    }
    if (currentPath === '/solutions' || currentPath === '/solution') {
      return <SolutionsPage onNavigate={navigate} />;
    }
    if (currentPath === '/development') {
      return <DevelopmentPage onNavigate={navigate} />;
    }
    if (currentPath === '/projects' || currentPath === '/portfolio') {
      return <PortfolioPage onNavigate={navigate} />;
    }
    if (currentPath.startsWith('/projects/')) {
      const slug = currentPath.replace('/projects/', '').trim();
      return <ProjectDetailPage slug={slug} onNavigate={navigate} />;
    }
    if (currentPath.startsWith('/portfolio/')) {
      const slug = currentPath.replace('/portfolio/', '').trim();
      return <ProjectDetailPage slug={slug} onNavigate={navigate} />;
    }
    if (currentPath === '/skills' || currentPath === '/tools') {
      return <SkillsPage onNavigate={navigate} />;
    }
    if (currentPath === '/team') {
      return <TeamPage onNavigate={navigate} />;
    }
    if (currentPath.startsWith('/team/')) {
      const slug = currentPath.replace('/team/', '').trim();
      return <MemberPortfolioPage slug={slug} onNavigate={navigate} />;
    }
    if (currentPath.startsWith('/member/')) {
      const slug = currentPath.replace('/member/', '').trim();
      return <MemberPortfolioPage slug={slug} onNavigate={navigate} />;
    }
    if (currentPath === '/certificates') {
      return <CertificatesPage onNavigate={navigate} />;
    }
    if (currentPath === '/experience') {
      return <ExperiencePage onNavigate={navigate} />;
    }
    if (currentPath === '/reviews' || currentPath === '/testimonials') {
      return <ReviewsPage onNavigate={navigate} />;
    }
    if (
      currentPath === '/order' ||
      currentPath === '/book' ||
      currentPath === '/booking' ||
      currentPath === '/custom-project'
    ) {
      const queryMode = new URLSearchParams(currentSearch).get('mode');
      const resolvedInitialMode: 'order' | 'book' | 'custom' =
        currentPath === '/custom-project' || queryMode === 'custom'
          ? 'custom'
          : currentPath === '/book' || queryMode === 'book'
            ? 'book'
            : 'order';
      return (
        <OrderBookingPage
          onNavigate={navigate}
          initialMode={resolvedInitialMode}
        />
      );
    }
    if (
      currentPath === '/track' ||
      currentPath === '/track-request' ||
      currentPath === '/portal' ||
      currentPath === '/client' ||
      currentPath === '/dashboard' ||
      currentPath === '/auth/callback'
    ) {
      return (
        <ClientPortalPage
          onNavigate={navigate}
        />
      );
    }
    if (currentPath === '/contact') {
      return <ContactPage onNavigate={navigate} />;
    }
    if (currentPath === '/privacy-policy' || currentPath === '/privacy') {
      return <LegalPage mode="privacy" onNavigate={navigate} />;
    }
    if (currentPath === '/terms' || currentPath === '/terms-and-conditions') {
      return <LegalPage mode="terms" onNavigate={navigate} />;
    }
    if (currentPath === '/refund-policy' || currentPath === '/refund') {
      return <LegalPage mode="refund" onNavigate={navigate} />;
    }

    // Custom 404 Page for unrecognized routes
    return (
      <div className="min-h-[74vh] flex flex-col items-center justify-center px-4 py-20 text-center bg-[#FFFFFF]">
        <div className="relative max-w-2xl w-full rounded-[32px] bg-[#164BFF] p-8 sm:p-12 text-white shadow-[0_28px_70px_-16px_rgba(22,75,255,0.45)] overflow-hidden space-y-6">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-[#B7FF00]/25 blur-[90px]"
          />
          <span className="inline-block px-4 py-1.5 rounded-full text-xs font-mono font-bold bg-[#B7FF00] text-[#050505]">
            {t('error.404Badge')}
          </span>
          <h1 className="font-display text-4xl sm:text-6xl font-extrabold tracking-tight text-white">
            {t('error.404Title')}
          </h1>
          <p className="text-sm sm:text-base text-white/85 leading-relaxed max-w-lg mx-auto">
            The page <code className="font-mono text-[#B7FF00] font-semibold">{currentPath}</code> could not be found. Use the quick links below to return to NITROX Technology.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-[#B7FF00] text-[#050505] text-xs sm:text-sm font-bold hover:brightness-105 transition-all shadow-lg"
            >
              <span>{t('error.returnHome')}</span>
              <ArrowUpRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => navigate('/services')}
              className="px-6 py-3.5 rounded-full bg-white text-[#050505] hover:bg-[#F2F3F5] text-xs sm:text-sm font-bold transition-colors"
            >
              {t('services.viewAll')}
            </button>
            <button
              type="button"
              onClick={() => navigate('/contact')}
              className="px-6 py-3.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs sm:text-sm font-semibold transition-colors"
            >
              {t('error.contactAgency')}
            </button>
          </div>
        </div>
      </div>
    );
  };

  const homeFooterPublished = (() => {
    if (currentPath !== '/' && currentPath !== '') return true;
    const sections = resolveHomeSectionsConfig(settings.home_sections_config);
    const footerSec = sections.find((s) => s.id === 'footer');
    return footerSec ? footerSec.is_published !== false : true;
  })();

  return (
    <div className="relative min-h-screen flex flex-col overflow-x-clip bg-[#FFFFFF] text-[#050505]">
      <SeoHead currentPath={currentPath} />
      <PWAStatusBars />
      <Header currentPath={currentPath} onNavigate={navigate} />
      <PromoAnnouncementBar onNavigate={navigate} />

      {dataError && !dismissedDataError && (
        <div className="relative z-30 bg-[#050505] border-b border-[#164BFF]/40 px-4 py-2.5 text-xs text-white">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 text-[#B7FF00] shrink-0" />
              <span className="truncate">{dataError}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void refreshBundle({ silent: false })}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#164BFF] hover:bg-[#0E35C4] text-white font-mono text-[11px] font-semibold"
              >
                <RefreshCw className="w-3 h-3" />
                <span>{t('common.retry')}</span>
              </button>
              <button
                type="button"
                onClick={() => setDismissedDataError(true)}
                aria-label="Dismiss notice"
                className="p-1 rounded-md hover:bg-white/10 text-white/70"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      <ErrorBoundary
        key={currentPath}
        title="Page Display Recovery"
        onNavigateHome={() => navigate('/')}
      >
        <PageTransitionShell routeKey={currentPath}>
          <Suspense fallback={<RouteLoadingFallback />}>
            {renderPage()}
          </Suspense>
        </PageTransitionShell>
      </ErrorBoundary>

      {homeFooterPublished && (
        <div className="relative z-10">
          <Footer onNavigate={navigate} />
        </div>
      )}
      <BackToTopButton />
      <PromotionalAdPopup currentPath={currentPath} onNavigate={navigate} />
    </div>
  );
}

export default function App() {
  return (
    <SiteProvider>
      <LanguageProvider>
        <AppRouter />
      </LanguageProvider>
    </SiteProvider>
  );
}
