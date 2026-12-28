import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  DEFAULT_MEMBER_SECTION_VISIBILITY,
  SUPPORTED_SOCIAL_PLATFORMS,
  findMemberProfileResolution,
  isMemberSlugAvailable,
  normalizeMemberSlug,
  packMemberExtendedProfileForStorage,
  resolveMemberCanonicalSlug,
  resolveMemberCredentialsByKind,
  resolveMemberExperiences,
  resolveMemberProjectsForDisplay,
  resolveMemberSkillsForDisplay,
  resolveMemberSocialLinksForDisplay,
  unpackMemberExtendedProfile,
} from './memberProfile';
import { normalizeRowFromLiveDb } from './schemaAdapter';
import {
  buildHreflangAlternates,
  buildUnifiedStructuredDataGraph,
  resolveRouteSeoMeta,
} from './seoHelpers';
import { DEFAULT_SITE_SETTINGS } from '../lib/cmsService';
import { CORE_LANGUAGES } from '../i18n/languages';
import { BASELINE_TEAM_MEMBERS } from './agencyUpgrade';
import type { Project, TeamMember } from '../types/database';

function makeMember(overrides: Partial<TeamMember> = {}): TeamMember {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    full_name: 'Mr. Madhu Sudhuon Barman',
    role_title: 'Director of Full-Stack Programming & Technical SEO',
    department: 'Programming & SEO',
    bio: 'Leads full-stack engineering.',
    avatar_url: '/assets/madhu.png',
    skills: ['React', 'TypeScript', 'Technical SEO'],
    tools: ['VS Code', 'Supabase'],
    display_order: 1,
    is_published: true,
    created_at: '2026-01-01T00:00:00Z',
    specialist_slug: 'madhu',
    authorized_email: 'private-admin@gmail.com',
    github_url: null,
    linkedin_url: null,
    ...overrides,
  };
}

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: 'proj-1',
    name: 'NITROX Agency Platform',
    slug: 'nitrox-agency-platform',
    tagline: 'Enterprise web platform',
    summary: 'Custom agency software architecture.',
    description: null,
    problem_statement: null,
    solution_architecture: 'React + Supabase',
    key_outcomes: [],
    client_region: 'Global',
    release_year: '2026',
    category_id: null,
    category_name: 'Web Platforms',
    cover_image: '/assets/proj.png',
    video_url: 'https://cdn.example.com/demo.mp4',
    live_url: 'https://nitrox.example.com',
    demo_url: 'https://nitrox.example.com',
    github_url: 'https://github.com/nitrox/platform',
    download_url: null,
    attachments: [],
    tech_stack: ['React', 'TypeScript', 'PostgreSQL'],
    status: 'completed',
    display_order: 1,
    is_featured: true,
    is_published: true,
    is_hidden: false,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

test('slug normalization, canonical resolution, and uniqueness enforcement', () => {
  assert.equal(normalizeMemberSlug('  Mr. Madhu   Barman!! '), 'mr-madhu-barman');
  assert.equal(
    resolveMemberCanonicalSlug(makeMember({ specialist_slug: undefined })),
    'madhu'
  );
  assert.equal(
    resolveMemberCanonicalSlug(
      makeMember({ specialist_slug: 'custom-lead', full_name: 'Custom Lead' })
    ),
    'custom-lead'
  );

  const roster = [
    makeMember({ id: 'id-1', specialist_slug: 'madhu' }),
    makeMember({ id: 'id-2', specialist_slug: 'jibon', full_name: 'Mr. Jibon Barman' }),
  ];
  assert.equal(isMemberSlugAvailable(roster, 'madhu'), false);
  assert.equal(isMemberSlugAvailable(roster, 'madhu', 'id-1'), true);
  assert.equal(isMemberSlugAvailable(roster, 'bayazid', 'id-1'), true);
});

test('strict unpublished gating blocks draft profiles unless Admin preview bypass is enabled', () => {
  const draftMember = makeMember({
    id: '22222222-2222-4222-8222-222222222222',
    full_name: 'Mr. Jibon Barman',
    specialist_slug: 'jibon',
    is_published: false,
  });
  const pubMember = makeMember({
    id: '11111111-1111-4111-8111-111111111111',
    specialist_slug: 'madhu',
    is_published: true,
  });

  const publicLookup = findMemberProfileResolution([pubMember, draftMember], 'jibon');
  assert.equal(publicLookup.status, 'unpublished');
  assert.equal(publicLookup.member, null);

  const missingLookup = findMemberProfileResolution([pubMember, draftMember], 'unknown-user');
  assert.equal(missingLookup.status, 'not_found');
  assert.equal(missingLookup.member, null);

  const adminPreview = findMemberProfileResolution([pubMember, draftMember], 'jibon', {
    includeUnpublished: true,
  });
  assert.equal(adminPreview.status, 'found');
  assert.equal(adminPreview.member?.id, draftMember.id);
});

