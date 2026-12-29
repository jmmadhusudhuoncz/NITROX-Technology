import React, { useState, useEffect, useRef, useCallback, Suspense } from 'react';
import {
  LayoutDashboard,
  FileText,
  Home,
  Wrench,
  FolderKanban,
  Cpu,
  Mail,
  Settings,
  ShieldCheck,
  LogOut,
  ExternalLink,
  AlertTriangle,
  Menu,
  X,
  Film,
  Users,
  ShoppingBag,
  RefreshCw,
  CheckCircle2,
  UserCheck,
  PackageCheck,
  Bell,
  Activity,
  Search,
  Briefcase,
  Database,
  ShieldAlert,
  Megaphone,
  CheckSquare,
  UserCircle2,
  MessageSquare,
  UserCog,
  Lock,
  Tag,
  Calendar,
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../lib/supabaseClient';
import { useSite } from '../context/SiteContext';
import { NitroxLogo } from '../components/NitroxLogo';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { StudioLoginScreen } from './StudioLoginScreen';
import { AdminMfaChallengeScreen } from './AdminMfaManager';
import { lazyWithRetry } from '../utils/chunkRecovery';
import { AdminModuleShellSkeleton } from '../components/NitroxSkeletons';
import { useDelayedSkeleton } from '../hooks/useDelayedSkeleton';
import { isTableAvailableInLiveDb, markTableMissingInLiveDb } from '../utils/schemaAdapter';
const DashboardOverview = lazyWithRetry(
  () => import('./StudioSpecialViews').then((m) => ({ default: m.DashboardOverview })),
  'DashboardOverview'
);
const SiteSettingsEditor = lazyWithRetry(
  () => import('./StudioSpecialViews').then((m) => ({ default: m.SiteSettingsEditor })),
  'SiteSettingsEditor'
);
const OrbitSettingsEditor = lazyWithRetry(
  () => import('./StudioSpecialViews').then((m) => ({ default: m.OrbitSettingsEditor })),
  'OrbitSettingsEditor'
);
const HomePageSectionManager = lazyWithRetry(
  () => import('./StudioSpecialViews').then((m) => ({ default: m.HomePageSectionManager })),
  'HomePageSectionManager'
);
const ClientManagementView = lazyWithRetry(
  () => import('./StudioSpecialViews').then((m) => ({ default: m.ClientManagementView })),
  'ClientManagementView'
);
const NotificationsCenterView = lazyWithRetry(
  () => import('./StudioSpecialViews').then((m) => ({ default: m.NotificationsCenterView })),
  'NotificationsCenterView'
);
const ActivityLogsView = lazyWithRetry(
  () => import('./StudioSpecialViews').then((m) => ({ default: m.ActivityLogsView })),
  'ActivityLogsView'
);
const EnquiriesManager = lazyWithRetry(
  () => import('./StudioManagers').then((m) => ({ default: m.EnquiriesManager })),
  'EnquiriesManager'
);
const AssetLibraryManager = lazyWithRetry(
  () => import('./StudioManagers').then((m) => ({ default: m.AssetLibraryManager })),
  'AssetLibraryManager'
);
const GenericCrudManager = lazyWithRetry(
  () => import('./StudioManagers').then((m) => ({ default: m.GenericCrudManager })),
  'GenericCrudManager'
);
const WebsiteMediaManager = lazyWithRetry(
  () => import('./WebsiteMediaManager').then((m) => ({ default: m.WebsiteMediaManager })),
  'WebsiteMediaManager'
);
const AdminContactManager = lazyWithRetry(
  () => import('./AdminContactManager').then((m) => ({ default: m.AdminContactManager })),
  'AdminContactManager'
);
const AdminTechIconManager = lazyWithRetry(
  () => import('./AdminTechIconManager').then((m) => ({ default: m.AdminTechIconManager })),
  'AdminTechIconManager'
);
const AdminLanguageManager = lazyWithRetry(
  () => import('./AdminLanguageManager').then((m) => ({ default: m.AdminLanguageManager })),
  'AdminLanguageManager'
);
const AdminConstellationManager = lazyWithRetry(
  () =>
    import('./AdminConstellationManager').then((m) => ({
      default: m.AdminConstellationManager,
    })),
  'AdminConstellationManager'
);
const AdminTeamManager = lazyWithRetry(
  () => import('./AdminTeamManager').then((m) => ({ default: m.AdminTeamManager })),
  'AdminTeamManager'
);
const AdminOrdersManager = lazyWithRetry(
  () => import('./AdminOrdersManager').then((m) => ({ default: m.AdminOrdersManager })),
  'AdminOrdersManager'
);
const AdminCampaignsManager = lazyWithRetry(
  () => import('./AdminCampaignsManager').then((m) => ({ default: m.AdminCampaignsManager })),
  'AdminCampaignsManager'
);
const AdminAdsManager = lazyWithRetry(
  () => import('./AdminAdsManager').then((m) => ({ default: m.AdminAdsManager })),
  'AdminAdsManager'
);
const AdminAboutAgencyManager = lazyWithRetry(
  () =>
    import('./AdminAboutAgencyManager').then((m) => ({
      default: m.AdminAboutAgencyManager,
    })),
  'AdminAboutAgencyManager'
);
const AdminProjectsManager = lazyWithRetry(
  () => import('./AdminProjectsManager').then((m) => ({ default: m.AdminProjectsManager })),
  'AdminProjectsManager'
);
const AdminAnimationManager = lazyWithRetry(
  () => import('./AdminAgencyModules').then((m) => ({ default: m.AdminAnimationManager })),
  'AdminAnimationManager'
);
const AdminCtaManager = lazyWithRetry(
  () => import('./AdminAgencyModules').then((m) => ({ default: m.AdminCtaManager })),
  'AdminCtaManager'
);
const AdminFooterManager = lazyWithRetry(
  () => import('./AdminAgencyModules').then((m) => ({ default: m.AdminFooterManager })),
  'AdminFooterManager'
);
const AdminSeoManager = lazyWithRetry(
  () => import('./AdminAgencyModules').then((m) => ({ default: m.AdminSeoManager })),
  'AdminSeoManager'
);
const DepartmentDashboardView = lazyWithRetry(
  () =>
    import('./DepartmentWorkspaceViews').then((m) => ({
      default: m.DepartmentDashboardView,
    })),
  'DepartmentDashboardView'
);
const DepartmentAssignedProjectsView = lazyWithRetry(
  () =>
    import('./DepartmentWorkspaceViews').then((m) => ({
      default: m.DepartmentAssignedProjectsView,
    })),
  'DepartmentAssignedProjectsView'
);
const DepartmentTasksView = lazyWithRetry(
  () => import('./DepartmentWorkspaceViews').then((m) => ({ default: m.DepartmentTasksView })),
  'DepartmentTasksView'
);
const DepartmentAssignedOrdersView = lazyWithRetry(
  () =>
    import('./DepartmentWorkspaceViews').then((m) => ({
      default: m.DepartmentAssignedOrdersView,
    })),
  'DepartmentAssignedOrdersView'
);
const DepartmentProfileView = lazyWithRetry(
  () =>
    import('./DepartmentWorkspaceViews').then((m) => ({
      default: m.DepartmentProfileView,
    })),
  'DepartmentProfileView'
);
const SuperAdminAccountsManagerView = lazyWithRetry(
  () =>
    import('./SuperAdminGovernanceViews').then((m) => ({
      default: m.SuperAdminAccountsManagerView,
    })),
  'SuperAdminAccountsManagerView'
);
const SuperAdminRoleMatrixView = lazyWithRetry(
  () =>
    import('./SuperAdminGovernanceViews').then((m) => ({
      default: m.SuperAdminRoleMatrixView,
    })),
  'SuperAdminRoleMatrixView'
);
const SuperAdminDatabaseStorageView = lazyWithRetry(
  () =>
    import('./SuperAdminGovernanceViews').then((m) => ({
      default: m.SuperAdminDatabaseStorageView,
    })),
  'SuperAdminDatabaseStorageView'
);
const SuperAdminSecurityAuditView = lazyWithRetry(
  () =>
    import('./SuperAdminGovernanceViews').then((m) => ({
      default: m.SuperAdminSecurityAuditView,
    })),
  'SuperAdminSecurityAuditView'
);
const AdminWebsiteContentManager = lazyWithRetry(
  () =>
    import('./AdminWebsiteContentManager').then((m) => ({
      default: m.AdminWebsiteContentManager,
    })),
  'AdminWebsiteContentManager'
);
const AdminDataManagementView = lazyWithRetry(
  () =>
    import('./AdminDataManagementView').then((m) => ({
      default: m.AdminDataManagementView,
    })),
  'AdminDataManagementView'
);
import type { DataManagementTabId } from './AdminDataManagementView';

function StudioModuleSkeleton() {
  return <AdminModuleShellSkeleton />;
}
import { CRUD_MODULES } from './moduleConfigs';
import { logStudioActivity } from '../lib/cmsService';
import {
  canAdminRoleAccessModule,
  evaluateAdminRouteGuard,
  resolveAdminRoleInfo,
} from '../utils/agencyUpgrade';
import {
  verifyAndBindSupabaseAdminRole,
  getDefaultModuleForRole,
  verifyServerModulePermission,
  clearAdminRbacCache,
} from '../utils/adminRbac';
import { ADMIN_SESSION_IDLE_TIMEOUT_MS } from '../utils/securityHardening';
import type { StudioAdminRole } from '../types/database';

export type StudioModuleId =
  // Main Super Admin (21 exclusive modules)
  | 'overview'
  | 'home_manager'
  | 'website_content'
  | 'projects_manager'
  | 'services_manager'
  | 'team_manager'
  | 'orders_manager'
  | 'client_management'
  | 'contact_inquiries'
  | 'demo_media_library'
  | 'skills_manager'
  | 'deliverables_manager'
  | 'notifications_manager'
  | 'activity_logs'
  | 'careers_manager'
  | 'admin_accounts'
  | 'admin_permissions'
  | 'site_settings'
  | 'seo_legal'
  | 'database_storage'
  | 'security_audit'
  | 'campaigns_manager'
  | 'ads_manager'
  | 'bookings_manager'
  | 'data_management'
  // Department Admin scoped modules
  | 'dept_dashboard'
  | 'dept_media_manager'
  | 'dept_assigned_projects'
  | 'dept_marketing_tasks'
  | 'dept_security_tasks'
  | 'dept_assigned_orders'
  | 'dept_client_messages'
  | 'dept_assigned_deliverables'
  | 'dept_task_status'
  | 'dept_profile'
  // Legacy / internal Super Admin sub-module IDs mapped gracefully
  | 'navigation_manager'
  | 'quotations_manager'
  | 'testimonials_manager'
  | 'about_manager'
  | 'solutions_manager'
  | 'development_manager'
  | 'certificates_manager'
  | 'experience_manager'
  | 'achievements_manager'
  | 'faq_manager'
  | 'contact_social_manager'
  | 'media_library'
  | 'video_animations'
  | 'file_asset_manager'
  | 'animation_manager'
  | 'cta_manager'
  | 'footer_manager'
  | 'theme_appearance'
  | 'security_account';

interface SidebarNavItem {
  number: string;
  id: StudioModuleId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

/**
 * 1. MAIN SUPER ADMIN (Madhu) — Centralized 12-Module Navigation (01 A – 12 L)
 */
const SUPER_ADMIN_SIDEBAR_ITEMS: SidebarNavItem[] = [
  { number: '01', id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
  { number: '02', id: 'projects_manager', label: 'Project Management', icon: FolderKanban },
  { number: '03', id: 'services_manager', label: 'Service Management', icon: Wrench },
  { number: '04', id: 'team_manager', label: 'Team Management', icon: Users },
  { number: '05', id: 'demo_media_library', label: 'All Pictures & Videos Management', icon: Film },
  { number: '06', id: 'campaigns_manager', label: 'Discounts Management', icon: Tag },
  { number: '07', id: 'ads_manager', label: 'Ads Management', icon: Megaphone },
  { number: '08', id: 'orders_manager', label: 'Order Management', icon: ShoppingBag },
  { number: '09', id: 'bookings_manager', label: 'Booking Management', icon: Calendar },
  { number: '10', id: 'contact_inquiries', label: 'Contact & Enquiries', icon: Mail },
  { number: '11', id: 'client_management', label: 'Client Management', icon: UserCheck },
  { number: '12', id: 'data_management', label: 'Data Management', icon: Database },
];

/**
 * 2A. CREATIVE ADMIN (Jibon) — Scoped 10-Module Navigation (Projects, Services, Media, Orders, Messaging, Tasks)
 */
const CREATIVE_ADMIN_SIDEBAR_ITEMS: SidebarNavItem[] = [
  { number: '01', id: 'dept_dashboard', label: 'Creative Department Dashboard', icon: LayoutDashboard },
  { number: '02', id: 'projects_manager', label: 'Projects Management', icon: FolderKanban },
  { number: '03', id: 'services_manager', label: 'Services Management', icon: Wrench },
  { number: '04', id: 'dept_media_manager', label: 'Media & File Manager', icon: Film },
  { number: '05', id: 'dept_assigned_projects', label: 'Assigned Creative Projects', icon: FolderKanban },
  { number: '06', id: 'dept_assigned_orders', label: 'Assigned Client Orders', icon: ShoppingBag },
  { number: '07', id: 'dept_client_messages', label: 'Relevant Client Messages', icon: MessageSquare },
  { number: '08', id: 'dept_assigned_deliverables', label: 'Assigned Deliverables', icon: PackageCheck },
  { number: '09', id: 'dept_task_status', label: 'Task Status', icon: CheckSquare },
  { number: '10', id: 'dept_profile', label: 'Profile', icon: UserCircle2 },
];

/**
 * 2B. MARKETING ADMIN (Rocky) — Scoped 10-Module Navigation (Projects, Services, Media, Orders, Messaging, Tasks)
 */
const MARKETING_ADMIN_SIDEBAR_ITEMS: SidebarNavItem[] = [
  { number: '01', id: 'dept_dashboard', label: 'Marketing Dashboard', icon: LayoutDashboard },
  { number: '02', id: 'projects_manager', label: 'Projects Management', icon: FolderKanban },
  { number: '03', id: 'services_manager', label: 'Services Management', icon: Wrench },
  { number: '04', id: 'dept_media_manager', label: 'Media & File Manager', icon: Film },
  { number: '05', id: 'dept_marketing_tasks', label: 'Assigned Marketing Tasks', icon: Megaphone },
  { number: '06', id: 'dept_assigned_orders', label: 'Assigned Client Orders', icon: ShoppingBag },
  { number: '07', id: 'dept_client_messages', label: 'Relevant Client Messages', icon: MessageSquare },
  { number: '08', id: 'dept_assigned_deliverables', label: 'Assigned Deliverables', icon: PackageCheck },
  { number: '09', id: 'dept_task_status', label: 'Task Status', icon: CheckSquare },
  { number: '10', id: 'dept_profile', label: 'Profile', icon: UserCircle2 },
];

/**
 * 2C. PROJECT MANAGEMENT & CYBERSECURITY ADMIN (Bayazid) — Scoped 11-Module Navigation
 */
const PROJECT_ADMIN_SIDEBAR_ITEMS: SidebarNavItem[] = [
  { number: '01', id: 'dept_dashboard', label: 'Department Dashboard', icon: LayoutDashboard },
  { number: '02', id: 'projects_manager', label: 'Projects Management', icon: FolderKanban },
  { number: '03', id: 'services_manager', label: 'Services Management', icon: Wrench },
  { number: '04', id: 'dept_media_manager', label: 'Media & File Manager', icon: Film },
  { number: '05', id: 'dept_assigned_projects', label: 'Assigned Projects', icon: FolderKanban },
  { number: '06', id: 'dept_assigned_orders', label: 'Assigned Orders', icon: ShoppingBag },
  { number: '07', id: 'dept_client_messages', label: 'Relevant Client Messages', icon: MessageSquare },
  { number: '08', id: 'dept_security_tasks', label: 'Security Tasks', icon: ShieldAlert },
  { number: '09', id: 'dept_assigned_deliverables', label: 'Assigned Deliverables', icon: PackageCheck },
  { number: '10', id: 'dept_task_status', label: 'Task Status', icon: CheckSquare },
  { number: '11', id: 'dept_profile', label: 'Profile', icon: UserCircle2 },
];

function getSidebarItemsForRole(role: StudioAdminRole): SidebarNavItem[] {
  switch (role) {
    case 'super_admin':
      return SUPER_ADMIN_SIDEBAR_ITEMS;
    case 'creative_admin':
      return CREATIVE_ADMIN_SIDEBAR_ITEMS;
    case 'marketing_admin':
      return MARKETING_ADMIN_SIDEBAR_ITEMS;
    case 'project_admin':
      return PROJECT_ADMIN_SIDEBAR_ITEMS;
    default:
      return [];
  }
}

export function StudioPage({
  currentPath = '/admin',
  onNavigate,
}: {
  currentPath?: string;
  onNavigate: (path: string) => void;
}) {
  const {
    schemaStatus,
    skillCategories,
    refreshBundle,
    isRefreshing,
    lastRefreshedAt,
    dataError,
  } = useSite();
  const [sessionUser, setSessionUser] = useState<{
    id: string;
    email?: string;
  } | null>(null);
  const [userRole, setUserRole] = useState<StudioAdminRole | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const showAuthSkeleton = useDelayedSkeleton(authChecking, 120);
  const [mfaChallengeRequired, setMfaChallengeRequired] = useState(false);
  const [accessError, setAccessError] = useState<string | null>(null);
  const [routeGuardNotice, setRouteGuardNotice] = useState<string | null>(null);
  const [activeModule, setActiveModule] = useState<StudioModuleId>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [manualRefreshFeedback, setManualRefreshFeedback] = useState<{
    type: 'ok' | 'err';
    msg: string;
  } | null>(null);

  // Deduplication refs to prevent duplicate RBAC fetches and mid-session unmounts
  const verifiedUserIdRef = useRef<string | null>(null);
  const verifyingUserIdRef = useRef<string | null>(null);

  // Silent background refresh after CMS writes (prevents flashing global loader)
  const silentRefreshBundle = useCallback(async () => {
    await refreshBundle({ silent: true });
  }, [refreshBundle]);

  // Explicit Refresh Data control handler
  const handleManualRefreshData = useCallback(async () => {
    if (isRefreshing) return;
    setManualRefreshFeedback(null);
    try {
      await refreshBundle({ silent: true });
      setRefreshNonce((prev) => prev + 1);
      setManualRefreshFeedback({
        type: 'ok',
        msg: `All Admin & public data synced (${new Date().toLocaleTimeString()}).`,
      });
    } catch (err) {
      setManualRefreshFeedback({
        type: 'err',
        msg:
          err instanceof Error
            ? `Refresh failed: ${err.message}`
            : 'Unable to refresh data from Supabase.',
      });
    }
  }, [isRefreshing, refreshBundle]);

  // Sub-tab selectors for composite Super Admin modules
  const [dataManagementTab, setDataManagementTab] =
    useState<DataManagementTabId>('website_content');
  const [contentTab, setContentTab] = useState<
    | 'copy_cms'
    | 'about_agency_cms'
    | 'pages'
    | 'page_sections'
    | 'departments'
    | 'agency_solutions'
    | 'development'
    | 'testimonials'
    | 'faqs'
    | 'cta'
  >('copy_cms');
  const [homeTab, setHomeTab] = useState<'sections_14' | 'hero_brand'>('sections_14');
  const [navTab, setNavTab] = useState<'nav_items' | 'footer'>('nav_items');
  const [servicesTab, setServicesTab] = useState<'services' | 'service_categories'>('services');
  const [demoMediaTab, setDemoMediaTab] = useState<
    'demo_projects' | 'media_bucket' | 'videos' | 'releases'
  >('demo_projects');
  const [skillsTab, setSkillsTab] = useState<
    'tech_icons' | 'skill_categories' | 'orbit_settings' | 'constellation_nodes' | 'credentials'
  >('tech_icons');
  const [contactTab, setContactTab] = useState<'messages' | 'channels'>('messages');
  const [settingsTab, setSettingsTab] = useState<
    'general' | 'languages' | 'navigation_footer' | 'theme_motion' | 'animations' | 'seo_legal'
  >('general');

  useEffect(() => {
    let isMounted = true;

    if (!isSupabaseConfigured || !supabase) {
      setAuthChecking(false);
      return;
    }

    const safetyTimer = window.setTimeout(() => {
      if (isMounted) {
        setAuthChecking(false);
      }
    }, 8000);

    const verifyUserRole = async (
      user: { id: string; email?: string },
      showLoader: boolean
    ) => {
      if (!supabase || !isMounted) return;
      if (verifyingUserIdRef.current === user.id) return;
      verifyingUserIdRef.current = user.id;

      if (showLoader) {
        setAuthChecking(true);
      }

      try {
        const resolution = await verifyAndBindSupabaseAdminRole(supabase, user);

        if (!isMounted) return;

        if (!resolution.authorized || !resolution.role) {
          verifiedUserIdRef.current = null;
          await supabase.auth.signOut().catch(() => {});
          if (!isMounted) return;
          setSessionUser(null);
          setUserRole(null);
          setAccessError(
            resolution.denialReason ||
              'Access denied: Your account is not registered as an active NITROX Admin role in public.agency_admin_roles. Self-registration as admin is prohibited.'
          );
          return;
        }

        let requiresAal2 = false;
        try {
          const { data: aalData } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
          if (
            aalData &&
            aalData.nextLevel === 'aal2' &&
            aalData.currentLevel !== 'aal2'
          ) {
            requiresAal2 = true;
          }
        } catch {
          // Non-fatal if MFA check is unavailable
        }

        if (!isMounted) return;
        verifiedUserIdRef.current = user.id;
        setSessionUser(user);
        setUserRole(resolution.role);
        setMfaChallengeRequired(requiresAal2);
        setActiveModule(getDefaultModuleForRole(resolution.role) as StudioModuleId);
        setAccessError(null);
      } catch (err) {
        if (!isMounted) return;
        verifiedUserIdRef.current = null;
        setSessionUser(null);
        setUserRole(null);
        setAccessError(
          err instanceof Error
            ? `Admin session verification error: ${err.message}`
            : 'Unable to verify your admin session. Please sign in again.'
        );
      } finally {
        verifyingUserIdRef.current = null;
        if (isMounted) {
          window.clearTimeout(safetyTimer);
          setAuthChecking(false);
        }
      }
    };

    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!isMounted) return;
        if (error) {
          setAccessError(`Session check failed: ${error.message}`);
          setSessionUser(null);
          setUserRole(null);
          setAuthChecking(false);
          return;
        }
        if (data.session?.user) {
          void verifyUserRole(data.session.user, true);
        } else {
          setSessionUser(null);
          setUserRole(null);
          setAuthChecking(false);
        }
      })
      .catch((err) => {
        if (!isMounted) return;
        setAccessError(
          err instanceof Error ? err.message : 'Unable to reach Supabase authentication.'
        );
        setAuthChecking(false);
      });

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!isMounted) return;
      if (event === 'SIGNED_OUT' || !session?.user) {
        verifiedUserIdRef.current = null;
        setSessionUser(null);
        setUserRole(null);
        setAuthChecking(false);
        return;
      }

      if (event === 'TOKEN_REFRESHED' && verifiedUserIdRef.current === session.user.id) {
        return;
      }

      if (verifiedUserIdRef.current !== session.user.id) {
        void verifyUserRole(session.user, true);
      }
    });

    return () => {
      isMounted = false;
      window.clearTimeout(safetyTimer);
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (authChecking || !sessionUser || !userRole) return;
    const search = typeof window !== 'undefined' ? window.location.search : '';
    const fullPath = `${currentPath}${search}`;
    const guard = evaluateAdminRouteGuard({
      currentPath: fullPath,
      verifiedRole: userRole,
      serverVerified: true,
    });
    if (!guard.allowed && guard.blockedCrossRole && guard.reason) {
      setRouteGuardNotice(guard.reason);
      setActiveModule(getDefaultModuleForRole(userRole) as StudioModuleId);
      void logStudioActivity('unauthorized_access_blocked', 'admin_route', fullPath, {
        role: userRole,
        denied_module: guard.deniedModule ?? null,
      });
    } else if (
      guard.allowed &&
      guard.requestedModule &&
      canAdminRoleAccessModule(userRole, guard.requestedModule)
    ) {
      setActiveModule(guard.requestedModule as StudioModuleId);
    }
    if (guard.redirectTo && guard.redirectTo !== currentPath) {
      onNavigate(guard.redirectTo);
    }
  }, [authChecking, sessionUser, userRole, currentPath, onNavigate]);

  useEffect(() => {
    if (userRole && !canAdminRoleAccessModule(userRole, activeModule)) {
      setActiveModule(getDefaultModuleForRole(userRole) as StudioModuleId);
    }
  }, [userRole, activeModule]);

  // Automatic idle session expiration (30 minutes of inactivity)
  useEffect(() => {
    if (!sessionUser || !userRole) return;
    let idleTimer: number | null = null;

    const resetIdleTimer = () => {
      if (idleTimer !== null) window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(async () => {
        verifiedUserIdRef.current = null;
        clearAdminRbacCache();
        if (supabase) {
          if (isTableAvailableInLiveDb('admin_auth_events')) {
            try {
              const { error: evErr } = await supabase.from('admin_auth_events').insert({
                event_type: 'session_idle_expired',
                attempted_email: sessionUser.email || null,
                user_id: sessionUser.id,
                details: { role: userRole },
              });
              if (evErr && (evErr.code === '42P01' || evErr.code === 'PGRST205')) {
                markTableMissingInLiveDb('admin_auth_events');
              }
            } catch {
              // non-fatal
            }
          }
          await supabase.auth.signOut().catch(() => {});
        }
        setSessionUser(null);
        setUserRole(null);
        setAccessError('Your Admin session expired after 30 minutes of inactivity. Please sign in again.');
      }, ADMIN_SESSION_IDLE_TIMEOUT_MS);
    };

    const activityEvents: Array<keyof WindowEventMap> = [
      'pointerdown',
      'keydown',
      'scroll',
      'touchstart',
    ];
    resetIdleTimer();
    activityEvents.forEach((ev) => window.addEventListener(ev, resetIdleTimer, { passive: true }));

    return () => {
      if (idleTimer !== null) window.clearTimeout(idleTimer);
      activityEvents.forEach((ev) => window.removeEventListener(ev, resetIdleTimer));
    };
  }, [sessionUser, userRole]);

  const handleSignOut = async () => {
    verifiedUserIdRef.current = null;
    clearAdminRbacCache();
    if (supabase) {
      await supabase.auth.signOut().catch(() => {});
    }
    setSessionUser(null);
    setUserRole(null);
    setRouteGuardNotice(null);
    onNavigate(currentPath.startsWith('/studio') ? '/studio' : '/admin');
  };

  if (authChecking) {
    return showAuthSkeleton ? (
      <AdminModuleShellSkeleton fullScreen testId="nitrox-skeleton-admin-auth" />
    ) : (
      <div className="min-h-screen bg-[#050814]" />
    );
  }

  const roleInfo = userRole ? resolveAdminRoleInfo(userRole) : null;

  if (!sessionUser || !userRole || !roleInfo) {
    return (
      <StudioLoginScreen onNavigate={onNavigate} accessError={accessError} />
    );
  }

  if (mfaChallengeRequired) {
    return (
      <AdminMfaChallengeScreen
        email={sessionUser.email}
        userId={sessionUser.id}
        onVerified={() => setMfaChallengeRequired(false)}
        onSignOut={handleSignOut}
      />
    );
  }

  const permittedSidebarItems = getSidebarItemsForRole(userRole).filter((item) =>
    canAdminRoleAccessModule(userRole, item.id)
  );

  const selectModule = (id: StudioModuleId) => {
    // Map legacy shortcut IDs strictly for Main Super Admin
    let targetId: StudioModuleId = id;
    if (userRole === 'super_admin') {
      if (
        id === 'media_library' ||
        id === 'video_animations' ||
        id === 'file_asset_manager' ||
        (id as string) === 'website_media_manager'
      ) {
        targetId = 'demo_media_library';
        if (id === 'media_library') setDemoMediaTab('media_bucket');
        if (id === 'video_animations') setDemoMediaTab('videos');
        if (id === 'file_asset_manager') setDemoMediaTab('releases');
      } else if (id === 'security_account') {
        targetId = 'security_audit';
      } else if (id === 'contact_social_manager') {
        targetId = 'contact_inquiries';
        setContactTab('channels');
      } else if (id === 'navigation_manager' || id === 'footer_manager') {
        targetId = 'site_settings';
        setSettingsTab('navigation_footer');
        setNavTab(id === 'footer_manager' ? 'footer' : 'nav_items');
      } else if (id === 'testimonials_manager') {
        targetId = 'website_content';
        setContentTab('testimonials');
      } else if (id === 'quotations_manager') {
        targetId = 'orders_manager';
      } else if (id === 'animation_manager' || id === 'theme_appearance') {
        targetId = 'site_settings';
        if (id === 'animation_manager') setSettingsTab('animations');
        if (id === 'theme_appearance') setSettingsTab('theme_motion');
      } else if (
        id === 'about_manager' ||
        id === 'solutions_manager' ||
        id === 'development_manager' ||
        id === 'faq_manager' ||
        id === 'cta_manager'
      ) {
        targetId = 'website_content';
        if (id === 'about_manager') setContentTab('departments');
        if (id === 'solutions_manager') setContentTab('agency_solutions');
        if (id === 'development_manager') setContentTab('development');
        if (id === 'faq_manager') setContentTab('faqs');
        if (id === 'cta_manager') setContentTab('cta');
      }
    }

    if (!canAdminRoleAccessModule(userRole, targetId)) {
      const denialMsg = `Access Denied: ${roleInfo.label} (${userRole}) cannot access restricted module "${targetId}".`;
      setRouteGuardNotice(denialMsg);
      void logStudioActivity('unauthorized_access_blocked', 'admin_module', targetId, {
        role: userRole,
        attempted_module: targetId,
      });
      return;
    }

    setActiveModule(targetId);
    setMobileMenuOpen(false);

    // Server-side RPC validation (defense in depth against client tampering)
    if (isSupabaseConfigured && supabase) {
      void verifyServerModulePermission(supabase, userRole, targetId).then((res) => {
        if (!res.allowed) {
          setRouteGuardNotice(
            `Server RBAC (${res.source}) denied access to module "${targetId}" for role ${userRole}.`
          );
          setActiveModule(getDefaultModuleForRole(userRole) as StudioModuleId);
          void logStudioActivity('unauthorized_access_blocked', 'admin_module_rpc', targetId, {
            role: userRole,
            attempted_module: targetId,
          });
        }
      });
    }
  };

  const activeNavMeta =
    permittedSidebarItems.find((i) => i.id === activeModule) ||
    permittedSidebarItems[0] || {
      number: '01',
      id: getDefaultModuleForRole(userRole) as StudioModuleId,
      label: roleInfo.title,
      icon: LayoutDashboard,
    };

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#111111] flex flex-col lg:flex-row">
      {/* Mobile Header */}
      <div className="lg:hidden bg-[#111111] text-[#FFFFFF] border-b border-[#27272A] px-4 py-3 flex items-center justify-between sticky top-0 z-40">
        <div className="flex items-center gap-2.5">
          <NitroxLogo compact size="sm" />
          <span className="text-xs font-mono font-bold tracking-wider text-white">
            ADMIN PANEL
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen((p) => !p)}
          aria-label={mobileMenuOpen ? 'Close Admin Menu' : 'Open Admin Menu'}
          className="p-2 rounded-lg bg-white/10 text-white border border-white/15"
        >
          {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Clean Minimal White (#FFFFFF) & Black (#111111) SaaS Sidebar */}
      <aside
        className={`${
          mobileMenuOpen ? 'flex' : 'hidden lg:flex'
        } w-full lg:w-72 bg-[#FFFFFF] text-[#111111] border-r border-[#E5E7EB] flex-col shrink-0 lg:sticky lg:top-0 lg:h-screen`}
      >
        <div className="p-5 border-b border-[#E5E7EB] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#111111] text-[#FFFFFF] flex items-center justify-center font-display font-black text-sm">
              N
            </div>
            <div>
              <p className="font-display text-xs font-extrabold tracking-wide text-[#111111]">
                NITROX ADMIN
              </p>
              <p className="text-[10px] text-[#4B5563] font-mono">
                {roleInfo.label}
              </p>
            </div>
          </div>
          <span className="px-2 py-0.5 text-[10px] font-mono uppercase tracking-widest bg-[#111111] text-[#FFFFFF] rounded font-bold">
            {userRole === 'super_admin' ? 'SUPER' : 'DEPT'}
          </span>
        </div>

        <nav
          aria-label="Admin Panel Sidebar Navigation"
          className="flex-1 overflow-y-auto p-3 space-y-1"
        >
          {permittedSidebarItems.map((item) => {
            const Icon = item.icon;
            const active = activeModule === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectModule(item.id)}
                className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                  active
                    ? 'bg-[#111111] text-[#FFFFFF] shadow-xs'
                    : 'text-[#374151] hover:text-[#111111] hover:bg-[#F5F5F5]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      active ? 'text-[#B7FF00]' : 'text-[#6B7280]'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </div>
                <span
                  className={`text-[10px] font-mono ${
                    active ? 'text-[#B7FF00] font-bold' : 'text-[#9CA3AF]'
                  }`}
                >
                  {item.number}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Authenticated Admin Footer */}
        <div className="p-4 border-t border-[#E5E7EB] space-y-2.5 bg-[#FAFAFA]">
          <div className="px-2 py-1 space-y-0.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#111111] truncate">
                {roleInfo.memberName}
              </span>
              <span className="px-1.5 py-0.5 text-[9px] font-mono font-bold uppercase bg-[#111111] text-[#FFFFFF] rounded shrink-0">
                {userRole}
              </span>
            </div>
            <p className="text-[11px] text-[#6B7280] truncate">
              {roleInfo.department}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="px-3 py-2 text-xs font-semibold bg-[#FFFFFF] hover:bg-[#F3F4F6] text-[#111111] border border-[#E5E7EB] rounded-lg flex items-center justify-center gap-1.5 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Live Website
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="px-3 py-2 text-xs font-semibold bg-[#111111] hover:bg-[#DC2626] text-[#FFFFFF] rounded-lg flex items-center justify-center gap-1.5 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </aside>

      {/* Main White (#FFFFFF) SaaS Content Area */}
      <main className="flex-1 overflow-y-auto bg-[#FFFFFF] text-[#111111]">
        {/* Clean Top Utility Header */}
        <header className="sticky top-0 z-30 bg-[#FFFFFF]/95 backdrop-blur border-b border-[#E5E7EB] px-6 lg:px-10 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded bg-[#164BFF] text-[10px] font-mono font-bold text-[#FFFFFF]">
                {activeNavMeta.number}
              </span>
              <h1 className="font-display text-lg sm:text-xl font-bold text-[#050505]">
                {activeNavMeta.label}
              </h1>
            </div>
            <p className="text-xs text-[#6B7280] mt-0.5">
              Signed in as <strong className="text-[#050505]">{roleInfo.memberName}</strong> ({roleInfo.label}) ·{' '}
              <span>
                Last Synced:{' '}
                {lastRefreshedAt
                  ? new Date(lastRefreshedAt).toLocaleTimeString()
                  : 'Just now'}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="admin-refresh-data-btn"
              disabled={isRefreshing}
              onClick={() => void handleManualRefreshData()}
              className="px-3.5 py-2 rounded-xl bg-[#F2F3F5] hover:bg-[#E5E7EB] text-[#050505] border border-[#050505]/10 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
              title="Refresh all Admin Panel and public website data from Supabase"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-[#164BFF] ${isRefreshing ? 'animate-spin' : ''}`}
              />
              <span>{isRefreshing ? 'Syncing...' : 'Refresh Data'}</span>
            </button>
            {userRole === 'super_admin' ? (
              <>
                <button
                  type="button"
                  onClick={() => selectModule('home_manager')}
                  className="px-3.5 py-2 rounded-xl bg-[#F2F3F5] hover:bg-[#E5E7EB] text-[#050505] border border-[#050505]/10 text-xs font-semibold transition-colors"
                >
                  Homepage Management
                </button>
                <button
                  type="button"
                  onClick={() => selectModule('orders_manager')}
                  className="px-3.5 py-2 rounded-xl bg-[#164BFF] hover:bg-[#0E35C4] text-[#FFFFFF] text-xs font-semibold transition-colors shadow-xs"
                >
                  Orders &amp; Bookings
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => selectModule('dept_assigned_orders')}
                  className="px-3.5 py-2 rounded-xl bg-[#164BFF] hover:bg-[#0E35C4] text-[#FFFFFF] text-xs font-semibold transition-colors shadow-xs"
                >
                  Assigned Orders
                </button>
                <button
                  type="button"
                  onClick={() => selectModule('dept_task_status')}
                  className="px-3.5 py-2 rounded-xl bg-[#F2F3F5] hover:bg-[#E5E7EB] text-[#050505] border border-[#050505]/10 text-xs font-semibold transition-colors"
                >
                  Task Status
                </button>
              </>
            )}
          </div>
        </header>

        <div className="p-6 lg:p-10 space-y-6 max-w-7xl mx-auto">
          {routeGuardNotice && (
            <div
              role="alert"
              className="p-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA] flex items-center justify-between gap-3 text-xs text-[#DC2626]"
            >
              <span>{routeGuardNotice}</span>
              <button
                type="button"
                onClick={() => setRouteGuardNotice(null)}
                className="font-semibold underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {dataError && (
            <div className="p-3.5 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#B45309] flex items-center justify-between">
              <span>Sync Notice: {dataError}</span>
              <button
                type="button"
                onClick={() => void handleManualRefreshData()}
                className="px-2.5 py-1 rounded-lg bg-[#FEF3C7] font-semibold"
              >
                Retry Sync
              </button>
            </div>
          )}

          {manualRefreshFeedback && (
            <div
              className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-3 ${
                manualRefreshFeedback.type === 'ok'
                  ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857]'
                  : 'bg-[#FEF2F2] border-[#FECACA] text-[#DC2626]'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 font-medium">
                <CheckCircle2 className="w-4 h-4" />
                {manualRefreshFeedback.msg}
              </span>
              <button
                type="button"
                onClick={() => setManualRefreshFeedback(null)}
                className="text-[11px] font-semibold underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {schemaStatus.missingTables && userRole === 'super_admin' && (
            <div className="p-4 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-[#D97706] shrink-0 mt-0.5" />
              <div className="text-xs text-[#92400E] space-y-1">
                <p className="font-bold">
                  Supabase Schema &amp; Strict RBAC Migration Notice
                </p>
                <p>
                  Run{' '}
                  <code className="font-mono font-bold">
                    /supabase/migrations/014_complete_core_schema_careers_media.sql
                  </code>
                  ,{' '}
                  <code className="font-mono font-bold">
                    015_complete_rls_security_policies.sql
                  </code>
                  ,{' '}
                  <code className="font-mono font-bold">
                    016_complete_storage_buckets_and_rules.sql
                  </code>
                  ,{' '}
                  <code className="font-mono font-bold">
                    017_final_strict_rbac_and_department_isolation.sql
                  </code>
                  , and{' '}
                  <code className="font-mono font-bold">
                    018_department_admin_projects_services_media_orders_rbac.sql
                  </code>
                  , and{' '}
                  <code className="font-mono font-bold">
                    019_complete_website_media_cms.sql
                  </code>{' '}
                  in your Supabase SQL Editor to provision all tables, Website Media CMS, department permissions, storage rules, and PostgreSQL RLS policies.
                </p>
              </div>
            </div>
          )}

          <ErrorBoundary
            key={`${activeModule}-${refreshNonce}`}
            compact
            title="Admin Module Recovery"
            onReset={() => setActiveModule(getDefaultModuleForRole(userRole) as StudioModuleId)}
          >
            <Suspense fallback={<StudioModuleSkeleton />}>
            {/* Render-time hard RBAC gate */}
            {!canAdminRoleAccessModule(userRole, activeModule) && (
              <div
                role="alert"
                className="p-6 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] space-y-3"
              >
                <div className="flex items-center gap-2 font-bold text-sm">
                  <Lock className="w-4 h-4" />
                  <span>Access Denied — Restricted Module</span>
                </div>
                <p className="text-xs leading-relaxed">
                  Your account ({roleInfo.label}) is restricted to your department workspace and cannot access global website management, settings, or administrative governance modules.
                </p>
                <button
                  type="button"
                  onClick={() =>
                    setActiveModule(getDefaultModuleForRole(userRole) as StudioModuleId)
                  }
                  className="px-4 py-2 rounded-xl bg-[#111111] text-white text-xs font-semibold"
                >
                  Return to {roleInfo.title}
                </button>
              </div>
            )}

            {/* ============================================================== */}
            {/* DEPARTMENT ADMIN SCOPED WORKSPACE VIEWS (Jibon, Rocky, Bayazid) */}
            {/* ============================================================== */}
            {activeModule === 'dept_dashboard' &&
              canAdminRoleAccessModule(userRole, 'dept_dashboard') && (
                <DepartmentDashboardView
                  role={userRole}
                  onSelectModule={(m) => selectModule(m as StudioModuleId)}
                />
              )}

            {activeModule === 'dept_assigned_projects' &&
              canAdminRoleAccessModule(userRole, 'dept_assigned_projects') && (
                <DepartmentAssignedProjectsView
                  role={userRole}
                  onSelectModule={(m) => selectModule(m as StudioModuleId)}
                />
              )}

            {activeModule === 'dept_marketing_tasks' &&
              canAdminRoleAccessModule(userRole, 'dept_marketing_tasks') && (
                <DepartmentTasksView role={userRole} mode="marketing" />
              )}

            {activeModule === 'dept_security_tasks' &&
              canAdminRoleAccessModule(userRole, 'dept_security_tasks') && (
                <DepartmentTasksView role={userRole} mode="security" />
              )}

            {activeModule === 'dept_assigned_orders' &&
              canAdminRoleAccessModule(userRole, 'dept_assigned_orders') && (
                <DepartmentAssignedOrdersView role={userRole} mode="orders" />
              )}

            {activeModule === 'dept_client_messages' &&
              canAdminRoleAccessModule(userRole, 'dept_client_messages') && (
                <DepartmentAssignedOrdersView role={userRole} mode="messages" />
              )}

            {activeModule === 'dept_assigned_deliverables' &&
              canAdminRoleAccessModule(userRole, 'dept_assigned_deliverables') && (
                <DepartmentAssignedOrdersView role={userRole} mode="deliverables" />
              )}

            {activeModule === 'dept_task_status' &&
              canAdminRoleAccessModule(userRole, 'dept_task_status') && (
                <DepartmentTasksView role={userRole} mode="task_status" />
              )}

            {activeModule === 'dept_media_manager' &&
              canAdminRoleAccessModule(userRole, 'dept_media_manager') && (
                <AssetLibraryManager userRole={userRole} />
              )}

            {activeModule === 'dept_profile' &&
              canAdminRoleAccessModule(userRole, 'dept_profile') && (
                <DepartmentProfileView
                  role={userRole}
                  sessionEmail={sessionUser.email}
                />
              )}

            {/* ============================================================== */}
            {/* MAIN SUPER ADMIN EXCLUSIVE MODULES (Madhu — super_admin ONLY)   */}
            {/* ============================================================== */}
            {/* 01. Dashboard */}
            {userRole === 'super_admin' && activeModule === 'overview' && (
              <DashboardOverview
                onSelectModule={(m) => selectModule(m as StudioModuleId)}
              />
            )}

            {/* 22. Discounts & Campaigns Management */}
            {userRole === 'super_admin' && activeModule === 'campaigns_manager' && (
              <AdminCampaignsManager onChanged={silentRefreshBundle} />
            )}

            {/* 23. Ads & Promotions CMS Management */}
            {userRole === 'super_admin' && activeModule === 'ads_manager' && (
              <AdminAdsManager onChanged={silentRefreshBundle} />
            )}

            {/* 03. About & Content Management */}
            {userRole === 'super_admin' && activeModule === 'website_content' && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center gap-2 border-b border-[#E5E7EB] pb-3">
                  {(
                    [
                      { id: 'copy_cms', label: 'Website Copy & Official Content CMS' },
                      { id: 'about_agency_cms', label: 'About Agency CMS' },
                      { id: 'pages', label: 'Website Pages' },
                      { id: 'page_sections', label: 'Page Sections' },
                      { id: 'departments', label: 'Agency Divisions Table' },
                      { id: 'agency_solutions', label: 'Business Solutions' },
                      { id: 'development', label: 'Development Capabilities' },
                      { id: 'testimonials', label: 'Client Reviews & Testimonials' },
                      { id: 'faqs', label: 'FAQ Questions' },
                      { id: 'cta', label: 'CTA Banners' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setContentTab(tab.id)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
                        contentTab === tab.id
                          ? 'bg-[#111111] text-[#FFFFFF]'
                          : 'bg-[#F5F5F5] text-[#4B5563] hover:text-[#111111] border border-[#E5E7EB]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {contentTab === 'copy_cms' && (
                  <AdminWebsiteContentManager onChanged={silentRefreshBundle} />
                )}
                {contentTab === 'about_agency_cms' && (
                  <AdminAboutAgencyManager onChanged={silentRefreshBundle} />
                )}
                {contentTab === 'pages' && (
                  <GenericCrudManager
                    key="pages"
                    config={CRUD_MODULES.pages}
                    onChanged={silentRefreshBundle}
                  />
                )}
                {contentTab === 'page_sections' && (
                  <GenericCrudManager
                    key="page_sections"
                    config={CRUD_MODULES.page_sections}
                    onChanged={silentRefreshBundle}
                  />
                )}
                {contentTab === 'departments' && (
                  <GenericCrudManager
                    key="departments"
                    config={CRUD_MODULES.departments}
                    onChanged={silentRefreshBundle}
                  />
                )}
                {contentTab === 'agency_solutions' && (
                  <GenericCrudManager
                    key="agency_solutions"
                    config={CRUD_MODULES.agency_solutions}
                    onChanged={silentRefreshBundle}
                  />
                )}
                {contentTab === 'development' && (
                  <GenericCrudManager
                    key="development_sections"
                    config={CRUD_MODULES.development_sections}
                    onChanged={silentRefreshBundle}
                  />
                )}
                {contentTab === 'testimonials' && (
                  <GenericCrudManager
                    key="testimonials"
                    config={CRUD_MODULES.testimonials}
                    onChanged={silentRefreshBundle}
                  />
                )}
                {contentTab === 'faqs' && (
                  <GenericCrudManager
                    key="faqs"
                    config={CRUD_MODULES.faqs}
                    onChanged={silentRefreshBundle}
                  />
                )}
                {contentTab === 'cta' && (
                  <AdminCtaManager onSaved={silentRefreshBundle} />
                )}
              </div>
            )}

            {/* 02. Homepage Management (7 Sections Reorder, Show/Hide, Edit + Hero Settings) */}
            {userRole === 'super_admin' && activeModule === 'home_manager' && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center gap-2 border-b border-[#E5E7EB] pb-3">
                  <button
                    type="button"
                    onClick={() => setHomeTab('sections_14')}
                    className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
                      homeTab === 'sections_14'
                        ? 'bg-[#111111] text-[#FFFFFF]'
                        : 'bg-[#F5F5F5] text-[#4B5563] hover:text-[#111111] border border-[#E5E7EB]'
                    }`}
                  >
                    7 Home Page Sections (Reorder, Show/Hide &amp; Headlines)
                  </button>
                  <button
                    type="button"
                    onClick={() => setHomeTab('hero_brand')}
                    className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
                      homeTab === 'hero_brand'
                        ? 'bg-[#111111] text-[#FFFFFF]'
                        : 'bg-[#F5F5F5] text-[#4B5563] hover:text-[#111111] border border-[#E5E7EB]'
                    }`}
                  >
                    Hero Content, Video &amp; Working Process Steps
                  </button>
                </div>

                {homeTab === 'sections_14' ? (
                  <HomePageSectionManager onSaved={silentRefreshBundle} />
                ) : (
                  <SiteSettingsEditor
                    onSaved={silentRefreshBundle}
                    initialTab="brand_hero"
                  />
                )}
              </div>
            )}

            {/* Navigation Manager (Legacy shortcut — Super Admin only) */}
            {userRole === 'super_admin' && activeModule === 'navigation_manager' && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center gap-2 border-b border-[#E5E7EB] pb-3">
                  <button
                    type="button"
                    onClick={() => setNavTab('nav_items')}
                    className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
                      navTab === 'nav_items'
                        ? 'bg-[#111111] text-[#FFFFFF]'
                        : 'bg-[#F5F5F5] text-[#4B5563] hover:text-[#111111] border border-[#E5E7EB]'
                    }`}
                  >
                    Header Navigation Links
                  </button>
                  <button
                    type="button"
                    onClick={() => setNavTab('footer')}
                    className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
                      navTab === 'footer'
                        ? 'bg-[#111111] text-[#FFFFFF]'
                        : 'bg-[#F5F5F5] text-[#4B5563] hover:text-[#111111] border border-[#E5E7EB]'
                    }`}
                  >
                    Footer Links &amp; Copyright
                  </button>
                </div>

                {navTab === 'nav_items' ? (
                  <GenericCrudManager
                    config={CRUD_MODULES.navigation}
                    onChanged={silentRefreshBundle}
                  />
                ) : (
                  <AdminFooterManager onSaved={silentRefreshBundle} />
                )}
              </div>
            )}

            {/* 05. Services Management (Authorized for Main Super Admin + All 3 Department Admins) */}
            {activeModule === 'services_manager' &&
              canAdminRoleAccessModule(userRole, 'services_manager') && (
                <div className="space-y-6">
                  <div className="flex items-center gap-2 border-b border-[#E5E7EB] pb-3">
                    <button
                      type="button"
                      onClick={() => setServicesTab('services')}
                      className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
                        servicesTab === 'services'
                          ? 'bg-[#111111] text-[#FFFFFF]'
                          : 'bg-[#F5F5F5] text-[#4B5563] hover:text-[#111111] border border-[#E5E7EB]'
                      }`}
                    >
                      Services Catalog (All Agency Services)
                    </button>
                    <button
                      type="button"
                      onClick={() => setServicesTab('service_categories')}
                      className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
                        servicesTab === 'service_categories'
                          ? 'bg-[#111111] text-[#FFFFFF]'
                          : 'bg-[#F5F5F5] text-[#4B5563] hover:text-[#111111] border border-[#E5E7EB]'
                      }`}
                    >
                      Service Categories
                    </button>
                  </div>
                  <GenericCrudManager
                    key={servicesTab}
                    config={CRUD_MODULES[servicesTab]}
                    onChanged={silentRefreshBundle}
                  />
                </div>
              )}

            {/* 04. Projects Management (Authorized for Main Super Admin + All 3 Department Admins) */}
            {activeModule === 'projects_manager' &&
              canAdminRoleAccessModule(userRole, 'projects_manager') && (
                <AdminProjectsManager onChanged={silentRefreshBundle} />
              )}

            {/* 10. Website Media Manager (Complete Website Media CMS) */}
            {userRole === 'super_admin' && activeModule === 'demo_media_library' && (
              <WebsiteMediaManager
                onChanged={silentRefreshBundle}
                defaultTab={
                  demoMediaTab === 'media_bucket'
                    ? 'global_library'
                    : demoMediaTab === 'videos'
                    ? 'videos'
                    : demoMediaTab === 'releases'
                    ? 'releases'
                    : demoMediaTab === 'demo_projects'
                    ? 'demo_projects'
                    : 'section_media'
                }
              />
            )}

            {/* 06. Teams Management (+ Certificates & Credentials shortcut) */}
            {userRole === 'super_admin' &&
              (activeModule === 'team_manager' ||
                activeModule === 'certificates_manager') && (
                <AdminTeamManager
                  onChanged={silentRefreshBundle}
                  userRole={userRole}
                  initialSubTab={
                    activeModule === 'certificates_manager'
                      ? 'certificates'
                      : 'roster'
                  }
                />
              )}

            {/* 11. Tools & Skills Management */}
            {userRole === 'super_admin' && activeModule === 'skills_manager' && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center gap-2 border-b border-[#E5E7EB] pb-3">
                  <button
                    type="button"
                    onClick={() => setSkillsTab('tech_icons')}
                    className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
                      skillsTab === 'tech_icons'
                        ? 'bg-[#111111] text-[#FFFFFF]'
                        : 'bg-[#F5F5F5] text-[#4B5563] hover:text-[#111111] border border-[#E5E7EB]'
                    }`}
                  >
                    Tools &amp; Technology Icons ({skillCategories.length || 15} Categories)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSkillsTab('skill_categories')}
                    className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
                      skillsTab === 'skill_categories'
                        ? 'bg-[#111111] text-[#FFFFFF]'
                        : 'bg-[#F5F5F5] text-[#4B5563] hover:text-[#111111] border border-[#E5E7EB]'
                    }`}
                  >
                    Skill Categories &amp; Expertise
                  </button>
                  <button
                    type="button"
                    onClick={() => setSkillsTab('orbit_settings')}
                    className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
                      skillsTab === 'orbit_settings'
                        ? 'bg-[#111111] text-[#FFFFFF]'
                        : 'bg-[#F5F5F5] text-[#4B5563] hover:text-[#111111] border border-[#E5E7EB]'
                    }`}
                  >
                    3D Technology Orbit Settings
                  </button>
                  <button
                    type="button"
                    onClick={() => setSkillsTab('constellation_nodes')}
                    className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
                      skillsTab === 'constellation_nodes'
                        ? 'bg-[#111111] text-[#FFFFFF]'
                        : 'bg-[#F5F5F5] text-[#4B5563] hover:text-[#111111] border border-[#E5E7EB]'
                    }`}
                  >
                    Interactive Tech Constellation Nodes
                  </button>
                  <button
                    type="button"
                    onClick={() => setSkillsTab('credentials')}
                    className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
                      skillsTab === 'credentials'
                        ? 'bg-[#111111] text-[#FFFFFF]'
                        : 'bg-[#F5F5F5] text-[#4B5563] hover:text-[#111111] border border-[#E5E7EB]'
                    }`}
                  >
                    Achievements &amp; Milestones
                  </button>
                </div>

                {skillsTab === 'tech_icons' && (
                  <AdminTechIconManager onChanged={silentRefreshBundle} />
                )}
                {skillsTab === 'skill_categories' && (
                  <GenericCrudManager
                    config={CRUD_MODULES.skill_categories}
                    onChanged={silentRefreshBundle}
                  />
                )}
                {skillsTab === 'orbit_settings' && (
                  <OrbitSettingsEditor onSaved={silentRefreshBundle} />
                )}
                {skillsTab === 'constellation_nodes' && (
                  <AdminConstellationManager onSaved={silentRefreshBundle} />
                )}
                {skillsTab === 'credentials' && (
                  <GenericCrudManager
                    config={CRUD_MODULES.achievements}
                    onChanged={silentRefreshBundle}
                  />
                )}
              </div>
            )}

            {/* 08. Client Management */}
            {userRole === 'super_admin' && activeModule === 'client_management' && (
              <ClientManagementView
                onSelectModule={(m: string) => selectModule(m as StudioModuleId)}
              />
            )}

            {/* 08. Order Management */}
            {userRole === 'super_admin' && activeModule === 'orders_manager' && (
              <AdminOrdersManager key="orders" initialSection="orders" />
            )}

            {/* 09. Booking Management */}
            {userRole === 'super_admin' && activeModule === 'bookings_manager' && (
              <AdminOrdersManager key="bookings" initialSection="bookings" />
            )}

            {/* 12. Centralized Data Management */}
            {userRole === 'super_admin' && activeModule === 'data_management' && (
              <AdminDataManagementView
                initialTab={dataManagementTab}
                currentUserId={sessionUser.id}
                currentUserEmail={sessionUser.email || ''}
                onChanged={silentRefreshBundle}
                onSelectModule={(m: string) => selectModule(m as StudioModuleId)}
              />
            )}

            {/* Quotations (Super Admin shortcut) */}
            {userRole === 'super_admin' && activeModule === 'quotations_manager' && (
              <AdminOrdersManager key="quotations" initialSection="quotations" />
            )}

            {/* 12. Deliverables Management */}
            {userRole === 'super_admin' && activeModule === 'deliverables_manager' && (
              <AdminOrdersManager
                key="deliverables"
                initialSection="deliverables"
              />
            )}

            {/* Testimonials (Super Admin shortcut) */}
            {userRole === 'super_admin' && activeModule === 'testimonials_manager' && (
              <GenericCrudManager
                config={CRUD_MODULES.testimonials}
                onChanged={silentRefreshBundle}
              />
            )}

            {/* 09. Contact & Enquiries */}
            {userRole === 'super_admin' && activeModule === 'contact_inquiries' && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center gap-2 border-b border-[#E5E7EB] pb-3">
                  <button
                    type="button"
                    onClick={() => setContactTab('messages')}
                    className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
                      contactTab === 'messages'
                        ? 'bg-[#111111] text-[#FFFFFF]'
                        : 'bg-[#F5F5F5] text-[#4B5563] hover:text-[#111111] border border-[#E5E7EB]'
                    }`}
                  >
                    Incoming Contact Messages
                  </button>
                  <button
                    type="button"
                    onClick={() => setContactTab('channels')}
                    className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
                      contactTab === 'channels'
                        ? 'bg-[#111111] text-[#FFFFFF]'
                        : 'bg-[#F5F5F5] text-[#4B5563] hover:text-[#111111] border border-[#E5E7EB]'
                    }`}
                  >
                    Official Contact Info &amp; Social Links
                  </button>
                </div>

                {contactTab === 'messages' ? (
                  <EnquiriesManager />
                ) : (
                  <AdminContactManager onSaved={silentRefreshBundle} />
                )}
              </div>
            )}

            {/* 15. Careers Management */}
            {userRole === 'super_admin' && activeModule === 'careers_manager' && (
              <GenericCrudManager
                key="careers"
                config={CRUD_MODULES.careers}
                onChanged={silentRefreshBundle}
              />
            )}

            {/* 13. Notifications */}
            {userRole === 'super_admin' && activeModule === 'notifications_manager' && (
              <NotificationsCenterView
                onSelectModule={(m: string) => selectModule(m as StudioModuleId)}
              />
            )}

            {/* 18. Website Settings */}
            {userRole === 'super_admin' && activeModule === 'site_settings' && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center gap-2 border-b border-[#E5E7EB] pb-3">
                  <button
                    type="button"
                    onClick={() => setSettingsTab('general')}
                    className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
                      settingsTab === 'general'
                        ? 'bg-[#111111] text-[#FFFFFF]'
                        : 'bg-[#F5F5F5] text-[#4B5563] hover:text-[#111111] border border-[#E5E7EB]'
                    }`}
                  >
                    General Website &amp; Brand Settings
                  </button>
                  <button
                    type="button"
                    data-testid="settings-tab-languages"
                    onClick={() => setSettingsTab('languages')}
                    className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
                      settingsTab === 'languages'
                        ? 'bg-[#164BFF] text-[#FFFFFF]'
                        : 'bg-[#F5F5F5] text-[#4B5563] hover:text-[#111111] border border-[#E5E7EB]'
                    }`}
                  >
                    Languages &amp; Localization (17+)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSettingsTab('navigation_footer')}
                    className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
                      settingsTab === 'navigation_footer'
                        ? 'bg-[#111111] text-[#FFFFFF]'
                        : 'bg-[#F5F5F5] text-[#4B5563] hover:text-[#111111] border border-[#E5E7EB]'
                    }`}
                  >
                    Header Navigation &amp; Footer
                  </button>
                  <button
                    type="button"
                    onClick={() => setSettingsTab('theme_motion')}
                    className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
                      settingsTab === 'theme_motion'
                        ? 'bg-[#111111] text-[#FFFFFF]'
                        : 'bg-[#F5F5F5] text-[#4B5563] hover:text-[#111111] border border-[#E5E7EB]'
                    }`}
                  >
                    Theme &amp; 3D Carousel Settings
                  </button>
                  <button
                    type="button"
                    onClick={() => setSettingsTab('animations')}
                    className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
                      settingsTab === 'animations'
                        ? 'bg-[#111111] text-[#FFFFFF]'
                        : 'bg-[#F5F5F5] text-[#4B5563] hover:text-[#111111] border border-[#E5E7EB]'
                    }`}
                  >
                    Animation Presets
                  </button>
                  <button
                    type="button"
                    onClick={() => setSettingsTab('seo_legal')}
                    className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
                      settingsTab === 'seo_legal'
                        ? 'bg-[#111111] text-[#FFFFFF]'
                        : 'bg-[#F5F5F5] text-[#4B5563] hover:text-[#111111] border border-[#E5E7EB]'
                    }`}
                  >
                    SEO, Privacy Policy &amp; Terms
                  </button>
                </div>

                {settingsTab === 'general' && (
                  <SiteSettingsEditor
                    onSaved={silentRefreshBundle}
                    initialTab="brand_hero"
                  />
                )}
                {settingsTab === 'languages' && (
                  <AdminLanguageManager onSaved={silentRefreshBundle} />
                )}
                {settingsTab === 'navigation_footer' && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setNavTab('nav_items')}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold ${
                          navTab === 'nav_items'
                            ? 'bg-[#164BFF] text-white'
                            : 'bg-[#F5F5F5] text-[#4B5563] border border-[#E5E7EB]'
                        }`}
                      >
                        Header Navigation Links
                      </button>
                      <button
                        type="button"
                        onClick={() => setNavTab('footer')}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold ${
                          navTab === 'footer'
                            ? 'bg-[#164BFF] text-white'
                            : 'bg-[#F5F5F5] text-[#4B5563] border border-[#E5E7EB]'
                        }`}
                      >
                        Footer Links &amp; Copyright
                      </button>
                    </div>
                    {navTab === 'nav_items' ? (
                      <GenericCrudManager
                        config={CRUD_MODULES.navigation}
                        onChanged={silentRefreshBundle}
                      />
                    ) : (
                      <AdminFooterManager onSaved={silentRefreshBundle} />
                    )}
                  </div>
                )}
                {settingsTab === 'theme_motion' && (
                  <SiteSettingsEditor
                    onSaved={silentRefreshBundle}
                    initialTab="theme_motion"
                  />
                )}
                {settingsTab === 'animations' && (
                  <AdminAnimationManager onSaved={silentRefreshBundle} />
                )}
                {settingsTab === 'seo_legal' && (
                  <AdminSeoManager onSaved={silentRefreshBundle} />
                )}
              </div>
            )}

            {/* 19. SEO Management */}
            {userRole === 'super_admin' && activeModule === 'seo_legal' && (
              <AdminSeoManager onSaved={silentRefreshBundle} />
            )}

            {/* 16. Admin Account Management */}
            {userRole === 'super_admin' && activeModule === 'admin_accounts' && (
              <SuperAdminAccountsManagerView currentUserId={sessionUser.id} />
            )}

            {/* 17. Role & Permission Management */}
            {userRole === 'super_admin' && activeModule === 'admin_permissions' && (
              <SuperAdminRoleMatrixView />
            )}

            {/* 20. Database & Storage Management */}
            {userRole === 'super_admin' && activeModule === 'database_storage' && (
              <SuperAdminDatabaseStorageView />
            )}

            {/* 21. Security Audit */}
            {userRole === 'super_admin' && activeModule === 'security_audit' && (
              <SuperAdminSecurityAuditView
                userEmail={sessionUser.email}
                userId={sessionUser.id}
              />
            )}

            {/* 14. Activity Logs */}
            {userRole === 'super_admin' && activeModule === 'activity_logs' && (
              <ActivityLogsView />
            )}
            </Suspense>
          </ErrorBoundary>
        </div>
      </main>
    </div>
  );
}
