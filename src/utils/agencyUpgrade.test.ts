import test from 'node:test';
import assert from 'node:assert/strict';
import {
  REQUIRED_AGENCY_NAV_ORDER,
  BASELINE_TEAM_MEMBERS,
  BASELINE_ANIMATION_SETTINGS,
  BASELINE_CTA_BLOCKS,
  BASELINE_ABOUT_AGENCY_PILLARS,
  BASELINE_HOME_SECTIONS_CONFIG,
  SIMPLE_PORTAL_STATUS_LABELS,
  normalizeTeamMemberRow,
  resolveAgencyNavigation,
  resolvePublicTeamDisplay,
  resolveActiveCtaBlock,
  resolveHomeSectionsConfig,
  computeCardTiltAngles,
  getPageTransitionMotion,
  canAdminRoleAccessModule,
  normalizeStudioAdminRole,
  generateOrderCode,
  generateBookingCode,
  normalizeDisplayOrderStatus,
  normalizeSimplePortalStatus,
  CANONICAL_ORDER_STATUS_STEPS,
  BASELINE_ROBOT_SUPPORT_CONFIG,
} from './agencyUpgrade';
import { isSharedBackdropRoute } from './sharedBackdrop';
import { getHomeSectionIdForHref } from './navScrollSpy';

test('REQUIRED_AGENCY_NAV_ORDER contains all 6 primary agency links in exact agency order without Reviews in main nav', () => {
  assert.deepEqual(
    REQUIRED_AGENCY_NAV_ORDER.map((i) => i.label),
    [
      'Home',
      'About',
      'Projects',
      'Services',
      'Our Teams',
      'Contact',
    ]
  );
  assert.equal(REQUIRED_AGENCY_NAV_ORDER.length, 6);
});

test('resolveAgencyNavigation upgrades legacy Supabase nav to include About and Our Teams in canonical order', () => {
  const legacyNav = [
    { id: '1', label: 'Home', href: '/', location: 'both' as const, display_order: 1, is_published: true, is_external: false, created_at: '' },
    { id: '2', label: 'About', href: '/about', location: 'both' as const, display_order: 2, is_published: true, is_external: false, created_at: '' },
    { id: '3', label: 'Services', href: '/services', location: 'both' as const, display_order: 3, is_published: true, is_external: false, created_at: '' },
    { id: '4', label: 'Projects', href: '/projects', location: 'both' as const, display_order: 4, is_published: true, is_external: false, created_at: '' },
    { id: '5', label: 'Contact', href: '/contact', location: 'both' as const, display_order: 5, is_published: true, is_external: false, created_at: '' },
  ];

  const resolved = resolveAgencyNavigation(legacyNav);
  assert.equal(resolved.length, 6);
  assert.ok(resolved.some((i) => i.href === '/about' && i.label === 'About'));
  assert.ok(resolved.some((i) => i.href === '/team' && i.label === 'Our Teams'));
  assert.ok(!resolved.some((i) => i.href === '/reviews'));
});

test('normalizeTeamMemberRow maps Supabase team_members columns accurately including department and tools', () => {
  const row = {
    id: 'uuid-1',
    name: 'Madhu',
    specialist_slug: 'madhu',
    position: 'Department Head — Programming & SEO',
    department: 'Programming & SEO',
    biography: 'Architecting full-stack web applications and technical SEO.',
    profile_image: 'https://example.com/photo.png',
    skills: ['React', 'TypeScript', 'Supabase'],
    tools: ['VS Code', 'Vite', 'PostgreSQL'],
    project_slugs: ['nitrox-technologies', 'formulax-pro'],
    social_links: {
      github: 'https://github.com/jmmadhusudhuoncz',
      x: 'https://x.com/jmmadhusudhuonc',
    },
    display_order: 2,
    is_published: true,
  };

  const normalized = normalizeTeamMemberRow(row);
  assert.equal(normalized.full_name, 'Madhu');
  assert.equal(normalized.specialist_slug, 'madhu');
  assert.equal(normalized.role_title, 'Department Head — Programming & SEO');
  assert.equal(normalized.department, 'Programming & SEO');
  assert.equal(normalized.bio, 'Architecting full-stack web applications and technical SEO.');
  assert.equal(normalized.avatar_url, 'https://example.com/photo.png');
  assert.deepEqual(normalized.skills, ['React', 'TypeScript', 'Supabase']);
  assert.deepEqual(normalized.tools, ['VS Code', 'Vite', 'PostgreSQL']);
  assert.deepEqual(normalized.project_slugs, ['nitrox-technologies', 'formulax-pro']);
  assert.equal(normalized.github_url, 'https://github.com/jmmadhusudhuoncz');
});

