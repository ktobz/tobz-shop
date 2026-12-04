import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': { target: 'http://127.0.0.1:4000', changeOrigin: true },
      '/media': { target: 'http://127.0.0.1:4000', changeOrigin: true },
      '/socket.io': { target: 'http://127.0.0.1:4000', ws: true, changeOrigin: true },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    target: 'es2020',
    cssCodeSplit: true,
    assetsInlineLimit: 2048,
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('react-router')) return 'router';
          if (id.includes('socket.io') || id.includes('engine.io')) return 'realtime';
          if (id.includes('lucide')) return 'icons';
          if (
            id.includes('@chakra-ui') ||
            id.includes('@ark-ui') ||
            id.includes('@emotion') ||
            id.includes('@pandacss')
          ) {
            return 'chakra';
          }
          if (id.includes('/react') || id.includes('/scheduler')) return 'react';
          return 'vendor';
        },
      },
    },
  },
});