test('skills resolution honors structured items, optional status tags, visibility, and zero percentage scores', () => {
  const member = makeMember({
    skill_items: [
      {
        id: 'sk-2',
        skill_name: 'Next.js Architecture',
        skill_category: 'Frontend',
        skill_description: 'SSR and route splitting',
        skill_status: 'Experienced',
        display_order: 2,
        is_visible: true,
      },
      {
        id: 'sk-1',
        skill_name: 'PostgreSQL RLS',
        skill_category: 'Backend',
        skill_status: 'Building Projects',
        display_order: 1,
        is_visible: true,
      },
      {
        id: 'sk-hidden',
        skill_name: 'Internal Ops',
        skill_category: 'Internal',
        skill_status: 'Learning',
        display_order: 3,
        is_visible: false,
      },
    ],
  });

  const resolved = resolveMemberSkillsForDisplay(member);
  assert.equal(resolved.length, 2);
  assert.equal(resolved[0].skill_name, 'PostgreSQL RLS');
  assert.equal(resolved[0].skill_status, 'Building Projects');
  assert.equal(resolved[1].skill_name, 'Next.js Architecture');
  assert.equal('percentage' in resolved[0], false);

  // Fallback to legacy string array without fabricating any status
  const legacyOnly = resolveMemberSkillsForDisplay(makeMember({ skill_items: [] }));
  assert.equal(legacyOnly.length, 3);
  assert.equal(legacyOnly[0].skill_status, null);
});

test('project resolution filters unpublished/hidden projects, merges associations, and sanitizes links', () => {
  const member = makeMember({
    project_slugs: ['legacy-assigned-project', 'hidden-draft-project'],
    project_associations: [
      {
        id: 'assoc-1',
        project_slug: 'nitrox-agency-platform',
        member_role: 'Lead Architect',
        contribution: 'Built Supabase schema & SEO router.',
        technologies: ['React', 'Supabase'],
        display_order: 1,
        is_visible: true,
      },
    ],
  });

  const projects: Project[] = [
    makeProject({
      id: 'p-1',
      slug: 'nitrox-agency-platform',
      demo_url: 'javascript:alert(1)',
    }),
    makeProject({
      id: 'p-2',
      name: 'Legacy Assigned Project',
      slug: 'legacy-assigned-project',
    }),
    makeProject({
      id: 'p-3',
      name: 'Hidden Draft Project',
      slug: 'hidden-draft-project',
      is_published: false,
    }),
  ];

  const resolved = resolveMemberProjectsForDisplay(member, projects);
  assert.equal(resolved.length, 2);
  assert.equal(resolved[0].slug, 'nitrox-agency-platform');
  assert.equal(resolved[0].memberRole, 'Lead Architect');
  assert.equal(resolved[0].demoUrl, null); // javascript: URL rejected safely
  assert.equal(resolved[1].slug, 'legacy-assigned-project');
});

test('experiences, credentials, and social link privacy & URL sanitization', () => {
  assert.equal(SUPPORTED_SOCIAL_PLATFORMS.length, 10);

  const member = makeMember({
    show_public_email: false,
    authorized_email: 'supersecret@gmail.com',
    experiences: [
      {
        id: 'e-1',
        role_title: 'Director',
        organization: 'NITROX Technology',
        period_label: '2024 – Present',
        is_current: true,
        display_order: 1,
        is_visible: true,
      },
      {
        id: 'e-2',
        role_title: 'Hidden Role',
        organization: 'Old Org',
        display_order: 2,
        is_visible: false,
      },
    ],
    education_entries: [
      {
        id: 'c-1',
        entry_type: 'certification',
        title: 'PostgreSQL Security',
        institution: 'Postgres Academy',
        credential_url: 'javascript:alert(2)',
        display_order: 1,
        is_visible: true,
      },
      {
        id: 'c-2',
        entry_type: 'education',
        title: 'B.Sc. in Computer Science',
        institution: 'National University',
        credential_url: 'https://university.example.com/verify/123',
        display_order: 1,
        is_visible: true,
      },
    ],
    social_link_items: [
      {
        id: 's-1',
        platform: 'github',
        url: 'https://github.com/madhu',
        is_public: true,
        display_order: 1,
      },
      {
        id: 's-2',
        platform: 'email',
        url: 'mailto:supersecret@gmail.com',
        is_public: true,
        display_order: 2,
      },
      {
        id: 's-3',
        platform: 'behance',
        url: 'https://behance.net/private',
        is_public: false,
        display_order: 3,
      },
      {
        id: 's-4',
        platform: 'portfolio',
        url: 'javascript:alert(3)',
        is_public: true,
        display_order: 4,
      },
    ],
  });

  const exps = resolveMemberExperiences(member);
  assert.equal(exps.length, 1);

  const certs = resolveMemberCredentialsByKind(member, 'certification');
  assert.equal(certs.length, 1);
  assert.equal(certs[0].credential_url, null);

  const edu = resolveMemberCredentialsByKind(member, 'education');
  assert.equal(edu.length, 1);
  assert.equal(edu[0].credential_url, 'https://university.example.com/verify/123');

  const socials = resolveMemberSocialLinksForDisplay(member);
  assert.deepEqual(
    socials.map((s) => s.platform),
    ['github']
  );

  // Enabling show_public_email allows an explicitly added public email item
  const withEmail = resolveMemberSocialLinksForDisplay({
    ...member,
    show_public_email: true,
  });
  assert.deepEqual(
    withEmail.map((s) => s.platform),
    ['github', 'email']
  );
});

