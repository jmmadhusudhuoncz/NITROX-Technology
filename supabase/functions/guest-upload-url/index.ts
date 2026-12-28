import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const PRIVATE_ATTACHMENTS_BUCKET = 'private-attachments';
const MAX_GUEST_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10 MB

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

const ipRateWindow = new Map<string, number[]>();

function buildCorsHeaders(origin: string | null): Record<string, string> {
  const allowedOrigin =
    origin && (origin.startsWith('https://') || origin.startsWith('http://localhost'))
      ? origin
      : '*';
  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'X-Content-Type-Options': 'nosniff',
  };
}

function getAdminSupabaseClient() {
  const url = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!url || !serviceKey) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.');
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function extractClientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for') || '';
  const first = forwarded.split(',')[0]?.trim();
  return first || req.headers.get('x-real-ip')?.trim() || 'unknown';
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function checkMemoryRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  if (ipRateWindow.size > 2000) {
    for (const [k, list] of ipRateWindow.entries()) {
      const valid = list.filter((ts) => now - ts < windowMs);
      if (valid.length === 0) ipRateWindow.delete(k);
      else ipRateWindow.set(k, valid);
    }
  }
  const prev = (ipRateWindow.get(key) || []).filter((ts) => now - ts < windowMs);
  if (prev.length >= maxRequests) {
    ipRateWindow.set(key, prev);
    return false;
  }
  prev.push(now);
  ipRateWindow.set(key, prev);
  return true;
}

function sanitizeUploadFileName(rawName: unknown): string {
  const base = String(rawName || 'attachment').split(/[/\\]/).pop() || 'attachment';
  return (
    base
      .replace(/[\u0000-\u001F\u007F]/g, '')
      .replace(/\.\.+/g, '.')
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .replace(/^_+/, '')
      .slice(0, 120) || 'attachment'
  );
}

