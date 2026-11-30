import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'react-app-html-fallback',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          const rawUrl = req.url || '/';
          const [pathname, search] = rawUrl.split('?');

          // Never rewrite API calls, source files, node_modules, or Vite internal endpoints
          if (
            pathname.startsWith('/api') ||
            pathname.startsWith('/src') ||
            pathname.startsWith('/node_modules') ||
            pathname.startsWith('/@')
          ) {
            return next();
          }

          // Rewrite root navigation or client routes without extensions to app.html
          const accept = req.headers && req.headers.accept;
          const isHtmlRequest = pathname === '/' || (accept && accept.includes('text/html'));

          if (isHtmlRequest && (pathname === '/' || !pathname.includes('.'))) {
            req.url = '/app.html' + (search ? `?${search}` : '');
          }

          next();
        });
      }
    }
  ],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true
      }
    }
  },
  build: {
    rollupOptions: {
      input: {
        app: './app.html'
      }
    }
  }
});
