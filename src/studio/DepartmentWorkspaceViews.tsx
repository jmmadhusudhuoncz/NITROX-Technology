import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  LayoutDashboard,
  FolderKanban,
  ShoppingBag,
  MessageSquare,
  PackageCheck,
  CheckSquare,
  ShieldAlert,
  Megaphone,
  UserCircle2,
  Send,
  Upload,
  Save,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Download,
  Lock,
  Plus,
  Calendar,
  Briefcase,
  Image,
  Check,
  XCircle,
  Bell,
  Mail,
  Phone,
  Building2,
  Clock,
  DollarSign,
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../lib/supabaseClient';
import { useSite } from '../context/SiteContext';
import {
  AdminCardsGridSkeleton,
  AdminKpiGridSkeleton,
  AdminSplitWorkbenchSkeleton,
  AdminTableSkeleton,
  SectionPendingPlaceholder,
} from '../components/NitroxSkeletons';
import { useDelayedSkeleton } from '../hooks/useDelayedSkeleton';
import { AdminMfaSettingsPanel } from './AdminMfaManager';
import {
  fetchAllServiceOrdersAdmin,
  fetchAllSpecialistBookingsAdmin,
  updateServiceOrderPatch,
  updateSpecialistBookingPatch,
  fetchOrderMessages,
  sendOrderMessage,
  markOrderMessagesAsRead,
  fetchOrderDeliverables,
  createOrderDeliverable,
  logStudioActivity,
} from '../lib/cmsService';
import {
  STUDIO_ROLE_DEFINITIONS,
  CANONICAL_ORDER_STATUS_STEPS,
  normalizeDisplayOrderStatus,
  isRecordAssignedToDepartmentRole,
} from '../utils/agencyUpgrade';
import { triggerVerifiedDownload } from '../utils/downloadHelper';
import {
  WEBSITE_MEDIA_BUCKET,
  uploadMediaWithFallback,
} from '../utils/storageHelper';
import type {
  StudioAdminRole,
  ServiceOrder,
  SpecialistBooking,
  SpecialistBookingStatus,
  OrderMessage,
  OrderDeliverable,
  OrderStatus,
  ProjectAttachment,
  DepartmentTask,
  DepartmentTaskStatus,
  DepartmentTaskPriority,
  DepartmentTaskCategory,
} from '../types/database';

const LOCAL_DEPT_TASKS_KEY = 'nitrox_department_tasks_v1';

const FALLBACK_SEED_TASKS: DepartmentTask[] = [
  {
    id: 'seed-creative-1',
    title: '3D Holographic Showcase Asset Polish',
    description:
      'Refine lighting shaders, UI overlays, and responsive asset previews for assigned client interactive 3D builds.',
    task_category: 'creative',
    assigned_role: 'creative_admin',
    assigned_user_id: null,
    related_order_id: null,
    related_project_id: null,
    priority: 'high',
    status: 'in_progress',
    progress_percent: 65,
    due_date: null,
    status_notes: 'Blender lighting pass complete; preparing final WebP exports.',
    created_by: null,
    created_at: new Date(Date.now() - 86400000 * 2).toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'seed-creative-2',
    title: 'Game HUD & Component Design Spec Delivery',
    description:
      'Finalize Figma UI/UX component states and export handoff package for active client order deliverables.',
    task_category: 'creative',
    assigned_role: 'creative_admin',
    assigned_user_id: null,
    related_order_id: null,
    related_project_id: null,
    priority: 'normal',
    status: 'in_review',
    progress_percent: 85,
    due_date: null,
    status_notes: 'Awaiting final client sign-off inside Client Portal.',
    created_by: null,
    created_at: new Date(Date.now() - 86400000).toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'seed-marketing-1',
    title: 'Q2 Brand Identity & Social Launch Kit',
    description:
      'Deliver campaign banners, social ad variants, and brand guidelines for assigned marketing client orders.',
    task_category: 'marketing',
    assigned_role: 'marketing_admin',
    assigned_user_id: null,
    related_order_id: null,
    related_project_id: null,
    priority: 'high',
    status: 'in_progress',
    progress_percent: 55,
    due_date: null,
    status_notes: 'Primary visual templates drafted in Illustrator & Photoshop.',
    created_by: null,
    created_at: new Date(Date.now() - 86400000 * 2).toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'seed-marketing-2',
    title: 'Client Growth & Conversion Copy Audit',
    description:
      'Prepare marketing campaign briefs, ad copy variations, and deliverable summary sheets for active accounts.',
    task_category: 'marketing',
    assigned_role: 'marketing_admin',
    assigned_user_id: null,
    related_order_id: null,
    related_project_id: null,
    priority: 'normal',
    status: 'todo',
    progress_percent: 20,
    due_date: null,
    status_notes: 'Scheduled for review following client kickoff messages.',
    created_by: null,
    created_at: new Date(Date.now() - 86400000).toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'seed-security-1',
    title: 'Supabase RLS & Endpoint Access Verification',
    description:
      'Audit assigned client deployments for strict row-level isolation, input validation, and deliverable link integrity.',
    task_category: 'security',
    assigned_role: 'project_admin',
    assigned_user_id: null,
    related_order_id: null,
    related_project_id: null,
    priority: 'critical',
    status: 'in_progress',
    progress_percent: 70,
    due_date: null,
    status_notes: 'RLS role checks validated; reviewing client deliverable download paths.',
    created_by: null,
    created_at: new Date(Date.now() - 86400000 * 2).toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'seed-project-2',
    title: 'Milestone Timeline & Deliverable QA Sign-Off',
    description:
      'Coordinate sprint delivery dates, verify ZIP/APK integrity, and confirm client portal readiness across assigned projects.',
    task_category: 'project',
    assigned_role: 'project_admin',
    assigned_user_id: null,
    related_order_id: null,
    related_project_id: null,
    priority: 'high',
    status: 'in_review',
    progress_percent: 80,
    due_date: null,
    status_notes: 'Sprint milestones aligned with client delivery targets.',
    created_by: null,
    created_at: new Date(Date.now() - 86400000).toISOString(),
    updated_at: new Date().toISOString(),
  },
];

function readLocalDeptTasks(): DepartmentTask[] {
  if (typeof window === 'undefined') return FALLBACK_SEED_TASKS;
  try {
    const raw = window.localStorage.getItem(LOCAL_DEPT_TASKS_KEY);
    if (!raw) return FALLBACK_SEED_TASKS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : FALLBACK_SEED_TASKS;
  } catch {
    return FALLBACK_SEED_TASKS;
  }
}

function writeLocalDeptTasks(tasks: DepartmentTask[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_DEPT_TASKS_KEY, JSON.stringify(tasks));
  } catch {
    // ignore storage quota issues
  }
}

async function fetchDepartmentTasksForRole(role: StudioAdminRole): Promise<{
  tasks: DepartmentTask[];
  fromDatabase: boolean;
}> {
  if (isSupabaseConfigured && supabase) {
    try {
      let query = supabase
        .from('department_tasks')
        .select('*')
        .order('updated_at', { ascending: false });
      if (role !== 'super_admin') {
        query = query.eq('assigned_role', role);
      }
      const { data, error } = await query;
      if (!error && Array.isArray(data)) {
        return { tasks: data as DepartmentTask[], fromDatabase: true };
      }
    } catch {
      // Fallback when migration 017 has not been applied yet
    }
  }

  const local = readLocalDeptTasks();
  return {
    tasks: role === 'super_admin' ? local : local.filter((t) => t.assigned_role === role),
    fromDatabase: false,
  };
}

async function saveDepartmentTaskUpdate(
  task: DepartmentTask,
  patch: {
    status: DepartmentTaskStatus;
    progress_percent: number;
    status_notes: string;
  }
): Promise<{ success: boolean; error?: string }> {
  const nowIso = new Date().toISOString();
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    task.id
  );

  if (isSupabaseConfigured && supabase && isUuid) {
    const { error } = await supabase
      .from('department_tasks')
      .update({
        status: patch.status,
        progress_percent: Math.min(100, Math.max(0, Math.round(patch.progress_percent))),
        status_notes: patch.status_notes.trim() || null,
        updated_at: nowIso,
      })
      .eq('id', task.id);

    if (error) {
      return { success: false, error: error.message };
    }
    await logStudioActivity('update', 'department_tasks', task.id, {
      status: patch.status,
      progress_percent: patch.progress_percent,
    });
    return { success: true };
  }

  const existing = readLocalDeptTasks();
  const updated = existing.map((t) =>
    t.id === task.id
      ? {
          ...t,
          status: patch.status,
          progress_percent: Math.min(100, Math.max(0, Math.round(patch.progress_percent))),
          status_notes: patch.status_notes.trim() || null,
          updated_at: nowIso,
        }
      : t
  );
  writeLocalDeptTasks(updated);
  await logStudioActivity('update', 'department_tasks', task.id, {
    status: patch.status,
    progress_percent: patch.progress_percent,
  });
  return { success: true };
}

