import { supabase, isSupabaseConfigured } from '../lib/supabase';
import {
  generateOptimizedWebpThumbnail,
  generateVideoPosterFile,
  optimizeImageForUpload,
} from './mediaOptimization';
import {
  isRemovedDemoAssetPath,
  stripRemovedDemoAssetUrl,
} from '../data/optimizedMediaManifest';
export { isRemovedDemoAssetPath, stripRemovedDemoAssetUrl };
import {
  validateOutboundHttpUrl,
  verifyFileMagicBytes,
} from './securityHardening';
import { validateAndSanitizeSvg } from './svgSanitizer';

/**
 * Canonical public Supabase Storage bucket for NITROX website images, videos,
 * and approved public media files.
 */
export const WEBSITE_MEDIA_BUCKET = 'website-media' as const;

/**
 * Legacy non-existent bucket IDs that should always map to `website-media`.
 */
const LEGACY_NONEXISTENT_PUBLIC_BUCKETS = new Set<string>([
  'project-covers',
  'project-gallery',
  'project-videos',
  'project-downloads',
  'technology-icons',
  'site-videos',
  'certificates',
]);

export const PRIVATE_BUCKET_IDS = new Set<string>([
  'private-attachments',
  'enquiry-attachments',
  'career-resumes',
  'private-documents',
]);

/**
 * Verified live public buckets on `yoazcgwmbxsswtsyuhug.supabase.co`.
 * `website-media` is always first.
 */
export const PUBLIC_MEDIA_BUCKET_FALLBACKS: readonly string[] = [
  WEBSITE_MEDIA_BUCKET,
  'public-assets',
  'project-assets',
  'design-library',
  'model-library',
] as const;

/**
 * Strictly isolated private buckets — NEVER falls back to any public bucket.
 */
export const PRIVATE_ATTACHMENT_BUCKET_FALLBACKS: readonly string[] = [
  'private-attachments',
  'enquiry-attachments',
  'private-documents',
] as const;

export interface StorageUploadOptions {
  preferredBucket?: string;
  folder?: string;
  isPrivate?: boolean;
  maxSizeMb?: number;
  allowDataUrlFallbackMaxKb?: number;
  /**
   * @deprecated Storage cleanup must run ONLY after database commit + reference check.
   */
  previousUrlToReplace?: string | null;
  /** Generate a companion WebP thumbnail/poster alongside the preserved original file. */
  generateThumbnail?: boolean;
}

export interface StorageUploadResult {
  success: boolean;
  publicUrl?: string;
  thumbnailUrl?: string;
  storagePath?: string;
  bucketUsed?: string;
  usedInlineFallback?: boolean;
  replacedPreviousMedia?: boolean;
  error?: string;
}

const resolvedPublicUrlCache = new Map<string, string>();
const signedUrlCache = new Map<string, { url: string; expiresAt: number }>();

/**
 * Clears all memoized public and signed Storage URLs after uploads, replacements, or deletes.
 */
export function clearResolvedMediaUrlCache(): void {
  resolvedPublicUrlCache.clear();
  signedUrlCache.clear();
}

/**
 * Verifies that a newly uploaded public Storage URL is actually reachable over HTTP
 * (`200`/`206`) before the Admin Panel confirms upload success.
 */
