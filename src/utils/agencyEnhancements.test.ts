import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveHomeHeroCopy } from './publicContentSync.ts';
import {
  DEFAULT_CONSTELLATION_NODES,
  resolveConstellationNodes,
  getAdjacentNodeId,
} from './techGraph.ts';
import { resolveProjectProof } from './projectProof.ts';
import {
  CUSTOM_BUDGET_OPTION_LABEL,
  DEFAULT_PROJECT_SCOPE_OPTIONS,
  resolveOrderScopeOptions,
  resolveOrderBudgetOptions,
  formatEffectiveBudgetRange,
  buildBudgetClaritySummary,
} from './orderBudget.ts';
import { DEFAULT_SITE_SETTINGS } from '../lib/cmsService.ts';
import type { CaseStudy, Project, Service, Testimonial } from '../types/database.ts';

test('resolveHomeHeroCopy defaults to Order Service and Book Specialist CTAs', () => {
  const resolved = resolveHomeHeroCopy({
    ...DEFAULT_SITE_SETTINGS,
    hero_cta_primary_text: '',
    hero_cta_primary_href: '',
    hero_cta_secondary_text: '',
    hero_cta_secondary_href: '',
  });
  assert.equal(resolved.primaryCtaText, 'Order a Service & Request Quote');
  assert.equal(resolved.primaryCtaHref, '/order');
  assert.equal(resolved.secondaryCtaText, 'Book a Department Specialist');
  assert.equal(resolved.secondaryCtaHref, '/order?mode=book');
});

test('resolveHomeHeroCopy respects custom Admin CTA overrides', () => {
  const resolved = resolveHomeHeroCopy({
    ...DEFAULT_SITE_SETTINGS,
    hero_cta_primary_text: 'Start Custom Build',
    hero_cta_primary_href: '/order?service=web',
    hero_cta_secondary_text: 'Meet Jibon',
    hero_cta_secondary_href: '/book',
  });
  assert.equal(resolved.primaryCtaText, 'Start Custom Build');
  assert.equal(resolved.primaryCtaHref, '/order?service=web');
  assert.equal(resolved.secondaryCtaText, 'Meet Jibon');
  assert.equal(resolved.secondaryCtaHref, '/book');
});

test('resolveConstellationNodes repairs legacy project slugs and filters unpublished nodes', () => {
  const sampleProjects: Project[] = [
    {
      id: 'p1',
      category_id: null,
      name: 'NITROX Technology Platform',
      slug: 'nitrox-technologies',
      tagline: '',
      summary: '',
      description: '',
      problem_statement: null,
      solution_architecture: null,
      key_outcomes: [],
      tech_stack: [],
      status: 'live',
      client_region: null,
      release_year: null,
      cover_image: null,
      gallery_images: [],
      live_url: null,
      github_url: null,
      demo_url: null,
      download_url: null,
      display_order: 1,
      is_featured: true,
      is_published: true,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    },
  ];

  const resolved = resolveConstellationNodes(
    [
      {
        ...DEFAULT_CONSTELLATION_NODES[0],
        relatedProjects: [
          { title: 'Legacy Platform', slug: 'nitrox-technology-platform' },
          { title: 'City Concept', slug: 'cz-futuristic-city' },
          { title: 'Arena Concept', slug: 'cyber-tactical-arena' },
        ],
      },
      {
        ...DEFAULT_CONSTELLATION_NODES[1],
        is_published: false,
      },
    ],
    sampleProjects
  );

  assert.equal(resolved.length, 1);
  assert.equal(resolved[0].relatedProjects[0].slug, 'nitrox-technologies');
  assert.equal(resolved[0].relatedProjects[1].slug, 'cz-disaster-defense-city');
  assert.equal(resolved[0].relatedProjects[2].slug, 'nitrox-3d-interactive-showcase');
});

test('getAdjacentNodeId wraps cleanly forward and backward', () => {
  const subset = DEFAULT_CONSTELLATION_NODES.slice(0, 3);
  assert.equal(getAdjacentNodeId(subset, subset[0].id, 1), subset[1].id);
  assert.equal(getAdjacentNodeId(subset, subset[2].id, 1), subset[0].id);
  assert.equal(getAdjacentNodeId(subset, subset[0].id, -1), subset[2].id);
});

