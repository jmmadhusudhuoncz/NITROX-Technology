import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ADMIN_MAX_FAILED_LOGIN_ATTEMPTS,
  NITROX_API_ENDPOINT_INVENTORY,
  computeNextLoginFailureRecord,
  escapePostgrestLikePattern,
  evaluateLoginRateLimitState,
  evaluateSlidingWindowRateLimit,
  sanitizeEmailForPostgrestFilter,
  sanitizeNavigationUrl,
  sanitizeOrderCodeForQuery,
  sanitizeStoragePathSegment,
  validateOutboundHttpUrl,
  validateStrongPassword,
  verifyFileMagicBytes,
} from './securityHardening';
import { validateUploadFileSecurity } from './storageHelper';

test('sanitizeNavigationUrl blocks XSS schemes and protocol-relative open redirects', () => {
  assert.equal(sanitizeNavigationUrl('javascript:alert(1)', { allowExternal: true }), null);
  assert.equal(sanitizeNavigationUrl('  JaVaScRiPt:alert(document.cookie)', { allowExternal: true }), null);
  assert.equal(sanitizeNavigationUrl('data:text/html,<script>alert(1)</script>', { allowExternal: true }), null);
  assert.equal(sanitizeNavigationUrl('vbscript:msgbox(1)', { allowExternal: true }), null);
  assert.equal(sanitizeNavigationUrl('//evil.example.com/phish', { allowExternal: true }), null);
  assert.equal(sanitizeNavigationUrl('/\\evil.example.com', { allowExternal: true }), null);

  // External links rejected unless allowExternal is true
  assert.equal(sanitizeNavigationUrl('https://nitrox.example.com', { allowExternal: false }), null);
  assert.equal(
    sanitizeNavigationUrl('https://nitrox.example.com/docs', { allowExternal: true }),
    'https://nitrox.example.com/docs'
  );
  assert.equal(sanitizeNavigationUrl('/projects/formulax-pro'), '/projects/formulax-pro');
  assert.equal(sanitizeNavigationUrl('#section-contact'), '#section-contact');
});

test('validateStrongPassword enforces 10+ chars with upper, lower, digit, and symbol', () => {
  assert.equal(validateStrongPassword('weak').valid, false);
  assert.equal(validateStrongPassword('alllowercase123!').valid, false);
  assert.equal(validateStrongPassword('NoNumbersHere!').valid, false);
  assert.equal(validateStrongPassword('NoSymbols1234').valid, false);
  assert.equal(validateStrongPassword('Nitrox#2026Secure!').valid, true);
});

test('admin login brute-force rate limiter triggers progressive lockout after 5 failed attempts', () => {
  let rec = null;
  const t0 = 1_700_000_000_000;

  for (let i = 1; i < ADMIN_MAX_FAILED_LOGIN_ATTEMPTS; i++) {
    rec = computeNextLoginFailureRecord(rec, 'attacker@example.com', t0 + i * 1000);
    const status = evaluateLoginRateLimitState(rec, t0 + i * 1000);
    assert.equal(status.allowed, true);
  }

  // 5th failure locks account for 60s
  rec = computeNextLoginFailureRecord(rec, 'attacker@example.com', t0 + 5000);
  const locked = evaluateLoginRateLimitState(rec, t0 + 5000);
  assert.equal(locked.allowed, false);
  assert.equal(locked.retryAfterSeconds, 60);

  // After 61s lockout lifts
  const unlocked = evaluateLoginRateLimitState(rec, t0 + 66_000);
  assert.equal(unlocked.allowed, true);
});

test('sanitizeStoragePathSegment prevents directory traversal', () => {
  const cleaned = sanitizeStoragePathSegment('../../etc/passwd');
  assert.equal(cleaned.includes('..'), false);
  assert.equal(cleaned.includes('/'), false);
  assert.equal(cleaned.includes('\\'), false);
});

