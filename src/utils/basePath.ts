/**
 * Normalizes Vite `BASE_URL` / subpath prefixes so SPA routing and public assets
 * work identically at root (`/`), custom domains (`nitrox.technology`), and
 * GitHub Pages project URLs (`https://<user>.github.io/<repo>/`).
 */
export function normalizeBasePath(rawBase?: string | null): string {
  const trimmed = (rawBase || '').trim();
  if (!trimmed || trimmed === '/' || trimmed === '.' || trimmed === './') {
    return '/';
  }
  const withLeading = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return withLeading.endsWith('/') ? withLeading : `${withLeading}/`;
}

export function getAppBasePath(): string {
  try {
    const env = (import.meta as unknown as { env?: { BASE_URL?: string } })?.env;
    return normalizeBasePath(env?.BASE_URL);
  } catch {
    return '/';
  }
}

/**
 * Removes a configured deployment subpath (`basePath`) from `window.location.pathname`
 * so route matching always receives canonical app-relative paths (`/`, `/services`, etc.).
 */
export function stripBasePath(pathname: string, basePath: string = getAppBasePath()): string {
  const normalizedBase = normalizeBasePath(basePath);
  const rawPath = (pathname || '/').trim() || '/';
  const safePath = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;

  if (normalizedBase === '/') {
    return safePath;
  }

  const baseNoTrailing = normalizedBase.slice(0, -1); // e.g. "/nitrox-web"
  if (safePath === baseNoTrailing || safePath === normalizedBase) {
    return '/';
  }
  if (safePath.startsWith(normalizedBase)) {
    const remainder = safePath.slice(baseNoTrailing.length);
    return remainder.startsWith('/') ? remainder : `/${remainder}`;
  }
  return safePath;
}

/**
 * Prepends the deployment `basePath` to root-relative app routes or `/assets/...` paths
 * while leaving external URLs (`https://`), `data:`, `blob:`, and hash links untouched.
 */
export function withBasePath(targetPath: string, basePath: string = getAppBasePath()): string {
  const raw = (targetPath || '').trim();
  if (!raw) return normalizeBasePath(basePath);

  if (
    /^(https?:|mailto:|tel:|sms:|data:|blob:|#)/i.test(raw) ||
    raw.startsWith('//')
  ) {
    return raw;
  }

  const normalizedBase = normalizeBasePath(basePath);
  const safeTarget = raw.startsWith('/') ? raw : `/${raw}`;

  if (normalizedBase === '/') {
    return safeTarget;
  }

  const baseNoTrailing = normalizedBase.slice(0, -1);
  if (
    safeTarget === baseNoTrailing ||
    safeTarget.startsWith(`${baseNoTrailing}/`) ||
    safeTarget.startsWith(`${baseNoTrailing}?`) ||
    safeTarget.startsWith(`${baseNoTrailing}#`)
  ) {
    return safeTarget;
  }

  if (safeTarget === '/') {
    return normalizedBase;
  }

  return `${baseNoTrailing}${safeTarget}`;
}
