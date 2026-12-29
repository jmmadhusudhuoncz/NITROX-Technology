import React, { useEffect, useState, useCallback } from 'react';
import {
  ShieldCheck,
  Users,
  Database,
  HardDrive,
  Lock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RefreshCw,
  Activity,
  ShieldAlert,
  Download,
  Server,
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../lib/supabaseClient';
import {
  AdminCardsGridSkeleton,
  AdminTableSkeleton,
  SectionPendingPlaceholder,
} from '../components/NitroxSkeletons';
import { useDelayedSkeleton } from '../hooks/useDelayedSkeleton';
import {
  fetchAdminRoleAllowlist,
  fetchRecentActivityLogs,
  logStudioActivity,
} from '../lib/cmsService';
import {
  AGENCY_FOUR_ADMIN_ROLES,
  SUPER_ADMIN_EXCLUSIVE_MODULES,
  canAdminRoleAccessModule,
  evaluateAdminRouteGuard,
  isSelfRoleEscalationAttempt,
} from '../utils/agencyUpgrade';
import {
  NITROX_API_ENDPOINT_INVENTORY,
  validateOutboundHttpUrl,
  sanitizeNavigationUrl,
  verifyFileMagicBytes,
} from '../utils/securityHardening';
import {
  isTableAvailableInLiveDb,
  markTableMissingInLiveDb,
} from '../utils/schemaAdapter';
import { AdminMfaSettingsPanel } from './AdminMfaManager';
import type {
  AdminRoleAllowlistItem,
  ActivityLog,
  StudioAdminRole,
} from '../types/database';

// -----------------------------------------------------------------------------
// 1. SUPER ADMIN EXCLUSIVE: ADMIN ACCOUNT MANAGEMENT
//    Preserves all 4 official accounts without deleting or resetting passwords.
// -----------------------------------------------------------------------------
export function SuperAdminAccountsManagerView({
  currentUserId,
}: {
  currentUserId: string;
}) {
  const [allowlist, setAllowlist] = useState<AdminRoleAllowlistItem[]>([]);
  const [agencyRows, setAgencyRows] = useState<
    Array<{
      user_id: string;
      email: string;
      role: string;
      full_name: string;
      is_active: boolean;
      updated_at?: string;
    }>
  >([]);
  const [loading, setLoading] = useState(true);
  const showSkeleton = useDelayedSkeleton(loading, 160);
  const [savingEmail, setSavingEmail] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    const allow = await fetchAdminRoleAllowlist();
    setAllowlist(allow);

    if (isSupabaseConfigured && supabase) {
      const { data } = await supabase
        .from('agency_admin_roles')
        .select('user_id, email, role, full_name, is_active, updated_at')
        .order('role', { ascending: true });
      if (Array.isArray(data)) {
        setAgencyRows(data as typeof agencyRows);
      }
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadAccounts();
  }, [loadAccounts]);

  const handleToggleActive = async (row: {
    user_id: string;
    email: string;
    role: string;
    is_active: boolean;
  }) => {
    if (row.role === 'super_admin' || row.user_id === currentUserId) {
      setFeedback({
        type: 'err',
        msg: 'Protected Account: The Main Super Admin account cannot be deactivated or demoted.',
      });
      return;
    }
    if (!isSupabaseConfigured || !supabase) return;
    setSavingEmail(row.email);
    setFeedback(null);
    const nextActive = !row.is_active;
    const { error } = await supabase
      .from('agency_admin_roles')
      .update({ is_active: nextActive, updated_at: new Date().toISOString() })
      .eq('user_id', row.user_id);
    setSavingEmail(null);
    if (error) {
      setFeedback({ type: 'err', msg: error.message });
      return;
    }
    await logStudioActivity('update', 'agency_admin_roles', row.user_id, {
      email: row.email,
      is_active: nextActive,
    });
    await loadAccounts();
    setFeedback({
      type: 'ok',
      msg: `Updated active status for ${row.email} to ${nextActive ? 'Active' : 'Suspended'}.`,
    });
  };

  return (
    <div className="space-y-6 text-[#111111]">
      <div className="bg-white border border-gray-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#111111] flex items-center gap-2">
            <Users className="w-5 h-5 text-[#164BFF]" />
            <span>Admin Account Management (Main Super Admin Only)</span>
          </h2>
          <p className="text-xs text-gray-500 mt-0.5">
            All 4 official NITROX Admin accounts are preserved and UUID-bound in{' '}
            <code className="font-mono">public.agency_admin_roles</code>. Passwords and historical records are never modified here.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAccounts()}
          className="px-3.5 py-2 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Accounts</span>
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
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.msg}</span>
        </div>
      )}

      {loading ? (
        showSkeleton ? (
          <AdminCardsGridSkeleton
            count={4}
            columnsClass="grid-cols-1 md:grid-cols-2"
            testId="nitrox-skeleton-superadmin-accounts"
          />
        ) : (
          <SectionPendingPlaceholder minHeightClass="min-h-[240px]" />
        )
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {AGENCY_FOUR_ADMIN_ROLES.map((account) => {
          const boundRow = agencyRows.find(
            (r) => r.email.toLowerCase() === account.defaultEmail.toLowerCase()
          );
          const allowRow = allowlist.find(
            (a) => a.email.toLowerCase() === account.defaultEmail.toLowerCase()
          );
          const isSuper = account.role === 'super_admin';

          return (
            <div
              key={account.role}
              className="bg-white border border-gray-200 rounded-xl p-5 space-y-3 shadow-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-[#111111]">{account.memberName}</p>
                  <p className="text-xs text-gray-500">{account.department}</p>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold uppercase ${
                    isSuper
                      ? 'bg-[#050814] text-[#B7FF00]'
                      : 'bg-blue-50 text-[#164BFF] border border-blue-200'
                  }`}
                >
                  {account.role}
                </span>
              </div>

              <div className="text-xs space-y-1 bg-[#FAFAFA] p-3 rounded-lg border border-gray-200 font-mono">
                <div className="flex justify-between gap-2">
                  <span className="text-gray-500">Email:</span>
                  <span className="text-[#111111] truncate">{account.defaultEmail}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-gray-500">Route:</span>
                  <span className="text-[#164BFF] font-bold">{account.dashboardPath}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-gray-500">UUID Binding:</span>
                  <span className={boundRow ? 'text-emerald-700 font-bold' : 'text-amber-700'}>
                    {boundRow ? 'Bound in Supabase' : allowRow ? 'Allowlisted (binds on sign-in)' : 'Pending'}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{boundRow ? (boundRow.is_active ? 'Active' : 'Suspended') : 'Active'}</span>
                </span>
                {isSuper ? (
                  <span className="text-[11px] font-mono text-gray-400 inline-flex items-center gap-1">
                    <Lock className="w-3 h-3" />
                    Protected Super Admin
                  </span>
                ) : boundRow ? (
                  <button
                    type="button"
                    disabled={savingEmail === boundRow.email}
                    onClick={() => void handleToggleActive(boundRow)}
                    className="px-3 py-1.5 rounded-lg border border-gray-300 hover:bg-gray-100 text-[11px] font-semibold"
                  >
                    {savingEmail === boundRow.email
                      ? 'Updating...'
                      : boundRow.is_active
                      ? 'Temporarily Suspend'
                      : 'Re-Activate Account'}
                  </button>
                ) : null}
              </div>
            </div>
          );
        })}
        </div>
      )}
    </div>
  );
}

// -----------------------------------------------------------------------------
// 2. SUPER ADMIN EXCLUSIVE: ROLE & PERMISSION MATRIX
// -----------------------------------------------------------------------------
export function SuperAdminRoleMatrixView() {
  const rows: Array<{
    module: string;
    label: string;
    scope: string;
  }> = [
    { module: 'overview', label: 'Main Super Admin Dashboard', scope: 'Super Admin Only' },
    { module: 'home_manager', label: 'Homepage Management', scope: 'Super Admin Only' },
    { module: 'website_content', label: 'About & Content Management', scope: 'Super Admin Only' },
    { module: 'projects_manager', label: 'Projects Management (Add/Edit/Delete/Media)', scope: 'All 4 Admins' },
    { module: 'services_manager', label: 'Services Management (Add/Edit/Delete/Pricing)', scope: 'All 4 Admins' },
    { module: 'dept_media_manager', label: 'Authorized Media & File Manager', scope: 'All 4 Admins' },
    { module: 'team_manager', label: 'Teams Management', scope: 'Super Admin Only' },
    { module: 'orders_manager', label: 'Order Management (Global Override)', scope: 'Super Admin Only' },
    { module: 'bookings_manager', label: 'Booking Management (Global Override)', scope: 'Super Admin Only' },
    { module: 'campaigns_manager', label: 'Discounts Management', scope: 'Super Admin Only' },
    { module: 'ads_manager', label: 'Ads Management', scope: 'Super Admin Only' },
    { module: 'client_management', label: 'Client Directory Management', scope: 'Super Admin Only' },
    { module: 'contact_inquiries', label: 'Contact & Enquiries Inbox', scope: 'Super Admin Only' },
    { module: 'demo_media_library', label: 'All Pictures & Videos Management', scope: 'Super Admin Only' },
    { module: 'data_management', label: 'Data Management Hub (CMS, Governance & Exports)', scope: 'Super Admin Only' },
    { module: 'skills_manager', label: 'Tools & Skills Management', scope: 'Super Admin Only' },
    { module: 'careers_manager', label: 'Careers Management', scope: 'Super Admin Only' },
    { module: 'admin_accounts', label: 'Admin Account Management', scope: 'Super Admin Only' },
    { module: 'admin_permissions', label: 'Role & Permission Management', scope: 'Super Admin Only' },
    { module: 'site_settings', label: 'Website Settings', scope: 'Super Admin Only' },
    { module: 'seo_legal', label: 'Global SEO Management', scope: 'Super Admin Only' },
    { module: 'database_storage', label: 'Database & Storage Management', scope: 'Super Admin Only' },
    { module: 'activity_logs', label: 'Global Activity Logs', scope: 'Super Admin Only' },
    { module: 'security_audit', label: 'Security Audit Console', scope: 'Super Admin Only' },
    { module: 'dept_dashboard', label: 'Department Dashboard', scope: 'Dept Scoped' },
    { module: 'dept_assigned_projects', label: 'Assigned Projects (Scoped)', scope: 'Dept Scoped' },
    { module: 'dept_marketing_tasks', label: 'Assigned Marketing Tasks', scope: 'Dept Scoped' },
    { module: 'dept_security_tasks', label: 'Security Tasks', scope: 'Dept Scoped' },
    { module: 'dept_assigned_orders', label: 'Client Orders (Accept/Reject/Progress)', scope: 'Dept Scoped' },
    { module: 'dept_client_messages', label: 'Client Messaging & Notifications', scope: 'Dept Scoped' },
    { module: 'dept_assigned_deliverables', label: 'Client Deliverables Publisher', scope: 'Dept Scoped' },
    { module: 'dept_task_status', label: 'Task Status', scope: 'Dept Scoped' },
    { module: 'dept_profile', label: 'Department Profile (Read-Only Role)', scope: 'Dept Scoped' },
  ];

  const roles: StudioAdminRole[] = [
    'super_admin',
    'creative_admin',
    'marketing_admin',
    'project_admin',
  ];

  return (
    <div className="space-y-6 text-[#111111]">
      <div className="bg-white border border-gray-200 rounded-xl p-5">
        <h2 className="text-lg font-bold text-[#111111] flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-[#164BFF]" />
          <span>Role &amp; Permission Enforcement Matrix</span>
        </h2>
        <p className="text-xs text-gray-500 mt-0.5">
          Enforced identically across UI navigation, direct URL route guards, PostgreSQL Row-Level Security (Migrations 017 &amp; 018), and <code className="font-mono">public.can_access_admin_module()</code>.
        </p>
      </div>

      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#050814] text-white text-[11px] font-mono uppercase">
                <th className="py-3 px-4">Module</th>
                <th className="py-3 px-4">Scope</th>
                <th className="py-3 px-3 text-center">Madhu (Super)</th>
                <th className="py-3 px-3 text-center">Jibon (Creative)</th>
                <th className="py-3 px-3 text-center">Rocky (Marketing)</th>
                <th className="py-3 px-3 text-center">Bayazid (PM/Sec)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {rows.map((r) => (
                <tr key={r.module} className="hover:bg-gray-50">
                  <td className="py-2.5 px-4 font-semibold text-[#111111]">{r.label}</td>
                  <td className="py-2.5 px-4 font-mono text-[11px] text-gray-500">{r.scope}</td>
                  {roles.map((role) => {
                    const allowed = canAdminRoleAccessModule(role, r.module);
                    return (
                      <td key={role} className="py-2.5 px-3 text-center">
                        {allowed ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 inline-block" />
                        ) : (
                          <XCircle className="w-4 h-4 text-gray-300 inline-block" />
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// -----------------------------------------------------------------------------
// 3. SUPER ADMIN EXCLUSIVE: DATABASE & STORAGE MANAGEMENT
// -----------------------------------------------------------------------------
export function SuperAdminDatabaseStorageView() {
  const [tableStats, setTableStats] = useState<
    Array<{ table: string; count: number | null; status: 'ok' | 'missing' }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [exportingBackup, setExportingBackup] = useState(false);
  const [backupMessage, setBackupMessage] = useState<{ type: 'ok' | 'err'; msg: string } | null>(
    null
  );

  const monitoredTables = [
    'site_settings',
    'site_languages',
    'services',
    'projects',
    'team_members',
    'promotional_campaigns',
    'service_orders',
    'specialist_bookings',
    'contact_enquiries',
    'testimonials',
    'careers',
    'media_assets',
    'department_tasks',
    'agency_admin_roles',
    'activity_logs',
    'admin_auth_events',
  ];

  const storageBuckets = [
    { name: 'website-media', visibility: 'Public Read · All 4 Admins (projects/services/deliverables) · system/brand/hero/team Super Admin Protected' },
    { name: 'public-assets', visibility: 'Public Read · All 4 Admins Content Media · system/brand/hero/team Super Admin Protected' },
    { name: 'project-covers', visibility: 'Public Read · All 4 Admins Project Cover Upload & Replace' },
    { name: 'project-gallery', visibility: 'Public Read · All 4 Admins Project Gallery Upload & Manage' },
    { name: 'project-videos', visibility: 'Public Read · All 4 Admins Project Video Upload & Manage' },
    { name: 'enquiry-attachments', visibility: 'Private (public=false) · Intake Upload · Super Admin Exclusive Signed-URL Read/Delete' },
    { name: 'career-resumes', visibility: 'Private (public=false) · Intake Upload · Super Admin Exclusive Signed-URL Read/Delete' },
    { name: 'private-attachments', visibility: 'Private (public=false) · Intake Upload · Super Admin / Scoped Orders Signed-URL' },
    { name: 'private-documents', visibility: 'Private (public=false) · Super Admin Exclusive Management' },
  ];

  const inspectDatabase = useCallback(async () => {
    setLoading(true);
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return;
    }
    const client = supabase;

    const results = await Promise.all(
      monitoredTables.map(async (table) => {
        try {
          const { count, error } = await client
            .from(table)
            .select('*', { count: 'exact', head: true });
          if (error) return { table, count: null, status: 'missing' as const };
          return { table, count: count ?? 0, status: 'ok' as const };
        } catch {
          return { table, count: null, status: 'missing' as const };
        }
      })
    );
    setTableStats(results);
    setLoading(false);
  }, []);

  useEffect(() => {
    void inspectDatabase();
  }, [inspectDatabase]);

  const handleExportCmsBackup = async () => {
    setBackupMessage(null);
    if (!isSupabaseConfigured || !supabase) {
      setBackupMessage({ type: 'err', msg: 'Supabase client is not configured.' });
      return;
    }
    setExportingBackup(true);
    try {
      // Strictly export non-secret CMS & configuration tables (excludes auth tokens, secrets, & private customer PII)
      const exportTables = [
        'site_settings',
        'site_languages',
        'services',
        'projects',
        'team_members',
        'promotional_campaigns',
        'careers',
        'faqs',
      ];
      const snapshot: Record<string, unknown> = {
        schema: 'nitrox_cms_backup_v1',
        exported_at: new Date().toISOString(),
        excluded_sensitive_tables: [
          'auth.users',
          'agency_admin_roles',
          'service_orders',
          'specialist_bookings',
          'contact_enquiries',
          'admin_auth_events',
        ],
        tables: {} as Record<string, unknown[]>,
      };

      const tablesObj = snapshot.tables as Record<string, unknown[]>;
      for (const tbl of exportTables) {
        const { data, error } = await supabase.from(tbl).select('*').limit(500);
        if (!error && Array.isArray(data)) {
          tablesObj[tbl] = data;
        }
      }

      const blob = new Blob([JSON.stringify(snapshot, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `nitrox-cms-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      await logStudioActivity('export', 'cms_backup', 'snapshot', {
        table_count: Object.keys(tablesObj).length,
      });
      if (isTableAvailableInLiveDb('admin_auth_events')) {
        try {
          const { error: evErr } = await supabase.from('admin_auth_events').insert({
            event_type: 'backup_exported',
            details: { table_count: Object.keys(tablesObj).length },
          });
          if (evErr && (evErr.code === '42P01' || evErr.code === 'PGRST205')) {
            markTableMissingInLiveDb('admin_auth_events');
          }
        } catch {
          // non-fatal
        }
      }

      setBackupMessage({
        type: 'ok',
        msg: `Downloaded sanitized CMS backup snapshot (${Object.keys(tablesObj).length} tables; private customer PII and auth secrets excluded).`,
      });
    } catch (err) {
      setBackupMessage({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Failed to generate CMS backup.',
      });
    } finally {
      setExportingBackup(false);
    }
  };

  return (
    <div className="space-y-6 text-[#111111]">
      <div className="bg-white border border-gray-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#111111] flex items-center gap-2">
            <Database className="w-5 h-5 text-[#164BFF]" />
            <span>Database &amp; Storage Management</span>
          </h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Live PostgreSQL table counts, private/public Storage bucket rules, SQL migrations (`014`–`027`), and backup recovery tools.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={exportingBackup}
            onClick={() => void handleExportCmsBackup()}
            className="px-3.5 py-2 rounded-lg bg-[#164BFF] hover:bg-[#0E35C4] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#B7FF00]" />
            <span>{exportingBackup ? 'Exporting...' : 'Export CMS Backup (JSON)'}</span>
          </button>
          <button
            type="button"
            onClick={() => void inspectDatabase()}
            className="px-3.5 py-2 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Re-Scan Tables</span>
          </button>
        </div>
      </div>

      {backupMessage && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center gap-2 ${
            backupMessage.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {backupMessage.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{backupMessage.msg}</span>
        </div>
      )}

      {loading && tableStats.length === 0 ? (
        <AdminCardsGridSkeleton
          count={6}
          columnsClass="grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
          testId="nitrox-skeleton-superadmin-db"
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {tableStats.map((st) => (
          <div
            key={st.table}
            className="bg-white border border-gray-200 rounded-xl p-4 flex items-center justify-between"
          >
            <div>
              <p className="font-mono text-xs font-bold text-[#111111]">public.{st.table}</p>
              <p className="text-[11px] text-gray-500 mt-0.5">
                {st.status === 'ok' ? 'RLS Protected · Online' : 'Run Migrations 026–027'}
              </p>
            </div>
            <span
              className={`px-2.5 py-1 rounded-lg font-mono text-xs font-bold ${
                st.status === 'ok'
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border border-amber-200'
              }`}
            >
              {st.status === 'ok' ? st.count : 'Pending'}
            </span>
          </div>
          ))}
        </div>
      )}

      <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-3">
        <h3 className="text-sm font-bold text-[#111111] flex items-center gap-2">
          <HardDrive className="w-4 h-4 text-[#164BFF]" />
          <span>Storage Buckets &amp; Private Access Controls</span>
        </h3>
        <div className="divide-y divide-gray-200 text-xs">
          {storageBuckets.map((b) => (
            <div key={b.name} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <code className="font-mono font-bold text-[#111111]">{b.name}</code>
              <span className="text-gray-600">{b.visibility}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-[#050814] text-white rounded-xl p-5 border border-[#164BFF]/40 space-y-2 text-xs">
        <h3 className="text-sm font-bold text-[#B7FF00] flex items-center gap-2">
          <Server className="w-4 h-4" />
          <span>Disaster Recovery &amp; Point-in-Time Restore (PITR) Checklist</span>
        </h3>
        <ul className="space-y-1.5 text-white/80 list-disc pl-5 leading-relaxed">
          <li>Keep Supabase automated daily backups (or PITR on Pro) enabled under Supabase Dashboard → Database → Backups.</li>
          <li>Store exported sanitized CMS JSON snapshots in encrypted offline storage before major content or migration updates.</li>
          <li>All schema migrations (<code className="font-mono text-[#B7FF00]">001</code> through <code className="font-mono text-[#B7FF00]">027</code>) are versioned in <code className="font-mono text-[#B7FF00]">supabase/migrations/</code> and written idempotently so database structure and RLS policies can be restored cleanly without data loss.</li>
        </ul>
      </div>
    </div>
  );
}

// -----------------------------------------------------------------------------
// 4. SUPER ADMIN EXCLUSIVE: SECURITY AUDIT CONSOLE
// -----------------------------------------------------------------------------
export function SuperAdminSecurityAuditView({
  userEmail,
  userId,
}: {
  userEmail?: string;
  userId?: string;
}) {
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [authEvents, setAuthEvents] = useState<
    Array<{
      id: string;
      event_type: string;
      attempted_email?: string | null;
      created_at: string;
      details?: Record<string, unknown>;
    }>
  >([]);
  const [rlsRows, setRlsRows] = useState<
    Array<{ table_name: string; rls_enabled: boolean; policy_count: number }>
  >([]);
  const [rpcStatus, setRpcStatus] = useState<'checking' | 'active' | 'pending'>('checking');
  const [rlsRpcActive, setRlsRpcActive] = useState(false);
  const showAuditSkeleton = useDelayedSkeleton(rpcStatus === 'checking', 160);

  const runLiveChecks = useCallback(async () => {
    setRpcStatus('checking');
    const [recentLogs] = await Promise.all([fetchRecentActivityLogs(25)]);
    setLogs(recentLogs);

    if (isSupabaseConfigured && supabase) {
      try {
        const shouldQueryAuthEvents = isTableAvailableInLiveDb('admin_auth_events');
        const [modRes, authRes, rlsRes] = await Promise.all([
          supabase.rpc('can_access_admin_module', { module_key: 'security_audit' }),
          shouldQueryAuthEvents
            ? supabase
                .from('admin_auth_events')
                .select('id, event_type, attempted_email, created_at, details')
                .order('created_at', { ascending: false })
                .limit(20)
            : Promise.resolve({ data: null, error: null }),
          supabase.rpc('verify_nitrox_rls_posture'),
        ]);

        if (!modRes.error && modRes.data === true) {
          setRpcStatus('active');
        } else {
          setRpcStatus('pending');
        }

        if (authRes.error && (authRes.error.code === '42P01' || authRes.error.code === 'PGRST205')) {
          markTableMissingInLiveDb('admin_auth_events');
        } else if (!authRes.error && Array.isArray(authRes.data)) {
          setAuthEvents(authRes.data as typeof authEvents);
        }

        if (!rlsRes.error && Array.isArray(rlsRes.data)) {
          setRlsRows(rlsRes.data as typeof rlsRows);
          setRlsRpcActive(true);
        } else {
          setRlsRpcActive(false);
        }
        return;
      } catch {
        // ignore gracefully
      }
    }
    setRpcStatus('pending');
  }, []);

  useEffect(() => {
    void runLiveChecks();
  }, [runLiveChecks]);

  // Deterministic non-destructive runtime self-tests evaluated live
  const selfChecks = [
    {
      label: `Department Admins blocked from all ${SUPER_ADMIN_EXCLUSIVE_MODULES.length} Main Super Admin exclusive modules`,
      passed: (['creative_admin', 'marketing_admin', 'project_admin'] as StudioAdminRole[]).every(
        (role) => SUPER_ADMIN_EXCLUSIVE_MODULES.every((m) => !canAdminRoleAccessModule(role, m))
      ),
    },
    {
      label: 'Direct URL access (/studio/site_settings, /admin/super-admin) blocked for Dept Admins',
      passed: (['creative_admin', 'marketing_admin', 'project_admin'] as StudioAdminRole[]).every(
        (role) =>
          !evaluateAdminRouteGuard({
            currentPath: '/studio/site_settings',
            verifiedRole: role,
            serverVerified: true,
          }).allowed &&
          !evaluateAdminRouteGuard({
            currentPath: '/admin/super-admin',
            verifiedRole: role,
            serverVerified: true,
          }).allowed
      ),
    },
    {
      label: 'Self-role escalation & Super Admin self-demotion blocked',
      passed:
        isSelfRoleEscalationAttempt({
          actorRole: 'creative_admin',
          actorUserId: 'u-jibon',
          targetUserId: 'u-jibon',
          nextRole: 'super_admin',
        }) &&
        isSelfRoleEscalationAttempt({
          actorRole: 'super_admin',
          actorUserId: 'u-madhu',
          targetUserId: 'u-madhu',
          nextRole: 'project_admin',
        }),
    },
    {
      label: 'Open redirects & unsafe URL schemes (javascript:, //evil.com) rejected',
      passed:
        sanitizeNavigationUrl('javascript:alert(1)', { allowExternal: true }) === null &&
        sanitizeNavigationUrl('//evil.example/phish', { allowExternal: true }) === null,
    },
    {
      label: 'Outbound fetch guard blocks loopback & cloud metadata (169.254.169.254)',
      passed:
        !validateOutboundHttpUrl('http://169.254.169.254/latest/meta-data/').safe &&
        !validateOutboundHttpUrl('https://127.0.0.1/admin').safe &&
        validateOutboundHttpUrl('https://yoazcgwmbxsswtsyuhug.supabase.co/storage/v1/object/public/website-media/a.png').safe,
    },
    {
      label: 'File upload magic-byte inspector rejects disguised executable payloads',
      passed:
        !verifyFileMagicBytes(new Uint8Array([0x4d, 0x5a, 0x90, 0x00]), 'png').valid &&
        verifyFileMagicBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), 'png').valid,
    },
  ];

  return (
    <div className="space-y-6 text-[#111111]">
      <div className="bg-[#050814] text-white rounded-2xl p-6 border border-[#164BFF]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase text-[#B7FF00]">
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Main Super Admin Security Center</span>
          </div>
          <h2 className="font-display text-xl font-bold mt-1">
            MFA, RLS Verification, API Inventory &amp; Threat Monitoring
          </h2>
          <p className="text-xs text-white/75 mt-1">
            Server RPC Status:{' '}
            <strong className="text-[#B7FF00]">
              {rpcStatus === 'active'
                ? 'Active (PostgreSQL RBAC verified)'
                : rpcStatus === 'checking'
                ? 'Checking...'
                : 'Ready — Run Migrations 017, 026 & 027 in Supabase SQL Editor to activate live RPCs'}
            </strong>
          </p>
        </div>
        <button
          type="button"
          onClick={() => void runLiveChecks()}
          className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5 self-start sm:self-center cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5 text-[#B7FF00]" />
          <span>Re-Run Security Audit</span>
        </button>
      </div>

      {/* Admin TOTP MFA Enrollment & Factor Management */}
      <AdminMfaSettingsPanel userEmail={userEmail} userId={userId} />

      {/* Deterministic Non-Destructive Security Control Self-Tests */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {selfChecks.map((check) => (
          <div
            key={check.label}
            className="bg-white border border-gray-200 rounded-xl p-4 flex items-start gap-3 text-xs"
          >
            {check.passed ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            )}
            <div>
              <p className="font-bold text-[#111111]">{check.label}</p>
              <p className="text-[11px] text-emerald-700 font-mono mt-0.5">
                {check.passed ? 'VERIFIED PASS' : 'CHECK FAILED'}
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* Live PostgreSQL RLS Posture Verification (Migration 027) */}
      <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-[#111111] flex items-center gap-2">
            <Database className="w-4 h-4 text-[#164BFF]" />
            <span>Supabase Row-Level Security (RLS) Live Posture</span>
          </h3>
          <span
            className={`px-2.5 py-1 rounded-lg font-mono text-[10.5px] font-bold ${
              rlsRpcActive
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'bg-amber-50 text-amber-800 border border-amber-200'
            }`}
          >
            {rlsRpcActive
              ? `${rlsRows.length} Public Tables Audited`
              : 'Run Migration 027 to enable live RLS RPC'}
          </span>
        </div>

        {rpcStatus === 'checking' ? (
          showAuditSkeleton ? (
            <AdminTableSkeleton rows={4} columns={3} testId="nitrox-skeleton-superadmin-rls" />
          ) : (
            <SectionPendingPlaceholder minHeightClass="min-h-[120px]" />
          )
        ) : rlsRpcActive && rlsRows.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
            {rlsRows.map((row) => (
              <div
                key={row.table_name}
                className="p-3 rounded-lg bg-[#FAFAFA] border border-gray-200 flex items-center justify-between gap-2"
              >
                <span className="font-mono font-bold text-[#111111] truncate">
                  {row.table_name}
                </span>
                <span
                  className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold shrink-0 ${
                    row.rls_enabled && row.policy_count > 0
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-red-100 text-red-700'
                  }`}
                >
                  {row.rls_enabled ? `RLS ON (${row.policy_count})` : 'RLS OFF'}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-gray-500">
            Execute <code className="font-mono">supabase/migrations/027_advanced_security_audit_and_rls_verification.sql</code> in Supabase SQL Editor to inspect live table-level RLS enablement and policy counts directly from PostgreSQL.
          </p>
        )}
      </div>

      {/* Complete API, RPC & Storage Endpoint Security Inventory */}
      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-xs">
        <div className="p-4 border-b border-gray-200 flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#111111] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#164BFF]" />
            <span>Complete API, RPC &amp; Storage Endpoint Inventory ({NITROX_API_ENDPOINT_INVENTORY.length})</span>
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#FAFAFA] border-b border-gray-200 text-[10.5px] font-mono uppercase text-gray-500">
                <th className="py-2.5 px-4">Resource / Endpoint</th>
                <th className="py-2.5 px-3">Type</th>
                <th className="py-2.5 px-3">Access Boundary</th>
                <th className="py-2.5 px-4">Active Protection</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {NITROX_API_ENDPOINT_INVENTORY.map((item) => (
                <tr key={item.resource} className="hover:bg-gray-50">
                  <td className="py-2.5 px-4 font-mono text-[11px] font-bold text-[#111111]">
                    {item.resource}
                  </td>
                  <td className="py-2.5 px-3 text-gray-600">{item.kind}</td>
                  <td className="py-2.5 px-3">
                    <span className="px-2 py-0.5 rounded bg-blue-50 text-[#164BFF] font-mono text-[10px] font-bold">
                      {item.accessBoundary}
                    </span>
                  </td>
                  <td className="py-2.5 px-4 text-gray-600">{item.protection}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Live Auth & Security Event Monitoring (public.admin_auth_events) */}
      <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-3">
        <h3 className="text-sm font-bold text-[#111111] flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-[#164BFF]" />
          <span>Auth &amp; Security Event Monitor ({authEvents.length})</span>
        </h3>
        {rpcStatus === 'checking' ? (
          showAuditSkeleton ? (
            <AdminTableSkeleton rows={4} columns={3} testId="nitrox-skeleton-superadmin-auth-events" />
          ) : (
            <SectionPendingPlaceholder minHeightClass="min-h-[100px]" />
          )
        ) : authEvents.length === 0 ? (
          <p className="text-xs text-gray-500">
            No auth security events recorded yet (failed logins, lockouts, MFA verifications, and idle session expirations appear here once Migration 026/027 is active).
          </p>
        ) : (
          <div className="divide-y divide-gray-200 text-xs">
            {authEvents.map((ev) => (
              <div
                key={ev.id}
                className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase ${
                      ev.event_type.includes('failed') ||
                      ev.event_type.includes('limited') ||
                      ev.event_type.includes('unauthorized')
                        ? 'bg-red-50 text-red-700 border border-red-200'
                        : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    }`}
                  >
                    {ev.event_type}
                  </span>
                  {ev.attempted_email && (
                    <span className="font-mono text-gray-700">{ev.attempted_email}</span>
                  )}
                </div>
                <span className="font-mono text-[11px] text-gray-400">
                  {new Date(ev.created_at).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Recent Administrative Activity Logs */}
      <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-3">
        <h3 className="text-sm font-bold text-[#111111] flex items-center gap-2">
          <Activity className="w-4 h-4 text-[#164BFF]" />
          <span>Recent Security &amp; Admin Activity Logs ({logs.length})</span>
        </h3>
        {rpcStatus === 'checking' ? (
          showAuditSkeleton ? (
            <AdminTableSkeleton rows={4} columns={3} testId="nitrox-skeleton-superadmin-audit-logs" />
          ) : (
            <SectionPendingPlaceholder minHeightClass="min-h-[120px]" />
          )
        ) : logs.length === 0 ? (
          <p className="text-xs text-gray-500">No administrative audit events logged yet.</p>
        ) : (
          <div className="divide-y divide-gray-200 text-xs">
            {logs.slice(0, 15).map((log) => (
              <div
                key={log.id}
                className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div>
                  <span className="font-mono font-bold uppercase text-[#164BFF] mr-2">
                    {log.action}
                  </span>
                  <span className="font-semibold text-[#111111]">{log.entity_type}</span>
                  {log.actor_email && (
                    <span className="text-gray-500 ml-2">by {log.actor_email}</span>
                  )}
                </div>
                <span className="font-mono text-[11px] text-gray-400">
                  {new Date(log.created_at).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <p className="text-[11px] text-gray-500 leading-relaxed px-1">
        Note: Security is an ongoing operational discipline—no web application can be guaranteed completely immune to every future threat. Keep Supabase RLS policies active (Migrations 014–027), enable TOTP MFA on all 4 Admin accounts, rotate credentials periodically, and review dependency audits regularly.
      </p>
    </div>
  );
}
