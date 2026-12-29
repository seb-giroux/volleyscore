import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/** Path the public static site is served from (GitHub Pages project site: /<repo>/). */
function staticBasePath() {
  const raw = process.env.VOLLEYSCORE_BASE_PATH ?? '/volleyscore/';
  return `/${raw.replace(/^\/+|\/+$/g, '')}/`.replace(/\/+$/, '/');
}

// `--mode static` builds the public read-only site (no server, no admin) into dist-public/.
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  base: mode === 'static' ? staticBasePath() : '/',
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
