/**
 * NITROX Technology — Application Security Hardening Utilities
 *
 * Covers:
 * 1. Open-redirect & dangerous URL scheme blocking (javascript:, data:, vbscript:, //evil.com)
 * 2. Progressive brute-force login rate limiting with automatic cooldown windows
 * 3. Strong password policy validation for client accounts & admin password resets
 * 4. Admin session idle expiration policy (30 minutes)
 * 5. Safe path & filename sanitization to prevent traversal
 */

export const ADMIN_SESSION_IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes
export const ADMIN_MAX_FAILED_LOGIN_ATTEMPTS = 5;

const LOGIN_ATTEMPTS_STORAGE_KEY = 'nitrox_admin_login_guard_v1';

export interface LoginRateLimitRecord {
  failedCount: number;
  firstFailedAt: number;
  lockedUntil: number;
  lastEmail?: string;
}

export interface LoginRateLimitStatus {
  allowed: boolean;
  remainingAttempts: number;
  retryAfterSeconds: number;
  failedCount: number;
  lockedUntil: number;
}

/**
 * Validates and sanitizes navigation URLs before assigning to window.location or href.
 * Blocks javascript:, data:, vbscript:, file:, and protocol-relative (//evil.com) open redirects.
 */
export function sanitizeNavigationUrl(
  rawUrl: string | null | undefined,
  options: { allowExternal?: boolean; fallback?: string } = {}
): string | null {
  const { allowExternal = false, fallback = null } = options;
  if (!rawUrl || typeof rawUrl !== 'string') return fallback;

  const trimmed = rawUrl.trim();
  if (!trimmed) return fallback;

  // Reject control characters / ASCII whitespace smuggling inside scheme
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) return fallback;

  // Block protocol-relative open redirects like //evil.com or /\evil.com
  if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return fallback;
  }

  // Safe internal SPA paths and hash links
  if (trimmed.startsWith('/') || trimmed.startsWith('#')) {
    return trimmed;
  }

  if (!allowExternal) {
    return fallback;
  }

  try {
    const parsed = new URL(trimmed);
    const allowedProtocols = new Set(['https:', 'http:', 'mailto:', 'tel:']);
    if (!allowedProtocols.has(parsed.protocol)) {
      return fallback;
    }
    return parsed.href;
  } catch {
    return fallback;
  }
}

/**
 * Validates password strength for new user registrations and password updates.
 * Requires at least 10 characters with uppercase, lowercase, number, and symbol.
 */
export function validateStrongPassword(password: string): {
  valid: boolean;
  score: number;
  errors: string[];
} {
  const errors: string[] = [];
  if (!password || password.length < 10) {
    errors.push('Password must be at least 10 characters long.');
  }
  if (!/[A-Z]/.test(password)) {
    errors.push('Include at least one uppercase letter (A-Z).');
  }
  if (!/[a-z]/.test(password)) {
    errors.push('Include at least one lowercase letter (a-z).');
  }
  if (!/[0-9]/.test(password)) {
    errors.push('Include at least one number (0-9).');
  }
  if (!/[^A-Za-z0-9]/.test(password)) {
    errors.push('Include at least one special character (e.g., !@#$%^&*).');
  }
  const score = Math.max(0, 5 - errors.length);
  return {
    valid: errors.length === 0,
    score,
    errors,
  };
}

/**
 * Pure rate-limit state evaluator for Admin login brute-force protection.
 * Progressive lockout: 5 failures -> 60s, 8 failures -> 5m, 10+ failures -> 15m.
 */
export function evaluateLoginRateLimitState(
  record: LoginRateLimitRecord | null,
  nowMs: number = Date.now()
): LoginRateLimitStatus {
  if (!record) {
    return {
      allowed: true,
      remainingAttempts: ADMIN_MAX_FAILED_LOGIN_ATTEMPTS,
      retryAfterSeconds: 0,
      failedCount: 0,
      lockedUntil: 0,
    };
  }

  // Reset window after 30 minutes of inactivity when not actively locked
  if (record.lockedUntil <= nowMs && nowMs - record.firstFailedAt > 30 * 60 * 1000) {
    return {
      allowed: true,
      remainingAttempts: ADMIN_MAX_FAILED_LOGIN_ATTEMPTS,
      retryAfterSeconds: 0,
      failedCount: 0,
      lockedUntil: 0,
    };
  }

  if (record.lockedUntil > nowMs) {
    const retryAfterSeconds = Math.max(1, Math.ceil((record.lockedUntil - nowMs) / 1000));
    return {
      allowed: false,
      remainingAttempts: 0,
      retryAfterSeconds,
      failedCount: record.failedCount,
      lockedUntil: record.lockedUntil,
    };
  }

  const remainingAttempts = Math.max(
    0,
    ADMIN_MAX_FAILED_LOGIN_ATTEMPTS - (record.failedCount % ADMIN_MAX_FAILED_LOGIN_ATTEMPTS)
  );
  return {
    allowed: true,
    remainingAttempts: remainingAttempts || 1,
    retryAfterSeconds: 0,
    failedCount: record.failedCount,
    lockedUntil: 0,
  };
}

