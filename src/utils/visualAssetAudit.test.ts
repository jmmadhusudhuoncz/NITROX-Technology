import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildNitroxVisualPrompt,
  buildWebsiteVisualAuditManifest,
  computeVisualAuditSummary,
  resolveCanonicalAssetCategory,
  resolveSectionSlotMedia,
  resolveUniqueProjectMediaUrl,
  resolveUniqueServiceMediaUrl,
  appendAssetVersionHistory,
  type AssetVersionHistoryEntry,
} from './visualAssetAudit';
import type {
  AssetLibraryItem,
  Department,
  Project,
  PromotionalAd,
  Service,
  TeamMember,
  WebsiteSectionMedia,
} from '../types/database';

test('buildWebsiteVisualAuditManifest detects missing assets accurately without inventing entities', () => {
  const projects: Project[] = [
    {
      id: 'proj-1',
      category_id: null,
      name: 'FormulaX Pro',
      slug: 'formulax-pro',
      tagline: 'Formula toolkit',
      summary: 'Interactive physics and chemistry solver',
      description: null,
      problem_statement: null,
      solution_architecture: null,
      key_outcomes: [],
      tech_stack: ['React', 'TypeScript'],
      status: 'completed',
      client_region: null,
      release_year: '2026',
      cover_image: 'https://cdn.example.com/formulax.webp',
      live_url: null,
      demo_url: null,
      github_url: null,
      download_url: null,
      display_order: 1,
      is_featured: true,
      is_published: true,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    },
    {
      id: 'proj-2',
      category_id: null,
      name: 'CZ Disaster Defense City',
      slug: 'cz-disaster-defense-city',
      tagline: '3D Simulation',
      summary: 'Unreal 3D city simulation',
      description: null,
      problem_statement: null,
      solution_architecture: null,
      key_outcomes: [],
      tech_stack: ['Unreal Engine', '3D'],
      status: 'in_development',
      client_region: null,
      release_year: '2026',
      cover_image: null,
      live_url: null,
      demo_url: null,
      github_url: null,
      download_url: null,
      display_order: 2,
      is_featured: true,
      is_published: true,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    },
  ];

  const services: Service[] = [
    {
      id: 'srv-1',
      category_id: null,
      name: 'Full-Stack Web Engineering',
      slug: 'full-stack-web-engineering',
      tagline: 'Modern web apps',
      short_description: 'End-to-end web platforms',
      detailed_description: null,
      icon_name: 'code2',
      cover_image: null,
      deliverables: [],
      technologies: ['React', 'PostgreSQL'],
      process_steps: [],
      cta_label: 'Order',
      cta_href: '/order',
      display_order: 1,
      is_featured: true,
      is_published: true,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    },
  ];

  const teamMembers: TeamMember[] = [
    {
      id: 'tm-1',
      full_name: 'Mr. Madhu Sudhuon Barman',
      role_title: 'Main Super Admin',
      department: 'Programming & SEO',
      bio: 'Lead engineer',
      avatar_url: null,
      skills: [],
      tools: [],
      experience_summary: '',
      linkedin_url: null,
      github_url: null,
      display_order: 1,
      is_published: true,
    },
  ];

  const ads: PromotionalAd[] = [
    {
      id: 'ad-1',
      title: 'Web Launch Campaign',
      description: 'Campaign promo',
      poster_url: '',
      poster_storage_path: null,
      poster_width: 1080,
      poster_height: 1350,
      display_format: '4:5',
      device_visibility: 'all',
      destination_url: null,
      cta_label: 'Learn More',
      placement: 'first_visit_popup',
      target_pages: [],
      is_active: true,
      priority: 1,
      display_order: 1,
      starts_at: null,
      ends_at: null,
      frequency: 'once_per_session',
      impressions_count: 0,
      clicks_count: 0,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    },
  ];

  const departments: Department[] = [
    {
      id: 'dept-1',
      name: 'Creative & Design',
      slug: 'creative-design',
      tagline: '3D & UI/UX',
      description: 'Interactive 3D & UI',
      icon_name: 'box',
      accent_color: '#164BFF',
      capabilities: [],
      technologies: [],
      active_focus: '',
      display_order: 1,
      is_published: true,
      created_at: '2026-01-01T00:00:00Z',
    },
  ];

  const manifest = buildWebsiteVisualAuditManifest({
    projects,
    services,
    teamMembers,
    promotionalAds: ads,
    departments,
    sectionMedia: [],
  });

  const proj1 = manifest.find((item) => item.id === 'audit-project-proj-1');
  const proj2 = manifest.find((item) => item.id === 'audit-project-proj-2');
  const teamSlot = manifest.find((item) => item.id === 'audit-team-member-tm-1');
  const adSlot = manifest.find((item) => item.id === 'audit-ad-ad-1');

  assert.equal(proj1?.currentStatus, 'ready');
  assert.equal(proj2?.currentStatus, 'missing');
  assert.equal(proj2?.aiPromptCategory, '3D & Game Development');
  assert.equal(teamSlot?.currentStatus, 'manual_photo_only');
  assert.equal(teamSlot?.aiAllowed, false);
  assert.equal(adSlot?.requiredAspectRatio, '4:5');

  const summary = computeVisualAuditSummary(manifest);
  assert.equal(summary.totalSlots, manifest.length);
  assert.equal(summary.readyCount, 1);
  assert.equal(summary.manualOnlyMissingCount, 1);
  assert.ok(summary.missingCount > 1);
  assert.ok(summary.byPage.some((p) => p.pageName === 'Projects'));
});