export async function verifyUploadedMediaReachable(
  publicUrl: string | null | undefined,
  timeoutMs = 5000
): Promise<{ reachable: boolean; status?: number; error?: string }> {
  const url = (publicUrl || '').trim();
  if (!url) {
    return { reachable: false, error: 'Uploaded file URL is empty.' };
  }
  if (url.startsWith('/') || url.startsWith('data:') || url.startsWith('blob:')) {
    return { reachable: true };
  }
  if (typeof fetch === 'undefined') {
    return { reachable: true };
  }

  const outboundCheck = validateOutboundHttpUrl(url, { allowHttp: false });
  if (!outboundCheck.safe || !outboundCheck.url) {
    return {
      reachable: false,
      error: outboundCheck.reason || 'Blocked unsafe or restricted media verification URL.',
    };
  }
  const safeUrl = outboundCheck.url;

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

  try {
    let res = await fetch(safeUrl, {
      method: 'HEAD',
      cache: 'no-store',
      signal: controller?.signal,
    });
    if (res.status === 405 || res.status === 400) {
      res = await fetch(safeUrl, {
        method: 'GET',
        headers: { Range: 'bytes=0-0' },
        cache: 'no-store',
        signal: controller?.signal,
      });
    }
    if (!res.ok && res.status !== 206) {
      return {
        reachable: false,
        status: res.status,
        error: `Uploaded file returned HTTP ${res.status} from Supabase Storage. Check bucket public visibility and Storage policies.`,
      };
    }
    return { reachable: true, status: res.status };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Network error verifying uploaded media.';
    return {
      reachable: false,
      error: `Could not verify uploaded file URL (${msg}).`,
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Returns a short-lived signed URL for private bucket objects with in-memory TTL caching
 * (preserving private permissions and never leaking permanent URLs).
 */
export async function getCachedSignedMediaUrl(
  bucketName: string,
  storagePath: string,
  expiresInSeconds = 180,
  downloadFilename?: string
): Promise<string | null> {
  if (!bucketName || !storagePath || !isSupabaseConfigured || !supabase) {
    return null;
  }

  const isPriv = PRIVATE_BUCKET_IDS.has(bucketName);
  const normalizedBucket = normalizeBucketId(bucketName, isPriv);
  const cleanPath = storagePath.replace(/^\/+/, '');
  const cacheKey = `${normalizedBucket}:${cleanPath}:${downloadFilename || ''}`;
  const now = Date.now();
  const cached = signedUrlCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return cached.url;
  }

  const { data, error } = await supabase.storage
    .from(normalizedBucket)
    .createSignedUrl(
      cleanPath,
      expiresInSeconds,
      downloadFilename ? { download: downloadFilename } : undefined
    );

  if (error || !data?.signedUrl) {
    return null;
  }

  // Keep a 20s expiry safety buffer so cached signed URLs are always valid
  const ttlMs = Math.max(15, expiresInSeconds - 20) * 1000;
  signedUrlCache.set(cacheKey, {
    url: data.signedUrl,
    expiresAt: now + ttlMs,
  });
  return data.signedUrl;
}

/**
 * Normalizes bucket IDs strictly:
 * - Legacy non-existent public buckets route to `website-media`.
 * - Private buckets remain strictly private and never normalize into `website-media`.
 */
export function normalizeBucketId(
  requestedBucket?: string | null,
  isPrivate = false
): string {
  const trimmed = (requestedBucket || '').trim();
  if (!trimmed) {
    return isPrivate ? 'private-attachments' : WEBSITE_MEDIA_BUCKET;
  }
  if (isPrivate) {
    if (PRIVATE_BUCKET_IDS.has(trimmed)) {
      return trimmed;
    }
    return 'private-attachments';
  }
  if (LEGACY_NONEXISTENT_PUBLIC_BUCKETS.has(trimmed)) {
    return WEBSITE_MEDIA_BUCKET;
  }
  return trimmed;
}

const BLOCKED_UPLOAD_EXTENSIONS = new Set<string>([
  'html',
  'htm',
  'xhtml',
  'shtml',
  'js',
  'mjs',
  'cjs',
  'jsx',
  'ts',
  'tsx',
  'php',
  'phtml',
  'php3',
  'php4',
  'php5',
  'sh',
  'bash',
  'zsh',
  'exe',
  'dll',
  'bat',
  'cmd',
  'msi',
  'vbs',
  'ps1',
  'jar',
  'war',
  'py',
  'rb',
  'pl',
  'cgi',
  'swf',
  'scr',
  'com',
]);

const BLOCKED_UPLOAD_MIMES = new Set<string>([
  'text/html',
  'application/xhtml+xml',
  'text/javascript',
  'application/javascript',
  'application/x-javascript',
  'application/x-httpd-php',
  'text/x-php',
  'application/x-sh',
  'application/x-msdownload',
  'application/x-msdos-program',
  'application/x-executable',
  'application/x-dosexec',
]);

const ALLOWED_PUBLIC_EXTENSIONS = new Set<string>([
  'png',
  'jpg',
  'jpeg',
  'webp',
  'svg',
  'gif',
  'avif',
  'mp4',
  'webm',
  'mov',
  'm4v',
  'pdf',
  'zip',
  'apk',
]);

const ALLOWED_PRIVATE_EXTENSIONS = new Set<string>([
  'png',
  'jpg',
  'jpeg',
  'webp',
  'pdf',
  'zip',
  'doc',
  'docx',
  'txt',
  'csv',
]);

const EXTENSION_MIME_PREFIXES: Record<string, string[]> = {
  png: ['image/png'],
  jpg: ['image/jpeg', 'image/jpg'],
  jpeg: ['image/jpeg', 'image/jpg'],
  webp: ['image/webp'],
  svg: ['image/svg+xml'],
  gif: ['image/gif'],
  avif: ['image/avif'],
  mp4: ['video/mp4'],
  webm: ['video/webm', 'audio/webm'],
  mov: ['video/quicktime', 'video/mp4'],
  m4v: ['video/x-m4v', 'video/mp4'],
  pdf: ['application/pdf'],
  zip: ['application/zip', 'application/x-zip-compressed', 'application/octet-stream'],
  apk: ['application/vnd.android.package-archive', 'application/octet-stream', 'application/zip'],
  doc: ['application/msword'],
  docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  txt: ['text/plain'],
  csv: ['text/csv', 'application/csv', 'text/plain'],
};

/**
 * Validates that an uploaded file has a clean non-traversing filename,
 * passes strict extension allowlists, matches declared MIME families,
 * and rejects dangerous script/executable formats.
 */
export function validateUploadFileSecurity(
  fileName: string,
  mimeType?: string | null,
  isPrivate = false
): { valid: boolean; error?: string } {
  const cleanName = (fileName || '').trim();
  if (!cleanName) {
    return { valid: false, error: 'File name is missing.' };
  }

  if (
    cleanName.includes('..') ||
    cleanName.includes('\\') ||
    cleanName.includes('\0') ||
    cleanName.startsWith('/')
  ) {
    return {
      valid: false,
      error: 'Invalid filename containing unsafe path traversal characters.',
    };
  }

  const parts = cleanName.toLowerCase().split('.');
  const lastExt = parts.length > 1 ? parts[parts.length - 1] : '';

  if (lastExt && BLOCKED_UPLOAD_EXTENSIONS.has(lastExt)) {
    return {
      valid: false,
      error: `File type ".${lastExt}" is blocked for security reasons. Please upload an approved image, video, PDF, archive, or APK package.`,
    };
  }

  // Block dangerous double extensions (e.g., shell.php.png, payload.html.jpg, script.js.webp)
  if (parts.length > 2) {
    const intermediateExts = parts.slice(1, -1);
    const dangerousInner = intermediateExts.find((ext) => BLOCKED_UPLOAD_EXTENSIONS.has(ext));
    if (dangerousInner) {
      return {
        valid: false,
        error: `Filename contains a blocked double extension (".${dangerousInner}.${lastExt}") and was rejected for security reasons.`,
      };
    }
  }

  const normalizedMime = (mimeType || '').trim().toLowerCase().split(';')[0];
  if (normalizedMime && BLOCKED_UPLOAD_MIMES.has(normalizedMime)) {
    return {
      valid: false,
      error: `MIME type "${normalizedMime}" is blocked for security reasons.`,
    };
  }

  const allowedExts = isPrivate ? ALLOWED_PRIVATE_EXTENSIONS : ALLOWED_PUBLIC_EXTENSIONS;
  if (!lastExt || !allowedExts.has(lastExt)) {
    return {
      valid: false,
      error: `Unsupported file extension ".${lastExt || 'unknown'}". Allowed formats: ${Array.from(allowedExts).join(', ')}.`,
    };
  }

  if (normalizedMime) {
    const allowedMimes = EXTENSION_MIME_PREFIXES[lastExt];
    if (allowedMimes && !allowedMimes.includes(normalizedMime)) {
      return {
        valid: false,
        error: `MIME type "${normalizedMime}" does not match file extension ".${lastExt}".`,
      };
    }
  }

  return { valid: true };
}

/**
 * Sanitizes a filename for safe Supabase Storage object keys.
 */
export function sanitizeStorageFileName(rawName: string): string {
  const cleaned = (rawName || 'asset')
    .trim()
    .replace(/\.\.+/g, '_')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_+/g, '_');
  return cleaned || 'asset';
}

/**
 * Builds candidate bucket order starting with normalized `preferredBucket`
 * (`website-media` by default), followed by verified fallback buckets.
 * Private uploads NEVER include public buckets.
 */
export function buildCandidateBucketList(
  preferredBucket: string = WEBSITE_MEDIA_BUCKET,
  isPrivate = false
): string[] {
  const normalizedPreferred = normalizeBucketId(preferredBucket, isPrivate);
  const defaults = isPrivate
    ? PRIVATE_ATTACHMENT_BUCKET_FALLBACKS
    : PUBLIC_MEDIA_BUCKET_FALLBACKS;
  const set = new Set<string>();
  if (!isPrivate) {
    set.add(WEBSITE_MEDIA_BUCKET);
  }
  if (normalizedPreferred) {
    set.add(normalizedPreferred);
  }
  for (const b of defaults) {
    if (isPrivate && !PRIVATE_BUCKET_IDS.has(b)) continue;
    set.add(b);
  }
  return Array.from(set);
}

/**
 * Resolves any stored media URL or relative storage path to a valid public URL
 * pointing to `website-media` (or the appropriate verified public bucket).
 * - Filters out removed local demo `/assets/aistudio/`, `/assets/video-posters/`, and `/assets/optimized/showcase/` paths.
 * - Leaves `data:`, `blob:`, and retained `/assets/` (official brand logo) or `/videos/` paths intact.
 * - Rewrites any legacy non-existent Supabase Storage bucket URLs (`site-videos`,
 *   `project-covers`, `technology-icons`, `certificates`, etc.) to `website-media`.
 * - Converts relative storage keys (e.g. `projects/173000_cover.png` or
 *   `website-media/projects/173000_cover.png`) into full Supabase public URLs.
 */
export function resolveWebsiteMediaUrl(
  urlOrPath: string | null | undefined,
  defaultBucket: string = WEBSITE_MEDIA_BUCKET
): string {
  if (!urlOrPath || typeof urlOrPath !== 'string') return '';
  const trimmed = urlOrPath.trim();
  if (!trimmed) return '';
  if (isRemovedDemoAssetPath(trimmed)) return '';

  if (
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('/')
  ) {
    return trimmed;
  }

  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    const publicMarker = '/storage/v1/object/public/';
    if (trimmed.includes(publicMarker)) {
      const [base, afterPublic] = trimmed.split(publicMarker);
      const slashIdx = afterPublic.indexOf('/');
      if (slashIdx > 0) {
        const bucketInUrl = afterPublic.slice(0, slashIdx);
        const objectPath = afterPublic.slice(slashIdx + 1);
        const normalizedBucket = normalizeBucketId(bucketInUrl, false);
        return `${base}${publicMarker}${normalizedBucket}/${objectPath}`;
      }
    }
    return trimmed;
  }

  const cacheKey = `${defaultBucket}::${trimmed}`;
  const memoized = resolvedPublicUrlCache.get(cacheKey);
  if (memoized) return memoized;

  // Relative storage path such as "website-media/projects/file.png" or "projects/file.png"
  let targetBucket = normalizeBucketId(defaultBucket, false);
  let objectPath = trimmed.replace(/^\/+/, '');

  const firstSlash = objectPath.indexOf('/');
  if (firstSlash > 0) {
    const firstSegment = objectPath.slice(0, firstSlash);
    const knownPublicBuckets = new Set<string>([
      ...PUBLIC_MEDIA_BUCKET_FALLBACKS,
      ...Array.from(LEGACY_NONEXISTENT_PUBLIC_BUCKETS),
    ]);
    if (knownPublicBuckets.has(firstSegment)) {
      targetBucket = normalizeBucketId(firstSegment, false);
      objectPath = objectPath.slice(firstSlash + 1);
    }
  }

  let resolved = `https://yoazcgwmbxsswtsyuhug.supabase.co/storage/v1/object/public/${targetBucket}/${objectPath}`;
  if (supabase) {
    const { data } = supabase.storage.from(targetBucket).getPublicUrl(objectPath);
    if (data?.publicUrl) {
      resolved = data.publicUrl;
    }
  }

  resolvedPublicUrlCache.set(cacheKey, resolved);
  return resolved;
}

