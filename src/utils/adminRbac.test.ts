import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CANONICAL_FOUR_ADMINS,
  findCanonicalAdminByEmail,
  getDefaultModuleForRole,
  normalizeOrderStatusPair,
  resolveCanonicalRoleKey,
  resolveVerifiedAdminRoleFromSources,
} from './adminRbac';
import {
  STUDIO_ROLE_DEFINITIONS,
  SUPER_ADMIN_EXCLUSIVE_MODULES,
  canAdminRoleAccessModule,
  evaluateAdminRouteGuard,
  getRequiredServerRolesForModule,
  isAuthorizedDepartmentMediaPath,
  isRecordAssignedToDepartmentRole,
  isSelfRoleEscalationAttempt,
} from './agencyUpgrade';

describe('4-Admin RBAC Resolution Engine (Phase 4 & Phase 7 Backend Audit)', () => {
  it('defines the exact 4 official NITROX Admin accounts and role mappings', () => {
    assert.equal(CANONICAL_FOUR_ADMINS.length, 4);

    const madhu = findCanonicalAdminByEmail('jmmadhusudhuoncz@gmail.com');
    assert.ok(madhu);
    assert.equal(madhu.role, 'super_admin');

    const jibon = findCanonicalAdminByEmail('JSJIBONCB@GMAIL.COM');
    assert.ok(jibon);
    assert.equal(jibon.role, 'creative_admin');

    const rocky = findCanonicalAdminByEmail('shishir.chondro909@gmail.com');
    assert.ok(rocky);
    assert.equal(rocky.role, 'marketing_admin');

    const bayazid = findCanonicalAdminByEmail('mdbayazidbostame@gmail.com');
    assert.ok(bayazid);
    assert.equal(bayazid.role, 'project_admin');
  });

  it('authorizes via RPC claim_or_verify_agency_admin_role when available', () => {
    const res = resolveVerifiedAdminRoleFromSources({
      authenticatedUserId: '11111111-1111-1111-1111-111111111111',
      authenticatedEmail: 'jmmadhusudhuoncz@gmail.com',
      rpcClaimedRole: 'super_admin',
    });
    assert.equal(res.authorized, true);
    assert.equal(res.role, 'super_admin');
    assert.equal(res.matchedSource, 'rpc_claim');
    assert.equal(res.shouldBindUserId, false);
  });

  it('authorizes via UUID-bound public.agency_admin_roles', () => {
    const res = resolveVerifiedAdminRoleFromSources({
      authenticatedUserId: '22222222-2222-2222-2222-222222222222',
      authenticatedEmail: 'jsjiboncb@gmail.com',
      agencyRoleByUserId: {
        role: 'creative_admin',
        is_active: true,
        email: 'jsjiboncb@gmail.com',
      },
    });
    assert.equal(res.authorized, true);
    assert.equal(res.role, 'creative_admin');
    assert.equal(res.matchedSource, 'agency_admin_roles_uid');
    assert.equal(res.shouldBindUserId, false);
  });

  it('handles legacy public.user_roles rows without an is_active column (fixes 42703 column error)', () => {
    const res = resolveVerifiedAdminRoleFromSources({
      authenticatedUserId: '33333333-3333-3333-3333-333333333333',
      authenticatedEmail: 'shishir.chondro909@gmail.com',
      userRoleRow: {
        role: 'marketing_graphics_admin',
      },
    });
    assert.equal(res.authorized, true);
    assert.equal(res.role, 'marketing_admin');
    assert.equal(res.matchedSource, 'user_roles_uid');
    assert.equal(res.shouldBindUserId, true);
  });

  it('prevents false lockout when DB tables are unseeded post-signup by verifying authenticated JWT email against the 4 official admins and flagging UUID binding', () => {
    for (const admin of CANONICAL_FOUR_ADMINS) {
      const res = resolveVerifiedAdminRoleFromSources({
        authenticatedUserId: '44444444-4444-4444-4444-444444444444',
        authenticatedEmail: admin.email,
      });
      assert.equal(res.authorized, true, `Expected ${admin.email} to be authorized`);
      assert.equal(res.role, admin.role);
      assert.equal(res.matchedSource, 'canonical_verified_jwt_email');
      assert.equal(res.shouldBindUserId, true);
    }
  });

  it('rejects unauthorized emails and prevents self-registration as admin', () => {
    const res = resolveVerifiedAdminRoleFromSources({
      authenticatedUserId: '99999999-9999-9999-9999-999999999999',
      authenticatedEmail: 'intruder@example.com',
    });
    assert.equal(res.authorized, false);
    assert.equal(res.role, null);
    assert.equal(res.matchedSource, 'none');
    assert.ok(res.denialReason?.includes('Access denied'));
  });

  it('rejects unauthenticated requests missing a valid user UUID even if an admin email is passed', () => {
    const res = resolveVerifiedAdminRoleFromSources({
      authenticatedUserId: '',
      authenticatedEmail: 'jmmadhusudhuoncz@gmail.com',
    });
    assert.equal(res.authorized, false);
    assert.equal(res.role, null);
  });

  it('rejects explicitly deactivated admin rows (is_active = false)', () => {
    const res = resolveVerifiedAdminRoleFromSources({
      authenticatedUserId: '22222222-2222-2222-2222-222222222222',
      authenticatedEmail: 'jsjiboncb@gmail.com',
      agencyRoleByUserId: {
        role: 'creative_admin',
        is_active: false,
      },
    });
    assert.equal(res.authorized, false);
    assert.equal(res.role, null);
  });

  it('normalizes legacy and canonical role keys accurately without escalating unknown roles', () => {
    assert.equal(resolveCanonicalRoleKey('super_admin'), 'super_admin');
    assert.equal(resolveCanonicalRoleKey('programming_seo_admin'), 'super_admin');
    assert.equal(resolveCanonicalRoleKey('creative_admin'), 'creative_admin');
    assert.equal(resolveCanonicalRoleKey('marketing_graphics_admin'), 'marketing_admin');
    assert.equal(resolveCanonicalRoleKey('pm_security_admin'), 'project_admin');
    assert.equal(resolveCanonicalRoleKey('client'), null);
    assert.equal(resolveCanonicalRoleKey('random_hacker'), null);
  });
});

