import React, { useEffect, useState } from 'react';
import {
  Database,
  Download,
  FileText,
  Home,
  Layers,
  MessageSquare,
  Cpu,
  Settings,
  Search,
  PackageCheck,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { CRUD_MODULES } from './moduleConfigs';
import { AdminWebsiteContentManager } from './AdminWebsiteContentManager';
import {
  HomePageSectionManager,
  SiteSettingsEditor,
  OrbitSettingsEditor,
  ActivityLogsView,
  NotificationsCenterView,
} from './StudioSpecialViews';
import { GenericCrudManager } from './StudioManagers';
import { AdminAboutAgencyManager } from './AdminAboutAgencyManager';
import { AdminTechIconManager } from './AdminTechIconManager';
import { AdminConstellationManager } from './AdminConstellationManager';
import { AdminLanguageManager } from './AdminLanguageManager';
import {
  AdminAnimationManager,
  AdminCtaManager,
  AdminFooterManager,
  AdminSeoManager,
} from './AdminAgencyModules';
import { AdminOrdersManager } from './AdminOrdersManager';
import {
  SuperAdminAccountsManagerView,
  SuperAdminDatabaseStorageView,
  SuperAdminRoleMatrixView,
  SuperAdminSecurityAuditView,
} from './SuperAdminGovernanceViews';
import { logStudioActivity } from '../lib/cmsService';

export type DataManagementTabId =
  | 'website_content'
  | 'homepage_layout'
  | 'pages_sections'
  | 'reviews_faqs'
  | 'tools_skills'
  | 'settings_languages'
  | 'seo_legal'
  | 'deliverables_careers'
  | 'governance'
  | 'database_exports';

export function AdminDataManagementView({
  initialTab = 'website_content',
  currentUserId,
  currentUserEmail,
  onChanged,
  onSelectModule,
}: {
  initialTab?: DataManagementTabId;
  currentUserId: string;
  currentUserEmail: string;
  onChanged: () => Promise<void>;
  onSelectModule: (moduleId: string) => void;
}) {
  const {
    services,
    projects,
    departments,
    faqs,
    skillCategories,
  } = useSite();

  const [activeTab, setActiveTab] = useState<DataManagementTabId>(initialTab);
  const [homeSubTab, setHomeSubTab] = useState<'sections' | 'hero'>('sections');
  const [pagesSubTab, setPagesSubTab] = useState<
    | 'about_agency'
    | 'pages'
    | 'page_sections'
    | 'departments'
    | 'agency_solutions'
    | 'development'
  >('about_agency');
  const [reviewSubTab, setReviewSubTab] = useState<'testimonials' | 'faqs' | 'cta'>(
    'testimonials'
  );
  const [toolsSubTab, setToolsSubTab] = useState<
    'tech_icons' | 'skill_categories' | 'orbit' | 'constellation' | 'achievements'
  >('tech_icons');
  const [settingsSubTab, setSettingsSubTab] = useState<
    'general' | 'languages' | 'navigation' | 'footer' | 'theme_motion' | 'animations'
  >('general');
  const [deliverablesSubTab, setDeliverablesSubTab] = useState<'deliverables' | 'careers'>(
    'deliverables'
  );
  const [govSubTab, setGovSubTab] = useState<
    'accounts' | 'rbac' | 'activity' | 'notifications' | 'security_audit'
  >('accounts');
  const [exportStatus, setExportStatus] = useState<{
    type: 'ok' | 'err';
    msg: string;
  } | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const handleCatalogExport = async (
    kind: 'services' | 'projects' | 'departments' | 'faqs',
    format: 'json' | 'csv'
  ) => {
    setExportStatus(null);
    const datasetMap = {
      services,
      projects,
      departments,
      faqs,
    } as const;
    const rows = datasetMap[kind] || [];

    try {
      let content = '';
      let mime = 'application/json';
      let ext = 'json';

      if (format === 'json') {
        content = JSON.stringify(
          {
            schema: `nitrox_${kind}_catalog_v1`,
            exported_at: new Date().toISOString(),
            record_count: rows.length,
            records: rows,
          },
          null,
          2
        );
      } else {
        mime = 'text/csv;charset=utf-8';
        ext = 'csv';
        const headers =
          rows.length > 0
            ? Object.keys(rows[0] as unknown as Record<string, unknown>)
            : ['id'];
        const escapeCell = (val: unknown) => {
          const str =
            val === null || val === undefined
              ? ''
              : typeof val === 'object'
              ? JSON.stringify(val)
              : String(val);
          return `"${str.replace(/"/g, '""')}"`;
        };
        const lines = [
          headers.join(','),
          ...rows.map((r) => {
            const rec = r as unknown as Record<string, unknown>;
            return headers.map((h) => escapeCell(rec[h])).join(',');
          }),
        ];
        content = lines.join('\n');
      }

      const blob = new Blob([content], { type: mime });
      const blobUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = blobUrl;
      anchor.download = `nitrox-${kind}-catalog-${new Date().toISOString().slice(0, 10)}.${ext}`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);

      await logStudioActivity('export', 'business_catalog', kind, {
        format,
        record_count: rows.length,
      });
      setExportStatus({
        type: 'ok',
        msg: `Exported ${rows.length} ${kind} records as ${format.toUpperCase()}.`,
      });
    } catch (err) {
      setExportStatus({
        type: 'err',
        msg:
          err instanceof Error
            ? `Export failed: ${err.message}`
            : 'Unable to export business catalog.',
      });
    }
  };

  const tabs: Array<{
    id: DataManagementTabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'website_content', label: 'Website Content & Copy', icon: FileText },
    { id: 'homepage_layout', label: 'Homepage Layout', icon: Home },
    { id: 'pages_sections', label: 'Pages, Divisions & Solutions', icon: Layers },
    { id: 'reviews_faqs', label: 'Reviews, FAQs & CTAs', icon: MessageSquare },
    { id: 'tools_skills', label: 'Tools, Skills & Orbit', icon: Cpu },
    { id: 'settings_languages', label: 'Settings, Languages & Footer', icon: Settings },
    { id: 'seo_legal', label: 'SEO & Legal', icon: Search },
    { id: 'deliverables_careers', label: 'Deliverables & Careers', icon: PackageCheck },
    { id: 'governance', label: 'Admins, RBAC & Audit', icon: ShieldCheck },
    { id: 'database_exports', label: 'Database, Storage & Exports', icon: Database },
  ];

  return (
    <div className="space-y-6 text-[#111111]">
      <div className="bg-white border border-gray-200 rounded-2xl p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#111111] flex items-center gap-2">
            <Database className="w-5 h-5 text-[#164BFF]" />
            <span>12 (L) Centralized Data Management &amp; Platform Governance</span>
          </h1>
          <p className="text-xs text-gray-500 mt-1">
            Unified Super Admin control center for all website copy, CMS pages, FAQs, tools &amp; skills, languages, SEO/legal docs, RBAC permissions, database monitoring, and safe catalog exports.
          </p>
        </div>
        <span className="px-3 py-1 rounded-full bg-[#111111] text-[#B7FF00] text-[11px] font-mono font-bold uppercase tracking-wider shrink-0 self-start lg:self-center">
          SUPER ADMIN EXCLUSIVE
        </span>
      </div>

      {/* Primary Data Management Navigation */}
      <div className="flex flex-wrap items-center gap-2 border-b border-gray-200 pb-3">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                active
                  ? 'bg-[#111111] text-white'
                  : 'bg-[#F5F5F5] text-gray-600 hover:text-[#111111] border border-gray-200'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#B7FF00]' : 'text-gray-500'}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === 'website_content' && (
        <AdminWebsiteContentManager onChanged={onChanged} />
      )}

      {activeTab === 'homepage_layout' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setHomeSubTab('sections')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold ${
                homeSubTab === 'sections'
                  ? 'bg-[#164BFF] text-white'
                  : 'bg-[#F5F5F5] text-gray-600 border border-gray-200'
              }`}
            >
              7 Home Page Sections (Order &amp; Visibility)
            </button>
            <button
              type="button"
              onClick={() => setHomeSubTab('hero')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold ${
                homeSubTab === 'hero'
                  ? 'bg-[#164BFF] text-white'
                  : 'bg-[#F5F5F5] text-gray-600 border border-gray-200'
              }`}
            >
              Hero Content, Video &amp; Process Steps
            </button>
          </div>
          {homeSubTab === 'sections' ? (
            <HomePageSectionManager onSaved={onChanged} />
          ) : (
            <SiteSettingsEditor onSaved={onChanged} initialTab="brand_hero" />
          )}
        </div>
      )}

      {activeTab === 'pages_sections' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'about_agency', label: 'About Agency CMS' },
                { id: 'pages', label: 'Website Pages' },
                { id: 'page_sections', label: 'Page Sections' },
                { id: 'departments', label: 'Departments' },
                { id: 'agency_solutions', label: 'Agency Solutions' },
                { id: 'development', label: 'Development Capabilities' },
              ] as const
            ).map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => setPagesSubTab(sub.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold ${
                  pagesSubTab === sub.id
                    ? 'bg-[#164BFF] text-white'
                    : 'bg-[#F5F5F5] text-gray-600 border border-gray-200'
                }`}
              >
                {sub.label}
              </button>
            ))}
          </div>

          {pagesSubTab === 'about_agency' && (
            <AdminAboutAgencyManager onChanged={onChanged} />
          )}
          {pagesSubTab === 'pages' && (
            <GenericCrudManager
              key="dm-pages"
              config={CRUD_MODULES.pages}
              onChanged={onChanged}
            />
          )}
          {pagesSubTab === 'page_sections' && (
            <GenericCrudManager
              key="dm-page-sections"
              config={CRUD_MODULES.page_sections}
              onChanged={onChanged}
            />
          )}
          {pagesSubTab === 'departments' && (
            <GenericCrudManager
              key="dm-departments"
              config={CRUD_MODULES.departments}
              onChanged={onChanged}
            />
          )}
          {pagesSubTab === 'agency_solutions' && (
            <GenericCrudManager
              key="dm-solutions"
              config={CRUD_MODULES.agency_solutions}
              onChanged={onChanged}
            />
          )}
          {pagesSubTab === 'development' && (
            <GenericCrudManager
              key="dm-development"
              config={CRUD_MODULES.development_sections}
              onChanged={onChanged}
            />
          )}
        </div>
      )}

      {activeTab === 'reviews_faqs' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'testimonials', label: 'Client Reviews & Testimonials' },
                { id: 'faqs', label: 'FAQ Questions & Answers' },
                { id: 'cta', label: 'CTA Banners' },
              ] as const
            ).map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => setReviewSubTab(sub.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold ${
                  reviewSubTab === sub.id
                    ? 'bg-[#164BFF] text-white'
                    : 'bg-[#F5F5F5] text-gray-600 border border-gray-200'
                }`}
              >
                {sub.label}
              </button>
            ))}
          </div>

          {reviewSubTab === 'testimonials' && (
            <GenericCrudManager
              key="dm-testimonials"
              config={CRUD_MODULES.testimonials}
              onChanged={onChanged}
            />
          )}
          {reviewSubTab === 'faqs' && (
            <GenericCrudManager
              key="dm-faqs"
              config={CRUD_MODULES.faqs}
              onChanged={onChanged}
            />
          )}
          {reviewSubTab === 'cta' && <AdminCtaManager onSaved={onChanged} />}
        </div>
      )}

      {activeTab === 'tools_skills' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                {
                  id: 'tech_icons',
                  label: `Tools & Technology Icons (${skillCategories.length || 15} Categories)`,
                },
                { id: 'skill_categories', label: 'Skill Categories' },
                { id: 'orbit', label: '3D Orbit Settings' },
                { id: 'constellation', label: 'Tech Constellation Nodes' },
                { id: 'achievements', label: 'Achievements & Milestones' },
              ] as const
            ).map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => setToolsSubTab(sub.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold ${
                  toolsSubTab === sub.id
                    ? 'bg-[#164BFF] text-white'
                    : 'bg-[#F5F5F5] text-gray-600 border border-gray-200'
                }`}
              >
                {sub.label}
              </button>
            ))}
          </div>

          {toolsSubTab === 'tech_icons' && (
            <AdminTechIconManager onChanged={onChanged} />
          )}
          {toolsSubTab === 'skill_categories' && (
            <GenericCrudManager
              key="dm-skill-cats"
              config={CRUD_MODULES.skill_categories}
              onChanged={onChanged}
            />
          )}
          {toolsSubTab === 'orbit' && <OrbitSettingsEditor onSaved={onChanged} />}
          {toolsSubTab === 'constellation' && (
            <AdminConstellationManager onSaved={onChanged} />
          )}
          {toolsSubTab === 'achievements' && (
            <GenericCrudManager
              key="dm-achievements"
              config={CRUD_MODULES.achievements}
              onChanged={onChanged}
            />
          )}
        </div>
      )}

      {activeTab === 'settings_languages' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'general', label: 'General Brand & Settings' },
                { id: 'languages', label: 'Languages & Localization' },
                { id: 'navigation', label: 'Header Navigation' },
                { id: 'footer', label: 'Footer & Copyright' },
                { id: 'theme_motion', label: 'Theme & 3D Motion' },
                { id: 'animations', label: 'Animation Presets' },
              ] as const
            ).map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => setSettingsSubTab(sub.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold ${
                  settingsSubTab === sub.id
                    ? 'bg-[#164BFF] text-white'
                    : 'bg-[#F5F5F5] text-gray-600 border border-gray-200'
                }`}
              >
                {sub.label}
              </button>
            ))}
          </div>

          {settingsSubTab === 'general' && (
            <SiteSettingsEditor onSaved={onChanged} initialTab="brand_hero" />
          )}
          {settingsSubTab === 'languages' && (
            <AdminLanguageManager onSaved={onChanged} />
          )}
          {settingsSubTab === 'navigation' && (
            <GenericCrudManager
              key="dm-navigation"
              config={CRUD_MODULES.navigation}
              onChanged={onChanged}
            />
          )}
          {settingsSubTab === 'footer' && (
            <AdminFooterManager onSaved={onChanged} />
          )}
          {settingsSubTab === 'theme_motion' && (
            <SiteSettingsEditor onSaved={onChanged} initialTab="theme_motion" />
          )}
          {settingsSubTab === 'animations' && (
            <AdminAnimationManager onSaved={onChanged} />
          )}
        </div>
      )}

      {activeTab === 'seo_legal' && <AdminSeoManager onSaved={onChanged} />}

      {activeTab === 'deliverables_careers' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setDeliverablesSubTab('deliverables')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold ${
                deliverablesSubTab === 'deliverables'
                  ? 'bg-[#164BFF] text-white'
                  : 'bg-[#F5F5F5] text-gray-600 border border-gray-200'
              }`}
            >
              Deliverables Archive
            </button>
            <button
              type="button"
              onClick={() => setDeliverablesSubTab('careers')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold ${
                deliverablesSubTab === 'careers'
                  ? 'bg-[#164BFF] text-white'
                  : 'bg-[#F5F5F5] text-gray-600 border border-gray-200'
              }`}
            >
              Careers &amp; Open Roles
            </button>
          </div>
          {deliverablesSubTab === 'deliverables' ? (
            <AdminOrdersManager key="dm-deliverables" initialSection="deliverables" />
          ) : (
            <GenericCrudManager
              key="dm-careers"
              config={CRUD_MODULES.careers}
              onChanged={onChanged}
            />
          )}
        </div>
      )}

      {activeTab === 'governance' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'accounts', label: 'Admin Accounts' },
                { id: 'rbac', label: 'Role & Permission Matrix' },
                { id: 'activity', label: 'Activity Logs' },
                { id: 'notifications', label: 'Notifications Center' },
                { id: 'security_audit', label: 'Security Audit Console' },
              ] as const
            ).map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => setGovSubTab(sub.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold ${
                  govSubTab === sub.id
                    ? 'bg-[#164BFF] text-white'
                    : 'bg-[#F5F5F5] text-gray-600 border border-gray-200'
                }`}
              >
                {sub.label}
              </button>
            ))}
          </div>

          {govSubTab === 'accounts' && (
            <SuperAdminAccountsManagerView currentUserId={currentUserId} />
          )}
          {govSubTab === 'rbac' && <SuperAdminRoleMatrixView />}
          {govSubTab === 'activity' && <ActivityLogsView />}
          {govSubTab === 'notifications' && (
            <NotificationsCenterView onSelectModule={onSelectModule} />
          )}
          {govSubTab === 'security_audit' && (
            <SuperAdminSecurityAuditView
              userEmail={currentUserEmail}
              userId={currentUserId}
            />
          )}
        </div>
      )}

      {activeTab === 'database_exports' && (
        <div className="space-y-6">
          <div className="bg-white border border-gray-200 rounded-2xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[#111111]">
                  Safe Business Catalog Exports (Public CMS Data Only)
                </h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Download non-sensitive service, project, department, and FAQ catalogs in CSV or JSON format. Client PII, order tracking tokens, payment records, and admin credentials are strictly excluded.
                </p>
              </div>
            </div>

            {exportStatus && (
              <div
                className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
                  exportStatus.type === 'ok'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-700'
                }`}
              >
                {exportStatus.type === 'ok' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{exportStatus.msg}</span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
              {(
                [
                  { key: 'services', label: 'Services Catalog', count: services.length },
                  { key: 'projects', label: 'Projects Catalog', count: projects.length },
                  { key: 'departments', label: 'Departments', count: departments.length },
                  { key: 'faqs', label: 'Agency FAQs', count: faqs.length },
                ] as const
              ).map((item) => (
                <div
                  key={item.key}
                  className="p-4 rounded-xl border border-gray-200 bg-[#FAFAFA] space-y-3"
                >
                  <div>
                    <p className="text-xs font-bold text-[#111111]">{item.label}</p>
                    <p className="text-[11px] font-mono text-gray-500">
                      {item.count} records
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCatalogExport(item.key, 'csv')}
                      className="flex-1 px-2.5 py-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-100 text-[11px] font-semibold inline-flex items-center justify-center gap-1"
                    >
                      <Download className="w-3 h-3" />
                      <span>CSV</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCatalogExport(item.key, 'json')}
                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#111111] hover:bg-neutral-800 text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1"
                    >
                      <Download className="w-3 h-3 text-[#B7FF00]" />
                      <span>JSON</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <SuperAdminDatabaseStorageView />
        </div>
      )}
    </div>
  );
}
