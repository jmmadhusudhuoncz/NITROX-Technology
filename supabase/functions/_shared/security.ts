import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

export const PRIVATE_ATTACHMENTS_BUCKET = 'private-attachments';
export const MAX_GUEST_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10 MB

const ALLOWED_EXTENSION_MIMES: Record<string, string[]> = {
  pdf: ['application/pdf'],
  png: ['image/png'],
  jpg: ['image/jpeg'],
  jpeg: ['image/jpeg'],
  webp: ['image/webp'],
  txt: ['text/plain'],
  doc: ['application/msword'],
  docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  zip: ['application/zip', 'application/x-zip-compressed'],
};

const BLOCKED_EXTENSIONS = new Set([
  'html',
  'htm',
  'svg',
  'js',
  'mjs',
  'cjs',
  'ts',
  'jsx',
  'tsx',
  'php',
  'exe',
  'dll',
  'bat',
  'cmd',
  'sh',
  'ps1',
  'msi',
  'dmg',
  'apk',
  'jar',
  'xml',
]);

export function getAdminSupabaseClient() {
  const url = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!url || !serviceKey) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in Edge Function environment.');
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function cleanText(value: unknown, maxLen = 4000): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<\/?[^>]+(>|$)/g, '')
    .trim()
    .slice(0, maxLen);
}

export function isAllowedOutboundHost(urlString: string, expectedHosts: string[]): boolean {
  try {
    const parsed = new URL(urlString);
    if (parsed.protocol !== 'https:') return false;
    return expectedHosts.some((h) => parsed.hostname === h || parsed.hostname.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function timingSafeEqualStr(a: string, b: string): boolean {
  const maxLen = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < maxLen; i++) {
    diff |= (i < a.length ? a.charCodeAt(i) : 0) ^ (i < b.length ? b.charCodeAt(i) : 0);
  }
  return diff === 0;
}

export async function verifyAdminRequest(req: Request): Promise<{ ok: boolean; userId?: string; email?: string }> {
  const authHeader = req.headers.get('authorization') || '';
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!token) return { ok: false };

  const adminClient = getAdminSupabaseClient();
  const { data: userData, error } = await adminClient.auth.getUser(token);
  if (error || !userData?.user) return { ok: false };

  const { data: roleRow } = await adminClient
    .from('agency_admin_roles')
    .select('role, is_active')
    .eq('user_id', userData.user.id)
    .eq('is_active', true)
    .maybeSingle();

  if (!roleRow) return { ok: false };
  return { ok: true, userId: userData.user.id, email: userData.user.email };
}

export function extractClientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for') || '';
  const first = forwarded.split(',')[0]?.trim();
  return first || req.headers.get('x-real-ip')?.trim() || 'unknown';
}

export function sanitizeUploadFileName(rawName: unknown): string {
  const base = String(rawName || 'attachment')
    .split(/[/\\]/)
    .pop() || 'attachment';
  return base
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\.\.+/g, '.')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/^_+/, '')
    .slice(0, 120) || 'attachment';
}

export function validateGuestUploadMetadata(input: {
  fileName: unknown;
  mimeType: unknown;
  sizeBytes: unknown;
}): {
  valid: boolean;
  safeName?: string;
  extension?: string;
  mimeType?: string;
  sizeBytes?: number;
  error?: string;
} {
  const rawName = String(input.fileName || '').trim();
  if (!rawName || rawName.includes('..') || rawName.includes('/') || rawName.includes('\\')) {
    return { valid: false, error: 'Invalid file name.' };
  }
  const safeName = sanitizeUploadFileName(rawName);
  const dotIdx = safeName.lastIndexOf('.');
  const ext = dotIdx >= 0 ? safeName.slice(dotIdx + 1).toLowerCase() : '';
  if (!ext || BLOCKED_EXTENSIONS.has(ext) || !(ext in ALLOWED_EXTENSION_MIMES)) {
    return {
      valid: false,
      error: `Unsupported file type ".${ext || 'unknown'}". Allowed: PDF, PNG, JPG, WEBP, TXT, DOC, DOCX, ZIP.`,
    };
  }

  const normalizedMime = String(input.mimeType || '').trim().toLowerCase();
  const allowedMimes = ALLOWED_EXTENSION_MIMES[ext];
  if (normalizedMime && !allowedMimes.includes(normalizedMime)) {
    return {
      valid: false,
      error: `MIME type "${normalizedMime}" does not match file extension ".${ext}".`,
    };
  }

  const sizeBytes = Number(input.sizeBytes);
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    return { valid: false, error: 'Attachment appears to be empty.' };
  }
  if (sizeBytes > MAX_GUEST_ATTACHMENT_BYTES) {
    return { valid: false, error: 'Attachment exceeds the 10 MB maximum upload limit.' };
  }

  return {
    valid: true,
    safeName,
    extension: ext,
    mimeType: normalizedMime || allowedMimes[0],
    sizeBytes: Math.round(sizeBytes),
  };
}