test('resolvePublicTeamDisplay returns the 4 official NITROX department leads with exact full names and emails', () => {
  const initial = resolvePublicTeamDisplay([]);
  assert.equal(initial.publishedMembers.length, 4);
  assert.deepEqual(
    initial.publishedMembers.map((m) => m.full_name),
    [
      'Mr. Madhu Sudhuon Barman',
      'Mr. Jibon Barman',
      'Mr. Rocky Chondor Dash',
      'MD Bayazid Bostame',
    ]
  );
  assert.deepEqual(
    initial.publishedMembers.map((m) => m.email),
    [
      'jmmadhusudhuoncz@gmail.com',
      'jsjiboncb@gmail.com',
      'shishir.chondro909@gmail.com',
      'mdbayazidbostame@gmail.com',
    ]
  );
  assert.equal(initial.showPendingSecondSlot, false);

  const fromLegacySingle = resolvePublicTeamDisplay([
    {
      ...BASELINE_TEAM_MEMBERS[0],
      id: 'legacy-1',
      full_name: 'JM Madhu Sudhuon Burman',
      role_title: 'Founder / Developer',
      display_order: 1,
      is_published: true,
    },
  ]);
  assert.equal(fromLegacySingle.publishedMembers.length, 4);
  assert.deepEqual(
    fromLegacySingle.publishedMembers.map((m) => m.full_name),
    [
      'Mr. Madhu Sudhuon Barman',
      'Mr. Jibon Barman',
      'Mr. Rocky Chondor Dash',
      'MD Bayazid Bostame',
    ]
  );

  // Live Supabase rows that inherited Migration 021 column default 'Programming & SEO'
  const staleDeptRows = BASELINE_TEAM_MEMBERS.map((m) => ({
    ...m,
    id: `00000000-0000-0000-0000-00000000000${m.display_order}`,
    department: 'Programming & SEO',
  }));
  const repairedDepts = resolvePublicTeamDisplay(staleDeptRows);
  assert.deepEqual(
    repairedDepts.publishedMembers.map((m) => m.department),
    [
      'Programming & SEO',
      '3D, Game Development & UI/UX Design',
      'Marketing & Graphic Design',
      'Project Management & Cybersecurity',
    ]
  );
});

