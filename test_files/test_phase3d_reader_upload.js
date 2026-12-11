// test_files/test_phase3d_reader_upload.js
// Automated verification suite for ReadX Phase 3D: Reader & Upload React Migration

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
  location: { pathname: '/reader', search: '', href: '' },
  scrollY: 0,
  innerHeight: 900,
  innerWidth: 1280,
  addEventListener() {},
  removeEventListener() {},
  scrollTo() {}
};

async function runPhase3DTests() {
  console.log('==============================================================');
  console.log('   READX PHASE 3D: READER & UPLOAD REACT MIGRATION TESTS      ');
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
    const authCtxMod = await server.ssrLoadModule('/src/context/AuthContext.jsx');
    const a11yCtxMod = await server.ssrLoadModule('/src/context/AccessibilityContext.jsx');
    const topicsMod = await server.ssrLoadModule('/src/data/topicsData.js');
    const articlesMod = await server.ssrLoadModule('/src/data/articlesData.js');
    const storageMod = await server.ssrLoadModule('/src/services/storageService.js');
    const parserMod = await server.ssrLoadModule('/src/services/documentParserService.js');
    const readerPageMod = await server.ssrLoadModule('/src/pages/ReaderPage.jsx');
    const uploadPageMod = await server.ssrLoadModule('/src/pages/UploadPage.jsx');
    const libraryPageMod = await server.ssrLoadModule('/src/pages/LibraryPage.jsx');
    const modalMod = await server.ssrLoadModule('/src/components/reader/LayoutCReaderModal.jsx');
    const notesMod = await server.ssrLoadModule('/src/components/reader/NotesDrawer.jsx');
    const selToolbarMod = await server.ssrLoadModule('/src/components/reader/SelectionToolbar.jsx');
    const visualMod = await server.ssrLoadModule('/src/components/reader/VisualLearningView.jsx');
    const utilsMod = await server.ssrLoadModule('/src/utils/readerUtils.js');

    const { AuthProvider } = authCtxMod;
    const { AccessibilityProvider, useAccessibility } = a11yCtxMod;
    const { getAllTopics } = topicsMod;
    const { getArticleById, resolveArticleId } = articlesMod;
    const { storageService } = storageMod;
    const { validateFile, parseDocument, MAX_FILE_SIZE_BYTES, ALLOWED_EXTENSIONS } = parserMod;
    const { ReaderPage, resolveReaderTarget } = readerPageMod;
    const { UploadPage, filterUploadedDocs } = uploadPageMod;
    const { LibraryPage } = libraryPageMod;
    const { LayoutCReaderModal } = modalMod;
    const { NotesDrawer } = notesMod;
    const { SelectionToolbar } = selToolbarMod;
    const { VisualLearningView } = visualMod;
    const { parseContentToReaderModel } = utilsMod;

    function renderWithProviders(element, initialEntry = '/reader') {
      return reactDomServer.renderToStaticMarkup(
        react.createElement(
          reactRouterDom.MemoryRouter,
          { initialEntries: [initialEntry] },
          react.createElement(
            AuthProvider,
            null,
            react.createElement(AccessibilityProvider, null, element)
          )
        )
      );
    }

    // 1. Reader loads valid article IDs
    await runTest('1. Reader loads valid curated article IDs', async () => {
      const html = renderWithProviders(
        react.createElement(ReaderPage),
        '/reader?articleId=binary-search&topicId=binary-search'
      );
      assert(html.includes('Understanding Binary Search'), 'Expected article title');
      assert(html.includes('Time Complexity'), 'Expected TOC/section content');
      assert(html.includes('Layout C Modal'), 'Expected Layout C Modal launch button');
      assert(html.includes('Notes'), 'Expected Notes control');
    });

    // 2. All 18 Library topics can open Reader
    await runTest('2. All 18 Library topics resolve and render in ReaderPage', async () => {
      const allTopics = getAllTopics();
      assert.strictEqual(allTopics.length, 18, 'Expected 18 topics');
      for (const topic of allTopics) {
        const articleId = resolveArticleId(topic.id);
        assert(articleId, `Expected resolved articleId for ${topic.id}`);
        const resolved = resolveReaderTarget({
          articleId,
          topicId: topic.id,
          userId: 'usr_guest'
        });
        assert.strictEqual(resolved.status, 'found', `Failed to resolve ${topic.id}`);
        const html = renderWithProviders(
          react.createElement(ReaderPage),
          `/reader?articleId=${encodeURIComponent(articleId)}&topicId=${encodeURIComponent(topic.id)}`
        );
        assert(!html.includes('Article Not Found'), `Topic ${topic.id} hit not-found state`);
        assert(
          html.includes('Table of Contents') || html.includes('Reading Progress'),
          `Topic ${topic.id} missing studio UI`
        );
      }
    });

    // 3. Invalid & missing article IDs show an appropriate empty state
    await runTest('3. Invalid and missing article IDs render clear empty state + back-to-Library link', async () => {
      const invalidHtml = renderWithProviders(
        react.createElement(ReaderPage),
        '/reader?articleId=definitely-nonexistent-999'
      );
      assert(invalidHtml.includes('Article Not Found'), 'Expected Article Not Found state');
      assert(invalidHtml.includes('definitely-nonexistent-999'), 'Should display requested invalid ID');
      assert(invalidHtml.includes('href="/library"'), 'Expected Back to Library link');

      const missingHtml = renderWithProviders(react.createElement(ReaderPage), '/reader');
      assert(
        missingHtml.includes('Select an Article or Uploaded Document'),
        'Expected empty state when no article/doc ID is provided'
      );
      assert(missingHtml.includes('href="/library"'), 'Expected Back to Library link on missing ID');
    });

    // 4. Reader loads uploaded documents
    await runTest('4. Reader loads uploaded documents persisted in storageService', async () => {
      localStorage.clear();
      const docRecord = {
        id: 'upload-test-doc-1',
        title: 'Accessibility Architecture Notes',
        filename: 'accessibility-notes.txt',
        ext: 'txt',
        content: 'Dyslexia friendly reading typography improves tracking.\n\nSentence focus isolates key lines.',
        plainText: 'Dyslexia friendly reading typography improves tracking. Sentence focus isolates key lines.',
        hasExtractableText: true,
        wordCount: 12,
        fileSize: 256
      };
      const addRes = storageService.addUpload(docRecord, 'usr_guest');
      assert.strictEqual(addRes.success, true);

      const html = renderWithProviders(
        react.createElement(ReaderPage),
        '/reader?articleId=upload-test-doc-1'
      );
      assert(html.includes('Accessibility Architecture Notes'), 'Uploaded doc title should render');
      assert(
        html.includes('Dyslexia friendly reading typography improves tracking.'),
        'Uploaded doc extracted content should render'
      );
    });

    // 5. Upload validates supported extensions
    await runTest('5. Upload validates supported file extensions cleanly', async () => {
      const requiredExts = ['pdf', 'docx', 'doc', 'ppt', 'pptx', 'xlsx', 'xls', 'csv', 'txt', 'md', 'html', 'json', 'xml', 'rtf'];
      for (const ext of requiredExts) {
        assert(ALLOWED_EXTENSIONS.includes(ext), `Missing supported extension: ${ext}`);
        const res = validateFile({ name: `sample.${ext}`, type: '', size: 1024 });
        assert.strictEqual(res.valid, true, `Expected .${ext} to pass validation`);
      }
    });

    // 6. Upload rejects unsupported / executable / archive files
    await runTest('6. Upload rejects executables, archives, and unsupported formats', async () => {
      for (const badName of ['installer.exe', 'archive.zip', 'script.bat', 'bundle.rar', 'unknown.xyz']) {
        assert.throws(
          () => validateFile({ name: badName, type: '', size: 512 }),
          /not supported|unsupported|cannot be uploaded/i,
          `Expected ${badName} to be rejected`
        );
      }
    });

    // 7. Upload rejects files above 50MB
    await runTest('7. Upload rejects files exceeding 50MB size limit', async () => {
      assert.strictEqual(MAX_FILE_SIZE_BYTES, 50 * 1024 * 1024);
      assert.throws(
        () => validateFile({ name: 'huge.pdf', type: 'application/pdf', size: MAX_FILE_SIZE_BYTES + 1 }),
        /50MB/i
      );
    });

    // 8 & 9 & 10 & 11. Upload integrates documentParserService + storageService + persistence + duplicates
    await runTest('8-11. Upload parses TXT/MD, persists via storageService, filters, and prevents duplicates', async () => {
      localStorage.clear();
      const uploadSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/pages/UploadPage.jsx'), 'utf8');
      assert(uploadSrc.includes('documentParserService.js'), 'UploadPage must import documentParserService');
      assert(uploadSrc.includes('storageService.js'), 'UploadPage must import storageService');
      assert(uploadSrc.includes('Tanishka'), 'Must preserve Tanishka attribution for Phase 2 regression');

      const fakeTxtFile = {
        name: 'study-guide.md',
        type: 'text/markdown',
        size: 120,
        async text() {
          return '# Hash Tables\n\nAverage lookup time is O(1) with a good hash function.';
        },
        async arrayBuffer() {
          return Buffer.from('# Hash Tables\n\nAverage lookup time is O(1) with a good hash function.');
        }
      };

      const parsed = await parseDocument(fakeTxtFile, { includeDataUrl: false });
      assert.strictEqual(parsed.ext, 'md');
      assert.strictEqual(parsed.hasExtractableText, true);

      const firstSave = storageService.addUpload(parsed, 'usr_guest');
      assert.strictEqual(firstSave.success, true);

      // Duplicate check
      const dupSave = storageService.addUpload({ ...parsed, id: 'upload-another' }, 'usr_guest');
      assert.strictEqual(dupSave.success, false);
      assert.strictEqual(dupSave.duplicate, true);

      // Re-render UploadPage from persisted storage
      const html = renderWithProviders(react.createElement(UploadPage), '/upload');
      assert(html.includes('study-guide'), 'Persisted upload should render in UploadPage');
      assert(html.includes('Open Reader'), 'Expected Open Reader button');
      assert(html.includes('Studio View'), 'Expected Studio View navigation link');
      assert(html.includes('Remove'), 'Expected Remove confirmation trigger');

      // Filter helper test
      const docs = storageService.getUploads('usr_guest');
      assert.strictEqual(filterUploadedDocs(docs, 'hash', 'docs').length, 1);
      assert.strictEqual(filterUploadedDocs(docs, 'nonexistent', 'all').length, 0);
    });

    // 12. Reader progress preservation
    await runTest('12. Reader reading progress persists across loads', async () => {
      localStorage.clear();
      storageService.setReadingProgress('sorting-algorithms', 65, 'usr_guest');
      assert.strictEqual(storageService.getReadingProgress('sorting-algorithms', 'usr_guest'), 65);
      const html = renderWithProviders(
        react.createElement(ReaderPage),
        '/reader?articleId=sorting-algorithms&topicId=sorting'
      );
      assert(html.includes('65%'), 'ReaderPage should restore persisted 65% progress');
    });

    // 13. Notes compatibility & collision safety
    await runTest('13. Notes compatibility (readx_notes_*) & non-colliding IDs maintained', async () => {
      localStorage.clear();
      storageService.saveLocalNotes('topic', 'binary-search', [
        { id: 'n1', text: 'Check midpoint overflow guard', createdAt: '2026-01-01T00:00:00Z' }
      ]);
      storageService.saveLocalNotes('document', 'binary-search', [
        { id: 'n2', text: 'Uploaded PDF note with identical title', createdAt: '2026-01-01T00:00:00Z' }
      ]);

      const topicNotes = storageService.getLocalNotes('topic', 'binary-search');
      const docNotes = storageService.getLocalNotes('document', 'binary-search');
      assert.strictEqual(topicNotes[0].text, 'Check midpoint overflow guard');
      assert.strictEqual(docNotes[0].text, 'Uploaded PDF note with identical title');

      // Verify malformed JSON doesn't crash
      const key = storageService.getNotesStorageKey('topic', 'broken-json-id');
      localStorage.setItem(key, '{bad json');
      assert.deepStrictEqual(storageService.getLocalNotes('topic', 'broken-json-id'), []);

      // Verify NotesDrawer renders stored notes & controls
      const drawerHtml = renderWithProviders(
        react.createElement(NotesDrawer, {
          isOpen: true,
          onClose: () => {},
          noteType: 'topic',
          targetId: 'binary-search',
          title: 'Understanding Binary Search'
        })
      );
      assert(drawerHtml.includes('Check midpoint overflow guard'), 'NotesDrawer should display saved notes');
      assert(drawerHtml.includes('Save Note'), 'Expected Save Note button');
      assert(drawerHtml.includes('Delete'), 'Expected Delete control with confirmation workflow');
    });

    // 14. Layout C controls are wired
    await runTest('14. Layout C Reader Modal renders mode tabs, zoom, TTS, ruler, notes, close controls', async () => {
      const sampleItem = {
        id: 'upload-modal-1',
        title: 'Quantum Search Primer',
        filename: 'quantum.txt',
        ext: 'txt',
        content: 'Page one introduction. Second sentence here.\n\n-- Page Break --\n\nPage two details.',
        hasExtractableText: true,
        noteType: 'document'
      };
      const modalHtml = renderWithProviders(
        react.createElement(LayoutCReaderModal, {
          isOpen: true,
          onClose: () => {},
          item: sampleItem,
          initialMode: 'readx'
        })
      );
      for (const expected of [
        'Standard',
        'ReadX',
        'Visual Learning',
        '100%',
        'A−',
        'A+',
        'Theme',
        'Font',
        'Spacing',
        'Ruler',
        'Focus Line',
        'Read Aloud',
        'Notes',
        'Close'
      ]) {
        assert(modalHtml.includes(expected), `LayoutCReaderModal missing control: ${expected}`);
      }
      const parsedPages = parseContentToReaderModel(sampleItem.content);
      assert.strictEqual(parsedPages.pages.length, 2, 'Expected 2 page blocks parsed');
    });

    // 15. SelectionToolbar component & controls check
    await runTest('15. SelectionToolbar is defined, clean, and implements Copy/Focus/Read/Note', async () => {
      assert.strictEqual(typeof SelectionToolbar, 'function');
      const src = fs.readFileSync(
        path.join(ROOT_DIR, 'src/components/reader/SelectionToolbar.jsx'),
        'utf8'
      );
      assert(src.includes('selectionchange'), 'Must listen to selectionchange to hide when cleared');
      assert(src.includes('containerEl.contains(anchorEl)'), 'Must restrict toolbar to reading container');
      assert(src.includes('Copy selected text'));
      assert(src.includes('Add selected text to notes'));
      // When no browser selection exists (SSR/empty), returns null cleanly
      const html = renderWithProviders(
        react.createElement(SelectionToolbar, { containerRef: { current: null }, enabled: true })
      );
      assert.strictEqual(html, '');
    });

    // 16. Visual Learning handles unavailable / empty / error states without fake results
    await runTest('16. VisualLearningView handles insufficient text and unavailable API gracefully', async () => {
      const emptyHtml = renderWithProviders(
        react.createElement(VisualLearningView, {
          documentId: 'short-doc',
          title: 'Too Short',
          plainText: 'Too short',
          onFallbackToReadX: () => {}
        })
      );
      assert(emptyHtml.includes('Insufficient Text'), 'Short text should show empty guidance');
      assert(emptyHtml.includes('Switch to ReadX Mode'), 'Expected fallback to ReadX mode');

      const src = fs.readFileSync(
        path.join(ROOT_DIR, 'src/components/reader/VisualLearningView.jsx'),
        'utf8'
      );
      assert(src.includes('geminiService.visualizeContent'), 'Must reuse geminiService.visualizeContent');
      assert(!src.includes('mock'), 'Must not contain mock concept card generators');
    });

    // 17 & 18. Accessibility compatibility & Library navigation remain intact
    await runTest('17-18. AccessibilityContext remains compatible & all 18 Library links align with Reader', async () => {
      assert.strictEqual(typeof useAccessibility, 'function');
      assert.strictEqual(typeof AccessibilityProvider, 'function');
      const libraryHtml = renderWithProviders(react.createElement(LibraryPage), '/library');
      for (const topic of getAllTopics()) {
        const expectedHref = `/reader?articleId=${encodeURIComponent(
          resolveArticleId(topic.id)
        )}&amp;topicId=${encodeURIComponent(topic.id)}`;
        assert(
          libraryHtml.includes(expectedHref) || libraryHtml.includes(topic.title),
          `Library output missing expected topic link/title for ${topic.id}`
        );
      }
      const readerSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/pages/ReaderPage.jsx'), 'utf8');
      assert(readerSrc.includes('useAccessibility'), 'ReaderPage must integrate AccessibilityContext');
      assert(readerSrc.includes('Tanishka'), 'ReaderPage must preserve Tanishka attribution');
    });
  } finally {
    await server.close();
  }

  console.log('\n--------------------------------------------------------------');
  console.log(`PHASE 3D TEST SUMMARY: ${passed} passed, ${failed} failed`);
  console.log('--------------------------------------------------------------\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runPhase3DTests().catch((err) => {
  console.error('Fatal Phase 3D test failure:', err);
  process.exit(1);
});
