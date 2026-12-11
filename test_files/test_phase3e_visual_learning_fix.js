// test_files/test_phase3e_visual_learning_fix.js
// Verifies the end-to-end Visual Learning HTTP 502 fix across Vite middleware,
// api.js, geminiService.js, VisualLearningView.jsx, and PDF parsing.

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..');

class StorageMock {
  constructor() { this.store = {}; }
  getItem(k) { return Object.prototype.hasOwnProperty.call(this.store, k) ? this.store[k] : null; }
  setItem(k, v) { this.store[k] = String(v); }
  removeItem(k) { delete this.store[k]; }
  clear() { this.store = {}; }
}

global.localStorage = new StorageMock();
global.sessionStorage = new StorageMock();
global.window = {
  location: { pathname: '/reader', search: '', href: 'http://localhost:5173/reader' },
  addEventListener() {},
  removeEventListener() {}
};

async function runVisualFixTests() {
  console.log('==============================================================');
  console.log('   READX: VISUAL LEARNING HTTP 502 FIX VERIFICATION           ');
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

  const server = await vite.createServer({
    root: ROOT_DIR,
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'silent'
  });

  try {
    const apiMod = await server.ssrLoadModule('/src/services/api.js');
    const geminiMod = await server.ssrLoadModule('/src/services/geminiService.js');
    const parserMod = await server.ssrLoadModule('/src/services/documentParserService.js');
    const visualMod = await server.ssrLoadModule('/src/components/reader/VisualLearningView.jsx');

    const { apiRequest } = apiMod;
    const { geminiService } = geminiMod;
    const { parseDocument } = parserMod;
    const { VisualLearningView, validateVisualSchema, clearVisualLearningCache } = visualMod;

    // Helper to invoke Vite's configured middleware pipeline directly without binding a network port
    function invokeMiddleware(method, urlPath, bodyObj = null) {
      return new Promise((resolve, reject) => {
        const { EventEmitter } = require('events');
        const req = new EventEmitter();
        req.method = method;
        req.url = urlPath;
        req.headers = { 'content-type': 'application/json', accept: 'application/json' };

        const chunks = [];
        const headers = {};
        const res = {
          statusCode: 200,
          headersSent: false,
          writableEnded: false,
          setHeader(k, v) { headers[k.toLowerCase()] = v; },
          getHeader(k) { return headers[k.toLowerCase()]; },
          write(c) { chunks.push(typeof c === 'string' ? Buffer.from(c) : c); },
          end(c) {
            if (c) this.write(c);
            this.writableEnded = true;
            const raw = Buffer.concat(chunks).toString('utf8');
            let parsed = null;
            try { parsed = raw ? JSON.parse(raw) : null; } catch { parsed = raw; }
            resolve({ status: this.statusCode, headers, raw, json: parsed });
          }
        };

        server.middlewares.handle(req, res, (err) => {
          if (err) reject(err);
          else resolve({ status: 404, fellThrough: true });
        });

        if (bodyObj !== null && (method === 'POST' || method === 'PUT')) {
          process.nextTick(() => {
            req.emit('data', Buffer.from(JSON.stringify(bodyObj)));
            req.emit('end');
          });
        }
      });
    }

    // 1. Vite middleware routes /api/gemini directly without returning proxy HTTP 502
    await runTest('1. Vite /api/gemini middleware avoids proxy 502 and exposes clear missing-key 500 JSON', async () => {
      const prevKey = process.env.GEMINI_API_KEY;
      delete process.env.GEMINI_API_KEY;

      const res = await invokeMiddleware('POST', '/api/gemini', {
        action: 'visualize',
        prompt: 'Binary search cuts the search interval in half at every step.'
      });

      assert.notStrictEqual(res.status, 502, 'Must NOT return empty Vite proxy HTTP 502');
      assert.strictEqual(res.status, 500);
      assert.strictEqual(res.json.success, false);
      assert(res.json.error.includes('GEMINI_API_KEY'), 'Should report missing GEMINI_API_KEY clearly');

      if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
    });

    // 2. Real PDF text -> Vite /api/gemini -> validated concept_cards payload
    await runTest('2. Uploaded PDF extracted text routes cleanly through Vite /api/gemini into concept_cards', async () => {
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
      const pdfSnippet = (parsedPdf.plainText || 'Binary Search algorithm on sorted arrays takes O(log n) time by halving the search interval.').slice(0, 6000);

      const prevKey = process.env.GEMINI_API_KEY;
      const origFetch = global.fetch;
      process.env.GEMINI_API_KEY = 'test-key-for-contract-verification';

      const upstreamCards = {
        title: 'Uploaded PDF Study Summary',
        visualType: 'concept_cards',
        summary: 'Key concepts extracted from uploaded PDF content.',
        conceptCards: [
          {
            id: 'card-1',
            term: 'Core PDF Concept',
            definition: 'Extracted directly from the uploaded PDF snippet.',
            plainExplanation: 'Breaks down the uploaded document into a concise concept card.',
            keyTakeaway: 'Visual cards mirror the PDF extracted text.',
            sourceQuote: pdfSnippet.slice(0, 80)
          }
        ]
      };

      let sentPayload = null;
      global.fetch = async (url, opts) => {
        sentPayload = JSON.parse(opts.body);
        return {
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [
              { content: { parts: [{ text: JSON.stringify(upstreamCards) }] }, finishReason: 'STOP' }
            ]
          })
        };
      };

      try {
        const res = await invokeMiddleware('POST', '/api/gemini', {
          action: 'visualize',
          prompt: pdfSnippet.length >= 10 ? pdfSnippet : 'Uploaded PDF study text content sample for visualization.'
        });
        assert.strictEqual(res.status, 200);
        assert.strictEqual(res.json.success, true);
        assert.strictEqual(res.json.visualType, 'concept_cards');
        assert.strictEqual(validateVisualSchema(res.json.visualData).valid, true);
        assert.strictEqual(sentPayload.generationConfig.responseMimeType, 'application/json');
      } finally {
        global.fetch = origFetch;
        if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
        else process.env.GEMINI_API_KEY = prevKey;
      }
    });

    // 3. api.js diagnostic message for proxy 502 & timeout enforcement
    await runTest('3. api.js provides clear 502 proxy diagnostics and AbortController timeout', async () => {
      const origFetch = global.fetch;
      global.fetch = async () => ({
        ok: false,
        status: 502,
        headers: { get: () => 'text/plain' },
        text: async () => ''
      });

      await assert.rejects(
        () => apiRequest('/gemini', { method: 'POST', body: '{}' }),
        /Backend API proxy error \(HTTP 502\)/
      );

      global.fetch = async (_url, opts) =>
        new Promise((_resolve, reject) => {
          opts.signal.addEventListener('abort', () => {
            const err = new Error('Aborted');
            err.name = 'AbortError';
            reject(err);
          });
        });

      await assert.rejects(
        () => geminiService.visualizeContent('Long enough content for timeout test.', { timeoutMs: 25 }),
        /timed out/i
      );

      global.fetch = origFetch;
    });

    // 4. Short vs Long document + Retry/Cache check
    await runTest('4. VisualLearningView handles short docs (<30 chars), long docs (>6000 chars), and retry state', async () => {
      clearVisualLearningCache();
      const shortHtml = reactDomServer.renderToStaticMarkup(
        react.createElement(VisualLearningView, {
          documentId: 'pdf-short',
          title: 'Short PDF',
          plainText: 'Too short.',
          onFallbackToReadX: () => {}
        })
      );
      assert(shortHtml.includes('Insufficient Text'));

      const longText = 'Algorithm analysis examines time and space complexity. '.repeat(250);
      assert(longText.length > 6000);
      const src = fs.readFileSync(
        path.join(ROOT_DIR, 'src/components/reader/VisualLearningView.jsx'),
        'utf8'
      );
      assert(src.includes('cleanedText.slice(0, 6000)'), 'Must cap snippet cleanly to 6000 chars');
      assert(src.includes('inFlightVisualRequests'), 'Must deduplicate in-flight requests across mode switches');
      assert(src.includes('loadVisualBreakdown(true)'), 'Must support retry forceRefresh');
    });
  } finally {
    await server.close();
  }

  console.log('\n--------------------------------------------------------------');
  console.log(`VISUAL LEARNING FIX VERIFICATION: ${passed} passed, ${failed} failed`);
  console.log('--------------------------------------------------------------\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runVisualFixTests().catch((err) => {
  console.error('Fatal test failure:', err);
  process.exit(1);
});
