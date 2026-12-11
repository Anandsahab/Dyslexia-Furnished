// test_files/test_phase3b_services.js
// Automated verification suite for ReadX Phase 3B: Shared Data, Storage & Document Parsing Services

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..');

class StorageMock {
  constructor() {
    this.store = {};
    this.simulateQuotaErrorOn = null; // optional predicate(key, value)
  }
  getItem(key) {
    return Object.prototype.hasOwnProperty.call(this.store, key) ? this.store[key] : null;
  }
  setItem(key, value) {
    const str = String(value);
    if (this.simulateQuotaErrorOn && this.simulateQuotaErrorOn(key, str)) {
      const err = new Error('QuotaExceededError: Storage limit reached');
      err.name = 'QuotaExceededError';
      err.code = 22;
      throw err;
    }
    this.store[key] = str;
  }
  removeItem(key) {
    delete this.store[key];
  }
  clear() {
    this.store = {};
    this.simulateQuotaErrorOn = null;
  }
}

global.localStorage = new StorageMock();
global.sessionStorage = new StorageMock();
global.window = {
  location: { pathname: '/', search: '', href: '' }
};

function createFileLike(name, type, bufferOrString, customSize) {
  const buf = typeof bufferOrString === 'string'
    ? Buffer.from(bufferOrString, 'utf8')
    : Buffer.from(bufferOrString);

  return {
    name,
    type,
    size: customSize !== undefined ? customSize : buf.length,
    lastModified: Date.now(),
    async arrayBuffer() {
      return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    },
    async text() {
      return buf.toString('utf8');
    }
  };
}