test('resolveProjectProof preserves distinct features, verified outcomes, linked study, and avoids fabrication', () => {
  const project: Project = {
    id: 'proj-test',
    category_id: null,
    name: 'NITROX Technology Platform',
    slug: 'nitrox-technologies',
    tagline: 'Agency architecture',
    summary: 'Summary',
    description: 'Description',
    problem_statement: 'Problem statement',
    solution_architecture: 'Solution architecture',
    tech_stack: ['React', 'Supabase'],
    status: 'live',
    client_region: 'Global',
    release_year: '2025',
    cover_image: '/cover.jpg',
    gallery_images: ['/cover.jpg', '/gallery-2.jpg', '/gallery-2.jpg'],
    features: ['Modular Service Catalog', 'Role-Protected Studio CMS'],
    key_outcomes: ['Real-time public sync', 'Structured client portal tracking'],
    live_url: null,
    github_url: null,
    demo_url: null,
    download_url: null,
    display_order: 1,
    is_featured: true,
    is_published: true,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  };

  const study: CaseStudy = {
    id: 'cs-1',
    project_id: 'proj-test',
    title: 'NITROX Platform Architecture',
    slug: 'nitrox-technologies-case-study',
    client_industry: 'Technology Agency',
    executive_summary: 'Verified executive summary.',
    architecture_overview: 'Verified architecture.',
    engineering_challenges: 'Verified challenges.',
    measurable_impact: [{ metric: '4 Depts', label: 'Unified Workflows' }],
    technologies_used: ['React'],
    cover_image: null,
    display_order: 1,
    is_published: true,
    created_at: '2026-01-01T00:00:00Z',
  };

  const testimonial: Testimonial = {
    id: 'rev-1',
    author_name: 'Verified Partner',
    author_role: 'Engineering Lead',
    company_name: 'Partner Org',
    country: 'Bangladesh',
    quote: 'Clear architecture and clean execution.',
    rating: 5,
    project_name: 'NITROX Technology Platform',
    project_reference: 'nitrox-technologies',
    is_published: true,
    display_order: 1,
  };

  const proof = resolveProjectProof(project, [study], [testimonial]);
  assert.deepEqual(proof.galleryImages, ['/cover.jpg', '/gallery-2.jpg']);
  assert.deepEqual(proof.featuresList, ['Modular Service Catalog', 'Role-Protected Studio CMS']);
  assert.deepEqual(proof.outcomesList, ['Real-time public sync', 'Structured client portal tracking']);
  assert.equal(proof.linkedCaseStudy?.id, 'cs-1');
  assert.equal(proof.matchedTestimonial?.id, 'rev-1');

  // Empty study/testimonial arrays never synthesize fake proof
  const bareProof = resolveProjectProof(project, [], []);
  assert.equal(bareProof.linkedCaseStudy, null);
  assert.equal(bareProof.matchedTestimonial, null);
});

test('orderBudget helpers handle scopes, custom budget amounts, and estimate clarity', () => {
  assert.deepEqual(resolveOrderScopeOptions(null), DEFAULT_PROJECT_SCOPE_OPTIONS);
  assert.deepEqual(
    resolveOrderScopeOptions({ scope_options: ['MVP', 'Enterprise'] }),
    ['MVP', 'Enterprise']
  );

  const budgets = resolveOrderBudgetOptions(['$500 – $1,500', '$1,500 – $5,000']);
  assert.equal(budgets.includes(CUSTOM_BUDGET_OPTION_LABEL), true);

  assert.equal(
    formatEffectiveBudgetRange(CUSTOM_BUDGET_OPTION_LABEL, '$3,200 USD'),
    'Custom Target: $3,200 USD'
  );
  assert.equal(
    formatEffectiveBudgetRange(CUSTOM_BUDGET_OPTION_LABEL, '   '),
    'Custom Budget (To Be Discussed)'
  );

  const sampleService: Service = {
    id: 'svc-1',
    category_id: null,
    name: 'Full-Stack Web Platform',
    slug: 'full-stack-web-platform',
    tagline: 'Custom web applications',
    short_description: 'Custom web systems',
    detailed_description: null,
    icon_name: 'Code2',
    cover_image: null,
    deliverables: ['Source Code', 'Deployment'],
    starting_price: 'From $950 (Scope Dependent)',
    delivery_estimate: '2–4 Weeks',
    technologies: ['React', 'Supabase'],
    process_steps: [],
    cta_label: 'Order Service',
    cta_href: '/order',
    display_order: 1,
    is_featured: true,
    is_published: true,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  };

  const summary = buildBudgetClaritySummary({
    selectedService: sampleService,
    scopeLabel: 'Core Production System (UI/UX + Backend)',
    selectedBudgetOption: CUSTOM_BUDGET_OPTION_LABEL,
    customBudgetValue: '$2,400',
    timelineLabel: 'Standard (3 – 6 Weeks)',
    quotationRequested: true,
  });

  assert.equal(summary.serviceStartingRate, 'From $950 (Scope Dependent)');
  assert.equal(summary.serviceDeliveryEstimate, '2–4 Weeks');
  assert.equal(summary.effectiveBudgetLabel, 'Custom Target: $2,400');
  assert.equal(summary.isCustomQuoteRequired, true);
  assert.match(summary.estimateDisclaimer, /estimates only/i);
});
