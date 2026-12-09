import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

// https://vite.js.org/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(fileURLToPath(new URL('.', import.meta.url)), './src'),
    },
  },
  server: {
    port: 5173,
    strictPort: true,
  },
  preview: {
    port: 5173,
    strictPort: true,
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/react') || id.includes('/node_modules/scheduler')) return 'vendor-react';
          if (id.includes('/node_modules/recharts') || id.includes('/node_modules/d3-')) return 'vendor-charts';
          if (id.includes('/node_modules/jspdf') || id.includes('/node_modules/html2canvas') || id.includes('/node_modules/html-to-image')) return 'vendor-pdf';
        },
      },
    },
  },
});