test('Four-role Admin RBAC enforces strict module permissions across super_admin, creative_admin, marketing_admin, and project_admin (Migration 018)', () => {
  assert.equal(normalizeStudioAdminRole('super_admin'), 'super_admin');
  assert.equal(normalizeStudioAdminRole('creative_admin'), 'creative_admin');
  assert.equal(normalizeStudioAdminRole('marketing_admin'), 'marketing_admin');
  assert.equal(normalizeStudioAdminRole('project_admin'), 'project_admin');

  // Main Super Admin has full access to all global & governance modules
  assert.equal(canAdminRoleAccessModule('super_admin', 'overview'), true);
  assert.equal(canAdminRoleAccessModule('super_admin', 'home_manager'), true);
  assert.equal(canAdminRoleAccessModule('super_admin', 'team_manager'), true);
  assert.equal(canAdminRoleAccessModule('super_admin', 'projects_manager'), true);
  assert.equal(canAdminRoleAccessModule('super_admin', 'services_manager'), true);
  assert.equal(canAdminRoleAccessModule('super_admin', 'dept_media_manager'), true);
  assert.equal(canAdminRoleAccessModule('super_admin', 'admin_accounts'), true);
  assert.equal(canAdminRoleAccessModule('super_admin', 'admin_permissions'), true);
  assert.equal(canAdminRoleAccessModule('super_admin', 'database_storage'), true);
  assert.equal(canAdminRoleAccessModule('super_admin', 'security_audit'), true);

  // Creative Admin (Jibon): Projects, Services, Authorized Media, Assigned Orders/Messages/Deliverables/Tasks — NO Super Admin global modules
  assert.equal(canAdminRoleAccessModule('creative_admin', 'dept_dashboard'), true);
  assert.equal(canAdminRoleAccessModule('creative_admin', 'projects_manager'), true);
  assert.equal(canAdminRoleAccessModule('creative_admin', 'services_manager'), true);
  assert.equal(canAdminRoleAccessModule('creative_admin', 'dept_media_manager'), true);
  assert.equal(canAdminRoleAccessModule('creative_admin', 'dept_assigned_projects'), true);
  assert.equal(canAdminRoleAccessModule('creative_admin', 'dept_assigned_orders'), true);
  assert.equal(canAdminRoleAccessModule('creative_admin', 'dept_client_messages'), true);
  assert.equal(canAdminRoleAccessModule('creative_admin', 'dept_assigned_deliverables'), true);
  assert.equal(canAdminRoleAccessModule('creative_admin', 'dept_task_status'), true);
  assert.equal(canAdminRoleAccessModule('creative_admin', 'dept_profile'), true);
  assert.equal(canAdminRoleAccessModule('creative_admin', 'home_manager'), false);
  assert.equal(canAdminRoleAccessModule('creative_admin', 'website_content'), false);
  assert.equal(canAdminRoleAccessModule('creative_admin', 'team_manager'), false);
  assert.equal(canAdminRoleAccessModule('creative_admin', 'site_settings'), false);
  assert.equal(canAdminRoleAccessModule('creative_admin', 'admin_accounts'), false);
  assert.equal(canAdminRoleAccessModule('creative_admin', 'admin_permissions'), false);
  assert.equal(canAdminRoleAccessModule('creative_admin', 'database_storage'), false);
  assert.equal(canAdminRoleAccessModule('creative_admin', 'security_audit'), false);

  // Marketing Admin (Rocky): Projects, Services, Authorized Media, Marketing Tasks, Assigned Orders/Messages/Deliverables — NO Super Admin global modules
  assert.equal(canAdminRoleAccessModule('marketing_admin', 'dept_dashboard'), true);
  assert.equal(canAdminRoleAccessModule('marketing_admin', 'projects_manager'), true);
  assert.equal(canAdminRoleAccessModule('marketing_admin', 'services_manager'), true);
  assert.equal(canAdminRoleAccessModule('marketing_admin', 'dept_media_manager'), true);
  assert.equal(canAdminRoleAccessModule('marketing_admin', 'dept_marketing_tasks'), true);
  assert.equal(canAdminRoleAccessModule('marketing_admin', 'dept_assigned_orders'), true);
  assert.equal(canAdminRoleAccessModule('marketing_admin', 'dept_client_messages'), true);
  assert.equal(canAdminRoleAccessModule('marketing_admin', 'dept_assigned_deliverables'), true);
  assert.equal(canAdminRoleAccessModule('marketing_admin', 'dept_task_status'), true);
  assert.equal(canAdminRoleAccessModule('marketing_admin', 'dept_profile'), true);
  assert.equal(canAdminRoleAccessModule('marketing_admin', 'home_manager'), false);
  assert.equal(canAdminRoleAccessModule('marketing_admin', 'website_content'), false);
  assert.equal(canAdminRoleAccessModule('marketing_admin', 'team_manager'), false);
  assert.equal(canAdminRoleAccessModule('marketing_admin', 'seo_legal'), false);
  assert.equal(canAdminRoleAccessModule('marketing_admin', 'dept_security_tasks'), false);

  // Project Management & Cybersecurity Admin (Bayazid): Projects, Services, Authorized Media, Assigned Projects/Orders/Messages/Security/Deliverables — NO Super Admin global modules
  assert.equal(canAdminRoleAccessModule('project_admin', 'dept_dashboard'), true);
  assert.equal(canAdminRoleAccessModule('project_admin', 'projects_manager'), true);
  assert.equal(canAdminRoleAccessModule('project_admin', 'services_manager'), true);
  assert.equal(canAdminRoleAccessModule('project_admin', 'dept_media_manager'), true);
  assert.equal(canAdminRoleAccessModule('project_admin', 'dept_assigned_projects'), true);
  assert.equal(canAdminRoleAccessModule('project_admin', 'dept_assigned_orders'), true);
  assert.equal(canAdminRoleAccessModule('project_admin', 'dept_client_messages'), true);
  assert.equal(canAdminRoleAccessModule('project_admin', 'dept_security_tasks'), true);
  assert.equal(canAdminRoleAccessModule('project_admin', 'dept_assigned_deliverables'), true);
  assert.equal(canAdminRoleAccessModule('project_admin', 'dept_task_status'), true);
  assert.equal(canAdminRoleAccessModule('project_admin', 'dept_profile'), true);
  assert.equal(canAdminRoleAccessModule('project_admin', 'orders_manager'), false);
  assert.equal(canAdminRoleAccessModule('project_admin', 'team_manager'), false);
  assert.equal(canAdminRoleAccessModule('project_admin', 'contact_inquiries'), false);
  assert.equal(canAdminRoleAccessModule('project_admin', 'activity_logs'), false);
});

