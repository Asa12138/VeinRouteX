import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  server: {
    port: 5173,
  },
  base: mode === 'pages' ? '/VeinRouteX/' : '/',
  build: {
    outDir: mode === 'pages' ? '../output/pages' : '../output/web',
    emptyOutDir: true,
    // The personal site loads these two files directly from the project Pages site.
    ...(mode === 'pages' && {
      cssCodeSplit: false,
      rollupOptions: {
        output: {
          entryFileNames: 'game.js',
          assetFileNames: asset => asset.names.some(name => name.endsWith('.css'))
            ? 'game.css'
            : 'assets/[name]-[hash][extname]',
        },
      },
    }),
  },
}));