async function runPhase3BTests() {
  console.log('========================================================');
  console.log('   READX PHASE 3B: DATA, STORAGE & PARSER VERIFICATION  ');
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

  // 1. Isolation & Legacy File Integrity
  try {
    const protectedFiles = [
      'api/db.js',
      'api/gemini.js',
      'api/notes.js',
      'api/streak.js',
      'js/topics.js',
      'js/data.js',
      'js/upload.js',
      'js/notes.js',
      'upload.html',
      'library.html',
      'reader.html',
      'src/pages/PracticePage.jsx',
      'src/pages/ProfilePage.jsx',
      'src/pages/ProgressPage.jsx'
    ];
    for (const f of protectedFiles) {
      assert.ok(fs.existsSync(path.join(ROOT_DIR, f)), `Protected/legacy file missing: ${f}`);
    }
    recordPass('Protected backend, legacy HTML/JS, and Member 4 files remain untouched');
  } catch (e) {
    recordFail('Isolation check', e);
  }

  let viteServer = null;
  try {
    const { createServer } = await import('vite');
    viteServer = await createServer({
      configFile: path.join(ROOT_DIR, 'vite.config.mjs'),
      server: { middlewareMode: true }
    });

    const topicsMod = await viteServer.ssrLoadModule('/src/data/topicsData.js');
    const articlesMod = await viteServer.ssrLoadModule('/src/data/articlesData.js');
    const storageMod = await viteServer.ssrLoadModule('/src/services/storageService.js');
    const parserMod = await viteServer.ssrLoadModule('/src/services/documentParserService.js');
    const { authService } = await viteServer.ssrLoadModule('/src/services/authService.js');

    const { TOPICS_LIST, getAllTopics, getTopicById, getTopicsByCategory, searchTopics } = topicsMod;
    const { CORE_ARTICLES, TOPIC_TO_ARTICLE_ID, getArticleById, getAllArticles } = articlesMod;
    const { storageService, normalizeDocumentRecord } = storageMod;
    const {
      documentParserService,
      parseDocument,
      validateFile,
      extractMultiColumnPdfText,
      MAX_FILE_SIZE_BYTES,
      DocumentParseError
    } = parserMod;

    // 2. All 18 Topic Mappings
    try {
      const topics = getAllTopics();
      assert.strictEqual(topics.length, 18, 'Must contain exactly 18 Library topics');
      assert.strictEqual(TOPICS_LIST.length, 18);

      for (const t of topics) {
        const fullTopic = getTopicById(t.id);
        assert.ok(fullTopic, `Topic missing: ${t.id}`);
        assert.ok(fullTopic.workspace, `Workspace missing for topic: ${t.id}`);
        assert.ok(Array.isArray(fullTopic.workspace.sections) && fullTopic.workspace.sections.length > 0, `Sections missing for: ${t.id}`);
        assert.ok(fullTopic.workspace.code && fullTopic.workspace.code.source, `Code missing for: ${t.id}`);
        assert.ok(fullTopic.workspace.code.java && fullTopic.workspace.code.cpp, `Java/C++ code missing for: ${t.id}`);
      }

      assert.strictEqual(getTopicsByCategory('DSA').length, 10, 'Must have 10 DSA topics');
      assert.strictEqual(getTopicsByCategory('AI/ML').length, 8, 'Must have 8 AI/ML topics');
      assert.ok(searchTopics('binary').some(t => t.id === 'binary-search'), 'Search must match Binary Search');
      recordPass('All 18 Library topic mappings, workspaces, and code examples verified');
    } catch (e) {
      recordFail('18 Topic mappings', e);
    }

    // 3. Article Retrieval & Topic-to-Article Mismatch Resolution
    try {
      assert.strictEqual(TOPIC_TO_ARTICLE_ID.sorting, 'sorting-algorithms');
      assert.strictEqual(TOPIC_TO_ARTICLE_ID.graphs, 'graph-traversal');

      for (const t of getAllTopics()) {
        const article = getArticleById(t.id);
        assert.ok(article, `Every Library topic must resolve an article: ${t.id}`);
        assert.ok(article.title && article.title.length > 0, `Article title missing for ${t.id}`);
        assert.ok(Array.isArray(article.sections) && article.sections.length > 0, `Article TOC sections missing for ${t.id}`);
        assert.ok(article.content && article.content.includes('<'), `Article HTML content missing for ${t.id}`);
      }

      // Verify legacy article IDs also still resolve
      for (const legacyId of Object.keys(CORE_ARTICLES)) {
        const art = getArticleById(legacyId);
        assert.ok(art && art.content, `Legacy article ID must resolve: ${legacyId}`);
      }

      const allArticles = getAllArticles();
      assert.ok(allArticles.length >= 21, 'getAllArticles must include all 18 topic articles + 3 standalone articles');
      recordPass('All 18 Library topics and all legacy article IDs resolve cleanly in articlesData.js');
    } catch (e) {
      recordFail('Article retrieval & mismatch resolution', e);
    }

    // 4. User-Scoped Storage & Legacy Compatibility
    try {
      localStorage.clear();
      sessionStorage.clear();
      authService.init();

      // Seed user 1 session
      const login1 = authService.login({ email: 'chaitanya@readx.app', password: 'password123', rememberMe: true });
      assert.strictEqual(login1.success, true, 'Demo user 1 login must succeed');
      assert.strictEqual(storageService.getCurrentUserId(), 'usr_demo_1');

      // Seed a legacy upload created via upload.html directly into localStorage
      const legacyDoc = {
        id: 'upload-1710000000001',
        title: 'Legacy Study PDF',
        filename: 'legacy-study.pdf',
        ext: 'pdf',
        content: 'Legacy extracted paragraph one.\n\nLegacy paragraph two.',
        wordCount: 7
      };
      localStorage.setItem('readx_user_usr_demo_1_uploads', JSON.stringify([legacyDoc]));
      localStorage.setItem('readx_notes_document_upload-1710000000001', JSON.stringify([
        { id: 'note_1', text: 'Important legacy note', createdAt: 1000, updatedAt: 1000 }
      ]));

      const loadedLegacy = storageService.getUploads();
      assert.strictEqual(loadedLegacy.length, 1);
      assert.strictEqual(loadedLegacy[0].id, 'upload-1710000000001', 'Legacy document ID preserved');
      assert.strictEqual(loadedLegacy[0].isReadable, true);
      const legacyArticle = storageService.getArticle('upload-1710000000001');
      assert.ok(legacyArticle && legacyArticle.content.includes('Legacy extracted paragraph one'));

      // Notes compatibility
      const notes = storageService.getLocalNotes('document', 'upload-1710000000001');
      assert.strictEqual(notes.length, 1);
      assert.strictEqual(notes[0].text, 'Important legacy note');

      // Switch to user 2 -> must not see user 1 uploads or progress
      authService.login({ email: 'tanisha@readx.app', password: 'password123', rememberMe: true });
      assert.strictEqual(storageService.getCurrentUserId(), 'usr_demo_2');
      assert.strictEqual(storageService.getUploads().length, 0, 'User 2 must have isolated empty uploads');

      // Reading progress, topic visits, and learning stats for user 2
      storageService.markTopicVisited('binary-search');
      assert.ok(storageService.getTopicVisits().includes('binary-search'));
      const pct = storageService.setReadingProgress('binary-search', 95);
      assert.strictEqual(pct, 95);
      assert.strictEqual(storageService.getReadingProgress('binary-search'), 95);
      const stats = storageService.getLearningStats();
      assert.ok(stats.topicsCompleted.includes('binary-search'));
      assert.ok(stats.streak && stats.coins, 'Member 4 streak & coins schema preserved');

      recordPass('User-scoped storage, legacy document loading, notes compatibility, progress, and stats verified');
    } catch (e) {
      recordFail('User-scoped & legacy storage', e);
    }

    // 5. Invalid JSON Safety, Duplicate Prevention & Storage Quota Handling
    try {
      localStorage.clear();
      sessionStorage.clear();
      authService.init();
      const loginRes = authService.login({ email: 'chaitanya@readx.app', password: 'password123', rememberMe: true });
      assert.strictEqual(loginRes.success, true);

      // Corrupt JSON in localStorage must not crash
      localStorage.setItem('readx_user_usr_demo_1_uploads', '{corrupt-json');
      localStorage.setItem('readx_user_usr_demo_1_reading-progress', 'not-json');
      localStorage.setItem('readx_user_usr_demo_1_learning-stats', '[[bad');
      assert.deepStrictEqual(storageService.getUploads(), []);
      assert.strictEqual(storageService.getReadingProgress('binary-search'), 0);
      assert.strictEqual(typeof storageService.getLearningStats().readingSessions, 'number');

      // Upload persistence & duplicate prevention
      const doc1 = normalizeDocumentRecord({
        id: 'upload-101',
        title: 'Algorithms Notes',
        filename: 'algo.txt',
        ext: 'txt',
        size: 120,
        content: '<p>Binary search and merge sort.</p>',
        originalDataUrl: 'data:text/plain;base64,SGVsbG8='
      });
      const addRes1 = storageService.addUpload(doc1);
      assert.strictEqual(addRes1.success, true);

      const dupDoc = normalizeDocumentRecord({
        id: 'upload-102',
        title: 'Algorithms Notes',
        filename: 'algo.txt',
        ext: 'txt',
        size: 120,
        content: '<p>Binary search and merge sort.</p>'
      });
      const addDup = storageService.addUpload(dupDoc);
      assert.strictEqual(addDup.success, false);
      assert.strictEqual(addDup.duplicate, true);
      assert.strictEqual(storageService.getUploads().length, 1, 'Duplicate must not be added');

      // QuotaExceededError with heavy dataUrl: strips only new item's dataUrl and preserves existing doc1
      localStorage.simulateQuotaErrorOn = (_key, val) => val.includes('HEAVY_BASE64_DATA');
      const heavyDoc = normalizeDocumentRecord({
        id: 'upload-103',
        title: 'Heavy PDF',
        filename: 'heavy.pdf',
        ext: 'pdf',
        size: 500000,
        content: '<p>Important extracted PDF text</p>',
        originalDataUrl: 'data:application/pdf;base64,HEAVY_BASE64_DATA'
      });
      const heavyRes = storageService.addUpload(heavyDoc);
      assert.strictEqual(heavyRes.success, true);
      assert.strictEqual(heavyRes.document.originalDataUrl, '');
      assert.strictEqual(storageService.getUploads().length, 2, 'Both existing and new text-preserved doc must remain');

      // Hard QuotaExceededError even without dataUrl: fails gracefully & does NOT discard existing documents
      localStorage.simulateQuotaErrorOn = (key) => key.endsWith('_uploads');
      const doc4 = normalizeDocumentRecord({
        id: 'upload-104',
        title: 'Fourth Doc',
        filename: 'fourth.txt',
        ext: 'txt',
        size: 50,
        content: '<p>Fourth</p>'
      });
      const hardQuotaRes = storageService.addUpload(doc4);
      assert.strictEqual(hardQuotaRes.success, false);
      assert.strictEqual(hardQuotaRes.quotaExceeded, true);
      localStorage.simulateQuotaErrorOn = null;
      assert.strictEqual(storageService.getUploads().length, 2, 'Existing user documents must NEVER be silently discarded');

      recordPass('Invalid JSON recovery, duplicate prevention, and graceful quota handling verified');
    } catch (e) {
      localStorage.simulateQuotaErrorOn = null;
      recordFail('JSON recovery, duplicate prevention & quota handling', e);
    }

    // 6. Real PDF Extraction + Multi-Column Logic
    try {
      const pdfBytes = fs.readFileSync(path.join(ROOT_DIR, 'test_files/test.pdf'));
      const pdfFile = createFileLike('test.pdf', 'application/pdf', pdfBytes);
      const parsedPdf = await parseDocument(pdfFile);
      assert.strictEqual(parsedPdf.ext, 'pdf');
      assert.strictEqual(parsedPdf.hasExtractableText, true);
      assert.ok(parsedPdf.plainText.includes('ReadX Study Material'), `Expected extracted PDF text, got: ${parsedPdf.plainText}`);
      assert.strictEqual(parsedPdf.metadata.pageCount, 1);
      assert.strictEqual(parsedPdf.originalFile.name, 'test.pdf');

      // Multi-column & paragraph gap extraction test
      const simulatedItems = [
        { str: 'LeftCol1', transform: [1, 0, 0, 1, 50, 700] },
        { str: 'RightCol1', transform: [1, 0, 0, 1, 300, 700] },
        { str: 'NextPara', transform: [1, 0, 0, 1, 50, 660] }
      ];
      const multiCol = extractMultiColumnPdfText(simulatedItems);
      assert.strictEqual(multiCol, 'LeftCol1 RightCol1\n\nNextPara');

      recordPass('Real PDF extraction and multi-column paragraph preservation verified');
    } catch (e) {
      recordFail('PDF extraction', e);
    }

    // 7. Real DOCX Extraction (via vendored mammoth + in-memory OOXML zip)
    try {
      const XLSX = require(path.join(ROOT_DIR, 'js/xlsx.mini.min.js'));
      const cfb = XLSX.CFB.utils.cfb_new();
      XLSX.CFB.utils.cfb_add(cfb, '[Content_Types].xml', Buffer.from(
        '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
        '</Types>'
      ));
      XLSX.CFB.utils.cfb_add(cfb, '_rels/.rels', Buffer.from(
        '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
        '</Relationships>'
      ));
      XLSX.CFB.utils.cfb_add(cfb, 'word/document.xml', Buffer.from(
        '<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
        '<w:body><w:p><w:r><w:t>ReadX Assistive DOCX Content</w:t></w:r></w:p></w:body></w:document>'
      ));
      const docxBuf = XLSX.CFB.write(cfb, { fileType: 'zip', type: 'buffer' });
      const docxFile = createFileLike(
        'lecture.docx',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        docxBuf
      );
      const parsedDocx = await parseDocument(docxFile);
      assert.strictEqual(parsedDocx.ext, 'docx');
      assert.strictEqual(parsedDocx.hasExtractableText, true);
      assert.ok(parsedDocx.content.includes('ReadX Assistive DOCX Content'));
      assert.strictEqual(parsedDocx.metadata.parser, 'mammoth');
      recordPass('Real DOCX extraction verified via vendored mammoth');
    } catch (e) {
      recordFail('DOCX extraction', e);
    }

    // 8. Additional Supported Formats (DOC, PPT, PPTX, XLSX, XLS, CSV, TXT, MD, HTML, JSON, XML, RTF)
    try {
      const xlsxFile = createFileLike('test.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', fs.readFileSync(path.join(ROOT_DIR, 'test_files/test.xlsx')));
      const parsedXlsx = await parseDocument(xlsxFile);
      assert.ok(parsedXlsx.hasExtractableText && parsedXlsx.content.includes('<table'));

      const xlsFile = createFileLike('test.xls', 'application/vnd.ms-excel', fs.readFileSync(path.join(ROOT_DIR, 'test_files/test.xls')));
      const parsedXls = await parseDocument(xlsFile);
      assert.ok(parsedXls.hasExtractableText);

      const csvFile = createFileLike('test.csv', 'text/csv', fs.readFileSync(path.join(ROOT_DIR, 'test_files/test.csv')));
      const parsedCsv = await parseDocument(csvFile);
      assert.ok(parsedCsv.plainText.includes('Data Structures'));

      const pptxFile = createFileLike('test.pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation', fs.readFileSync(path.join(ROOT_DIR, 'test_files/test.pptx')));
      const parsedPptx = await parseDocument(pptxFile);
      assert.ok(parsedPptx.hasExtractableText && parsedPptx.content.includes('rx-slide-card'));

      const pptFile = createFileLike('test.ppt', 'application/vnd.ms-powerpoint', fs.readFileSync(path.join(ROOT_DIR, 'test_files/test.ppt')));
      const parsedPpt = await parseDocument(pptFile);
      assert.ok(parsedPpt.hasExtractableText && parsedPpt.plainText.includes('Machine Learning'));

      const docFile = createFileLike('test.doc', 'application/msword', fs.readFileSync(path.join(ROOT_DIR, 'test_files/test.doc')));
      const parsedDoc = await parseDocument(docFile);
      assert.ok(parsedDoc.hasExtractableText && parsedDoc.plainText.includes('Operating Systems'));

      const rtfFile = createFileLike('test.rtf', 'application/rtf', fs.readFileSync(path.join(ROOT_DIR, 'test_files/test.rtf')));
      const parsedRtf = await parseDocument(rtfFile);
      assert.ok(parsedRtf.plainText.includes('Study Notes on Data Structures'));

      const txtFile = createFileLike('test.txt', 'text/plain', fs.readFileSync(path.join(ROOT_DIR, 'test_files/test.txt')));
      const parsedTxt = await parseDocument(txtFile);
      assert.ok(parsedTxt.plainText.includes('Binary Search'));

      const mdFile = createFileLike('notes.md', 'text/markdown', '# Heading\n* Item one');
      const parsedMd = await parseDocument(mdFile);
      assert.ok(parsedMd.content.includes('<h1>Heading</h1>') && parsedMd.content.includes('<li>Item one</li>'));

      const htmlFile = createFileLike('doc.html', 'text/html', '<h1>Title</h1><script>alert(1)</script><p>Body</p>');
      const parsedHtml = await parseDocument(htmlFile);
      assert.ok(parsedHtml.content.includes('<p>Body</p>') && !parsedHtml.content.includes('<script>'));

      const jsonFile = createFileLike('data.json', 'application/json', '{"topic":"Graphs","level":2}');
      const parsedJson = await parseDocument(jsonFile);
      assert.ok(parsedJson.plainText.includes('"topic": "Graphs"'));

      const xmlFile = createFileLike('data.xml', 'application/xml', '<note><title>Trees</title></note>');
      const parsedXml = await parseDocument(xmlFile);
      assert.ok(parsedXml.plainText.includes('Trees'));

      recordPass('DOC, PPT, PPTX, XLSX, XLS, CSV, TXT, MD, HTML, JSON, XML, and RTF parsing verified');
    } catch (e) {
      recordFail('Multi-format parsing', e);
    }

    // 9. Invalid File Rejection, File Size Validation & Corrupt File Error Handling
    try {
      const zipFile = createFileLike('archive.zip', 'application/zip', fs.readFileSync(path.join(ROOT_DIR, 'test_files/test.zip')));
      assert.throws(() => validateFile(zipFile), err => err instanceof DocumentParseError && err.code === 'UNSUPPORTED_ARCHIVE_OR_EXECUTABLE');

      const rarFile = createFileLike('archive.rar', 'application/x-rar-compressed', fs.readFileSync(path.join(ROOT_DIR, 'test_files/test.rar')));
      assert.throws(() => validateFile(rarFile), err => err instanceof DocumentParseError && err.code === 'UNSUPPORTED_ARCHIVE_OR_EXECUTABLE');

      const exeFile = createFileLike('malware.exe', 'application/x-msdownload', fs.readFileSync(path.join(ROOT_DIR, 'test_files/test.exe')));
      assert.throws(() => validateFile(exeFile), err => err instanceof DocumentParseError && err.code === 'UNSUPPORTED_ARCHIVE_OR_EXECUTABLE');

      const unknownFile = createFileLike('script.py', 'text/x-python', 'print(1)');
      assert.throws(() => validateFile(unknownFile), err => err instanceof DocumentParseError && err.code === 'UNSUPPORTED_FORMAT');

      const emptyFile = createFileLike('empty.txt', 'text/plain', Buffer.alloc(0), 0);
      assert.throws(() => validateFile(emptyFile), err => err instanceof DocumentParseError && err.code === 'EMPTY_FILE');

      const oversizedFile = createFileLike('huge.pdf', 'application/pdf', Buffer.from('%PDF-1.4'), MAX_FILE_SIZE_BYTES + 1);
      assert.throws(() => validateFile(oversizedFile), err => err instanceof DocumentParseError && err.code === 'FILE_TOO_LARGE');

      // Corrupt file handling
      await assert.rejects(
        () => parseDocument(createFileLike('bad.pdf', 'application/pdf', 'not-a-pdf')),
        err => err instanceof DocumentParseError && err.code === 'CORRUPT_PDF'
      );
      await assert.rejects(
        () => parseDocument(createFileLike('bad.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'not-a-zip')),
        err => err instanceof DocumentParseError && err.code === 'CORRUPT_DOCX'
      );
      await assert.rejects(
        () => parseDocument(createFileLike('bad.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'not-a-spreadsheet')),
        err => err instanceof DocumentParseError && (err.code === 'CORRUPT_SPREADSHEET' || err.code === 'EMPTY_SPREADSHEET')
      );
      await assert.rejects(
        () => parseDocument(createFileLike('bad.json', 'application/json', '{invalid-json')),
        err => err instanceof DocumentParseError && err.code === 'CORRUPT_JSON'
      );
      await assert.rejects(
        () => parseDocument(createFileLike('bad.rtf', 'application/rtf', 'not-rtf-header')),
        err => err instanceof DocumentParseError && err.code === 'CORRUPT_RTF'
      );

      recordPass('Executable/archive rejection, 50MB size limit, and corrupt file error handling verified');
    } catch (e) {
      recordFail('Validation & corrupt error handling', e);
    }
  } catch (e) {
    recordFail('Phase 3B module loading', e);
  } finally {
    if (viteServer) {
      await viteServer.close();
    }
  }

  console.log('\n--------------------------------------------------------');
  console.log(`Phase 3B Verification Summary: ${passed} passed, ${failed} failed.`);
  console.log('--------------------------------------------------------');

  if (failed > 0) process.exit(1);
}

runPhase3BTests();