export function computeNextLoginFailureRecord(
  previous: LoginRateLimitRecord | null,
  email: string,
  nowMs: number = Date.now()
): LoginRateLimitRecord {
  const expired =
    !previous ||
    (previous.lockedUntil <= nowMs && nowMs - previous.firstFailedAt > 30 * 60 * 1000);

  const failedCount = expired ? 1 : previous.failedCount + 1;
  const firstFailedAt = expired ? nowMs : previous.firstFailedAt;

  let lockoutMs = 0;
  if (failedCount >= 10) {
    lockoutMs = 15 * 60 * 1000; // 15 minutes
  } else if (failedCount >= 8) {
    lockoutMs = 5 * 60 * 1000; // 5 minutes
  } else if (failedCount >= ADMIN_MAX_FAILED_LOGIN_ATTEMPTS) {
    lockoutMs = 60 * 1000; // 60 seconds
  }

  return {
    failedCount,
    firstFailedAt,
    lockedUntil: lockoutMs > 0 ? nowMs + lockoutMs : 0,
    lastEmail: email.trim().toLowerCase().slice(0, 120),
  };
}

export function getBrowserAdminLoginRateLimit(nowMs: number = Date.now()): LoginRateLimitStatus {
  if (typeof window === 'undefined') {
    return evaluateLoginRateLimitState(null, nowMs);
  }
  try {
    const raw = window.sessionStorage.getItem(LOGIN_ATTEMPTS_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as LoginRateLimitRecord) : null;
    return evaluateLoginRateLimitState(parsed, nowMs);
  } catch {
    return evaluateLoginRateLimitState(null, nowMs);
  }
}

export function recordBrowserAdminLoginFailure(
  email: string,
  nowMs: number = Date.now()
): LoginRateLimitStatus {
  let prev: LoginRateLimitRecord | null = null;
  if (typeof window !== 'undefined') {
    try {
      const raw = window.sessionStorage.getItem(LOGIN_ATTEMPTS_STORAGE_KEY);
      prev = raw ? (JSON.parse(raw) as LoginRateLimitRecord) : null;
    } catch {
      prev = null;
    }
  }
  const next = computeNextLoginFailureRecord(prev, email, nowMs);
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.setItem(LOGIN_ATTEMPTS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }
  return evaluateLoginRateLimitState(next, nowMs);
}

export function clearBrowserAdminLoginFailures(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(LOGIN_ATTEMPTS_STORAGE_KEY);
  } catch {
    // ignore
  }
}

/**
 * Sanitizes object storage path segments against path traversal (`..`, null bytes, leading slashes).
 */
export function sanitizeStoragePathSegment(raw: string): string {
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\.\.+/g, '_')
    .replace(/[/\\]+/g, '_')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 120);
}

/**
 * Escapes LIKE/ILIKE wildcard characters (`%`, `_`, `\`) so user input is matched literally
 * in PostgreSQL / PostgREST queries rather than expanding into broad pattern scans.
 */
export function escapePostgrestLikePattern(raw: string): string {
  return (raw || '')
    .trim()
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\\/g, '\\\\')
    .replace(/%/g, '\\%')
    .replace(/_/g, '\\_');
}

/**
 * Validates and sanitizes an email string before using it in a PostgREST filter expression,
 * stripping filter delimiters (`,`, `(`, `)`, `"`, `'`, `*`) to prevent filter injection.
 */
