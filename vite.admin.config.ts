import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// 獨立營運管理後台專用 Vite 設定 (Port 3001)
export default defineConfig({
  cacheDir: path.resolve(__dirname, 'node_modules/.vite-admin'),
  root: path.resolve(__dirname, 'admin'),
  publicDir: path.resolve(__dirname, 'public'),
  plugins: [react()],
  build: {
    outDir: path.resolve(__dirname, 'dist-admin'),
    emptyOutDir: true,
  },
  server: {
    host: '0.0.0.0',
    port: 3001,
    strictPort: true,
    allowedHosts: true,
    fs: {
      allow: [__dirname],
    },
    proxy: {
      '/api/admin': 'http://127.0.0.1:3091',
      '/api/media': 'http://127.0.0.1:3091',
      '/event-bundles': 'http://127.0.0.1:3091',
      '/event-bridge.js': 'http://127.0.0.1:3091',
    },
  },
});