function validateGuestUploadMetadata(input: {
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
      error: `MIME type "${normalizedMime}" does not match extension ".${ext}".`,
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

function decodeBase64Bytes(base64Input: string): Uint8Array | null {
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

function verifyGuestBinaryMagicBytes(
  bytes: Uint8Array,
  extension: string
): { valid: boolean; error?: string } {
  const ext = extension.trim().toLowerCase().replace(/^\./, '');
  if (!bytes || bytes.length === 0) {
    return { valid: false, error: 'File contents are empty.' };
  }

  // Always block Windows PE (.exe/.dll) & Linux ELF binaries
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
        : { valid: false, error: `Uploaded file does not match a valid .${ext} signature.` };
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

function isSafePrivateStoragePath(storagePath: unknown): storagePath is string {
  if (typeof storagePath !== 'string') return false;
  const trimmed = storagePath.trim();
  return (
    trimmed.length > 0 &&
    trimmed.length <= 300 &&
    trimmed.startsWith('guest-requests/') &&
    !trimmed.startsWith('/') &&
    !trimmed.includes('..') &&
    !trimmed.includes('\\') &&
    !/[\u0000-\u001F\u007F]/.test(trimmed)
  );
}

Deno.serve(async (req) => {
  const headers = { ...buildCorsHeaders(req.headers.get('origin')), 'Content-Type': 'application/json' };
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ ok: false, error: 'Method not allowed' }), { status: 405, headers });
  }

  try {
    const body = await req.json();
    const action = body?.action === 'verify' ? 'verify' : 'sign';
    const adminClient = getAdminSupabaseClient();
    const ipHash = await sha256Hex(extractClientIp(req));

    if (action === 'sign') {
      if (!checkMemoryRateLimit(`guest_upload_sign:${ipHash}`, 15, 5 * 60 * 1000)) {
        return new Response(
          JSON.stringify({ ok: false, error: 'Too many upload requests. Please wait a few minutes.' }),
          { status: 429, headers }
        );
      }

      try {
        const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
        const { count } = await adminClient
          .from('guest_upload_tickets')
          .select('*', { count: 'exact', head: true })
          .eq('client_ip_hash', ipHash)
          .gte('created_at', fiveMinutesAgo);
        if (typeof count === 'number' && count >= 15) {
          return new Response(
            JSON.stringify({ ok: false, error: 'Upload rate limit reached. Please wait a few minutes.' }),
            { status: 429, headers }
          );
        }
      } catch {
        // Proceed cleanly if ticket table is not yet created
      }

      const meta = validateGuestUploadMetadata({
        fileName: body?.fileName,
        mimeType: body?.mimeType,
        sizeBytes: body?.sizeBytes,
      });
      if (!meta.valid || !meta.safeName || !meta.extension || !meta.mimeType || !meta.sizeBytes) {
        return new Response(
          JSON.stringify({ ok: false, error: meta.error || 'Invalid attachment metadata.' }),
          { status: 400, headers }
        );
      }

      if (typeof body?.headerBytesBase64 !== 'string' || !body.headerBytesBase64.trim()) {
        return new Response(
          JSON.stringify({ ok: false, error: 'Missing file header signature for verification.' }),
          { status: 400, headers }
        );
      }
      const headerBytes = decodeBase64Bytes(body.headerBytesBase64);
      if (!headerBytes || headerBytes.length === 0) {
        return new Response(JSON.stringify({ ok: false, error: 'Invalid file header bytes.' }), {
          status: 400,
          headers,
        });
      }
      const magicCheck = verifyGuestBinaryMagicBytes(headerBytes, meta.extension);
      if (!magicCheck.valid) {
        return new Response(JSON.stringify({ ok: false, error: magicCheck.error }), { status: 400, headers });
      }

      const dayFolder = new Date().toISOString().slice(0, 10);
      const storagePath = `guest-requests/${dayFolder}/${crypto.randomUUID()}-${meta.safeName}`;

      const { data, error } = await adminClient.storage
        .from(PRIVATE_ATTACHMENTS_BUCKET)
        .createSignedUploadUrl(storagePath);

      if (error || !data?.signedUrl || !data?.token) {
        return new Response(
          JSON.stringify({
            ok: false,
            error: error?.message || 'Unable to generate temporary upload authorization.',
          }),
          { status: 502, headers }
        );
      }

      const expiresAt = new Date(Date.now() + 120 * 1000).toISOString();
      try {
        await adminClient.from('guest_upload_tickets').insert({
          storage_path: storagePath,
          original_file_name: meta.safeName,
          mime_type: meta.mimeType,
          file_size_bytes: meta.sizeBytes,
          client_ip_hash: ipHash,
          status: 'issued',
          expires_at: expiresAt,
        });
      } catch {
        // Non-fatal
      }

      return new Response(
        JSON.stringify({
          ok: true,
          bucket: PRIVATE_ATTACHMENTS_BUCKET,
          storagePath,
          signedUrl: data.signedUrl,
          token: data.token,
          fileName: meta.safeName,
          mimeType: meta.mimeType,
          fileSizeBytes: meta.sizeBytes,
          expiresInSeconds: 120,
        }),
        { status: 200, headers }
      );
    }

    // action === 'verify': Verify actual stored object size & binary signature before linking
    if (!checkMemoryRateLimit(`guest_upload_verify:${ipHash}`, 25, 5 * 60 * 1000)) {
      return new Response(
        JSON.stringify({ ok: false, error: 'Too many verification requests. Please wait a few minutes.' }),
        { status: 429, headers }
      );
    }

    const storagePath = body?.storagePath;
    if (!isSafePrivateStoragePath(storagePath)) {
      return new Response(JSON.stringify({ ok: false, error: 'Invalid attachment storage path.' }), {
        status: 400,
        headers,
      });
    }

    const metaCheck = validateGuestUploadMetadata({
      fileName: body?.fileName || storagePath.split('/').pop(),
      mimeType: body?.mimeType || '',
      sizeBytes: 1,
    });
    if (!metaCheck.valid || !metaCheck.extension || !metaCheck.safeName || !metaCheck.mimeType) {
      return new Response(JSON.stringify({ ok: false, error: metaCheck.error || 'Invalid attachment type.' }), {
        status: 400,
        headers,
      });
    }

    const { data: blob, error: dlErr } = await adminClient.storage
      .from(PRIVATE_ATTACHMENTS_BUCKET)
      .download(storagePath);

    if (dlErr || !blob) {
      return new Response(
        JSON.stringify({ ok: false, error: 'Uploaded file could not be verified in private storage.' }),
        { status: 400, headers }
      );
    }

    const buf = new Uint8Array(await blob.arrayBuffer());
    if (buf.length <= 0 || buf.length > MAX_GUEST_ATTACHMENT_BYTES) {
      await adminClient.storage.from(PRIVATE_ATTACHMENTS_BUCKET).remove([storagePath]);
      try {
        await adminClient
          .from('guest_upload_tickets')
          .update({ status: 'rejected', rejection_reason: 'Invalid uploaded file size.' })
          .eq('storage_path', storagePath);
      } catch {
        // ignore
      }
      return new Response(
        JSON.stringify({ ok: false, error: 'Uploaded attachment is empty or exceeds the 10 MB limit.' }),
        { status: 400, headers }
      );
    }

    const serverMagic = verifyGuestBinaryMagicBytes(buf.slice(0, 512), metaCheck.extension);
    if (!serverMagic.valid) {
      await adminClient.storage.from(PRIVATE_ATTACHMENTS_BUCKET).remove([storagePath]);
      try {
        await adminClient
          .from('guest_upload_tickets')
          .update({ status: 'rejected', rejection_reason: serverMagic.error || 'Magic-byte mismatch.' })
          .eq('storage_path', storagePath);
      } catch {
        // ignore
      }
      return new Response(
        JSON.stringify({ ok: false, error: serverMagic.error || 'Uploaded attachment failed content verification.' }),
        { status: 400, headers }
      );
    }

    try {
      await adminClient
        .from('guest_upload_tickets')
        .update({
          status: 'verified',
          file_size_bytes: buf.length,
          verified_at: new Date().toISOString(),
        })
        .eq('storage_path', storagePath);
    } catch {
      // ignore
    }

    return new Response(
      JSON.stringify({
        ok: true,
        verified: true,
        bucket: PRIVATE_ATTACHMENTS_BUCKET,
        storagePath,
        fileName: metaCheck.safeName,
        mimeType: metaCheck.mimeType,
        fileSizeBytes: buf.length,
      }),
      { status: 200, headers }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to process attachment authorization.',
      }),
      { status: 500, headers }
    );
  }
});
