import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SITE_SETTINGS } from '../lib/cmsService';
import { CORE_LANGUAGES } from '../i18n/languages';
import { BASELINE_PROJECTS, BASELINE_SERVICES } from '../data/baselineShowcase';
import { BASELINE_TEAM_MEMBERS } from './agencyUpgrade';
import {
  buildHreflangAlternates,
  buildUnifiedStructuredDataGraph,
  isProtectedSeoPath,
  resolveRouteSeoMeta,
} from './seoHelpers';

describe('seoHelpers', () => {
  it('marks admin, studio, track, portal, and auth routes as non-indexable', () => {
    for (const p of ['/admin', '/admin/orders', '/studio', '/track', '/track-request', '/portal', '/auth/callback']) {
      assert.equal(isProtectedSeoPath(p), true, `Expected ${p} to be protected/noindex`);
    }
    for (const p of ['/', '/about', '/services', '/projects', '/team', '/order', '/contact', '/experience', '/certificates']) {
      assert.equal(isProtectedSeoPath(p), false, `Expected ${p} to be indexable`);
    }
  });

  it('resolves accurate NITROX department leadership keywords and avoids outdated names', () => {
    const teamSeo = resolveRouteSeoMeta({
      currentPath: '/team',
      settings: DEFAULT_SITE_SETTINGS,
      services: BASELINE_SERVICES,
      projects: BASELINE_PROJECTS,
      teamMembers: BASELINE_TEAM_MEMBERS,
    });
    assert.ok(teamSeo.keywords.includes('Madhu'));
    assert.ok(teamSeo.keywords.includes('Jibon'));
    assert.ok(teamSeo.keywords.includes('Rocky'));
    assert.ok(teamSeo.keywords.includes('Bayazid'));
    assert.equal(teamSeo.keywords.includes('Riyad'), false);
    assert.equal(teamSeo.keywords.includes('Milton'), false);
    assert.equal(teamSeo.keywords.includes('Momtaz'), false);
  });

  it('resolves unique titles, canonical paths, and breadcrumbs for dynamic service/project/team routes', () => {
    const svc = BASELINE_SERVICES[0];
    const svcSeo = resolveRouteSeoMeta({
      currentPath: `/services/${svc.slug}`,
      settings: DEFAULT_SITE_SETTINGS,
      services: BASELINE_SERVICES,
      projects: BASELINE_PROJECTS,
      teamMembers: BASELINE_TEAM_MEMBERS,
    });
    assert.ok(svcSeo.title.includes(svc.name));
    assert.equal(svcSeo.matchedService?.slug, svc.slug);
    assert.equal(svcSeo.breadcrumbItems.length, 3);

    const member = BASELINE_TEAM_MEMBERS[0];
    const memberSlug = member.specialist_slug || member.id;
    const memberSeo = resolveRouteSeoMeta({
      currentPath: `/team/${memberSlug}`,
      settings: DEFAULT_SITE_SETTINGS,
      services: BASELINE_SERVICES,
      projects: BASELINE_PROJECTS,
      teamMembers: BASELINE_TEAM_MEMBERS,
    });
    assert.ok(memberSeo.title.includes(member.full_name));
    assert.equal(memberSeo.matchedTeamMember?.id, member.id);
  });

  it('builds multilingual hreflang alternates for public routes and skips them for protected routes', () => {
    const pubAlts = buildHreflangAlternates({
      origin: 'https://nitrox.technology',
      canonicalPath: '/services',
      languages: CORE_LANGUAGES,
      isProtectedRoute: false,
    });
    assert.equal(pubAlts.length, CORE_LANGUAGES.length + 1);
    assert.ok(pubAlts.some((a) => a.hreflang === 'x-default' && a.href === 'https://nitrox.technology/services'));
    assert.ok(pubAlts.some((a) => a.hreflang === 'bn-BD' && a.href === 'https://nitrox.technology/services?lang=bn'));

    const privAlts = buildHreflangAlternates({
      origin: 'https://nitrox.technology',
      canonicalPath: '/track',
      languages: CORE_LANGUAGES,
      isProtectedRoute: true,
    });
    assert.equal(privAlts.length, 0);
  });

  it('builds unified @graph JSON-LD containing Organization, WebSite, ProfessionalService, BreadcrumbList, and Service node', () => {
    const svc = BASELINE_SERVICES[0];
    const seo = resolveRouteSeoMeta({
      currentPath: `/services/${svc.slug}`,
      settings: DEFAULT_SITE_SETTINGS,
      services: BASELINE_SERVICES,
      projects: BASELINE_PROJECTS,
      teamMembers: BASELINE_TEAM_MEMBERS,
    });
    const schema = buildUnifiedStructuredDataGraph({
      origin: 'https://nitrox.technology',
      seo,
      settings: DEFAULT_SITE_SETTINGS,
      languages: CORE_LANGUAGES,
    }) as { '@context': string; '@graph': Array<{ '@type': string }> };

    assert.equal(schema['@context'], 'https://schema.org');
    const types = schema['@graph'].map((node) => node['@type']);
    assert.ok(types.includes('Organization'));
    assert.ok(types.includes('WebSite'));
    assert.ok(types.includes('ProfessionalService'));
    assert.ok(types.includes('BreadcrumbList'));
    assert.ok(types.includes('Service'));
  });
});
