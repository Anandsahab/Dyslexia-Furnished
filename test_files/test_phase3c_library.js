// test_files/test_phase3c_library.js
// Automated verification suite for ReadX Phase 3C: Library React Migration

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
  location: { pathname: '/library', search: '', href: '' },
  scrollY: 0,
  innerHeight: 900,
  addEventListener() {},
  removeEventListener() {},
  scrollTo() {}
};

async function runPhase3CTests() {
  console.log('========================================================');
  console.log('   READX PHASE 3C: LIBRARY REACT MIGRATION VERIFICATION ');
  console.log('========================================================\n');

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

  // 1. Isolation & File Existence Check
  try {
    const requiredFiles = [
      'src/pages/LibraryPage.jsx',
      'src/pages/LibraryPage.module.css',
      'src/components/library/TopicWorkspace.jsx',
      'src/components/library/TopicWorkspace.module.css',
      'src/components/library/CodeLab.jsx',
      'src/components/library/TopicVisualizer.jsx'
    ];
    for (const f of requiredFiles) {
      assert.ok(fs.existsSync(path.join(ROOT_DIR, f)), `Missing Phase 3C file: ${f}`);
    }

    const protectedFiles = [
      'api/db.js',
      'api/gemini.js',
      'api/notes.js',
      'api/streak.js',
      'library.html',
      'js/library.js',
      'css/library.css',
      'src/pages/PracticePage.jsx',
      'src/pages/ProfilePage.jsx',
      'src/pages/ProgressPage.jsx',
      'src/pages/ReaderPage.jsx',
      'src/pages/UploadPage.jsx'
    ];
    for (const f of protectedFiles) {
      assert.ok(fs.existsSync(path.join(ROOT_DIR, f)), `Protected/legacy file missing: ${f}`);
    }

    recordPass('Phase 3C files created and protected/legacy files preserved');
  } catch (e) {
    recordFail('Isolation & file existence check', e);
  }

  let viteServer = null;
  try {
    const { createServer } = await import('vite');
    viteServer = await createServer({
      configFile: path.join(ROOT_DIR, 'vite.config.mjs'),
      server: { middlewareMode: true }
    });

    const React = (await import('react')).default;
    const { renderToString } = await import('react-dom/server');
    const { MemoryRouter, Routes, Route } = await import('react-router-dom');

    const { AuthProvider } = await viteServer.ssrLoadModule('/src/context/AuthContext.jsx');
    const { AccessibilityProvider } = await viteServer.ssrLoadModule('/src/context/AccessibilityContext.jsx');
    const { AppLayout } = await viteServer.ssrLoadModule('/src/components/layout/AppLayout.jsx');
    const { LibraryPage } = await viteServer.ssrLoadModule('/src/pages/LibraryPage.jsx');
    const { TopicWorkspace } = await viteServer.ssrLoadModule('/src/components/library/TopicWorkspace.jsx');
    const { CodeLab } = await viteServer.ssrLoadModule('/src/components/library/CodeLab.jsx');
    const { TopicVisualizer } = await viteServer.ssrLoadModule('/src/components/library/TopicVisualizer.jsx');
    const { getAllTopics, getTopicById, getTopicsByCategory, searchTopics } = await viteServer.ssrLoadModule('/src/data/topicsData.js');
    const { resolveArticleId, getArticleById } = await viteServer.ssrLoadModule('/src/data/articlesData.js');
    const { storageService } = await viteServer.ssrLoadModule('/src/services/storageService.js');

    const allTopics = getAllTopics();
    const dsaTopics = getTopicsByCategory('DSA');
    const mlTopics = getTopicsByCategory('AI/ML');

    // 2. All 18 Topics, 10 DSA, 8 AI/ML Render in LibraryPage
    try {
      assert.strictEqual(allTopics.length, 18, 'Expected 18 topics');
      assert.strictEqual(dsaTopics.length, 10, 'Expected 10 DSA topics');
      assert.strictEqual(mlTopics.length, 8, 'Expected 8 AI/ML topics');

      localStorage.clear();
      const browseHtml = renderToString(
        React.createElement(
          AuthProvider,
          null,
          React.createElement(
            AccessibilityProvider,
            null,
            React.createElement(
              MemoryRouter,
              { initialEntries: ['/library'] },
              React.createElement(
                Routes,
                null,
                React.createElement(
                  Route,
                  { element: React.createElement(AppLayout) },
                  React.createElement(Route, { path: '/library', element: React.createElement(LibraryPage) })
                )
              )
            )
          )
        )
      );

      const normalizedBrowseHtml = browseHtml.replace(/&amp;/g, '&');
      for (const t of allTopics) {
        assert.ok(normalizedBrowseHtml.includes(`data-topic-id="${t.id}"`), `Topic card missing in SSR output: ${t.id}`);
        assert.ok(normalizedBrowseHtml.includes(t.title), `Topic title missing in SSR output: ${t.title}`);
      }
      for (const t of dsaTopics) {
        assert.ok(normalizedBrowseHtml.includes(t.title), `DSA topic missing: ${t.title}`);
      }
      for (const t of mlTopics) {
        assert.ok(normalizedBrowseHtml.includes(t.title), `AI/ML topic missing: ${t.title}`);
      }

      assert.ok(browseHtml.includes('Search topics'), 'Search input must render');
      assert.ok(browseHtml.includes('>All<') && browseHtml.includes('>DSA<') && browseHtml.includes('>AI/ML<'), 'Category filter tabs must render');
      recordPass('All 18 topics (10 DSA + 8 AI/ML), search bar, and category filters render cleanly');
    } catch (e) {
      recordFail('LibraryPage browse rendering', e);
    }

    // 3. Search + Category Filters Combination & Empty State
    try {
      const searchOnly = searchTopics('search', 'all');
      assert.ok(searchOnly.some(t => t.id === 'binary-search'));

      const combinedMatch = searchTopics('regression', 'AI/ML');
      assert.strictEqual(combinedMatch.length, 2, 'Linear & Logistic Regression must match AI/ML + regression');

      const combinedMismatch = searchTopics('regression', 'DSA');
      assert.strictEqual(combinedMismatch.length, 0, 'AI/ML term under DSA filter must return empty');

      const emptyRes = searchTopics('zzzz-nonexistent-topic', 'all');
      assert.strictEqual(emptyRes.length, 0);

      const libSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/pages/LibraryPage.jsx'), 'utf8');
      assert.ok(libSrc.includes('No matching topics') && libSrc.includes('handleClearFilters'), 'Empty search state and clear filters button must be wired');
      recordPass('Search, category filters, combined filtering, and empty state verified');
    } catch (e) {
      recordFail('Search & filters', e);
    }

    // 4. All 18 Topics Resolve to Reader Article IDs & Links
    try {
      localStorage.clear();
      const browseHtml = renderToString(
        React.createElement(
          AuthProvider,
          null,
          React.createElement(
            AccessibilityProvider,
            null,
            React.createElement(
              MemoryRouter,
              { initialEntries: ['/library'] },
              React.createElement(LibraryPage)
            )
          )
        )
      );

      for (const t of allTopics) {
        const resolvedId = resolveArticleId(t.id);
        const article = getArticleById(t.id);
        assert.ok(resolvedId && article, `Topic ${t.id} must resolve to an article`);
        const expectedHref = `/reader?articleId=${encodeURIComponent(resolvedId)}&amp;topicId=${encodeURIComponent(t.id)}`;
        assert.ok(
          browseHtml.includes(expectedHref),
          `Reader link missing or mismatched for ${t.id}: expected ${expectedHref}`
        );
      }

      assert.strictEqual(resolveArticleId('sorting'), 'sorting-algorithms');
      assert.strictEqual(resolveArticleId('graphs'), 'graph-traversal');
      recordPass('All 18 topics resolve to valid Reader links with articleId and topicId query params');
    } catch (e) {
      recordFail('Reader navigation resolution', e);
    }

    // 5. TopicWorkspace, CodeLab (Python/Java/C++ + Copy), and TopicVisualizer
    try {
      for (const t of allTopics) {
        const fullTopic = getTopicById(t.id);
        const wsHtml = renderToString(
          React.createElement(
            AuthProvider,
            null,
            React.createElement(
              AccessibilityProvider,
              null,
              React.createElement(
                MemoryRouter,
                { initialEntries: [`/library?topic=${t.id}`] },
                React.createElement(TopicWorkspace, {
                  topic: fullTopic,
                  allTopics,
                  onBack() {},
                  onSelectTopic() {}
                })
              )
            )
          )
        );
        const normalizedWsHtml = wsHtml.replace(/&amp;/g, '&');
        assert.ok(normalizedWsHtml.includes(t.title), `Workspace missing title for ${t.id}`);
        assert.ok(wsHtml.includes('readx-reading-scope'), `Workspace missing ReadX accessibility scope for ${t.id}`);
        assert.ok(wsHtml.includes('Python') && wsHtml.includes('Java') && wsHtml.includes('C++'), `CodeLab language tabs missing for ${t.id}`);
        assert.ok(wsHtml.includes('Copy Code'), `Copy Code button missing for ${t.id}`);
        assert.ok(wsHtml.includes('Interactive Visual Model'), `Visualizer panel missing for ${t.id}`);
      }

      // Deep-link /library?topic=sorting renders workspace directly in LibraryPage
      const sortingRouteHtml = renderToString(
        React.createElement(
          AuthProvider,
          null,
          React.createElement(
            AccessibilityProvider,
            null,
            React.createElement(
              MemoryRouter,
              { initialEntries: ['/library?topic=sorting'] },
              React.createElement(LibraryPage)
            )
          )
        )
      );
      assert.ok(sortingRouteHtml.includes('Sorting Algorithms'), 'Deep link /library?topic=sorting must load workspace');
      assert.ok(sortingRouteHtml.includes('Merge Sort Stages'), 'Sorting visualizer must render');
      assert.ok(sortingRouteHtml.includes('articleId=sorting-algorithms&amp;topicId=sorting'), 'Workspace Reader link must use resolved articleId and topicId');

      // Check CodeLab has clipboard wiring + fallback and honest static preview label
      const codeLabSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/components/library/CodeLab.jsx'), 'utf8');
      assert.ok(codeLabSrc.includes('navigator.clipboard') && codeLabSrc.includes("execCommand('copy')"), 'Copy functionality must support clipboard API + fallback');
      assert.ok(codeLabSrc.includes('Static Reference') && codeLabSrc.includes('Preview Sample Output'), 'CodeLab must label sample output honestly');

      // Ensure no static placeholder video tab or fake buttons exist
      const vizSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/components/library/TopicVisualizer.jsx'), 'utf8');
      assert.ok(!vizSrc.includes('Educational video for this topic'), 'No fake video placeholder allowed');

      recordPass('TopicWorkspace, CodeLab (Python/Java/C++ & Copy), and TopicVisualizer verified across all 18 topics');
    } catch (e) {
      recordFail('Workspace, CodeLab & Visualizer', e);
    }

    // 6. Storage Integration & Phase 3A Accessibility Parity
    try {
      localStorage.clear();
      sessionStorage.clear();

      // Guest user topic visit tracking via storageService
      storageService.markTopicVisited('binary-search', 'usr_guest');
      storageService.setReadingProgress('binary-search', 100, 'usr_guest');
      const visits = storageService.getTopicVisits('usr_guest');
      assert.ok(visits.includes('binary-search'), 'Topic visit must persist in user-scoped storage');
      assert.strictEqual(storageService.getReadingProgress('binary-search', 'usr_guest'), 100);
      assert.ok(localStorage.getItem('readx_user_usr_guest_topic-visits').includes('binary-search'));

      // Verify LibraryPage renders Completed status for visited topic + preserves Phase 3A ReadingRuler when enabled
      localStorage.setItem('readx_user_usr_guest_dyslexia_mode', 'true');
      localStorage.setItem('readx_user_usr_guest_accessibility_settings', JSON.stringify({
        textSize: 20,
        readingWidth: 'wide',
        theme: 'cream',
        readingFocus: true,
        rulerEnabled: true
      }));

      const accessibleHtml = renderToString(
        React.createElement(
          AuthProvider,
          null,
          React.createElement(
            AccessibilityProvider,
            null,
            React.createElement(
              MemoryRouter,
              { initialEntries: ['/library'] },
              React.createElement(
                Routes,
                null,
                React.createElement(
                  Route,
                  { element: React.createElement(AppLayout) },
                  React.createElement(Route, { path: '/library', element: React.createElement(LibraryPage) })
                )
              )
            )
          )
        )
      );

      assert.ok(accessibleHtml.includes('Completed'), 'Visited topic must display Completed status on Library card');
      assert.ok(accessibleHtml.includes('id="global-reading-ruler"'), 'Phase 3A ReadingRuler must remain mounted on LibraryPage');
      assert.ok(accessibleHtml.includes('Reading accessibility settings'), 'Phase 3A Navbar accessibility controls must remain active on LibraryPage');

      recordPass('User-scoped storage integration and Phase 3A accessibility compatibility verified');
    } catch (e) {
      recordFail('Storage & accessibility compatibility', e);
    }
  } catch (e) {
    recordFail('Phase 3C test initialization', e);
  } finally {
    if (viteServer) {
      await viteServer.close();
    }
  }

  console.log('\n--------------------------------------------------------');
  console.log(`Phase 3C Verification Summary: ${passed} passed, ${failed} failed.`);
  console.log('--------------------------------------------------------');

  if (failed > 0) process.exit(1);
}

runPhase3CTests();
