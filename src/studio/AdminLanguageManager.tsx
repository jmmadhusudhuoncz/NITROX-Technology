import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Globe,
  Plus,
  Save,
  Trash2,
  AlertCircle,
  Languages,
  RefreshCw,
} from 'lucide-react';
import { useSite } from '../context/SiteContext';
import {
  CORE_LANGUAGES,
  normalizeSiteLanguageConfig,
  type LanguageDefinition,
  type SiteLanguageConfig,
} from '../i18n/languages';
import { EN_TRANSLATIONS, type TranslationKey } from '../i18n/en';
import { saveAdaptiveSiteSettings } from '../utils/schemaAdapter';
import { supabase, isSupabaseConfigured } from '../lib/supabase';

interface AdminLanguageManagerProps {
  onSaved: () => void | Promise<void>;
}

const EDITABLE_OVERRIDE_KEYS: Array<{ key: TranslationKey; label: string }> = [
  { key: 'nav.home', label: 'Navigation: Home' },
  { key: 'nav.about', label: 'Navigation: About' },
  { key: 'nav.projects', label: 'Navigation: Projects' },
  { key: 'nav.services', label: 'Navigation: Services' },
  { key: 'nav.teams', label: 'Navigation: Our Teams' },
  { key: 'nav.contact', label: 'Navigation: Contact' },
  { key: 'nav.getQuote', label: 'Header CTA: Get a Quote' },
  { key: 'hero.ctaOrder', label: 'Hero Primary CTA' },
  { key: 'hero.ctaBook', label: 'Hero Secondary CTA' },
  { key: 'projects.heading', label: 'Featured Projects Heading' },
  { key: 'projects.subtitle', label: 'Featured Projects Subtitle' },
  { key: 'services.heading', label: 'Services Heading' },
  { key: 'team.heading', label: 'Our Teams Heading' },
  { key: 'contact.heading', label: 'Contact Section Heading' },
  { key: 'footer.engineeredBy', label: 'Footer Attribution' },
];