describe('Final Strict RBAC Architecture — Module Isolation, Direct URL Guard, Scoping & Anti-Escalation', () => {
  const superAdminExclusive19Modules = [
    'overview',
    'home_manager',
    'website_content',
    'team_manager',
    'orders_manager',
    'client_management',
    'contact_inquiries',
    'demo_media_library',
    'skills_manager',
    'deliverables_manager',
    'notifications_manager',
    'activity_logs',
    'careers_manager',
    'admin_accounts',
    'admin_permissions',
    'site_settings',
    'seo_legal',
    'database_storage',
    'security_audit',
  ];

  const allFourAdminSharedModules = [
    'projects_manager',
    'services_manager',
    'dept_media_manager',
  ];

  it('Test 1: Main Super Admin (Madhu) retains full access to all 19 exclusive governance modules plus shared Projects/Services/Media', () => {
    assert.equal(getDefaultModuleForRole('super_admin'), 'overview');
    for (const mod of superAdminExclusive19Modules) {
      assert.equal(
        canAdminRoleAccessModule('super_admin', mod),
        true,
        `Super Admin must access ${mod}`
      );
      assert.deepEqual(
        getRequiredServerRolesForModule(mod),
        ['super_admin'],
        `Module ${mod} must remain super_admin exclusive on server`
      );
    }
    for (const mod of allFourAdminSharedModules) {
      assert.equal(canAdminRoleAccessModule('super_admin', mod), true);
      assert.deepEqual(getRequiredServerRolesForModule(mod), [
        'super_admin',
        'creative_admin',
        'marketing_admin',
        'project_admin',
      ]);
    }
  });

  it('Test 2: All 3 Department Admins have Projects, Services, Authorized Media, Orders, Messaging & Deliverables while DENIED all 19 Super Admin exclusive modules', () => {
    assert.equal(getDefaultModuleForRole('creative_admin'), 'dept_dashboard');
    assert.equal(getDefaultModuleForRole('marketing_admin'), 'dept_dashboard');
    assert.equal(getDefaultModuleForRole('project_admin'), 'dept_dashboard');

    assert.equal(STUDIO_ROLE_DEFINITIONS.creative_admin.allowedModules.length, 10);
    assert.equal(STUDIO_ROLE_DEFINITIONS.marketing_admin.allowedModules.length, 10);
    assert.equal(STUDIO_ROLE_DEFINITIONS.project_admin.allowedModules.length, 11);

    assert.ok(
      SUPER_ADMIN_EXCLUSIVE_MODULES.includes('campaigns_manager'),
      'campaigns_manager must be in SUPER_ADMIN_EXCLUSIVE_MODULES'
    );
    assert.ok(
      SUPER_ADMIN_EXCLUSIVE_MODULES.includes('ads_manager'),
      'ads_manager must be in SUPER_ADMIN_EXCLUSIVE_MODULES'
    );
    assert.equal(canAdminRoleAccessModule('super_admin', 'campaigns_manager'), true);
    assert.equal(canAdminRoleAccessModule('super_admin', 'ads_manager'), true);

    const deptRoles = ['creative_admin', 'marketing_admin', 'project_admin'] as const;
    for (const role of deptRoles) {
      // Newly enabled core modules
      assert.equal(canAdminRoleAccessModule(role, 'projects_manager'), true);
      assert.equal(canAdminRoleAccessModule(role, 'services_manager'), true);
      assert.equal(canAdminRoleAccessModule(role, 'dept_media_manager'), true);
      assert.equal(canAdminRoleAccessModule(role, 'dept_assigned_orders'), true);
      assert.equal(canAdminRoleAccessModule(role, 'dept_client_messages'), true);
      assert.equal(canAdminRoleAccessModule(role, 'dept_assigned_deliverables'), true);

      // Strictly restricted Main Super Admin exclusive modules
      for (const restricted of SUPER_ADMIN_EXCLUSIVE_MODULES) {
        assert.equal(
          canAdminRoleAccessModule(role, restricted),
          false,
          `${role} must NEVER access restricted module ${restricted}`
        );
      }
    }

    // Cross-department module boundaries remain enforced
    assert.equal(canAdminRoleAccessModule('creative_admin', 'dept_marketing_tasks'), false);
    assert.equal(canAdminRoleAccessModule('creative_admin', 'dept_security_tasks'), false);
    assert.equal(canAdminRoleAccessModule('marketing_admin', 'dept_assigned_projects'), false);
    assert.equal(canAdminRoleAccessModule('marketing_admin', 'dept_security_tasks'), false);
    assert.equal(canAdminRoleAccessModule('project_admin', 'dept_marketing_tasks'), false);
  });

  it('Test 3: Direct URL & query-parameter access denies restricted modules and allows authorized Projects/Services/Media routes', () => {
    const blockedAttempts: Array<{
      role: 'creative_admin' | 'marketing_admin' | 'project_admin';
      path: string;
    }> = [
      { role: 'creative_admin', path: '/admin/super-admin' },
      { role: 'creative_admin', path: '/studio/site_settings' },
      { role: 'creative_admin', path: '/admin/creative-admin/home_manager' },
      { role: 'creative_admin', path: '/admin/creative-admin?module=team_manager' },
      { role: 'marketing_admin', path: '/admin/super-admin' },
      { role: 'marketing_admin', path: '/admin/creative-admin' },
      { role: 'marketing_admin', path: '/studio/admin_permissions' },
      { role: 'marketing_admin', path: '/admin/marketing-admin?module=database_storage' },
      { role: 'project_admin', path: '/admin/super-admin' },
      { role: 'project_admin', path: '/studio/activity_logs' },
      { role: 'project_admin', path: '/admin/project-admin/home_manager' },
      { role: 'project_admin', path: '/admin/project-admin?module=security_audit' },
    ];

    for (const attempt of blockedAttempts) {
      const res = evaluateAdminRouteGuard({
        currentPath: attempt.path,
        verifiedRole: attempt.role,
        serverVerified: true,
      });
      assert.equal(
        res.allowed,
        false,
        `Expected ${attempt.role} -> ${attempt.path} to be DENIED`
      );
      assert.equal(res.blockedCrossRole, true);
      assert.equal(
        res.redirectTo,
        STUDIO_ROLE_DEFINITIONS[attempt.role].dashboardPath
      );
    }

    // Unauthenticated direct URL attempt
    const unauth = evaluateAdminRouteGuard({
      currentPath: '/admin/super-admin',
      verifiedRole: null,
      serverVerified: false,
    });
    assert.equal(unauth.allowed, false);
    assert.equal(unauth.redirectTo, '/admin');

    // Authorized Projects, Services, and Media routes pass cleanly for all 3 Department Admins
    const allowedAttempts: Array<{
      role: 'creative_admin' | 'marketing_admin' | 'project_admin';
      path: string;
      expectedModule: string;
    }> = [
      {
        role: 'creative_admin',
        path: '/admin/creative-admin?module=projects_manager',
        expectedModule: 'projects_manager',
      },
      {
        role: 'marketing_admin',
        path: '/admin/marketing-admin?module=services_manager',
        expectedModule: 'services_manager',
      },
      {
        role: 'project_admin',
        path: '/admin/project-admin?module=dept_media_manager',
        expectedModule: 'dept_media_manager',
      },
      {
        role: 'project_admin',
        path: '/admin/project-admin?module=dept_security_tasks',
        expectedModule: 'dept_security_tasks',
      },
    ];

    for (const attempt of allowedAttempts) {
      const res = evaluateAdminRouteGuard({
        currentPath: attempt.path,
        verifiedRole: attempt.role,
        serverVerified: true,
      });
      assert.equal(res.allowed, true, `Expected ${attempt.role} -> ${attempt.path} to be ALLOWED`);
      assert.equal(res.requestedModule, attempt.expectedModule);
    }
  });

  it('Test 3B: Authorized Media Upload/Replace/Delete protection blocks protected system/brand/hero/team paths and private buckets', () => {
    // Allowed content paths
    assert.equal(isAuthorizedDepartmentMediaPath('website-media', 'projects/showcase.png', false), true);
    assert.equal(isAuthorizedDepartmentMediaPath('website-media', 'projects/showcase.png', true), true);
    assert.equal(isAuthorizedDepartmentMediaPath('website-media', 'services/web-app.webp', true), true);
    assert.equal(isAuthorizedDepartmentMediaPath('website-media', 'deliverables/release-v1.zip', true), true);
    assert.equal(isAuthorizedDepartmentMediaPath('project-covers', 'cover-01.jpg', true), true);
    assert.equal(isAuthorizedDepartmentMediaPath('project-videos', 'demo.mp4', true), true);

    // Blocked private buckets & protected paths
    assert.equal(isAuthorizedDepartmentMediaPath('enquiry-attachments', 'client-doc.pdf', false), false);
    assert.equal(isAuthorizedDepartmentMediaPath('career-resumes', 'resume.pdf', false), false);
    assert.equal(isAuthorizedDepartmentMediaPath('private-documents', 'contract.pdf', false), false);
    assert.equal(isAuthorizedDepartmentMediaPath('website-media', 'system/config.json', false), false);
    assert.equal(isAuthorizedDepartmentMediaPath('website-media', 'brand/nitrox-logo.svg', false), false);
    assert.equal(isAuthorizedDepartmentMediaPath('website-media', 'hero/banner.png', true), false);
    assert.equal(isAuthorizedDepartmentMediaPath('website-media', 'team/madhu.jpg', true), false);
    // Path traversal blocked
    assert.equal(isAuthorizedDepartmentMediaPath('website-media', 'projects/../system/secret.png', false), false);
  });

  it('Test 4 & 5: Department record scoping isolates assigned projects, orders, messages, and deliverables', () => {
    // Explicit assigned_admin_role takes precedence
    assert.equal(
      isRecordAssignedToDepartmentRole('creative_admin', {
        assigned_admin_role: 'creative_admin',
        assigned_department: 'Marketing',
      }),
      true
    );
    assert.equal(
      isRecordAssignedToDepartmentRole('marketing_admin', {
        assigned_admin_role: 'creative_admin',
        assigned_department: 'Marketing',
      }),
      false
    );

    // Department / specialist routing when assigned_admin_role is not explicitly set
    assert.equal(
      isRecordAssignedToDepartmentRole('creative_admin', {
        specialist_name: 'Mr. Jibon Barman',
        service_name: '3D UI/UX Design',
      }),
      true
    );
    assert.equal(
      isRecordAssignedToDepartmentRole('marketing_admin', {
        specialist_name: 'Mr. Rocky Chondor Dash',
        assigned_department: 'Marketing & Graphic Design',
      }),
      true
    );
    assert.equal(
      isRecordAssignedToDepartmentRole('project_admin', {
        specialist_name: 'MD Bayazid Bostame',
        assigned_department: 'Project Management & Cybersecurity',
      }),
      true
    );
    assert.equal(
      isRecordAssignedToDepartmentRole('creative_admin', {
        specialist_name: 'MD Bayazid Bostame',
        assigned_department: 'Cybersecurity Audit',
      }),
      false
    );
    assert.equal(
      isRecordAssignedToDepartmentRole('marketing_admin', {
        specialist_name: 'Mr. Jibon Barman',
        assigned_department: '3D & Game Engineering',
      }),
      false
    );
  });

  it('Test 6: Anti-privilege-escalation blocks self-escalation, cross-role promotion, and Super Admin self-demotion', () => {
    const uid = '22222222-2222-2222-2222-222222222222';
    const otherUid = '33333333-3333-3333-3333-333333333333';

    assert.equal(
      isSelfRoleEscalationAttempt({
        actorRole: 'creative_admin',
        actorUserId: uid,
        targetUserId: uid,
        nextRole: 'super_admin',
      }),
      true
    );
    assert.equal(
      isSelfRoleEscalationAttempt({
        actorRole: 'marketing_admin',
        actorUserId: uid,
        targetUserId: otherUid,
        nextRole: 'project_admin',
      }),
      true
    );
    assert.equal(
      isSelfRoleEscalationAttempt({
        actorRole: 'project_admin',
        actorUserId: uid,
        targetUserId: uid,
        nextRole: 'super_admin',
      }),
      true
    );
    // Super Admin cannot demote themselves
    assert.equal(
      isSelfRoleEscalationAttempt({
        actorRole: 'super_admin',
        actorUserId: uid,
        targetUserId: uid,
        nextRole: 'creative_admin',
      }),
      true
    );
    // Super Admin can manage another department admin's role
    assert.equal(
      isSelfRoleEscalationAttempt({
        actorRole: 'super_admin',
        actorUserId: uid,
        targetUserId: otherUid,
        nextRole: 'marketing_admin',
      }),
      false
    );
  });

  it('Test 4 (SQL Verification): Migration 017 enforces strict PostgreSQL RLS, anti-escalation triggers, and zero user_metadata trust', () => {
    const sqlPath = resolve(
      process.cwd(),
      'supabase/migrations/017_final_strict_rbac_and_department_isolation.sql'
    );
    const sql = readFileSync(sqlPath, 'utf8');
    const executableSql = sql
      .split('\n')
      .filter((line) => !line.trim().startsWith('--'))
      .join('\n')
      .toLowerCase();

    assert.ok(sql.includes('CREATE OR REPLACE FUNCTION public.is_super_admin()'));
    assert.ok(sql.includes('CREATE OR REPLACE FUNCTION public.can_access_admin_module('));
    assert.ok(sql.includes('CREATE TABLE IF NOT EXISTS public.department_tasks'));
    assert.ok(sql.includes('trg_prevent_agency_admin_escalation'));
    assert.ok(sql.includes('trg_protect_department_task_assignment'));
    assert.ok(sql.includes('trg_protect_service_order_boundaries'));
    assert.ok(sql.includes('trg_audit_agency_admin_roles'));
    assert.ok(sql.includes('trg_audit_department_tasks'));
    // Executable SQL must NEVER trust user_metadata or raw_user_meta_data
    assert.equal(executableSql.includes('raw_user_meta_data'), false);
    assert.equal(executableSql.includes('user_metadata'), false);
  });

  it('Test 7 (SQL Verification): Migration 018 enables Projects, Services, Authorized Media, Order Read-Receipts, and Audit Triggers while preserving Super Admin isolation', () => {
    const sqlPath = resolve(
      process.cwd(),
      'supabase/migrations/018_department_admin_projects_services_media_orders_rbac.sql'
    );
    const sql = readFileSync(sqlPath, 'utf8');
    const executableSql = sql
      .split('\n')
      .filter((line) => !line.trim().startsWith('--'))
      .join('\n')
      .toLowerCase();

    assert.ok(sql.includes('CREATE OR REPLACE FUNCTION public.can_access_admin_module('));
    assert.ok(sql.includes('CREATE OR REPLACE FUNCTION public.is_authorized_dept_media_path('));
    assert.ok(sql.includes('rbac018_projects_admin_insert'));
    assert.ok(sql.includes('rbac018_projects_admin_update'));
    assert.ok(sql.includes('rbac018_projects_admin_delete'));
    assert.ok(sql.includes('rbac018_services_admin_insert'));
    assert.ok(sql.includes('rbac018_services_admin_update'));
    assert.ok(sql.includes('rbac018_services_admin_delete'));
    assert.ok(sql.includes('rbac018_asset_library_delete'));
    assert.ok(sql.includes('nitrox_public_buckets_admin_write'));
    assert.ok(sql.includes('nitrox_public_buckets_admin_update'));
    assert.ok(sql.includes('nitrox_public_buckets_admin_delete'));
    assert.ok(sql.includes('trg_protect_order_messages_immutability'));
    assert.ok(sql.includes('CREATE TRIGGER trg_audit_%I'));
    assert.ok(sql.includes('public.audit_admin_mutation()'));
    assert.ok(sql.includes("'projects'"));
    assert.ok(sql.includes("'services'"));
    assert.ok(sql.includes("'asset_library'"));
    assert.ok(sql.includes('is_read'));
    assert.ok(sql.includes('read_at'));
    // Executable SQL must NEVER trust user_metadata or expose service_role bypasses
    assert.equal(executableSql.includes('raw_user_meta_data'), false);
    assert.equal(executableSql.includes('user_metadata'), false);
    assert.equal(executableSql.includes('service_role'), false);
  });
});

