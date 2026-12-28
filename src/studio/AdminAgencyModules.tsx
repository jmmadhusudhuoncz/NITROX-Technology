import React, { useEffect, useState } from 'react';
import {
  Sparkles,
  Megaphone,
  PanelBottom,
  Search,
  Save,
  Plus,
  Trash2,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../lib/supabaseClient';
import { useSite } from '../context/SiteContext';
import { logStudioActivity } from '../lib/cmsService';
import {
  BASELINE_ANIMATION_SETTINGS,
  BASELINE_CTA_BLOCKS,
  BASELINE_FOOTER_SETTINGS,
} from '../utils/agencyUpgrade';
import { SiteSettingsEditor } from './StudioSpecialViews';
import { GenericCrudManager } from './StudioManagers';
import { CRUD_MODULES } from './moduleConfigs';
import { saveAdaptiveSiteSettings } from '../utils/schemaAdapter';
import {
  resolvePageSeoMetadata,
  getStoredPrivacyTrafficEvents,
  summarizePrivacyTraffic,
  getStoredGdprConsent,
  clearStoredPrivacyTrafficEvents,
} from '../utils/seoTraffic';
import type {
  AnimationSettings,
  CtaBlock,
  FooterSettings,
} from '../types/database';

async function saveSiteSettingsPartial(
  settingsId: string | undefined,
  patch: Record<string, unknown>
): Promise<{ ok: boolean; error?: string }> {
  const res = await saveAdaptiveSiteSettings({
    id: settingsId,
    ...patch,
  });
  if (!res.success) {
    return { ok: false, error: res.error || 'Could not save site settings.' };
  }
  await logStudioActivity('update', 'site_settings', settingsId);
  return { ok: true };
}

/* ============================================================================
   1. ANIMATION MANAGER
   ============================================================================ */
export function AdminAnimationManager({
  onSaved,
}: {
  onSaved: () => Promise<void>;
}) {
  const { settings } = useSite();
  const [anim, setAnim] = useState<AnimationSettings>({
    ...BASELINE_ANIMATION_SETTINGS,
    ...(settings.animation_settings || {}),
  });
  const [enableGlobal, setEnableGlobal] = useState(
    settings.theme_settings?.enable_animations !== false
  );
  const [respectOs, setRespectOs] = useState(
    settings.theme_settings?.respect_reduced_motion !== false
  );
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(
    null
  );

  useEffect(() => {
    setAnim({
      ...BASELINE_ANIMATION_SETTINGS,
      ...(settings.animation_settings || {}),
    });
    setEnableGlobal(settings.theme_settings?.enable_animations !== false);
    setRespectOs(settings.theme_settings?.respect_reduced_motion !== false);
  }, [settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    const res = await saveSiteSettingsPartial(settings.id, {
      animation_settings: anim,
      theme_settings: {
        ...(settings.theme_settings || {}),
        enable_animations: enableGlobal,
        respect_reduced_motion: respectOs,
      },
    });
    setSaving(false);
    if (res.ok) {
      await onSaved();
      setFeedback({
        type: 'ok',
        msg: 'Animation & page transition settings saved and applied live.',
      });
    } else {
      setFeedback({ type: 'err', msg: res.error || 'Could not save animation settings.' });
    }
  };

  return (
    <form onSubmit={handleSave} className="max-w-4xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white flex items-center gap-2.5">
            <Sparkles className="w-6 h-6 text-[#B7FF00]" />
            <span>Animation Manager</span>
          </h1>
          <p className="text-xs text-[#7C8794] mt-1">
            Control Framer Motion page transitions, scroll reveals, text animations, 3D card tilt, parallax depth, scroll progress bar, and Back-to-Top button.
          </p>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2.5 rounded-xl bg-[#B7FF00] hover:bg-[#C8FF33] text-[#080D12] font-bold text-xs inline-flex items-center gap-2 disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'Saving...' : 'Save Animation Settings'}</span>
        </button>
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-xl flex items-center gap-2.5 text-xs ${
            feedback.type === 'ok'
              ? 'bg-[#22C55E]/10 border border-[#22C55E]/30 text-[#22C55E]'
              : 'bg-[#EF4444]/10 border border-[#EF4444]/30 text-[#EF4444]'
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

      <div className="bg-[#111820] border border-white/10 rounded-2xl p-6 space-y-5">
        <h2 className="font-display text-base font-bold text-[#B7FF00]">
          Page Transition Engine
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
              Route Transition Style
            </label>
            <select
              value={anim.page_transition_style}
              onChange={(e) =>
                setAnim({
                  ...anim,
                  page_transition_style: e.target.value as AnimationSettings['page_transition_style'],
                })
              }
              className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
            >
              <option value="fade-slide">Fade + Subtle Slide + NVIDIA Green Sweep</option>
              <option value="scale-fade">Scale + Fade Depth Transition</option>
              <option value="minimal">Minimal Fast Crossfade</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
              Transition Duration (ms)
            </label>
            <input
              type="number"
              min={160}
              max={600}
              step={20}
              value={anim.transition_duration_ms}
              onChange={(e) =>
                setAnim({
                  ...anim,
                  transition_duration_ms: Number(e.target.value) || 340,
                })
              }
              className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-xs">
          {(
            [
              { key: 'page_transitions_enabled', label: 'Enable Smooth Page Route Transitions' },
              { key: 'scroll_reveal_enabled', label: 'Enable Section & Staggered Card Scroll Reveal' },
              { key: 'text_animations_enabled', label: 'Enable Word & Character Heading Animations' },
              { key: 'card_tilt_enabled', label: 'Enable Interactive 3D Glass Card Hover Tilt' },
              { key: 'parallax_enabled', label: 'Enable Subtle Desktop Parallax Effects' },
              { key: 'scroll_progress_enabled', label: 'Show Sticky Header Scroll Progress Bar' },
              { key: 'back_to_top_enabled', label: 'Show Floating Back-to-Top Button' },
            ] as const
          ).map((toggle) => (
            <label
              key={toggle.key}
              className="flex items-center gap-2.5 p-3 rounded-xl bg-[#080D12] border border-white/10 cursor-pointer"
            >
              <input
                type="checkbox"
                checked={anim[toggle.key]}
                onChange={(e) => setAnim({ ...anim, [toggle.key]: e.target.checked })}
                className="accent-[#B7FF00]"
              />
              <span className="text-[#D6DFE8]">{toggle.label}</span>
            </label>
          ))}
        </div>

        <div className="border-t border-white/10 pt-4 flex flex-wrap gap-6 text-xs">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={enableGlobal}
              onChange={(e) => setEnableGlobal(e.target.checked)}
              className="accent-[#B7FF00]"
            />
            <span className="text-white font-semibold">Master Motion Switch (All Public Animations)</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={respectOs}
              onChange={(e) => setRespectOs(e.target.checked)}
              className="accent-[#B7FF00]"
            />
            <span className="text-[#B8C2CC]">Respect OS prefers-reduced-motion</span>
          </label>
        </div>
      </div>
    </form>
  );
}

/* ============================================================================
   2. CTA MANAGER (ADD / EDIT / DELETE / PUBLISH / REORDER)
   ============================================================================ */
export function AdminCtaManager({
  onSaved,
}: {
  onSaved: () => Promise<void>;
}) {
  const { settings } = useSite();
  const [blocks, setBlocks] = useState<CtaBlock[]>(
    settings.cta_blocks && settings.cta_blocks.length > 0
      ? settings.cta_blocks
      : BASELINE_CTA_BLOCKS
  );
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(
    null
  );

  useEffect(() => {
    setBlocks(
      settings.cta_blocks && settings.cta_blocks.length > 0
        ? settings.cta_blocks
        : BASELINE_CTA_BLOCKS
    );
  }, [settings.cta_blocks]);

  const addBlock = () => {
    setBlocks((prev) => [
      ...prev,
      {
        id: `cta-${Date.now()}`,
        eyebrow: 'Start Building',
        headline: "Let's Build Together",
        highlight_word: 'Together',
        description: 'Share your project requirements directly with NITROX Technologies.',
        primary_label: 'Start a Project',
        primary_href: '/contact',
        secondary_label: 'View Services',
        secondary_href: '/services',
        placement: 'home',
        is_published: true,
        display_order: prev.length + 1,
      },
    ]);
  };

  const moveBlock = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= blocks.length) return;
    const copy = [...blocks];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    setBlocks(copy.map((b, i) => ({ ...b, display_order: i + 1 })));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    const normalized = blocks.map((b, i) => ({ ...b, display_order: i + 1 }));
    const res = await saveSiteSettingsPartial(settings.id, {
      cta_blocks: normalized,
    });
    setSaving(false);
    if (res.ok) {
      await onSaved();
      setFeedback({ type: 'ok', msg: 'CTA sections saved and published to Supabase.' });
    } else {
      setFeedback({ type: 'err', msg: res.error || 'Could not save CTA blocks.' });
    }
  };

  return (
    <form onSubmit={handleSave} className="max-w-5xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white flex items-center gap-2.5">
            <Megaphone className="w-6 h-6 text-[#B7FF00]" />
            <span>CTA Manager</span>
          </h1>
          <p className="text-xs text-[#7C8794] mt-1">
            Add, edit, delete, reorder, and publish conversion call-to-action banners (e.g. Homepage &ldquo;Let&apos;s Work Together&rdquo; CTA).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={addBlock}
            className="px-4 py-2.5 rounded-xl bg-[#1A2632] hover:bg-white/10 text-white font-bold text-xs inline-flex items-center gap-1.5 border border-white/10"
          >
            <Plus className="w-4 h-4" />
            <span>Add CTA</span>
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-xl bg-[#B7FF00] hover:bg-[#C8FF33] text-[#080D12] font-bold text-xs inline-flex items-center gap-2 disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save CTAs'}</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-xl flex items-center gap-2.5 text-xs ${
            feedback.type === 'ok'
              ? 'bg-[#22C55E]/10 border border-[#22C55E]/30 text-[#22C55E]'
              : 'bg-[#EF4444]/10 border border-[#EF4444]/30 text-[#EF4444]'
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

      <div className="space-y-4">
        {blocks.map((block, idx) => (
          <div
            key={block.id}
            className="bg-[#111820] border border-white/10 rounded-2xl p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono font-bold text-[#B7FF00]">
                  CTA #{idx + 1}
                </span>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase ${
                    block.is_published
                      ? 'bg-[#B7FF00]/20 text-[#B7FF00]'
                      : 'bg-white/10 text-[#9AA7B4]'
                  }`}
                >
                  {block.is_published ? 'Published' : 'Unpublished'}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => moveBlock(idx, -1)}
                  disabled={idx === 0}
                  className="p-1.5 rounded bg-white/5 text-[#B8C2CC] disabled:opacity-30"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => moveBlock(idx, 1)}
                  disabled={idx === blocks.length - 1}
                  className="p-1.5 rounded bg-white/5 text-[#B8C2CC] disabled:opacity-30"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setBlocks((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, is_published: !item.is_published } : item
                      )
                    )
                  }
                  className="p-1.5 rounded bg-white/5 text-[#B7FF00]"
                  title="Toggle Publish"
                >
                  {block.is_published ? (
                    <Eye className="w-3.5 h-3.5" />
                  ) : (
                    <EyeOff className="w-3.5 h-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setBlocks((prev) => prev.filter((_, i) => i !== idx))
                  }
                  className="p-1.5 rounded bg-white/5 text-red-400"
                  title="Delete CTA"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-mono text-[#B8C2CC] mb-1">
                  Eyebrow Label
                </label>
                <input
                  type="text"
                  value={block.eyebrow}
                  onChange={(e) =>
                    setBlocks((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, eyebrow: e.target.value } : item
                      )
                    )
                  }
                  className="w-full px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-mono text-[#B8C2CC] mb-1">
                  Headline
                </label>
                <input
                  type="text"
                  value={block.headline}
                  onChange={(e) =>
                    setBlocks((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, headline: e.target.value } : item
                      )
                    )
                  }
                  className="w-full px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-mono text-[#B8C2CC] mb-1">
                  Placement
                </label>
                <select
                  value={block.placement}
                  onChange={(e) =>
                    setBlocks((prev) =>
                      prev.map((item, i) =>
                        i === idx
                          ? { ...item, placement: e.target.value as CtaBlock['placement'] }
                          : item
                      )
                    )
                  }
                  className="w-full px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                >
                  <option value="home">Homepage CTA Banner</option>
                  <option value="global">Global Fallback</option>
                  <option value="services">Services Page</option>
                  <option value="projects">Projects Page</option>
                </select>
              </div>

              <div className="sm:col-span-3">
                <label className="block text-[11px] font-mono text-[#B8C2CC] mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={block.description}
                  onChange={(e) =>
                    setBlocks((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, description: e.target.value } : item
                      )
                    )
                  }
                  className="w-full px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-mono text-[#B8C2CC] mb-1">
                  Primary Button Label
                </label>
                <input
                  type="text"
                  value={block.primary_label}
                  onChange={(e) =>
                    setBlocks((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, primary_label: e.target.value } : item
                      )
                    )
                  }
                  className="w-full px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-mono text-[#B8C2CC] mb-1">
                  Primary Route / Link
                </label>
                <input
                  type="text"
                  value={block.primary_href}
                  onChange={(e) =>
                    setBlocks((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, primary_href: e.target.value } : item
                      )
                    )
                  }
                  className="w-full px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs font-mono text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-mono text-[#B8C2CC] mb-1">
                  Accent Highlight Word
                </label>
                <input
                  type="text"
                  value={block.highlight_word || ''}
                  onChange={(e) =>
                    setBlocks((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, highlight_word: e.target.value } : item
                      )
                    )
                  }
                  className="w-full px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-mono text-[#B8C2CC] mb-1">
                  Secondary Button Label
                </label>
                <input
                  type="text"
                  value={block.secondary_label || ''}
                  onChange={(e) =>
                    setBlocks((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, secondary_label: e.target.value } : item
                      )
                    )
                  }
                  className="w-full px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-mono text-[#B8C2CC] mb-1">
                  Secondary Route / Link
                </label>
                <input
                  type="text"
                  value={block.secondary_href || ''}
                  onChange={(e) =>
                    setBlocks((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, secondary_href: e.target.value } : item
                      )
                    )
                  }
                  className="w-full px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs font-mono text-white"
                />
              </div>
            </div>
          </div>
        ))}
      </div>
    </form>
  );
}

/* ============================================================================
   3. FOOTER MANAGER
   ============================================================================ */
export function AdminFooterManager({
  onSaved,
}: {
  onSaved: () => Promise<void>;
}) {
  const { settings } = useSite();
  const [footer, setFooter] = useState<FooterSettings>({
    ...BASELINE_FOOTER_SETTINGS,
    ...(settings.footer_settings || {}),
  });
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(
    null
  );

  useEffect(() => {
    setFooter({
      ...BASELINE_FOOTER_SETTINGS,
      ...(settings.footer_settings || {}),
    });
  }, [settings.footer_settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    const res = await saveSiteSettingsPartial(settings.id, {
      footer_settings: footer,
      footer_text: footer.agency_description,
    });
    setSaving(false);
    if (res.ok) {
      await onSaved();
      setFeedback({ type: 'ok', msg: 'Footer settings saved and synced live.' });
    } else {
      setFeedback({ type: 'err', msg: res.error || 'Could not save footer settings.' });
    }
  };

  return (
    <form onSubmit={handleSave} className="max-w-4xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white flex items-center gap-2.5">
            <PanelBottom className="w-6 h-6 text-[#B7FF00]" />
            <span>Footer Manager</span>
          </h1>
          <p className="text-xs text-[#7C8794] mt-1">
            Control multi-column footer agency description, copyright text, location line, and visible columns while keeping the discreet bottom ✕ Admin login button.
          </p>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2.5 rounded-xl bg-[#B7FF00] hover:bg-[#C8FF33] text-[#080D12] font-bold text-xs inline-flex items-center gap-2 disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'Saving...' : 'Save Footer Settings'}</span>
        </button>
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-xl flex items-center gap-2.5 text-xs ${
            feedback.type === 'ok'
              ? 'bg-[#22C55E]/10 border border-[#22C55E]/30 text-[#22C55E]'
              : 'bg-[#EF4444]/10 border border-[#EF4444]/30 text-[#EF4444]'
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

      <div className="bg-[#111820] border border-white/10 rounded-2xl p-6 space-y-4">
        <div>
          <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
            Agency Footer Description
          </label>
          <textarea
            rows={3}
            value={footer.agency_description}
            onChange={(e) =>
              setFooter({ ...footer, agency_description: e.target.value })
            }
            className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
              Copyright Line
            </label>
            <input
              type="text"
              value={footer.copyright_text}
              onChange={(e) =>
                setFooter({ ...footer, copyright_text: e.target.value })
              }
              className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
              Location Label
            </label>
            <input
              type="text"
              value={footer.location_label || ''}
              onChange={(e) =>
                setFooter({ ...footer, location_label: e.target.value })
              }
              className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-xs">
          {(
            [
              { key: 'show_quick_links', label: 'Show Quick Links Column' },
              { key: 'show_services_column', label: 'Show Services Column' },
              { key: 'show_contact_column', label: 'Show Direct Contact Column' },
              { key: 'show_social_icons', label: 'Show Official Social Media Icons' },
              { key: 'show_qr_card', label: 'Show Direct vCard QR Code' },
            ] as const
          ).map((item) => (
            <label
              key={item.key}
              className="flex items-center gap-2.5 p-3 rounded-xl bg-[#080D12] border border-white/10 cursor-pointer"
            >
              <input
                type="checkbox"
                checked={footer[item.key]}
                onChange={(e) => setFooter({ ...footer, [item.key]: e.target.checked })}
                className="accent-[#B7FF00]"
              />
              <span className="text-[#D6DFE8]">{item.label}</span>
            </label>
          ))}
        </div>
      </div>
    </form>
  );
}

/* ============================================================================
   4. SEO MANAGER (GLOBAL SEO + LEGAL + PER-PAGE SEO CRUD)
   ============================================================================ */
export function AdminSeoManager({
  onSaved,
}: {
  onSaved: () => Promise<void>;
}) {
  const { settings, pages, services, projects, teamMembers } = useSite();
  const [tab, setTab] = useState<'traffic_inspector' | 'global' | 'per_page'>('traffic_inspector');
  const [selectedRoute, setSelectedRoute] = useState<string>('/');
  const [trafficEvents, setTrafficEvents] = useState(() => getStoredPrivacyTrafficEvents());
  const consentRecord = getStoredGdprConsent();

  const refreshTraffic = () => {
    setTrafficEvents(getStoredPrivacyTrafficEvents());
  };

  const handleClearTraffic = () => {
    clearStoredPrivacyTrafficEvents();
    setTrafficEvents([]);
  };

  const trafficSummary = summarizePrivacyTraffic(trafficEvents);

  const inspectableRoutes = [
    { label: 'Home (/)', path: '/' },
    { label: 'About Agency (/about)', path: '/about' },
    { label: 'Services Catalog (/services)', path: '/services' },
    { label: 'Projects & Portfolio (/projects)', path: '/projects' },
    { label: 'Our Expert Team (/team)', path: '/team' },
    { label: 'Client Reviews (/reviews)', path: '/reviews' },
    { label: 'Contact & Inquiry (/contact)', path: '/contact' },
    { label: 'Start a Project Order (/order)', path: '/order' },
    { label: 'Client Portal (/portal)', path: '/portal' },
    ...(services.slice(0, 4).map((s) => ({
      label: `Service: ${s.name} (/services/${s.slug})`,
      path: `/services/${s.slug}`,
    })) || []),
    ...(projects.slice(0, 4).map((p) => ({
      label: `Project: ${p.name} (/projects/${p.slug})`,
      path: `/projects/${p.slug}`,
    })) || []),
  ];

  const resolvedSeo = resolvePageSeoMetadata({
    pathname: selectedRoute,
    origin: typeof window !== 'undefined' ? window.location.origin : 'https://nitrox.tech',
    settings,
    pages,
    services,
    projects,
    teamMembers,
  });

  return (
    <div className="space-y-6 text-[#111111]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] pb-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#111111] text-[#FFFFFF] flex items-center justify-center">
            <Search className="w-4 h-4" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-[#111111]">
              SEO Strategy &amp; GDPR Traffic Monitor
            </h2>
            <p className="text-xs text-[#6B7280]">
              Dynamic per-route meta tags, Schema.org JSON-LD, OpenGraph social cards &amp; privacy-first traffic analytics
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('traffic_inspector')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
              tab === 'traffic_inspector'
                ? 'bg-[#111111] text-[#FFFFFF]'
                : 'bg-[#F5F5F5] text-[#4B5563] hover:text-[#111111] border border-[#E5E7EB]'
            }`}
          >
            Dynamic SEO &amp; GDPR Traffic
          </button>
          <button
            type="button"
            onClick={() => setTab('global')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
              tab === 'global'
                ? 'bg-[#111111] text-[#FFFFFF]'
                : 'bg-[#F5F5F5] text-[#4B5563] hover:text-[#111111] border border-[#E5E7EB]'
            }`}
          >
            Global SEO, Privacy &amp; Terms
          </button>
          <button
            type="button"
            onClick={() => setTab('per_page')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
              tab === 'per_page'
                ? 'bg-[#111111] text-[#FFFFFF]'
                : 'bg-[#F5F5F5] text-[#4B5563] hover:text-[#111111] border border-[#E5E7EB]'
            }`}
          >
            Per-Page Custom Overrides
          </button>
        </div>
      </div>

      {tab === 'traffic_inspector' && (
        <div className="space-y-6">
          {/* GDPR-Compliant Privacy-First Traffic Monitor */}
          <div className="rounded-2xl bg-[#F5F5F5] border border-[#E5E7EB] p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[#111111] text-[#FFFFFF] text-[10px] font-mono font-bold uppercase tracking-wider">
                  GDPR · DNT · GPC COMPLIANT
                </span>
                <h3 className="font-display text-base font-bold text-[#111111] mt-1.5">
                  Privacy-First Site Traffic Monitoring
                </h3>
                <p className="text-xs text-[#4B5563] mt-0.5">
                  Records anonymous route visits only when the visitor explicitly opts in via the GDPR banner and browser Do-Not-Track / Global Privacy Control are not enabled. No IP addresses, cookies, or query parameters are ever stored.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={refreshTraffic}
                  className="px-3 py-1.5 rounded-lg bg-[#FFFFFF] hover:bg-[#E5E7EB] text-[#111111] border border-[#E5E7EB] text-xs font-semibold transition-colors"
                >
                  Refresh Metrics
                </button>
                <button
                  type="button"
                  onClick={handleClearTraffic}
                  className="px-3 py-1.5 rounded-lg bg-[#FFFFFF] hover:bg-[#FEE2E2] text-[#DC2626] border border-[#E5E7EB] text-xs font-semibold transition-colors"
                >
                  Clear Local Log
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 rounded-xl bg-[#FFFFFF] border border-[#E5E7EB]">
                <p className="text-[11px] font-mono uppercase text-[#6B7280]">
                  Current Browser Consent
                </p>
                <p className="font-display text-lg font-extrabold text-[#111111] mt-1">
                  {consentRecord === 'granted' ? 'Opted In (Active)' : 'Essential Only'}
                </p>
              </div>
              <div className="p-4 rounded-xl bg-[#FFFFFF] border border-[#E5E7EB]">
                <p className="text-[11px] font-mono uppercase text-[#6B7280]">
                  Consented Pageviews
                </p>
                <p className="font-display text-2xl font-extrabold text-[#111111] mt-1">
                  {trafficSummary.totalPageviews}
                </p>
              </div>
              <div className="p-4 rounded-xl bg-[#FFFFFF] border border-[#E5E7EB]">
                <p className="text-[11px] font-mono uppercase text-[#6B7280]">
                  Unique Public Routes
                </p>
                <p className="font-display text-2xl font-extrabold text-[#111111] mt-1">
                  {trafficSummary.uniquePaths}
                </p>
              </div>
              <div className="p-4 rounded-xl bg-[#FFFFFF] border border-[#E5E7EB]">
                <p className="text-[11px] font-mono uppercase text-[#6B7280]">
                  Viewport Breakdown
                </p>
                <p className="text-xs font-semibold text-[#111111] mt-2">
                  Desktop: {trafficSummary.viewportBreakdown.desktop} · Tablet:{' '}
                  {trafficSummary.viewportBreakdown.tablet} · Mobile:{' '}
                  {trafficSummary.viewportBreakdown.mobile}
                </p>
              </div>
            </div>

            {trafficSummary.topPages.length > 0 && (
              <div className="rounded-xl bg-[#FFFFFF] border border-[#E5E7EB] p-4 space-y-2">
                <p className="text-xs font-bold text-[#111111]">
                  Top Visited Routes (Anonymized)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {trafficSummary.topPages.map((row) => (
                    <div
                      key={row.path}
                      className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#F5F5F5] text-xs"
                    >
                      <code className="font-mono font-semibold text-[#111111]">
                        {row.path}
                      </code>
                      <span className="font-mono font-bold text-[#164BFF]">
                        {row.views} views
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Dynamic Route Meta-Tag & Schema.org JSON-LD Live Inspector */}
          <div className="rounded-2xl bg-[#FFFFFF] border border-[#E5E7EB] p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E5E7EB] pb-4">
              <div>
                <h3 className="font-display text-base font-bold text-[#111111]">
                  Dynamic Route Meta-Tag &amp; Schema.org JSON-LD Inspector
                </h3>
                <p className="text-xs text-[#6B7280]">
                  Preview the exact dynamic SEO metadata generated automatically for every public, service, project, and portal route.
                </p>
              </div>

              <select
                aria-label="Inspect Route SEO"
                value={selectedRoute}
                onChange={(e) => setSelectedRoute(e.target.value)}
                className="px-3.5 py-2 rounded-xl bg-[#F5F5F5] border border-[#E5E7EB] text-xs font-semibold text-[#111111]"
              >
                {inspectableRoutes.map((r) => (
                  <option key={r.path} value={r.path}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-xl bg-[#F5F5F5] border border-[#E5E7EB] space-y-2.5">
                <div>
                  <span className="text-[10px] font-mono uppercase text-[#6B7280]">
                    Dynamic Title (&lt;title&gt; &amp; og:title)
                  </span>
                  <p className="font-bold text-[#111111] mt-0.5">{resolvedSeo.title}</p>
                </div>
                <div>
                  <span className="text-[10px] font-mono uppercase text-[#6B7280]">
                    Meta Description (&amp; og:description)
                  </span>
                  <p className="text-[#374151] leading-relaxed mt-0.5">
                    {resolvedSeo.description}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] font-mono uppercase text-[#6B7280]">
                    Keywords
                  </span>
                  <p className="text-[#374151] mt-0.5">{resolvedSeo.keywords}</p>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div>
                    <span className="text-[10px] font-mono uppercase text-[#6B7280]">
                      Canonical URL
                    </span>
                    <p className="font-mono text-[11px] text-[#111111] truncate mt-0.5">
                      {resolvedSeo.canonicalUrl}
                    </p>
                  </div>
                  <div>
                    <span className="text-[10px] font-mono uppercase text-[#6B7280]">
                      Robots Directive
                    </span>
                    <p className="font-mono text-[11px] font-bold text-[#111111] mt-0.5">
                      {resolvedSeo.robots}
                    </p>
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#111111] text-[#F9FAFB] space-y-2 overflow-x-auto">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono uppercase text-[#B7FF00]">
                    Generated Schema.org JSON-LD (@graph)
                  </span>
                  <span className="text-[10px] font-mono text-white/60">
                    application/ld+json
                  </span>
                </div>
                <pre className="text-[11px] font-mono leading-relaxed overflow-x-auto max-h-56">
                  {JSON.stringify(resolvedSeo.jsonLd, null, 2)}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'global' && (
        <SiteSettingsEditor onSaved={onSaved} initialTab="seo_legal" />
      )}

      {tab === 'per_page' && (
        <GenericCrudManager config={CRUD_MODULES.pages} onChanged={onSaved} />
      )}
    </div>
  );
}
