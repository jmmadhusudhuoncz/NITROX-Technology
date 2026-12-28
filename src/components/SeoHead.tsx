import { useEffect } from 'react';
import { useSite } from '../context/SiteContext';
import { useLanguage } from '../context/LanguageContext';
import {
  buildHreflangAlternates,
  buildUnifiedStructuredDataGraph,
  resolveAbsoluteAssetUrl,
  resolveRouteSeoMeta,
} from '../utils/seoHelpers';

interface SeoHeadProps {
  currentPath: string;
  title?: string;
  description?: string;
  noIndex?: boolean;
}

export function SeoHead({ currentPath, title, description, noIndex }: SeoHeadProps) {
  const { settings, services, projects, teamMembers } = useSite();
  const { language, languages } = useLanguage();

  useEffect(() => {
    const resolved = resolveRouteSeoMeta({
      currentPath,
      title,
      description,
      noIndex,
      settings,
      services,
      projects,
      teamMembers,
    });

    document.title = resolved.title;

    const setMeta = (
      selector: string,
      attrName: 'name' | 'property',
      attrVal: string,
      content: string
    ) => {
      let el = document.querySelector(selector) as HTMLMetaElement | null;
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attrName, attrVal);
        document.head.appendChild(el);
      }
      el.setAttribute('content', content);
    };

    const runtimeHost =
      typeof window !== 'undefined' ? window.location.hostname.toLowerCase() : '';
    const origin =
      runtimeHost === 'nitrox.technology' || runtimeHost === 'www.nitrox.technology'
        ? 'https://nitrox.technology'
        : 'https://nitrox.technology';
    const canonicalUrl = `${origin}${resolved.canonicalPath === '/' ? '' : resolved.canonicalPath}`;
    const ogImageUrl = resolveAbsoluteAssetUrl(settings.seo_defaults?.og_image, origin);
    const ogLocale =
      language.code === 'en' ? 'en_US' : (language.bcp47 || language.code).replace('-', '_');

    setMeta('meta[name="description"]', 'name', 'description', resolved.description);
    setMeta('meta[name="keywords"]', 'name', 'keywords', resolved.keywords);
    setMeta('meta[property="og:title"]', 'property', 'og:title', resolved.title);
    setMeta('meta[property="og:description"]', 'property', 'og:description', resolved.description);
    setMeta('meta[property="og:type"]', 'property', 'og:type', 'website');
    setMeta('meta[property="og:site_name"]', 'property', 'og:site_name', 'NITROX Technology');
    setMeta('meta[property="og:locale"]', 'property', 'og:locale', ogLocale);
    setMeta('meta[property="og:url"]', 'property', 'og:url', canonicalUrl);
    setMeta('meta[property="og:image"]', 'property', 'og:image', ogImageUrl);
    setMeta('meta[name="twitter:card"]', 'name', 'twitter:card', 'summary_large_image');
    setMeta('meta[name="twitter:title"]', 'name', 'twitter:title', resolved.title);
    setMeta('meta[name="twitter:description"]', 'name', 'twitter:description', resolved.description);
    setMeta('meta[name="twitter:image"]', 'name', 'twitter:image', ogImageUrl);

    let canonical = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.rel = 'canonical';
      document.head.appendChild(canonical);
    }
    canonical.href = canonicalUrl;

    setMeta(
      'meta[name="robots"]',
      'name',
      'robots',
      resolved.isProtectedRoute ? 'noindex, nofollow' : 'index, follow'
    );

    // Sync multilingual hreflang alternates cleanly on public routes only
    document
      .querySelectorAll('link[rel="alternate"][data-nitrox-hreflang="true"]')
      .forEach((node) => node.remove());

    const alternates = buildHreflangAlternates({
      origin,
      canonicalPath: resolved.canonicalPath,
      languages,
      isProtectedRoute: resolved.isProtectedRoute,
    });

    for (const alt of alternates) {
      const link = document.createElement('link');
      link.rel = 'alternate';
      link.hreflang = alt.hreflang;
      link.href = alt.href;
      link.setAttribute('data-nitrox-hreflang', 'true');
      document.head.appendChild(link);
    }

    // Remove any legacy duplicate JSON-LD block and keep #nitrox-dynamic-schema-jsonld authoritative
    const legacyEl = document.getElementById('nitrox-dynamic-jsonld');
    if (legacyEl) {
      legacyEl.remove();
    }

    const schemaId = 'nitrox-dynamic-schema-jsonld';
    let scriptEl = document.getElementById(schemaId) as HTMLScriptElement | null;
    if (!scriptEl) {
      scriptEl = document.createElement('script');
      scriptEl.id = schemaId;
      scriptEl.type = 'application/ld+json';
      document.head.appendChild(scriptEl);
    }

    const structuredData = buildUnifiedStructuredDataGraph({
      origin,
      seo: resolved,
      settings,
      languages,
    });
    scriptEl.textContent = JSON.stringify(structuredData);
  }, [currentPath, title, description, noIndex, settings, services, projects, teamMembers, language, languages]);

  return null;
}