async function createDepartmentTaskRecord(input: {
  title: string;
  description: string;
  task_category: DepartmentTaskCategory;
  assigned_role: StudioAdminRole;
  priority: DepartmentTaskPriority;
  due_date?: string | null;
}): Promise<{ success: boolean; error?: string }> {
  const nowIso = new Date().toISOString();
  if (isSupabaseConfigured && supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const { error } = await supabase.from('department_tasks').insert({
      title: input.title.trim(),
      description: input.description.trim() || null,
      task_category: input.task_category,
      assigned_role: input.assigned_role,
      priority: input.priority,
      status: 'todo',
      progress_percent: 0,
      due_date: input.due_date || null,
      created_by: user?.id ?? null,
    });
    if (!error) {
      await logStudioActivity('create', 'department_tasks', input.assigned_role, {
        title: input.title.trim(),
        category: input.task_category,
      });
      return { success: true };
    }
    if (!error.message.includes('department_tasks') && error.code !== 'PGRST205') {
      return { success: false, error: error.message };
    }
  }

  const nextTask: DepartmentTask = {
    id: `dept-task-${Date.now()}`,
    title: input.title.trim(),
    description: input.description.trim() || null,
    task_category: input.task_category,
    assigned_role: input.assigned_role,
    assigned_user_id: null,
    related_order_id: null,
    related_project_id: null,
    priority: input.priority,
    status: 'todo',
    progress_percent: 0,
    due_date: input.due_date || null,
    status_notes: null,
    created_by: null,
    created_at: nowIso,
    updated_at: nowIso,
  };
  writeLocalDeptTasks([nextTask, ...readLocalDeptTasks()]);
  await logStudioActivity('create', 'department_tasks', nextTask.id);
  return { success: true };
}

