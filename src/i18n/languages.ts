export type LanguageDirection = 'ltr' | 'rtl';

export interface LanguageDefinition {
  code: string;
  name: string;
  nativeName: string;
  direction: LanguageDirection;
  bcp47: string;
  regionLabel: string;
  googleFontHref?: string;
  isBuiltIn?: boolean;
  isEnabled?: boolean;
  customOverrides?: Record<string, string>;
}

export interface SiteLanguageConfig {
  defaultLanguage: string;
  disabledCodes: string[];
  customLanguages: LanguageDefinition[];
  translationOverrides: Record<string, Record<string, string>>;
}

export const LANGUAGE_STORAGE_KEY = 'nitrox_site_language_v1';

/**
 * All 17 initial NITROX Technology supported languages in exact requested order,
 * designed for seamless admin extensibility to add more languages later.
 */
export const CORE_LANGUAGES: readonly LanguageDefinition[] = [
  {
    code: 'en',
    name: 'English',
    nativeName: 'English',
    direction: 'ltr',
    bcp47: 'en',
    regionLabel: 'Global',
    isBuiltIn: true,
    isEnabled: true,
  },
  {
    code: 'bn',
    name: 'Bangla',
    nativeName: 'বাংলা',
    direction: 'ltr',
    bcp47: 'bn-BD',
    regionLabel: 'Bangladesh & India',
    googleFontHref:
      'https://fonts.googleapis.com/css2?family=Noto+Sans+Bengali:wght@400;500;600;700&display=swap',
    isBuiltIn: true,
    isEnabled: true,
  },
  {
    code: 'hi',
    name: 'Hindi',
    nativeName: 'हिन्दी',
    direction: 'ltr',
    bcp47: 'hi-IN',
    regionLabel: 'India',
    googleFontHref:
      'https://fonts.googleapis.com/css2?family=Noto+Sans+Devanagari:wght@400;500;600;700&display=swap',
    isBuiltIn: true,
    isEnabled: true,
  },
  {
    code: 'ar',
    name: 'Arabic',
    nativeName: 'العربية',
    direction: 'rtl',
    bcp47: 'ar',
    regionLabel: 'Middle East & North Africa',
    googleFontHref:
      'https://fonts.googleapis.com/css2?family=Noto+Sans+Arabic:wght@400;500;600;700&display=swap',
    isBuiltIn: true,
    isEnabled: true,
  },
  {
    code: 'ur',
    name: 'Urdu',
    nativeName: 'اردو',
    direction: 'rtl',
    bcp47: 'ur-PK',
    regionLabel: 'Pakistan & South Asia',
    googleFontHref:
      'https://fonts.googleapis.com/css2?family=Noto+Sans+Arabic:wght@400;500;600;700&display=swap',
    isBuiltIn: true,
    isEnabled: true,
  },
  {
    code: 'es',
    name: 'Spanish',
    nativeName: 'Español',
    direction: 'ltr',
    bcp47: 'es',
    regionLabel: 'Spain & Latin America',
    isBuiltIn: true,
    isEnabled: true,
  },
  {
    code: 'fr',
    name: 'French',
    nativeName: 'Français',
    direction: 'ltr',
    bcp47: 'fr',
    regionLabel: 'France & Francophonie',
    isBuiltIn: true,
    isEnabled: true,
  },
  {
    code: 'de',
    name: 'German',
    nativeName: 'Deutsch',
    direction: 'ltr',
    bcp47: 'de',
    regionLabel: 'Germany, Austria & Switzerland',
    isBuiltIn: true,
    isEnabled: true,
  },
  {
    code: 'pt',
    name: 'Portuguese',
    nativeName: 'Português',
    direction: 'ltr',
    bcp47: 'pt',
    regionLabel: 'Brazil & Portugal',
    isBuiltIn: true,
    isEnabled: true,
  },
  {
    code: 'zh-CN',
    name: 'Simplified Chinese',
    nativeName: '中文简体',
    direction: 'ltr',
    bcp47: 'zh-CN',
    regionLabel: 'China & Singapore',
    googleFontHref:
      'https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@400;500;600;700&display=swap',
    isBuiltIn: true,
    isEnabled: true,
  },
  {
    code: 'ja',
    name: 'Japanese',
    nativeName: '日本語',
    direction: 'ltr',
    bcp47: 'ja-JP',
    regionLabel: 'Japan',
    googleFontHref:
      'https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;600;700&display=swap',
    isBuiltIn: true,
    isEnabled: true,
  },
  {
    code: 'ko',
    name: 'Korean',
    nativeName: '한국어',
    direction: 'ltr',
    bcp47: 'ko-KR',
    regionLabel: 'South Korea',
    googleFontHref:
      'https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;600;700&display=swap',
    isBuiltIn: true,
    isEnabled: true,
  },
  {
    code: 'ru',
    name: 'Russian',
    nativeName: 'Русский',
    direction: 'ltr',
    bcp47: 'ru-RU',
    regionLabel: 'Eastern Europe & Eurasia',
    isBuiltIn: true,
    isEnabled: true,
  },
  {
    code: 'tr',
    name: 'Turkish',
    nativeName: 'Türkçe',
    direction: 'ltr',
    bcp47: 'tr-TR',
    regionLabel: 'Türkiye',
    isBuiltIn: true,
    isEnabled: true,
  },
  {
    code: 'id',
    name: 'Indonesian',
    nativeName: 'Bahasa Indonesia',
    direction: 'ltr',
    bcp47: 'id-ID',
    regionLabel: 'Indonesia',
    isBuiltIn: true,
    isEnabled: true,
  },
  {
    code: 'it',
    name: 'Italian',
    nativeName: 'Italiano',
    direction: 'ltr',
    bcp47: 'it-IT',
    regionLabel: 'Italy',
    isBuiltIn: true,
    isEnabled: true,
  },
  {
    code: 'nl',
    name: 'Dutch',
    nativeName: 'Nederlands',
    direction: 'ltr',
    bcp47: 'nl-NL',
    regionLabel: 'Netherlands & Belgium',
    isBuiltIn: true,
    isEnabled: true,
  },
] as const;

