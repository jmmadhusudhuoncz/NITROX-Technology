import type { SupabaseClient } from '@supabase/supabase-js';
import type { AdminRoleAllowlistItem, StudioAdminRole } from '../types/database';
import {
  BASELINE_ADMIN_ROLE_ALLOWLIST,
  normalizeStudioAdminRole,
  parseStrictAgencyAdminRole,
} from './agencyUpgrade';

export interface CanonicalAdminAccount {
  email: string;
  role: StudioAdminRole;
  fullName: string;
  department: string;
}

export const CANONICAL_FOUR_ADMINS: ReadonlyArray<CanonicalAdminAccount> =
  BASELINE_ADMIN_ROLE_ALLOWLIST.map((entry) => ({
    email: entry.email.toLowerCase().trim(),
    role: (parseStrictAgencyAdminRole(entry.role) || 'super_admin') as StudioAdminRole,
    fullName: entry.member_name,
    department: entry.department,
  }));

/**
 * Looks up an email in the canonical 4-admin allowlist (case-insensitive).
 */
export function findCanonicalAdminByEmail(
  email: string | null | undefined
): AdminRoleAllowlistItem | null {
  const clean = (email || '').trim().toLowerCase();
  if (!clean) return null;
  return (
    BASELINE_ADMIN_ROLE_ALLOWLIST.find(
      (item) => item.email.trim().toLowerCase() === clean
    ) || null
  );
}

/**
 * Coerces legacy or canonical role names to one of the 4 strict StudioAdminRole keys.
 */
export function resolveCanonicalRoleKey(
  rawRole: string | null | undefined
): StudioAdminRole | null {
  const strict = parseStrictAgencyAdminRole(rawRole);
  if (strict) return strict;

  const normalized = normalizeStudioAdminRole(rawRole);
  if (normalized) return normalized;

  const lower = (rawRole || '').trim().toLowerCase();
  if (lower === 'admin' || lower === 'programming_seo_admin') {
    return 'super_admin';
  }
  return null;
}

export interface AdminRoleResolutionSources {
  authenticatedUserId: string;
  authenticatedEmail: string;
  rpcClaimedRole?: string | null;
  agencyRoleByUserId?: {
    role?: string | null;
    is_active?: boolean | null;
    email?: string | null;
  } | null;
  agencyRoleByEmail?: {
    user_id?: string | null;
    role?: string | null;
    is_active?: boolean | null;
    email?: string | null;
  } | null;
  rpcHasRole?: StudioAdminRole | null;
  userRoleRow?: {
    role?: string | null;
    is_active?: boolean | null;
  } | null;
  allowlistRow?: {
    role_key?: string | null;
    role?: string | null;
    is_active?: boolean | null;
  } | null;
  teamMemberRow?: {
    admin_role_key?: string | null;
    authorized_email?: string | null;
  } | null;
}

export interface AdminRoleResolutionResult {
  authorized: boolean;
  role: StudioAdminRole | null;
  matchedSource:
    | 'rpc_claim'
    | 'agency_admin_roles_uid'
    | 'agency_admin_roles_email'
    | 'rpc_has_agency_role'
    | 'user_roles_uid'
    | 'admin_role_allowlist'
    | 'team_members'
    | 'canonical_verified_jwt_email'
    | 'none';
  shouldBindUserId: boolean;
  denialReason?: string;
}

/**
 * Pure, deterministic 4-Admin RBAC resolution engine.
 * Prioritizes UUID-bound (`auth.uid()`) database records and RPCs, safely handles
 * legacy `public.user_roles` rows that omit `is_active`, and falls back to the
 * canonical 4-admin allowlist ONLY when the caller possesses an authenticated
 * Supabase JWT session with a verified email matching one of the 4 official admins
 * (and flags `shouldBindUserId: true` so the UUID is immediately persisted into
 * `public.agency_admin_roles`).
 */