export function AdminLanguageManager({ onSaved }: AdminLanguageManagerProps) {
  const { settings } = useSite();
  const [config, setConfig] = useState<SiteLanguageConfig>(() =>
    normalizeSiteLanguageConfig(settings.language_config)
  );
  const [selectedOverrideLang, setSelectedOverrideLang] = useState<string>('bn');
  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newNativeName, setNewNativeName] = useState('');
  const [newDirection, setNewDirection] = useState<'ltr' | 'rtl'>('ltr');
  const [newRegion, setNewRegion] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const allLanguages = useMemo(() => {
    const disabledSet = new Set(config.disabledCodes.map((c) => c.toLowerCase()));
    const builtIns = CORE_LANGUAGES.map((l) => ({
      ...l,
      isEnabled: l.code === 'en' ? true : !disabledSet.has(l.code.toLowerCase()),
    }));
    const customs = config.customLanguages.map((c) => ({
      ...c,
      isBuiltIn: false,
      isEnabled: !disabledSet.has(c.code.toLowerCase()) && c.isEnabled !== false,
    }));
    return [...builtIns, ...customs];
  }, [config]);

  const enabledCount = allLanguages.filter((l) => l.isEnabled).length;

  const toggleLanguage = (code: string) => {
    if (code === 'en') return; // English always stays enabled as fallback
    setConfig((prev) => {
      const exists = prev.disabledCodes.includes(code);
      const nextDisabled = exists
        ? prev.disabledCodes.filter((c) => c !== code)
        : [...prev.disabledCodes, code];
      const nextDefault =
        !exists && prev.defaultLanguage === code ? 'en' : prev.defaultLanguage;
      return {
        ...prev,
        defaultLanguage: nextDefault,
        disabledCodes: nextDisabled,
      };
    });
  };

  const handleAddCustomLanguage = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const code = newCode.trim().replace(/[^a-zA-Z0-9-]/g, '');
    const name = newName.trim();
    const nativeName = newNativeName.trim();
    if (!code || code.length < 2 || code.length > 10 || !name || !nativeName) {
      setFeedback({
        type: 'error',
        message: 'Enter a valid language code (e.g., "sv", "fa"), English name, and native name.',
      });
      return;
    }
    const duplicate = allLanguages.some(
      (l) => l.code.toLowerCase() === code.toLowerCase()
    );
    if (duplicate) {
      setFeedback({
        type: 'error',
        message: `Language code "${code}" already exists.`,
      });
      return;
    }

    const customEntry: LanguageDefinition = {
      code,
      name,
      nativeName,
      direction: newDirection,
      bcp47: code,
      regionLabel: newRegion.trim() || 'International',
      isBuiltIn: false,
      isEnabled: true,
    };

    setConfig((prev) => ({
      ...prev,
      customLanguages: [...prev.customLanguages, customEntry],
    }));
    setSelectedOverrideLang(code);
    setNewCode('');
    setNewName('');
    setNewNativeName('');
    setNewDirection('ltr');
    setNewRegion('');
    setFeedback({
      type: 'success',
      message: `Added "${nativeName}" (${code}). Click "Save Language Configuration" to persist to Supabase.`,
    });
  };

  const removeCustomLanguage = (code: string) => {
    setConfig((prev) => ({
      ...prev,
      defaultLanguage: prev.defaultLanguage === code ? 'en' : prev.defaultLanguage,
      disabledCodes: prev.disabledCodes.filter((c) => c !== code),
      customLanguages: prev.customLanguages.filter((c) => c.code !== code),
    }));
  };

  const updateOverrideValue = (langCode: string, key: TranslationKey, value: string) => {
    setConfig((prev) => {
      const currentMap = { ...(prev.translationOverrides[langCode] || {}) };
      if (value.trim()) {
        currentMap[key] = value;
      } else {
        delete currentMap[key];
      }
      return {
        ...prev,
        translationOverrides: {
          ...prev.translationOverrides,
          [langCode]: currentMap,
        },
      };
    });
  };

  const handleSave = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      // 1. Persist verified language configuration into site_settings (works immediately on live DB)
      const saveRes = await saveAdaptiveSiteSettings({
        language_config: config,
      });

      if (!saveRes.success) {
        setSaving(false);
        setFeedback({
          type: 'error',
          message:
            saveRes.error ||
            'Failed to save language settings to Supabase. Please verify your Super Admin session.',
        });
        return;
      }

      // 2. Best-effort sync to public.site_languages table when Migration 026 is deployed
      if (isSupabaseConfigured && supabase) {
        try {
          const rows = allLanguages.map((lang, idx) => ({
            code: lang.code,
            name: lang.name,
            native_name: lang.nativeName,
            direction: lang.direction,
            bcp47: lang.bcp47,
            region_label: lang.regionLabel,
            google_font_href: lang.googleFontHref || null,
            is_enabled: lang.isEnabled !== false,
            is_default: config.defaultLanguage === lang.code,
            display_order: idx + 1,
            translation_overrides: config.translationOverrides[lang.code] || {},
            updated_at: new Date().toISOString(),
          }));
          await supabase.from('site_languages').upsert(rows, { onConflict: 'code' });
        } catch {
          // Table may not exist yet before Migration 026 is applied; site_settings persistence already verified.
        }
      }

      await onSaved();
      setSaving(false);
      setFeedback({
        type: 'success',
        message: `Saved & verified ${enabledCount} enabled website languages in Supabase.`,
      });
    } catch (err) {
      setSaving(false);
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unexpected save error.',
      });
    }
  };

  return (
    <div className="space-y-6" data-testid="admin-language-manager">
      {/* Header & Save Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl bg-[#FFFFFF] border border-[#E5E7EB]">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-[#164BFF]">
            <Languages className="w-4 h-4" />
            <span>Website Language Management (17+ Languages · RTL Ready)</span>
          </div>
          <h3 className="font-display text-lg font-bold text-[#111111]">
            Public Multilingual &amp; RTL Configuration
          </h3>
          <p className="text-xs text-[#4B5563]">
            Enable or disable public website languages, set the default language, add new languages with LTR/RTL support, and customize UI translations. Admin Panel stays private and unaffected.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={saving}
          data-testid="admin-save-languages-btn"
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#164BFF] hover:bg-[#0E35C4] disabled:opacity-60 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
        >
          {saving ? (
            <RefreshCw className="w-4 h-4 animate-spin" />
          ) : (
            <Save className="w-4 h-4" />
          )}
          <span>{saving ? 'Saving...' : 'Save Language Configuration'}</span>
        </button>
      </div>

      {feedback && (
        <div
          role="status"
          className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Default Language & Active Summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-4 rounded-2xl bg-[#FFFFFF] border border-[#E5E7EB] space-y-2">
          <label
            htmlFor="admin-default-lang"
            className="block text-xs font-bold text-[#111111]"
          >
            Default Public Website Language
          </label>
          <select
            id="admin-default-lang"
            value={config.defaultLanguage}
            onChange={(e) =>
              setConfig((prev) => ({
                ...prev,
                defaultLanguage: e.target.value,
                disabledCodes: prev.disabledCodes.filter((c) => c !== e.target.value),
              }))
            }
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#F9FAFB] border border-[#D1D5DB] text-xs font-semibold text-[#111111]"
          >
            {allLanguages
              .filter((l) => l.isEnabled)
              .map((l) => (
                <option key={l.code} value={l.code}>
                  {l.nativeName} — {l.name} ({l.code})
                </option>
              ))}
          </select>
        </div>

        <div className="p-4 rounded-2xl bg-[#FFFFFF] border border-[#E5E7EB] flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold text-[#111111]">Enabled Public Languages</p>
            <p className="text-[11px] text-[#4B5563] mt-0.5">
              Arabic (ar) &amp; Urdu (ur) automatically activate RTL layout &amp; typography.
            </p>
          </div>
          <span className="px-3.5 py-2 rounded-xl bg-[#164BFF]/10 text-[#164BFF] font-mono text-sm font-extrabold">
            {enabledCount} / {allLanguages.length}
          </span>
        </div>
      </div>

      {/* Language Directory Toggle Grid */}
      <div className="p-5 rounded-2xl bg-[#FFFFFF] border border-[#E5E7EB] space-y-4">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-bold text-[#111111] flex items-center gap-2">
            <Globe className="w-4 h-4 text-[#164BFF]" />
            <span>Supported Languages Directory</span>
          </h4>
          <span className="text-[11px] text-[#6B7280]">
            English (en) remains permanently active as safe fallback
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {allLanguages.map((lang) => {
            const isDefault = config.defaultLanguage === lang.code;
            return (
              <div
                key={lang.code}
                className={`p-3.5 rounded-xl border flex items-center justify-between gap-2 ${
                  lang.isEnabled
                    ? 'bg-[#F8FAFF] border-[#164BFF]/25'
                    : 'bg-[#F9FAFB] border-[#E5E7EB] opacity-65'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-bold text-[#111111] truncate" dir={lang.direction}>
                      {lang.nativeName}
                    </span>
                    <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-black/5 text-[#4B5563]">
                      {lang.code}
                    </span>
                    {lang.direction === 'rtl' && (
                      <span className="font-mono text-[9.5px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-bold">
                        RTL
                      </span>
                    )}
                    {isDefault && (
                      <span className="font-mono text-[9.5px] px-1.5 py-0.5 rounded bg-[#164BFF] text-white font-bold">
                        DEFAULT
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[#6B7280] truncate mt-0.5">
                    {lang.name} · {lang.regionLabel}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {!lang.isBuiltIn && (
                    <button
                      type="button"
                      onClick={() => removeCustomLanguage(lang.code)}
                      aria-label={`Remove ${lang.name}`}
                      className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={lang.code === 'en'}
                    onClick={() => toggleLanguage(lang.code)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                      lang.code === 'en'
                        ? 'bg-emerald-100 text-emerald-800 cursor-not-allowed'
                        : lang.isEnabled
                        ? 'bg-[#164BFF] text-white cursor-pointer'
                        : 'bg-[#E5E7EB] text-[#4B5563] cursor-pointer'
                    }`}
                  >
                    {lang.isEnabled ? 'Enabled' : 'Disabled'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Add Future Language Form */}
      <form
        onSubmit={handleAddCustomLanguage}
        className="p-5 rounded-2xl bg-[#FFFFFF] border border-[#E5E7EB] space-y-4"
      >
        <h4 className="text-sm font-bold text-[#111111] flex items-center gap-2">
          <Plus className="w-4 h-4 text-[#164BFF]" />
          <span>Add Additional Future Language</span>
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <input
            type="text"
            value={newCode}
            onChange={(e) => setNewCode(e.target.value)}
            placeholder="Code (e.g. sv, fa, ms)"
            className="px-3 py-2 rounded-xl border border-[#D1D5DB] text-xs text-[#111111]"
          />
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="English Name (e.g. Swedish)"
            className="px-3 py-2 rounded-xl border border-[#D1D5DB] text-xs text-[#111111]"
          />
          <input
            type="text"
            value={newNativeName}
            onChange={(e) => setNewNativeName(e.target.value)}
            placeholder="Native Name (e.g. Svenska)"
            className="px-3 py-2 rounded-xl border border-[#D1D5DB] text-xs text-[#111111]"
          />
          <select
            value={newDirection}
            onChange={(e) => setNewDirection(e.target.value === 'rtl' ? 'rtl' : 'ltr')}
            className="px-3 py-2 rounded-xl border border-[#D1D5DB] text-xs text-[#111111]"
          >
            <option value="ltr">Left-to-Right (LTR)</option>
            <option value="rtl">Right-to-Left (RTL)</option>
          </select>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#111111] hover:bg-[#164BFF] text-white text-xs font-bold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Language</span>
          </button>
        </div>
      </form>

      {/* Custom Translation Overrides Editor */}
      <div className="p-5 rounded-2xl bg-[#FFFFFF] border border-[#E5E7EB] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h4 className="text-sm font-bold text-[#111111]">
              Custom Translation Overrides
            </h4>
            <p className="text-[11px] text-[#6B7280]">
              Override any key public UI label per language. Leave blank to use the built-in native translation.
            </p>
          </div>
          <select
            value={selectedOverrideLang}
            onChange={(e) => setSelectedOverrideLang(e.target.value)}
            className="px-3 py-2 rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] text-xs font-semibold text-[#111111]"
          >
            {allLanguages.map((l) => (
              <option key={l.code} value={l.code}>
                {l.nativeName} ({l.name} · {l.code})
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {EDITABLE_OVERRIDE_KEYS.map(({ key, label }) => {
            const currentVal = config.translationOverrides[selectedOverrideLang]?.[key] || '';
            return (
              <div key={key} className="space-y-1">
                <label className="block text-[11px] font-semibold text-[#374151]">
                  {label}{' '}
                  <span className="font-mono text-[10px] text-[#9CA3AF]">
                    ({EN_TRANSLATIONS[key]})
                  </span>
                </label>
                <input
                  type="text"
                  value={currentVal}
                  onChange={(e) =>
                    updateOverrideValue(selectedOverrideLang, key, e.target.value)
                  }
                  placeholder={`Default (${EN_TRANSLATIONS[key]})`}
                  className="w-full px-3 py-2 rounded-xl border border-[#D1D5DB] text-xs text-[#111111] focus:outline-none focus:border-[#164BFF]"
                />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
