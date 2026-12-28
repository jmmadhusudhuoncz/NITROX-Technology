import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_HERO_SPOTLIGHT_SETTINGS,
  computePortraitAutoFitTransform,
  findTeamMemberBySlug,
  getNextSpotlightIndex,
  resolveHeroSpotlightSettings,
  resolveHeroSpotlightSlides,
} from './heroSpotlight';
import { BASELINE_TEAM_MEMBERS } from './agencyUpgrade';
import { BASELINE_PROJECTS } from '../data/baselineShowcase';
import { BASELINE_WEBSITE_SECTION_MEDIA } from './websiteMediaCms';
import type { TeamMember } from '../types/database';

test('resolveHeroSpotlightSettings enforces 6000ms (6s) default and safe interval bounds', () => {
  const defaults = resolveHeroSpotlightSettings(undefined);
  assert.equal(defaults.enabled, true);
  assert.equal(defaults.interval_ms, DEFAULT_HERO_SPOTLIGHT_SETTINGS.interval_ms);
  assert.equal(defaults.interval_ms, 6000);
  assert.equal(defaults.auto_rotate, true);
  assert.equal(defaults.pause_on_hover, true);
  assert.equal(defaults.greeting_text, 'Hello!');

  const clampedTooLow = resolveHeroSpotlightSettings({ interval_ms: 200 });
  assert.equal(clampedTooLow.interval_ms, 6000);

  const upgradedLegacy = resolveHeroSpotlightSettings({ interval_ms: 3000 });
  assert.equal(upgradedLegacy.interval_ms, 6000);

  const customValid = resolveHeroSpotlightSettings({
    interval_ms: 7500,
    greeting_text: 'Welcome!',
  });
  assert.equal(customValid.interval_ms, 7500);
  assert.equal(customValid.greeting_text, 'Welcome!');
});

test('resolveHeroSpotlightSlides includes all 4 baseline departments with member portfolio /team/:slug and /order?mode=book links', () => {
  const slides = resolveHeroSpotlightSlides(
    BASELINE_TEAM_MEMBERS,
    BASELINE_WEBSITE_SECTION_MEDIA,
    BASELINE_PROJECTS
  );

  assert.equal(slides.length, 4);
  assert.equal(slides[0].specialistSlug, 'madhu');
  assert.match(slides[0].highlightedName, /Madhu/i);
  assert.match(slides[0].roleHeadline, /Software|SEO/i);
  assert.equal(slides[0].avatarUrl, null);
  assert.equal(slides[0].hireHref, '/order?mode=book&specialist=madhu');
  assert.equal(slides[0].portfolioHref, '/team/madhu');

  const marketingSlide = slides.find((s) =>
    s.departmentLabel.toLowerCase().includes('marketing')
  );
  assert.ok(marketingSlide, 'Marketing department member must appear in slides');
  assert.equal(marketingSlide?.specialistSlug, 'rocky');
  assert.equal(marketingSlide?.portfolioHref, '/team/rocky');
  assert.equal(marketingSlide?.hireHref, '/order?mode=book&specialist=rocky');
});

test('findTeamMemberBySlug resolves baseline and Admin-added members by slug, id, or token', () => {
  const rocky = findTeamMemberBySlug(BASELINE_TEAM_MEMBERS, 'rocky');
  assert.ok(rocky);
  assert.match(rocky?.full_name || '', /Rocky/i);

  const madhu = findTeamMemberBySlug(BASELINE_TEAM_MEMBERS, 'madhu');
  assert.ok(madhu);
  assert.match(madhu?.full_name || '', /Madhu/i);

  assert.equal(findTeamMemberBySlug(BASELINE_TEAM_MEMBERS, 'non-existent-slug'), null);
});