test('resolveUniqueServiceMediaUrl and resolveUniqueProjectMediaUrl never repeat a single image across unrelated cards', () => {
  const sectionMedia: WebsiteSectionMedia[] = [
    {
      id: 'sm-srv-1',
      section_key: 'our_services',
      slot_key: 'service_alpha-service',
      title: 'Alpha Visual',
      media_type: 'image',
      media_url: 'https://cdn.example.com/alpha.webp',
      related_service_id: 'srv-a',
      is_published: true,
      is_primary: true,
      display_order: 1,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    },
    {
      id: 'sm-proj-1',
      section_key: 'featured_projects',
      slot_key: 'project_beta-app',
      title: 'Beta Cover',
      media_type: 'image',
      media_url: 'https://cdn.example.com/beta.webp',
      related_project_id: 'proj-b',
      is_published: true,
      is_primary: true,
      display_order: 1,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    },
  ];

  const srvA = { id: 'srv-a', slug: 'alpha-service', cover_image: null, name: 'Alpha' };
  const srvB = { id: 'srv-b', slug: 'gamma-service', cover_image: null, name: 'Gamma' };

  assert.equal(
    resolveUniqueServiceMediaUrl(srvA, 0, sectionMedia),
    'https://cdn.example.com/alpha.webp'
  );
  // Second service without its own image never repeats Alpha's image (and returns '' when studio fallback is disabled)
  assert.notEqual(
    resolveUniqueServiceMediaUrl(srvB, 1, sectionMedia),
    'https://cdn.example.com/alpha.webp'
  );
  assert.equal(
    resolveUniqueServiceMediaUrl(srvB, 1, sectionMedia, { includeStudioFallback: false }),
    ''
  );

  const projB = {
    id: 'proj-b',
    slug: 'beta-app',
    cover_image: null,
    video_poster_url: null,
    gallery_images: [],
    name: 'Beta',
  };
  const projC = {
    id: 'proj-c',
    slug: 'other-app',
    cover_image: null,
    video_poster_url: null,
    gallery_images: [],
    name: 'Other',
  };
  assert.equal(
    resolveUniqueProjectMediaUrl(projB, 0, sectionMedia),
    'https://cdn.example.com/beta.webp'
  );
  assert.notEqual(
    resolveUniqueProjectMediaUrl(projC, 1, sectionMedia),
    'https://cdn.example.com/beta.webp'
  );
  assert.equal(
    resolveUniqueProjectMediaUrl(projC, 1, sectionMedia),
    ''
  );
});

