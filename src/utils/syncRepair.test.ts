import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  verifyMutationAffectedRow,
  mergeSiteSettingsPatch,
  mergeRowIntoRemoteCollection,
  extractExtendedColumnOverlay,
  isUuidString,
  normalizeRowFromLiveDb,
  buildAdaptivePayloads,
} from './schemaAdapter';
import {
  resolveHomeHeroCopy,
  isHomeSectionPublished,
  resolveHomeSectionHeading,
  resolveHomeAboutDescription,
  resolveHomePrimaryCtaBlock,
  resolveLiveFooterCopy,
} from './publicContentSync';
import { DEFAULT_SITE_SETTINGS } from '../lib/cmsService';

test('verifyMutationAffectedRow strictly rejects 0-row PostgREST RLS rejections and errors', () => {
  // PostgREST returns { data: null, error: null } when RLS blocks UPDATE/DELETE
  const nullRes = verifyMutationAffectedRow('update', 'projects', { data: null, error: null });
  assert.equal(nullRes.ok, false);
  if (!nullRes.ok) {
    assert.match(nullRes.error, /RLS|no persisted row/i);
  }

  // PostgREST returns { data: [], error: null } when DELETE affects 0 rows
  const emptyArrRes = verifyMutationAffectedRow('delete', 'services', { data: [], error: null });
  assert.equal(emptyArrRes.ok, false);
  if (!emptyArrRes.ok) {
    assert.match(emptyArrRes.error, /0 rows|RLS/i);
  }

  // Postgres RLS error code 42501 returns actionable guidance
  const rlsErrRes = verifyMutationAffectedRow('insert', 'projects', {
    data: null,
    error: { code: '42501', message: 'new row violates row-level security policy for table "projects"' },
  });
  assert.equal(rlsErrRes.ok, false);
  if (!rlsErrRes.ok) {
    assert.match(rlsErrRes.error, /Permission denied by Supabase RLS/i);
    assert.match(rlsErrRes.error, /Migration 021/i);
  }

  // Valid single row succeeds
  const okSingle = verifyMutationAffectedRow('update', 'projects', {
    data: { id: 'p-1', title: 'Updated Project' },
    error: null,
  });
  assert.equal(okSingle.ok, true);
  if (okSingle.ok) {
    assert.equal(okSingle.data.id, 'p-1');
  }

  // Valid non-empty array succeeds
  const okArr = verifyMutationAffectedRow('delete', 'services', {
    data: [{ id: 's-1' }],
    error: null,
  });
  assert.equal(okArr.ok, true);
  if (okArr.ok) {
    assert.equal((okArr.data as { id: string }).id, 's-1');
  }
});

test('mergeSiteSettingsPatch preserves sibling settings keys and strips id', () => {
  const existing = {
    brand_name: 'NITROX Technology',
    hero_headline: 'Custom Live Headline',
    contact_email: 'contact@nitrox.tech',
    footer_settings: { agency_description: 'Custom Footer Desc', copyright_text: '© 2026 NITROX' },
  };
  const partialPatch = {
    id: 'local-default',
    contact_phone: '+8801700000000',
    home_sections_config: [{ id: 'hero', is_published: true }],
  };

  const merged = mergeSiteSettingsPatch(existing, partialPatch, '2026-12-11T10:00:00.000Z');
  assert.equal(merged.brand_name, 'NITROX Technology');
  assert.equal(merged.hero_headline, 'Custom Live Headline');
  assert.equal(merged.contact_email, 'contact@nitrox.tech');
  assert.deepEqual(merged.footer_settings, existing.footer_settings);
  assert.equal(merged.contact_phone, '+8801700000000');
  assert.equal('id' in merged, false);
  assert.equal(merged.updated_at, '2026-12-11T10:00:00.000Z');
});