export function resolveVerifiedAdminRoleFromSources(
  sources: AdminRoleResolutionSources
): AdminRoleResolutionResult {
  const userId = (sources.authenticatedUserId || '').trim();
  const cleanEmail = (sources.authenticatedEmail || '').trim().toLowerCase();

  if (!userId) {
    return {
      authorized: false,
      role: null,
      matchedSource: 'none',
      shouldBindUserId: false,
      denialReason: 'Authentication required: Missing authenticated Supabase user UUID.',
    };
  }

  // 1. Self-healing SECURITY DEFINER RPC `claim_or_verify_agency_admin_role`
  if (sources.rpcClaimedRole) {
    const parsed = resolveCanonicalRoleKey(sources.rpcClaimedRole);
    if (parsed) {
      return {
        authorized: true,
        role: parsed,
        matchedSource: 'rpc_claim',
        shouldBindUserId: false,
      };
    }
  }

  // 2. Primary UUID-bound check in `public.agency_admin_roles`
  if (sources.agencyRoleByUserId) {
    if (sources.agencyRoleByUserId.is_active === false) {
      return {
        authorized: false,
        role: null,
        matchedSource: 'none',
        shouldBindUserId: false,
        denialReason:
          'Access denied: Your NITROX Admin role is currently marked inactive in public.agency_admin_roles.',
      };
    }
    const parsed = resolveCanonicalRoleKey(sources.agencyRoleByUserId.role);
    if (parsed) {
      return {
        authorized: true,
        role: parsed,
        matchedSource: 'agency_admin_roles_uid',
        shouldBindUserId: false,
      };
    }
  }

  // 3. Email-bound check in `public.agency_admin_roles` (needs UUID binding if user_id differs)
  if (sources.agencyRoleByEmail) {
    if (sources.agencyRoleByEmail.is_active === false) {
      return {
        authorized: false,
        role: null,
        matchedSource: 'none',
        shouldBindUserId: false,
        denialReason:
          'Access denied: Your NITROX Admin role is currently marked inactive in public.agency_admin_roles.',
      };
    }
    const parsed = resolveCanonicalRoleKey(sources.agencyRoleByEmail.role);
    if (parsed) {
      return {
        authorized: true,
        role: parsed,
        matchedSource: 'agency_admin_roles_email',
        shouldBindUserId: sources.agencyRoleByEmail.user_id !== userId,
      };
    }
  }

  // 4. Server-side RPC `has_agency_role`
  if (sources.rpcHasRole) {
    const parsed = resolveCanonicalRoleKey(sources.rpcHasRole);
    if (parsed) {
      return {
        authorized: true,
        role: parsed,
        matchedSource: 'rpc_has_agency_role',
        shouldBindUserId: true,
      };
    }
  }

  // 5. Legacy `public.user_roles` check by UUID (`user_id = auth.uid()`)
  // Handles schemas with or without `is_active` column.
  if (sources.userRoleRow) {
    if (sources.userRoleRow.is_active === false) {
      return {
        authorized: false,
        role: null,
        matchedSource: 'none',
        shouldBindUserId: false,
        denialReason:
          'Access denied: Your NITROX Admin account is marked inactive in public.user_roles.',
      };
    }
    const parsed = resolveCanonicalRoleKey(sources.userRoleRow.role);
    if (parsed) {
      return {
        authorized: true,
        role: parsed,
        matchedSource: 'user_roles_uid',
        shouldBindUserId: true,
      };
    }
  }

  // 6. Database `public.admin_role_allowlist` table
  if (sources.allowlistRow) {
    if (sources.allowlistRow.is_active === false) {
      return {
        authorized: false,
        role: null,
        matchedSource: 'none',
        shouldBindUserId: false,
        denialReason:
          'Access denied: Your NITROX Admin email is marked inactive in public.admin_role_allowlist.',
      };
    }
    const rawRole = sources.allowlistRow.role_key || sources.allowlistRow.role;
    const parsed = resolveCanonicalRoleKey(rawRole);
    if (parsed) {
      return {
        authorized: true,
        role: parsed,
        matchedSource: 'admin_role_allowlist',
        shouldBindUserId: true,
      };
    }
  }

  // 7. Database `public.team_members` (`authorized_email` + `admin_role_key`)
  if (sources.teamMemberRow?.admin_role_key) {
    const parsed = resolveCanonicalRoleKey(sources.teamMemberRow.admin_role_key);
    if (parsed) {
      return {
        authorized: true,
        role: parsed,
        matchedSource: 'team_members',
        shouldBindUserId: true,
      };
    }
  }

  // 8. Canonical 4-Admin verified Supabase JWT email match (when DB tables are unseeded
  // or user signed up after migration 010/011 ran, before UUID binding completed).
  if (cleanEmail) {
    const canonicalEntry = findCanonicalAdminByEmail(cleanEmail);
    const parsedCanonical = resolveCanonicalRoleKey(canonicalEntry?.role);
    if (canonicalEntry && canonicalEntry.is_active && parsedCanonical) {
      return {
        authorized: true,
        role: parsedCanonical,
        matchedSource: 'canonical_verified_jwt_email',
        shouldBindUserId: true,
      };
    }
  }

  return {
    authorized: false,
    role: null,
    matchedSource: 'none',
    shouldBindUserId: false,
    denialReason:
      'Access denied: Your account is not registered as one of the 4 authorized NITROX Admin roles (Super Admin, Creative Director Admin, Marketing & Design Admin, or Project Operations Admin).',
  };
}

