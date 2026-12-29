import React, { useEffect, useState } from 'react';
import {
  Save,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Plus,
  Trash2,
  RotateCcw,
  Layers,
  FileText,
  Award,
  Wrench,
  MessageSquare,
  Globe,
  Database,
} from 'lucide-react';
import { useSite } from '../context/SiteContext';
import {
  BASELINE_WEBSITE_CONTENT,
  resolveWebsiteContent,
  type CustomContentBlock,
  type CustomContentPageTarget,
  type WebsiteContentConfig,
  type WhyChooseItem,
} from '../utils/websiteContentConfig';
import { saveAdaptiveSiteSettings } from '../utils/schemaAdapter';
import {
  logStudioActivity,
  populateOfficialAgencyContentToSupabase,
} from '../lib/cmsService';

type ContentEditorSection =
  | 'hero'
  | 'about_mission'
  | 'why_choose'
  | 'sections_intros'
  | 'contact_order_footer'
  | 'custom_blocks';

const PAGE_TARGETS: CustomContentPageTarget[] = [
  'home',
  'about',
  'services',
  'solutions',
  'development',
  'skills',
  'projects',
  'team',
  'contact',
  'order',
  'global',
];

export function AdminWebsiteContentManager({
  onChanged,
}: {
  onChanged: () => Promise<void>;
}) {
  const { settings } = useSite();
  const [section, setSection] = useState<ContentEditorSection>('hero');
  const [draft, setDraft] = useState<WebsiteContentConfig>(() =>
    resolveWebsiteContent(settings)
  );
  const [saving, setSaving] = useState(false);
  const [syncingAll, setSyncingAll] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'ok' | 'err';
    msg: string;
  } | null>(null);

  useEffect(() => {
    setDraft(resolveWebsiteContent(settings));
  }, [settings]);

  const updateField = <K extends keyof WebsiteContentConfig>(
    key: K,
    value: WebsiteContentConfig[K]
  ) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await saveAdaptiveSiteSettings({
        website_content: draft,
        updated_at: new Date().toISOString(),
      });
      if (!res.success) {
        setFeedback({
          type: 'err',
          msg: res.error || 'Failed to save website content to Supabase.',
        });
      } else {
        await logStudioActivity('update', 'website_content', 'global_site_settings', {
          custom_blocks_count: draft.custom_blocks.length,
          why_choose_count: draft.why_choose_items.length,
        });
        await onChanged();
        setFeedback({
          type: 'ok',
          msg: 'Website content and custom blocks saved to Supabase and synced live.',
        });
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        msg:
          err instanceof Error
            ? err.message
            : 'Unexpected error while saving website content.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSyncOfficialBaseline = async () => {
    setSyncingAll(true);
    setFeedback(null);
    try {
      const result = await populateOfficialAgencyContentToSupabase();
      if (!result.success) {
        setFeedback({
          type: 'err',
          msg:
            result.error ||
            'Could not populate official agency content in Supabase.',
        });
      } else {
        await logStudioActivity(
          'sync',
          'official_agency_content',
          'cms_population',
          result.counts
        );
        await onChanged();
        setFeedback({
          type: 'ok',
          msg: `Synced official NITROX content to Supabase (${result.counts.services} services, ${result.counts.skillCategories} skill categories, ${result.counts.skills} skills, ${result.counts.departments} departments, ${result.counts.faqs} FAQs).`,
        });
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        msg:
          err instanceof Error
            ? err.message
            : 'Unexpected error during official Supabase sync.',
      });
    } finally {
      setSyncingAll(false);
    }
  };

  const handleResetDefaults = () => {
    setDraft({
      ...BASELINE_WEBSITE_CONTENT,
      why_choose_items: BASELINE_WEBSITE_CONTENT.why_choose_items.map((w) => ({
        ...w,
      })),
      custom_blocks: draft.custom_blocks,
    });
    setFeedback({
      type: 'ok',
      msg: 'Restored official NITROX copy into editor draft. Click Save Content to publish.',
    });
  };

  const addWhyChooseItem = () => {
    const nextItem: WhyChooseItem = {
      id: `why-${Date.now()}`,
      title: 'New Agency Advantage',
      description: 'Describe how this benefits NITROX Technology clients.',
    };
    updateField('why_choose_items', [...draft.why_choose_items, nextItem]);
  };

  const updateWhyChooseItem = (
    id: string,
    patch: Partial<WhyChooseItem>
  ) => {
    updateField(
      'why_choose_items',
      draft.why_choose_items.map((item) =>
        item.id === id ? { ...item, ...patch } : item
      )
    );
  };

  const removeWhyChooseItem = (id: string) => {
    updateField(
      'why_choose_items',
      draft.why_choose_items.filter((item) => item.id !== id)
    );
  };

  const addCustomBlock = () => {
    const nextBlock: CustomContentBlock = {
      id: `block-${Date.now()}`,
      section_key: `custom_section_${draft.custom_blocks.length + 1}`,
      page_target: 'services',
      eyebrow: 'AGENCY HIGHLIGHT',
      title: 'Custom Agency Section Title',
      body: 'Write concise, client-focused copy for this section.',
      cta_label: 'Order & Book a Project',
      cta_href: '/order',
      display_order: draft.custom_blocks.length + 1,
      is_published: false,
    };
    updateField('custom_blocks', [...draft.custom_blocks, nextBlock]);
  };

  const updateCustomBlock = (
    id: string,
    patch: Partial<CustomContentBlock>
  ) => {
    updateField(
      'custom_blocks',
      draft.custom_blocks.map((block) =>
        block.id === id ? { ...block, ...patch } : block
      )
    );
  };

  const removeCustomBlock = (id: string) => {
    updateField(
      'custom_blocks',
      draft.custom_blocks.filter((block) => block.id !== id)
    );
  };

  return (
    <form onSubmit={handleSave} className="space-y-6 text-[#111111]">
      <div className="bg-white border border-gray-200 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xs">
        <div>
          <h2 className="text-lg font-bold text-[#111111] flex items-center gap-2">
            <FileText className="w-5 h-5 text-[#164BFF]" />
            <span>Website Copy, Pages &amp; Official Agency Content CMS</span>
          </h2>
          <p className="text-xs text-gray-500 mt-1">
            Edit headlines, About, Mission &amp; Vision, Why Choose items, section subtitles, instructions, footer messaging, and custom content blocks directly in Supabase.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSyncOfficialBaseline}
            disabled={syncingAll || saving}
            className="px-3.5 py-2 rounded-xl border border-[#164BFF]/30 bg-[#164BFF]/5 hover:bg-[#164BFF]/10 text-[#164BFF] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Database className="w-3.5 h-3.5" />
            <span>
              {syncingAll ? 'Syncing Official Data...' : 'Sync Official Agency Content'}
            </span>
          </button>
          <button
            type="button"
            onClick={handleResetDefaults}
            className="px-3.5 py-2 rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-700 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restore Copy Defaults</span>
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-xl bg-[#111111] hover:bg-neutral-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5 text-[#B7FF00]" />
            <span>{saving ? 'Saving...' : 'Save Content'}</span>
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

      <div className="flex flex-wrap items-center gap-2 border-b border-gray-200 pb-3">
        {(
          [
            { id: 'hero', label: 'Hero & Primary CTAs', icon: Sparkles },
            { id: 'about_mission', label: 'Intro, About, Mission & Vision', icon: Award },
            { id: 'why_choose', label: 'Why Choose NITROX', icon: Layers },
            { id: 'sections_intros', label: 'Services, Projects, Teams & Tech', icon: Wrench },
            { id: 'contact_order_footer', label: 'Contact, Order, Tracker & Footer', icon: MessageSquare },
            { id: 'custom_blocks', label: `Custom Blocks (${draft.custom_blocks.length})`, icon: Globe },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = section === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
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

      {section === 'hero' && (
        <div className="bg-white border border-gray-200 rounded-2xl p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
          <FieldInput
            label="Hero Eyebrow"
            value={draft.hero_eyebrow}
            onChange={(v) => updateField('hero_eyebrow', v)}
            className="md:col-span-2"
          />
          <FieldInput
            label="Hero Headline Override"
            value={draft.hero_headline}
            onChange={(v) => updateField('hero_headline', v)}
            className="md:col-span-2"
          />
          <FieldTextarea
            label="Hero Subheadline"
            value={draft.hero_subheadline}
            onChange={(v) => updateField('hero_subheadline', v)}
            className="md:col-span-2"
            rows={3}
          />
          <FieldInput
            label="Hero Primary CTA Button Label"
            value={draft.hero_primary_cta}
            onChange={(v) => updateField('hero_primary_cta', v)}
          />
          <FieldInput
            label="Hero Secondary CTA Button Label"
            value={draft.hero_secondary_cta}
            onChange={(v) => updateField('hero_secondary_cta', v)}
          />
        </div>
      )}

      {section === 'about_mission' && (
        <div className="bg-white border border-gray-200 rounded-2xl p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
          <FieldInput
            label="Homepage Agency Intro Eyebrow"
            value={draft.agency_intro_eyebrow}
            onChange={(v) => updateField('agency_intro_eyebrow', v)}
          />
          <FieldInput
            label="Homepage Agency Intro Heading"
            value={draft.agency_intro_heading}
            onChange={(v) => updateField('agency_intro_heading', v)}
          />
          <FieldTextarea
            label="Homepage Agency Intro Body"
            value={draft.agency_intro_body}
            onChange={(v) => updateField('agency_intro_body', v)}
            className="md:col-span-2"
            rows={3}
          />

          <FieldInput
            label="About Page Eyebrow"
            value={draft.about_page_eyebrow}
            onChange={(v) => updateField('about_page_eyebrow', v)}
          />
          <FieldInput
            label="About Page Title"
            value={draft.about_page_title}
            onChange={(v) => updateField('about_page_title', v)}
          />
          <FieldTextarea
            label="About Page Subtitle"
            value={draft.about_page_subtitle}
            onChange={(v) => updateField('about_page_subtitle', v)}
            className="md:col-span-2"
            rows={2}
          />

          <FieldInput
            label="Mission Heading"
            value={draft.mission_heading}
            onChange={(v) => updateField('mission_heading', v)}
          />
          <FieldInput
            label="Vision Heading"
            value={draft.vision_heading}
            onChange={(v) => updateField('vision_heading', v)}
          />
          <FieldTextarea
            label="Mission Statement"
            value={draft.mission_body}
            onChange={(v) => updateField('mission_body', v)}
            rows={3}
          />
          <FieldTextarea
            label="Vision Statement"
            value={draft.vision_body}
            onChange={(v) => updateField('vision_body', v)}
            rows={3}
          />

          <FieldInput
            label="Departments Eyebrow"
            value={draft.departments_eyebrow}
            onChange={(v) => updateField('departments_eyebrow', v)}
          />
          <FieldInput
            label="Departments Heading"
            value={draft.departments_heading}
            onChange={(v) => updateField('departments_heading', v)}
          />
          <FieldTextarea
            label="Departments Subtitle"
            value={draft.departments_subtitle}
            onChange={(v) => updateField('departments_subtitle', v)}
            className="md:col-span-2"
            rows={2}
          />
        </div>
      )}

      {section === 'why_choose' && (
        <div className="bg-white border border-gray-200 rounded-2xl p-5 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FieldInput
              label="Section Eyebrow"
              value={draft.why_choose_eyebrow}
              onChange={(v) => updateField('why_choose_eyebrow', v)}
            />
            <FieldInput
              label="Section Heading"
              value={draft.why_choose_heading}
              onChange={(v) => updateField('why_choose_heading', v)}
            />
            <FieldTextarea
              label="Section Subtitle"
              value={draft.why_choose_subtitle}
              onChange={(v) => updateField('why_choose_subtitle', v)}
              className="md:col-span-2"
              rows={2}
            />
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-gray-100">
            <h3 className="text-sm font-bold text-[#111111]">
              Why Choose NITROX Pillars ({draft.why_choose_items.length})
            </h3>
            <button
              type="button"
              onClick={addWhyChooseItem}
              className="px-3 py-1.5 rounded-lg bg-[#111111] text-white text-xs font-semibold inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5 text-[#B7FF00]" />
              <span>Add Advantage</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {draft.why_choose_items.map((item, idx) => (
              <div
                key={item.id}
                className="border border-gray-200 rounded-xl p-4 bg-[#FAFAFA] space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-mono font-bold text-gray-500">
                    PILLAR #{idx + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeWhyChooseItem(item.id)}
                    className="p-1 text-red-600 hover:bg-red-50 rounded"
                    title="Remove pillar"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <FieldInput
                  label="Title"
                  value={item.title}
                  onChange={(v) => updateWhyChooseItem(item.id, { title: v })}
                />
                <FieldTextarea
                  label="Description"
                  value={item.description}
                  onChange={(v) => updateWhyChooseItem(item.id, { description: v })}
                  rows={2}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {section === 'sections_intros' && (
        <div className="bg-white border border-gray-200 rounded-2xl p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
          <FieldInput
            label="Services Eyebrow"
            value={draft.services_eyebrow}
            onChange={(v) => updateField('services_eyebrow', v)}
          />
          <FieldInput
            label="Services Heading"
            value={draft.services_heading}
            onChange={(v) => updateField('services_heading', v)}
          />
          <FieldTextarea
            label="Services Subtitle"
            value={draft.services_subtitle}
            onChange={(v) => updateField('services_subtitle', v)}
            className="md:col-span-2"
            rows={2}
          />

          <FieldInput
            label="Projects Eyebrow"
            value={draft.projects_eyebrow}
            onChange={(v) => updateField('projects_eyebrow', v)}
          />
          <FieldInput
            label="Projects Heading"
            value={draft.projects_heading}
            onChange={(v) => updateField('projects_heading', v)}
          />
          <FieldTextarea
            label="Projects Subtitle"
            value={draft.projects_subtitle}
            onChange={(v) => updateField('projects_subtitle', v)}
            className="md:col-span-2"
            rows={2}
          />

          <FieldInput
            label="Team Eyebrow"
            value={draft.team_eyebrow}
            onChange={(v) => updateField('team_eyebrow', v)}
          />
          <FieldInput
            label="Team Heading"
            value={draft.team_heading}
            onChange={(v) => updateField('team_heading', v)}
          />
          <FieldTextarea
            label="Team Subtitle"
            value={draft.team_subtitle}
            onChange={(v) => updateField('team_subtitle', v)}
            className="md:col-span-2"
            rows={2}
          />

          <FieldInput
            label="Tech Tools Eyebrow"
            value={draft.tech_tools_eyebrow}
            onChange={(v) => updateField('tech_tools_eyebrow', v)}
          />
          <FieldInput
            label="Tech Tools Heading"
            value={draft.tech_tools_heading}
            onChange={(v) => updateField('tech_tools_heading', v)}
          />
          <FieldTextarea
            label="Tech Tools Subtitle"
            value={draft.tech_tools_subtitle}
            onChange={(v) => updateField('tech_tools_subtitle', v)}
            className="md:col-span-2"
            rows={2}
          />

          <FieldInput
            label="Skills Eyebrow"
            value={draft.skills_eyebrow}
            onChange={(v) => updateField('skills_eyebrow', v)}
          />
          <FieldInput
            label="Skills Heading"
            value={draft.skills_heading}
            onChange={(v) => updateField('skills_heading', v)}
          />
          <FieldTextarea
            label="Skills Subtitle"
            value={draft.skills_subtitle}
            onChange={(v) => updateField('skills_subtitle', v)}
            className="md:col-span-2"
            rows={2}
          />

          <FieldInput
            label="Solutions Heading"
            value={draft.solutions_heading}
            onChange={(v) => updateField('solutions_heading', v)}
          />
          <FieldInput
            label="Development Heading"
            value={draft.development_heading}
            onChange={(v) => updateField('development_heading', v)}
          />
          <FieldTextarea
            label="Solutions Subtitle"
            value={draft.solutions_subtitle}
            onChange={(v) => updateField('solutions_subtitle', v)}
            rows={2}
          />
          <FieldTextarea
            label="Development Subtitle"
            value={draft.development_subtitle}
            onChange={(v) => updateField('development_subtitle', v)}
            rows={2}
          />

          <FieldInput
            label="FAQ Eyebrow"
            value={draft.faq_eyebrow}
            onChange={(v) => updateField('faq_eyebrow', v)}
          />
          <FieldInput
            label="FAQ Heading"
            value={draft.faq_heading}
            onChange={(v) => updateField('faq_heading', v)}
          />
          <FieldTextarea
            label="FAQ Subtitle"
            value={draft.faq_subtitle}
            onChange={(v) => updateField('faq_subtitle', v)}
            className="md:col-span-2"
            rows={2}
          />
        </div>
      )}

      {section === 'contact_order_footer' && (
        <div className="bg-white border border-gray-200 rounded-2xl p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
          <FieldInput
            label="Contact Eyebrow"
            value={draft.contact_eyebrow}
            onChange={(v) => updateField('contact_eyebrow', v)}
          />
          <FieldInput
            label="Contact Heading"
            value={draft.contact_heading}
            onChange={(v) => updateField('contact_heading', v)}
          />
          <FieldTextarea
            label="Contact Subtitle"
            value={draft.contact_subtitle}
            onChange={(v) => updateField('contact_subtitle', v)}
            rows={2}
          />
          <FieldTextarea
            label="Contact Form Instructions"
            value={draft.contact_form_instruction}
            onChange={(v) => updateField('contact_form_instruction', v)}
            rows={2}
          />

          <FieldInput
            label="Order Page Title"
            value={draft.order_page_title}
            onChange={(v) => updateField('order_page_title', v)}
          />
          <FieldInput
            label="Client Tracker Title"
            value={draft.portal_page_title}
            onChange={(v) => updateField('portal_page_title', v)}
          />
          <FieldTextarea
            label="Order Page Subtitle"
            value={draft.order_page_subtitle}
            onChange={(v) => updateField('order_page_subtitle', v)}
            rows={2}
          />
          <FieldTextarea
            label="Client Tracker Subtitle"
            value={draft.portal_page_subtitle}
            onChange={(v) => updateField('portal_page_subtitle', v)}
            rows={2}
          />
          <FieldTextarea
            label="Order Form Guidance"
            value={draft.order_form_instruction}
            onChange={(v) => updateField('order_form_instruction', v)}
            rows={2}
          />
          <FieldTextarea
            label="Client Tracker Lookup Guidance"
            value={draft.portal_lookup_instruction}
            onChange={(v) => updateField('portal_lookup_instruction', v)}
            rows={2}
          />

          <FieldInput
            label="Footer Headline Line 1"
            value={draft.footer_tagline_line1}
            onChange={(v) => updateField('footer_tagline_line1', v)}
          />
          <FieldInput
            label="Footer Headline Line 2"
            value={draft.footer_tagline_line2}
            onChange={(v) => updateField('footer_tagline_line2', v)}
          />
          <FieldTextarea
            label="Footer Description"
            value={draft.footer_description}
            onChange={(v) => updateField('footer_description', v)}
            className="md:col-span-2"
            rows={2}
          />

          <FieldInput
            label="Loading Message"
            value={draft.status_loading_message}
            onChange={(v) => updateField('status_loading_message', v)}
          />
          <FieldInput
            label="Empty State Message"
            value={draft.status_empty_message}
            onChange={(v) => updateField('status_empty_message', v)}
          />
          <FieldInput
            label="Error Message"
            value={draft.status_error_message}
            onChange={(v) => updateField('status_error_message', v)}
          />
          <FieldInput
            label="Success Message"
            value={draft.status_success_message}
            onChange={(v) => updateField('status_success_message', v)}
          />
        </div>
      )}

      {section === 'custom_blocks' && (
        <div className="bg-white border border-gray-200 rounded-2xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[#111111]">
                Custom Page Content Blocks
              </h3>
              <p className="text-xs text-gray-500">
                Add optional published callout sections onto public pages without altering core site templates.
              </p>
            </div>
            <button
              type="button"
              onClick={addCustomBlock}
              className="px-3.5 py-2 rounded-xl bg-[#111111] text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5 text-[#B7FF00]" />
              <span>Add Custom Block</span>
            </button>
          </div>

          {draft.custom_blocks.length === 0 ? (
            <div className="p-8 text-center border border-dashed border-gray-300 rounded-xl text-xs text-gray-500">
              No custom blocks yet. Add a block whenever you want to publish a bespoke agency announcement or section callout.
            </div>
          ) : (
            <div className="space-y-4">
              {draft.custom_blocks.map((block, index) => (
                <div
                  key={block.id}
                  className="border border-gray-200 rounded-xl p-4 bg-[#FAFAFA] space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-mono font-bold text-[#111111]">
                      BLOCK #{index + 1} · {block.section_key}
                    </span>
                    <div className="flex items-center gap-3">
                      <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={block.is_published}
                          onChange={(e) =>
                            updateCustomBlock(block.id, {
                              is_published: e.target.checked,
                            })
                          }
                          className="rounded border-gray-300"
                        />
                        <span>Published</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => removeCustomBlock(block.id)}
                        className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg"
                        title="Delete custom block"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                        Target Page
                      </label>
                      <select
                        value={block.page_target}
                        onChange={(e) =>
                          updateCustomBlock(block.id, {
                            page_target: e.target.value as CustomContentPageTarget,
                          })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-gray-200 bg-white text-xs text-[#111111]"
                      >
                        {PAGE_TARGETS.map((target) => (
                          <option key={target} value={target}>
                            {target}
                          </option>
                        ))}
                      </select>
                    </div>
                    <FieldInput
                      label="Section Key"
                      value={block.section_key}
                      onChange={(v) => updateCustomBlock(block.id, { section_key: v })}
                    />
                    <FieldInput
                      label="Eyebrow"
                      value={block.eyebrow}
                      onChange={(v) => updateCustomBlock(block.id, { eyebrow: v })}
                    />
                    <FieldInput
                      label="Heading"
                      value={block.title}
                      onChange={(v) => updateCustomBlock(block.id, { title: v })}
                      className="md:col-span-3"
                    />
                    <FieldTextarea
                      label="Body Copy"
                      value={block.body}
                      onChange={(v) => updateCustomBlock(block.id, { body: v })}
                      className="md:col-span-3"
                      rows={2}
                    />
                    <FieldInput
                      label="CTA Label (Optional)"
                      value={block.cta_label || ''}
                      onChange={(v) => updateCustomBlock(block.id, { cta_label: v })}
                    />
                    <FieldInput
                      label="CTA Route (Optional)"
                      value={block.cta_href || ''}
                      onChange={(v) => updateCustomBlock(block.id, { cta_href: v })}
                    />
                    <div>
                      <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                        Display Order
                      </label>
                      <input
                        type="number"
                        value={block.display_order}
                        onChange={(e) =>
                          updateCustomBlock(block.id, {
                            display_order: Number(e.target.value) || 1,
                          })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-gray-200 bg-white text-xs text-[#111111]"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </form>
  );
}

function FieldInput({
  label,
  value,
  onChange,
  className = '',
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  return (
    <div className={className}>
      <label className="block text-[11px] font-semibold text-gray-600 mb-1">
        {label}
      </label>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3 py-2 rounded-lg border border-gray-200 bg-white text-xs text-[#111111] focus:outline-none focus:border-[#164BFF]"
      />
    </div>
  );
}

function FieldTextarea({
  label,
  value,
  onChange,
  className = '',
  rows = 3,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  className?: string;
  rows?: number;
}) {
  return (
    <div className={className}>
      <label className="block text-[11px] font-semibold text-gray-600 mb-1">
        {label}
      </label>
      <textarea
        value={value}
        rows={rows}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3 py-2 rounded-lg border border-gray-200 bg-white text-xs text-[#111111] focus:outline-none focus:border-[#164BFF]"
      />
    </div>
  );
}
