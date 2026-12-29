import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  useCallback,
  useRef,
} from 'react';
import {
  fetchPublicBundle,
  DEFAULT_SITE_SETTINGS,
  DEFAULT_NAVIGATION,
  type PublicBundle,
} from '../lib/cmsService';
import { supabase, isSupabaseConfigured } from '../lib/supabaseClient';
import {
  BASELINE_SKILL_CATEGORIES,
  BASELINE_SKILLS,
  BASELINE_DEVELOPMENT_SECTIONS,
  BASELINE_PROJECTS,
  BASELINE_DEMO_PROJECTS,
  BASELINE_SERVICES,
  BASELINE_SOLUTIONS,
  BASELINE_DEPARTMENTS,
  BASELINE_FAQS,
  BASELINE_ORBIT_SETTINGS,
  BASELINE_CERTIFICATES,
  BASELINE_EXPERIENCE_MILESTONES,
  BASELINE_ACHIEVEMENTS,
} from '../data/baselineShowcase';
import { BASELINE_VIDEO_ANIMATIONS } from '../utils/videoAnimation';
import { BASELINE_TEAM_MEMBERS } from '../utils/agencyUpgrade';
import {
  BASELINE_WEBSITE_SECTION_MEDIA,
  BASELINE_GLOBAL_MEDIA_ASSETS,
} from '../utils/websiteMediaCms';
import { CMS_SYNC_CHANNEL_NAME } from '../utils/schemaAdapter';
import { createDefaultAboutAgencyDocument } from '../utils/aboutAgencyCms';
import { invalidateQueryCache } from '../utils/queryCache';

interface RefreshOptions {
  silent?: boolean;
}

interface SiteContextValue extends PublicBundle {
  loading: boolean;
  initialLoading: boolean;
  hasRemoteSettled: boolean;
  isRefreshing: boolean;
  lastRefreshedAt: string | null;
  dataError: string | null;
  refreshBundle: (options?: RefreshOptions) => Promise<void>;
}

const initialBundle: PublicBundle = {
  settings: DEFAULT_SITE_SETTINGS,
  navigation: DEFAULT_NAVIGATION,
  pages: [],
  pageSections: [],
  serviceCategories: [],
  services: isSupabaseConfigured ? [] : BASELINE_SERVICES,
  solutions: isSupabaseConfigured ? [] : BASELINE_SOLUTIONS,
  departments: isSupabaseConfigured ? [] : BASELINE_DEPARTMENTS,
  projectCategories: [],
  projects: isSupabaseConfigured ? [] : BASELINE_PROJECTS,
  caseStudies: [],
  appReleases: [],
  teamMembers: isSupabaseConfigured ? [] : BASELINE_TEAM_MEMBERS,
  testimonials: [],
  faqCategories: [],
  faqs: isSupabaseConfigured ? [] : BASELINE_FAQS,
  jobOpenings: [],
  pricingPlans: [],
  skillCategories: isSupabaseConfigured ? [] : BASELINE_SKILL_CATEGORIES,
  skills: isSupabaseConfigured ? [] : BASELINE_SKILLS,
  orbitSettings: BASELINE_ORBIT_SETTINGS,
  developmentSections: isSupabaseConfigured ? [] : BASELINE_DEVELOPMENT_SECTIONS,
  demoProjects: isSupabaseConfigured ? [] : BASELINE_DEMO_PROJECTS,
  certificates: isSupabaseConfigured ? [] : BASELINE_CERTIFICATES,
  experienceMilestones: isSupabaseConfigured ? [] : BASELINE_EXPERIENCE_MILESTONES,
  achievements: isSupabaseConfigured ? [] : BASELINE_ACHIEVEMENTS,
  videoAnimations: isSupabaseConfigured ? [] : BASELINE_VIDEO_ANIMATIONS,
  sectionMedia: isSupabaseConfigured ? [] : BASELINE_WEBSITE_SECTION_MEDIA,
  mediaAssets: isSupabaseConfigured ? [] : BASELINE_GLOBAL_MEDIA_ASSETS,
  promotionalCampaigns: [],
  promotionalAds: [],
  aboutAgencyCms: createDefaultAboutAgencyDocument(),
  serverClockOffsetMs: 0,
  schemaStatus: {
    connected: false,
    missingTables: false,
  },
};

