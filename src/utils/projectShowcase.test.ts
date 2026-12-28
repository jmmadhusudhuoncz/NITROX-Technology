import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAsymmetricProjectCardLayout,
  filterPublicProjectsByCategory,
  getActiveProjectFilterCategories,
  isPubliclyVisibleProject,
  parseSafeYouTubeEmbedUrl,
  resolveStructuredDevelopmentInfo,
  resolveVerifiedExternalLink,
  validateCustomizationDraft,
} from './projectShowcase';
import type { Project, ProjectCategory } from '../types/database';

function makeProject(overrides: Partial<Project>): Project {
  return {
    id: overrides.id || 'p-1',
    category_id: overrides.category_id ?? null,
    category_name: overrides.category_name || 'Web Development',
    name: overrides.name || 'Sample Platform',
    slug: overrides.slug || 'sample-platform',
    tagline: overrides.tagline || 'Tagline',
    summary: overrides.summary || 'Summary',
    description: overrides.description ?? 'Description',
    problem_statement: null,
    solution_architecture: null,
    key_outcomes: [],
    features: [],
    tech_stack: overrides.tech_stack || ['React', 'TypeScript', 'Supabase', 'PostgreSQL', 'Figma'],
    status: overrides.status || 'live',
    client_region: 'Global',
    release_year: '2026',
    cover_image: null,
    live_url: null,
    demo_url: null,
    github_url: null,
    download_url: null,
    display_order: overrides.display_order ?? 1,
    is_featured: true,
    is_published: overrides.is_published ?? true,
    is_hidden: overrides.is_hidden ?? false,
    publish_status: overrides.publish_status ?? 'published',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

describe('Project Showcase Utilities', () => {
  it('hides draft, unpublished, hidden, and archived projects from public views', () => {
    assert.equal(isPubliclyVisibleProject(makeProject({ is_published: true })), true);
    assert.equal(isPubliclyVisibleProject(makeProject({ is_published: false })), false);
    assert.equal(isPubliclyVisibleProject(makeProject({ is_hidden: true })), false);
    assert.equal(isPubliclyVisibleProject(makeProject({ publish_status: 'draft' })), false);
    assert.equal(isPubliclyVisibleProject(makeProject({ status: 'archived' })), false);
  });

  it('only includes categories that contain at least one published project', () => {
    const categories: ProjectCategory[] = [
      { id: 'c1', name: 'Web Development', slug: 'web-development', description: null, display_order: 1, is_published: true },
      { id: 'c2', name: 'Android Development', slug: 'android-development', description: null, display_order: 2, is_published: true },
      { id: 'c3', name: '3D & Game Development', slug: '3d-game', description: null, display_order: 3, is_published: true },
    ];
    const projects = [
      makeProject({ id: 'p1', category_id: 'c1', category_name: 'Web Development', is_published: true }),
      makeProject({ id: 'p2', category_id: 'c2', category_name: 'Android Development', is_published: false }),
      makeProject({ id: 'p3', category_id: 'c3', category_name: '3D & Game Development', is_published: true }),
    ];

    const activeCats = getActiveProjectFilterCategories(projects, categories);
    assert.deepEqual(
      activeCats.map((c) => c.name),
      ['All Projects', 'Web Development', '3D & Game Development']
    );
    assert.equal(activeCats[0].count, 2);

    const only3d = filterPublicProjectsByCategory(projects, '3D & Game Development', categories);
    assert.equal(only3d.length, 1);
    assert.equal(only3d[0].id, 'p3');
  });

  it('computes gap-free asymmetric desktop 12-column spans for 2, 4, and 5 projects', () => {
    const two = [0, 1].map((i) => computeAsymmetricProjectCardLayout(i, 2).gridSpanClass);
    assert.ok(two[0].includes('lg:col-span-7'));
    assert.ok(two[1].includes('lg:col-span-5'));

    const four = [0, 1, 2, 3].map((i) => computeAsymmetricProjectCardLayout(i, 4).gridSpanClass);
    assert.ok(four[0].includes('lg:col-span-7'));
    assert.ok(four[1].includes('lg:col-span-5'));
    assert.ok(four[2].includes('lg:col-span-5'));
    assert.ok(four[3].includes('lg:col-span-7'));

    const five = [0, 1, 2, 3, 4].map((i) => computeAsymmetricProjectCardLayout(i, 5).gridSpanClass);
    assert.ok(five[2].includes('lg:col-span-4'));
    assert.ok(five[3].includes('lg:col-span-4'));
    assert.ok(five[4].includes('lg:col-span-4'));
  });

  it('safely parses YouTube URLs and rejects unsafe schemes', () => {
    assert.equal(
      parseSafeYouTubeEmbedUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ'),
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&modestbranding=1'
    );
    assert.equal(
      parseSafeYouTubeEmbedUrl('https://youtu.be/dQw4w9WgXcQ'),
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&modestbranding=1'
    );
    assert.equal(parseSafeYouTubeEmbedUrl('javascript:alert(1)'), null);
    assert.equal(resolveVerifiedExternalLink('javascript:alert(1)'), null);
    assert.equal(resolveVerifiedExternalLink('https://github.com/nitrox'), 'https://github.com/nitrox');
  });

  it('resolves structured development stack from explicit fields or tech_stack fallback', () => {
    const info = resolveStructuredDevelopmentInfo(
      makeProject({
        tech_stack: ['React', 'TypeScript', 'Node.js', 'PostgreSQL', 'Figma', 'Technical SEO'],
      })
    );
    assert.ok(info.frontend.includes('React'));
    assert.ok(info.backend.includes('Node.js'));
    assert.ok(info.database.includes('PostgreSQL'));
    assert.ok(info.tools.includes('Figma'));
    assert.ok(info.skills.includes('Technical SEO'));
  });

  it('validates customization request drafts strictly', () => {
    const bad = validateCustomizationDraft({
      client_name: 'A',
      client_email: 'not-an-email',
      client_phone: '',
      company_name: '',
      project_slug: '',
      project_name: '',
      project_type: '',
      desired_features: [],
      preferred_technologies: [],
      design_preferences: '',
      additional_functionality: '',
      required_modifications: '',
      reference_url: 'javascript:alert(1)',
      budget_range: '',
      expected_timeline: '',
      requirements_notes: 'short',
      additional_message: '',
    });
    assert.equal(bad.valid, false);
    assert.ok(bad.errors.client_name);
    assert.ok(bad.errors.client_email);
    assert.ok(bad.errors.reference_url);
    assert.ok(bad.errors.requirements_notes);

    const good = validateCustomizationDraft({
      client_name: 'Alex Morgan',
      client_email: 'alex@company.com',
      client_phone: '+1 555 0100',
      company_name: 'Acme Labs',
      project_slug: 'nitrox-technologies',
      project_name: 'NITROX Technology Platform',
      project_type: 'Full-Stack SaaS Product',
      desired_features: ['Admin CMS', 'Client Portal'],
      preferred_technologies: ['React', 'Supabase'],
      design_preferences: 'Modern Corporate Dark & Blue',
      additional_functionality: 'Multi-currency invoicing',
      required_modifications: 'Custom client onboarding flow',
      reference_url: 'https://example.com',
      budget_range: '$1,500 – $5,000',
      expected_timeline: 'Standard (3 – 6 Weeks)',
      requirements_notes: 'We need a multi-tenant agency portal with custom brand identity and reporting.',
      additional_message: 'Available for a call next week.',
    });
    assert.equal(good.valid, true);
  });
});
