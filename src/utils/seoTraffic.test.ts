import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeAnalyticsPath,
  extractSafeReferrerDomain,
  classifyViewportCategory,
  isBrowserPrivacySignalActive,
  canRecordPrivacyPageview,
  summarizePrivacyTraffic,
  resolvePageSeoMetadata,
  type PrivacyTrafficEvent,
} from './seoTraffic';
import type { Project, Service } from '../types/database';

test('resolvePageSeoMetadata generates branded title, description, canonical URL, and JSON-LD for Home and interior routes', () => {
  const homeSeo = resolvePageSeoMetadata({
    currentPath: '/',
    origin: 'https://nitroxtechnology.com',
  });
  assert.ok(homeSeo.title.includes('NITROX Technology'));
  assert.ok(homeSeo.title.includes('Empowering Brands Through Creative Solutions'));
  assert.equal(homeSeo.canonicalUrl, 'https://nitroxtechnology.com/');
  assert.equal(homeSeo.robots, 'index, follow');
  assert.equal(homeSeo.jsonLd['@context'], 'https://schema.org');

  const aboutSeo = resolvePageSeoMetadata({
    currentPath: '/about',
    origin: 'https://nitroxtechnology.com',
  });
  assert.ok(aboutSeo.title.includes('About NITROX Technology'));
  assert.ok(aboutSeo.title.includes('Ideas into Impact'));
  assert.equal(aboutSeo.canonicalUrl, 'https://nitroxtechnology.com/about');
  assert.equal(aboutSeo.robots, 'index, follow');
});

test('resolvePageSeoMetadata dynamically generates service and project metadata and marks /admin and /portal as noindex', () => {
  const sampleService = {
    id: 'svc-1',
    name: '3D Game Development',
    slug: '3d-game-development',
    short_description: 'Real-time 3D game mechanics, tactical HUDs, and interactive worlds.',
    category_label: 'B. Design & Creative',
    display_order: 6,
    is_published: true,
  } as unknown as Service;

  const sampleProject = {
    id: 'proj-1',
    name: 'FormulaX Pro',
    slug: 'formulax-pro',
    tagline: 'Interactive Educational Formula Platform',
    summary: 'Production Android and web educational calculation suite.',
    tech_stack: ['React', 'TypeScript', 'Supabase'],
    display_order: 1,
    is_published: true,
    is_featured: true,
  } as unknown as Project;

  const svcSeo = resolvePageSeoMetadata({
    currentPath: '/services/3d-game-development',
    origin: 'https://nitroxtechnology.com',
    services: [sampleService],
  });
  assert.ok(svcSeo.title.includes('3D Game Development'));
  assert.ok(svcSeo.description.includes('Real-time 3D game mechanics'));
  assert.equal(svcSeo.canonicalUrl, 'https://nitroxtechnology.com/services/3d-game-development');

  const projSeo = resolvePageSeoMetadata({
    currentPath: '/projects/formulax-pro',
    origin: 'https://nitroxtechnology.com',
    projects: [sampleProject],
  });
  assert.ok(projSeo.title.includes('FormulaX Pro'));
  assert.equal(projSeo.ogType, 'article');

  const adminSeo = resolvePageSeoMetadata({
    currentPath: '/admin/super-admin',
    origin: 'https://nitroxtechnology.com',
  });
  assert.equal(adminSeo.robots, 'noindex, nofollow');

  const portalSeo = resolvePageSeoMetadata({
    currentPath: '/portal',
    origin: 'https://nitroxtechnology.com',
  });
  assert.equal(portalSeo.robots, 'noindex, nofollow');
});

test('GDPR privacy traffic monitoring enforces explicit opt-in consent, blocks PII in paths, and aggregates metrics accurately', () => {
  // Never record when undecided or declined
  assert.equal(
    canRecordPrivacyPageview({ consentState: 'undecided', path: '/' }),
    false
  );
  assert.equal(
    canRecordPrivacyPageview({ consentState: 'declined', path: '/services' }),
    false
  );
  // Record public routes only when explicitly granted
  assert.equal(
    canRecordPrivacyPageview({ consentState: 'granted', path: '/services' }),
    true
  );
  // Never record protected /admin or /portal routes even when consent is granted
  assert.equal(
    canRecordPrivacyPageview({ consentState: 'granted', path: '/admin/super-admin' }),
    false
  );
  assert.equal(
    canRecordPrivacyPageview({ consentState: 'granted', path: '/portal?order=NTX-2026-1234' }),
    false
  );

  // Strip query parameters, emails, and order tracking codes from paths
  assert.equal(
    sanitizeAnalyticsPath('/order?service=seo&email=client@example.com'),
    '/order'
  );
  assert.equal(
    sanitizeAnalyticsPath('/track/NTX-2026-4812/client@example.com'),
    '/track/[order-code]/[redacted-email]'
  );

  assert.equal(
    extractSafeReferrerDomain('https://www.google.com/search?q=nitrox', 'https://nitroxtechnology.com'),
    'www.google.com'
  );
  assert.equal(
    extractSafeReferrerDomain('https://nitroxtechnology.com/services', 'https://nitroxtechnology.com'),
    'Internal Navigation'
  );

  assert.equal(classifyViewportCategory(390), 'mobile');
  assert.equal(classifyViewportCategory(768), 'tablet');
  assert.equal(classifyViewportCategory(1440), 'desktop');

  assert.equal(isBrowserPrivacySignalActive({ doNotTrack: '1' }), true);
  assert.equal(isBrowserPrivacySignalActive({ globalPrivacyControl: true }), true);
  assert.equal(isBrowserPrivacySignalActive({ doNotTrack: '0', globalPrivacyControl: false }), false);

  const sampleEvents: PrivacyTrafficEvent[] = [
    {
      id: '1',
      path: '/',
      pageTitle: 'NITROX Technology — Home',
      referrerDomain: 'Direct / None',
      viewportCategory: 'desktop',
      dateKey: '2026-12-08',
      timestamp: '2026-12-08T10:00:00Z',
    },
    {
      id: '2',
      path: '/services',
      pageTitle: '16 Agency Services',
      referrerDomain: 'www.google.com',
      viewportCategory: 'mobile',
      dateKey: '2026-12-08',
      timestamp: '2026-12-08T10:02:00Z',
    },
    {
      id: '3',
      path: '/',
      pageTitle: 'NITROX Technology — Home',
      referrerDomain: 'www.google.com',
      viewportCategory: 'desktop',
      dateKey: '2026-12-08',
      timestamp: '2026-12-08T10:05:00Z',
    },
  ];

  const summary = summarizePrivacyTraffic(sampleEvents, 'granted', false);
  assert.equal(summary.totalPageviews, 3);
  assert.equal(summary.uniquePathsCount, 2);
  assert.equal(summary.topPages[0].path, '/');
  assert.equal(summary.topPages[0].views, 2);
  assert.equal(summary.viewportBreakdown.desktop, 2);
  assert.equal(summary.viewportBreakdown.mobile, 1);
});