test('pack/unpack & live DB normalization round-trips extended profile fields cleanly', () => {
  const packed = packMemberExtendedProfileForStorage({
    specialist_slug: 'madhu',
    short_intro: 'Building resilient systems',
    member_status: 'Available for Collaboration',
    professional_focus: ['Full-Stack TypeScript', 'Technical SEO'],
    section_visibility: { ...DEFAULT_MEMBER_SECTION_VISIBILITY, training: false },
    show_public_email: false,
  });

  const rawLiveRow = {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Mr. Madhu Sudhuon Barman',
    position: 'Director of Full-Stack Programming & Technical SEO',
    department: 'Programming & SEO',
    biography: 'Leads full-stack engineering.',
    social_links: {
      github: 'https://github.com/madhu',
      _profile: packed,
    },
    is_published: true,
  };

  const normalized = normalizeRowFromLiveDb('team_members', rawLiveRow);
  const unpacked = unpackMemberExtendedProfile(normalized);

  assert.equal(unpacked.short_intro, 'Building resilient systems');
  assert.equal(unpacked.member_status, 'Available for Collaboration');
  assert.equal(unpacked.section_visibility?.training, false);
  assert.deepEqual(unpacked.professional_focus, [
    'Full-Stack TypeScript',
    'Technical SEO',
  ]);
});

test('SEO metadata gates unpublished /team/:slug routes and builds Person JSON-LD for published profiles', () => {
  const team = BASELINE_TEAM_MEMBERS.map((m, idx) =>
    idx === 1 ? { ...m, is_published: false } : { ...m, is_published: true }
  );

  const unpublishedSeo = resolveRouteSeoMeta({
    currentPath: `/team/${resolveMemberCanonicalSlug(team[1])}`,
    settings: DEFAULT_SITE_SETTINGS,
    services: [],
    projects: [],
    teamMembers: team,
  });

  assert.equal(unpublishedSeo.isProtectedRoute, true);
  assert.equal(unpublishedSeo.matchedTeamMember, undefined);
  assert.equal(
    buildHreflangAlternates({
      origin: 'https://nitrox.tech',
      canonicalPath: unpublishedSeo.canonicalPath,
      languages: [],
      isProtectedRoute: unpublishedSeo.isProtectedRoute,
    }).length,
    0
  );

  const publishedSeo = resolveRouteSeoMeta({
    currentPath: `/team/${resolveMemberCanonicalSlug(team[0])}`,
    settings: DEFAULT_SITE_SETTINGS,
    services: [],
    projects: [],
    teamMembers: team,
  });

  assert.equal(publishedSeo.isProtectedRoute, false);
  assert.equal(publishedSeo.matchedTeamMember?.id, team[0].id);

  const graph = buildUnifiedStructuredDataGraph({
    origin: 'https://nitrox.tech',
    seo: publishedSeo,
    settings: DEFAULT_SITE_SETTINGS,
    languages: CORE_LANGUAGES,
  }) as { '@graph': Array<Record<string, unknown>> };

  const personNode = graph['@graph'].find((n) => n['@type'] === 'Person');
  assert.ok(personNode, 'Expected Schema.org Person node for published profile');
  assert.equal(personNode?.name, team[0].full_name);
});

test('migration 030 defines all relational profile tables, cascade FKs, admin RLS, and public RPC', () => {
  const sqlPath = path.resolve(
    process.cwd(),
    'supabase/migrations/030_individual_team_member_profiles.sql'
  );
  const sql = fs.readFileSync(sqlPath, 'utf8');

  for (const tableName of [
    'team_member_skills',
    'team_member_projects',
    'team_member_experiences',
    'team_member_education',
    'team_member_social_links',
  ]) {
    assert.ok(sql.includes(tableName), `Missing table ${tableName} in migration 030`);
  }

  const sqlLower = sql.toLowerCase();
  assert.ok(sqlLower.includes('on delete cascade'), 'Expected cascade foreign key cleanup');
  assert.ok(sqlLower.includes('public.is_super_admin()'), 'Expected Admin RLS policies');
  assert.ok(
    sqlLower.includes('get_published_team_member_profile'),
    'Expected public-safe RPC get_published_team_member_profile'
  );
});
