import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HOMEPAGE_CANONICAL_SECTION_IDS,
  HOMEPAGE_REQUIRED_SERVICE_NAMES,
  resolveAgencyHeroPresentation,
  resolveHomeAboutContent,
  computeBentoCardSpanClass,
} from './homeAgencyLayout';
import { BASELINE_SERVICES } from '../data/baselineShowcase';
import type { SiteSettings } from '../types/database';

function makeSettings(overrides: Partial<SiteSettings> = {}): SiteSettings {
  return {
    id: 'settings-1',
    brand_name: 'NITROX Technology',
    tagline: 'Innovative Technology. Better Tomorrow.',
    hero_badge: 'PROGRAMMING & SEO • 3D / GAME / UI-UX • MARKETING & GRAPHICS • PM & CYBERSECURITY',
    hero_headline: 'ENGINEERING SCALABLE DIGITAL PLATFORMS & 3D EXPERIENCES.',
    hero_subheadline:
      'NITROX Technology is a four-department international technology agency building full-stack web applications, technical SEO architectures, 3D & interactive game UI systems, brand growth campaigns, and security-hardened software.',
    hero_cta_primary_text: 'Order & Book a Project',
    hero_cta_primary_href: '/order',
    hero_cta_secondary_text: 'Explore Agency Work',
    hero_cta_secondary_href: '/projects',
    company_overview: '',
    mission_statement: '',
    vision_statement: '',
    contact_email: 'nitroxtechnologybd@gmail.com',
    contact_phone: '+8801866075871',
    contact_location: 'Bangladesh',
    whatsapp_number: '+8801866075871',
    availability_status: 'Open for Projects',
    social_links: {},
    seo_defaults: { meta_title: '', meta_description: '', og_image: '', keywords: [] },
    footer_text: 'NITROX Technology. All rights reserved.',
    updated_at: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

test('HOMEPAGE_CANONICAL_SECTION_IDS enforces exact 6 main sections in order before Footer', () => {
  assert.deepEqual([...HOMEPAGE_CANONICAL_SECTION_IDS], [
    'section-home',
    'section-about',
    'section-projects',
    'section-services',
    'section-team',
    'section-contact',
  ]);
});

test('BASELINE_SERVICES includes all 15 required agency service names', () => {
  const names = new Set(BASELINE_SERVICES.map((s) => s.name));
  for (const requiredName of HOMEPAGE_REQUIRED_SERVICE_NAMES) {
    assert.equal(
      names.has(requiredName),
      true,
      `Missing required service in BASELINE_SERVICES: ${requiredName}`
    );
  }
  assert.equal(BASELINE_SERVICES.length, 15);
});

test('resolveAgencyHeroPresentation uses Order & Book CTAs by default and honors Admin overrides', () => {
  const defaultRes = resolveAgencyHeroPresentation(makeSettings());
  assert.equal(defaultRes.primaryCtaText, 'Order a Service & Request Quote');
  assert.equal(defaultRes.primaryCtaHref, '/order');
  assert.equal(defaultRes.secondaryCtaText, 'Book a Department Specialist');
  assert.equal(defaultRes.secondaryCtaHref, '/order?mode=book');
  assert.equal(defaultRes.isDefaultHeadline, true);

  const customRes = resolveAgencyHeroPresentation(
    makeSettings({
      hero_headline: 'Custom Enterprise Engineering Headline',
      hero_cta_primary_text: 'Launch Discovery',
      hero_cta_primary_href: '/order',
      hero_cta_secondary_text: 'See Capabilities',
      hero_cta_secondary_href: '/team',
    })
  );
  assert.equal(customRes.headline, 'Custom Enterprise Engineering Headline');
  assert.equal(customRes.isDefaultHeadline, false);
  assert.equal(customRes.primaryCtaText, 'Launch Discovery');
  assert.equal(customRes.primaryCtaHref, '/order');
  assert.equal(customRes.secondaryCtaText, 'See Capabilities');
  assert.equal(customRes.secondaryCtaHref, '/team');
});

test('resolveHomeAboutContent falls back cleanly to agency baseline and honors live Supabase mission/vision edits', () => {
  const fallback = resolveHomeAboutContent(makeSettings());
  assert.ok(fallback.introduction.includes('NITROX Technology'));
  assert.ok(fallback.mission.length > 20);
  assert.ok(fallback.vision.length > 20);
  assert.ok(fallback.whatWeDo.length >= 4);

  const custom = resolveHomeAboutContent(
    makeSettings({
      mission_statement: 'Live CMS Mission Statement',
      vision_statement: 'Live CMS Vision Statement',
      about_agency_pillars: {
        agency_introduction: 'Live CMS Agency Intro',
        mission_statement: 'Pillar Mission',
        vision_statement: 'Pillar Vision',
        business_goals: [],
        what_we_do: ['Custom Web Systems', '3D Visualization'],
        why_choose_us: [],
        working_process_summary: '',
      },
    })
  );
  assert.equal(custom.introduction, 'Live CMS Agency Intro');
  assert.equal(custom.mission, 'Live CMS Mission Statement');
  assert.equal(custom.vision, 'Live CMS Vision Statement');
  assert.deepEqual(custom.whatWeDo, ['Custom Web Systems', '3D Visualization']);
});

test('computeBentoCardSpanClass produces complete 12-column desktop rows with 2+ projects side by side', () => {
  const parseLgSpan = (cls: string) => {
    const match = cls.match(/lg:col-span-(\d+)/);
    return match ? Number(match[1]) : 0;
  };

  for (const total of [2, 3, 4, 5, 6, 7, 8, 9]) {
    const spans = Array.from({ length: total }, (_, idx) =>
      parseLgSpan(computeBentoCardSpanClass(idx, total))
    );
    const totalCols = spans.reduce((acc, n) => acc + n, 0);
    assert.equal(
      totalCols % 12,
      0,
      `Expected Bento grid for total=${total} to sum to a multiple of 12 cols, got ${spans.join('+')}=${totalCols}`
    );
    assert.equal(spans[0] + spans[1], 12, `First pair for total=${total} must sit side by side`);
  }
});