test('generateOrderCode and generateBookingCode produce deterministic tracking codes and 8 canonical order statuses', () => {
  const sampleDate = new Date('2026-05-15T00:00:00Z');
  const code = generateOrderCode(sampleDate, 0.425);
  assert.match(code, /^NTX-2026-\d{4}$/);

  const bookingCode = generateBookingCode(sampleDate, 0.712);
  assert.match(bookingCode, /^NTX-BK-2026-\d{4}$/);

  assert.equal(CANONICAL_ORDER_STATUS_STEPS.length, 8);
  assert.equal(normalizeDisplayOrderStatus('submitted'), 'Pending');
  assert.equal(normalizeDisplayOrderStatus('reviewing'), 'Reviewed');
  assert.equal(normalizeDisplayOrderStatus('quotation_sent'), 'Quoted');
  assert.equal(normalizeDisplayOrderStatus('accepted'), 'Accepted');
  assert.equal(normalizeDisplayOrderStatus('in_progress'), 'In Progress');
  assert.equal(normalizeDisplayOrderStatus('completed'), 'Completed');
  assert.equal(normalizeDisplayOrderStatus('rejected'), 'Rejected');
  assert.equal(normalizeDisplayOrderStatus('cancelled'), 'Cancelled');

  assert.equal(BASELINE_ROBOT_SUPPORT_CONFIG.mascot_video_url, '');
});

test('BASELINE_HOME_SECTIONS_CONFIG defines the exact 7 Homepage sections and resolveHomeSectionsConfig respects custom order, aliases, and visibility', () => {
  assert.equal(BASELINE_HOME_SECTIONS_CONFIG.length, 7);
  assert.deepEqual(
    BASELINE_HOME_SECTIONS_CONFIG.map((s) => s.id),
    [
      'hero',
      'about_agency',
      'featured_projects',
      'our_services',
      'teams',
      'contact_section',
      'footer',
    ]
  );

  const reordered = resolveHomeSectionsConfig([
    { ...BASELINE_HOME_SECTIONS_CONFIG[3], id: 'services_overview', order: 1, title: 'Custom Services Title' },
    { ...BASELINE_HOME_SECTIONS_CONFIG[0], order: 2 },
    { ...BASELINE_HOME_SECTIONS_CONFIG[4], is_published: false },
  ]);
  assert.equal(reordered.length, 7);
  assert.equal(reordered[0].id, 'our_services');
  assert.equal(reordered[0].title, 'Custom Services Title');
  assert.equal(reordered.find((s) => s.id === 'teams')?.is_published, false);
});

