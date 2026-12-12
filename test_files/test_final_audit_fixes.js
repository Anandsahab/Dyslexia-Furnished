// test_files/test_final_audit_fixes.js
// Regression test suite verifying Final Audit Fixes 1–5:
// 1. Vite production output (dist/index.html + dist/app.html) & Vercel/Vite SPA routing
// 2. Production parser assets in dist/js/ & PDF worker path matching documentParserService
// 3. Default npm run dev / dev-server React SPA serving + /api/* + legacy compatibility
// 4. PracticePage AuthContext currentUser attribution & guest fallback
// 5. LibraryPage workspace open marks 15% In Progress (not 100% Completed) & preserves user isolation

const assert = require('assert');
const fs = require('fs');
const http = require('http');
const path = require('path');
const { EventEmitter } = require('events');

const ROOT_DIR = path.resolve(__dirname, '..');

class StorageMock {
  constructor() {
    this.store = {};
  }
  getItem(key) {
    return Object.prototype.hasOwnProperty.call(this.store, key) ? this.store[key] : null;
  }
  setItem(key, value) {
    this.store[key] = String(value);
  }
  removeItem(key) {
    delete this.store[key];
  }
  clear() {
    this.store = {};
  }
}

global.localStorage = new StorageMock();
global.sessionStorage = new StorageMock();
global.window = {
  location: { pathname: '/', search: '', href: '', hostname: 'localhost', port: '5173' },
  scrollTo: () => {},
  addEventListener: () => {},
  removeEventListener: () => {},
  dispatchEvent: () => true
};

function httpRequest(opts) {
  return new Promise((resolve, reject) => {
    const req = http.request(opts, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          body: Buffer.concat(chunks).toString('utf8')
        });
      });
    });
    req.on('error', reject);
    req.end();
  });
}