function startsWithBytes(bytes: Uint8Array, sig: number[], offset = 0): boolean {
  if (bytes.length < offset + sig.length) return false;
  for (let i = 0; i < sig.length; i++) {
    if (bytes[offset + i] !== sig[i]) return false;
  }
  return true;
}

export function verifyGuestBinaryMagicBytes(
  bytes: Uint8Array,
  extension: string
): { valid: boolean; error?: string } {
  const ext = extension.trim().toLowerCase().replace(/^\./, '');
  if (!bytes || bytes.length === 0) {
    return { valid: false, error: 'File contents are empty.' };
  }

  // Always block Windows PE (.exe/.dll) & Linux ELF executables
  if (startsWithBytes(bytes, [0x4d, 0x5a]) || startsWithBytes(bytes, [0x7f, 0x45, 0x4c, 0x46])) {
    return { valid: false, error: 'Executable payloads are blocked.' };
  }

  switch (ext) {
    case 'pdf':
      return startsWithBytes(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])
        ? { valid: true }
        : { valid: false, error: 'Uploaded file does not have a valid PDF signature.' };
    case 'png':
      return startsWithBytes(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
        ? { valid: true }
        : { valid: false, error: 'Uploaded file does not have a valid PNG signature.' };
    case 'jpg':
    case 'jpeg':
      return startsWithBytes(bytes, [0xff, 0xd8, 0xff])
        ? { valid: true }
        : { valid: false, error: 'Uploaded file does not have a valid JPEG signature.' };
    case 'webp':
      return startsWithBytes(bytes, [0x52, 0x49, 0x46, 0x46], 0) &&
        startsWithBytes(bytes, [0x57, 0x45, 0x42, 0x50], 8)
        ? { valid: true }
        : { valid: false, error: 'Uploaded file does not have a valid WebP signature.' };
    case 'docx':
    case 'zip':
      return startsWithBytes(bytes, [0x50, 0x4b, 0x03, 0x04]) ||
        startsWithBytes(bytes, [0x50, 0x4b, 0x05, 0x06])
        ? { valid: true }
        : { valid: false, error: `Uploaded file does not match a valid .${ext} archive signature.` };
    case 'doc':
      return startsWithBytes(bytes, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])
        ? { valid: true }
        : { valid: false, error: 'Uploaded file does not match a valid Word (.doc) signature.' };
    case 'txt': {
      const limit = Math.min(bytes.length, 512);
      for (let i = 0; i < limit; i++) {
        if (bytes[i] === 0x00) {
          return { valid: false, error: 'Binary null bytes are not allowed inside text files.' };
        }
      }
      const headLower = new TextDecoder('utf-8', { fatal: false })
        .decode(bytes.slice(0, 512))
        .trimStart()
        .toLowerCase();
      if (
        headLower.startsWith('<!doctype html') ||
        headLower.startsWith('<html') ||
        headLower.startsWith('<script') ||
        headLower.startsWith('<svg')
      ) {
        return { valid: false, error: 'HTML/SVG scripts cannot be uploaded as text attachments.' };
      }
      return { valid: true };
    }
    default:
      return { valid: false, error: 'Unsupported file format.' };
  }
}

export function decodeBase64Bytes(base64Input: string): Uint8Array | null {
  try {
    const clean = base64Input.includes(',') ? base64Input.split(',')[1] : base64Input;
    const bin = atob(clean.trim());
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

export function isSafePrivateStoragePath(
  storagePath: unknown,
  allowedPrefixes: readonly string[]
): storagePath is string {
  if (typeof storagePath !== 'string') return false;
  const trimmed = storagePath.trim();
  if (
    !trimmed ||
    trimmed.length > 300 ||
    trimmed.startsWith('/') ||
    trimmed.includes('..') ||
    trimmed.includes('\\') ||
    /[\u0000-\u001F\u007F]/.test(trimmed)
  ) {
    return false;
  }
  return allowedPrefixes.some((prefix) => trimmed.startsWith(prefix));
}