test('PostgREST filter & LIKE helpers block filter injection and escape wildcard characters', () => {
  // Filter injection payloads attempting to break out of PostgREST .or(...) expressions
  assert.equal(
    sanitizeEmailForPostgrestFilter('victim@example.com,client_user_id.neq.00000000-0000-0000-0000-000000000000'),
    null
  );
  assert.equal(sanitizeEmailForPostgrestFilter('a@b.com),or(id.neq.0'), null);
  assert.equal(sanitizeEmailForPostgrestFilter('admin@nitrox.io" OR 1=1'), null);
  assert.equal(sanitizeEmailForPostgrestFilter('client@example.com'), 'client@example.com');

  // Strict order code allowlist rejects SQL/PostgREST metacharacters
  assert.equal(sanitizeOrderCodeForQuery("NTX-1001' OR '1'='1"), null);
  assert.equal(sanitizeOrderCodeForQuery('NTX-1001,id.neq.0'), null);
  assert.equal(sanitizeOrderCodeForQuery('ntx-2026_001'), 'NTX-2026_001');

  // Wildcard characters are escaped literally
  assert.equal(escapePostgrestLikePattern('user_100%\\test'), 'user\\_100\\%\\\\test');
});

test('validateOutboundHttpUrl blocks loopback, RFC 1918 private IPs, cloud metadata, numeric bypasses, and unsafe schemes', () => {
  const blockedUrls = [
    'http://169.254.169.254/latest/meta-data/',
    'https://169.254.169.254/latest/meta-data/iam/',
    'https://metadata.google.internal/computeMetadata/v1/',
    'https://127.0.0.1/admin',
    'http://localhost:3000/api',
    'https://10.0.0.5/internal',
    'https://172.16.0.1/internal',
    'https://192.168.1.10/router',
    'https://[::1]/loopback',
    'https://[fe80::1]/link-local',
    'https://2130706433/numeric-ip',
    'https://0x7f000001/hex-ip',
    'https://user:secret@example.com/file.pdf',
    'http://yoazcgwmbxsswtsyuhug.supabase.co/storage/v1/object/public/website-media/a.png',
    'javascript:alert(1)',
    'file:///etc/passwd',
  ];

  for (const url of blockedUrls) {
    assert.equal(
      validateOutboundHttpUrl(url, { allowHttp: false }).safe,
      false,
      `Expected outbound URL to be blocked: ${url}`
    );
  }

  // Legitimate public HTTPS Supabase storage URL passes
  const safeRes = validateOutboundHttpUrl(
    'https://yoazcgwmbxsswtsyuhug.supabase.co/storage/v1/object/public/website-media/projects/hero.webp',
    { allowHttp: false, allowedHosts: ['*.supabase.co'] }
  );
  assert.equal(safeRes.safe, true);

  // Disallowed host rejected when allowlist is supplied
  const wrongHost = validateOutboundHttpUrl('https://untrusted.example.com/file.webp', {
    allowHttp: false,
    allowedHosts: ['*.supabase.co'],
  });
  assert.equal(wrongHost.safe, false);
});

test('verifyFileMagicBytes blocks disguised executables and mismatched file headers while accepting authentic signatures', () => {
  // Windows PE (MZ) and Linux ELF binaries disguised as .png or .pdf
  assert.equal(verifyFileMagicBytes(new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03]), 'png').valid, false);
  assert.equal(verifyFileMagicBytes(new Uint8Array([0x7f, 0x45, 0x4c, 0x46, 0x02]), 'pdf').valid, false);

  // HTML script payload disguised as .pdf or .jpg
  const fakeHtml = new TextEncoder().encode('<!DOCTYPE html><script>alert(1)</script>');
  assert.equal(verifyFileMagicBytes(fakeHtml, 'pdf').valid, false);
  assert.equal(verifyFileMagicBytes(fakeHtml, 'jpg').valid, false);

  // Empty buffer rejected
  assert.equal(verifyFileMagicBytes(new Uint8Array([]), 'png').valid, false);

  // Authentic PNG, JPEG, WebP, PDF, ZIP, and SVG headers pass
  assert.equal(
    verifyFileMagicBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), 'png').valid,
    true
  );
  assert.equal(verifyFileMagicBytes(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), 'jpeg').valid, true);
  assert.equal(
    verifyFileMagicBytes(
      new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50]),
      'webp'
    ).valid,
    true
  );
  assert.equal(verifyFileMagicBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]), 'pdf').valid, true);
  assert.equal(verifyFileMagicBytes(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]), 'zip').valid, true);
  assert.equal(
    verifyFileMagicBytes(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>'), 'svg').valid,
    true
  );
});