test('mergeRowIntoRemoteCollection updates target item without overwriting sibling items', () => {
  const existingRemote = [
    { id: 'wsm-1', title: 'Hero Image', media_url: 'https://cdn.example.com/a.webp' },
    { id: 'wsm-2', title: 'About Image', media_url: 'https://cdn.example.com/b.webp' },
  ];

  const updated = mergeRowIntoRemoteCollection(existingRemote, {
    id: 'wsm-1',
    title: 'Updated Hero Image',
    media_url: 'https://cdn.example.com/a-v2.webp',
  });
  assert.equal(updated.length, 2);
  assert.equal(updated[0].title, 'Updated Hero Image');
  assert.equal(updated[1].title, 'About Image');

  const inserted = mergeRowIntoRemoteCollection(updated, {
    id: 'wsm-3',
    title: 'New Footer Media',
    media_url: 'https://cdn.example.com/c.webp',
  });
  assert.equal(inserted.length, 3);
  assert.equal(inserted[2].id, 'wsm-3');
});

test('extractExtendedColumnOverlay preserves unmigrated columns for remote overlay storage', () => {
  const payloads = buildAdaptivePayloads('projects', {
    title: 'FormulaX Platform',
    slug: 'formulax-platform',
    summary: 'Short summary',
    description: 'Full description',
    cover_image_url: 'https://cdn.example.com/cover.webp',
    video_url: 'https://cdn.example.com/demo.mp4',
    department: 'Creative & 3D',
    display_order: 3,
    is_published: true,
  });

  const overlay = extractExtendedColumnOverlay(payloads.extendedPayload, payloads.liveCorePayload);
  assert.equal(overlay.video_url, 'https://cdn.example.com/demo.mp4');
  assert.equal(overlay.assigned_department, 'Creative & 3D');
  assert.equal(overlay.display_order, 3);
  assert.equal('title' in overlay, false);
});

test('normalizeRowFromLiveDb unpacks team_members social_links._ext and project gallery', () => {
  const member = normalizeRowFromLiveDb('team_members', {
    id: 'tm-1',
    name: 'Madhu Sudhuon',
    role: 'Founder',
    social_links: {
      linkedin: 'https://linkedin.com/in/madhu',
      _ext: {
        department: 'Programming & SEO',
        skills: ['TypeScript', 'Supabase'],
        is_leadership: true,
        is_published: true,
        display_order: 1,
      },
    },
  });
  assert.equal(member.department, 'Programming & SEO');
  assert.deepEqual(member.skills, ['TypeScript', 'Supabase']);
  assert.equal(member.is_leadership, true);
  assert.equal((member.social_links as Record<string, unknown>).linkedin, 'https://linkedin.com/in/madhu');

  const project = normalizeRowFromLiveDb('projects', {
    id: 'pr-1',
    title: 'Aether Engine',
    gallery: ['https://cdn.example.com/1.webp', 'https://cdn.example.com/2.webp'],
  });
  assert.deepEqual(project.gallery_images, [
    'https://cdn.example.com/1.webp',
    'https://cdn.example.com/2.webp',
  ]);
});

test('isUuidString distinguishes real UUID rows from synthetic baseline IDs', () => {
  assert.equal(isUuidString('550e8400-e29b-41d4-a716-446655440000'), true);
  assert.equal(isUuidString('wsm-hero-primary'), false);
  assert.equal(isUuidString('member-madhu'), false);
  assert.equal(isUuidString(''), false);
  assert.equal(isUuidString(null), false);
});

