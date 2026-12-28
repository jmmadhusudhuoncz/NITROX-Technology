import { EN_TRANSLATIONS, type PartialTranslationDictionary, type TranslationKey } from './en';

const localeCache = new Map<string, PartialTranslationDictionary>([['en', EN_TRANSLATIONS]]);

const SOUTH_ASIA_RTL_CODES = new Set(['bn', 'hi', 'ar', 'ur']);
const EUROPEAN_CODES = new Set(['es', 'fr', 'de', 'pt', 'ru', 'tr', 'it', 'nl']);
const EAST_ASIA_SEA_CODES = new Set(['zh-CN', 'ja', 'ko', 'id']);

/**
 * Dynamically lazy-loads only the requested regional translation chunk so
 * English first-paint bundle size stays minimal on Android mobile devices.
 */
export async function loadLocaleDictionary(code: string): Promise<PartialTranslationDictionary> {
  const clean = (code || 'en').trim();
  if (localeCache.has(clean)) {
    return localeCache.get(clean) || {};
  }

  if (SOUTH_ASIA_RTL_CODES.has(clean)) {
    const mod = await import('./locales/southAsiaAndRtl');
    for (const [k, dict] of Object.entries(mod.SOUTH_ASIA_AND_RTL_LOCALES)) {
      localeCache.set(k, dict);
    }
    return localeCache.get(clean) || {};
  }

  if (EUROPEAN_CODES.has(clean)) {
    const mod = await import('./locales/european');
    for (const [k, dict] of Object.entries(mod.EUROPEAN_LOCALES)) {
      localeCache.set(k, dict);
    }
    return localeCache.get(clean) || {};
  }

  if (EAST_ASIA_SEA_CODES.has(clean)) {
    const mod = await import('./locales/eastAsiaAndSea');
    for (const [k, dict] of Object.entries(mod.EAST_ASIA_AND_SEA_LOCALES)) {
      localeCache.set(k, dict);
    }
    return localeCache.get(clean) || {};
  }

  return {};
}

export function getCachedLocaleDictionary(code: string): PartialTranslationDictionary {
  return localeCache.get(code) || {};
}

/**
 * Pure translation resolver with graceful English fallback and Admin custom overrides.
 */
export function resolveTranslation(
  key: TranslationKey,
  activeDictionary: PartialTranslationDictionary,
  customOverrides?: Record<string, string>
): string {
  const override = customOverrides?.[key];
  if (typeof override === 'string' && override.trim().length > 0) {
    return override;
  }
  const localized = activeDictionary[key];
  if (typeof localized === 'string' && localized.trim().length > 0) {
    return localized;
  }
  return EN_TRANSLATIONS[key];
}

const NAV_HREF_TO_KEY: Record<string, TranslationKey> = {
  '/': 'nav.home',
  '/about': 'nav.about',
  '/projects': 'nav.projects',
  '/portfolio': 'nav.projects',
  '/services': 'nav.services',
  '/team': 'nav.teams',
  '/contact': 'nav.contact',
};

/**
 * Translates CMS-managed primary navigation labels using their canonical href while
 * preserving custom non-standard items intact.
 */
export function translateNavigationLabel(
  href: string,
  fallbackLabel: string,
  t: (key: TranslationKey) => string
): string {
  const key = NAV_HREF_TO_KEY[href.trim().toLowerCase()];
  if (!key) return fallbackLabel;
  return t(key);
}