test('normalizeSimplePortalStatus maps order states into the 6 friendly Client Portal labels', () => {
  assert.equal(SIMPLE_PORTAL_STATUS_LABELS.length, 6);
  assert.equal(normalizeSimplePortalStatus('submitted'), 'Pending');
  assert.equal(normalizeSimplePortalStatus('accepted'), 'Confirmed');
  assert.equal(normalizeSimplePortalStatus('in_progress'), 'In Progress');
  assert.equal(normalizeSimplePortalStatus('quotation_sent'), 'Review');
  assert.equal(normalizeSimplePortalStatus('completed'), 'Completed');
  assert.equal(normalizeSimplePortalStatus('cancelled'), 'Cancelled');
});

test('BASELINE_ABOUT_AGENCY_PILLARS includes all 6 required About Agency business sections', () => {
  assert.ok(BASELINE_ABOUT_AGENCY_PILLARS.agency_introduction.includes('NITROX Technology'));
  assert.ok(BASELINE_ABOUT_AGENCY_PILLARS.mission_statement.length > 20);
  assert.ok(BASELINE_ABOUT_AGENCY_PILLARS.vision_statement.length > 20);
  assert.ok(BASELINE_ABOUT_AGENCY_PILLARS.business_goals.length >= 4);
  assert.ok(BASELINE_ABOUT_AGENCY_PILLARS.what_we_do.length >= 4);
  assert.ok(BASELINE_ABOUT_AGENCY_PILLARS.why_choose_us.length >= 4);
  assert.ok(BASELINE_ABOUT_AGENCY_PILLARS.working_process_summary.includes('01 Discover'));
});

test('sharedBackdrop and navScrollSpy recognize agency routes (/solutions, /reviews, /order, /portal, /team)', () => {
  assert.equal(isSharedBackdropRoute('/team'), true);
  assert.equal(isSharedBackdropRoute('/solutions'), true);
  assert.equal(isSharedBackdropRoute('/order'), true);
  assert.equal(isSharedBackdropRoute('/portal'), true);
  assert.equal(isSharedBackdropRoute('/'), false);
  assert.equal(getHomeSectionIdForHref('/team'), 'section-team');
  assert.equal(getHomeSectionIdForHref('/solutions'), 'section-solutions');
  assert.equal(getHomeSectionIdForHref('/reviews'), 'section-testimonials');
});

test('computeCardTiltAngles clamps angles safely within bounds', () => {
  const center = computeCardTiltAngles(0, 0, 5);
  assert.deepEqual(center, { rotateX: 0, rotateY: 0 });

  const extreme = computeCardTiltAngles(2, -2, 4.5);
  assert.equal(extreme.rotateY, 4.5);
  assert.equal(extreme.rotateX, 4.5);
});

test('getPageTransitionMotion respects reducedMotion and disabled settings', () => {
  const reduced = getPageTransitionMotion(BASELINE_ANIMATION_SETTINGS, true);
  assert.equal(reduced.duration, 0);
  assert.equal(reduced.initial.opacity, 1);

  const disabled = getPageTransitionMotion(
    { ...BASELINE_ANIMATION_SETTINGS, page_transitions_enabled: false },
    false
  );
  assert.equal(disabled.duration, 0);

  const active = getPageTransitionMotion(BASELINE_ANIMATION_SETTINGS, false);
  assert.ok(active.duration > 0);
  assert.equal(active.initial.opacity, 0);
  assert.equal(active.animate.opacity, 1);
});

test('resolveActiveCtaBlock returns published home CTA block and hides unpublished blocks', () => {
  const active = resolveActiveCtaBlock(BASELINE_CTA_BLOCKS, 'home');
  assert.ok(active);
  assert.equal(active.headline, "Let's Build Together");

  const nonePublished = resolveActiveCtaBlock(
    BASELINE_CTA_BLOCKS.map((b) => ({ ...b, is_published: false })),
    'home'
  );
  assert.equal(nonePublished, null);
});
