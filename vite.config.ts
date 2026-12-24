import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { staticPages } from './build/staticPages';

const base = process.env.BASE_PATH ?? '/';

/** File types the installed app offers to open on a computer ("Open with"). */
const OPENS: Record<string, string[]> = {
  'application/pdf': ['.pdf'],
  'image/*': ['.png', '.jpg', '.jpeg', '.webp', '.heic', '.avif', '.tiff', '.gif', '.svg'],
  'audio/*': ['.mp3', '.wav', '.flac', '.ogg', '.m4a'],
  'video/*': ['.mp4', '.webm', '.mkv', '.mov', '.avi'],
  'text/markdown': ['.md'],
  'text/csv': ['.csv'],
  'application/epub+zip': ['.epub'],
  'application/vnd.oasis.opendocument.text': ['.odt'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': ['.pptx'],
};

export default defineConfig({
  root: '.',
  base,
  publicDir: 'public',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
  worker: {
    format: 'es',
  },
  server: {
    port: 3000,
    open: true,
  },
  plugins: [
    staticPages(base),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/favicon.svg', 'icons/apple-touch-icon.png', 'robots.txt'],
      workbox: {
        // Fonts are bundled now, so there is nothing to cache from a third
        // party and no runtime rules are needed - precaching covers everything.
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2,ttf,webmanifest}'],
        // pdfjs pushes the precache over the 2 MB default.
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        cleanupOutdatedCaches: true,
        // A file address such as /sitemap.xml is not a page of the app.
        navigateFallbackDenylist: [/\.\w+$/],
        // Converter engines (tens of MB) are fetched on first use, never precached.
        globIgnores: ['engines/**'],
        runtimeCaching: [
          {
            // Named after their content, so a cached copy is never out of date.
            urlPattern: /\/engines\/a\//,
            handler: 'CacheFirst',
            options: {
              cacheName: 'converter-engines',
              expiration: { maxEntries: 120, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            // The engines' code keeps its name when it changes: ask the server first, and
            // use the copy only without a connection.
            urlPattern: /\/engines\//,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'converter-code',
              fetchOptions: { cache: 'no-cache' },
              cacheableResponse: { statuses: [200] },
            },
          },
        ],
      },
      manifest: {
        name: 'OffFile - Privacy-First File Tools',
        short_name: 'OffFile',
        description:
          'Merge PDFs, edit images and convert files in your browser. No uploads, no accounts.',
        theme_color: '#ffe600',
        background_color: '#f5f0de',
        display: 'standalone',
        start_url: base,
        scope: base,
        file_handlers: [{ action: `${base}universal`, accept: OPENS }],
        lang: 'en',
        categories: ['utilities', 'productivity'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          {
            src: 'icons/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
          { src: 'icons/favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
        ],
      },
    }),
  ],
});