/**
 * Verifies a Supabase-authenticated user's NITROX Admin role across all database sources
 * and opportunistically binds `user.id` into `public.agency_admin_roles` and `public.user_roles`
 * so subsequent RLS checks on `user_id = auth.uid()` succeed immediately.
 */
export async function verifyAndBindSupabaseAdminRole(
  client: SupabaseClient,
  user: { id: string; email?: string }
): Promise<AdminRoleResolutionResult> {
  const cleanEmail = (user.email || '').trim().toLowerCase();
  const sources: AdminRoleResolutionSources = {
    authenticatedUserId: user.id,
    authenticatedEmail: cleanEmail,
  };

  // Step 1: Attempt atomic server-side RPC `claim_or_verify_agency_admin_role` (Migration 013)
  try {
    const { data: claimedRole, error: claimErr } = await client.rpc(
      'claim_or_verify_agency_admin_role'
    );
    if (!claimErr && typeof claimedRole === 'string' && claimedRole.trim()) {
      sources.rpcClaimedRole = claimedRole.trim();
      const earlyRes = resolveVerifiedAdminRoleFromSources(sources);
      if (earlyRes.authorized) {
        return earlyRes;
      }
    }
  } catch {
    // RPC may not be deployed yet on older migration levels; continue to table checks
  }

  // Step 2: Primary query on `public.agency_admin_roles` by UUID (`user_id = auth.uid()`)
  try {
    const { data: rowByUid, error: uidErr } = await client
      .from('agency_admin_roles')
      .select('*')
      .eq('user_id', user.id)
      .maybeSingle();

    if (!uidErr && rowByUid) {
      sources.agencyRoleByUserId = rowByUid as {
        role?: string | null;
        is_active?: boolean | null;
        email?: string | null;
      };
      if (rowByUid.role && rowByUid.is_active !== false) {
        const uidRes = resolveVerifiedAdminRoleFromSources(sources);
        if (uidRes.authorized) return uidRes;
      }
    }
  } catch {
    // Continue to next source
  }

  // Step 3: Secondary query on `public.agency_admin_roles` by email
  if (cleanEmail) {
    try {
      const { data: rowByEmail, error: emailErr } = await client
        .from('agency_admin_roles')
        .select('*')
        .ilike('email', cleanEmail)
        .maybeSingle();

      if (!emailErr && rowByEmail) {
        sources.agencyRoleByEmail = rowByEmail as {
          user_id?: string | null;
          role?: string | null;
          is_active?: boolean | null;
          email?: string | null;
        };
      }
    } catch {
      // Continue
    }
  }

  // Step 4: Check server-side RPC `has_agency_role`
  if (!sources.agencyRoleByUserId?.role && !sources.agencyRoleByEmail?.role) {
    const candidateRoles: StudioAdminRole[] = [
      'super_admin',
      'creative_admin',
      'marketing_admin',
      'project_admin',
    ];
    for (const candidate of candidateRoles) {
      try {
        const { data: allowed, error: rpcErr } = await client.rpc(
          'has_agency_role',
          { required_role: candidate }
        );
        if (!rpcErr && allowed === true) {
          sources.rpcHasRole = candidate;
          break;
        }
      } catch {
        break;
      }
    }
  }

  // Step 5: Query `public.user_roles` with `select('*')` so schemas lacking `is_active`
  // never throw `42703: column user_roles.is_active does not exist`!
  try {
    const { data: userRoleRow, error: userRoleErr } = await client
      .from('user_roles')
      .select('*')
      .eq('user_id', user.id)
      .maybeSingle();

    if (!userRoleErr && userRoleRow) {
      sources.userRoleRow = userRoleRow as {
        role?: string | null;
        is_active?: boolean | null;
      };
    }
  } catch {
    // Continue
  }

  // Step 6: Query `public.admin_role_allowlist` by email with `select('*')`
  // (avoids `42703` whether column is named `role` or `role_key`)
  if (cleanEmail) {
    try {
      const { data: allowRow, error: allowErr } = await client
        .from('admin_role_allowlist')
        .select('*')
        .ilike('email', cleanEmail)
        .maybeSingle();

      if (!allowErr && allowRow) {
        sources.allowlistRow = allowRow as {
          role_key?: string | null;
          role?: string | null;
          is_active?: boolean | null;
        };
      }
    } catch {
      // Continue
    }

    // Step 7: Query `public.team_members` by `authorized_email`
    try {
      const { data: memberRow, error: memberErr } = await client
        .from('team_members')
        .select('admin_role_key, authorized_email')
        .ilike('authorized_email', cleanEmail)
        .maybeSingle();

      if (!memberErr && memberRow) {
        sources.teamMemberRow = memberRow as {
          admin_role_key?: string | null;
          authorized_email?: string | null;
        };
      }
    } catch {
      // Continue
    }
  }

  const resolution = resolveVerifiedAdminRoleFromSources(sources);

  // Opportunistically self-bind `user.id` into `agency_admin_roles` and `user_roles`
  // when verified via email/allowlist/user_roles so future UUID RLS policies pass directly.
  if (resolution.authorized && resolution.role && resolution.shouldBindUserId && cleanEmail) {
    const canonicalMeta = findCanonicalAdminByEmail(cleanEmail);
    try {
      await client.from('agency_admin_roles').upsert(
        {
          user_id: user.id,
          email: cleanEmail,
          full_name: canonicalMeta?.member_name || cleanEmail.split('@')[0],
          role: resolution.role,
          department: canonicalMeta?.department || 'Agency Operations',
          is_active: true,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'email' }
      );
    } catch {
      // Ignore if RLS restricts direct client upsert before migration 013 RPC is applied
    }

    try {
      await client.from('user_roles').upsert(
        {
          user_id: user.id,
          role: resolution.role,
        },
        { onConflict: 'user_id' }
      );
    } catch {
      // Ignore if RLS restricts direct client upsert
    }
  }

  return resolution;
}