const STATUS_BADGE_MAP: Record<DepartmentTaskStatus, string> = {
  todo: 'bg-gray-100 text-gray-700 border-gray-200',
  in_progress: 'bg-blue-50 text-[#164BFF] border-blue-200',
  in_review: 'bg-amber-50 text-amber-800 border-amber-200',
  blocked: 'bg-red-50 text-red-700 border-red-200',
  completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

const PRIORITY_BADGE_MAP: Record<DepartmentTaskPriority, string> = {
  low: 'bg-gray-100 text-gray-600',
  normal: 'bg-slate-100 text-slate-700',
  high: 'bg-amber-100 text-amber-800',
  critical: 'bg-red-100 text-red-700',
};

// -----------------------------------------------------------------------------
// 1. DEPARTMENT DASHBOARD VIEW (Creative / Marketing / Project & Security)
// -----------------------------------------------------------------------------
export function DepartmentDashboardView({
  role,
  onSelectModule,
}: {
  role: StudioAdminRole;
  onSelectModule: (moduleId: string) => void;
}) {
  const { projects, initialLoading } = useSite();
  const roleInfo = STUDIO_ROLE_DEFINITIONS[role];
  const [orders, setOrders] = useState<ServiceOrder[]>([]);
  const [tasks, setTasks] = useState<DepartmentTask[]>([]);
  const [loading, setLoading] = useState(true);
  const isDashboardLoading = loading || initialLoading;
  const showDashboardSkeleton = useDelayedSkeleton(isDashboardLoading, 160);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    const [allOrders, taskRes] = await Promise.all([
      fetchAllServiceOrdersAdmin(),
      fetchDepartmentTasksForRole(role),
    ]);
    setOrders(allOrders.filter((o) => isRecordAssignedToDepartmentRole(role, o)));
    setTasks(taskRes.tasks);
    setLoading(false);
  }, [role]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  const assignedProjects = useMemo(
    () => projects.filter((p) => isRecordAssignedToDepartmentRole(role, p)),
    [projects, role]
  );

  const activeTasksCount = tasks.filter((t) => t.status !== 'completed').length;
  const completedTasksCount = tasks.filter((t) => t.status === 'completed').length;
  const pendingOrdersCount = orders.filter((o) => {
    const st = normalizeDisplayOrderStatus(o.order_status || o.status);
    return st === 'Pending' || st === 'Reviewed' || st === 'In Progress';
  }).length;

  const quickModules = useMemo(() => {
    const sharedCoreModules = [
      {
        id: 'projects_manager',
        title: 'Projects Management',
        desc: 'Add, edit, delete projects & upload cover images/videos',
        icon: FolderKanban,
      },
      {
        id: 'services_manager',
        title: 'Services Management',
        desc: 'Manage service packages, pricing, media & visibility',
        icon: Briefcase,
      },
      {
        id: 'dept_media_manager',
        title: 'Media & File Manager',
        desc: 'Upload, organize, copy URLs & manage content files',
        icon: Image,
      },
      {
        id: 'dept_assigned_orders',
        title: 'Client Orders & Bookings',
        desc: `${orders.length} authorized orders (${pendingOrdersCount} active)`,
        icon: ShoppingBag,
      },
      {
        id: 'dept_client_messages',
        title: 'Client Messaging',
        desc: 'Live replies, unread tracking & project updates',
        icon: MessageSquare,
      },
      {
        id: 'dept_assigned_deliverables',
        title: 'Client Deliverables',
        desc: 'Publish ZIP, APK, Design Files & notify clients',
        icon: PackageCheck,
      },
    ];

    if (role === 'creative_admin') {
      return [
        ...sharedCoreModules,
        {
          id: 'dept_assigned_projects',
          title: 'Assigned Creative Projects',
          desc: `${assignedProjects.length} assigned 3D, Game & UI/UX builds`,
          icon: FolderKanban,
        },
        {
          id: 'dept_task_status',
          title: 'Department Task Status',
          desc: `${activeTasksCount} active creative workflow tasks`,
          icon: CheckSquare,
        },
      ];
    }
    if (role === 'marketing_admin') {
      return [
        ...sharedCoreModules,
        {
          id: 'dept_marketing_tasks',
          title: 'Assigned Marketing Tasks',
          desc: `${activeTasksCount} active marketing & design deliverables`,
          icon: Megaphone,
        },
        {
          id: 'dept_task_status',
          title: 'Department Task Status',
          desc: `${completedTasksCount}/${tasks.length} tasks completed`,
          icon: CheckSquare,
        },
      ];
    }
    return [
      ...sharedCoreModules,
      {
        id: 'dept_security_tasks',
        title: 'Security Tasks',
        desc: `${tasks.filter((t) => t.task_category === 'security').length} cybersecurity & RLS audit items`,
        icon: ShieldAlert,
      },
      {
        id: 'dept_assigned_projects',
        title: 'Assigned Delivery Projects',
        desc: `${assignedProjects.length} active delivery & QA projects`,
        icon: FolderKanban,
      },
    ];
  }, [role, assignedProjects.length, orders.length, pendingOrdersCount, activeTasksCount, completedTasksCount, tasks]);

  return (
    <div className="space-y-6 text-[#111111]" data-testid="department-dashboard-view">
      {/* Department Identity Banner */}
      <div className="rounded-2xl bg-[#050814] text-white p-6 border border-[#164BFF]/30 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-[#B7FF00]">
            <LayoutDashboard className="w-3.5 h-3.5" />
            <span>{roleInfo.title}</span>
          </div>
          <h2 className="font-display text-2xl font-bold text-white">
            Welcome, {roleInfo.memberName}
          </h2>
          <p className="text-xs text-white/75 max-w-2xl">
            Authorized for <strong className="text-white">{roleInfo.department}</strong> — full Projects, Services, Authorized Media, Assigned Client Orders, Client Messaging &amp; Deliverables. Homepage, Teams, Global Settings, Admin Accounts, and Security Governance remain exclusive to the Main Super Admin.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadSummary()}
          className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5 self-start md:self-center"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-[#B7FF00] ${loading ? 'animate-spin' : ''}`} />
          <span>Sync Workspace</span>
        </button>
      </div>

      {/* KPI Cards */}
      {isDashboardLoading ? (
        showDashboardSkeleton ? (
          <AdminKpiGridSkeleton count={4} testId="nitrox-skeleton-dept-kpi" />
        ) : (
          <SectionPendingPlaceholder minHeightClass="min-h-[120px]" />
        )
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {role !== 'marketing_admin' ? (
            <button
              type="button"
              onClick={() => onSelectModule('dept_assigned_projects')}
              className="text-left p-5 rounded-xl bg-white border border-gray-200 hover:border-[#164BFF] transition shadow-xs"
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-gray-500">Assigned Projects</span>
                <FolderKanban className="w-4 h-4 text-[#164BFF]" />
              </div>
              <div className="text-3xl font-bold font-mono">{assignedProjects.length}</div>
              <p className="text-[11px] text-gray-500 mt-1">Department-scoped builds</p>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onSelectModule('dept_marketing_tasks')}
              className="text-left p-5 rounded-xl bg-white border border-gray-200 hover:border-[#164BFF] transition shadow-xs"
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-gray-500">Marketing Tasks</span>
                <Megaphone className="w-4 h-4 text-[#164BFF]" />
              </div>
              <div className="text-3xl font-bold font-mono">{tasks.length}</div>
              <p className="text-[11px] text-gray-500 mt-1">{activeTasksCount} active campaigns</p>
            </button>
          )}

          <button
            type="button"
            onClick={() => onSelectModule('dept_assigned_orders')}
            className="text-left p-5 rounded-xl bg-white border border-gray-200 hover:border-[#164BFF] transition shadow-xs"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-gray-500">Assigned Client Orders</span>
              <ShoppingBag className="w-4 h-4 text-[#164BFF]" />
            </div>
            <div className="text-3xl font-bold font-mono">{orders.length}</div>
            <p className="text-[11px] text-gray-500 mt-1">{pendingOrdersCount} active in queue</p>
          </button>

          <button
            type="button"
            onClick={() => onSelectModule('dept_task_status')}
            className="text-left p-5 rounded-xl bg-white border border-gray-200 hover:border-[#164BFF] transition shadow-xs"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-gray-500">Task Progress</span>
              <CheckSquare className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-3xl font-bold font-mono">
              {completedTasksCount}/{tasks.length}
            </div>
            <p className="text-[11px] text-gray-500 mt-1">Completed / Total assigned</p>
          </button>

          <button
            type="button"
            onClick={() => onSelectModule('dept_profile')}
            className="text-left p-5 rounded-xl bg-white border border-gray-200 hover:border-[#164BFF] transition shadow-xs"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-gray-500">Verified Role Scope</span>
              <Lock className="w-4 h-4 text-[#111111]" />
            </div>
            <div className="text-sm font-bold font-mono uppercase text-[#164BFF] pt-1">
              {role}
            </div>
            <p className="text-[11px] text-gray-500 mt-2">RLS department isolation active</p>
          </button>
        </div>
      )}

      {/* Permitted Workspace Modules */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {quickModules.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectModule(item.id)}
              className="text-left p-4 rounded-xl bg-[#F9FAFB] hover:bg-[#111111] hover:text-white border border-gray-200 transition group"
            >
              <div className="flex items-center justify-between mb-1.5">
                <Icon className="w-4 h-4 text-[#164BFF] group-hover:text-[#B7FF00]" />
                <ExternalLink className="w-3.5 h-3.5 text-gray-400 group-hover:text-[#B7FF00]" />
              </div>
              <p className="text-xs font-bold">{item.title}</p>
              <p className="text-[11px] text-gray-500 group-hover:text-gray-300 mt-0.5">
                {item.desc}
              </p>
            </button>
          );
        })}
      </div>

      {/* Recent Assigned Tasks Preview */}
      <div className="bg-white border border-gray-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#111111]">Active Department Tasks</h3>
          <button
            type="button"
            onClick={() => onSelectModule('dept_task_status')}
            className="text-xs font-semibold text-[#164BFF] hover:underline"
          >
            Update Task Status
          </button>
        </div>
        {loading ? (
          showDashboardSkeleton ? (
            <AdminTableSkeleton rows={4} columns={2} testId="nitrox-skeleton-dept-dashboard-tasks" />
          ) : (
            <SectionPendingPlaceholder minHeightClass="min-h-[140px]" />
          )
        ) : tasks.length === 0 ? (
          <p className="text-xs text-gray-500">No tasks assigned to your department yet.</p>
        ) : (
          <div className="divide-y divide-gray-200">
            {tasks.slice(0, 5).map((task) => (
              <div
                key={task.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-bold text-[#111111] truncate">{task.title}</p>
                  <p className="text-[11px] text-gray-500 truncate">
                    {task.status_notes || task.description || 'Assigned task'}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`px-2 py-0.5 rounded border text-[10px] font-mono uppercase font-bold ${STATUS_BADGE_MAP[task.status]}`}
                  >
                    {task.status.replace('_', ' ')}
                  </span>
                  <span className="font-mono text-[11px] font-bold text-[#111111]">
                    {task.progress_percent}%
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// -----------------------------------------------------------------------------
// 2. ASSIGNED PROJECTS VIEW (Creative Admin Jibon & Project/Security Admin Bayazid)
//    Strictly read-only view of projects assigned to this department.
// -----------------------------------------------------------------------------
export function DepartmentAssignedProjectsView({
  role,
  onSelectModule,
}: {
  role: StudioAdminRole;
  onSelectModule: (moduleId: string) => void;
}) {
  const { projects, initialLoading } = useSite();
  const showProjectsSkeleton = useDelayedSkeleton(initialLoading, 160);
  const roleInfo = STUDIO_ROLE_DEFINITIONS[role];

  const assignedProjects = useMemo(
    () => projects.filter((p) => isRecordAssignedToDepartmentRole(role, p)),
    [projects, role]
  );

  return (
    <div className="space-y-6 text-[#111111]">
      <div className="bg-white border border-gray-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#111111]">
            {role === 'creative_admin' ? 'Assigned Creative Projects' : 'Assigned Projects'}
            {initialLoading ? '' : ` (${assignedProjects.length})`}
          </h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Showing only portfolio &amp; client projects assigned to{' '}
            <strong>{roleInfo.department}</strong>. Global publishing, deletion, and reordering are restricted to the Main Super Admin.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onSelectModule('dept_task_status')}
          className="px-4 py-2 rounded-lg bg-[#111111] text-white text-xs font-semibold self-start sm:self-center"
        >
          Update Task Status
        </button>
      </div>

      {initialLoading ? (
        showProjectsSkeleton ? (
          <AdminCardsGridSkeleton
            count={4}
            columnsClass="grid-cols-1 md:grid-cols-2"
            testId="nitrox-skeleton-dept-projects"
          />
        ) : (
          <SectionPendingPlaceholder minHeightClass="min-h-[240px]" />
        )
      ) : assignedProjects.length === 0 ? (
        <div className="bg-white border border-gray-200 rounded-xl p-8 text-center text-xs text-gray-500">
          No projects are currently assigned to {roleInfo.department}.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {assignedProjects.map((project) => (
            <div
              key={project.id}
              className="bg-white border border-gray-200 rounded-xl p-5 space-y-3 shadow-xs"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-[10px] font-mono font-bold uppercase text-[#164BFF]">
                    {project.assigned_department || project.category_name || roleInfo.department}
                  </span>
                  <h3 className="font-display text-base font-bold text-[#111111] mt-0.5">
                    {project.name}
                  </h3>
                </div>
                <span className="px-2 py-0.5 rounded bg-gray-100 border border-gray-200 text-[10px] font-mono uppercase font-bold text-gray-700">
                  {project.status}
                </span>
              </div>

              <p className="text-xs text-gray-600 leading-relaxed">{project.summary}</p>

              {project.tech_stack && project.tech_stack.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {project.tech_stack.slice(0, 6).map((tech) => (
                    <span
                      key={tech}
                      className="px-2 py-0.5 rounded bg-[#F5F5F5] border border-gray-200 text-[10px] font-mono text-gray-700"
                    >
                      {tech}
                    </span>
                  ))}
                </div>
              )}

              <div className="pt-2 border-t border-gray-100 flex items-center justify-between text-[11px] text-gray-500">
                <span>Lead: {project.assigned_member_name || roleInfo.memberName}</span>
                <div className="flex items-center gap-3">
                  {project.live_url && (
                    <a
                      href={project.live_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#164BFF] font-semibold hover:underline inline-flex items-center gap-1"
                    >
                      <span>Live</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  <a
                    href={`/projects/${project.slug}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#111111] font-semibold hover:underline"
                  >
                    Inspect Page
                  </a>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// -----------------------------------------------------------------------------
// 3. DEPARTMENT TASKS & TASK STATUS VIEW
//    Supports Assigned Marketing Tasks (Rocky), Security Tasks (Bayazid), and
//    Task Status tracking for all 3 Department Admins.
// -----------------------------------------------------------------------------
export function DepartmentTasksView({
  role,
  mode,
}: {
  role: StudioAdminRole;
  mode: 'marketing' | 'security' | 'task_status';
}) {
  const roleInfo = STUDIO_ROLE_DEFINITIONS[role];
  const [tasks, setTasks] = useState<DepartmentTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [fromDb, setFromDb] = useState(false);
  const [selectedId, setSelectedId] = useState<string>('');
  const [editStatus, setEditStatus] = useState<DepartmentTaskStatus>('todo');
  const [editProgress, setEditProgress] = useState<number>(0);
  const [editNotes, setEditNotes] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [showNewForm, setShowNewForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newPriority, setNewPriority] = useState<DepartmentTaskPriority>('normal');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);
  const showTasksSkeleton = useDelayedSkeleton(loading, 160);

  const loadTasks = useCallback(async () => {
    setLoading(true);
    const res = await fetchDepartmentTasksForRole(role);
    let filtered = res.tasks;
    if (mode === 'marketing') {
      filtered = res.tasks.filter(
        (t) => t.task_category === 'marketing' || t.assigned_role === 'marketing_admin'
      );
    } else if (mode === 'security') {
      filtered = res.tasks.filter((t) => t.task_category === 'security');
    }
    setTasks(filtered);
    setFromDb(res.fromDatabase);
    if (filtered.length > 0) {
      setSelectedId((prev) =>
        filtered.some((t) => t.id === prev) ? prev : filtered[0].id
      );
    }
    setLoading(false);
  }, [role, mode]);

  useEffect(() => {
    void loadTasks();
  }, [loadTasks]);

  const activeTask = tasks.find((t) => t.id === selectedId) || tasks[0] || null;

  useEffect(() => {
    if (!activeTask) return;
    setEditStatus(activeTask.status);
    setEditProgress(activeTask.progress_percent);
    setEditNotes(activeTask.status_notes || '');
  }, [activeTask]);

  const handleSaveTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTask) return;
    setSaving(true);
    setFeedback(null);
    const res = await saveDepartmentTaskUpdate(activeTask, {
      status: editStatus,
      progress_percent: editProgress,
      status_notes: editNotes,
    });
    setSaving(false);
    if (!res.success) {
      setFeedback({ type: 'err', msg: res.error || 'Could not save task status.' });
      return;
    }
    await loadTasks();
    setFeedback({
      type: 'ok',
      msg: `Task "${activeTask.title}" updated to ${editStatus.replace('_', ' ')} (${editProgress}%).`,
    });
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setSaving(true);
    setFeedback(null);
    const category: DepartmentTaskCategory =
      mode === 'security'
        ? 'security'
        : mode === 'marketing' || role === 'marketing_admin'
        ? 'marketing'
        : role === 'creative_admin'
        ? 'creative'
        : 'project';

    const res = await createDepartmentTaskRecord({
      title: newTitle,
      description: newDesc,
      task_category: category,
      assigned_role: role,
      priority: newPriority,
    });
    setSaving(false);
    if (!res.success) {
      setFeedback({ type: 'err', msg: res.error || 'Failed to add department task.' });
      return;
    }
    setNewTitle('');
    setNewDesc('');
    setShowNewForm(false);
    await loadTasks();
    setFeedback({ type: 'ok', msg: 'New department task logged to your workspace.' });
  };

  const heading =
    mode === 'marketing'
      ? 'Assigned Marketing Tasks'
      : mode === 'security'
      ? 'Security & Cybersecurity Tasks'
      : 'Department Task Status Tracker';

  return (
    <div className="space-y-6 text-[#111111]">
      <div className="bg-white border border-gray-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#111111] flex items-center gap-2">
            {mode === 'security' ? (
              <ShieldAlert className="w-5 h-5 text-red-600" />
            ) : mode === 'marketing' ? (
              <Megaphone className="w-5 h-5 text-[#164BFF]" />
            ) : (
              <CheckSquare className="w-5 h-5 text-emerald-600" />
            )}
            <span>
              {heading}
              {loading ? '' : ` (${tasks.length})`}
            </span>
          </h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Scoped strictly to <strong>{roleInfo.department}</strong> ·{' '}
            {fromDb ? 'Live Supabase RLS synced' : 'Local sync ready (run Migration 017 for live table)'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowNewForm((p) => !p)}
            className="px-3.5 py-2 rounded-lg bg-[#164BFF] hover:bg-[#123CD1] text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Log Own Dept Task</span>
          </button>
          <button
            type="button"
            onClick={() => void loadTasks()}
            className="px-3 py-2 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Sync</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center gap-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.msg}</span>
        </div>
      )}

      {showNewForm && (
        <form
          onSubmit={handleCreateTask}
          className="bg-white border border-[#164BFF]/30 rounded-xl p-5 space-y-3 shadow-xs"
        >
          <p className="text-xs font-bold uppercase font-mono text-[#164BFF]">
            New Task (Auto-Locked to {role})
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Task title..."
              className="sm:col-span-2 px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
            />
            <select
              value={newPriority}
              onChange={(e) => setNewPriority(e.target.value as DepartmentTaskPriority)}
              className="px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
            >
              <option value="low">Priority: Low</option>
              <option value="normal">Priority: Normal</option>
              <option value="high">Priority: High</option>
              <option value="critical">Priority: Critical</option>
            </select>
          </div>
          <textarea
            rows={2}
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            placeholder="Scope, security verification checklist, or deliverable notes..."
            className="w-full px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNewForm(false)}
              className="px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-1.5 rounded-lg bg-[#111111] text-white text-xs font-semibold"
            >
              {saving ? 'Saving...' : 'Create Department Task'}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        showTasksSkeleton ? (
          <AdminSplitWorkbenchSkeleton testId="nitrox-skeleton-dept-tasks" />
        ) : (
          <SectionPendingPlaceholder minHeightClass="min-h-[260px]" />
        )
      ) : (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-white border border-gray-200 rounded-xl p-4 space-y-2.5">
          {tasks.length === 0 ? (
            <p className="text-xs text-gray-500 py-4 text-center">
              No tasks in this category yet.
            </p>
          ) : (
            tasks.map((t) => {
              const active = activeTask?.id === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedId(t.id)}
                  className={`w-full text-left p-3.5 rounded-xl border transition space-y-1.5 ${
                    active
                      ? 'bg-[#111111] text-white border-[#111111]'
                      : 'bg-[#FAFAFA] hover:bg-gray-100 border-gray-200 text-[#111111]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase font-bold ${
                        active ? 'bg-[#B7FF00] text-[#050814]' : PRIORITY_BADGE_MAP[t.priority]
                      }`}
                    >
                      {t.priority}
                    </span>
                    <span className="font-mono text-[10px] font-bold">
                      {t.progress_percent}%
                    </span>
                  </div>
                  <p className="text-xs font-bold">{t.title}</p>
                  <p
                    className={`text-[11px] truncate ${
                      active ? 'text-white/75' : 'text-gray-500'
                    }`}
                  >
                    Status: {t.status.replace('_', ' ')}
                  </p>
                </button>
              );
            })
          )}
        </div>

        {activeTask && (
          <form
            onSubmit={handleSaveTask}
            className="lg:col-span-7 bg-white border border-gray-200 rounded-xl p-6 space-y-4 shadow-xs"
          >
            <div className="border-b border-gray-200 pb-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-mono uppercase font-bold text-[#164BFF]">
                  {activeTask.task_category} · Assigned to {roleInfo.memberName}
                </span>
                <span
                  className={`px-2 py-0.5 rounded border text-[10px] font-mono uppercase font-bold ${STATUS_BADGE_MAP[activeTask.status]}`}
                >
                  {activeTask.status.replace('_', ' ')}
                </span>
              </div>
              <h3 className="font-display text-lg font-bold text-[#111111] mt-1">
                {activeTask.title}
              </h3>
              {activeTask.description && (
                <p className="text-xs text-gray-600 mt-1 leading-relaxed">
                  {activeTask.description}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Task Status
                </label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as DepartmentTaskStatus)}
                  className="w-full px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
                >
                  <option value="todo">To Do</option>
                  <option value="in_progress">In Progress</option>
                  <option value="in_review">In Review</option>
                  <option value="blocked">Blocked</option>
                  <option value="completed">Completed</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Completion Progress ({editProgress}%)
                </label>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={editProgress}
                  onChange={(e) => setEditProgress(Number(e.target.value))}
                  className="w-full accent-[#164BFF] mt-2"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Department Status Notes
              </label>
              <textarea
                rows={4}
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                placeholder="Document progress, blockers, QA results, or handover notes..."
                className="w-full px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
              />
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-gray-100">
              <span className="text-[11px] text-gray-400 font-mono">
                Reassignment locked to Main Super Admin
              </span>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-lg bg-[#111111] hover:bg-neutral-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving...' : 'Update Task Status'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
      )}
    </div>
  );
}

// -----------------------------------------------------------------------------
// 4. DEPARTMENT-SCOPED ORDERS, CLIENT MESSAGES & DELIVERABLES VIEW
//    Filters strictly to orders & bookings assigned to the active Department Admin.
// -----------------------------------------------------------------------------
export function DepartmentAssignedOrdersView({
  role,
  mode,
}: {
  role: StudioAdminRole;
  mode: 'orders' | 'messages' | 'deliverables';
}) {
  const roleInfo = STUDIO_ROLE_DEFINITIONS[role];
  const [orders, setOrders] = useState<ServiceOrder[]>([]);
  const [bookings, setBookings] = useState<SpecialistBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const showOrdersSkeleton = useDelayedSkeleton(loading, 160);
  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [orderStatus, setOrderStatus] = useState<OrderStatus>('Pending');
  const [progressPercent, setProgressPercent] = useState(0);
  const [messages, setMessages] = useState<OrderMessage[]>([]);
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({});
  const [replyText, setReplyText] = useState('');
  const [deliverables, setDeliverables] = useState<OrderDeliverable[]>([]);
  const [delivTitle, setDelivTitle] = useState('');
  const [delivKind, setDelivKind] = useState<ProjectAttachment['kind']>('ZIP');
  const [delivUrl, setDelivUrl] = useState('');
  const [delivSize, setDelivSize] = useState('');
  const [delivVersion, setDelivVersion] = useState('1.0.0');
  const [notifyClientOnDeliverable, setNotifyClientOnDeliverable] = useState(true);
  const [uploadingDeliv, setUploadingDeliv] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sendingMsg, setSendingMsg] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  const loadAssigned = useCallback(async () => {
    setLoading(true);
    const [allOrders, allBookings] = await Promise.all([
      fetchAllServiceOrdersAdmin(),
      fetchAllSpecialistBookingsAdmin(),
    ]);
    const scopedOrders = allOrders.filter((o) => isRecordAssignedToDepartmentRole(role, o));
    const scopedBookings = allBookings.filter((b) =>
      isRecordAssignedToDepartmentRole(role, {
        assigned_admin_role: (b as unknown as Record<string, unknown>).assigned_admin_role as
          | string
          | undefined,
        specialist_department: b.department,
        specialist_name: b.specialist_name,
      })
    );
    setOrders(scopedOrders);
    setBookings(scopedBookings);
    if (scopedOrders.length > 0) {
      setSelectedOrderId((prev) =>
        scopedOrders.some((o) => o.id === prev) ? prev : scopedOrders[0].id
      );
    }

    // Compute unread client message counts across all assigned orders
    const unreadEntries = await Promise.all(
      scopedOrders.map(async (ord) => {
        const thread = await fetchOrderMessages(ord.id);
        const unread = thread.filter((m) => m.sender_role === 'client' && m.is_read === false).length;
        return [ord.id, unread] as const;
      })
    );
    setUnreadCounts(Object.fromEntries(unreadEntries));
    setLoading(false);
  }, [role]);

  useEffect(() => {
    void loadAssigned();
  }, [loadAssigned]);

  const activeOrder = orders.find((o) => o.id === selectedOrderId) || orders[0] || null;

  const totalUnreadMessages = useMemo(
    () => Object.values(unreadCounts).reduce((sum, count) => sum + count, 0),
    [unreadCounts]
  );

  const loadActiveOrderDetails = useCallback(
    async (orderId: string, shouldMarkRead: boolean) => {
      const [thread, delivs] = await Promise.all([
        fetchOrderMessages(orderId),
        fetchOrderDeliverables(orderId),
      ]);
      setDeliverables(delivs);

      const hasUnread = thread.some((m) => m.sender_role === 'client' && m.is_read === false);
      if (shouldMarkRead && hasUnread) {
        await markOrderMessagesAsRead(orderId);
        const nowIso = new Date().toISOString();
        setMessages(
          thread.map((m) =>
            m.sender_role === 'client' && m.is_read === false
              ? { ...m, is_read: true, read_at: nowIso }
              : m
          )
        );
        setUnreadCounts((prev) => ({ ...prev, [orderId]: 0 }));
      } else {
        setMessages(thread);
        setUnreadCounts((prev) => ({
          ...prev,
          [orderId]: thread.filter((m) => m.sender_role === 'client' && m.is_read === false).length,
        }));
      }
    },
    []
  );

  useEffect(() => {
    if (!activeOrder) return;
    setOrderStatus(normalizeDisplayOrderStatus(activeOrder.order_status || activeOrder.status));
    setProgressPercent(activeOrder.progress_percent || 0);
    void loadActiveOrderDetails(activeOrder.id, mode === 'messages');
  }, [activeOrder, mode, loadActiveOrderDetails]);

  // Live Supabase Realtime listener for incoming client messages on assigned orders
  useEffect(() => {
    const client = supabase;
    if (!isSupabaseConfigured || !client || orders.length === 0) return;
    const assignedOrderIds = new Set(orders.map((o) => o.id));
    const channel = client
      .channel(`dept-order-messages-${role}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'order_messages' },
        (payload) => {
          const incoming = payload.new as OrderMessage | undefined;
          if (!incoming || !assignedOrderIds.has(incoming.order_id)) return;
          if (activeOrder && incoming.order_id === activeOrder.id) {
            void loadActiveOrderDetails(activeOrder.id, mode === 'messages');
          } else if (incoming.sender_role === 'client') {
            setUnreadCounts((prev) => ({
              ...prev,
              [incoming.order_id]: (prev[incoming.order_id] || 0) + 1,
            }));
          }
        }
      )
      .subscribe();

    return () => {
      void client.removeChannel(channel);
    };
  }, [orders, role, activeOrder, mode, loadActiveOrderDetails]);

  const handleSaveOrderProgress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrder) return;
    setSaving(true);
    setFeedback(null);
    const res = await updateServiceOrderPatch(activeOrder.id, {
      order_status: orderStatus,
      progress_percent: Number(progressPercent) || 0,
    });
    setSaving(false);
    if (!res.success) {
      setFeedback({ type: 'err', msg: res.error || 'Failed to update assigned order.' });
      return;
    }
    await loadAssigned();
    setFeedback({
      type: 'ok',
      msg: `Updated assigned order ${activeOrder.order_code} (${orderStatus} · ${progressPercent}%).`,
    });
  };

  const handleQuickOrderDecision = async (decision: 'Accepted' | 'Rejected' | 'Completed') => {
    if (!activeOrder) return;
    setSaving(true);
    setFeedback(null);
    const nextProgress =
      decision === 'Completed'
        ? 100
        : decision === 'Accepted'
        ? Math.max(progressPercent, 20)
        : progressPercent;

    const res = await updateServiceOrderPatch(activeOrder.id, {
      order_status: decision,
      progress_percent: nextProgress,
    });

    if (!res.success) {
      setSaving(false);
      setFeedback({ type: 'err', msg: res.error || `Unable to mark order as ${decision}.` });
      return;
    }

    const autoNotice =
      decision === 'Accepted'
        ? `Order ${activeOrder.order_code} has been accepted by ${roleInfo.memberName} (${roleInfo.department}). Production kickoff is underway.`
        : decision === 'Completed'
        ? `Order ${activeOrder.order_code} is now marked Completed (100%). All project files and deliverables are ready in your Client Portal.`
        : `Order ${activeOrder.order_code} could not be accepted at this time. Please reply in this thread if you would like to adjust project scope or timeline.`;

    await sendOrderMessage({
      order_id: activeOrder.id,
      sender_role: 'admin',
      sender_name: `${roleInfo.memberName} (${roleInfo.label})`,
      message: autoNotice,
    });

    setSaving(false);
    await loadAssigned();
    setFeedback({
      type: 'ok',
      msg: `Order ${activeOrder.order_code} marked as ${decision} and client notified in conversation history.`,
    });
  };

  const handleSendMessage = async (e: React.FormEvent, overrideText?: string) => {
    e.preventDefault();
    const content = (overrideText ?? replyText).trim();
    if (!activeOrder || !content) return;
    setSendingMsg(true);
    setFeedback(null);
    const res = await sendOrderMessage({
      order_id: activeOrder.id,
      sender_role: 'admin',
      sender_name: `${roleInfo.memberName} (${roleInfo.label})`,
      message: content,
    });
    setSendingMsg(false);
    if (res.success) {
      if (!overrideText) setReplyText('');
      await loadActiveOrderDetails(activeOrder.id, true);
      setFeedback({ type: 'ok', msg: 'Message delivered and recorded in client conversation history.' });
    } else {
      setFeedback({ type: 'err', msg: res.error || 'Unable to send message.' });
    }
  };

  const handleUploadDeliverable = async (file: File | null) => {
    if (!file) return;
    setUploadingDeliv(true);
    setFeedback(null);
    const upRes = await uploadMediaWithFallback(file, {
      preferredBucket: WEBSITE_MEDIA_BUCKET,
      folder: 'deliverables',
      maxSizeMb: 100,
    });
    setUploadingDeliv(false);
    if (!upRes.success || !upRes.publicUrl) {
      setFeedback({ type: 'err', msg: upRes.error || 'Deliverable upload failed.' });
      return;
    }
    setDelivUrl(upRes.publicUrl);
    setDelivSize(
      file.size >= 1024 * 1024
        ? `${(file.size / (1024 * 1024)).toFixed(2)} MB`
        : `${(file.size / 1024).toFixed(1)} KB`
    );
    if (!delivTitle.trim()) setDelivTitle(file.name);
    setFeedback({
      type: 'ok',
      msg: `Uploaded "${file.name}" to deliverables/. Click Publish Deliverable to attach it.`,
    });
  };

  const handlePublishDeliverable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrder || !delivTitle.trim() || !delivUrl.trim()) return;
    setFeedback(null);
    const publishedTitle = delivTitle.trim();
    const publishedVersion = delivVersion.trim() || '1.0.0';
    const res = await createOrderDeliverable({
      order_id: activeOrder.id,
      title: publishedTitle,
      file_kind: delivKind,
      file_url: delivUrl.trim(),
      file_size_label: delivSize.trim() || undefined,
      version_label: publishedVersion,
      uploaded_by_name: `${roleInfo.memberName} (${roleInfo.label})`,
    });
    if (res.success) {
      if (notifyClientOnDeliverable) {
        await sendOrderMessage({
          order_id: activeOrder.id,
          sender_role: 'admin',
          sender_name: `${roleInfo.memberName} (${roleInfo.label})`,
          message: `Delivery Notification: "${publishedTitle}" (${delivKind}, v${publishedVersion}) has been published to your Client Portal for order ${activeOrder.order_code}.`,
        });
      }
      setDelivTitle('');
      setDelivUrl('');
      setDelivSize('');
      await loadActiveOrderDetails(activeOrder.id, mode === 'messages');
      setFeedback({
        type: 'ok',
        msg: notifyClientOnDeliverable
          ? 'Deliverable published and delivery notification sent to client thread.'
          : 'Deliverable published to assigned client order.',
      });
    } else {
      setFeedback({ type: 'err', msg: res.error || 'Failed to publish deliverable.' });
    }
  };

  const handleBookingStatusChange = async (
    booking: SpecialistBooking,
    nextStatus: SpecialistBookingStatus
  ) => {
    const res = await updateSpecialistBookingPatch(booking.id, { status: nextStatus });
    if (res.success) {
      await loadAssigned();
      setFeedback({
        type: 'ok',
        msg: `Booking ${booking.booking_code} marked as ${nextStatus}.`,
      });
    } else {
      setFeedback({ type: 'err', msg: res.error || 'Failed to update booking.' });
    }
  };

  const quickMessageTemplates = useMemo(() => {
    if (!activeOrder) return [];
    return [
      {
        label: 'Progress Update',
        text: `Project Update (${activeOrder.order_code}): Current progress is ${progressPercent}% (${orderStatus}). Our ${roleInfo.department} team is on schedule for the next milestone.`,
      },
      {
        label: 'Deliverable Ready',
        text: `Delivery Notification (${activeOrder.order_code}): New project files have been uploaded to your Client Portal Deliverables section. Please review and share your feedback.`,
      },
      {
        label: 'Handover Ready',
        text: `Final Delivery (${activeOrder.order_code}): All requested milestones are completed and verified. Thank you for partnering with NITROX Technology!`,
      },
    ];
  }, [activeOrder, progressPercent, orderStatus, roleInfo.department]);

  const sectionTitle =
    mode === 'messages'
      ? 'Client Messaging & Project Updates'
      : mode === 'deliverables'
      ? 'Client Deliverables Publisher'
      : 'Client Orders & Specialist Bookings';

  return (
    <div className="space-y-6 text-[#111111]">
      <div className="bg-white border border-gray-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-bold text-[#111111]">
              {sectionTitle}
              {loading ? '' : ` (${orders.length})`}
            </h2>
            {totalUnreadMessages > 0 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#164BFF] text-white text-[11px] font-mono font-bold">
                <Bell className="w-3 h-3 text-[#B7FF00]" />
                <span>{totalUnreadMessages} Unread</span>
              </span>
            )}
          </div>
          <p className="text-xs text-gray-500 mt-0.5">
            Authorized for <strong>{roleInfo.department}</strong> with PostgreSQL RLS enforcement. Accept/reject orders, update delivery progress, reply to clients, and send delivery notifications.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAssigned()}
          className="px-3.5 py-2 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Queue</span>
        </button>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center gap-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.msg}</span>
        </div>
      )}

      {loading ? (
        showOrdersSkeleton ? (
          <AdminSplitWorkbenchSkeleton testId="nitrox-skeleton-dept-orders" />
        ) : (
          <SectionPendingPlaceholder minHeightClass="min-h-[280px]" />
        )
      ) : orders.length === 0 ? (
        <div className="bg-white border border-gray-200 rounded-xl p-8 text-center space-y-1.5">
          <p className="text-sm font-bold text-[#111111]">No Orders Assigned to Your Department</p>
          <p className="text-xs text-gray-500">
            When the Main Super Admin or a client assigns a service order to {roleInfo.department}, it will appear here automatically.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Assigned Order Selector */}
          <div className="lg:col-span-4 bg-white border border-gray-200 rounded-xl p-4 space-y-2">
            <p className="text-[11px] font-mono uppercase font-bold text-gray-500 px-1">
              Authorized Orders ({orders.length})
            </p>
            {orders.map((ord) => {
              const active = activeOrder?.id === ord.id;
              const unread = unreadCounts[ord.id] || 0;
              return (
                <button
                  key={ord.id}
                  type="button"
                  onClick={() => setSelectedOrderId(ord.id)}
                  className={`w-full text-left p-3.5 rounded-xl border transition space-y-1 ${
                    active
                      ? 'bg-[#111111] text-white border-[#111111]'
                      : 'bg-[#FAFAFA] hover:bg-gray-100 border-gray-200 text-[#111111]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                    <span className={active ? 'text-[#B7FF00] font-bold' : 'text-[#164BFF] font-bold'}>
                      {ord.order_code}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {unread > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full bg-[#164BFF] text-white text-[10px] font-bold">
                          {unread} new
                        </span>
                      )}
                      <span>{normalizeDisplayOrderStatus(ord.order_status || ord.status)}</span>
                    </div>
                  </div>
                  <p className="text-xs font-bold truncate">{ord.project_title}</p>
                  <p className={`text-[11px] truncate ${active ? 'text-white/70' : 'text-gray-500'}`}>
                    {ord.client_name} · {ord.service_name}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Right Panel: Mode-Specific View */}
          {activeOrder && (
            <div className="lg:col-span-8 space-y-5">
              {mode === 'orders' && (
                <>
                  {/* Relevant Client Information Card */}
                  <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-3 shadow-xs">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-100 pb-3">
                      <div>
                        <span className="text-[11px] font-mono font-bold text-[#164BFF]">
                          {activeOrder.order_code} · {activeOrder.service_name}
                        </span>
                        <h3 className="font-display text-lg font-bold text-[#111111]">
                          {activeOrder.project_title}
                        </h3>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleQuickOrderDecision('Accepted')}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Accept Order</span>
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleQuickOrderDecision('Rejected')}
                          className="px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Reject</span>
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleQuickOrderDecision('Completed')}
                          className="px-3 py-1.5 rounded-lg bg-[#164BFF] hover:bg-[#0f39cc] text-white text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Mark Delivered</span>
                        </button>
                      </div>
                    </div>

                    <p className="text-xs text-gray-600 leading-relaxed">
                      {activeOrder.project_details}
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-2">
                      <div className="p-2.5 rounded-lg bg-[#FAFAFA] border border-gray-200 text-xs">
                        <p className="text-[10px] font-mono uppercase text-gray-400">Client Name</p>
                        <p className="font-bold text-[#111111] mt-0.5 truncate">
                          {activeOrder.client_name}
                        </p>
                      </div>
                      <div className="p-2.5 rounded-lg bg-[#FAFAFA] border border-gray-200 text-xs">
                        <p className="text-[10px] font-mono uppercase text-gray-400 flex items-center gap-1">
                          <Mail className="w-3 h-3" /> Client Email
                        </p>
                        <p className="font-semibold text-[#111111] mt-0.5 truncate">
                          {activeOrder.client_email}
                        </p>
                      </div>
                      <div className="p-2.5 rounded-lg bg-[#FAFAFA] border border-gray-200 text-xs">
                        <p className="text-[10px] font-mono uppercase text-gray-400 flex items-center gap-1">
                          <Phone className="w-3 h-3" /> Phone / WhatsApp
                        </p>
                        <p className="font-semibold text-[#111111] mt-0.5 truncate">
                          {activeOrder.client_phone || 'Not provided'}
                        </p>
                      </div>
                      <div className="p-2.5 rounded-lg bg-[#FAFAFA] border border-gray-200 text-xs">
                        <p className="text-[10px] font-mono uppercase text-gray-400 flex items-center gap-1">
                          <Building2 className="w-3 h-3" /> Company
                        </p>
                        <p className="font-semibold text-[#111111] mt-0.5 truncate">
                          {activeOrder.company_name || 'Individual / Direct Client'}
                        </p>
                      </div>
                      <div className="p-2.5 rounded-lg bg-[#FAFAFA] border border-gray-200 text-xs">
                        <p className="text-[10px] font-mono uppercase text-gray-400 flex items-center gap-1">
                          <DollarSign className="w-3 h-3" /> Budget Range
                        </p>
                        <p className="font-semibold text-[#111111] mt-0.5 truncate">
                          {activeOrder.budget_range || 'Custom Quote'}
                        </p>
                      </div>
                      <div className="p-2.5 rounded-lg bg-[#FAFAFA] border border-gray-200 text-xs">
                        <p className="text-[10px] font-mono uppercase text-gray-400 flex items-center gap-1">
                          <Clock className="w-3 h-3" /> Timeline
                        </p>
                        <p className="font-semibold text-[#111111] mt-0.5 truncate">
                          {activeOrder.deadline_label ||
                            activeOrder.deadline_target ||
                            'Standard Milestone Schedule'}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Order Status & Delivery Progress Form */}
                  <form
                    onSubmit={handleSaveOrderProgress}
                    className="bg-white border border-gray-200 rounded-xl p-6 space-y-4 shadow-xs"
                  >
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-bold text-[#111111]">
                        Update Order Progress &amp; Project Delivery Status
                      </h4>
                      <span className="text-xs font-mono font-bold text-[#164BFF]">
                        {progressPercent}% Complete
                      </span>
                    </div>

                    <div className="w-full h-2 rounded-full bg-gray-100 overflow-hidden">
                      <div
                        className="h-full bg-[#164BFF] transition-all"
                        style={{ width: `${Math.min(100, Math.max(0, progressPercent))}%` }}
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-gray-700 mb-1">
                          Order &amp; Delivery Status
                        </label>
                        <select
                          value={orderStatus}
                          onChange={(e) => setOrderStatus(e.target.value as OrderStatus)}
                          className="w-full px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
                        >
                          {CANONICAL_ORDER_STATUS_STEPS.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-gray-700 mb-1">
                          Delivery Progress ({progressPercent}%)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={progressPercent}
                          onChange={(e) => setProgressPercent(Number(e.target.value))}
                          className="w-full px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
                        />
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-gray-100">
                      <span className="text-[11px] text-gray-400">
                        Audit logged automatically · Reassignment &amp; deletion reserved for Main Super Admin
                      </span>
                      <button
                        type="submit"
                        disabled={saving}
                        className="px-4 py-2 rounded-lg bg-[#111111] text-white text-xs font-semibold inline-flex items-center gap-1.5 self-end sm:self-auto"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>{saving ? 'Saving...' : 'Save Order Progress'}</span>
                      </button>
                    </div>
                  </form>
                </>
              )}

              {mode === 'messages' && (
                <div className="bg-white border border-gray-200 rounded-xl p-6 space-y-4 shadow-xs">
                  <div className="border-b border-gray-200 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-mono font-bold text-[#164BFF]">
                        {activeOrder.order_code} · Client Conversation ({messages.length} messages)
                      </span>
                      <h3 className="font-display text-base font-bold text-[#111111]">
                        {activeOrder.project_title} — {activeOrder.client_name}
                      </h3>
                      <p className="text-[11px] text-gray-500">
                        {activeOrder.client_email}
                        {activeOrder.client_phone ? ` · ${activeOrder.client_phone}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void loadActiveOrderDetails(activeOrder.id, true)}
                      className="px-3 py-1.5 rounded-lg border border-gray-200 hover:bg-gray-50 text-[11px] font-semibold inline-flex items-center gap-1 self-start sm:self-auto"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Sync Thread</span>
                    </button>
                  </div>

                  {/* Quick Project Update & Delivery Notification Templates */}
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-mono uppercase text-gray-400 font-bold">
                      Quick Notifications:
                    </span>
                    {quickMessageTemplates.map((tpl) => (
                      <button
                        key={tpl.label}
                        type="button"
                        onClick={() => setReplyText(tpl.text)}
                        className="px-2.5 py-1 rounded-lg bg-[#F5F7FF] hover:bg-[#164BFF] hover:text-white border border-[#164BFF]/20 text-[11px] font-semibold text-[#164BFF] transition"
                      >
                        + {tpl.label}
                      </button>
                    ))}
                  </div>

                  <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                    {messages.length === 0 ? (
                      <p className="text-xs text-gray-500 py-6 text-center">
                        No messages on this client order yet. Send a kickoff update below.
                      </p>
                    ) : (
                      messages.map((m) => (
                        <div
                          key={m.id}
                          className={`p-3 rounded-xl border text-xs space-y-1 ${
                            m.sender_role === 'admin'
                              ? 'bg-[#F5F7FF] border-[#164BFF]/20'
                              : 'bg-[#FAFAFA] border-gray-200'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] text-gray-500">
                            <span className="font-bold text-[#111111]">
                              {m.sender_name} ({m.sender_role})
                            </span>
                            <div className="flex items-center gap-2">
                              {m.sender_role === 'client' && (
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[9px] uppercase font-bold ${
                                    m.is_read === false
                                      ? 'bg-[#164BFF] text-white'
                                      : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  }`}
                                >
                                  {m.is_read === false ? 'Unread' : 'Read'}
                                </span>
                              )}
                              <span>{new Date(m.created_at).toLocaleString()}</span>
                            </div>
                          </div>
                          <p className="text-gray-800 whitespace-pre-wrap">{m.message}</p>
                        </div>
                      ))
                    )}
                  </div>

                  <form onSubmit={(e) => void handleSendMessage(e)} className="space-y-2">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        placeholder="Reply to client or send a project delivery update..."
                        className="flex-1 px-3.5 py-2.5 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
                      />
                      <button
                        type="submit"
                        disabled={sendingMsg || !replyText.trim()}
                        className="px-4 py-2.5 rounded-lg bg-[#164BFF] hover:bg-[#0f39cc] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{sendingMsg ? 'Sending...' : 'Send Reply'}</span>
                      </button>
                    </div>
                    <p className="text-[10px] text-gray-400">
                      Conversation history is immutable and synced live with the Client Portal.
                    </p>
                  </form>
                </div>
              )}

              {mode === 'deliverables' && (
                <form
                  onSubmit={handlePublishDeliverable}
                  className="bg-white border border-gray-200 rounded-xl p-6 space-y-4 shadow-xs"
                >
                  <div className="border-b border-gray-200 pb-3">
                    <span className="text-[11px] font-mono font-bold text-[#164BFF]">
                      {activeOrder.order_code} · Deliverables ({deliverables.length})
                    </span>
                    <h3 className="font-display text-base font-bold text-[#111111]">
                      Publish Assigned Deliverable for {activeOrder.project_title}
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      required
                      value={delivTitle}
                      onChange={(e) => setDelivTitle(e.target.value)}
                      placeholder="Deliverable Title (e.g. Brand Kit ZIP / 3D Assets)"
                      className="px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
                    />
                    <select
                      value={delivKind}
                      onChange={(e) =>
                        setDelivKind(e.target.value as ProjectAttachment['kind'])
                      }
                      className="px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
                    >
                      <option value="ZIP">ZIP Package</option>
                      <option value="APK">Android APK</option>
                      <option value="Source Code">Source Code Archive</option>
                      <option value="Design File">Design File</option>
                      <option value="Video">Walkthrough Video</option>
                    </select>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        required
                        value={delivUrl}
                        onChange={(e) => setDelivUrl(e.target.value)}
                        placeholder="Deliverable URL or upload file..."
                        className="flex-1 px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
                      />
                      <label className="px-3 py-2 rounded-lg bg-[#111111] text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 shrink-0">
                        <Upload className="w-3.5 h-3.5" />
                        <span>{uploadingDeliv ? 'Uploading...' : 'Upload'}</span>
                        <input
                          type="file"
                          onChange={(e) =>
                            void handleUploadDeliverable(e.target.files?.[0] || null)
                          }
                          className="hidden"
                        />
                      </label>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={delivSize}
                        onChange={(e) => setDelivSize(e.target.value)}
                        placeholder="Size (e.g. 12 MB)"
                        className="px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
                      />
                      <input
                        type="text"
                        value={delivVersion}
                        onChange={(e) => setDelivVersion(e.target.value)}
                        placeholder="Version (1.0.0)"
                        className="px-3 py-2 rounded-lg bg-[#F5F5F5] border border-gray-300 text-xs"
                      />
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <label className="inline-flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={notifyClientOnDeliverable}
                        onChange={(e) => setNotifyClientOnDeliverable(e.target.checked)}
                        className="rounded border-gray-300 text-[#164BFF]"
                      />
                      <span>Send automatic delivery notification message to client</span>
                    </label>
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-lg bg-[#164BFF] hover:bg-[#0f39cc] text-white text-xs font-semibold self-end sm:self-auto"
                    >
                      Publish Deliverable
                    </button>
                  </div>

                  {deliverables.length > 0 && (
                    <div className="pt-3 border-t border-gray-200 space-y-2">
                      {deliverables.map((d) => (
                        <div
                          key={d.id}
                          className="p-3 rounded-lg bg-[#FAFAFA] border border-gray-200 flex items-center justify-between gap-3 text-xs"
                        >
                          <div>
                            <p className="font-bold text-[#111111]">
                              {d.title} ({d.file_kind || d.file_type}) · v{d.version_label}
                            </p>
                            <p className="text-[11px] text-gray-500">
                              {d.file_size_label || 'Verified Package'}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              const dl = await triggerVerifiedDownload({
                                title: d.title,
                                fileKind: d.file_kind || d.file_type,
                                rawUrl: d.file_url,
                                versionLabel: d.version_label,
                                fileSizeLabel: d.file_size_label,
                              });
                              setFeedback({ type: 'ok', msg: dl.message });
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#111111] text-white font-semibold inline-flex items-center gap-1"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Download</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </form>
              )}
            </div>
          )}
        </div>
      )}

      {/* Assigned Specialist Bookings (Shown on Orders mode when present) */}
      {mode === 'orders' && bookings.length > 0 && (
        <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-[#111111] flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#164BFF]" />
            <span>Assigned Specialist Consultations ({bookings.length})</span>
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {bookings.map((b) => (
              <div
                key={b.id}
                className="p-4 rounded-xl bg-[#FAFAFA] border border-gray-200 text-xs space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-[#164BFF]">{b.booking_code}</span>
                  <select
                    value={b.status}
                    onChange={(e) =>
                      void handleBookingStatusChange(
                        b,
                        e.target.value as SpecialistBookingStatus
                      )
                    }
                    className="px-2 py-1 rounded bg-white border border-gray-300 text-[11px] font-semibold"
                  >
                    <option value="Pending">Pending</option>
                    <option value="Confirmed">Confirmed</option>
                    <option value="Completed">Completed</option>
                    <option value="Cancelled">Cancelled</option>
                  </select>
                </div>
                <p className="font-bold text-[#111111]">
                  {b.client_name} · {b.consultation_type}
                </p>
                <p className="text-[11px] text-gray-600">
                  {b.client_email}
                  {b.client_phone ? ` · ${b.client_phone}` : ''}
                </p>
                <p className="text-[11px] text-gray-500">
                  {b.preferred_date} · {b.preferred_time}
                </p>
                {(b.project_summary || b.meeting_details) && (
                  <p className="text-[11px] text-gray-600 bg-white border border-gray-200 rounded p-2">
                    {b.project_summary || b.meeting_details}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// -----------------------------------------------------------------------------
// 5. DEPARTMENT PROFILE VIEW (Read-Only Role Verification, No Self-Escalation)
// -----------------------------------------------------------------------------
export function DepartmentProfileView({
  role,
  sessionEmail,
}: {
  role: StudioAdminRole;
  sessionEmail?: string;
}) {
  const roleInfo = STUDIO_ROLE_DEFINITIONS[role];

  return (
    <div className="max-w-3xl space-y-6 text-[#111111]">
      <div className="bg-white border border-gray-200 rounded-xl p-6 space-y-5 shadow-xs">
        <div className="flex items-center gap-4 border-b border-gray-200 pb-4">
          <div className="w-12 h-12 rounded-2xl bg-[#050814] text-[#B7FF00] flex items-center justify-center">
            <UserCircle2 className="w-7 h-7" />
          </div>
          <div>
            <p className="text-[11px] font-mono uppercase text-gray-500">
              Verified Department Admin Profile
            </p>
            <h2 className="font-display text-xl font-bold text-[#111111]">
              {roleInfo.memberName}
            </h2>
            <p className="text-xs text-gray-500">{roleInfo.department}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="p-3.5 rounded-xl bg-[#FAFAFA] border border-gray-200">
            <p className="text-gray-500 font-mono text-[10px] uppercase">Authenticated Account</p>
            <p className="font-bold text-[#111111] mt-1">{sessionEmail || 'Verified Supabase Session'}</p>
          </div>
          <div className="p-3.5 rounded-xl bg-[#FAFAFA] border border-gray-200">
            <p className="text-gray-500 font-mono text-[10px] uppercase">Server-Enforced Role</p>
            <p className="font-mono font-bold text-[#164BFF] mt-1 uppercase">{role}</p>
          </div>
          <div className="p-3.5 rounded-xl bg-[#FAFAFA] border border-gray-200">
            <p className="text-gray-500 font-mono text-[10px] uppercase">Authorized Workspace URL</p>
            <p className="font-mono font-bold text-[#111111] mt-1">{roleInfo.dashboardPath}</p>
          </div>
          <div className="p-3.5 rounded-xl bg-[#FAFAFA] border border-gray-200">
            <p className="text-gray-500 font-mono text-[10px] uppercase">Permitted Modules</p>
            <p className="font-bold text-[#111111] mt-1">
              {roleInfo.allowedModules.length} Department Modules
            </p>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
          <Lock className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
          <div>
            <p className="font-bold">Role &amp; Permission Protection Active</p>
            <p className="mt-0.5 leading-relaxed">
              Department Admins cannot modify their own roles, elevate permissions, or access global website CMS modules. Any role change must be performed by the Main Super Admin (Mr. Madhu Sudhuon Barman) and is enforced in PostgreSQL RLS.
            </p>
          </div>
        </div>
      </div>

      <AdminMfaSettingsPanel userEmail={sessionEmail} />
    </div>
  );
}
