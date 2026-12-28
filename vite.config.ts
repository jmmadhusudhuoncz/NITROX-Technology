import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';

function normalizeViteBase(rawBase?: string | null): string {
  const trimmed = (rawBase || '').trim();
  if (!trimmed || trimmed === '/' || trimmed === '.' || trimmed === './') {
    return '/';
  }
  const withLeading = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return withLeading.endsWith('/') ? withLeading : `${withLeading}/`;
}

function resolveDeploymentBase(): string {
  const explicitBase = process.env.VITE_BASE_PATH;
  if (explicitBase && explicitBase.trim().length > 0) {
    return normalizeViteBase(explicitBase);
  }

  // If a custom domain CNAME is configured, GitHub Pages serves at root '/'
  const rootCname = path.resolve(import.meta.dirname, 'CNAME');
  const publicCname = path.resolve(import.meta.dirname, 'public/CNAME');
  if (fs.existsSync(rootCname) || fs.existsSync(publicCname)) {
    return '/';
  }

  // Automatically resolve '/<repo>/' during GitHub Actions Builds unless it's an <owner>.github.io root repo
  if (process.env.GITHUB_ACTIONS === 'true' && process.env.GITHUB_REPOSITORY) {
    const [owner = '', repo = ''] = process.env.GITHUB_REPOSITORY.split('/');
    if (repo && repo.toLowerCase() !== `${owner.toLowerCase()}.github.io`) {
      return normalizeViteBase(repo);
    }
  }

  return '/';
}

function buildGitHubPages404Html(basePath: string): string {
  const targetBaseJson = JSON.stringify(basePath);
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>NITROX Technology</title>
    <meta name="theme-color" content="#050814" />
    <style>
      html, body {
        margin: 0;
        min-height: 100vh;
        background: #050814;
        color: #ffffff;
        font-family: system-ui, -apple-system, sans-serif;
      }
    </style>
    <script>
      (function () {
        var base = ${targetBaseJson};
        var fullPath = window.location.pathname + window.location.search + window.location.hash;
        try {
          if (fullPath && fullPath !== base) {
            window.sessionStorage.setItem('nitrox_gh_spa_redirect', fullPath);
          }
        } catch (e) {}
        window.location.replace(base);
      })();
    </script>
  </head>
  <body></body>
</html>
`;
}

export default defineConfig(() => {
  const resolvedBase = resolveDeploymentBase();

  return {
    base: resolvedBase,
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ and emits .nojekyll + 404.html SPA redirect for GitHub Pages.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
          if (fs.existsSync(distDir)) {
            fs.writeFileSync(path.resolve(distDir, '.nojekyll'), '');
            fs.writeFileSync(
              path.resolve(distDir, '404.html'),
              buildGitHubPages404Html(resolvedBase),
              'utf8'
            );

            const manifestPath = path.resolve(distDir, 'manifest.webmanifest');
            if (resolvedBase !== '/' && fs.existsSync(manifestPath)) {
              try {
                const prefixUrl = (raw: unknown): unknown => {
                  if (typeof raw !== 'string') return raw;
                  if (raw === '/') return resolvedBase;
                  if (raw.startsWith('/')) return `${resolvedBase}${raw.slice(1)}`;
                  return raw;
                };
                const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as Record<string, unknown>;
                manifest.id = resolvedBase;
                manifest.start_url = resolvedBase;
                manifest.scope = resolvedBase;
                if (Array.isArray(manifest.icons)) {
                  manifest.icons = manifest.icons.map((icon) =>
                    icon && typeof icon === 'object'
                      ? { ...(icon as Record<string, unknown>), src: prefixUrl((icon as Record<string, unknown>).src) }
                      : icon
                  );
                }
                if (Array.isArray(manifest.shortcuts)) {
                  manifest.shortcuts = manifest.shortcuts.map((shortcut) => {
                    if (!shortcut || typeof shortcut !== 'object') return shortcut;
                    const entry = shortcut as Record<string, unknown>;
                    const icons = Array.isArray(entry.icons)
                      ? entry.icons.map((icon) =>
                          icon && typeof icon === 'object'
                            ? { ...(icon as Record<string, unknown>), src: prefixUrl((icon as Record<string, unknown>).src) }
                            : icon
                        )
                      : entry.icons;
                    return { ...entry, url: prefixUrl(entry.url), icons };
                  });
                }
                fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
              } catch {
                // Leave manifest untouched if malformed
              }
            }
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    build: {
      sourcemap: false,
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'vendor-react',
                test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
                priority: 30,
              },
              {
                name: 'vendor-supabase',
                test: /node_modules[\\/]@supabase[\\/]/,
                priority: 25,
              },
              {
                name: 'vendor-motion',
                test: /node_modules[\\/](motion|framer-motion)[\\/]/,
                priority: 20,
              },
              {
                name: 'vendor-icons',
                test: /node_modules[\\/]lucide-react[\\/]/,
                priority: 15,
              },
            ],
          },
        },
      },
    },
    server: {
      allowedHosts: (() => {
        const hosts = ['localhost', '.localhost', '127.0.0.1', '::1', 'nitrox.technology'];
        const rawAppUrl = (process.env.APP_URL || '').trim();
        if (rawAppUrl) {
          try {
            const parsedHost = new URL(rawAppUrl).hostname;
            if (parsedHost && !hosts.includes(parsedHost)) {
              hosts.push(parsedHost);
            }
            if (parsedHost.includes('-dev-')) {
              const previewHost = parsedHost.replace('-dev-', '-pre-');
              if (!hosts.includes(previewHost)) {
                hosts.push(previewHost);
              }
            }
          } catch {
            // Ignore malformed APP_URL
          }
        }
        return hosts;
      })(),
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