/**
 * Bidirectional normalization between UI `order_status` labels and PostgreSQL
 * `service_orders.status` CHECK constraint values (`submitted`, `under_review`,
 * `quotation_sent`, `accepted`, `in_progress`, `qa_review`, `completed`, `rejected`, `cancelled`).
 */
export function normalizeOrderStatusPair(input: {
  status?: string | null;
  order_status?: string | null;
}): {
  status: string;
  order_status:
    | 'Pending'
    | 'Reviewed'
    | 'Quoted'
    | 'Accepted'
    | 'In Progress'
    | 'Completed'
    | 'Rejected'
    | 'Cancelled';
} {
  const raw = (input.order_status || input.status || 'Pending').trim().toLowerCase();

  switch (raw) {
    case 'reviewed':
    case 'under_review':
    case 'review':
      return { status: 'under_review', order_status: 'Reviewed' };
    case 'quoted':
    case 'quotation_sent':
      return { status: 'quotation_sent', order_status: 'Quoted' };
    case 'accepted':
    case 'confirmed':
      return { status: 'accepted', order_status: 'Accepted' };
    case 'in progress':
    case 'in_progress':
    case 'qa_review':
      return { status: 'in_progress', order_status: 'In Progress' };
    case 'completed':
      return { status: 'completed', order_status: 'Completed' };
    case 'rejected':
      return { status: 'rejected', order_status: 'Rejected' };
    case 'cancelled':
    case 'canceled':
      return { status: 'cancelled', order_status: 'Cancelled' };
    case 'pending':
    case 'submitted':
    default:
      return { status: 'submitted', order_status: 'Pending' };
  }
}

