import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  server: {
    port: 5173,
  },
  // The personal site loads these two files directly from the project Pages site.
  ...(mode === 'pages' && {
    base: '/VeinRouteX/',
    build: {
      outDir: '../../dist/pages',
      emptyOutDir: true,
      cssCodeSplit: false,
      rollupOptions: {
        output: {
          entryFileNames: 'game.js',
          assetFileNames: asset => asset.names.some(name => name.endsWith('.css'))
            ? 'game.css'
            : 'assets/[name]-[hash][extname]',
        },
      },
    },
  }),
}));