export function sanitizeEmailForPostgrestFilter(rawEmail: string | null | undefined): string | null {
  if (!rawEmail || typeof rawEmail !== 'string') return null;
  const trimmed = rawEmail.trim().toLowerCase();
  if (!trimmed || trimmed.length > 254) return null;
  // Disallow PostgREST logical operators / structural chars and control chars
  if (/[(),*"'\\\u0000-\u001F\u007F\s]/.test(trimmed)) return null;
  if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(trimmed)) return null;
  return trimmed;
}

/**
 * Validates an order or booking code against a strict alphanumeric allowlist
 * before querying PostgREST or Supabase RPCs.
 */
export function sanitizeOrderCodeForQuery(rawCode: string | null | undefined): string | null {
  if (!rawCode || typeof rawCode !== 'string') return null;
  const upper = rawCode.trim().toUpperCase();
  if (!/^[A-Z0-9_-]{3,40}$/.test(upper)) return null;
  return upper;
}

function isPrivateOrRestrictedHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;

  if (
    host === 'localhost' ||
    host === 'localhost.localdomain' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal' ||
    host === 'metadata' ||
    host === '0.0.0.0' ||
    host === '::' ||
    host === '::1'
  ) {
    return true;
  }

  // IPv6 private / link-local / IPv4-mapped loopback
  if (host.includes(':')) {
    if (
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      host.startsWith('fe8') ||
      host.startsWith('fe9') ||
      host.startsWith('fea') ||
      host.startsWith('feb') ||
      host.startsWith('::ffff:127.') ||
      host.startsWith('::ffff:10.') ||
      host.startsWith('::ffff:192.168.') ||
      host.startsWith('::ffff:169.254.') ||
      /^::ffff:172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return true;
    }
    return false;
  }

  // IPv4 decimal & numeric checks
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [a, b, c, d] = ipv4Match.slice(1).map(Number);
    if ([a, b, c, d].some((octet) => octet < 0 || octet > 255)) return true;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true; // Link-local / Cloud IMDS (169.254.169.254)
    if (a === 172 && b >= 16 && b <= 31) return true; // RFC 1918
    if (a === 192 && b === 168) return true; // RFC 1918
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // Multicast / reserved
    return false;
  }

  // Block integer/hex/octal encoded IPv4 bypasses like http://2130706433 or http://0x7f000001
  if (/^(?:0x[0-9a-f]+|\d+)$/i.test(host)) {
    return true;
  }

  return false;
}

/**
 * Validates outbound HTTP/HTTPS URLs before fetch/network calls to block SSRF
 * against loopback, RFC 1918 private networks, link-local cloud metadata endpoints,
 * credentialed URLs, and non-HTTP schemes.
 */
