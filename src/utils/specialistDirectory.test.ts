import test from 'node:test';
import assert from 'node:assert/strict';
import type { Project, Service, TeamMember } from '../types/database';
import {
  DEFAULT_SPECIALISTS_PAGE_SIZE,
  deriveSpecialistCategories,
  extractDynamicDepartments,
  extractDynamicServiceCategories,
  extractDynamicSpecialistCategories,
  filterSpecialists,
  getSpecialistRelevantProjects,
  getSpecialistVerifiedSocials,
  paginateSpecialists,
} from './specialistDirectory';
import { BASELINE_TEAM_MEMBERS, resolvePublicTeamDisplay } from './agencyUpgrade';

function makeMember(overrides: Partial<TeamMember>): TeamMember {
  return {
    id: overrides.id ?? 'member-1',
    full_name: overrides.full_name ?? 'Test Specialist',
    role_title: overrides.role_title ?? 'Specialist',
    department: overrides.department ?? 'Engineering',
    bio: overrides.bio ?? 'Verified agency specialist.',
    avatar_url: overrides.avatar_url ?? null,
    email: overrides.email ?? null,
    linkedin_url: overrides.linkedin_url ?? null,
    github_url: overrides.github_url ?? null,
    skills: overrides.skills ?? [],
    is_published: overrides.is_published ?? true,
    display_order: overrides.display_order ?? 1,
    created_at: overrides.created_at ?? '2026-01-01T00:00:00Z',
    updated_at: overrides.updated_at ?? '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

function makeService(overrides: Partial<Service>): Service {
  return {
    id: overrides.id ?? 'srv-1',
    category_id: overrides.category_id ?? null,
    category_label: overrides.category_label ?? 'Web Development',
    name: overrides.name ?? 'Web Development',
    slug: overrides.slug ?? 'web-dev',
    tagline: overrides.tagline ?? 'Web build',
    short_description: overrides.short_description ?? 'Web build',
    detailed_description: overrides.detailed_description ?? 'Full web build',
    icon_name: overrides.icon_name ?? 'code',
    cover_image: overrides.cover_image ?? null,
    deliverables: overrides.deliverables ?? [],
    starting_price: overrides.starting_price ?? '$1,000',
    delivery_estimate: overrides.delivery_estimate ?? '2-4 weeks',
    technologies: overrides.technologies ?? [],
    process_steps: overrides.process_steps ?? [],
    cta_label: overrides.cta_label ?? 'Order Service',
    cta_href: overrides.cta_href ?? '/order',
    display_order: overrides.display_order ?? 1,
    is_featured: overrides.is_featured ?? false,
    is_published: overrides.is_published ?? true,
    created_at: overrides.created_at ?? '2026-01-01T00:00:00Z',
    updated_at: overrides.updated_at ?? '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

function makeProject(overrides: Partial<Project>): Project {
  return {
    id: overrides.id ?? 'proj-1',
    category_id: overrides.category_id ?? null,
    category_name: overrides.category_name ?? 'Web Development',
    name: overrides.name ?? 'Sample Project',
    slug: overrides.slug ?? 'sample-project',
    tagline: overrides.tagline ?? 'Sample Tagline',
    summary: overrides.summary ?? 'Summary',
    description: overrides.description ?? 'Description',
    problem_statement: overrides.problem_statement ?? null,
    solution_architecture: overrides.solution_architecture ?? null,
    key_outcomes: overrides.key_outcomes ?? [],
    tech_stack: overrides.tech_stack ?? ['React'],
    status: overrides.status ?? 'live',
    client_region: overrides.client_region ?? null,
    release_year: overrides.release_year ?? '2026',
    cover_image: overrides.cover_image ?? null,
    gallery_images: overrides.gallery_images ?? [],
    live_url: overrides.live_url ?? null,
    demo_url: overrides.demo_url ?? null,
    github_url: overrides.github_url ?? null,
    download_url: overrides.download_url ?? null,
    is_featured: overrides.is_featured ?? false,
    is_published: overrides.is_published ?? true,
    display_order: overrides.display_order ?? 1,
    created_at: overrides.created_at ?? '2026-01-01T00:00:00Z',
    updated_at: overrides.updated_at ?? '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

test('extractDynamicDepartments and categories scale beyond 4 fixed departments', () => {
  const members: TeamMember[] = [
    makeMember({ id: '1', full_name: 'A', department: 'Programming & SEO', skills: ['React', 'SEO'] }),
    makeMember({ id: '2', full_name: 'B', department: '3D & Game Design', skills: ['Blender', 'Unity'] }),
    makeMember({ id: '3', full_name: 'C', department: 'Marketing & Branding', skills: ['Graphic Design'] }),
    makeMember({ id: '4', full_name: 'D', department: 'Cybersecurity & Ops', skills: ['Cybersecurity'] }),
    makeMember({ id: '5', full_name: 'E', department: 'Cloud Infrastructure', skills: ['Kubernetes', 'Cloud'] }),
    makeMember({ id: '6', full_name: 'F', department: 'QA Automation', role_title: 'QA Lead', skills: ['Playwright', 'Cypress'] }),
    makeMember({ id: '7', full_name: 'G', department: 'Cloud Infrastructure', skills: ['DevOps'] }),
  ];

  const depts = extractDynamicDepartments(members);
  assert.equal(depts.length, 6);
  assert.equal(depts.find((d) => d.label === 'Cloud Infrastructure')?.count, 2);
  assert.equal(depts.find((d) => d.label === 'QA Automation')?.count, 1);

  // Member F has no standard discipline keyword, so it falls back to its own actual department name
  assert.deepEqual(deriveSpecialistCategories(members[5]), ['QA Automation']);

  const categories = extractDynamicSpecialistCategories(members);
  assert.ok(categories.some((c) => c.label === 'Engineering & Development'));
  assert.ok(categories.some((c) => c.label === 'QA Automation'));
});

test('extractDynamicServiceCategories excludes unpublished services and deduplicates', () => {
  const services = [
    makeService({ id: '1', category_label: 'Web Development', is_published: true }),
    makeService({ id: '2', category_label: 'UI/UX Design', is_published: true }),
    makeService({ id: '3', category_label: 'Web Development', is_published: true }),
    makeService({ id: '4', category_label: 'Draft Secret Category', is_published: false }),
  ];

  assert.deepEqual(extractDynamicServiceCategories(services), [
    'All Categories',
    'Web Development',
    'UI/UX Design',
  ]);
});

test('filterSpecialists matches by name, verified skill, department, and discipline category', () => {
  const members: TeamMember[] = [
    makeMember({
      id: 'm1',
      full_name: 'Mr Madhu Sudhuon',
      department: 'Programming & SEO',
      role_title: 'Director',
      skills: ['TypeScript', 'Technical SEO', 'Supabase'],
    }),
    makeMember({
      id: 'm2',
      full_name: 'Mr Jibon Barman',
      department: '3D, Game & UI/UX Design',
      role_title: 'Director',
      skills: ['Blender', '3D Modeling', 'Figma'],
    }),
    makeMember({
      id: 'm3',
      full_name: 'Nadia Rahman',
      department: 'Cloud Infrastructure',
      role_title: 'Cloud Architect',
      skills: ['Terraform', 'AWS', 'Cloud'],
    }),
  ];

  // Search by skill
  assert.deepEqual(
    filterSpecialists(members, { query: 'blender' }).map((m) => m.id),
    ['m2']
  );

  // Search by name
  assert.deepEqual(
    filterSpecialists(members, { query: 'nadia' }).map((m) => m.id),
    ['m3']
  );

  // Filter by department
  assert.deepEqual(
    filterSpecialists(members, { department: 'Cloud Infrastructure' }).map((m) => m.id),
    ['m3']
  );

  // Combined category + query
  assert.deepEqual(
    filterSpecialists(members, {
      category: 'Engineering & Development',
      query: 'supabase',
    }).map((m) => m.id),
    ['m1']
  );

  // Non-matching combined filter returns empty array cleanly
  assert.deepEqual(
    filterSpecialists(members, {
      department: 'Programming & SEO',
      query: 'blender',
    }),
    []
  );
});

test('paginateSpecialists supports Load More for large teams (14 specialists)', () => {
  const fourteenMembers = Array.from({ length: 14 }, (_, idx) =>
    makeMember({ id: `sp-${idx + 1}`, full_name: `Specialist ${idx + 1}`, display_order: idx + 1 })
  );

  const page1 = paginateSpecialists(fourteenMembers, DEFAULT_SPECIALISTS_PAGE_SIZE);
  assert.equal(page1.items.length, 8);
  assert.equal(page1.totalCount, 14);
  assert.equal(page1.visibleCount, 8);
  assert.equal(page1.remainingCount, 6);
  assert.equal(page1.hasMore, true);

  const page2 = paginateSpecialists(fourteenMembers, DEFAULT_SPECIALISTS_PAGE_SIZE * 2);
  assert.equal(page2.items.length, 14);
  assert.equal(page2.remainingCount, 0);
  assert.equal(page2.hasMore, false);
});

test('getSpecialistRelevantProjects and getSpecialistVerifiedSocials omit empty or unpublished data', () => {
  const member = makeMember({
    id: 'team-99',
    full_name: 'Elena Costa',
    project_slugs: ['nexus-crm'],
    github_url: 'https://github.com/elenacosta',
    linkedin_url: '',
    social_links: {
      facebook: '  ',
      website: 'https://elenacosta.dev',
    },
  });

  const projects = [
    makeProject({ id: 'p1', slug: 'nexus-crm', is_published: true }),
    makeProject({ id: 'p2', slug: 'assigned-id', assigned_team_member_id: 'team-99', is_published: true }),
    makeProject({ id: 'p3', slug: 'assigned-name', assigned_member_name: 'Elena Costa', is_published: true }),
    makeProject({ id: 'p4', slug: 'unpublished-work', assigned_team_member_id: 'team-99', is_published: false }),
    makeProject({ id: 'p5', slug: 'other-work', assigned_team_member_id: 'other-id', is_published: true }),
  ];

  const linked = getSpecialistRelevantProjects(member, projects);
  assert.deepEqual(
    linked.map((p) => p.id),
    ['p1', 'p2', 'p3']
  );

  const socials = getSpecialistVerifiedSocials(member);
  assert.deepEqual(socials, [
    { key: 'github', label: 'GitHub', url: 'https://github.com/elenacosta' },
    { key: 'website', label: 'Website', url: 'https://elenacosta.dev' },
  ]);
});

test('resolvePublicTeamDisplay preserves 4 canonical directors AND unlimited newly added Admin specialists without baseline bleed-through', () => {
  const newlyAdded5th = makeMember({
    id: 'new-specialist-5',
    full_name: 'Amina Chowdhury',
    role_title: 'Senior Mobile Engineer',
    department: 'Mobile App Engineering',
    bio: 'Builds cross-platform iOS and Android applications.',
    skills: ['Flutter', 'Swift', 'Kotlin'],
    admin_role_key: 'super_admin', // Default value set by AdminTeamManager for new rows
    display_order: 5,
    is_published: true,
  });

  const newlyAdded6th = makeMember({
    id: 'new-specialist-6',
    full_name: 'Tariq Hasan',
    role_title: 'Data & Analytics Engineer',
    department: 'Data Engineering',
    bio: 'Designs SQL warehouses and BI dashboards.',
    skills: ['PostgreSQL', 'dbt', 'Python'],
    admin_role_key: 'super_admin',
    display_order: 6,
    is_published: true,
  });

  const { publishedMembers } = resolvePublicTeamDisplay([
    ...BASELINE_TEAM_MEMBERS,
    newlyAdded5th,
    newlyAdded6th,
  ]);

  assert.equal(publishedMembers.length, 6);

  // Verify original 4 directors remain intact
  assert.equal(publishedMembers[0].full_name, BASELINE_TEAM_MEMBERS[0].full_name);
  assert.equal(publishedMembers[3].full_name, BASELINE_TEAM_MEMBERS[3].full_name);

  // Verify 5th and 6th newly added specialists keep 100% of their own data without Madhu's baseline overwriting them
  const fifth = publishedMembers.find((m) => m.id === 'new-specialist-5');
  assert.ok(fifth);
  assert.equal(fifth.full_name, 'Amina Chowdhury');
  assert.equal(fifth.department, 'Mobile App Engineering');
  assert.deepEqual(fifth.skills, ['Flutter', 'Swift', 'Kotlin']);
  assert.equal(fifth.bio, 'Builds cross-platform iOS and Android applications.');

  const sixth = publishedMembers.find((m) => m.id === 'new-specialist-6');
  assert.ok(sixth);
  assert.equal(sixth.full_name, 'Tariq Hasan');
  assert.equal(sixth.department, 'Data Engineering');
  assert.deepEqual(sixth.skills, ['PostgreSQL', 'dbt', 'Python']);
});