test('resolveSectionSlotMedia distinguishes named page slots cleanly', () => {
  const media: WebsiteSectionMedia[] = [
    {
      id: 'm1',
      section_key: 'why_nitrox',
      slot_key: 'development_hero',
      title: 'Dev Hero',
      media_type: 'image',
      media_url: 'https://cdn.example.com/dev-hero.webp',
      is_published: true,
      is_primary: true,
      display_order: 1,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    },
    {
      id: 'm2',
      section_key: 'why_nitrox',
      slot_key: 'solutions_hero',
      title: 'Solutions Hero',
      media_type: 'image',
      media_url: 'https://cdn.example.com/solutions-hero.webp',
      is_published: true,
      is_primary: true,
      display_order: 2,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    },
  ];

  assert.equal(
    resolveSectionSlotMedia('why_nitrox', 'development_hero', media)?.media_url,
    'https://cdn.example.com/dev-hero.webp'
  );
  assert.equal(
    resolveSectionSlotMedia('why_nitrox', 'solutions_hero', media)?.media_url,
    'https://cdn.example.com/solutions-hero.webp'
  );
  assert.equal(resolveSectionSlotMedia('why_nitrox', 'primary', media), null);
});

test('resolveCanonicalAssetCategory and buildNitroxVisualPrompt enforce brand identity and 10 categories', () => {
  const sampleVideo: Pick<AssetLibraryItem, 'asset_category' | 'category' | 'folder' | 'section_key' | 'mime_type' | 'file_name' | 'public_url'> = {
    category: 'projects',
    folder: 'projects',
    section_key: 'featured_projects',
    mime_type: 'video/mp4',
    file_name: 'demo.mp4',
    public_url: 'https://cdn.example.com/demo.mp4',
  };
  assert.equal(resolveCanonicalAssetCategory(sampleVideo), 'Videos');

  const sampleSvg: Pick<AssetLibraryItem, 'asset_category' | 'category' | 'folder' | 'section_key' | 'mime_type' | 'file_name' | 'public_url'> = {
    category: 'brand',
    folder: 'brand',
    section_key: 'footer',
    mime_type: 'image/svg+xml',
    file_name: 'mark.svg',
    public_url: '/assets/mark.svg',
  };
  assert.equal(resolveCanonicalAssetCategory(sampleSvg), 'Icons & SVGs');

  const prompt = buildNitroxVisualPrompt({
    subject: 'AI Automation Service',
    category: 'AI & Technology',
    aspectRatio: '16:9',
  });
  assert.ok(prompt.includes('#164BFF'));
  assert.ok(prompt.includes('#B7FF00'));
  assert.ok(prompt.includes('#050814'));
  assert.ok(prompt.includes('NO human faces'));
});

test('appendAssetVersionHistory maintains newest-first capped history', () => {
  const e1: AssetVersionHistoryEntry = {
    id: 'v1',
    target_type: 'section_media',
    target_id: 'sm-1',
    title: 'Hero V1',
    previous_url: '',
    new_url: 'https://cdn.example.com/v1.webp',
    source_type: 'uploaded',
    created_at: '2026-01-01T00:00:00Z',
  };
  const e2: AssetVersionHistoryEntry = {
    ...e1,
    id: 'v2',
    title: 'Hero V2',
    previous_url: 'https://cdn.example.com/v1.webp',
    new_url: 'https://cdn.example.com/v2.webp',
    created_at: '2026-01-02T00:00:00Z',
  };
  const list = appendAssetVersionHistory([e1], e2, 2);
  assert.equal(list.length, 2);
  assert.equal(list[0].id, 'v2');
  assert.equal(list[1].id, 'v1');
});