async function runTests() {
  let passed = 0;
  let failed = 0;

  function recordPass(msg) {
    console.log(`[PASS] ${msg}`);
    passed++;
  }

  function recordFail(msg, err) {
    console.error(`[FAIL] ${msg}: ${err.stack || err.message}`);
    failed++;
  }

  // FIX 1 & 2: Production dist/, HTML entry, parser assets & Vercel rewrites
  try {
    const appHtmlPath = path.join(ROOT_DIR, 'dist', 'app.html');
    const indexHtmlPath = path.join(ROOT_DIR, 'dist', 'index.html');
    assert.ok(fs.existsSync(appHtmlPath), 'dist/app.html must exist after npm run build');
    assert.ok(fs.existsSync(indexHtmlPath), 'dist/index.html must exist after npm run build');

    const appHtml = fs.readFileSync(appHtmlPath, 'utf8');
    const indexHtml = fs.readFileSync(indexHtmlPath, 'utf8');
    assert.strictEqual(indexHtml, appHtml, 'dist/index.html must mirror bundled dist/app.html');
    assert.ok(indexHtml.includes('<div id="root"></div>'), 'dist/index.html must contain React root');
    assert.ok(/\/assets\/app-[^"]+\.js/.test(indexHtml), 'dist/index.html must reference built bundle JS');

    const parserSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/services/documentParserService.js'), 'utf8');
    const requiredRuntimeLibs = [
      'pdf.min.js',
      'pdf.worker.min.js',
      'mammoth.browser.min.js',
      'xlsx.mini.min.js'
    ];
    for (const lib of requiredRuntimeLibs) {
      assert.ok(parserSrc.includes(`/js/${lib}`), `documentParserService must reference /js/${lib}`);
      assert.ok(fs.existsSync(path.join(ROOT_DIR, 'public', 'js', lib)), `Missing public/js/${lib}`);
      assert.ok(fs.existsSync(path.join(ROOT_DIR, 'dist', 'js', lib)), `Missing dist/js/${lib}`);
    }

    const vercelConfig = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'vercel.json'), 'utf8'));
    assert.strictEqual(vercelConfig.outputDirectory, 'dist', 'vercel.json must serve from dist');
    const rewrites = vercelConfig.rewrites || [];
    assert.ok(rewrites.some((r) => r.source === '/api/gemini' && r.destination === '/api/gemini.js'));
    assert.ok(rewrites.some((r) => r.source === '/api/notes' && r.destination === '/api/notes.js'));
    assert.ok(rewrites.some((r) => r.source === '/api/streak' && r.destination === '/api/streak.js'));

    const spaRule = rewrites.find((r) => r.destination === '/index.html');
    assert.ok(spaRule, 'vercel.json must configure SPA fallback rewrite to /index.html');

    // Convert Vercel path pattern /((?!api/|assets/|js/|app\\.html$).*) check against React routes and excluded assets
    const spaRegex = new RegExp(`^${spaRule.source}$`);
    for (const spaRoute of ['/', '/library', '/practice', '/profile', '/reader', '/upload', '/login', '/signup']) {
      assert.ok(spaRegex.test(spaRoute), `Vercel SPA rewrite must match ${spaRoute}`);
    }
    for (const bypassPath of ['/api/gemini', '/api/notes', '/api/streak', '/assets/app.js', '/js/pdf.min.js', '/app.html']) {
      assert.ok(!spaRegex.test(bypassPath), `Vercel SPA rewrite must NOT shadow ${bypassPath}`);
    }

    recordPass('Fixes 1 & 2: dist/index.html, dist/app.html, dist/js/* parsers/worker, and Vercel SPA + API rewrites verified');
  } catch (err) {
    recordFail('Fixes 1 & 2 production build & Vercel checks', err);
  }

  // FIX 1b & 3: package.json npm run dev -> Vite React + Vite SPA middleware + dev-server SPA & legacy routes
  let viteServer = null;
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));
    assert.strictEqual(pkg.scripts.dev, 'vite', 'Default npm run dev must launch Vite React app');
    assert.strictEqual(pkg.scripts['dev:legacy'], 'node dev-server.js', 'dev:legacy preserved');

    const { createServer } = await import('vite');
    viteServer = await createServer({
      root: ROOT_DIR,
      configFile: path.join(ROOT_DIR, 'vite.config.mjs'),
      server: { middlewareMode: true }
    });

    const spaRoutes = ['/', '/library', '/practice', '/profile', '/reader', '/upload', '/login', '/signup'];
    for (const r of spaRoutes) {
      const req = new EventEmitter();
      req.url = r;
      req.method = 'GET';
      req.headers = { accept: 'text/html' };
      const res = { statusCode: 200, setHeader() {}, getHeader() {}, end() {} };
      for (const layer of viteServer.middlewares.stack) {
        if (layer.handle.length === 3) {
          await new Promise((resolve) => {
            layer.handle(req, res, () => resolve());
            if (req.url.startsWith('/app.html')) resolve();
          });
          if (req.url.startsWith('/app.html')) break;
        }
      }
      assert.strictEqual(req.url, '/app.html', `Vite dev SPA fallback must rewrite ${r} -> /app.html`);
    }

    // Verify /api/* middleware bypasses HTML rewrite
    const apiReq = new EventEmitter();
    apiReq.url = '/api/gemini';
    apiReq.method = 'OPTIONS';
    apiReq.headers = { accept: 'application/json' };
    let apiStatus = 0;
    const apiRes = {
      statusCode: 200,
      setHeader() {},
      getHeader() {},
      status(c) { apiStatus = c; this.statusCode = c; return this; },
      end() { apiStatus = apiStatus || this.statusCode; }
    };
    for (const layer of viteServer.middlewares.stack) {
      if (layer.handle.length === 3) {
        await new Promise((resolve) => {
          layer.handle(apiReq, apiRes, () => resolve());
          setTimeout(resolve, 25);
        });
        if (apiStatus === 200) break;
      }
    }
    assert.strictEqual(apiStatus, 200, 'Vite /api/gemini middleware responds 200 on OPTIONS');

    // Verify dev-server.js live HTTP serving of React SPA routes, dist/js/*, legacy *.html, and /api/*
    const devServer = require('../dev-server.js');
    const port = 3249;
    await new Promise((resolve) => devServer.listen(port, resolve));
    try {
      for (const route of ['/', '/library', '/practice', '/profile', '/reader', '/upload', '/login', '/signup']) {
        const res = await httpRequest({ hostname: 'localhost', port, path: route, method: 'GET' });
        assert.strictEqual(res.statusCode, 200, `dev-server route ${route} must return 200`);
        assert.ok(res.body.includes('<div id="root"></div>'), `dev-server route ${route} must serve React SPA HTML`);
      }
      const pdfRes = await httpRequest({ hostname: 'localhost', port, path: '/js/pdf.worker.min.js', method: 'GET' });
      assert.strictEqual(pdfRes.statusCode, 200, 'dev-server must serve /js/pdf.worker.min.js');
      const legacyRes = await httpRequest({ hostname: 'localhost', port, path: '/upload.html', method: 'GET' });
      assert.strictEqual(legacyRes.statusCode, 200, 'Explicit /upload.html remains compatible');
      const apiOpts = await httpRequest({ hostname: 'localhost', port, path: '/api/streak', method: 'OPTIONS' });
      assert.strictEqual(apiOpts.statusCode, 200, 'dev-server /api/streak OPTIONS remains 200');
    } finally {
      await new Promise((resolve) => devServer.close(resolve));
    }

    recordPass('Fixes 1 & 3: npm run dev (vite), SPA fallback routes, dist/js serving, and dev-server compatibility verified');
  } catch (err) {
    recordFail('Fix 3 dev scripts & SPA routing', err);
  }

  // FIX 4 & 5: PracticePage currentUser wiring & LibraryPage progress regression tests
  try {
    const practiceSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/pages/PracticePage.jsx'), 'utf8');
    assert.ok(practiceSrc.includes('const { currentUser } = useAuth();'), 'PracticePage must destructure currentUser');
    assert.ok(practiceSrc.includes('// Owner: Vanshika'), 'PracticePage must preserve owner comment');

    const librarySrc = fs.readFileSync(path.join(ROOT_DIR, 'src/pages/LibraryPage.jsx'), 'utf8');
    assert.ok(librarySrc.includes('// Owner: Tanishka'), 'LibraryPage must preserve owner comment');
    assert.ok(!librarySrc.includes('setReadingProgress(activeTopic.id, 100, userId)'), 'LibraryPage must not force 100% on workspace open');

    const React = (await import('react')).default;
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { MemoryRouter } = await import('react-router-dom');

    const { AuthProvider } = await viteServer.ssrLoadModule('/src/context/AuthContext.jsx');
    const { AccessibilityProvider } = await viteServer.ssrLoadModule('/src/context/AccessibilityContext.jsx');
    const { PracticePage } = await viteServer.ssrLoadModule('/src/pages/PracticePage.jsx');
    const { LibraryPage } = await viteServer.ssrLoadModule('/src/pages/LibraryPage.jsx');
    const { storageService } = await viteServer.ssrLoadModule('/src/services/storageService.js');

    // Fix 4 regression: authenticated user vs guest user in PracticePage
    localStorage.clear();
    sessionStorage.clear();
    const authUser = { id: 'usr_fix4_auth', name: 'Tester Four', email: 't4@readx.app' };
    storageService.recordTopicPractice('dbms', 5, 5, 'SQL & DBMS', [], authUser.id);
    localStorage.setItem('readx-session', JSON.stringify(authUser));

    const authPracticeHtml = renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        { initialEntries: ['/practice'] },
        React.createElement(AuthProvider, null, React.createElement(PracticePage))
      )
    );
    assert.ok(authPracticeHtml.includes('Best 100% ✓'), 'PracticePage attributes and shows authenticated user quiz progress');

    localStorage.removeItem('readx-session');
    const guestPracticeHtml = renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        { initialEntries: ['/practice'] },
        React.createElement(AuthProvider, null, React.createElement(PracticePage))
      )
    );
    assert.ok(!guestPracticeHtml.includes('Best 100% ✓'), 'Guest PracticePage stays isolated from authenticated user');

    // Fix 5 regression: LibraryPage workspace open marks 15% In Progress, never 100% Completed, preserves user isolation
    localStorage.clear();
    storageService.markTopicVisited('binary-search', 'usr_fix5');
    const pctAfterOpen = storageService.setReadingProgress('binary-search', 15, 'usr_fix5');
    assert.strictEqual(pctAfterOpen, 15);
    assert.ok(!storageService.getLearningStats('usr_fix5').topicsCompleted.includes('binary-search'), 'Opening workspace must not add topic to topicsCompleted');

    // Pre-completed topic at 100% remains 100% when revisited at 15%
    storageService.setReadingProgress('arrays', 100, 'usr_fix5');
    const preservedPct = storageService.setReadingProgress('arrays', 15, 'usr_fix5');
    assert.strictEqual(preservedPct, 100);

    // Other user stays at 0% (isolated)
    assert.strictEqual(storageService.getReadingProgress('binary-search', 'usr_fix5_other'), 0);

    localStorage.setItem('readx-session', JSON.stringify({ id: 'usr_fix5', name: 'Lib Tester' }));
    const libHtml = renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        { initialEntries: ['/library'] },
        React.createElement(
          AuthProvider,
          null,
          React.createElement(AccessibilityProvider, null, React.createElement(LibraryPage))
        )
      )
    );
    assert.ok(libHtml.includes('In Progress'), 'LibraryPage renders In Progress for workspace opened without Reader completion');
    assert.ok(libHtml.includes('Completed'), 'LibraryPage still renders Completed when topic actually reached 100%');

    recordPass('Fixes 4 & 5: PracticePage currentUser binding and LibraryPage non-premature progress + isolation verified');
  } catch (err) {
    recordFail('Fixes 4 & 5 integration checks', err);
  } finally {
    if (viteServer) {
      await viteServer.close();
    }
  }

  console.log(`\nFinal Audit Fixes Verification: ${passed} passed, ${failed} failed.`);
  process.exit(failed > 0 ? 1 : 0);
}

runTests().catch((err) => {
  console.error('Fatal regression test error:', err);
  process.exit(1);
});
