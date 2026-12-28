import React, { useState, useEffect } from 'react';
import {
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Save,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  ExternalLink,
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../lib/supabaseClient';
import { useSite } from '../context/SiteContext';
import { logStudioActivity, DEFAULT_SITE_SETTINGS } from '../lib/cmsService';
import { SocialPlatformIcon } from '../components/TechnologyIcon';
import { sanitizeSafeUrl } from '../utils/svgSanitizer';
import {
  BASELINE_CONTACT_CHANNELS,
  BASELINE_CONTACT_FORM_SETTINGS,
} from '../data/baselineShowcase';
import { saveAdaptiveSiteSettings } from '../utils/schemaAdapter';
import { resolveOrderScopeOptions } from '../utils/orderBudget';
import type { ContactChannel, ContactFormSettings } from '../types/database';

const PLATFORM_OPTIONS: { value: ContactChannel['platform']; label: string }[] = [
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'email', label: 'Email' },
  { value: 'facebook', label: 'Facebook' },
  { value: 'github', label: 'GitHub' },
  { value: 'x', label: 'X (Twitter)' },
  { value: 'youtube', label: 'YouTube' },
  { value: 'instagram', label: 'Instagram' },
  { value: 'phone', label: 'Phone' },
  { value: 'website', label: 'Website / Custom' },
];