export function validateOutboundHttpUrl(
  rawUrl: string | null | undefined,
  options: {
    allowHttp?: boolean;
    allowedHosts?: string[];
  } = {}
): { safe: boolean; url?: string; reason?: string } {
  const { allowHttp = false, allowedHosts } = options;
  if (!rawUrl || typeof rawUrl !== 'string') {
    return { safe: false, reason: 'URL is empty.' };
  }

  const trimmed = rawUrl.trim();
  if (!trimmed || /[\u0000-\u001F\u007F]/.test(trimmed)) {
    return { safe: false, reason: 'URL contains invalid control characters.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { safe: false, reason: 'Malformed URL.' };
  }

  const allowedProtocols = allowHttp ? new Set(['https:', 'http:']) : new Set(['https:']);
  if (!allowedProtocols.has(parsed.protocol)) {
    return { safe: false, reason: `Protocol "${parsed.protocol}" is not allowed.` };
  }

  if (parsed.username || parsed.password) {
    return { safe: false, reason: 'Embedded URL credentials are not permitted.' };
  }

  if (isPrivateOrRestrictedHostname(parsed.hostname)) {
    return { safe: false, reason: 'Requests to loopback, private, or metadata addresses are blocked.' };
  }

  if (allowedHosts && allowedHosts.length > 0) {
    const normalizedHost = parsed.hostname.toLowerCase();
    const matched = allowedHosts.some((allowed) => {
      const rule = allowed.toLowerCase();
      if (rule.startsWith('*.')) {
        const suffix = rule.slice(1); // ".supabase.co"
        return normalizedHost.endsWith(suffix) && normalizedHost.length > suffix.length;
      }
      return normalizedHost === rule;
    });
    if (!matched) {
      return { safe: false, reason: `Host "${parsed.hostname}" is not in the approved allowlist.` };
    }
  }

  return { safe: true, url: parsed.href };
}

function startsWithBytes(bytes: Uint8Array, signature: number[], offset = 0): boolean {
  if (bytes.length < offset + signature.length) return false;
  for (let i = 0; i < signature.length; i++) {
    if (bytes[offset + i] !== signature[i]) return false;
  }
  return true;
}

/**
 * Verifies actual binary magic bytes (file header signature) against the declared extension.
 * Prevents renamed scripts/executables (e.g., HTML or EXE renamed to .png or .pdf) from uploading.
 */
export function verifyFileMagicBytes(
  bytes: Uint8Array,
  extension: string
): { valid: boolean; detected?: string; error?: string } {
  const ext = (extension || '').trim().toLowerCase().replace(/^\./, '');
  if (!bytes || bytes.length === 0) {
    return { valid: false, error: 'Uploaded file is empty.' };
  }

  // Always reject ELF / Windows PE executables regardless of extension
  if (startsWithBytes(bytes, [0x4d, 0x5a]) || startsWithBytes(bytes, [0x7f, 0x45, 0x4c, 0x46])) {
    return { valid: false, detected: 'executable', error: 'Executable binary payloads are blocked.' };
  }

  switch (ext) {
    case 'png':
      return startsWithBytes(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
        ? { valid: true, detected: 'image/png' }
        : { valid: false, error: 'File contents do not match a valid PNG signature.' };
    case 'jpg':
    case 'jpeg':
      return startsWithBytes(bytes, [0xff, 0xd8, 0xff])
        ? { valid: true, detected: 'image/jpeg' }
        : { valid: false, error: 'File contents do not match a valid JPEG signature.' };
    case 'gif':
      return startsWithBytes(bytes, [0x47, 0x49, 0x46, 0x38])
        ? { valid: true, detected: 'image/gif' }
        : { valid: false, error: 'File contents do not match a valid GIF signature.' };
    case 'webp':
      return startsWithBytes(bytes, [0x52, 0x49, 0x46, 0x46], 0) &&
        startsWithBytes(bytes, [0x57, 0x45, 0x42, 0x50], 8)
        ? { valid: true, detected: 'image/webp' }
        : { valid: false, error: 'File contents do not match a valid WebP signature.' };
    case 'avif':
    case 'mp4':
    case 'mov':
    case 'm4v':
      // ISO Base Media File Format: "ftyp" at byte offset 4
      return startsWithBytes(bytes, [0x66, 0x74, 0x79, 0x70], 4)
        ? { valid: true, detected: 'iso-bmff' }
        : { valid: false, error: `File contents do not match a valid .${ext} media container.` };
    case 'webm':
      return startsWithBytes(bytes, [0x1a, 0x45, 0xdf, 0xa3])
        ? { valid: true, detected: 'video/webm' }
        : { valid: false, error: 'File contents do not match a valid WebM container.' };
    case 'pdf':
      return startsWithBytes(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])
        ? { valid: true, detected: 'application/pdf' }
        : { valid: false, error: 'File contents do not match a valid PDF header.' };
    case 'zip':
    case 'apk':
    case 'docx':
      return startsWithBytes(bytes, [0x50, 0x4b, 0x03, 0x04]) ||
        startsWithBytes(bytes, [0x50, 0x4b, 0x05, 0x06])
        ? { valid: true, detected: 'application/zip' }
        : { valid: false, error: `File contents do not match a valid .${ext} ZIP archive signature.` };
    case 'doc':
      return startsWithBytes(bytes, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])
        ? { valid: true, detected: 'application/msword' }
        : { valid: false, error: 'File contents do not match a valid Microsoft Word (.doc) signature.' };
    case 'svg': {
      const head = new TextDecoder('utf-8', { fatal: false }).decode(bytes.slice(0, 512)).trim();
      if (!head.includes('<svg') && !head.startsWith('<?xml')) {
        return { valid: false, error: 'File contents do not appear to be valid SVG XML.' };
      }
      return { valid: true, detected: 'image/svg+xml' };
    }
    case 'txt':
    case 'csv': {
      // Reject binary null bytes inside text/CSV uploads
      const sampleLen = Math.min(bytes.length, 512);
      for (let i = 0; i < sampleLen; i++) {
        if (bytes[i] === 0x00) {
          return { valid: false, error: `Binary data detected inside .${ext} text upload.` };
        }
      }
      return { valid: true, detected: `text/${ext}` };
    }
    default:
      return { valid: false, error: `No verified content signature rule for ".${ext}".` };
  }
}

/**
 * Pure sliding-window action rate limiter for public forms, client sign-in, and inquiries.
 */
export function evaluateSlidingWindowRateLimit(
  timestamps: number[],
  maxRequests: number,
  windowMs: number,
  nowMs: number = Date.now()
): {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
  nextTimestamps: number[];
} {
  const cutoff = nowMs - windowMs;
  const recent = timestamps.filter((ts) => ts > cutoff);
  if (recent.length >= maxRequests) {
    const oldest = recent[0] ?? nowMs;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - nowMs) / 1000));
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds,
      nextTimestamps: recent,
    };
  }
  const nextTimestamps = [...recent, nowMs];
  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - nextTimestamps.length),
    retryAfterSeconds: 0,
    nextTimestamps,
  };
}