/**
 * Extracts `{ bucket, objectPath }` from a public/signed Supabase Storage URL
 * or a bucket + path pair.
 */
export function extractStorageTarget(
  bucketOrUrl: string,
  filePath?: string
): { bucket: string; objectPath: string } | null {
  const raw = (bucketOrUrl || '').trim();
  if (!raw || raw.startsWith('data:') || raw.startsWith('blob:') || raw === 'inline-data-url') {
    return null;
  }

  if (filePath && filePath.trim()) {
    const cleanPath = filePath.trim().replace(/^\/+/, '');
    if (!cleanPath || cleanPath.startsWith('inline/')) return null;
    const isPriv = PRIVATE_BUCKET_IDS.has(raw);
    const normalizedBucket = normalizeBucketId(raw, isPriv);
    const prefix = `${normalizedBucket}/`;
    return {
      bucket: normalizedBucket,
      objectPath: cleanPath.startsWith(prefix)
        ? cleanPath.slice(prefix.length)
        : cleanPath,
    };
  }

  if (raw.startsWith('http://') || raw.startsWith('https://')) {
    const markers = ['/storage/v1/object/public/', '/storage/v1/object/sign/'];
    for (const marker of markers) {
      if (raw.includes(marker)) {
        const afterMarker = raw.split(marker)[1] || '';
        const withoutQuery = afterMarker.split('?')[0] || '';
        const slashIdx = withoutQuery.indexOf('/');
        if (slashIdx > 0) {
          const rawBucket = withoutQuery.slice(0, slashIdx);
          const isPriv = PRIVATE_BUCKET_IDS.has(rawBucket) || marker.includes('/sign/');
          const parsedBucket = normalizeBucketId(rawBucket, isPriv);
          const parsedPath = decodeURIComponent(withoutQuery.slice(slashIdx + 1));
          if (parsedBucket && parsedPath) {
            return { bucket: parsedBucket, objectPath: parsedPath };
          }
        }
      }
    }
    return null;
  }

  if (raw.startsWith('/')) {
    // Local static public file (e.g. /assets/...), not a Supabase Storage object
    return null;
  }

  const clean = raw.replace(/^\/+/, '');
  const slashIdx = clean.indexOf('/');
  if (slashIdx > 0) {
    const firstSegment = clean.slice(0, slashIdx);
    const knownBuckets = new Set<string>([
      ...PUBLIC_MEDIA_BUCKET_FALLBACKS,
      ...PRIVATE_ATTACHMENT_BUCKET_FALLBACKS,
      ...Array.from(PRIVATE_BUCKET_IDS),
      ...Array.from(LEGACY_NONEXISTENT_PUBLIC_BUCKETS),
    ]);
    if (knownBuckets.has(firstSegment)) {
      return {
        bucket: normalizeBucketId(firstSegment, PRIVATE_BUCKET_IDS.has(firstSegment)),
        objectPath: clean.slice(slashIdx + 1),
      };
    }
    return {
      bucket: WEBSITE_MEDIA_BUCKET,
      objectPath: clean,
    };
  }

  return null;
}