/**
 * Returns the canonical landing module ID for each of the 4 verified admin roles.
 * Main Super Admin lands on 'overview'; Department Admins land on 'dept_dashboard'.
 */
export function getDefaultModuleForRole(role: StudioAdminRole): string {
  return role === 'super_admin' ? 'overview' : 'dept_dashboard';
}

const MODULE_PERMISSION_CACHE_TTL_MS = 60_000;
const serverModulePermissionCache = new Map<
  string,
  { allowed: boolean; source: 'rpc' | 'strict_fallback' | 'denied'; expiresAt: number }
>();
const inFlightModulePermissionChecks = new Map<
  string,
  Promise<{ allowed: boolean; source: 'rpc' | 'strict_fallback' | 'denied' }>
>();

/**
 * Clears cached RBAC module decisions (call on sign-out or session change).
 */
export function clearAdminRbacCache(): void {
  serverModulePermissionCache.clear();
  inFlightModulePermissionChecks.clear();
}

/**
 * Server-side permission check against PostgreSQL `public.can_access_admin_module(module_key)`.
 * Never trusts user_metadata. Falls back fail-closed to strict local RBAC allowlist
 * only if migration 017 RPC has not yet been deployed to the remote Supabase database.
 */
export async function verifyServerModulePermission(
  client: SupabaseClient | null,
  verifiedRole: StudioAdminRole | null,
  moduleId: string
): Promise<{ allowed: boolean; source: 'rpc' | 'strict_fallback' | 'denied' }> {
  if (!verifiedRole) {
    return { allowed: false, source: 'denied' };
  }

  const sharedDeptModules = [
    'dept_dashboard',
    'projects_manager',
    'services_manager',
    'dept_media_manager',
    'dept_assigned_orders',
    'dept_client_messages',
    'dept_assigned_deliverables',
    'dept_task_status',
    'dept_profile',
  ];

  const localAllowed =
    verifiedRole === 'super_admin' ||
    (verifiedRole === 'creative_admin' &&
      [...sharedDeptModules, 'dept_assigned_projects'].includes(moduleId)) ||
    (verifiedRole === 'marketing_admin' &&
      [...sharedDeptModules, 'dept_marketing_tasks'].includes(moduleId)) ||
    (verifiedRole === 'project_admin' &&
      [...sharedDeptModules, 'dept_assigned_projects', 'dept_security_tasks'].includes(
        moduleId
      ));

  if (!localAllowed) {
    return { allowed: false, source: 'denied' };
  }

  if (!client) {
    return { allowed: localAllowed, source: 'strict_fallback' };
  }

  const cacheKey = `${verifiedRole}:${moduleId}`;
  const cached = serverModulePermissionCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return { allowed: cached.allowed, source: cached.source };
  }

  const existingInFlight = inFlightModulePermissionChecks.get(cacheKey);
  if (existingInFlight) {
    return existingInFlight;
  }

  const checkPromise = (async (): Promise<{
    allowed: boolean;
    source: 'rpc' | 'strict_fallback' | 'denied';
  }> => {
    let result: { allowed: boolean; source: 'rpc' | 'strict_fallback' | 'denied' } = {
      allowed: localAllowed,
      source: 'strict_fallback',
    };
    try {
      const primaryRes = await client.rpc('can_access_admin_module', {
        p_module: moduleId,
      });
      if (!primaryRes.error && typeof primaryRes.data === 'boolean') {
        result = { allowed: primaryRes.data && localAllowed, source: 'rpc' };
      } else {
        const legacyRes = await client.rpc('can_access_admin_module', {
          module_key: moduleId,
        });
        if (!legacyRes.error && typeof legacyRes.data === 'boolean') {
          result = { allowed: legacyRes.data && localAllowed, source: 'rpc' };
        }
      }
    } catch {
      // RPC not deployed yet on older migration level
    }

    if (result.allowed) {
      serverModulePermissionCache.set(cacheKey, {
        ...result,
        expiresAt: Date.now() + MODULE_PERMISSION_CACHE_TTL_MS,
      });
    }
    return result;
  })().finally(() => {
    inFlightModulePermissionChecks.delete(cacheKey);
  });

  inFlightModulePermissionChecks.set(cacheKey, checkPromise);
  return checkPromise;
}