test('validateUploadFileSecurity rejects double-extension payloads and blocks SVG uploads in private buckets', () => {
  assert.equal(validateUploadFileSecurity('shell.php.png', 'image/png').valid, false);
  assert.equal(validateUploadFileSecurity('xss.html.jpg', 'image/jpeg').valid, false);
  assert.equal(validateUploadFileSecurity('script.js.webp', 'image/webp').valid, false);
  assert.equal(validateUploadFileSecurity('dropper.exe.pdf', 'application/pdf', true).valid, false);
  assert.equal(validateUploadFileSecurity('vector.svg', 'image/svg+xml', true).valid, false);

  // Clean names pass
  assert.equal(validateUploadFileSecurity('project.v2.banner.webp', 'image/webp', false).valid, true);
  assert.equal(validateUploadFileSecurity('client-brief.pdf', 'application/pdf', true).valid, true);
});

test('evaluateSlidingWindowRateLimit throttles bursts and resets after window expiration', () => {
  const windowMs = 60_000;
  let stamps: number[] = [];
  const t0 = 1_700_000_000_000;

  for (let i = 0; i < 3; i++) {
    const res = evaluateSlidingWindowRateLimit(stamps, 3, windowMs, t0 + i * 1000);
    assert.equal(res.allowed, true);
    stamps = res.nextTimestamps;
  }

  // 4th request within 60s window is blocked
  const blocked = evaluateSlidingWindowRateLimit(stamps, 3, windowMs, t0 + 5_000);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);
  assert.ok(blocked.retryAfterSeconds > 0);

  // After window elapses, requests are allowed again
  const allowedAgain = evaluateSlidingWindowRateLimit(stamps, 3, windowMs, t0 + 65_000);
  assert.equal(allowedAgain.allowed, true);
});

test('API endpoint inventory and Migration 027 enforce RLS verification, anti-escalation, and private storage hardening', () => {
  assert.ok(NITROX_API_ENDPOINT_INVENTORY.length >= 10);
  assert.ok(
    NITROX_API_ENDPOINT_INVENTORY.some((item) => item.resource.includes('verify_nitrox_rls_posture'))
  );

  const sql027 = readFileSync(
    resolve(process.cwd(), 'supabase/migrations/027_advanced_security_audit_and_rls_verification.sql'),
    'utf8'
  );
  const executableSql = sql027
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n')
    .toLowerCase();

  assert.ok(sql027.includes('CREATE OR REPLACE FUNCTION public.verify_nitrox_rls_posture()'));
  assert.ok(sql027.includes('CREATE OR REPLACE FUNCTION public.prevent_admin_role_privilege_escalation()'));
  assert.ok(sql027.includes('trg_027_prevent_admin_role_escalation'));
  assert.ok(sql027.includes('ENABLE ROW LEVEL SECURITY'));
  assert.ok(sql027.includes('SET public = false'));
  assert.ok(sql027.includes("'mfa_verified'"));
  assert.ok(sql027.includes("'backup_exported'"));
  // Executable SQL must never trust client-mutable user_metadata or embed service_role bypasses
  assert.equal(executableSql.includes('raw_user_meta_data'), false);
  assert.equal(executableSql.includes('user_metadata'), false);
  assert.equal(executableSql.includes('service_role'), false);
});