describe('Order Status Bidirectional Normalization (PostgreSQL CHECK Constraint Compliance)', () => {
  it('maps all 8 UI order_status values to valid PostgreSQL service_orders.status CHECK values', () => {
    assert.deepEqual(normalizeOrderStatusPair({ order_status: 'Pending' }), {
      status: 'submitted',
      order_status: 'Pending',
    });
    assert.deepEqual(normalizeOrderStatusPair({ order_status: 'Reviewed' }), {
      status: 'under_review',
      order_status: 'Reviewed',
    });
    assert.deepEqual(normalizeOrderStatusPair({ order_status: 'Quoted' }), {
      status: 'quotation_sent',
      order_status: 'Quoted',
    });
    assert.deepEqual(normalizeOrderStatusPair({ order_status: 'Accepted' }), {
      status: 'accepted',
      order_status: 'Accepted',
    });
    assert.deepEqual(normalizeOrderStatusPair({ order_status: 'In Progress' }), {
      status: 'in_progress',
      order_status: 'In Progress',
    });
    assert.deepEqual(normalizeOrderStatusPair({ order_status: 'Completed' }), {
      status: 'completed',
      order_status: 'Completed',
    });
    assert.deepEqual(normalizeOrderStatusPair({ order_status: 'Rejected' }), {
      status: 'rejected',
      order_status: 'Rejected',
    });
    assert.deepEqual(normalizeOrderStatusPair({ order_status: 'Cancelled' }), {
      status: 'cancelled',
      order_status: 'Cancelled',
    });
  });
});

