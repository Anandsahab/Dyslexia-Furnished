// test_files/test_phase3e_integration.js
// Phase 3E End-to-End Integration & Member 3 Completion Verification Suite

const assert = require('assert');
const fs = require('fs');
const path = require('path');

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
  location: { pathname: '/', search: '', href: '' },
  scrollY: 0,
  innerHeight: 900,
  innerWidth: 1280,
  addEventListener() {},
  removeEventListener() {},
  scrollTo() {}
};

async function runPhase3EIntegrationTests() {
  console.log('==============================================================');
  console.log('   READX PHASE 3E: FINAL END-TO-END INTEGRATION VERIFICATION  ');
  console.log('==============================================================\n');

  let passed = 0;
  let failed = 0;

  async function runTest(name, fn) {
    try {
      await fn();
      console.log(`✅ PASS: ${name}`);
      passed += 1;
    } catch (err) {
      console.error(`❌ FAIL: ${name}`);
      console.error(`   Error: ${err.message}`);
      failed += 1;
    }
  }

  const vite = await import('vite');
  const react = await import('react');
  const reactDomServer = await import('react-dom/server');
  const reactRouterDom = await import('react-router-dom');

  const server = await vite.createServer({
    root: ROOT_DIR,
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'silent'
  });

  try {
    const authMod = await server.ssrLoadModule('/src/context/AuthContext.jsx');
    const authServiceMod = await server.ssrLoadModule('/src/services/authService.js');
    const a11yMod = await server.ssrLoadModule('/src/context/AccessibilityContext.jsx');
    const topicsMod = await server.ssrLoadModule('/src/data/topicsData.js');
    const articlesMod = await server.ssrLoadModule('/src/data/articlesData.js');
    const storageMod = await server.ssrLoadModule('/src/services/storageService.js');
    const parserMod = await server.ssrLoadModule('/src/services/documentParserService.js');
    const geminiMod = await server.ssrLoadModule('/src/services/geminiService.js');
    const visualMod = await server.ssrLoadModule('/src/components/reader/VisualLearningView.jsx');
    const notesMod = await server.ssrLoadModule('/src/components/reader/NotesDrawer.jsx');
    const appLayoutMod = await server.ssrLoadModule('/src/components/layout/AppLayout.jsx');
    const libMod = await server.ssrLoadModule('/src/pages/LibraryPage.jsx');
    const readerMod = await server.ssrLoadModule('/src/pages/ReaderPage.jsx');
    const uploadMod = await server.ssrLoadModule('/src/pages/UploadPage.jsx');
    const homeMod = await server.ssrLoadModule('/src/pages/HomePage.jsx');
    const loginMod = await server.ssrLoadModule('/src/pages/LoginPage.jsx');
    const practiceMod = await server.ssrLoadModule('/src/pages/PracticePage.jsx');
    const profileMod = await server.ssrLoadModule('/src/pages/ProfilePage.jsx');
    const progressMod = await server.ssrLoadModule('/src/pages/ProgressPage.jsx');

    const { AuthProvider } = authMod;
    const { authService } = authServiceMod;
    const { AccessibilityProvider } = a11yMod;
    const { getAllTopics } = topicsMod;
    const { resolveArticleId } = articlesMod;
    const { storageService } = storageMod;
    const { parseDocument } = parserMod;
    const { geminiService } = geminiMod;
    const { VisualLearningView, validateVisualSchema, clearVisualLearningCache } = visualMod;
    const { NotesDrawer } = notesMod;
    const { AppLayout } = appLayoutMod;
    const { LibraryPage } = libMod;
    const { ReaderPage, resolveReaderTarget, getCanonicalProgressKey } = readerMod;
    const { UploadPage } = uploadMod;

    function renderRoute(initialEntry) {
      const { Routes, Route, Navigate, MemoryRouter } = reactRouterDom;
      return reactDomServer.renderToStaticMarkup(
        react.createElement(
          MemoryRouter,
          { initialEntries: [initialEntry] },
          react.createElement(
            AuthProvider,
            null,
            react.createElement(
              AccessibilityProvider,
              null,
              react.createElement(
                Routes,
                null,
                react.createElement(
                  Route,
                  { element: react.createElement(AppLayout) },
                  react.createElement(Route, { path: '/', element: react.createElement(homeMod.HomePage) }),
                  react.createElement(Route, { path: '/login', element: react.createElement(loginMod.LoginPage) }),
                  react.createElement(Route, { path: '/library', element: react.createElement(LibraryPage) }),
                  react.createElement(Route, { path: '/upload', element: react.createElement(UploadPage) }),
                  react.createElement(Route, { path: '/reader', element: react.createElement(ReaderPage) }),
                  react.createElement(Route, { path: '/practice', element: react.createElement(practiceMod.PracticePage) }),
                  react.createElement(Route, { path: '/profile', element: react.createElement(profileMod.ProfilePage) }),
                  react.createElement(Route, { path: '/progress', element: react.createElement(progressMod.ProgressPage) }),
                  react.createElement(Route, { path: '*', element: react.createElement(Navigate, { to: '/', replace: true }) })
                )
              )
            )
          )
        )
      );
    }

    // 1. Library to Reader navigation
    await runTest('1. Library browse & TopicWorkspace expose valid Reader links', async () => {
      localStorage.clear();
      const libHtml = renderRoute('/library');
      assert(libHtml.includes('/reader?articleId=binary-search&amp;topicId=binary-search'));

      const wsHtml = renderRoute('/library?topic=binary-search');
      assert(wsHtml.includes('Python'));
      assert(wsHtml.includes('Java'));
      assert(wsHtml.includes('C++'));
      assert(wsHtml.includes('Read in Studio'));
    });

    // 2. All 18 topic article resolutions
    await runTest('2. All 18 topics (10 DSA + 8 AI/ML) resolve end-to-end into Reader', async () => {
      const topics = getAllTopics();
      assert.strictEqual(topics.length, 18);
      for (const topic of topics) {
        const artId = resolveArticleId(topic.id);
        const resolved = resolveReaderTarget({ articleId: artId, topicId: topic.id, userId: 'usr_guest' });
        assert.strictEqual(resolved.status, 'found');
        const html = renderRoute(`/reader?articleId=${encodeURIComponent(artId)}&topicId=${encodeURIComponent(topic.id)}`);
        assert(html.includes('Reading Progress'), `Reader missing studio chrome for ${topic.id}`);
      }
    });

    // 3. Topic progress synchronization
    await runTest('3. Reader progress synchronizes with Library cards using canonical topic IDs', async () => {
      localStorage.clear();
      const sortingRes = resolveReaderTarget({
        articleId: 'sorting-algorithms',
        topicId: 'sorting',
        userId: 'usr_guest'
      });
      const key = getCanonicalProgressKey(sortingRes.item);
      assert.strictEqual(key, 'sorting');

      storageService.setReadingProgress(key, 100, 'usr_guest');
      const libHtml = renderRoute('/library');
      assert(libHtml.includes('Completed'), 'Library card should display Completed status');
    });

    // 4 & 5. Upload -> parse -> persist -> Document Reader via docId
    await runTest('4-5. Real PDF sample parses, persists, and opens via /reader?docId=...', async () => {
      localStorage.clear();
      const pdfBytes = fs.readFileSync(path.join(ROOT_DIR, 'test_files/test.pdf'));
      const fakePdfFile = {
        name: 'test.pdf',
        type: 'application/pdf',
        size: pdfBytes.length,
        async arrayBuffer() {
          return pdfBytes.buffer.slice(pdfBytes.byteOffset, pdfBytes.byteOffset + pdfBytes.byteLength);
        }
      };

      const parsedPdf = await parseDocument(fakePdfFile, { skipDataUrl: true });
      assert.strictEqual(parsedPdf.ext, 'pdf');
      const saved = storageService.addUpload(parsedPdf, 'usr_guest');
      assert.strictEqual(saved.success, true);

      const uploadHtml = renderRoute('/upload');
      assert(uploadHtml.includes(`/reader?docId=${encodeURIComponent(saved.document.id)}`));

      const docReaderHtml = renderRoute(`/reader?docId=${encodeURIComponent(saved.document.id)}`);
      assert(docReaderHtml.includes('test'));
      assert(docReaderHtml.includes('Layout C Modal'));
    });

    // 6. Legacy notes compatibility
    await runTest('6. Legacy readx_notes_doc_* and readx_notes_topic_* keys integrate seamlessly', async () => {
      localStorage.clear();
      localStorage.setItem(
        'readx_notes_doc_upload-100',
        JSON.stringify([{ id: 'nd1', text: 'Legacy PDF study note', createdAt: '2026-01-01T00:00:00Z' }])
      );
      localStorage.setItem(
        'readx_notes_topic_graphs',
        JSON.stringify([{ id: 'nt1', text: 'BFS uses queue', createdAt: '2026-01-01T00:00:00Z' }])
      );

      const docNotesHtml = reactDomServer.renderToStaticMarkup(
        react.createElement(NotesDrawer, {
          isOpen: true,
          onClose: () => {},
          noteType: 'doc',
          targetId: 'upload-100',
          title: 'Upload 100'
        })
      );
      assert(docNotesHtml.includes('Legacy PDF study note'));

      const topicNotesHtml = reactDomServer.renderToStaticMarkup(
        react.createElement(NotesDrawer, {
          isOpen: true,
          onClose: () => {},
          noteType: 'topic',
          targetId: 'graphs',
          title: 'Graphs'
        })
      );
      assert(topicNotesHtml.includes('BFS uses queue'));
    });

    // 7 & 8. Visual Learning schema validation, Gemini integration, error & retry state
    await runTest('7-8. Visual Learning validates schema, calls geminiService cleanly, and handles errors/retry', async () => {
      clearVisualLearningCache();

      // Schema validator tests
      assert.strictEqual(validateVisualSchema(null).valid, false);
      assert.strictEqual(
        validateVisualSchema({ visualType: 'other', conceptCards: [{ term: 'A' }] }).valid,
        false
      );
      assert.strictEqual(
        validateVisualSchema({ visualType: 'concept_cards', conceptCards: [] }).valid,
        false
      );
      const validPayload = {
        title: 'Binary Search',
        visualType: 'concept_cards',
        summary: 'Divide and conquer searching over sorted arrays.',
        conceptCards: [
          {
            id: 'card-1',
            term: 'Midpoint Check',
            definition: 'Compare target against middle index.',
            plainExplanation: 'Cut the list in half each step.',
            keyTakeaway: 'Runs in O(log n) time.',
            sourceQuote: 'eliminates half of the remaining elements'
          }
        ]
      };
      assert.strictEqual(validateVisualSchema(validPayload).valid, true);

      // Verify geminiService.visualizeContent relays HTTP 429 rate-limit error cleanly without inventing cards
      const originalFetch = global.fetch;
      global.fetch = async () => ({
        ok: false,
        status: 429,
        statusText: 'Too Many Requests',
        headers: { get: () => 'application/json' },
        text: async () =>
          JSON.stringify({
            success: false,
            code: 'RATE_LIMIT_EXCEEDED',
            error: 'AI service rate limit exceeded. Please wait a moment and retry.'
          })
      });
      await assert.rejects(
        () => geminiService.visualizeContent('Binary search requires sorted input data arrays.'),
        /rate limit/i
      );

      // Verify valid response returns concept_cards structure cleanly
      global.fetch = async () => ({
        ok: true,
        status: 200,
        statusText: 'OK',
        headers: { get: () => 'application/json' },
        text: async () => JSON.stringify({ success: true, visualType: 'concept_cards', visualData: validPayload })
      });
      const res = await geminiService.visualizeContent('Binary search requires sorted input data arrays.');
      assert.strictEqual(res.conceptCards[0].term, 'Midpoint Check');
      global.fetch = originalFetch;

      // Verify VisualLearningView UI handles <30 char content cleanly
      const shortHtml = reactDomServer.renderToStaticMarkup(
        react.createElement(VisualLearningView, {
          documentId: 'short-1',
          title: 'Short',
          plainText: 'Too short.',
          onFallbackToReadX: () => {}
        })
      );
      assert(shortHtml.includes('Insufficient Text'));
      assert(shortHtml.includes('Switch to ReadX Mode'));
    });

    // 9. Accessibility settings & CSS token verification across pages
    await runTest('9. Accessibility settings work across pages and CSS modules use valid theme tokens', async () => {
      localStorage.clear();
      localStorage.setItem('readx_user_usr_guest_dyslexia_mode', 'true');
      localStorage.setItem(
        'readx_user_usr_guest_accessibility_settings',
        JSON.stringify({
          textSize: 22,
          readingWidth: 'wide',
          theme: 'cream',
          rulerEnabled: true,
          readingFocus: true
        })
      );

      for (const route of ['/library', '/upload', '/reader?articleId=binary-search&topicId=binary-search']) {
        const html = renderRoute(route);
        assert(html.includes('reading-ruler'), `Expected global ReadingRuler mounted on ${route}`);
        assert(html.includes('pointer-events:none'), `ReadingRuler must be non-blocking on ${route}`);
      }

      const cssFiles = [
        'src/components/reader/NotesDrawer.module.css',
        'src/components/reader/ReaderComponents.module.css',
        'src/pages/ReaderPage.module.css',
        'src/pages/UploadPage.module.css'
      ];
      for (const cssPath of cssFiles) {
        const css = fs.readFileSync(path.join(ROOT_DIR, cssPath), 'utf8');
        assert(!css.includes('--accent-primary'), `${cssPath} must use --accent instead of --accent-primary`);
        assert(!css.includes('--fs-xs'), `${cssPath} must use --fs-caption instead of --fs-xs`);
      }
    });

    // 10. Guest vs Authenticated user storage isolation
    await runTest('10. Guest and authenticated user storage remain strictly isolated', async () => {
      localStorage.clear();
      authService.init();
      storageService.addUpload(
        { id: 'guest-doc-1', title: 'Guest Private Doc', filename: 'guest.txt', ext: 'txt', content: 'Guest text' },
        'usr_guest'
      );

      const loginRes = authService.login({
        email: 'tanisha@readx.app',
        password: 'password123',
        rememberMe: true
      });
      assert.strictEqual(loginRes.success, true);

      const authUploads = storageService.getUploads(loginRes.user.id);
      assert.strictEqual(authUploads.length, 0, 'Authenticated user must not inherit guest uploads');
      const guestUploads = storageService.getUploads('usr_guest');
      assert.strictEqual(guestUploads.length, 1);
      authService.logout();
    });

    // 11 & 12. Browser routes + Member 1/2 & Member 4 integrity
    await runTest('11-12. All routes render and Member 1/2/4 & protected files remain intact', async () => {
      for (const route of ['/', '/login', '/library', '/upload', '/reader', '/practice', '/profile', '/progress']) {
        const html = renderRoute(route);
        assert(html.length > 100, `Route ${route} failed to render`);
      }

      const protectedFiles = [
        'api/db.js',
        'api/gemini.js',
        'api/notes.js',
        'src/pages/HomePage.jsx',
        'src/pages/LoginPage.jsx',
        'src/pages/SignupPage.jsx',
        'src/pages/ForgotPasswordPage.jsx',
        'src/pages/PracticePage.jsx',
        'src/pages/ProfilePage.jsx',
        'src/pages/ProgressPage.jsx',
        'index.html',
        'library.html',
        'reader.html',
        'upload.html'
      ];
      for (const file of protectedFiles) {
        assert.ok(fs.existsSync(path.join(ROOT_DIR, file)), `Protected file missing: ${file}`);
      }
    });
  } finally {
    await server.close();
  }

  console.log('\n--------------------------------------------------------------');
  console.log(`PHASE 3E INTEGRATION SUMMARY: ${passed} passed, ${failed} failed`);
  console.log('--------------------------------------------------------------\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runPhase3EIntegrationTests().catch((err) => {
  console.error('Fatal Phase 3E integration error:', err);
  process.exit(1);
});
