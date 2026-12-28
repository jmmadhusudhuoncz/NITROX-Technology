import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useSite } from './SiteContext';
import { stripBasePath } from '../utils/basePath';
import {
  CORE_LANGUAGES,
  LANGUAGE_STORAGE_KEY,
  isAdminOrPrivatePath,
  normalizeSiteLanguageConfig,
  resolveAvailableLanguages,
  resolveLanguageByCode,
  type LanguageDefinition,
  type SiteLanguageConfig,
} from '../i18n/languages';
import { EN_TRANSLATIONS, type PartialTranslationDictionary, type TranslationKey } from '../i18n/en';
import {
  getCachedLocaleDictionary,
  loadLocaleDictionary,
  resolveTranslation,
  translateNavigationLabel,
} from '../i18n/translator';

interface LanguageContextValue {
  language: LanguageDefinition;
  languageCode: string;
  direction: 'ltr' | 'rtl';
  isRtl: boolean;
  languages: LanguageDefinition[];
  languageConfig: SiteLanguageConfig;
  isLoadingLocale: boolean;
  setLanguage: (code: string) => void;
  t: (key: TranslationKey) => string;
  translateNav: (href: string, fallbackLabel: string) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

const loadedFontHrefs = new Set<string>();

function ensureLanguageFontLoaded(href?: string) {
  if (!href || typeof document === 'undefined') return;
  if (loadedFontHrefs.has(href)) return;
  const existing = document.querySelector(`link[data-nitrox-lang-font="${href}"]`);
  if (existing) {
    loadedFontHrefs.add(href);
    return;
  }
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = href;
  link.setAttribute('data-nitrox-lang-font', href);
  document.head.appendChild(link);
  loadedFontHrefs.add(href);
}

function readInitialLanguageCode(
  available: LanguageDefinition[],
  defaultLang: string
): string {
  if (typeof window === 'undefined') return defaultLang;
  const pathname = stripBasePath(window.location.pathname || '/');
  if (isAdminOrPrivatePath(pathname)) {
    return 'en';
  }
  try {
    const params = new URLSearchParams(window.location.search);
    const urlLang = params.get('lang');
    if (urlLang) {
      return resolveLanguageByCode(urlLang, available).code;
    }
  } catch {
    // ignore malformed query strings
  }
  try {
    const saved = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (saved) {
      return resolveLanguageByCode(saved, available).code;
    }
  } catch {
    // ignore storage errors
  }
  return resolveLanguageByCode(defaultLang, available).code;
}

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { settings } = useSite();

  const languageConfig = useMemo(
    () => normalizeSiteLanguageConfig(settings.language_config),
    [settings.language_config]
  );

  const languages = useMemo(
    () => resolveAvailableLanguages(languageConfig),
    [languageConfig]
  );

  const [selectedCode, setSelectedCode] = useState<string>(() =>
    readInitialLanguageCode(languages, languageConfig.defaultLanguage)
  );

  // Sync if admin disables the currently selected language or updates default
  useEffect(() => {
    const resolved = resolveLanguageByCode(selectedCode, languages);
    if (resolved.code !== selectedCode) {
      setSelectedCode(resolved.code);
    }
  }, [languages, selectedCode]);

  const activeLanguage = useMemo(
    () => resolveLanguageByCode(selectedCode, languages),
    [selectedCode, languages]
  );

  const [dictionary, setDictionary] = useState<PartialTranslationDictionary>(() =>
    activeLanguage.code === 'en'
      ? EN_TRANSLATIONS
      : getCachedLocaleDictionary(activeLanguage.code)
  );
  const [isLoadingLocale, setIsLoadingLocale] = useState(false);

  // Load locale chunk + Unicode Google Font on demand
  useEffect(() => {
    let cancelled = false;
    const code = activeLanguage.code;

    if (activeLanguage.googleFontHref) {
      ensureLanguageFontLoaded(activeLanguage.googleFontHref);
    }

    if (code === 'en') {
      setDictionary(EN_TRANSLATIONS);
      setIsLoadingLocale(false);
      return;
    }

    const cached = getCachedLocaleDictionary(code);
    if (Object.keys(cached).length > 0) {
      setDictionary(cached);
    }

    setIsLoadingLocale(true);
    void loadLocaleDictionary(code)
      .then((loaded) => {
        if (!cancelled) {
          setDictionary(loaded);
          setIsLoadingLocale(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setDictionary({});
          setIsLoadingLocale(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeLanguage]);

  // Synchronize <html lang="..." dir="..."> while preserving Admin Panel isolation
  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    const applyHtmlAttributes = () => {
      const adminRoute = isAdminOrPrivatePath(stripBasePath(window.location.pathname || '/'));
      if (adminRoute) {
        document.documentElement.lang = 'en';
        document.documentElement.dir = 'ltr';
        document.documentElement.dataset.nitroxLang = 'en';
        return;
      }
      document.documentElement.lang = activeLanguage.bcp47 || activeLanguage.code;
      document.documentElement.dir = activeLanguage.direction;
      document.documentElement.dataset.nitroxLang = activeLanguage.code;
    };

    applyHtmlAttributes();
    window.addEventListener('popstate', applyHtmlAttributes);
    return () => window.removeEventListener('popstate', applyHtmlAttributes);
  }, [activeLanguage]);

  const setLanguage = useCallback(
    (code: string) => {
      const resolved = resolveLanguageByCode(code, languages);
      setSelectedCode(resolved.code);
      try {
        window.localStorage.setItem(LANGUAGE_STORAGE_KEY, resolved.code);
      } catch {
        // ignore storage quota/privacy mode failures
      }
      // Keep public URL clean & shareable without touching private /admin or /studio routes
      try {
        const pathname = stripBasePath(window.location.pathname || '/');
        if (!isAdminOrPrivatePath(pathname)) {
          const url = new URL(window.location.href);
          if (resolved.code === 'en') {
            url.searchParams.delete('lang');
          } else {
            url.searchParams.set('lang', resolved.code);
          }
          window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
        }
      } catch {
        // ignore history errors
      }
    },
    [languages]
  );

  const customOverrides = useMemo(() => {
    return {
      ...(activeLanguage.customOverrides || {}),
      ...(languageConfig.translationOverrides[activeLanguage.code] || {}),
    };
  }, [activeLanguage, languageConfig.translationOverrides]);

  const t = useCallback(
    (key: TranslationKey): string => {
      return resolveTranslation(key, dictionary, customOverrides);
    },
    [dictionary, customOverrides]
  );

  const translateNav = useCallback(
    (href: string, fallbackLabel: string): string => {
      return translateNavigationLabel(href, fallbackLabel, t);
    },
    [t]
  );

  const value = useMemo<LanguageContextValue>(
    () => ({
      language: activeLanguage,
      languageCode: activeLanguage.code,
      direction: activeLanguage.direction,
      isRtl: activeLanguage.direction === 'rtl',
      languages,
      languageConfig,
      isLoadingLocale,
      setLanguage,
      t,
      translateNav,
    }),
    [
      activeLanguage,
      languages,
      languageConfig,
      isLoadingLocale,
      setLanguage,
      t,
      translateNav,
    ]
  );

  return (
    <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
  );
};

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    return {
      language: CORE_LANGUAGES[0],
      languageCode: 'en',
      direction: 'ltr',
      isRtl: false,
      languages: [...CORE_LANGUAGES],
      languageConfig: normalizeSiteLanguageConfig(null),
      isLoadingLocale: false,
      setLanguage: () => {},
      t: (key) => EN_TRANSLATIONS[key],
      translateNav: (_href, fallback) => fallback,
    };
  }
  return ctx;
}
