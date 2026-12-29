import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildAdaptivePayloads,
  normalizeRowFromLiveDb,
} from './schemaAdapter';
import {
  resolveSectionSlotVisualUrl,
  resolveStudioDisciplineVisualForService,
  STUDIO_CURATED_SECTION_MEDIA,
} from './visualAssetAudit';
import type { WebsiteSectionMedia } from '../types/database';

test('certificates adapter preserves expiration_date, file_url, and infers PDF type from .pdf URLs', () => {
  const row = normalizeRowFromLiveDb('certificates', {
    id: 'cert-123',
    title: 'PostgreSQL Security Certification',
    issuing_organization: 'PostgreSQL Academy',
    issue_date: '2025-05-01',
    expiration_date: '2028-05-01',
    file_url: 'https://example.supabase.co/storage/v1/object/public/website-media/certs/pg-sec.pdf',
    team_member_id: 'mem-madhu',
    team_member_name: 'Madhu',
    team_member_slug: 'madhu',
    is_published: true,
    display_order: 2,
  });

  assert.equal(row.expiration_date, '2028-05-01');
  assert.equal(row.file_type, 'pdf');
  assert.equal(row.team_member_id, 'mem-madhu');
  assert.equal(row.team_member_name, 'Madhu');
  assert.equal(row.team_member_slug, 'madhu');
  assert.ok(String(row.file_url).endsWith('.pdf'));

  const payloads = buildAdaptivePayloads('certificates', {
    title: 'AWS Cloud Security Certificate',
    issuing_organization: 'AWS',
    issue_date: '2025-06-15',
    expiration_date: '2028-06-15',
    file_url: 'https://example.com/aws-cert.pdf',
    file_type: 'pdf',
    team_member_id: 'mem-madhu',
    team_member_name: 'Madhu',
    team_member_slug: 'madhu',
    display_order: 1,
    is_published: true,
  });
  assert.equal(payloads.extendedPayload.expiration_date, '2028-06-15');
  assert.equal(payloads.extendedPayload.file_type, 'pdf');
  assert.equal(payloads.extendedPayload.team_member_id, 'mem-madhu');
  assert.equal(payloads.extendedPayload.team_member_name, 'Madhu');
  assert.equal(payloads.extendedPayload.team_member_slug, 'madhu');
  assert.equal(payloads.liveCorePayload.file_url, 'https://example.com/aws-cert.pdf');
});

test('agency_solutions adapter syncs description/summary and key_deliverables/deliverables aliases cleanly', () => {
  const normalized = normalizeRowFromLiveDb('agency_solutions', {
    id: 'sol-1',
    title: 'Enterprise SaaS Architecture',
    slug: 'enterprise-saas',
    department: 'Programming & SEO',
    specialist_name: 'Madhu',
    summary: 'Scalable SaaS engineering summary',
    deliverables: ['React Frontend', 'PostgreSQL Schema'],
    cover_image: '/assets/agency/software-engineering.jpg',
    is_published: true,
  });

  assert.equal(normalized.description, 'Scalable SaaS engineering summary');
  assert.equal(normalized.summary, 'Scalable SaaS engineering summary');
  assert.deepEqual(normalized.key_deliverables, ['React Frontend', 'PostgreSQL Schema']);
  assert.equal(normalized.cover_image, '/assets/agency/software-engineering.jpg');
});

