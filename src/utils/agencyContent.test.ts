import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BASELINE_WEBSITE_CONTENT,
  resolveWebsiteContent,
  getPublishedCustomBlocksForPage,
} from './websiteContentConfig';
import {
  BASELINE_SERVICES,
  BASELINE_SKILL_CATEGORIES,
  BASELINE_SKILLS,
  BASELINE_DEPARTMENTS,
  BASELINE_FAQS,
} from '../data/baselineShowcase';
import { resolveRouteSeoMeta } from './seoHelpers';
import {
  SUPER_ADMIN_EXCLUSIVE_MODULES,
  canAdminRoleAccessModule,
} from './agencyUpgrade';
import {
  normalizeRowFromLiveDb,
  buildAdaptivePayloads,
} from './schemaAdapter';
import { DEFAULT_SITE_SETTINGS } from '../lib/cmsService';

test('resolveWebsiteContent restores original primary CTA and preserves custom overrides', () => {
  const defaults = resolveWebsiteContent(null);
  assert.equal(defaults.hero_primary_cta, 'Order & Book a Project');
  assert.equal(defaults.hero_secondary_cta, 'Explore Agency Work');
  assert.ok(defaults.why_choose_items.length >= 4);
  assert.ok(defaults.mission_body.length > 20);
  assert.ok(defaults.vision_body.length > 20);
  assert.ok(defaults.portal_lookup_instruction.includes('Reference Code'));

  const customized = resolveWebsiteContent({
    website_content: {
      ...BASELINE_WEBSITE_CONTENT,
      hero_headline: 'Custom Agency Headline Override',
      custom_blocks: [
        {
          id: 'blk-2',
          section_key: 'sec_two',
          page_target: 'services',
          eyebrow: 'SECOND',
          title: 'Second Block',
          body: 'Body two',
          cta_label: 'Explore',
          cta_href: '/order',
          display_order: 2,
          is_published: true,
        },
        {
          id: 'blk-1',
          section_key: 'sec_one',
          page_target: 'global',
          eyebrow: 'FIRST',
          title: 'Global Block',
          body: 'Global body',
          cta_label: null,
          cta_href: null,
          display_order: 1,
          is_published: true,
        },
        {
          id: 'blk-hidden',
          section_key: 'sec_hidden',
          page_target: 'services',
          eyebrow: 'DRAFT',
          title: 'Unpublished Block',
          body: 'Should stay hidden',
          cta_label: null,
          cta_href: null,
          display_order: 0,
          is_published: false,
        },
      ],
    },
  });

  assert.equal(customized.hero_headline, 'Custom Agency Headline Override');
  assert.equal(customized.hero_primary_cta, 'Order & Book a Project');

  const servicesBlocks = getPublishedCustomBlocksForPage(customized, 'services');
  assert.equal(servicesBlocks.length, 2);
  assert.deepEqual(
    servicesBlocks.map((b) => b.id),
    ['blk-1', 'blk-2']
  );
});

test('baseline catalog contains 16 services with client_benefits, 15 skill categories, 4 departments, and updated FAQs', () => {
  assert.equal(BASELINE_SERVICES.length, 16);
  const serviceSlugs = new Set(BASELINE_SERVICES.map((s) => s.slug));
  assert.ok(serviceSlugs.has('seo'));
  assert.ok(serviceSlugs.has('digital-marketing'));
  assert.ok(!serviceSlugs.has('seo-digital-marketing'));

  for (const svc of BASELINE_SERVICES) {
    assert.ok(
      Array.isArray(svc.client_benefits) && svc.client_benefits.length >= 2,
      `Service ${svc.slug} missing client_benefits`
    );
  }

  assert.equal(BASELINE_SKILL_CATEGORIES.length, 15);
  assert.ok(
    BASELINE_SKILL_CATEGORIES.some(
      (cat) => cat.id === 'cat-networking' && cat.slug === 'networking'
    )
  );
  const networkingSkills = BASELINE_SKILLS.filter(
    (sk) => sk.category_id === 'cat-networking'
  );
  assert.equal(networkingSkills.length, 5);

  assert.equal(BASELINE_DEPARTMENTS.length, 4);
  assert.equal(BASELINE_FAQS.length, 6);
  const trackingFaq = BASELINE_FAQS.find((f) => f.id === 'faq-3');
  assert.ok(trackingFaq);
  assert.ok(trackingFaq.answer.includes('/track'));
  assert.ok(trackingFaq.answer.includes('Reference Code'));
  assert.ok(!trackingFaq.answer.includes('Sign in'));
});

test('SEO helper handles legacy /services/seo-digital-marketing alias canonically and preserves distinct /services/digital-marketing', () => {
  const legacyAliasSeo = resolveRouteSeoMeta({
    currentPath: '/services/seo-digital-marketing',
    settings: DEFAULT_SITE_SETTINGS,
    services: BASELINE_SERVICES,
    projects: [],
    teamMembers: [],
  });
  assert.equal(legacyAliasSeo.canonicalPath, '/services/seo');
  assert.equal(legacyAliasSeo.matchedService?.slug, 'seo');

  const digitalMarketingSeo = resolveRouteSeoMeta({
    currentPath: '/services/digital-marketing',
    settings: DEFAULT_SITE_SETTINGS,
    services: BASELINE_SERVICES,
    projects: [],
    teamMembers: [],
  });
  assert.equal(digitalMarketingSeo.canonicalPath, '/services/digital-marketing');
  assert.equal(digitalMarketingSeo.matchedService?.slug, 'digital-marketing');
  assert.ok(digitalMarketingSeo.title.includes('Digital Marketing'));
});

test('schemaAdapter normalizes and builds adaptive payloads for services.client_benefits', () => {
  const normalized = normalizeRowFromLiveDb('services', {
    id: 'srv-seo',
    slug: 'seo',
    name: 'SEO',
    client_benefits: ['Higher search clarity', 'Structured JSON-LD'],
    deliverables: ['Technical Audit'],
    technologies: ['Google Search Console'],
  });
  assert.deepEqual(normalized.client_benefits, [
    'Higher search clarity',
    'Structured JSON-LD',
  ]);

  const { extendedPayload } = buildAdaptivePayloads('services', {
    name: 'SEO',
    slug: 'seo',
    client_benefits: ['Higher search clarity', 'Structured JSON-LD'],
  });
  assert.deepEqual(extendedPayload.client_benefits, [
    'Higher search clarity',
    'Structured JSON-LD',
  ]);
});

test('Super Admin exclusive modules include bookings_manager and data_management while preserving Department Admin isolation', () => {
  assert.ok(SUPER_ADMIN_EXCLUSIVE_MODULES.includes('bookings_manager'));
  assert.ok(SUPER_ADMIN_EXCLUSIVE_MODULES.includes('data_management'));

  assert.equal(canAdminRoleAccessModule('super_admin', 'bookings_manager'), true);
  assert.equal(canAdminRoleAccessModule('super_admin', 'data_management'), true);

  for (const deptRole of ['creative_admin', 'marketing_admin', 'project_admin'] as const) {
    assert.equal(canAdminRoleAccessModule(deptRole, 'bookings_manager'), false);
    assert.equal(canAdminRoleAccessModule(deptRole, 'data_management'), false);
  }
});
