const SENSITIVE_PATH_PREFIXES = [
  '/admin',
  '/studio',
  '/api',
  '/auth',
  '/functions/v1',
  '/rest/v1',
];

const SENSITIVE_URL_FRAGMENTS = [
  'private-attachments',
  'enquiry-attachments',
  'private-documents',
  '/storage/v1/object/sign/',
  '/storage/v1/object/authenticated/',
];

/**
 * Determines whether the Service Worker must NEVER cache a network request/response.
 * Strictly blocks all admin routes, backend APIs, Supabase mutations/RPCs/Edge Functions,
 * signed URLs, and private-attachments from offline storage.
 */
export function shouldServiceWorkerBypassUrl(
  rawUrl: string,
  method: string = 'GET'
): boolean {
  if ((method || 'GET').toUpperCase() !== 'GET') return true;
  if (!rawUrl) return true;

  let parsed: URL;
  try {
    parsed = new URL(rawUrl, 'https://nitrox.technology');
  } catch {
    return true;
  }

  const lowerHref = parsed.href.toLowerCase();
  const lowerPath = parsed.pathname.toLowerCase();

  for (const prefix of SENSITIVE_PATH_PREFIXES) {
    if (lowerPath === prefix || lowerPath.startsWith(`${prefix}/`)) {
      return true;
    }
  }

  for (const fragment of SENSITIVE_URL_FRAGMENTS) {
    if (lowerHref.includes(fragment)) {
      return true;
    }
  }

  // Never cache Vite dev modules or HMR endpoints
  if (
    lowerPath.startsWith('/src/') ||
    lowerPath.startsWith('/@') ||
    lowerPath.startsWith('/node_modules/')
  ) {
    return true;
  }

  return false;
}

/**
 * Public routes eligible for offline SPA shell fallback (`/offline.html` if offline & not cached).
 */
export function isProtectedOrAdminPath(pathname: string): boolean {
  const clean = (pathname || '/').split('?')[0].toLowerCase();
  return (
    clean === '/admin' ||
    clean.startsWith('/admin/') ||
    clean === '/studio' ||
    clean.startsWith('/studio/') ||
    clean === '/auth' ||
    clean.startsWith('/auth/') ||
    clean === '/api' ||
    clean.startsWith('/api/')
  );
}

/**
 * Verifies live internet connectivity before network-dependent actions
 * (order submission, attachment uploads, live tracking queries, admin authentication).
 */
export function requireOnlineForAction(
  isOnline: boolean,
  actionLabel: string
): { allowed: true } | { allowed: false; message: string } {
  if (isOnline) return { allowed: true };
  return {
    allowed: false,
    message: `Internet connection required to ${actionLabel}. Your non-sensitive form entries are kept safely in your browser until you reconnect.`,
  };
}

export interface SanitizedOfflineDraft {
  clientName?: string;
  clientEmail?: string;
  clientPhone?: string;
  clientCountry?: string;
  companyName?: string;
  projectTitle?: string;
  projectDetails?: string;
  selectedServiceName?: string;
  savedAt: string;
}

/**
 * Produces a strictly non-sensitive draft object for offline form convenience.
 * Explicitly excludes files, binary data, tracking secrets, or admin tokens.
 */
export function sanitizeOfflineOrderDraft(
  input: Record<string, unknown>
): SanitizedOfflineDraft {
  const str = (key: string, maxLen = 4000): string | undefined => {
    const val = input[key];
    if (typeof val !== 'string') return undefined;
    const trimmed = val.trim();
    return trimmed ? trimmed.slice(0, maxLen) : undefined;
  };

  return {
    clientName: str('clientName', 160),
    clientEmail: str('clientEmail', 180),
    clientPhone: str('clientPhone', 60),
    clientCountry: str('clientCountry', 100),
    companyName: str('companyName', 160),
    projectTitle: str('projectTitle', 220),
    projectDetails: str('projectDetails', 6000),
    selectedServiceName: str('selectedServiceName', 160),
    savedAt: new Date().toISOString(),
  };
}
