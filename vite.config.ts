import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { normalizeSiteUrl } from './shared/seo.js';

/** Where the public static site is published (README); its path is the static build's base path. */
const siteUrl = normalizeSiteUrl(process.env.VOLLEYSCORE_SITE_URL);

// `--mode static` builds the public read-only site (no server, no admin) into dist-public/.
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  base: mode === 'static' ? new URL(siteUrl).pathname : '/',
  define: { __SITE_URL__: JSON.stringify(siteUrl) },
  build: mode === 'static' ? { outDir: 'dist-public', emptyOutDir: true } : undefined,
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
}));
