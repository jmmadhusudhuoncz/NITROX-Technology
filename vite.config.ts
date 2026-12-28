import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative media URLs still resolve
      // in production builds.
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