export function AdminContactManager({
  onSaved,
}: {
  onSaved: () => Promise<void>;
}) {
  const { settings } = useSite();

  const [contactDisplayName, setContactDisplayName] = useState(
    settings.contact_display_name || 'Mr. Madhu Sudhuon Barman'
  );
  const [founderName, setFounderName] = useState(
    settings.founder_name || 'Mr. Jibon Barman'
  );
  const [whatsappNumber, setWhatsappNumber] = useState(
    settings.whatsapp_number || '+8801866075871'
  );
  const [whatsappUrl, setWhatsappUrl] = useState(
    settings.whatsapp_url || 'https://wa.me/8801866075871'
  );
  const [contactEmail, setContactEmail] = useState(
    settings.contact_email || 'nitroxtechnologybd@gmail.com'
  );
  const [contactLocation, setContactLocation] = useState(
    settings.contact_location || 'Bangladesh — Serving Global Clients'
  );
  const [availabilityStatus, setAvailabilityStatus] = useState(
    settings.availability_status || 'Available for Selected Projects & Collaborations'
  );
  const [footerText, setFooterText] = useState(
    settings.footer_text || DEFAULT_SITE_SETTINGS.footer_text
  );

  const [channels, setChannels] = useState<ContactChannel[]>(
    settings.contact_channels && settings.contact_channels.length > 0
      ? [...settings.contact_channels].sort((a, b) => a.display_order - b.display_order)
      : BASELINE_CONTACT_CHANNELS
  );

  const [formSettings, setFormSettings] = useState<ContactFormSettings>({
    ...BASELINE_CONTACT_FORM_SETTINGS,
    ...(settings.contact_form_settings || {}),
    scope_options: resolveOrderScopeOptions(settings.contact_form_settings),
  });

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(
    null
  );

  useEffect(() => {
    setContactDisplayName(settings.contact_display_name || 'Mr. Madhu Sudhuon Barman');
    setFounderName(settings.founder_name || 'Mr. Jibon Barman');
    setWhatsappNumber(settings.whatsapp_number || '+8801866075871');
    setWhatsappUrl(settings.whatsapp_url || 'https://wa.me/8801866075871');
    setContactEmail(settings.contact_email || 'nitroxtechnologybd@gmail.com');
    setContactLocation(settings.contact_location || 'Bangladesh — Serving Global Clients');
    setAvailabilityStatus(
      settings.availability_status || 'Available for Selected Projects & Collaborations'
    );
    setFooterText(settings.footer_text || DEFAULT_SITE_SETTINGS.footer_text);
    setChannels(
      settings.contact_channels && settings.contact_channels.length > 0
        ? [...settings.contact_channels].sort((a, b) => a.display_order - b.display_order)
        : BASELINE_CONTACT_CHANNELS
    );
    setFormSettings({
      ...BASELINE_CONTACT_FORM_SETTINGS,
      ...(settings.contact_form_settings || {}),
      scope_options: resolveOrderScopeOptions(settings.contact_form_settings),
    });
  }, [settings]);

  const handleAddChannel = () => {
    const nextOrder = channels.length + 1;
    setChannels([
      ...channels,
      {
        id: `ch-${Date.now()}`,
        platform: 'website',
        channel_type: 'social',
        label: 'New Channel',
        value: '',
        url: 'https://',
        icon_key: 'globe',
        display_order: nextOrder,
        is_enabled: true,
      },
    ]);
  };

  const handleUpdateChannel = (
    idx: number,
    patch: Partial<ContactChannel>
  ) => {
    setChannels((prev) =>
      prev.map((ch, i) => (i === idx ? { ...ch, ...patch } : ch))
    );
  };

  const handleMoveChannel = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= channels.length) return;
    const copy = [...channels];
    const tmp = copy[idx];
    copy[idx] = copy[target];
    copy[target] = tmp;
    setChannels(copy.map((c, i) => ({ ...c, display_order: i + 1 })));
  };

  const handleDeleteChannel = (idx: number) => {
    setChannels((prev) =>
      prev
        .filter((_, i) => i !== idx)
        .map((c, i) => ({ ...c, display_order: i + 1 }))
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

    const normalizedChannels = channels.map((c, idx) => ({
      ...c,
      url: sanitizeSafeUrl(c.url),
      display_order: idx + 1,
    }));

    // Build synced social_links dictionary from enabled channels
    const syncedSocials: Record<string, string> = {};
    for (const ch of normalizedChannels) {
      if (ch.is_enabled && ch.url && ch.url !== '#') {
        syncedSocials[ch.platform] = ch.url;
      }
    }

    const updatePayload = {
      contact_display_name: contactDisplayName.trim(),
      founder_name: founderName.trim(),
      whatsapp_number: whatsappNumber.trim(),
      whatsapp_url: sanitizeSafeUrl(whatsappUrl.trim()),
      contact_phone: whatsappNumber.trim(),
      contact_email: contactEmail.trim(),
      contact_location: contactLocation.trim(),
      availability_status: availabilityStatus.trim(),
      footer_text: footerText.trim(),
      contact_channels: normalizedChannels,
      contact_form_settings: formSettings,
      social_links: syncedSocials,
      updated_at: new Date().toISOString(),
    };

    const existingId = settings.id;
    const res = await saveAdaptiveSiteSettings({
      id: existingId,
      brand_name: settings.brand_name,
      tagline: settings.tagline,
      ...updatePayload,
    });

    setSaving(false);

    if (!res.success) {
      setFeedback({ type: 'err', msg: res.error || 'Could not save contact settings.' });
    } else {
      await logStudioActivity('update', 'contact_channels_and_settings', existingId);
      await onSaved();
      setFeedback({
        type: 'ok',
        msg: 'Contact details, social media channels, and Contact Form settings saved and synced across the public website.',
      });
    }
  };

  return (
    <form onSubmit={handleSave} className="max-w-5xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">
            Contact &amp; Social Media Manager
          </h1>
          <p className="text-xs text-[#7C8794] mt-1">
            Manage official display name, WhatsApp, email, Facebook, GitHub, X,
            custom contact cards, ordering, and Contact Form configuration.
          </p>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#B7FF00] hover:bg-[#C8FF33] text-[#080D12] font-bold text-xs disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'Saving...' : 'Save & Sync Contact Settings'}</span>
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

      {/* 1. Primary Contact Profile */}
      <div className="bg-[#111820] border border-white/10 rounded-2xl p-6 space-y-4">
        <h2 className="font-display text-base font-bold text-[#B7FF00]">
          1. Official Contact Profile
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
              Contact Display Name
            </label>
            <input
              type="text"
              value={contactDisplayName}
              onChange={(e) => setContactDisplayName(e.target.value)}
              className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
              Founder Name
            </label>
            <input
              type="text"
              value={founderName}
              onChange={(e) => setFounderName(e.target.value)}
              className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
              WhatsApp Number
            </label>
            <input
              type="text"
              value={whatsappNumber}
              onChange={(e) => setWhatsappNumber(e.target.value)}
              className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
              WhatsApp Direct Link
            </label>
            <input
              type="url"
              value={whatsappUrl}
              onChange={(e) => setWhatsappUrl(e.target.value)}
              className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
              Official Email Address
            </label>
            <input
              type="email"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
              Location / Service Region
            </label>
            <input
              type="text"
              value={contactLocation}
              onChange={(e) => setContactLocation(e.target.value)}
              className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
              Availability Status Notice
            </label>
            <input
              type="text"
              value={availabilityStatus}
              onChange={(e) => setAvailabilityStatus(e.target.value)}
              className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
              Footer Brand Description
            </label>
            <input
              type="text"
              value={footerText}
              onChange={(e) => setFooterText(e.target.value)}
              className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
            />
          </div>
        </div>
      </div>

      {/* 2. Contact Cards & Social Media Platforms (Add, Edit, Delete, Reorder, Enable/Disable) */}
      <div className="bg-[#111820] border border-white/10 rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-bold text-[#B7FF00]">
              2. Social Media &amp; Contact Channels ({channels.length})
            </h2>
            <p className="text-[11px] text-[#7C8794] mt-0.5">
              Changes update the Contact Page, Contact Cards, Footer, and Let&apos;s Talk sections automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={handleAddChannel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1A2632] hover:bg-[#B7FF00] text-white hover:text-[#080D12] text-xs font-bold transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Social / Contact Method</span>
          </button>
        </div>

        <div className="space-y-3">
          {channels.map((ch, idx) => (
            <div
              key={ch.id}
              className={`p-4 rounded-xl border transition-colors ${
                ch.is_enabled
                  ? 'bg-[#0B1218] border-white/10'
                  : 'bg-[#080D12]/60 border-white/5 opacity-60'
              }`}
            >
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
                {/* Live Icon Preview + Platform Picker */}
                <div className="md:col-span-3 flex items-center gap-2.5">
                  <span className="w-9 h-9 rounded-xl bg-[#141F2B] border border-white/10 flex items-center justify-center shrink-0">
                    <SocialPlatformIcon
                      platform={ch.icon_key || ch.platform}
                      size={18}
                      colored
                    />
                  </span>
                  <select
                    value={ch.platform}
                    onChange={(e) => {
                      const plat = e.target.value as ContactChannel['platform'];
                      handleUpdateChannel(idx, {
                        platform: plat,
                        icon_key: plat,
                      });
                    }}
                    className="w-full px-2.5 py-1.5 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                  >
                    {PLATFORM_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Label */}
                <div className="md:col-span-2">
                  <input
                    type="text"
                    value={ch.label}
                    onChange={(e) =>
                      handleUpdateChannel(idx, { label: e.target.value })
                    }
                    placeholder="Label"
                    className="w-full px-2.5 py-1.5 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                  />
                </div>

                {/* Display Value / Handle */}
                <div className="md:col-span-2">
                  <input
                    type="text"
                    value={ch.value}
                    onChange={(e) =>
                      handleUpdateChannel(idx, { value: e.target.value })
                    }
                    placeholder="Username or Phone"
                    className="w-full px-2.5 py-1.5 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                  />
                </div>

                {/* Target URL */}
                <div className="md:col-span-3">
                  <input
                    type="text"
                    value={ch.url}
                    onChange={(e) =>
                      handleUpdateChannel(idx, { url: e.target.value })
                    }
                    placeholder="https://... or mailto:..."
                    className="w-full px-2.5 py-1.5 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white font-mono"
                  />
                </div>

                {/* Reorder / Toggle / Delete Actions */}
                <div className="md:col-span-2 flex items-center justify-end gap-1">
                  <button
                    type="button"
                    onClick={() => handleMoveChannel(idx, -1)}
                    disabled={idx === 0}
                    title="Move Up"
                    className="p-1.5 rounded bg-white/5 hover:bg-white/10 text-[#B8C2CC] disabled:opacity-30"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMoveChannel(idx, 1)}
                    disabled={idx === channels.length - 1}
                    title="Move Down"
                    className="p-1.5 rounded bg-white/5 hover:bg-white/10 text-[#B8C2CC] disabled:opacity-30"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleUpdateChannel(idx, { is_enabled: !ch.is_enabled })
                    }
                    title={ch.is_enabled ? 'Disable Channel' : 'Enable Channel'}
                    className={`p-1.5 rounded ${
                      ch.is_enabled
                        ? 'bg-[#22C55E]/15 text-[#22C55E]'
                        : 'bg-white/5 text-[#7C8794]'
                    }`}
                  >
                    {ch.is_enabled ? (
                      <Eye className="w-3.5 h-3.5" />
                    ) : (
                      <EyeOff className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <a
                    href={sanitizeSafeUrl(ch.url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Test Link"
                    className="p-1.5 rounded bg-white/5 hover:bg-white/10 text-[#B7FF00]"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={() => handleDeleteChannel(idx)}
                    title="Delete Channel"
                    className="p-1.5 rounded bg-white/5 hover:bg-[#EF4444]/20 text-[#EF4444]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 3. Contact Form Configuration */}
      <div className="bg-[#111820] border border-white/10 rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-[#B7FF00]">
            3. Public Contact Form Settings
          </h2>
          <label className="flex items-center gap-2 text-xs text-white cursor-pointer">
            <input
              type="checkbox"
              checked={formSettings.enabled}
              onChange={(e) =>
                setFormSettings({ ...formSettings, enabled: e.target.checked })
              }
            />
            <span>Enable Public Inquiry Form</span>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
              Form Heading
            </label>
            <input
              type="text"
              value={formSettings.heading}
              onChange={(e) =>
                setFormSettings({ ...formSettings, heading: e.target.value })
              }
              className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
              Submit Button Label
            </label>
            <input
              type="text"
              value={formSettings.submit_label}
              onChange={(e) =>
                setFormSettings({ ...formSettings, submit_label: e.target.value })
              }
              className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
              Form Subheading
            </label>
            <input
              type="text"
              value={formSettings.subheadline}
              onChange={(e) =>
                setFormSettings({ ...formSettings, subheadline: e.target.value })
              }
              className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
              Success Confirmation Message
            </label>
            <textarea
              rows={2}
              value={formSettings.success_message}
              onChange={(e) =>
                setFormSettings({ ...formSettings, success_message: e.target.value })
              }
              className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
              Budget Dropdown Options (one per line)
            </label>
            <textarea
              rows={4}
              value={(formSettings.budget_options || []).join('\n')}
              onChange={(e) =>
                setFormSettings({
                  ...formSettings,
                  budget_options: e.target.value
                    .split('\n')
                    .map((s) => s.trim())
                    .filter(Boolean),
                })
              }
              className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
              Timeline Dropdown Options (one per line)
            </label>
            <textarea
              rows={4}
              value={(formSettings.timeline_options || []).join('\n')}
              onChange={(e) =>
                setFormSettings({
                  ...formSettings,
                  timeline_options: e.target.value
                    .split('\n')
                    .map((s) => s.trim())
                    .filter(Boolean),
                })
              }
              className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
              Order Page Project Scope Tiers (one per line)
            </label>
            <textarea
              rows={4}
              value={(formSettings.scope_options || []).join('\n')}
              onChange={(e) =>
                setFormSettings({
                  ...formSettings,
                  scope_options: e.target.value
                    .split('\n')
                    .map((s) => s.trim())
                    .filter(Boolean),
                })
              }
              className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
            />
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs text-white cursor-pointer">
          <input
            type="checkbox"
            checked={formSettings.require_privacy_consent}
            onChange={(e) =>
              setFormSettings({
                ...formSettings,
                require_privacy_consent: e.target.checked,
              })
            }
          />
          <span>Require Privacy Policy Consent Checkbox on Inquiry Form</span>
        </label>
      </div>
    </form>
  );
}