const SiteContext = createContext<SiteContextValue>({
  ...initialBundle,
  loading: true,
  initialLoading: true,
  hasRemoteSettled: false,
  isRefreshing: false,
  lastRefreshedAt: null,
  dataError: null,
  refreshBundle: async () => {},
});

const FETCH_TIMEOUT_MS = 15000;
let inflightBundlePromise: Promise<PublicBundle> | null = null;

function fetchBundleDeduplicated(
  forceFresh = false,
  onLateResolve?: (data: PublicBundle) => void
): Promise<PublicBundle> {
  if (!forceFresh && inflightBundlePromise) {
    return inflightBundlePromise;
  }

  let settled = false;
  const rawPromise = fetchPublicBundle().then((data) => {
    if (settled && onLateResolve) {
      onLateResolve(data);
    }
    settled = true;
    return data;
  });

  const timeoutPromise = new Promise<never>((_, reject) => {
    window.setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error('Timed out connecting to Supabase. Showing verified agency data.'));
      }
    }, FETCH_TIMEOUT_MS);
  });

  const nextPromise = Promise.race([rawPromise, timeoutPromise]).finally(() => {
    if (inflightBundlePromise === nextPromise) {
      inflightBundlePromise = null;
    }
  });
  inflightBundlePromise = nextPromise;

  return nextPromise;
}

