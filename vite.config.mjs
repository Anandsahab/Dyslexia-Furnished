import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);

function loadLocalEnv() {
  for (const file of ['.env.local', '.env']) {
    const fullPath = path.resolve(process.cwd(), file);
    if (!fs.existsSync(fullPath)) continue;
    try {
      const raw = fs.readFileSync(fullPath, 'utf8');
      raw.split(/\r?\n/).forEach((line) => {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) return;
        const eq = trimmed.indexOf('=');
        if (eq > 0) {
          const k = trimmed.slice(0, eq).trim();
          const v = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
          if (!process.env[k]) {
            process.env[k] = v;
          }
        }
      });
    } catch {
      // Ignore malformed env file silently without crashing dev server
    }
  }
}

function attachExpressHelpers(res) {
  if (typeof res.status !== 'function') {
    res.status = function (code) {
      res.statusCode = code;
      return res;
    };
  }
  if (typeof res.json !== 'function') {
    res.json = function (obj) {
      if (!res.headersSent) {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
      }
      res.end(JSON.stringify(obj));
      return res;
    };
  }
}

async function readRequestBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        resolve(raw);
      }
    });
    req.on('error', () => resolve({}));
  });
}

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'local-api-and-spa-fallback',
      configureServer(server) {
        loadLocalEnv();

        const apiMap = {
          '/api/gemini': './api/gemini.js',
          '/api/gemini.js': './api/gemini.js',
          '/api/notes': './api/notes.js',
          '/api/notes.js': './api/notes.js',
          '/api/streak': './api/streak.js',
          '/api/streak.js': './api/streak.js'
        };

        server.middlewares.use(async (req, res, next) => {
          const rawUrl = req.url || '/';
          const [pathname, search] = rawUrl.split('?');

          if (Object.prototype.hasOwnProperty.call(apiMap, pathname)) {
            try {
              const handler = require(apiMap[pathname]);
              const queryObj = {};
              if (search) {
                const usp = new URLSearchParams(search);
                usp.forEach((value, key) => {
                  queryObj[key] = value;
                });
              }
              req.query = queryObj;

              const method = (req.method || 'GET').toUpperCase();
              if (method === 'POST' || method === 'PUT' || method === 'DELETE') {
                req.body = await readRequestBody(req);
              }

              attachExpressHelpers(res);
              await handler(req, res);
              if (!res.writableEnded) {
                res.end();
              }
            } catch (err) {
              attachExpressHelpers(res);
              if (!res.writableEnded) {
                res.status(500).json({
                  success: false,
                  error: err?.message || 'Local Vite API middleware error.'
                });
              }
            }
            return;
          }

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