export function consumeBrowserActionRateLimit(
  bucketKey: string,
  maxRequests: number,
  windowMs: number,
  nowMs: number = Date.now()
): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  if (typeof window === 'undefined') {
    return { allowed: true, remaining: maxRequests - 1, retryAfterSeconds: 0 };
  }
  const storageKey = `nitrox_rl_${bucketKey}`;
  let existing: number[] = [];
  try {
    const raw = window.sessionStorage.getItem(storageKey);
    const parsed = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) {
      existing = parsed.filter((v): v is number => typeof v === 'number');
    }
  } catch {
    existing = [];
  }
  const result = evaluateSlidingWindowRateLimit(existing, maxRequests, windowMs, nowMs);
  try {
    window.sessionStorage.setItem(storageKey, JSON.stringify(result.nextTimestamps));
  } catch {
    // ignore storage quota errors
  }
  return {
    allowed: result.allowed,
    remaining: result.remaining,
    retryAfterSeconds: result.retryAfterSeconds,
  };
}

export interface ApiEndpointInventoryItem {
  resource: string;
  kind: 'Table' | 'RPC' | 'Storage Bucket' | 'Auth Flow';
  accessBoundary: 'Public Read' | 'Authenticated Client' | 'All 4 Admins' | 'Super Admin Only';
  protection: string;
}

/**
 * Complete API, RPC, and Storage endpoint inventory for the NITROX Technology platform.
 */
export const NITROX_API_ENDPOINT_INVENTORY: readonly ApiEndpointInventoryItem[] = [
  {
    resource: 'public.projects / public.services / public.team_members / public.site_settings',
    kind: 'Table',
    accessBoundary: 'Public Read',
    protection: 'RLS published-only SELECT; write operations restricted to authorized Admin roles.',
  },
  {
    resource: 'public.site_languages / public.promotional_campaigns',
    kind: 'Table',
    accessBoundary: 'Public Read',
    protection: 'RLS enabled-only SELECT; Super Admin exclusive write/manage policies.',
  },
  {
    resource: 'public.service_orders / public.specialist_bookings',
    kind: 'Table',
    accessBoundary: 'Authenticated Client',
    protection: 'RLS owner-scoped (client_user_id = auth.uid()); server trigger protects pricing & status fields.',
  },
  {
    resource: 'public.contact_enquiries / public.testimonials',
    kind: 'Table',
    accessBoundary: 'Authenticated Client',
    protection: 'Honeypot + rate-limited intake; reviews gated to clients with Completed orders; unpublished until approved.',
  },
  {
    resource: 'public.agency_admin_roles / public.activity_logs / public.admin_auth_events',
    kind: 'Table',
    accessBoundary: 'Super Admin Only',
    protection: 'UUID-bound RBAC; anti-escalation trigger; append-only tamper-evident auth audit log.',
  },
  {
    resource: 'public.can_access_admin_module() / public.is_nitrox_super_admin()',
    kind: 'RPC',
    accessBoundary: 'All 4 Admins',
    protection: 'SECURITY DEFINER with fixed search_path; ignores client user_metadata completely.',
  },
  {
    resource: 'public.verify_nitrox_rls_posture()',
    kind: 'RPC',
    accessBoundary: 'Super Admin Only',
    protection: 'Live PostgreSQL pg_tables + pg_policies inspector restricted to Super Admin.',
  },
  {
    resource: 'storage: website-media / public-assets',
    kind: 'Storage Bucket',
    accessBoundary: 'All 4 Admins',
    protection: 'Public read; double-extension + magic-byte + SVG sanitization + path confinement on upload.',
  },
  {
    resource: 'storage: private-attachments / enquiry-attachments / career-resumes / private-documents',
    kind: 'Storage Bucket',
    accessBoundary: 'Super Admin Only',
    protection: 'Strictly private buckets (public=false); short-lived 180s signed URLs; zero fallback to public buckets.',
  },
  {
    resource: 'Supabase Auth + TOTP MFA (AAL2)',
    kind: 'Auth Flow',
    accessBoundary: 'All 4 Admins',
    protection: 'Progressive 5-attempt lockout, 30-min idle auto-signout, optional TOTP MFA challenge enforcement.',
  },
] as const;