test('resolveHeroSpotlightSlides supports Admin-added members, custom spotlight overrides, and hiding members', () => {
  const extraMember: TeamMember = {
    id: 'team-custom-ai',
    specialist_slug: 'nadia',
    full_name: 'Nadia Rahman',
    role_title: 'AI & Automation Engineer',
    department: 'AI & Automation',
    bio: 'Designs RAG pipelines and automated workflow engines.',
    avatar_url: 'https://example.com/nadia.png',
    skills: ['LLM Pipelines', 'Python', 'FastAPI'],
    tools: ['Python', 'Docker'],
    spotlight_meta: {
      enabled: true,
      greeting_text: 'Hi there!',
      highlighted_name: 'Nadia',
      role_headline: 'AI Automation Architect',
      quote: 'Building verified AI workflows for modern agencies.',
      stat_value: '3+',
      stat_label: 'AI Frameworks',
      experience_title: 'AI & Automation',
      experience_subtitle: 'Department Lead',
      star_rating: 5,
      portfolio_url: '/projects/ai-workflow',
      hire_url: '/order?mode=book&specialist=nadia',
    },
    linkedin_url: null,
    github_url: null,
    display_order: 5,
    is_published: true,
  };

  const hiddenFirst: TeamMember[] = BASELINE_TEAM_MEMBERS.map((m, idx) =>
    idx === 1
      ? {
          ...m,
          spotlight_meta: { enabled: false },
        }
      : m
  );

  const slides = resolveHeroSpotlightSlides(
    [...hiddenFirst, extraMember],
    BASELINE_WEBSITE_SECTION_MEDIA,
    BASELINE_PROJECTS
  );

  assert.equal(slides.length, 4);
  assert.equal(slides.some((s) => s.memberId === hiddenFirst[1].id), false);

  const custom = slides.find((s) => s.memberId === 'team-custom-ai');
  assert.ok(custom);
  assert.equal(custom?.highlightedName, 'Nadia');
  assert.equal(custom?.greetingText, 'Hi there!');
  assert.equal(custom?.roleHeadline, 'AI Automation Architect');
  assert.equal(custom?.statValue, '3+');
  assert.equal(custom?.statLabel, 'AI Frameworks');
  assert.equal(custom?.portfolioHref, '/projects/ai-workflow');
});

test('getNextSpotlightIndex wraps safely across all members forward and backward', () => {
  assert.equal(getNextSpotlightIndex(0, 4, 1), 1);
  assert.equal(getNextSpotlightIndex(3, 4, 1), 0);
  assert.equal(getNextSpotlightIndex(0, 4, -1), 3);
  assert.equal(getNextSpotlightIndex(0, 0, 1), 0);
});

test('computePortraitAutoFitTransform scales transparent cutouts safely without clipping head or shoulders', () => {
  // Opaque studio photo returns isTransparentCutout=false and scale=1
  const opaque = computePortraitAutoFitTransform({
    hasTransparency: false,
    topFrac: 0,
    bottomFrac: 1,
    leftFrac: 0,
    rightFrac: 1,
    naturalWidth: 1000,
    naturalHeight: 1000,
  });
  assert.equal(opaque.isTransparentCutout, false);
  assert.equal(opaque.scale, 1);

  // Transparent PNG with 35% empty headroom scales up smoothly (<= 1.38)
  const padded = computePortraitAutoFitTransform({
    hasTransparency: true,
    topFrac: 0.35,
    bottomFrac: 1,
    leftFrac: 0.16,
    rightFrac: 0.84,
    naturalWidth: 2048,
    naturalHeight: 2048,
  });
  assert.equal(padded.isTransparentCutout, true);
  assert.ok(padded.scale > 1.2 && padded.scale <= 1.38);
  assert.equal(padded.shiftYPct, 0);

  // Wide-shoulder transparent PNG caps scale so shoulders never clip horizontally
  const wide = computePortraitAutoFitTransform({
    hasTransparency: true,
    topFrac: 0.22,
    bottomFrac: 1,
    leftFrac: 0.01,
    rightFrac: 0.99,
    naturalWidth: 1254,
    naturalHeight: 1254,
  });
  assert.equal(wide.isTransparentCutout, true);
  assert.ok(wide.scale >= 1 && wide.scale <= 1.15);
});

