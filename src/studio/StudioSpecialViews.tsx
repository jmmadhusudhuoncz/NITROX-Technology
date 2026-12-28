import React, { useState, useEffect, useCallback } from 'react';
import {
  Wrench,
  FolderKanban,
  Mail,
  Save,
  CheckCircle2,
  AlertCircle,
  Clock,
  Upload,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Users,
  Eye,
  EyeOff,
  RotateCcw,
  Bell,
  ShoppingBag,
  Calendar,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../lib/supabaseClient';
import { useSite } from '../context/SiteContext';
import {
  AdminCardsGridSkeleton,
  AdminKpiGridSkeleton,
  AdminTableSkeleton,
  SectionPendingPlaceholder,
} from '../components/NitroxSkeletons';
import { useDelayedSkeleton } from '../hooks/useDelayedSkeleton';
import {
  fetchRecentActivityLogs,
  fetchAllServiceOrdersAdmin,
  fetchAllSpecialistBookingsAdmin,
  fetchTableRowsWithStatus,
  logStudioActivity,
  DEFAULT_SITE_SETTINGS,
} from '../lib/cmsService';
import {
  fetchAdminClientRequests,
  fetchAdminNotificationLogs,
  retryAdminNotificationLog,
} from '../lib/guestOrderService';
import {
  WEBSITE_MEDIA_BUCKET,
  resolveWebsiteMediaUrl,
  uploadMediaWithFallback,
} from '../utils/storageHelper';
import {
  saveAdaptiveSiteSettings,
  executeAdaptiveUpsert,
} from '../utils/schemaAdapter';
import type {
  SiteSettings,
  OrbitStackSettings,
  ActivityLog,
  CarouselSettings,
  ThemeSettings,
  DevelopmentStep,
  HomeSectionConfigItem,
  ServiceOrder,
  SpecialistBooking,
  ContactEnquiry,
  ClientRequestRecord,
  NotificationDeliveryLog,
} from '../types/database';
import {
  BASELINE_ORBIT_SETTINGS,
  BASELINE_CAROUSEL_SETTINGS,
  BASELINE_THEME_SETTINGS,
  BASELINE_DEVELOPMENT_STEPS,
  BASELINE_PRIVACY_POLICY,
  BASELINE_TERMS_CONDITIONS,
} from '../data/baselineShowcase';
import {
  BASELINE_HOME_SECTIONS_CONFIG,
  resolveHomeSectionsConfig,
  normalizeSimplePortalStatus,
} from '../utils/agencyUpgrade';

// -----------------------------------------------------------------------------
// 1. Home Page 7-Section Manager
// -----------------------------------------------------------------------------
export function HomePageSectionManager({
  onSaved,
}: {
  onSaved: () => Promise<void>;
}) {
  const { settings } = useSite();
  const [sections, setSections] = useState<HomeSectionConfigItem[]>(() =>
    resolveHomeSectionsConfig(settings.home_sections_config)
  );
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(
    null
  );

  useEffect(() => {
    setSections(resolveHomeSectionsConfig(settings.home_sections_config));
  }, [settings.home_sections_config]);

  const handleMove = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= sections.length) return;
    const copy = [...sections];
    const temp = copy[index];
    copy[index] = copy[target];
    copy[target] = temp;
    setSections(
      copy.map((item, idx) => ({
        ...item,
        order: idx + 1,
        number_label: String(idx + 1).padStart(2, '0'),
      }))
    );
  };

  const handleTogglePublished = (id: string) => {
    setSections((prev) =>
      prev.map((s) => (s.id === id ? { ...s, is_published: !s.is_published } : s))
    );
  };

  const handleResetDefault = () => {
    setSections(BASELINE_HOME_SECTIONS_CONFIG.map((s) => ({ ...s })));
    setFeedback({
      type: 'ok',
      msg: 'Restored default 7-section Home Page order. Click "Save & Publish" to apply.',
    });
  };

  const handleSave = async () => {
    setSaving(true);
    setFeedback(null);
    const res = await saveAdaptiveSiteSettings({
      home_sections_config: sections,
      updated_at: new Date().toISOString(),
    });
    setSaving(false);
    if (!res.success) {
      setFeedback({
        type: 'err',
        msg: res.error || 'Failed to save Home Page sections.',
      });
      return;
    }
    await logStudioActivity('update', 'home_sections_config', 'home_page');
    await onSaved();
    setFeedback({
      type: 'ok',
      msg: 'Home Page 7-section order, visibility, and headings published live.',
    });
  };

  return (
    <div className="space-y-6 text-[#111111]">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-gray-200 rounded-xl p-5 shadow-xs">
        <div>
          <h1 className="text-xl font-bold text-[#111111]">
            Home Page Manager — 7 Canonical Sections
          </h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Reorder, edit titles &amp; subtitles, hide or show, and publish all 7 sections on the NITROX Technology Home Page.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleResetDefault}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-xs font-semibold text-gray-700"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Default Order</span>
          </button>
          <a
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-xs font-semibold text-[#111111]"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Preview Home</span>
          </a>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#111111] hover:bg-neutral-800 text-white text-xs font-semibold"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Save & Publish'}</span>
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
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          )}
          <span>{feedback.msg}</span>
        </div>
      )}

      <div className="bg-white border border-gray-200 rounded-xl divide-y divide-gray-200 shadow-xs">
        {sections.map((sec, idx) => {
          const isEditing = editingId === sec.id;
          return (
            <div key={sec.id} className="p-4 space-y-3 hover:bg-gray-50/70 transition">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#111111] text-white font-mono text-xs font-bold">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-[#111111]">
                        {sec.title}
                      </h3>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                          sec.is_published
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                            : 'bg-gray-100 text-gray-500 border border-gray-200'
                        }`}
                      >
                        {sec.is_published ? 'Visible' : 'Hidden'}
                      </span>
                    </div>
                    <p className="text-xs text-gray-500 mt-0.5">{sec.subtitle}</p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleMove(idx, -1)}
                    disabled={idx === 0}
                    className="p-1.5 rounded border border-gray-200 bg-white hover:bg-gray-100 text-gray-700 disabled:opacity-30"
                    title="Move Section Up"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMove(idx, 1)}
                    disabled={idx === sections.length - 1}
                    className="p-1.5 rounded border border-gray-200 bg-white hover:bg-gray-100 text-gray-700 disabled:opacity-30"
                    title="Move Section Down"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setEditingId(isEditing ? null : sec.id)
                    }
                    className="px-2.5 py-1.5 rounded border border-gray-300 bg-[#F5F5F5] hover:bg-gray-200 text-xs font-semibold text-[#111111]"
                  >
                    {isEditing ? 'Close' : 'Edit'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTogglePublished(sec.id)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded border text-xs font-semibold ${
                      sec.is_published
                        ? 'border-gray-300 bg-white text-gray-700 hover:bg-gray-100'
                        : 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                    }`}
                  >
                    {sec.is_published ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>Hide</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        <span>Show</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {isEditing && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-gray-200 bg-[#F5F5F5] p-3.5 rounded-lg">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      Section Heading
                    </label>
                    <input
                      type="text"
                      value={sec.title}
                      onChange={(e) =>
                        setSections((prev) =>
                          prev.map((item) =>
                            item.id === sec.id
                              ? { ...item, title: e.target.value }
                              : item
                          )
                        )
                      }
                      className="w-full px-3 py-1.5 bg-white border border-gray-300 rounded-lg text-xs text-[#111111]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      CTA Button Label
                    </label>
                    <input
                      type="text"
                      value={sec.cta_label || ''}
                      onChange={(e) =>
                        setSections((prev) =>
                          prev.map((item) =>
                            item.id === sec.id
                              ? { ...item, cta_label: e.target.value }
                              : item
                          )
                        )
                      }
                      className="w-full px-3 py-1.5 bg-white border border-gray-300 rounded-lg text-xs text-[#111111]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      Section Subtitle / Description
                    </label>
                    <input
                      type="text"
                      value={sec.subtitle || ''}
                      onChange={(e) =>
                        setSections((prev) =>
                          prev.map((item) =>
                            item.id === sec.id
                              ? { ...item, subtitle: e.target.value }
                              : item
                          )
                        )
                      }
                      className="w-full px-3 py-1.5 bg-white border border-gray-300 rounded-lg text-xs text-[#111111]"
                    />
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// -----------------------------------------------------------------------------
// 2. Client Management View (Sidebar #10)
// -----------------------------------------------------------------------------
export function ClientManagementView({
  onSelectModule,
}: {
  onSelectModule: (moduleId: string) => void;
}) {
  const [guestRequests, setGuestRequests] = useState<ClientRequestRecord[]>([]);
  const [orders, setOrders] = useState<ServiceOrder[]>([]);
  const [bookings, setBookings] = useState<SpecialistBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const showSkeleton = useDelayedSkeleton(loading, 160);

  const loadData = useCallback(async () => {
    setLoading(true);
    const [gList, oList, bList] = await Promise.all([
      fetchAdminClientRequests(),
      fetchAllServiceOrdersAdmin(),
      fetchAllSpecialistBookingsAdmin(),
    ]);
    setGuestRequests(gList);
    setOrders(oList);
    setBookings(bList);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const clientsMap = new Map<
    string,
    {
      email: string;
      name: string;
      phone: string;
      company: string;
      orderCount: number;
      activeProjects: number;
      bookingCount: number;
      lastActivity: string;
    }
  >();

  for (const r of guestRequests) {
    const email = (r.client_email || '').trim().toLowerCase();
    if (!email) continue;
    const existing = clientsMap.get(email) || {
      email,
      name: r.client_name || 'Guest Client',
      phone: r.client_phone || '—',
      company: r.company_name || '—',
      orderCount: 0,
      activeProjects: 0,
      bookingCount: 0,
      lastActivity: r.created_at,
    };
    if (r.request_type === 'specialist_booking') {
      existing.bookingCount += 1;
    } else {
      existing.orderCount += 1;
    }
    if (r.current_status === 'Approved' || r.current_status === 'In Progress') {
      existing.activeProjects += 1;
    }
    if (new Date(r.created_at) > new Date(existing.lastActivity)) {
      existing.lastActivity = r.created_at;
    }
    clientsMap.set(email, existing);
  }

  for (const o of orders) {
    const email = (o.client_email || '').trim().toLowerCase();
    if (!email) continue;
    const existing = clientsMap.get(email) || {
      email,
      name: o.client_name || 'Client',
      phone: o.client_phone || '—',
      company: o.client_company || '—',
      orderCount: 0,
      activeProjects: 0,
      bookingCount: 0,
      lastActivity: o.created_at,
    };
    existing.orderCount += 1;
    const statusLabel = normalizeSimplePortalStatus(o.status, o.quotation_status);
    if (statusLabel === 'In Progress' || statusLabel === 'Confirmed') {
      existing.activeProjects += 1;
    }
    if (new Date(o.created_at) > new Date(existing.lastActivity)) {
      existing.lastActivity = o.created_at;
    }
    clientsMap.set(email, existing);
  }

  for (const b of bookings) {
    const email = (b.client_email || '').trim().toLowerCase();
    if (!email) continue;
    const existing = clientsMap.get(email) || {
      email,
      name: b.client_name || 'Client',
      phone: b.client_phone || '—',
      company: b.company_name || '—',
      orderCount: 0,
      activeProjects: 0,
      bookingCount: 0,
      lastActivity: b.created_at,
    };
    existing.bookingCount += 1;
    if (new Date(b.created_at) > new Date(existing.lastActivity)) {
      existing.lastActivity = b.created_at;
    }
    clientsMap.set(email, existing);
  }

  const clientList = Array.from(clientsMap.values());

  return (
    <div className="space-y-6 text-[#111111]">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-gray-200 rounded-xl p-5 shadow-xs">
        <div>
          <h1 className="text-xl font-bold text-[#111111]">Client Management</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Directory of agency clients aggregated from guest service orders, bookings, and custom project requests.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onSelectModule('orders_manager')}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#111111] text-white text-xs font-semibold"
        >
          <ShoppingBag className="w-4 h-4" />
          <span>Open Orders &amp; Bookings</span>
        </button>
      </div>

      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-xs">
        {loading ? (
          showSkeleton ? (
            <div className="p-4">
              <AdminTableSkeleton rows={6} columns={6} testId="nitrox-skeleton-admin-clients" />
            </div>
          ) : (
            <SectionPendingPlaceholder minHeightClass="min-h-[240px]" />
          )
        ) : clientList.length === 0 ? (
          <div className="p-8 text-center text-xs text-gray-500">
            No client orders or bookings yet. When clients submit a request on{' '}
            <code className="font-mono text-[#111111]">/order</code>, their details appear here automatically.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-gray-200 bg-[#F5F5F5] text-gray-600 uppercase text-[11px] font-semibold">
                  <th className="py-3 px-4">Client Name</th>
                  <th className="py-3 px-4">Email &amp; Phone</th>
                  <th className="py-3 px-4">Company</th>
                  <th className="py-3 px-4">Total Orders</th>
                  <th className="py-3 px-4">Active Projects</th>
                  <th className="py-3 px-4">Bookings</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {clientList.map((c) => (
                  <tr key={c.email} className="hover:bg-gray-50">
                    <td className="py-3 px-4 font-bold text-[#111111]">{c.name}</td>
                    <td className="py-3 px-4">
                      <div className="font-mono text-gray-800">{c.email}</div>
                      <div className="text-gray-500">{c.phone}</div>
                    </td>
                    <td className="py-3 px-4 text-gray-700">{c.company}</td>
                    <td className="py-3 px-4 font-bold text-[#111111]">{c.orderCount}</td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-semibold">
                        {c.activeProjects}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-gray-700">{c.bookingCount}</td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onSelectModule('orders_manager')}
                        className="px-3 py-1 rounded border border-gray-300 bg-[#F5F5F5] hover:bg-[#111111] text-[#111111] hover:text-white font-semibold"
                      >
                        Manage Orders
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

// -----------------------------------------------------------------------------
// 3. Notifications Center View (Sidebar #16)
// -----------------------------------------------------------------------------
export function NotificationsCenterView({
  onSelectModule,
}: {
  onSelectModule: (moduleId: string) => void;
}) {
  const [guestRequests, setGuestRequests] = useState<ClientRequestRecord[]>([]);
  const [orders, setOrders] = useState<ServiceOrder[]>([]);
  const [bookings, setBookings] = useState<SpecialistBooking[]>([]);
  const [enquiries, setEnquiries] = useState<ContactEnquiry[]>([]);
  const [notificationLogs, setNotificationLogs] = useState<NotificationDeliveryLog[]>([]);
  const [retryingLogId, setRetryingLogId] = useState<string | null>(null);
  const [notifFeedback, setNotifFeedback] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const showSkeleton = useDelayedSkeleton(loading, 160);

  const loadNotificationsData = useCallback(async () => {
    setLoading(true);
    const [gList, oList, bList, eRes, notifRes] = await Promise.all([
      fetchAdminClientRequests(),
      fetchAllServiceOrdersAdmin(),
      fetchAllSpecialistBookingsAdmin(),
      fetchTableRowsWithStatus<ContactEnquiry>('contact_enquiries', 'created_at', false),
      fetchAdminNotificationLogs(),
    ]);
    setGuestRequests(gList);
    setOrders(oList);
    setBookings(bList);
    setEnquiries(eRes.rows);
    setNotificationLogs(notifRes.logs || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadNotificationsData();
  }, [loadNotificationsData]);

  const handleRetryEmailNotification = async (logId: string) => {
    setRetryingLogId(logId);
    setNotifFeedback(null);
    const res = await retryAdminNotificationLog(logId);
    setRetryingLogId(null);
    setNotifFeedback(
      res.ok
        ? 'Email notification resent to nitroxtechnologybd@gmail.com.'
        : res.error || 'Could not resend email notification.'
    );
    await loadNotificationsData();
  };

  const pendingGuestOrders = guestRequests.filter(
    (r) =>
      r.request_type !== 'specialist_booking' &&
      (r.current_status === 'New Request' || r.current_status === 'Under Review')
  );
  const pendingGuestBookings = guestRequests.filter(
    (r) =>
      r.request_type === 'specialist_booking' &&
      (r.current_status === 'New Request' || r.current_status === 'Under Review')
  );
  const pendingOrders = orders.filter(
    (o) => normalizeSimplePortalStatus(o.status, o.quotation_status) === 'Pending'
  );
  const pendingBookings = bookings.filter((b) => b.status === 'Pending');
  const unreadEnquiries = enquiries.filter((e) => (e.status || 'new') === 'new');

  return (
    <div className="space-y-6 text-[#111111]">
      <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-xs flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-[#111111]">Notifications</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Real-time alerts for new guest orders, bookings, custom projects, and unread contact messages.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#111111] text-white text-xs font-semibold">
          <Bell className="w-3.5 h-3.5" />
          <span>
            {pendingGuestOrders.length +
              pendingGuestBookings.length +
              pendingOrders.length +
              pendingBookings.length +
              unreadEnquiries.length}{' '}
            Pending
          </span>
        </span>
      </div>

      {loading ? (
        showSkeleton ? (
          <AdminCardsGridSkeleton
            count={3}
            columnsClass="grid-cols-1 lg:grid-cols-3"
            testId="nitrox-skeleton-admin-notifications"
          />
        ) : (
          <SectionPendingPlaceholder minHeightClass="min-h-[240px]" />
        )
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Pending Orders & Custom Requests */}
          <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-3 shadow-xs">
            <div className="flex items-center justify-between border-b border-gray-100 pb-2.5">
              <h2 className="text-sm font-bold text-[#111111] flex items-center gap-2">
                <ShoppingBag className="w-4 h-4" />
                <span>
                  Pending Orders &amp; Projects ({pendingGuestOrders.length + pendingOrders.length})
                </span>
              </h2>
              <button
                type="button"
                onClick={() => onSelectModule('orders_manager')}
                className="text-xs font-semibold text-[#111111] hover:underline"
              >
                View All
              </button>
            </div>
            {pendingGuestOrders.length + pendingOrders.length === 0 ? (
              <p className="text-xs text-gray-500 py-4">No pending service orders.</p>
            ) : (
              <>
                {pendingGuestOrders.slice(0, 4).map((g) => (
                  <div
                    key={g.id}
                    onClick={() => onSelectModule('orders_manager')}
                    className="p-3 rounded-lg bg-[#F5F5F5] hover:bg-gray-200/70 cursor-pointer space-y-1 text-xs"
                  >
                    <div className="flex items-center justify-between font-bold text-[#111111]">
                      <span>{g.reference_code}</span>
                      <span className="text-[10px] font-mono text-amber-700 bg-amber-100 px-2 py-0.5 rounded">
                        {g.current_status}
                      </span>
                    </div>
                    <p className="font-medium text-gray-800 truncate">
                      {g.project_title || g.service_category || 'Custom Request'}
                    </p>
                    <p className="text-gray-500 truncate">
                      {g.client_name} • {g.contact_preference}
                    </p>
                  </div>
                ))}
                {pendingOrders.slice(0, 4).map((o) => (
                  <div
                    key={o.id}
                    onClick={() => onSelectModule('orders_manager')}
                    className="p-3 rounded-lg bg-[#F5F5F5] hover:bg-gray-200/70 cursor-pointer space-y-1 text-xs"
                  >
                    <div className="flex items-center justify-between font-bold text-[#111111]">
                      <span>{o.order_code}</span>
                      <span className="text-[10px] font-mono text-amber-700 bg-amber-100 px-2 py-0.5 rounded">
                        Pending
                      </span>
                    </div>
                    <p className="font-medium text-gray-800 truncate">{o.project_title}</p>
                    <p className="text-gray-500 truncate">
                      {o.client_name} • {o.service_name}
                    </p>
                  </div>
                ))}
              </>
            )}
          </div>

          {/* Pending Specialist Bookings */}
          <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-3 shadow-xs">
            <div className="flex items-center justify-between border-b border-gray-100 pb-2.5">
              <h2 className="text-sm font-bold text-[#111111] flex items-center gap-2">
                <Calendar className="w-4 h-4" />
                <span>Specialist Bookings ({pendingBookings.length})</span>
              </h2>
              <button
                type="button"
                onClick={() => onSelectModule('orders_manager')}
                className="text-xs font-semibold text-[#111111] hover:underline"
              >
                View All
              </button>
            </div>
            {pendingBookings.length === 0 ? (
              <p className="text-xs text-gray-500 py-4">No pending specialist bookings.</p>
            ) : (
              pendingBookings.slice(0, 6).map((b) => (
                <div
                  key={b.id}
                  onClick={() => onSelectModule('orders_manager')}
                  className="p-3 rounded-lg bg-[#F5F5F5] hover:bg-gray-200/70 cursor-pointer space-y-1 text-xs"
                >
                  <div className="flex items-center justify-between font-bold text-[#111111]">
                    <span>{b.booking_code}</span>
                    <span className="text-[10px] font-mono text-amber-700 bg-amber-100 px-2 py-0.5 rounded">
                      {b.status}
                    </span>
                  </div>
                  <p className="font-medium text-gray-800 truncate">
                    {b.specialist_name} — {b.consultation_type}
                  </p>
                  <p className="text-gray-500 truncate">
                    {b.client_name} • {b.preferred_date}
                  </p>
                </div>
              ))
            )}
          </div>

          {/* Unread Contact Messages */}
          <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-3 shadow-xs">
            <div className="flex items-center justify-between border-b border-gray-100 pb-2.5">
              <h2 className="text-sm font-bold text-[#111111] flex items-center gap-2">
                <Mail className="w-4 h-4" />
                <span>Unread Contact Messages ({unreadEnquiries.length})</span>
              </h2>
              <button
                type="button"
                onClick={() => onSelectModule('contact_inquiries')}
                className="text-xs font-semibold text-[#111111] hover:underline"
              >
                View All
              </button>
            </div>
            {unreadEnquiries.length === 0 ? (
              <p className="text-xs text-gray-500 py-4">No unread contact messages.</p>
            ) : (
              unreadEnquiries.slice(0, 6).map((e) => (
                <div
                  key={e.id}
                  onClick={() => onSelectModule('contact_inquiries')}
                  className="p-3 rounded-lg bg-[#F5F5F5] hover:bg-gray-200/70 cursor-pointer space-y-1 text-xs"
                >
                  <div className="flex items-center justify-between font-bold text-[#111111]">
                    <span className="truncate">{e.name}</span>
                    <span className="text-[10px] font-mono text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded">
                      New
                    </span>
                  </div>
                  <p className="font-mono text-gray-600 truncate">{e.email}</p>
                  <p className="text-gray-600 line-clamp-2">{e.message}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Official Gmail Delivery Audit & Retry Panel */}
      <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-3">
          <div>
            <h2 className="text-sm font-bold text-[#111111] flex items-center gap-2">
              <Mail className="w-4 h-4 text-[#164BFF]" />
              <span>Official Admin Email Delivery Logs (nitroxtechnologybd@gmail.com)</span>
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Tracks automated server-side Gmail alerts for guest orders, bookings, custom projects, and inquiries.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadNotificationsData()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-xs font-semibold text-[#111111] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh Logs</span>
          </button>
        </div>

        {notifFeedback && (
          <div className="p-3 rounded-lg bg-[#F4F7FF] border border-[#164BFF]/25 text-xs text-[#111111] font-medium">
            {notifFeedback}
          </div>
        )}

        {notificationLogs.length === 0 ? (
          <p className="text-xs text-gray-500 py-3">
            No official email notification logs recorded yet.
          </p>
        ) : (
          <div className="divide-y divide-gray-100">
            {notificationLogs.slice(0, 20).map((log) => (
              <div
                key={log.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase ${
                        log.status === 'Sent'
                          ? 'bg-emerald-100 text-emerald-800'
                          : log.status === 'Failed'
                          ? 'bg-red-100 text-red-700'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {log.status}
                    </span>
                    <span className="font-bold text-[#111111] truncate">{log.subject}</span>
                  </div>
                  <p className="font-mono text-[11px] text-gray-500 truncate">
                    To: {log.recipient_email} · Ref/ID: {log.reference_code || log.enquiry_id || log.request_id || '—'} · Attempts: {log.attempt_count} ·{' '}
                    {new Date(log.sent_at || log.created_at).toLocaleString()}
                  </p>
                  {log.last_error && (
                    <p className="text-[11px] text-red-600">{log.last_error}</p>
                  )}
                </div>

                {log.status !== 'Sent' && (
                  <button
                    type="button"
                    disabled={retryingLogId === log.id}
                    onClick={() => void handleRetryEmailNotification(log.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#164BFF] hover:bg-[#0E35C4] disabled:opacity-50 text-white text-xs font-semibold shrink-0 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{retryingLogId === log.id ? 'Retrying...' : 'Retry Send'}</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// -----------------------------------------------------------------------------
// 4. Activity Logs View (Sidebar #19)
// -----------------------------------------------------------------------------
export function ActivityLogsView() {
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(true);
  const showSkeleton = useDelayedSkeleton(loading, 160);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    const list = await fetchRecentActivityLogs(50);
    setLogs(list);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  return (
    <div className="space-y-6 text-[#111111]">
      <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-xs flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-[#111111]">Activity Logs</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Chronological audit trail of administrative updates across <code className="font-mono text-[#111111]">public.activity_logs</code>.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadLogs()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-xs font-semibold text-[#111111]"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-xs">
        {loading ? (
          showSkeleton ? (
            <div className="p-4">
              <AdminTableSkeleton rows={8} columns={3} testId="nitrox-skeleton-admin-activity" />
            </div>
          ) : (
            <SectionPendingPlaceholder minHeightClass="min-h-[260px]" />
          )
        ) : logs.length === 0 ? (
          <div className="p-8 text-center text-xs text-gray-500">
            No administrative actions recorded yet.
          </div>
        ) : (
          <div className="divide-y divide-gray-200 text-xs">
            {logs.map((log) => (
              <div
                key={log.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-gray-50"
              >
                <div className="flex items-center gap-2.5">
                  <span className="px-2 py-0.5 rounded bg-[#111111] text-white font-mono text-[10px] font-bold uppercase">
                    {log.action}
                  </span>
                  <span className="font-semibold text-[#111111]">{log.entity_type}</span>
                  {log.entity_id && (
                    <span className="font-mono text-gray-500 text-[11px]">
                      ({log.entity_id})
                    </span>
                  )}
                  {log.actor_email && (
                    <span className="text-gray-500">by {log.actor_email}</span>
                  )}
                </div>
                <span className="font-mono text-[11px] text-gray-500">
                  {new Date(log.created_at).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// -----------------------------------------------------------------------------
// 5. Dashboard Overview (Clean White & Black SaaS KPIs)
// -----------------------------------------------------------------------------
export function DashboardOverview({
  onSelectModule,
}: {
  onSelectModule: (moduleId: string) => void;
}) {
  const { projects, services, mediaAssets, initialLoading } = useSite();
  const [adminMetrics, setAdminMetrics] = useState({
    totalEnquiries: 0,
    unreadMessages: 0,
    totalOrders: 0,
    pendingOrders: 0,
    totalClients: 0,
    openCareers: 0,
  });
  const [recentEnquiries, setRecentEnquiries] = useState<ContactEnquiry[]>([]);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [loadingMetrics, setLoadingMetrics] = useState(true);
  const isStatsLoading = loadingMetrics || initialLoading;
  const showStatsSkeleton = useDelayedSkeleton(isStatsLoading, 160);

  useEffect(() => {
    let active = true;
    const loadCounts = async () => {
      setLoadingMetrics(true);
      try {
        const [guestReqs, ordersList, bookingsList, enqRes, careersRes, recentLogs] =
          await Promise.all([
            fetchAdminClientRequests(),
            fetchAllServiceOrdersAdmin(),
            fetchAllSpecialistBookingsAdmin(),
            fetchTableRowsWithStatus<ContactEnquiry>(
              'contact_enquiries',
              'created_at',
              false
            ),
            fetchTableRowsWithStatus<{ id: string; is_published?: boolean }>(
              'careers',
              'display_order',
              true
            ),
            fetchRecentActivityLogs(10),
          ]);
        if (!active) return;

        const clientEmails = new Set<string>();
        guestReqs.forEach((r) => {
          if (r.client_email) clientEmails.add(r.client_email.toLowerCase());
        });
        ordersList.forEach((o) => {
          if (o.client_email) clientEmails.add(o.client_email.toLowerCase());
        });
        bookingsList.forEach((b) => {
          if (b.client_email) clientEmails.add(b.client_email.toLowerCase());
        });
        enqRes.rows.forEach((e) => {
          if (e.email) clientEmails.add(e.email.toLowerCase());
        });

        const pendingGuestCount = guestReqs.filter(
          (r) => r.current_status === 'New Request' || r.current_status === 'Under Review'
        ).length;
        const pendingCount =
          pendingGuestCount +
          ordersList.filter(
            (o) => normalizeSimplePortalStatus(o.status, o.quotation_status) === 'Pending'
          ).length;
        const unreadCount = enqRes.rows.filter(
          (e) => (e.status || 'new') === 'new'
        ).length;

        setAdminMetrics({
          totalEnquiries: enqRes.rows.length,
          unreadMessages: unreadCount,
          totalOrders: guestReqs.length + ordersList.length,
          pendingOrders: pendingCount,
          totalClients: clientEmails.size,
          openCareers: careersRes.rows.filter((c) => c.is_published !== false)
            .length,
        });
        setRecentEnquiries(enqRes.rows.slice(0, 5));
        setLogs(recentLogs);
      } finally {
        if (active) setLoadingMetrics(false);
      }
    };
    void loadCounts();
    return () => {
      active = false;
    };
  }, []);

  const counts = React.useMemo(
    () => ({
      totalServices: services.length,
      publishedServices: services.filter((s) => s.is_published !== false).length,
      totalProjects: projects.length,
      featuredProjects: projects.filter((p) => Boolean(p.is_featured)).length,
      mediaAssets: mediaAssets.length,
      ...adminMetrics,
    }),
    [services, projects, mediaAssets, adminMetrics]
  );

  const statCards = [
    {
      label: 'Services Catalog',
      value: counts.totalServices,
      sublabel: `${counts.publishedServices} published live`,
      module: 'services_manager',
      icon: Wrench,
      accent: 'text-[#164BFF]',
    },
    {
      label: 'Portfolio Projects',
      value: counts.totalProjects,
      sublabel: `${counts.featuredProjects} featured in showcase`,
      module: 'projects_manager',
      icon: FolderKanban,
      accent: 'text-[#164BFF]',
    },
    {
      label: 'Contact Enquiries',
      value: counts.totalEnquiries,
      sublabel: `${counts.unreadMessages} unread / new`,
      module: 'contact_inquiries',
      icon: Mail,
      accent: counts.unreadMessages > 0 ? 'text-amber-600' : 'text-[#111111]',
    },
    {
      label: 'Service Orders',
      value: counts.totalOrders,
      sublabel: `${counts.pendingOrders} pending review`,
      module: 'orders_manager',
      icon: ShoppingBag,
      accent: 'text-[#111111]',
    },
    {
      label: 'Total Contacts & Clients',
      value: counts.totalClients,
      sublabel: 'Unique verified emails',
      module: 'client_management',
      icon: Users,
      accent: 'text-[#111111]',
    },
    {
      label: 'Careers & Media Assets',
      value: `${counts.openCareers} / ${counts.mediaAssets}`,
      sublabel: 'Open roles / Stored assets',
      module: 'careers_manager',
      icon: Calendar,
      accent: 'text-[#111111]',
    },
  ];

  return (
    <div className="space-y-6 text-[#111111]" data-testid="studio-dashboard-overview">
      {/* Primary KPI Grid */}
      {isStatsLoading ? (
        showStatsSkeleton ? (
          <AdminKpiGridSkeleton
            count={6}
            columnsClass="grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
            testId="nitrox-skeleton-admin-dashboard-kpi"
          />
        ) : (
          <SectionPendingPlaceholder minHeightClass="min-h-[240px]" />
        )
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {statCards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.label}
                type="button"
                onClick={() => onSelectModule(card.module)}
                className="text-left p-5 rounded-xl bg-white border border-gray-200 hover:border-[#164BFF] transition shadow-xs group cursor-pointer"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-gray-500">
                    {card.label}
                  </span>
                  <Icon className={`w-4 h-4 ${card.accent}`} />
                </div>
                <div className="text-3xl font-bold text-[#111111] font-mono tabular-nums">
                  {card.value}
                </div>
                <p className="text-[11px] text-gray-500 mt-1 group-hover:text-[#164BFF] transition-colors">
                  {card.sublabel}
                </p>
              </button>
            );
          })}
        </div>
      )}

      {/* Direct CRUD Module Launchpad */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            id: 'services_manager',
            title: 'Manage Services',
            desc: 'Create, edit, publish & reorder services',
          },
          {
            id: 'projects_manager',
            title: 'Manage Projects',
            desc: 'Update case studies, media & stacks',
          },
          {
            id: 'contact_inquiries',
            title: 'Manage Enquiries',
            desc: 'Triage leads, log notes & export CSV',
          },
          {
            id: 'careers_manager',
            title: 'Manage Careers',
            desc: 'Publish open roles & hiring pipelines',
          },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectModule(item.id)}
            className="text-left p-4 rounded-xl bg-[#F9FAFB] hover:bg-[#111111] hover:text-white border border-gray-200 transition group cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold">{item.title}</span>
              <ExternalLink className="w-3.5 h-3.5 text-gray-400 group-hover:text-[#B7FF00]" />
            </div>
            <p className="text-[11px] text-gray-500 group-hover:text-gray-300 mt-1">
              {item.desc}
            </p>
          </button>
        ))}
      </div>

      {/* Bottom Split: Incoming Enquiries Queue + Recent Admin Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-gray-200 rounded-xl p-6 space-y-4 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#111111] flex items-center gap-2">
              <Mail className="w-4 h-4 text-[#164BFF]" />
              <span>Latest Contact Enquiries</span>
            </h2>
            <button
              type="button"
              onClick={() => onSelectModule('contact_inquiries')}
              className="text-xs font-semibold text-[#164BFF] hover:underline cursor-pointer"
            >
              Open Inbox
            </button>
          </div>

          {loadingMetrics ? (
            showStatsSkeleton ? (
              <AdminTableSkeleton rows={4} columns={2} testId="nitrox-skeleton-admin-recent-enquiries" />
            ) : (
              <SectionPendingPlaceholder minHeightClass="min-h-[140px]" />
            )
          ) : recentEnquiries.length === 0 ? (
            <p className="text-xs text-gray-500">No contact enquiries recorded yet.</p>
          ) : (
            <div className="divide-y divide-gray-200 text-xs">
              {recentEnquiries.map((enq) => (
                <button
                  key={enq.id}
                  type="button"
                  onClick={() => onSelectModule('contact_inquiries')}
                  className="w-full text-left py-2.5 flex items-center justify-between gap-3 hover:bg-gray-50 px-1 rounded cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-[#111111] truncate">{enq.name}</div>
                    <div className="text-[11px] text-gray-500 truncate">
                      {enq.email} · {enq.service_interest || enq.subject || 'General Inquiry'}
                    </div>
                  </div>
                  <span className="font-mono text-[10px] font-semibold uppercase text-gray-600 shrink-0">
                    {enq.status || 'new'}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-gray-200 rounded-xl p-6 space-y-4 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#111111] flex items-center gap-2">
              <Clock className="w-4 h-4" />
              <span>Recent Activity</span>
            </h2>
            <button
              type="button"
              onClick={() => onSelectModule('activity_logs')}
              className="text-xs font-semibold text-[#111111] hover:underline cursor-pointer"
            >
              View All Logs
            </button>
          </div>

          {loadingMetrics ? (
            showStatsSkeleton ? (
              <AdminTableSkeleton rows={4} columns={2} testId="nitrox-skeleton-admin-recent-activity" />
            ) : (
              <SectionPendingPlaceholder minHeightClass="min-h-[140px]" />
            )
          ) : logs.length === 0 ? (
            <p className="text-xs text-gray-500">No recent administrative activity recorded yet.</p>
          ) : (
            <div className="divide-y divide-gray-200 text-xs">
              {logs.slice(0, 6).map((log) => (
                <div
                  key={log.id}
                  className="py-2.5 flex items-center justify-between gap-4"
                >
                  <div>
                    <span className="font-mono text-[#111111] uppercase font-bold">
                      {log.action}
                    </span>{' '}
                    <span className="text-gray-700">{log.entity_type}</span>
                  </div>
                  <span className="font-mono text-[11px] text-gray-500 tabular-nums">
                    {new Date(log.created_at).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export type SettingsTabId = 'brand_hero' | 'workflow_steps' | 'theme_motion' | 'seo_legal';

export function SiteSettingsEditor({
  onSaved,
  initialTab = 'brand_hero',
}: {
  onSaved: () => Promise<void>;
  initialTab?: SettingsTabId;
}) {
  const { settings } = useSite();
  const [activeTab, setActiveTab] = useState<SettingsTabId>(initialTab);
  const [form, setForm] = useState<SiteSettings>(settings || DEFAULT_SITE_SETTINGS);
  const [carousel, setCarousel] = useState<CarouselSettings>(
    settings.carousel_settings || BASELINE_CAROUSEL_SETTINGS
  );
  const [theme, setTheme] = useState<ThemeSettings>({
    ...BASELINE_THEME_SETTINGS,
    ...(settings.theme_settings || {}),
  });
  const [devSteps, setDevSteps] = useState<DevelopmentStep[]>(
    settings.development_steps && settings.development_steps.length > 0
      ? settings.development_steps
      : BASELINE_DEVELOPMENT_STEPS
  );
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'ok' | 'err';
    msg: string;
  } | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (settings) {
      setForm(settings);
      setCarousel(settings.carousel_settings || BASELINE_CAROUSEL_SETTINGS);
      setTheme({
        ...BASELINE_THEME_SETTINGS,
        ...(settings.theme_settings || {}),
      });
      setDevSteps(
        settings.development_steps && settings.development_steps.length > 0
          ? settings.development_steps
          : BASELINE_DEVELOPMENT_STEPS
      );
    }
  }, [settings]);

  const handleImageUpload = async (
    field: 'logo_url' | 'hero_image_url' | 'founder_image_url',
    file: File | null
  ) => {
    if (!file || !isSupabaseConfigured || !supabase) return;
    setUploadingKey(field);
    setFeedback(null);
    const result = await uploadMediaWithFallback(file, {
      preferredBucket: WEBSITE_MEDIA_BUCKET,
      folder: 'brand',
    });
    setUploadingKey(null);
    if (!result.success) {
      setFeedback({ type: 'err', msg: `Upload error: ${result.error}` });
      return;
    }
    if (result.publicUrl) {
      setForm((prev) => ({ ...prev, [field]: result.publicUrl }));
      setFeedback({
        type: 'ok',
        msg: `Brand image uploaded to "${result.bucketUsed || WEBSITE_MEDIA_BUCKET}". Click Save All Changes to publish.`,
      });
    }
  };

  const handleRemoveBrandImage = (
    field: 'logo_url' | 'hero_image_url' | 'founder_image_url'
  ) => {
    setForm((prev) => ({ ...prev, [field]: '' }));
    setFeedback({
      type: 'ok',
      msg: `Cleared ${field}. Click Save All Changes to publish.`,
    });
  };

  const handleMoveStep = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= devSteps.length) return;
    const copy = [...devSteps];
    const tmp = copy[idx];
    copy[idx] = copy[target];
    copy[target] = tmp;
    setDevSteps(
      copy.map((s, i) => ({
        ...s,
        step_number: String(i + 1).padStart(2, '0'),
      }))
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!isSupabaseConfigured || !supabase) {
      setFeedback({ type: 'err', msg: 'Supabase client is not configured.' });
      return;
    }

    setSaving(true);
    const payload = {
      ...form,
      carousel_settings: carousel,
      theme_settings: theme,
      development_steps: devSteps,
      privacy_policy_content: form.privacy_policy_content || BASELINE_PRIVACY_POLICY,
      terms_conditions_content:
        form.terms_conditions_content || BASELINE_TERMS_CONDITIONS,
      updated_at: new Date().toISOString(),
    };
    const { id } = payload;

    const saveRes = await saveAdaptiveSiteSettings(
      payload as unknown as Record<string, unknown>
    );

    setSaving(false);
    if (!saveRes.success) {
      setFeedback({
        type: 'err',
        msg: saveRes.error || 'Failed to save site settings.',
      });
    } else {
      await logStudioActivity('update', 'site_settings', id);
      await onSaved();
      setFeedback({
        type: 'ok',
        msg: 'All settings saved and synced live across the website.',
      });
    }
  };

  return (
    <form onSubmit={handleSave} className="max-w-5xl space-y-6 text-[#111111]">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-gray-200 rounded-xl p-5 shadow-xs">
        <div>
          <h1 className="text-xl font-bold text-[#111111]">
            Website Settings — Brand, Hero, Workflow, Theme &amp; Legal
          </h1>
          <p className="text-xs text-gray-500 mt-1">
            Control brand logo, hero headings &amp; portraits, workflow steps, colors/typography, SEO, Privacy Policy &amp; Terms.
          </p>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2.5 rounded-lg bg-[#111111] hover:bg-neutral-800 text-white font-semibold text-xs inline-flex items-center gap-2 disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'Saving...' : 'Save All Changes'}</span>
        </button>
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 'brand_hero', label: '1. Brand, Logo & Hero' },
          { id: 'workflow_steps', label: '2. Working Process Steps' },
          { id: 'theme_motion', label: '3. Colors, Fonts & Animations' },
          { id: 'seo_legal', label: '4. SEO, Privacy Policy & Terms' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id as SettingsTabId)}
            className={`px-4 py-2 rounded-lg text-xs font-semibold ${
              activeTab === tab.id
                ? 'bg-[#111111] text-white'
                : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-xl flex items-center gap-2.5 text-xs ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
              : 'bg-red-50 border border-red-200 text-red-700'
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

      {/* TAB 1: BRAND, LOGO & HERO */}
      {activeTab === 'brand_hero' && (
        <div className="space-y-6">
          <div className="bg-white border border-gray-200 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-bold text-[#111111]">
              Brand Identity, Logo &amp; Portraits
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Brand Name
                </label>
                <input
                  type="text"
                  value={form.brand_name}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      brand_name: e.target.value,
                    })
                  }
                  className="w-full px-3.5 py-2 bg-[#F5F5F5] border border-gray-300 rounded-lg text-xs text-[#111111]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Official Agency Contact Email
                </label>
                <input
                  type="email"
                  value={form.contact_email}
                  onChange={(e) =>
                    setForm({ ...form, contact_email: e.target.value })
                  }
                  className="w-full px-3.5 py-2 bg-[#F5F5F5] border border-gray-300 rounded-lg text-xs text-[#111111]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Official Tagline
                </label>
                <input
                  type="text"
                  value={form.tagline}
                  onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                  className="w-full px-3.5 py-2 bg-[#F5F5F5] border border-gray-300 rounded-lg text-xs text-[#111111]"
                />
              </div>

              {(
                [
                  { key: 'logo_url', label: 'Official Website Logo URL' },
                  { key: 'hero_image_url', label: 'Home Hero Portrait Image URL' },
                  { key: 'founder_image_url', label: 'About / Founder Portrait URL' },
                ] as const
              ).map((item) => {
                const rawUrl = String(form[item.key] || '').trim();
                const previewUrl = rawUrl
                  ? resolveWebsiteMediaUrl(rawUrl, WEBSITE_MEDIA_BUCKET)
                  : '';
                return (
                  <div key={item.key} className="sm:col-span-2 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-semibold text-gray-700">
                        {item.label}
                      </label>
                      <span className="text-[10px] font-mono text-gray-500">
                        Bucket: {WEBSITE_MEDIA_BUCKET}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {previewUrl && (
                        <img
                          src={previewUrl}
                          alt={item.label}
                          className="w-10 h-10 rounded-lg object-contain bg-[#F5F5F5] border border-gray-300 shrink-0"
                        />
                      )}
                      <input
                        type="text"
                        value={String(form[item.key] || '')}
                        onChange={(e) =>
                          setForm({ ...form, [item.key]: e.target.value })
                        }
                        placeholder="/assets/nitrox-logo-official.png or https://..."
                        className="flex-1 px-3.5 py-2 bg-[#F5F5F5] border border-gray-300 rounded-lg text-xs text-[#111111]"
                      />
                      <label className="px-3.5 py-2 rounded-lg bg-[#111111] hover:bg-neutral-800 text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5">
                        <Upload className="w-3.5 h-3.5" />
                        <span>
                          {uploadingKey === item.key
                            ? 'Uploading...'
                            : rawUrl
                            ? 'Replace'
                            : 'Upload'}
                        </span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/svg+xml"
                          onChange={(e) =>
                            void handleImageUpload(
                              item.key,
                              e.target.files?.[0] || null
                            )
                          }
                          className="hidden"
                        />
                      </label>
                      {rawUrl && (
                        <button
                          type="button"
                          onClick={() => void handleRemoveBrandImage(item.key)}
                          className="px-2.5 py-2 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-medium"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-white border border-gray-200 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-bold text-[#111111]">
              Homepage Hero Copy &amp; About Narrative
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Hero Top Badge
                </label>
                <input
                  type="text"
                  value={form.hero_badge}
                  onChange={(e) =>
                    setForm({ ...form, hero_badge: e.target.value })
                  }
                  className="w-full px-3.5 py-2 bg-[#F5F5F5] border border-gray-300 rounded-lg text-xs text-[#111111]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Hero Subheadline
                </label>
                <textarea
                  rows={2}
                  value={form.hero_subheadline}
                  onChange={(e) =>
                    setForm({ ...form, hero_subheadline: e.target.value })
                  }
                  className="w-full px-3.5 py-2 bg-[#F5F5F5] border border-gray-300 rounded-lg text-xs text-[#111111]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Primary CTA Button Text
                </label>
                <input
                  type="text"
                  value={form.hero_cta_primary_text}
                  onChange={(e) =>
                    setForm({ ...form, hero_cta_primary_text: e.target.value })
                  }
                  className="w-full px-3.5 py-2 bg-[#F5F5F5] border border-gray-300 rounded-lg text-xs text-[#111111]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Secondary CTA Button Text
                </label>
                <input
                  type="text"
                  value={form.hero_cta_secondary_text}
                  onChange={(e) =>
                    setForm({ ...form, hero_cta_secondary_text: e.target.value })
                  }
                  className="w-full px-3.5 py-2 bg-[#F5F5F5] border border-gray-300 rounded-lg text-xs text-[#111111]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  About / Company Overview
                </label>
                <textarea
                  rows={2}
                  value={form.company_overview}
                  onChange={(e) =>
                    setForm({ ...form, company_overview: e.target.value })
                  }
                  className="w-full px-3.5 py-2 bg-[#F5F5F5] border border-gray-300 rounded-lg text-xs text-[#111111]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Mission Statement
                </label>
                <textarea
                  rows={2}
                  value={form.mission_statement}
                  onChange={(e) =>
                    setForm({ ...form, mission_statement: e.target.value })
                  }
                  className="w-full px-3.5 py-2 bg-[#F5F5F5] border border-gray-300 rounded-lg text-xs text-[#111111]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Vision Statement
                </label>
                <textarea
                  rows={2}
                  value={form.vision_statement}
                  onChange={(e) =>
                    setForm({ ...form, vision_statement: e.target.value })
                  }
                  className="w-full px-3.5 py-2 bg-[#F5F5F5] border border-gray-300 rounded-lg text-xs text-[#111111]"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: DEVELOPMENT STEPS EDITOR */}
      {activeTab === 'workflow_steps' && (
        <div className="bg-white border border-gray-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[#111111]">
                Working Process Steps ({devSteps.length})
              </h2>
              <p className="text-xs text-gray-500">
                Rendered on Homepage Section 06 (&ldquo;Working Process&rdquo;) and the Development page.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setDevSteps([
                  ...devSteps,
                  {
                    id: `step-${Date.now()}`,
                    step_number: String(devSteps.length + 1).padStart(2, '0'),
                    title: 'New Stage',
                    tag: 'STAGE',
                    summary: '',
                    deliverables: [],
                    icon: 'Code2',
                    display_order: devSteps.length + 1,
                    is_published: true,
                  },
                ])
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#111111] text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Step</span>
            </button>
          </div>

          <div className="space-y-3">
            {devSteps.map((st, idx) => (
              <div
                key={st.id}
                className="p-4 rounded-xl bg-[#F5F5F5] border border-gray-200 space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                  <input
                    type="text"
                    value={st.step_number}
                    onChange={(e) =>
                      setDevSteps((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, step_number: e.target.value } : item
                        )
                      )
                    }
                    className="sm:col-span-2 px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs font-mono text-[#111111]"
                  />
                  <input
                    type="text"
                    value={st.title}
                    onChange={(e) =>
                      setDevSteps((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, title: e.target.value } : item
                        )
                      )
                    }
                    placeholder="Stage Title"
                    className="sm:col-span-4 px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs text-[#111111] font-bold"
                  />
                  <input
                    type="text"
                    value={st.tag}
                    onChange={(e) =>
                      setDevSteps((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, tag: e.target.value } : item
                        )
                      )
                    }
                    placeholder="TAG"
                    className="sm:col-span-4 px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs font-mono text-[#111111]"
                  />
                  <div className="sm:col-span-2 flex items-center justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => handleMoveStep(idx, -1)}
                      disabled={idx === 0}
                      className="p-1.5 rounded border border-gray-300 bg-white text-gray-700 disabled:opacity-30"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMoveStep(idx, 1)}
                      disabled={idx === devSteps.length - 1}
                      className="p-1.5 rounded border border-gray-300 bg-white text-gray-700 disabled:opacity-30"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setDevSteps((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="p-1.5 rounded border border-red-200 bg-red-50 text-red-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <textarea
                  rows={2}
                  value={st.summary}
                  onChange={(e) =>
                    setDevSteps((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, summary: e.target.value } : item
                      )
                    )
                  }
                  placeholder="Step summary..."
                  className="w-full px-3 py-1.5 bg-white border border-gray-300 rounded-lg text-xs text-[#111111]"
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: COLORS, TYPOGRAPHY, ANIMATIONS & 3D COVERFLOW */}
      {activeTab === 'theme_motion' && (
        <div className="space-y-6">
          <div className="bg-white border border-gray-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#111111]">
                Official Brand Color Identity &amp; Typography Controls
              </h2>
              <span className="px-2.5 py-1 rounded-full bg-[#164BFF]/10 border border-[#164BFF]/30 text-[#164BFF] text-[11px] font-mono font-bold">
                COLOR CUSTOMIZATION LOCKED — OFFICIAL NITROX PALETTE
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Primary Royal Blue (Locked)
                </label>
                <div className="flex items-center gap-2">
                  <span
                    className="w-9 h-9 rounded-lg border border-gray-300 shrink-0"
                    style={{ backgroundColor: '#164BFF' }}
                  />
                  <input
                    type="text"
                    value="#164BFF"
                    disabled
                    readOnly
                    className="w-full px-2.5 py-2 bg-[#F5F5F5] border border-gray-300 rounded-lg text-xs font-mono text-gray-500 cursor-not-allowed"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Secondary Neon Lime (Locked)
                </label>
                <div className="flex items-center gap-2">
                  <span
                    className="w-9 h-9 rounded-lg border border-gray-300 shrink-0"
                    style={{ backgroundColor: '#B7FF00' }}
                  />
                  <input
                    type="text"
                    value="#B7FF00"
                    disabled
                    readOnly
                    className="w-full px-2.5 py-2 bg-[#F5F5F5] border border-gray-300 rounded-lg text-xs font-mono text-gray-500 cursor-not-allowed"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Display Heading Font
                </label>
                <select
                  value={theme.display_font}
                  onChange={(e) =>
                    setTheme({ ...theme, display_font: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-[#F5F5F5] border border-gray-300 rounded-lg text-xs text-[#111111]"
                >
                  <option value="Space Grotesk">Space Grotesk (Default)</option>
                  <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
                  <option value="Inter">Inter</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Body Copy Font
                </label>
                <select
                  value={theme.body_font}
                  onChange={(e) =>
                    setTheme({ ...theme, body_font: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-[#F5F5F5] border border-gray-300 rounded-lg text-xs text-[#111111]"
                >
                  <option value="Inter">Inter (Default)</option>
                  <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
                  <option value="System UI">System UI</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-6 pt-2 text-xs">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={theme.enable_animations}
                  onChange={(e) =>
                    setTheme({ ...theme, enable_animations: e.target.checked })
                  }
                />
                <span>Enable Public Motion, Marquee &amp; 3D Animations</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={theme.respect_reduced_motion}
                  onChange={(e) =>
                    setTheme({
                      ...theme,
                      respect_reduced_motion: e.target.checked,
                    })
                  }
                />
                <span>Respect OS prefers-reduced-motion</span>
              </label>
            </div>
          </div>

          <div className="bg-white border border-gray-200 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-bold text-[#111111]">
              3D Perspective Coverflow Carousel Settings
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Loop Direction
                </label>
                <select
                  value={carousel.direction}
                  onChange={(e) =>
                    setCarousel({
                      ...carousel,
                      direction: e.target.value as 'ltr' | 'rtl',
                    })
                  }
                  className="w-full px-3.5 py-2 bg-[#F5F5F5] border border-gray-300 rounded-lg text-xs text-[#111111]"
                >
                  <option value="ltr">Left to Right (LTR)</option>
                  <option value="rtl">Right to Left (RTL)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Autoplay Interval (ms)
                </label>
                <input
                  type="number"
                  value={carousel.speed_ms}
                  onChange={(e) =>
                    setCarousel({
                      ...carousel,
                      speed_ms: Number(e.target.value) || 4200,
                    })
                  }
                  className="w-full px-3.5 py-2 bg-[#F5F5F5] border border-gray-300 rounded-lg text-xs text-[#111111]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  3D Perspective Depth (px)
                </label>
                <input
                  type="number"
                  value={carousel.perspective_px}
                  onChange={(e) =>
                    setCarousel({
                      ...carousel,
                      perspective_px: Number(e.target.value) || 1300,
                    })
                  }
                  className="w-full px-3.5 py-2 bg-[#F5F5F5] border border-gray-300 rounded-lg text-xs text-[#111111]"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: SEO METADATA, PRIVACY POLICY & TERMS */}
      {activeTab === 'seo_legal' && (
        <div className="space-y-6">
          <div className="bg-white border border-gray-200 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-bold text-[#111111]">
              Global SEO Metadata
            </h2>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Default Page Title
                </label>
                <input
                  type="text"
                  value={form.seo_defaults?.meta_title || ''}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      seo_defaults: {
                        ...(form.seo_defaults || {
                          meta_title: '',
                          meta_description: '',
                          og_image: '',
                          keywords: [],
                        }),
                        meta_title: e.target.value,
                      },
                    })
                  }
                  className="w-full px-3.5 py-2 bg-[#F5F5F5] border border-gray-300 rounded-lg text-xs text-[#111111]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Meta Description
                </label>
                <textarea
                  rows={2}
                  value={form.seo_defaults?.meta_description || ''}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      seo_defaults: {
                        ...(form.seo_defaults || {
                          meta_title: '',
                          meta_description: '',
                          og_image: '',
                          keywords: [],
                        }),
                        meta_description: e.target.value,
                      },
                    })
                  }
                  className="w-full px-3.5 py-2 bg-[#F5F5F5] border border-gray-300 rounded-lg text-xs text-[#111111]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  SEO Keywords (comma-separated)
                </label>
                <input
                  type="text"
                  value={(form.seo_defaults?.keywords || []).join(', ')}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      seo_defaults: {
                        ...(form.seo_defaults || {
                          meta_title: '',
                          meta_description: '',
                          og_image: '',
                          keywords: [],
                        }),
                        keywords: e.target.value
                          .split(',')
                          .map((s) => s.trim())
                          .filter(Boolean),
                      },
                    })
                  }
                  className="w-full px-3.5 py-2 bg-[#F5F5F5] border border-gray-300 rounded-lg text-xs text-[#111111]"
                />
              </div>
            </div>
          </div>

          <div className="bg-white border border-gray-200 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-bold text-[#111111]">
              Privacy Policy Content (/privacy-policy)
            </h2>
            <textarea
              rows={8}
              value={form.privacy_policy_content || BASELINE_PRIVACY_POLICY}
              onChange={(e) =>
                setForm({ ...form, privacy_policy_content: e.target.value })
              }
              className="w-full px-3.5 py-2.5 bg-[#F5F5F5] border border-gray-300 rounded-lg text-xs text-[#111111] font-mono leading-relaxed"
            />
          </div>

          <div className="bg-white border border-gray-200 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-bold text-[#111111]">
              Terms &amp; Conditions Content (/terms)
            </h2>
            <textarea
              rows={8}
              value={form.terms_conditions_content || BASELINE_TERMS_CONDITIONS}
              onChange={(e) =>
                setForm({ ...form, terms_conditions_content: e.target.value })
              }
              className="w-full px-3.5 py-2.5 bg-[#F5F5F5] border border-gray-300 rounded-lg text-xs text-[#111111] font-mono leading-relaxed"
            />
          </div>
        </div>
      )}
    </form>
  );
}

export function OrbitSettingsEditor({
  onSaved,
}: {
  onSaved: () => Promise<void>;
}) {
  const { orbitSettings } = useSite();
  const [form, setForm] = useState<OrbitStackSettings>(
    orbitSettings || BASELINE_ORBIT_SETTINGS
  );
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (orbitSettings) setForm(orbitSettings);
  }, [orbitSettings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSupabaseConfigured || !supabase) return;
    setSaving(true);
    setMsg(null);
    const { id, ...rest } = form;
    const existingId = id && id !== 'default-orbit-settings' ? id : undefined;
    const res = await executeAdaptiveUpsert(
      'orbit_stack_settings',
      rest as Record<string, unknown>,
      existingId
    );
    setSaving(false);
    if (res.success) {
      await onSaved();
      setMsg('3D Elliptical Orbit settings saved.');
    } else {
      setMsg(`Error: ${res.error || 'Failed to save orbit settings.'}`);
    }
  };

  return (
    <form
      onSubmit={handleSave}
      className="max-w-3xl bg-white border border-gray-200 rounded-xl p-6 space-y-4 text-[#111111]"
    >
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-[#111111]">
          3D Elliptical Orbiting Tech Stack Settings
        </h2>
        <button
          type="submit"
          disabled={saving}
          className="px-4 py-2 rounded-lg bg-[#111111] text-white text-xs font-semibold"
        >
          {saving ? 'Saving...' : 'Save Orbit Settings'}
        </button>
      </div>

      {msg && <p className="text-xs text-emerald-700 font-medium">{msg}</p>}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">
            Section Heading
          </label>
          <input
            type="text"
            value={form.section_title}
            onChange={(e) =>
              setForm({ ...form, section_title: e.target.value })
            }
            className="w-full px-3.5 py-2 bg-[#F5F5F5] border border-gray-300 rounded-lg text-xs text-[#111111]"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">
            Orbit Speed Multiplier
          </label>
          <input
            type="number"
            step="0.1"
            value={form.orbit_speed_multiplier}
            onChange={(e) =>
              setForm({
                ...form,
                orbit_speed_multiplier: Number(e.target.value) || 1.0,
              })
            }
            className="w-full px-3.5 py-2 bg-[#F5F5F5] border border-gray-300 rounded-lg text-xs text-[#111111]"
          />
        </div>
      </div>
    </form>
  );
}