/**
 * Converts a small media file (image/SVG/video clip) into a data URL only when
 * explicitly allowed as a last-resort fallback.
 */
function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to encode file as data URL'));
      }
    };
    reader.onerror = () => reject(reader.error || new Error('FileReader error'));
    reader.readAsDataURL(file);
  });
}

/**
 * Centralized Supabase Storage uploader using the `website-media` bucket (or isolated private buckets).
 * - Never deletes previous objects here — callers must commit database updates and check
 *   cross-entity references before cleaning up superseded objects.
 */
export async function uploadMediaWithFallback(
  file: File,
  options: StorageUploadOptions = {}
): Promise<StorageUploadResult> {
  const {
    preferredBucket = WEBSITE_MEDIA_BUCKET,
    folder = 'cms',
    isPrivate = false,
    maxSizeMb = 50,
    allowDataUrlFallbackMaxKb = 0,
    generateThumbnail = true,
  } = options;

  const securityCheck = validateUploadFileSecurity(file.name, file.type, isPrivate);
  if (!securityCheck.valid) {
    return {
      success: false,
      error: securityCheck.error || 'File type is blocked for security reasons.',
    };
  }

  if (file.size === 0) {
    return {
      success: false,
      error: `File "${file.name}" is empty and cannot be uploaded.`,
    };
  }

  if (file.size > maxSizeMb * 1024 * 1024) {
    return {
      success: false,
      error: `File "${file.name}" (${(file.size / (1024 * 1024)).toFixed(1)} MB) exceeds the ${maxSizeMb} MB limit.`,
    };
  }

  // Verify actual binary magic bytes against declared extension to block disguised payloads
  const declaredExt = file.name.toLowerCase().split('.').pop() || '';
  if (typeof file.slice === 'function') {
    try {
      const headerBuffer = await file.slice(0, 512).arrayBuffer();
      const magicCheck = verifyFileMagicBytes(new Uint8Array(headerBuffer), declaredExt);
      if (!magicCheck.valid) {
        return {
          success: false,
          error: magicCheck.error || 'File contents failed binary signature verification.',
        };
      }
    } catch {
      return {
        success: false,
        error: 'Unable to inspect uploaded file header bytes for security verification.',
      };
    }
  }

  // Sanitize SVG uploads to strip scripts, event handlers, foreignObject, and dangerous URIs
  let sanitizedInputFile: File = file;
  if (declaredExt === 'svg' || file.type === 'image/svg+xml') {
    if (isPrivate) {
      return {
        success: false,
        error: 'SVG uploads are not permitted in private intake buckets.',
      };
    }
    try {
      const rawSvgText = await file.text();
      const svgResult = validateAndSanitizeSvg(rawSvgText);
      if (!svgResult.valid || !svgResult.sanitizedSvg) {
        return {
          success: false,
          error: svgResult.error || 'SVG file failed security sanitization.',
        };
      }
      sanitizedInputFile = new File([svgResult.sanitizedSvg], file.name, {
        type: 'image/svg+xml',
      });
    } catch {
      return {
        success: false,
        error: 'Could not read and sanitize SVG upload.',
      };
    }
  }

  if (!isSupabaseConfigured || !supabase) {
    return {
      success: false,
      error: 'Supabase client is not configured.',
    };
  }

  // Automatically compress oversized public JPEG/PNG uploads to crisp WebP (skips WebP/AVIF/SVG/small/private)
  const uploadFile =
    !isPrivate && sanitizedInputFile.type.startsWith('image/') && declaredExt !== 'svg'
      ? await optimizeImageForUpload(sanitizedInputFile, {
          maxWidth: 1600,
          quality: 0.84,
          minBytesToOptimize: 140 * 1024,
        })
      : sanitizedInputFile;

  const safeName = sanitizeStorageFileName(uploadFile.name);
  const cleanFolder = folder.replace(/\.\.+/g, '').replace(/^\/+|\/+$/g, '');
  const timestamp = Date.now();
  const objectPath = cleanFolder
    ? `${cleanFolder}/${timestamp}_${safeName}`
    : `${timestamp}_${safeName}`;

  const candidateBuckets = buildCandidateBucketList(preferredBucket, isPrivate);
  const bucketErrors: string[] = [];

  for (const bucket of candidateBuckets) {
    const { data: uploadedData, error } = await supabase.storage
      .from(bucket)
      .upload(objectPath, uploadFile, {
        cacheControl: '31536000',
        upsert: true,
        contentType: uploadFile.type || undefined,
      });

    if (!error && uploadedData?.path) {
      const persistedPath = uploadedData.path;
      if (isPrivate) {
        return {
          success: true,
          storagePath: `${bucket}/${persistedPath}`,
          publicUrl: `${bucket}/${persistedPath}`,
          bucketUsed: bucket,
          replacedPreviousMedia: false,
        };
      }

      let thumbnailUrl: string | undefined;
      if (generateThumbnail) {
        try {
          const thumbFile = file.type.startsWith('image/')
            ? await generateOptimizedWebpThumbnail(file, { maxWidth: 640, quality: 0.8 })
            : file.type.startsWith('video/')
            ? await generateVideoPosterFile(file, { maxWidth: 640, quality: 0.76 })
            : null;
          if (thumbFile) {
            const thumbPath = cleanFolder
              ? `${cleanFolder}/thumbs/${timestamp}_${sanitizeStorageFileName(thumbFile.name)}`
              : `thumbs/${timestamp}_${sanitizeStorageFileName(thumbFile.name)}`;
            const { error: thumbErr } = await supabase.storage
              .from(bucket)
              .upload(thumbPath, thumbFile, {
                cacheControl: '31536000',
                upsert: true,
                contentType: 'image/webp',
              });
            if (!thumbErr) {
              const { data: thumbData } = supabase.storage
                .from(bucket)
                .getPublicUrl(thumbPath);
              if (thumbData?.publicUrl) {
                thumbnailUrl = thumbData.publicUrl;
              }
            }
          }
        } catch {
          // Companion thumbnail is purely an optimization; never fail primary upload.
        }
      }

      const { data } = supabase.storage.from(bucket).getPublicUrl(persistedPath);
      if (data?.publicUrl) {
        clearResolvedMediaUrlCache();
        return {
          success: true,
          publicUrl: data.publicUrl,
          thumbnailUrl,
          storagePath: persistedPath,
          bucketUsed: bucket,
          replacedPreviousMedia: false,
        };
      }
      bucketErrors.push(`${bucket}: Upload succeeded but public URL could not be generated.`);
    } else {
      const errMessage = error?.message || 'Storage upload returned no object path';
      bucketErrors.push(`${bucket}: ${errMessage}`);
      const lower = errMessage.toLowerCase();
      if (lower.includes('payload too large') || lower.includes('exceeded')) {
        return {
          success: false,
          error: `Upload failed (${bucket}): ${errMessage}`,
        };
      }
      const isBucketMissingOrUnsupportedMime =
        lower.includes('bucket not found') ||
        lower.includes('mime type') ||
        lower.includes('not supported');
      if (!isBucketMissingOrUnsupportedMime) {
        break;
      }
    }
  }

  const isPreviewableMedia =
    file.type.startsWith('image/') ||
    file.type.startsWith('video/') ||
    file.type === 'application/pdf';
  if (
    !isPrivate &&
    isPreviewableMedia &&
    allowDataUrlFallbackMaxKb > 0 &&
    file.size <= allowDataUrlFallbackMaxKb * 1024
  ) {
    try {
      const dataUrl = await fileToDataUrl(file);
      return {
        success: true,
        publicUrl: dataUrl,
        storagePath: `${cleanFolder || 'inline'}/${safeName}`,
        bucketUsed: WEBSITE_MEDIA_BUCKET,
        usedInlineFallback: true,
      };
    } catch {
      // fall through to error return
    }
  }

  const primaryErr = bucketErrors[0] || 'Unknown storage error';
  return {
    success: false,
    error: isPrivate
      ? `Private attachment upload failed (${primaryErr}). Please ensure private bucket permissions allow secure upload.`
      : `Storage upload failed (${primaryErr}). Ensure you are signed in with an authorized Admin account with write access to the "${WEBSITE_MEDIA_BUCKET}" bucket and Migration 021 storage policies are applied.`,
  };
}

/**
 * Deletes an object from Supabase Storage (`website-media` or any verified bucket)
 * given its bucket and path, relative storage key, or public URL.
 */
export async function deleteMediaFromStorage(
  bucketOrUrl: string,
  filePath?: string
): Promise<{ success: boolean; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Supabase client is not configured.' };
  }

  const target = extractStorageTarget(bucketOrUrl, filePath);
  if (!target || !target.bucket || !target.objectPath) {
    return { success: true };
  }

  const { error } = await supabase.storage
    .from(target.bucket)
    .remove([target.objectPath]);
  if (error && !error.message.toLowerCase().includes('not found')) {
    return { success: false, error: error.message };
  }
  clearResolvedMediaUrlCache();
  return { success: true };
}

