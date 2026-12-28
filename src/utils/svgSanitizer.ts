/**
 * Pure SVG validation, sanitization, and safe URL utilities.
 * Used by the Admin Technology Icon Manager and public icon/contact renderers.
 */

const DANGEROUS_TAG_PATTERNS = [
  /<script\b[^>]*>[\s\S]*?<\/script>/gi,
  /<script\b[^>]*\/?>/gi,
  /<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi,
  /<iframe\b[^>]*\/?>/gi,
  /<object\b[^>]*>[\s\S]*?<\/object>/gi,
  /<embed\b[^>]*\/?>/gi,
  /<foreignObject\b[^>]*>[\s\S]*?<\/foreignObject>/gi,
  /<animate\b[^>]*>[\s\S]*?<\/animate>/gi,
  /<animate\b[^>]*\/?>/gi,
  /<animateMotion\b[^>]*>[\s\S]*?<\/animateMotion>/gi,
  /<animateMotion\b[^>]*\/?>/gi,
  /<set\b[^>]*>[\s\S]*?<\/set>/gi,
  /<set\b[^>]*\/?>/gi,
  /<link\b[^>]*\/?>/gi,
  /<meta\b[^>]*\/?>/gi,
  /<style\b[^>]*>[\s\S]*?<\/style>/gi,
  /<!DOCTYPE[^>]*>/gi,
  /<!ENTITY[^>]*>/gi,
];

const MAX_SVG_BYTES = 100 * 1024; // 100 KB max for uploaded custom icon SVGs

export interface SvgValidationResult {
  valid: boolean;
  sanitizedSvg: string | null;
  dataUri: string | null;
  error?: string;
}

/**
 * Validates and sanitizes raw SVG markup.
 * Removes scripts, event handlers (on*), foreignObject, external entity declarations,
 * and javascript:/vbscript:/data:text/html links.
 */
export function validateAndSanitizeSvg(rawInput: string): SvgValidationResult {
  if (!rawInput || typeof rawInput !== 'string') {
    return { valid: false, sanitizedSvg: null, dataUri: null, error: 'SVG content is empty.' };
  }

  const trimmed = rawInput.trim();
  if (trimmed.length > MAX_SVG_BYTES) {
    return {
      valid: false,
      sanitizedSvg: null,
      dataUri: null,
      error: 'SVG exceeds the 100 KB size limit.',
    };
  }

  if (!/<svg\b[\s\S]*<\/svg>/i.test(trimmed)) {
    return {
      valid: false,
      sanitizedSvg: null,
      dataUri: null,
      error: 'File must contain a valid <svg>...</svg> root element.',
    };
  }

  // Extract only the <svg ...>...</svg> block
  const svgMatch = trimmed.match(/<svg\b[\s\S]*<\/svg>/i);
  if (!svgMatch) {
    return {
      valid: false,
      sanitizedSvg: null,
      dataUri: null,
      error: 'Could not extract valid <svg> markup.',
    };
  }

  let clean = svgMatch[0];

  // Strip dangerous elements
  for (const pattern of DANGEROUS_TAG_PATTERNS) {
    clean = clean.replace(pattern, '');
  }

  // Strip inline event handler attributes (onload, onerror, onclick, etc.)
  clean = clean.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');

  // Strip javascript:, vbscript:, and data:text/html URIs in href/xlink:href/src
  clean = clean.replace(
    /\s+(?:xlink:)?(?:href|src)\s*=\s*(?:"\s*(?:javascript:|vbscript:|data:\s*text\/html)[^"]*"|'\s*(?:javascript:|vbscript:|data:\s*text\/html)[^']*')/gi,
    ''
  );

  // Strip CSS url(javascript:...) or expression(...)
  clean = clean.replace(/expression\s*\([^)]*\)/gi, '');
  clean = clean.replace(/url\(\s*['"]?\s*javascript:[^)]*\)/gi, '');

  // Ensure xmlns is present for standalone <img> rendering
  if (!/xmlns\s*=/i.test(clean)) {
    clean = clean.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }

  if (!/<svg\b[\s\S]*<\/svg>/i.test(clean)) {
    return {
      valid: false,
      sanitizedSvg: null,
      dataUri: null,
      error: 'SVG became invalid after sanitization.',
    };
  }

  const encoded = encodeURIComponent(clean)
    .replace(/'/g, '%27')
    .replace(/"/g, '%22');
  const dataUri = `data:image/svg+xml;charset=utf-8,${encoded}`;

  return {
    valid: true,
    sanitizedSvg: clean,
    dataUri,
  };
}

/**
 * Validates that a dynamic URL uses a safe scheme (https, http, mailto, tel, or local relative path).
 * Blocks javascript:, vbscript:, and raw HTML data URLs.
 */
export function sanitizeSafeUrl(rawUrl: string | null | undefined, fallback = '#'): string {
  if (!rawUrl || typeof rawUrl !== 'string') return fallback;
  const trimmed = rawUrl.trim();
  if (!trimmed) return fallback;

  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    const allowedProtocols = new Set(['https:', 'http:', 'mailto:', 'tel:']);
    if (allowedProtocols.has(parsed.protocol)) {
      return trimmed;
    }
    return fallback;
  } catch {
    return fallback;
  }
}

/**
 * Validates that an image URL or sanitized SVG data URI is safe for <img src>.
 */
export function sanitizeImageSrc(rawSrc: string | null | undefined): string | null {
  if (!rawSrc || typeof rawSrc !== 'string') return null;
  const trimmed = rawSrc.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  if (/^data:image\/(?:svg\+xml|png|jpeg|webp);/i.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return trimmed;
    }
    return null;
  } catch {
    return null;
  }
}
