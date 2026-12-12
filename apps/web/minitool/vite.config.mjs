import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  publicDir: false,
  define: { 'process.env.NODE_ENV': '"production"' },
  plugins: [
    react(),
    {
      name: 'offline-minitool',
      enforce: 'pre',
      transform(source, id) {
        // The offline atlas keeps titles and provenance but cannot open websites.
        if (id.endsWith('/packages/content/src/index.ts')) {
          return source.replace(/'https?:\/\/[^']+'/g, "''");
        }
        if (!id.includes('/apps/web/src/') || !id.endsWith('.tsx')) return;
        // React's inline CSS bypasses Vite's CSS compiler.
        return source
          .replace(/\binset: 0,/g, 'top: 0, right: 0, bottom: 0, left: 0,')
          .replace(/\bgap: (\d+)\b/g, "gap: $1, gridGap: $1, '--space': '$1px'");
      },
    },
  ],
  build: {
    outDir: '../../dist/minitool',
    emptyOutDir: true,
    target: ['es2017', 'chrome61'],
    cssTarget: 'chrome61',
    sourcemap: false,
    minify: 'esbuild',
    lib: {
      entry: 'src/minitool/main.tsx',
      formats: ['iife'],
      name: 'VeinTaxi',
      fileName: () => 'app.js',
      cssFileName: 'style',
    },
  },
});