export const DEFAULT_SITE_LANGUAGE_CONFIG: SiteLanguageConfig = {
  defaultLanguage: 'en',
  disabledCodes: [],
  customLanguages: [],
  translationOverrides: {},
};

export function normalizeSiteLanguageConfig(raw: unknown): SiteLanguageConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_SITE_LANGUAGE_CONFIG };
  }
  const obj = raw as Partial<SiteLanguageConfig>;
  const disabledCodes = Array.isArray(obj.disabledCodes)
    ? obj.disabledCodes.filter((c): c is string => typeof c === 'string' && c !== 'en')
    : [];
  const customLanguages = Array.isArray(obj.customLanguages)
    ? obj.customLanguages.filter(
        (l): l is LanguageDefinition =>
          Boolean(l && typeof l.code === 'string' && typeof l.nativeName === 'string')
      )
    : [];
  const translationOverrides =
    obj.translationOverrides && typeof obj.translationOverrides === 'object'
      ? obj.translationOverrides
      : {};
  return {
    defaultLanguage:
      typeof obj.defaultLanguage === 'string' && obj.defaultLanguage.trim()
        ? obj.defaultLanguage.trim()
        : 'en',
    disabledCodes,
    customLanguages,
    translationOverrides,
  };
}

export function resolveAvailableLanguages(
  config?: SiteLanguageConfig | null
): LanguageDefinition[] {
  const norm = normalizeSiteLanguageConfig(config);
  const disabledSet = new Set(norm.disabledCodes.map((c) => c.toLowerCase()));
  const byCode = new Map<string, LanguageDefinition>();

  for (const lang of CORE_LANGUAGES) {
    const enabled = lang.code === 'en' ? true : !disabledSet.has(lang.code.toLowerCase());
    if (enabled) {
      byCode.set(lang.code.toLowerCase(), {
        ...lang,
        isEnabled: true,
        customOverrides: norm.translationOverrides[lang.code] || {},
      });
    }
  }

  for (const custom of norm.customLanguages) {
    const key = custom.code.trim().toLowerCase();
    if (!key || disabledSet.has(key) || custom.isEnabled === false) continue;
    byCode.set(key, {
      ...custom,
      isBuiltIn: false,
      isEnabled: true,
      direction: custom.direction === 'rtl' ? 'rtl' : 'ltr',
      customOverrides: {
        ...(custom.customOverrides || {}),
        ...(norm.translationOverrides[custom.code] || {}),
      },
    });
  }

  return Array.from(byCode.values());
}

export function resolveLanguageByCode(
  code: string | null | undefined,
  available: readonly LanguageDefinition[] = CORE_LANGUAGES
): LanguageDefinition {
  const clean = (code || '').trim().toLowerCase();
  if (clean) {
    const exact = available.find((l) => l.code.toLowerCase() === clean);
    if (exact) return exact;
    const base = clean.split('-')[0];
    const partial = available.find(
      (l) => l.code.toLowerCase() === base || l.code.toLowerCase().startsWith(`${base}-`)
    );
    if (partial) return partial;
  }
  return available[0] || CORE_LANGUAGES[0];
}

export function isRtlLanguageCode(
  code: string | null | undefined,
  available: readonly LanguageDefinition[] = CORE_LANGUAGES
): boolean {
  const resolved = resolveLanguageByCode(code, available);
  return resolved.direction === 'rtl';
}

export function isAdminOrPrivatePath(pathname: string): boolean {
  const clean = (pathname || '').trim().toLowerCase();
  return (
    clean === '/admin' ||
    clean.startsWith('/admin/') ||
    clean === '/studio' ||
    clean.startsWith('/studio/')
  );
}
