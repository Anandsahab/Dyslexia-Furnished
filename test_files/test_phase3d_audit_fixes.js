// test_files/test_phase3d_audit_fixes.js
// Automated verification suite for Phase 3D Post-Audit Integration Fixes

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..');

class StorageMock {
  constructor() {
    this.store = {};
    this.throwMode = null; // null | 'quota' | 'generic'
  }
  getItem(key) {
    return Object.prototype.hasOwnProperty.call(this.store, key) ? this.store[key] : null;
  }
  setItem(key, value) {
    if (this.throwMode === 'quota') {
      const err = new Error('QuotaExceededError');
      err.name = 'QuotaExceededError';
      err.code = 22;
      throw err;
    }
    if (this.throwMode === 'generic') {
      throw new Error('Disk write permission denied');
    }
    this.store[key] = String(value);
  }
  removeItem(key) {
    delete this.store[key];
  }
  clear() {
    this.store = {};
    this.throwMode = null;
  }
}

const mockStorage = new StorageMock();
global.localStorage = mockStorage;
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

async function runAuditFixTests() {
  console.log('==============================================================');
  console.log('   READX PHASE 3D: POST-AUDIT INTEGRATION FIXES VERIFICATION  ');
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
    const storageMod = await server.ssrLoadModule('/src/services/storageService.js');
    const parserMod = await server.ssrLoadModule('/src/services/documentParserService.js');
    const topicsMod = await server.ssrLoadModule('/src/data/topicsData.js');
    const articlesMod = await server.ssrLoadModule('/src/data/articlesData.js');
    const readerPageMod = await server.ssrLoadModule('/src/pages/ReaderPage.jsx');
    const uploadPageMod = await server.ssrLoadModule('/src/pages/UploadPage.jsx');
    const libraryPageMod = await server.ssrLoadModule('/src/pages/LibraryPage.jsx');
    const notesDrawerMod = await server.ssrLoadModule('/src/components/reader/NotesDrawer.jsx');

    const { AuthProvider } = authCtxMod;
    const { AccessibilityProvider } = a11yCtxMod;
    const { storageService } = storageMod;
    const { parseDocument } = parserMod;
    const { getAllTopics } = topicsMod;
    const { resolveArticleId } = articlesMod;
    const {
      ReaderPage,
      resolveReaderTarget,
      getCanonicalProgressKey,
      getReconciledReadingProgress
    } = readerPageMod;
    const { UploadPage } = uploadPageMod;
    const { LibraryPage } = libraryPageMod;
    const { NotesDrawer, saveNotesWithResult } = notesDrawerMod;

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

    // 1. Uploaded documents use docId
    await runTest('1. Uploaded document links and direct navigation use docId', async () => {
      mockStorage.clear();
      storageService.addUpload(
        {
          id: 'upload-docid-check',
          title: 'Binary Trees Summary',
          filename: 'trees.txt',
          ext: 'txt',
          content: 'Tree traversal covers preorder, inorder, and postorder.',
          hasExtractableText: true
        },
        'usr_guest'
      );

      const uploadHtml = renderWithProviders(react.createElement(UploadPage), '/upload');
      assert(
        uploadHtml.includes('/reader?docId=upload-docid-check'),
        'UploadPage Studio View link must use ?docId= query parameter'
      );

      const readerSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/pages/ReaderPage.jsx'), 'utf8');
      assert(
        readerSrc.includes('navigate(`/reader?docId=${encodeURIComponent(uploadItem.id)}`)'),
        'ReaderPage handleDocSwitch must navigate to ?docId= for uploaded documents'
      );

      const directDocHtml = renderWithProviders(
        react.createElement(ReaderPage),
        '/reader?docId=upload-docid-check'
      );
      assert(directDocHtml.includes('Binary Trees Summary'), 'Direct ?docId= route must load upload');

      const missingDocTarget = resolveReaderTarget({
        docId: 'upload-does-not-exist',
        articleId: 'binary-search',
        userId: 'usr_guest'
      });
      assert.strictEqual(
        missingDocTarget.status,
        'not_found',
        'Invalid docId must not silently fall back to unrelated articleId'
      );
    });

    // 2. Article navigation still uses articleId and topicId (+ legacy article param)
    await runTest('2. Article navigation preserves articleId, topicId, and legacy article params', async () => {
      const libHtml = renderWithProviders(react.createElement(LibraryPage), '/library');
      assert(
        libHtml.includes('/reader?articleId=sorting-algorithms&amp;topicId=sorting'),
        'Library sorting link must keep articleId and topicId'
      );
      assert(
        libHtml.includes('/reader?articleId=graph-traversal&amp;topicId=graphs'),
        'Library graphs link must keep articleId and topicId'
      );

      const legacyResolved = resolveReaderTarget({
        articleParam: 'binary-search',
        userId: 'usr_guest'
      });
      assert.strictEqual(legacyResolved.status, 'found');
      assert.strictEqual(legacyResolved.kind, 'article');
    });

    // 3. Legacy document notes load from readx_notes_doc_*
    await runTest('3. Uploaded document notes use readx_notes_doc_* legacy key format', async () => {
      mockStorage.clear();
      localStorage.setItem(
        'readx_notes_doc_upload-legacy-pdf',
        JSON.stringify([
          {
            id: 'note_legacy_99',
            text: 'Saved from legacy upload.html modal',
            createdAt: '2026-01-01T00:00:00Z'
          }
        ])
      );

      storageService.addUpload(
        {
          id: 'upload-legacy-pdf',
          title: 'Legacy Document',
          filename: 'legacy.pdf',
          ext: 'pdf',
          content: 'PDF body text here.',
          hasExtractableText: true
        },
        'usr_guest'
      );

      const drawerHtml = renderWithProviders(
        react.createElement(NotesDrawer, {
          isOpen: true,
          onClose: () => {},
          noteType: 'doc',
          targetId: 'upload-legacy-pdf',
          title: 'Legacy Document'
        })
      );
      assert(
        drawerHtml.includes('Saved from legacy upload.html modal'),
        'NotesDrawer must load legacy readx_notes_doc_* notes'
      );
      assert(
        drawerHtml.includes('readx_notes_doc_upload-legacy-pdf') === false,
        'When notes exist, empty-state key banner stays hidden'
      );

      const emptyDrawerHtml = renderWithProviders(
        react.createElement(NotesDrawer, {
          isOpen: true,
          onClose: () => {},
          noteType: 'doc',
          targetId: 'upload-empty-doc',
          title: 'Empty Doc'
        })
      );
      assert(
        emptyDrawerHtml.includes('readx_notes_doc_upload-empty-doc'),
        'Empty doc notes drawer must reference readx_notes_doc_* key'
      );

      // Verify ReaderPage, UploadPage, and LayoutCReaderModal pass 'doc' rather than 'document'
      const readerSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/pages/ReaderPage.jsx'), 'utf8');
      const uploadSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/pages/UploadPage.jsx'), 'utf8');
      const modalSrc = fs.readFileSync(
        path.join(ROOT_DIR, 'src/components/reader/LayoutCReaderModal.jsx'),
        'utf8'
      );
      assert(readerSrc.includes("noteType={isUpload ? 'doc' : 'topic'}"));
      assert(uploadSrc.includes("noteType: 'doc'"));
      assert(modalSrc.includes("item.noteType === 'topic' ? 'topic' : 'doc'"));
    });

    // 4. Topic notes still use readx_notes_topic_*
    await runTest('4. Topic notes continue using readx_notes_topic_* key format', async () => {
      mockStorage.clear();
      localStorage.setItem(
        'readx_notes_topic_sorting',
        JSON.stringify([{ id: 't1', text: 'Merge sort is O(n log n)', createdAt: '2026-01-01T00:00:00Z' }])
      );

      const topicDrawerHtml = renderWithProviders(
        react.createElement(NotesDrawer, {
          isOpen: true,
          onClose: () => {},
          noteType: 'topic',
          targetId: 'sorting',
          title: 'Sorting Algorithms'
        })
      );
      assert(topicDrawerHtml.includes('Merge sort is O(n log n)'));
    });

    // 5. Failed note writes display errors (both quota and non-quota errors)
    await runTest('5. Failed note writes return errors for both quota and generic write failures', async () => {
      mockStorage.clear();
      mockStorage.throwMode = 'quota';
      const quotaRes = saveNotesWithResult('doc', 'upload-1', [
        { id: 'n1', text: 'Test quota note' }
      ]);
      assert.strictEqual(quotaRes.ok, false);
      assert(/full|quota/i.test(quotaRes.errorMessage), 'Expected quota error message');

      mockStorage.throwMode = 'generic';
      const genericRes = saveNotesWithResult('doc', 'upload-1', [
        { id: 'n2', text: 'Test generic error' }
      ]);
      assert.strictEqual(genericRes.ok, false);
      assert(
        genericRes.errorMessage.includes('Disk write permission denied'),
        'Expected non-quota error message to be surfaced cleanly'
      );
      mockStorage.throwMode = null;
    });

    // 6 & 7 & 8. Sorting & Graphs use canonical topic IDs, preserve & reconcile existing records
    await runTest('6-8. Canonical topic progress IDs (sorting, graphs, + all 16) reconcile safely', async () => {
      mockStorage.clear();
      // Seed legacy article-keyed sorting progress
      storageService.setReadingProgress('sorting-algorithms', 72, 'usr_guest');
      const sortingRes = resolveReaderTarget({
        articleId: 'sorting-algorithms',
        topicId: 'sorting',
        userId: 'usr_guest'
      });
      assert.strictEqual(getCanonicalProgressKey(sortingRes.item), 'sorting');
      assert.strictEqual(
        getReconciledReadingProgress(sortingRes.item, 'usr_guest'),
        72,
        'Must reconcile existing sorting-algorithms progress without losing it'
      );

      // Verify LibraryPage reflects reconciled progress for sorting even before Reader re-saves
      const libBeforeHtml = renderWithProviders(react.createElement(LibraryPage), '/library');
      assert(
        libBeforeHtml.includes('sorting') && libBeforeHtml.includes('In Progress'),
        'LibraryPage sorting card should reflect In Progress from reconciled sorting-algorithms record'
      );

      // Verify graphs canonical key & completion
      storageService.setReadingProgress('graph-traversal', 100, 'usr_guest');
      const graphsRes = resolveReaderTarget({
        articleId: 'graph-traversal',
        topicId: 'graphs',
        userId: 'usr_guest'
      });
      assert.strictEqual(getCanonicalProgressKey(graphsRes.item), 'graphs');
      assert.strictEqual(getReconciledReadingProgress(graphsRes.item, 'usr_guest'), 100);

      // Verify sorting-algorithms record is still preserved intact
      assert.strictEqual(storageService.getReadingProgress('sorting-algorithms', 'usr_guest'), 72);
      assert.strictEqual(storageService.getReadingProgress('graph-traversal', 'usr_guest'), 100);

      // Verify all other 16 topics map to their own topic ID
      for (const topic of getAllTopics()) {
        if (topic.id === 'sorting' || topic.id === 'graphs') continue;
        const artId = resolveArticleId(topic.id);
        const res = resolveReaderTarget({ articleId: artId, topicId: topic.id, userId: 'usr_guest' });
        assert.strictEqual(
          getCanonicalProgressKey(res.item),
          topic.id,
          `Expected canonical topic ID ${topic.id}`
        );
      }
    });

    // 9 & 10. Parser skipDataUrl fix + large file / quota fallback
    await runTest('9-10. Parser respects skipDataUrl & UploadPage avoids large base64 conversion + keeps quota fallback', async () => {
      mockStorage.clear();
      let arrayBufferReadCount = 0;
      const largeTxtFile = {
        name: 'large-lecture.txt',
        type: 'text/plain',
        size: 2 * 1024 * 1024, // 2MB (> 1.5MB threshold)
        async text() {
          return 'Large lecture notes content for accessibility reading.';
        },
        async arrayBuffer() {
          arrayBufferReadCount += 1;
          return Buffer.from('Large lecture notes content for accessibility reading.');
        }
      };

      const parsed = await parseDocument(largeTxtFile, { skipDataUrl: true });
      assert.strictEqual(parsed.originalDataUrl, '', 'skipDataUrl: true must skip base64 data URL conversion');
      assert.strictEqual(arrayBufferReadCount, 0, 'Must not read binary buffer for DataURL when skipDataUrl is true');
      assert.strictEqual(parsed.hasExtractableText, true);

      const uploadSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/pages/UploadPage.jsx'), 'utf8');
      assert(uploadSrc.includes('skipDataUrl'), 'UploadPage must pass skipDataUrl to parseDocument');
      assert(!uploadSrc.includes('includeDataUrl:'), 'UploadPage must not use obsolete includeDataUrl option');
      assert(
        uploadSrc.includes('unavailable after refresh'),
        'UploadPage must communicate when binary preview cannot persist after refresh'
      );

      // Verify persisted PDF record without originalDataUrl displays refresh warning in UploadPage
      storageService.addUpload(
        {
          id: 'upload-pdf-nodataurl',
          title: 'Scanned Lecture',
          filename: 'lecture.pdf',
          ext: 'pdf',
          content: 'Extracted PDF text survives refresh.',
          originalDataUrl: '',
          hasExtractableText: true
        },
        'usr_guest'
      );
      const html = renderWithProviders(react.createElement(UploadPage), '/upload');
      assert(
        html.includes('Original binary preview unavailable after refresh'),
        'UploadPage card should communicate binary preview refresh limitation'
      );
    });

    // 11. Authentication policy consistency
    await runTest('11. Authentication policy retains intentional guest access consistently with Phase 3C', async () => {
      const appSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/App.jsx'), 'utf8');
      assert(!appSrc.includes('ProtectedRoute'), 'No ProtectedRoute wrapper exists in current React app architecture');
      for (const pageFile of ['src/pages/LibraryPage.jsx', 'src/pages/ReaderPage.jsx', 'src/pages/UploadPage.jsx']) {
        const src = fs.readFileSync(path.join(ROOT_DIR, pageFile), 'utf8');
        assert(src.includes('useAuth'), `${pageFile} should read session via AuthContext`);
      }
      // Verify guest access works for Library, Upload, and Reader without throwing or redirecting
      const readerGuestHtml = renderWithProviders(
        react.createElement(ReaderPage),
        '/reader?articleId=binary-search&topicId=binary-search'
      );
      assert(readerGuestHtml.includes('Understanding Binary Search'));
      const uploadGuestHtml = renderWithProviders(react.createElement(UploadPage), '/upload');
      assert(uploadGuestHtml.includes('My Study Documents'));
    });
  } finally {
    await server.close();
  }

  console.log('\n--------------------------------------------------------------');
  console.log(`AUDIT FIXES TEST SUMMARY: ${passed} passed, ${failed} failed`);
  console.log('--------------------------------------------------------------\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runAuditFixTests().catch((err) => {
  console.error('Fatal audit fix test error:', err);
  process.exit(1);
});