export function SiteProvider({ children }: { children: React.ReactNode }) {
  const [bundle, setBundle] = useState<PublicBundle>(initialBundle);
  const [loading, setLoading] = useState(true);
  const [initialLoading, setInitialLoading] = useState(true);
  const [hasRemoteSettled, setHasRemoteSettled] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<string | null>(null);
  const [dataError, setDataError] = useState<string | null>(null);
  const didMountFetchRef = useRef(false);
  const refreshingRef = useRef(false);
  const pendingRefreshRef = useRef(false);
  const hasRemoteSettledRef = useRef(false);

  const refreshBundle = useCallback(async (options?: RefreshOptions) => {
    const silent = options?.silent === true;
    if (refreshingRef.current) {
      // Queue a guaranteed fresh re-fetch right after the current in-flight fetch finishes
      pendingRefreshRef.current = true;
      return;
    }
    refreshingRef.current = true;
    pendingRefreshRef.current = false;
    setIsRefreshing(true);

    if (!silent) {
      setLoading(true);
      setDataError(null);
      invalidateQueryCache('public_bundle');
    } else {
      invalidateQueryCache('public_bundle');
    }

    try {
      const data = await fetchBundleDeduplicated(true, (lateData) => {
        if (!lateData.schemaStatus.fetchFailed) {
          hasRemoteSettledRef.current = true;
          setBundle(lateData);
          setDataError(null);
          setLastRefreshedAt(new Date().toISOString());
        }
      });
      if (data.schemaStatus.fetchFailed) {
        setDataError(
          data.schemaStatus.errorMessage ||
            'Could not reach Supabase right now. Please retry.'
        );
        if (!hasRemoteSettledRef.current) {
          setBundle(data);
        }
      } else {
        hasRemoteSettledRef.current = true;
        setBundle(data);
        setDataError(null);
        setLastRefreshedAt(new Date().toISOString());
      }
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Could not reach Supabase right now. Please retry.';
      setDataError(message);
    } finally {
      refreshingRef.current = false;
      setIsRefreshing(false);
      setLoading(false);
      setInitialLoading(false);
      setHasRemoteSettled(true);
      if (pendingRefreshRef.current) {
        pendingRefreshRef.current = false;
        void refreshBundle({ silent: true });
      }
    }
  }, []);

  useEffect(() => {
    if (didMountFetchRef.current) return;
    didMountFetchRef.current = true;
    void refreshBundle({ silent: false });
  }, [refreshBundle]);

  // Listen for live CMS saves/deletes across tabs, Admin Panel mutations, and Supabase Realtime
  useEffect(() => {
    if (typeof window === 'undefined') return;

    let rtDebounceTimer: number | null = null;
    const scheduleRefresh = () => {
      if (rtDebounceTimer !== null) {
        window.clearTimeout(rtDebounceTimer);
      }
      rtDebounceTimer = window.setTimeout(() => {
        rtDebounceTimer = null;
        void refreshBundle({ silent: true });
      }, 220);
    };

    const handleCustomUpdate = () => {
      scheduleRefresh();
    };

    const handleStorageEvent = (e: StorageEvent) => {
      if (e.key === 'nitrox_cms_last_mutation_ts') {
        scheduleRefresh();
      }
    };

    window.addEventListener('nitrox:cms-updated', handleCustomUpdate);
    window.addEventListener('storage', handleStorageEvent);

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel(CMS_SYNC_CHANNEL_NAME);
        channel.onmessage = () => {
          scheduleRefresh();
        };
      } catch {
        // Ignore if BroadcastChannel is blocked
      }
    }

    let rtChannel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
    let rtDeferredTimer: number | null = null;
    let rtIdleHandle: number | null = null;
    let isDisposed = false;

    const connectRealtime = () => {
      if (isDisposed || !isSupabaseConfigured || !supabase) return;
      try {
        rtChannel = supabase
          .channel('nitrox-public-cms-sync')
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'site_settings' },
            scheduleRefresh
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'services' },
            scheduleRefresh
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'projects' },
            scheduleRefresh
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'project_categories' },
            scheduleRefresh
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'team_members' },
            scheduleRefresh
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'testimonials' },
            scheduleRefresh
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'navigation_items' },
            scheduleRefresh
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'departments' },
            scheduleRefresh
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'faqs' },
            scheduleRefresh
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'asset_library' },
            scheduleRefresh
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'website_section_media' },
            scheduleRefresh
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'promotional_campaigns' },
            scheduleRefresh
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'promotional_ads' },
            scheduleRefresh
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'about_agency_cms' },
            scheduleRefresh
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'certificates' },
            scheduleRefresh
          )
          .subscribe();
      } catch {
        // Ignore if Realtime is unavailable in current browser environment
      }
    };

    if (isSupabaseConfigured && supabase) {
      // Defer Realtime WebSocket connection slightly so initial paint & REST fetch never contend on mobile
      const ric = (window as Window & {
        requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      }).requestIdleCallback;
      if (typeof ric === 'function') {
        rtIdleHandle = ric(connectRealtime, { timeout: 2200 });
      } else {
        rtDeferredTimer = window.setTimeout(connectRealtime, 1400);
      }
    }

    return () => {
      isDisposed = true;
      if (rtDebounceTimer !== null) {
        window.clearTimeout(rtDebounceTimer);
      }
      if (rtDeferredTimer !== null) {
        window.clearTimeout(rtDeferredTimer);
      }
      if (rtIdleHandle !== null) {
        const cic = (window as Window & {
          cancelIdleCallback?: (handle: number) => void;
        }).cancelIdleCallback;
        cic?.(rtIdleHandle);
      }
      window.removeEventListener('nitrox:cms-updated', handleCustomUpdate);
      window.removeEventListener('storage', handleStorageEvent);
      if (channel) {
        channel.close();
      }
      if (rtChannel && supabase) {
        void supabase.removeChannel(rtChannel);
      }
    };
  }, [refreshBundle]);

  // Dynamically apply CMS Theme CSS custom properties (locked to official NITROX brand palette)
  useEffect(() => {
    const theme = bundle.settings.theme_settings;
    if (theme && typeof document !== 'undefined') {
      const root = document.documentElement;
      root.style.setProperty('--nitrox-accent', '#164BFF');
      root.style.setProperty('--nitrox-accent-bright', '#B7FF00');
      root.style.setProperty('--nitrox-surface-light', '#FFFFFF');
      root.style.setProperty('--nitrox-surface-dark', '#050814');
      if (theme.display_font) root.style.setProperty('--nitrox-font-display', theme.display_font);
      if (theme.body_font) root.style.setProperty('--nitrox-font-body', theme.body_font);
      if (theme.enable_animations === false) {
        root.classList.add('nitrox-reduced-motion');
      } else {
        root.classList.remove('nitrox-reduced-motion');
      }
    }
  }, [bundle.settings]);

  const contextValue = useMemo<SiteContextValue>(
    () => ({
      ...bundle,
      loading,
      initialLoading,
      hasRemoteSettled,
      isRefreshing,
      lastRefreshedAt,
      dataError,
      refreshBundle,
    }),
    [
      bundle,
      loading,
      initialLoading,
      hasRemoteSettled,
      isRefreshing,
      lastRefreshedAt,
      dataError,
      refreshBundle,
    ]
  );

  return (
    <SiteContext.Provider value={contextValue}>
      {children}
    </SiteContext.Provider>
  );
}

export function useSite(): SiteContextValue {
  return useContext(SiteContext);
}
