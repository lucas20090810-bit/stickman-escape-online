import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// 玩家前台專用 Vite 設定 (Port 3000) — 完全封鎖 /admin 與後台原始碼存取
export default defineConfig({
  cacheDir: 'node_modules/.vite-player',
  plugins: [
    react(),
    {
      name: 'block-admin-from-player',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          const url = req.url || '';
          if (url.startsWith('/admin') || url.startsWith('/src/admin') || url.startsWith('/api/admin')) {
            res.statusCode = 404;
            res.setHeader('Content-Type', 'text/plain; charset=utf-8');
            res.end('404 Not Found');
            return;
          }
          next();
        });
      },
    },
  ],
  build: {
    outDir: 'dist-player',
    emptyOutDir: true,
  },
  server: {
    host: '0.0.0.0',
    port: 3000,
    strictPort: true,
    allowedHosts: true,
    proxy: {
      '/api': 'http://127.0.0.1:3090',
      '/event-bundles': 'http://127.0.0.1:3090',
      '/event-bridge.js': 'http://127.0.0.1:3090',
      '/socket.io': {
        target: 'http://127.0.0.1:3090',
        ws: true,
      },
    },
  },
});
