/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { execSync } from 'node:child_process';

// Which commit this copy was built from, shown at the bottom of Settings.
// GitHub Actions sets GITHUB_SHA when it publishes, and Cloudflare sets
// WORKERS_CI_COMMIT_SHA; on this computer we ask git; with neither (no git installed) it says "dev".
function buildCommit(): string {
  const published = process.env.GITHUB_SHA ?? process.env.WORKERS_CI_COMMIT_SHA;
  // Cloudflare's first build gives a branch name here instead, so check it looks like a commit.
  if (published && /^[0-9a-f]{7,}$/.test(published)) return published.slice(0, 7);
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() || 'dev';
  } catch {
    return 'dev';
  }
}

// Relative base + hash routing means the build works at any address: the root
// of Cloudflare's, or the sub-folder on GitHub Pages.
export default defineConfig(({ command }) => ({
  base: './',
  define: {
    // The dev server says "dev"; a build names its commit.
    __APP_VERSION__: JSON.stringify(command === 'build' ? buildCommit() : 'dev'),
    __APP_BUILT__: JSON.stringify(new Date().toISOString().slice(0, 10)),
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Hoick',
        short_name: 'Hoick',
        description: 'Hoick, a personal training log: spaces, routines, programmes and timers.',
        start_url: '.',
        scope: '.',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#f6f1e7',
        theme_color: '#f6f1e7',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      // The wasm file is the offline barcode reader used where the browser has none of its own.
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff2,wasm}'] },
    }),
  ],
  server: { port: 5173, strictPort: true },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
}));