test('publicContentSync preserves exact NITROX default copy on untouched legacy seed and reflects live Admin edits immediately', () => {
  // Legacy untouched seed preserves default visual copy
  const defaultHero = resolveHomeHeroCopy({
    ...DEFAULT_SITE_SETTINGS,
    hero_headline: 'ENGINEERING SCALABLE DIGITAL PLATFORMS & 3D EXPERIENCES.',
    hero_badge:
      'PROGRAMMING & SEO • 3D / GAME / UI-UX • MARKETING & GRAPHICS • PM & CYBERSECURITY',
  });
  assert.equal(defaultHero.isDefaultHeadline, true);
  assert.equal(defaultHero.headline, 'Empowering Brands Through Creative Solutions');
  assert.equal(defaultHero.badge, 'INTERNATIONAL CREATIVE TECHNOLOGY AGENCY');

  // Admin edit immediately overrides homepage Hero copy
  const customHero = resolveHomeHeroCopy({
    ...DEFAULT_SITE_SETTINGS,
    hero_badge: 'GLOBAL AI & WEB STUDIO',
    hero_headline: 'Building Next-Gen Digital Systems',
    hero_subheadline: 'Custom admin subheadline updated from /studio.',
    hero_cta_primary_text: 'Book a Strategy Call',
    hero_cta_primary_href: '/contact',
  });
  assert.equal(customHero.isDefaultHeadline, false);
  assert.equal(customHero.badge, 'GLOBAL AI & WEB STUDIO');
  assert.equal(customHero.headline, 'Building Next-Gen Digital Systems');
  assert.equal(customHero.subheadline, 'Custom admin subheadline updated from /studio.');
  assert.equal(customHero.primaryCtaText, 'Book a Strategy Call');
  assert.equal(customHero.primaryCtaHref, '/contact');

  // Section visibility toggle honors is_published = false
  assert.equal(
    isHomeSectionPublished([{ id: 'testimonials', title: 'Reviews', subtitle: '', order: 7, is_published: false }], ['testimonials']),
    false
  );
  assert.equal(
    isHomeSectionPublished([{ id: 'testimonials', title: 'Reviews', subtitle: '', order: 7, is_published: true }], ['testimonials']),
    true
  );

  // Custom section heading override
  const customHeading = resolveHomeSectionHeading(
    [{ id: 'services_overview', title: 'Enterprise Capabilities', subtitle: 'Custom subtitle', order: 4, is_published: true }],
    ['services_overview'],
    'Our Services',
    'Default subtitle'
  );
  assert.equal(customHeading.title, 'Enterprise Capabilities');
  assert.equal(customHeading.subtitle, 'Custom subtitle');
  assert.equal(customHeading.isCustomTitle, true);

  // About description + CTA block + Footer live edits
  const aboutCustom = resolveHomeAboutDescription({
    ...DEFAULT_SITE_SETTINGS,
    company_overview: 'Updated agency mission straight from Admin About CMS.',
  });
  assert.equal(aboutCustom, 'Updated agency mission straight from Admin About CMS.');

  const hiddenCta = resolveHomePrimaryCtaBlock({
    ...DEFAULT_SITE_SETTINGS,
    cta_blocks: [
      {
        id: 'cta-home',
        placement: 'home',
        eyebrow: 'LAUNCH',
        headline: 'Hidden CTA',
        highlight_word: 'CTA',
        description: 'Hidden',
        primary_label: 'Go',
        primary_href: '/order',
        secondary_label: 'Contact',
        secondary_href: '/contact',
        display_order: 1,
        is_published: false,
      },
    ],
  });
  assert.equal(hiddenCta.visible, false);

  const customFooter = resolveLiveFooterCopy({
    ...DEFAULT_SITE_SETTINGS,
    brand_name: 'NITROX Global',
    footer_settings: {
      agency_description: 'Updated live footer statement.',
      copyright_text: '© 2026 NITROX Global Labs.',
      show_quick_links: true,
      show_services_column: true,
      show_contact_column: true,
      show_social_icons: true,
      show_qr_card: true,
      location_label: 'Bangladesh • Global',
    },
  });
  assert.equal(customFooter.brandTitle, 'NITROX Global');
  assert.equal(customFooter.description, 'Updated live footer statement.');
  assert.equal(customFooter.copyrightLine, '© 2026 NITROX Global Labs.');
});

test('Migration 021 SQL includes all 4 canonical admins, RBAC helpers, site_settings & storage policies, and realtime publication', () => {
  const migrationPath = path.resolve(
    process.cwd(),
    'supabase/migrations/021_global_admin_sync_and_rls_repair.sql'
  );
  const sql = fs.readFileSync(migrationPath, 'utf8');

  assert.match(sql, /jmmadhusudhuoncz@gmail\.com/i);
  assert.match(sql, /jsjiboncb@gmail\.com/i);
  assert.match(sql, /shishir\.chondro909@gmail\.com/i);
  assert.match(sql, /mdbayazidbostame@gmail\.com/i);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.is_super_admin\(\)/i);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.is_nitrox_admin\(\)/i);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.is_authorized_dept_setting_key\(/i);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.website_section_media/i);
  assert.match(sql, /nitrox_schema_capabilities/i);
  assert.match(sql, /website-media/i);
  assert.match(sql, /supabase_realtime/i);
  // Ensure RLS is never disabled
  assert.doesNotMatch(sql, /DISABLE ROW LEVEL SECURITY/i);
});
