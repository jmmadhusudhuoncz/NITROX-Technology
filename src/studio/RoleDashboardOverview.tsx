import React from 'react';
import {
  ShieldCheck,
  Sparkles,
  Megaphone,
  FolderKanban,
  ArrowRight,
  Lock,
  CheckCircle2,
  Plus,
  ShoppingBag,
  Users,
  Layers,
  Wrench,
  Home,
} from 'lucide-react';
import type { StudioAdminRole } from '../types/database';
import {
  AGENCY_FOUR_ADMIN_ROLES,
  STUDIO_ROLE_DEFINITIONS,
} from '../utils/agencyUpgrade';
import { DashboardOverview } from './StudioSpecialViews';

interface RoleDashboardOverviewProps {
  activeRole: StudioAdminRole;
  userEmail: string;
  onSelectModule: (moduleId: string) => void;
}

const ROLE_ICON_MAP: Record<StudioAdminRole, React.ElementType> = {
  super_admin: ShieldCheck,
  creative_admin: Sparkles,
  marketing_admin: Megaphone,
  project_admin: FolderKanban,
};

const QUICK_ACTIONS: Array<{
  id: string;
  label: string;
  sub: string;
  icon: React.ElementType;
}> = [
  {
    id: 'home_manager',
    label: 'Home Page (7 Sections)',
    sub: 'Reorder, show/hide & publish sections',
    icon: Home,
  },
  {
    id: 'services_manager',
    label: 'Add / Edit Services (16)',
    sub: 'Pricing, videos & deliverables',
    icon: Wrench,
  },
  {
    id: 'projects_manager',
    label: 'Publish New Project',
    sub: 'Gallery, video & live links',
    icon: FolderKanban,
  },
  {
    id: 'demo_media_library',
    label: 'Demo & Media Library',
    sub: 'Upload demo projects & videos',
    icon: Layers,
  },
  {
    id: 'orders_manager',
    label: 'Orders & Bookings',
    sub: 'Review orders & issue quotes',
    icon: ShoppingBag,
  },
  {
    id: 'team_manager',
    label: 'Team Management',
    sub: 'Manage 4 agency specialists',
    icon: Users,
  },
];

export const RoleDashboardOverview: React.FC<RoleDashboardOverviewProps> = ({
  activeRole,
  userEmail,
  onSelectModule,
}) => {
  const roleDef = STUDIO_ROLE_DEFINITIONS[activeRole];
  const RoleIcon = ROLE_ICON_MAP[activeRole] || ShieldCheck;

  return (
    <div className="space-y-6 text-[#111111]">
      {/* Clean White & Black Role Banner */}
      <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-[#111111] text-white text-xs font-semibold">
                <RoleIcon className="w-3.5 h-3.5" />
                {roleDef.label}
              </span>
              <span className="px-2.5 py-1 rounded-md bg-[#F5F5F5] border border-gray-200 text-xs font-mono text-gray-700">
                {roleDef.dashboardPath}
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-md">
                <CheckCircle2 className="w-3.5 h-3.5" />
                RLS Verified
              </span>
            </div>
            <h1 className="text-2xl font-bold text-[#111111]">
              {roleDef.title} — {roleDef.memberName}
            </h1>
            <p className="text-xs text-gray-600 max-w-3xl">
              {roleDef.department} • Signed in as <span className="font-mono text-[#111111]">{userEmail}</span>
            </p>
          </div>
        </div>
      </div>

      {/* Main 6 KPI Metrics + Recent Activity (Requirement 1 Dashboard) */}
      <DashboardOverview onSelectModule={onSelectModule} />

      {/* Quick Actions Grid (Requirement 1 Dashboard) */}
      <div className="rounded-xl border border-gray-200 bg-white p-6 space-y-4 shadow-xs">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-[#111111]">Quick Actions</h2>
            <p className="text-xs text-gray-500">
              Jump straight to your most frequent website and client operations.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {QUICK_ACTIONS.map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.id}
                type="button"
                onClick={() => onSelectModule(action.id)}
                className="flex items-center justify-between p-4 rounded-xl border border-gray-200 bg-[#F5F5F5] hover:bg-[#111111] hover:text-white hover:border-[#111111] transition text-left group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-9 w-9 rounded-lg bg-white border border-gray-200 flex items-center justify-center text-[#111111] shrink-0">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold truncate">{action.label}</p>
                    <p className="text-[11px] text-gray-500 group-hover:text-gray-300 truncate">
                      {action.sub}
                    </p>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 shrink-0 opacity-60 group-hover:translate-x-0.5 transition-transform" />
              </button>
            );
          })}
        </div>
      </div>

      {/* 4-Admin Role Matrix Reference */}
      <div className="rounded-xl border border-gray-200 bg-white p-6 space-y-4 shadow-xs">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-[#111111]">
              Four Authorized Agency Admins
            </h2>
            <p className="text-xs text-gray-500">
              Protected by Supabase Row-Level Security (<code className="font-mono">public.agency_admin_roles</code>).
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {AGENCY_FOUR_ADMIN_ROLES.map((r) => {
            const isCurrent = r.role === activeRole;
            return (
              <div
                key={r.role}
                className={`p-4 rounded-xl border space-y-1.5 ${
                  isCurrent
                    ? 'bg-[#111111] text-white border-[#111111]'
                    : 'bg-[#F5F5F5] text-[#111111] border-gray-200'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono uppercase font-bold px-2 py-0.5 rounded bg-black/10">
                    {r.label}
                  </span>
                  {isCurrent ? (
                    <span className="text-[10px] font-mono text-emerald-400 font-bold">
                      ACTIVE
                    </span>
                  ) : (
                    <Lock className="w-3.5 h-3.5 text-gray-400" />
                  )}
                </div>
                <p className="text-sm font-bold">{r.memberName}</p>
                <p className={`text-xs ${isCurrent ? 'text-gray-300' : 'text-gray-600'}`}>
                  {r.department}
                </p>
                <p className={`text-[11px] font-mono ${isCurrent ? 'text-gray-300' : 'text-gray-500'}`}>
                  {r.dashboardPath}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