test('resolveSectionSlotVisualUrl returns published Admin upload, hides when explicitly unpublished, and falls back to curated visual when unconfigured', () => {
  // 1. Default curated fallback when no Admin record exists
  const fallback = resolveSectionSlotVisualUrl(
    'why_nitrox',
    'certificates_hero',
    [],
    '/assets/agency/credentials-vault.jpg'
  );
  assert.equal(fallback, '/assets/agency/credentials-vault.jpg');

  // 2. Published Admin upload overrides curated default
  const publishedOverride: WebsiteSectionMedia = {
    id: 'wsm-custom-1',
    section_key: 'why_nitrox',
    slot_key: 'certificates_hero',
    title: 'Custom Cert Hero',
    description: '',
    alt_text: 'Custom Certificate Vault',
    media_type: 'image',
    media_url: 'https://cdn.example.com/custom-cert-hero.webp',
    thumbnail_url: null,
    bucket_name: 'website-media',
    storage_path: 'custom-cert-hero.webp',
    is_published: true,
    is_primary: true,
    display_order: 1,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
  assert.equal(
    resolveSectionSlotVisualUrl(
      'why_nitrox',
      'certificates_hero',
      [publishedOverride],
      '/assets/agency/credentials-vault.jpg'
    ),
    'https://cdn.example.com/custom-cert-hero.webp'
  );

  // 3. Explicit Admin unpublish suppresses fallback cleanly
  const unpublishedSlot: WebsiteSectionMedia = {
    ...publishedOverride,
    is_published: false,
  };
  assert.equal(
    resolveSectionSlotVisualUrl(
      'why_nitrox',
      'certificates_hero',
      [unpublishedSlot],
      '/assets/agency/credentials-vault.jpg'
    ),
    ''
  );
});

test('resolveStudioDisciplineVisualForService maps agency service categories to valid /assets/agency visuals', () => {
  assert.equal(
    resolveStudioDisciplineVisualForService({ name: 'Frontend Development', slug: 'frontend-development' }),
    '/assets/agency/software-engineering.jpg'
  );
  assert.equal(
    resolveStudioDisciplineVisualForService({ name: 'SEO', slug: 'seo' }),
    '/assets/agency/business-solutions.jpg'
  );
  assert.equal(
    resolveStudioDisciplineVisualForService({ name: 'Database Systems', slug: 'database-systems' }),
    '/assets/agency/tech-ecosystem.jpg'
  );
  assert.equal(
    resolveStudioDisciplineVisualForService({ name: '3D Game Development', slug: '3d-game-development' }),
    '/assets/agency/3d-game-studio.jpg'
  );
  assert.equal(
    resolveStudioDisciplineVisualForService({ name: 'AI & Machine Learning', slug: 'ai-machine-learning' }),
    '/assets/agency/ai-neural-compute.jpg'
  );
  assert.equal(
    resolveStudioDisciplineVisualForService({ name: 'UI/UX Design', slug: 'ui-ux-design' }),
    '/assets/agency/uiux-brand-design.jpg'
  );
  assert.equal(
    resolveStudioDisciplineVisualForService({ name: 'Cloud Computing', slug: 'cloud-computing' }),
    '/assets/agency/robotics-cloud-network.jpg'
  );
  assert.equal(
    resolveStudioDisciplineVisualForService({ name: 'Digital Marketing', slug: 'digital-marketing' }),
    '/assets/agency/business-solutions.jpg'
  );
});

test('STUDIO_CURATED_SECTION_MEDIA assets all exist in public/assets/agency/', () => {
  for (const media of STUDIO_CURATED_SECTION_MEDIA) {
    assert.ok(media.media_url.startsWith('/assets/agency/'));
    const diskPath = path.join(process.cwd(), 'public', media.media_url.replace(/^\//, ''));
    assert.ok(fs.existsSync(diskPath), `Missing visual asset on disk: ${diskPath}`);
  }
});

test('Migration 038 SQL defines expiration_date, PDF storage support, and contains zero fake certificates', () => {
  const sqlPath = path.join(
    process.cwd(),
    'supabase/migrations/038_content_visual_assets_and_certificates_fix.sql'
  );
  const sql = fs.readFileSync(sqlPath, 'utf8');
  assert.ok(sql.includes('expiration_date TEXT'));
  assert.ok(sql.includes("'application/pdf'"));
  assert.ok(sql.includes('is_super_admin()'));
  assert.ok(!/INSERT\s+INTO\s+public\.certificates/i.test(sql), 'Must NEVER seed fake certificates');
});
