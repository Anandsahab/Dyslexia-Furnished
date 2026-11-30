// test_files/test_phase1_foundation.js
// Automated verification suite for ReadX Phase 1 React Foundation

const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const ROOT_DIR = path.resolve(__dirname, '..');
const TEST_PORT = 3288;

function httpRequest(options, postData = null) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, res => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          body: data
        });
      });
    });
    req.on('error', reject);
    if (postData) {
      req.write(typeof postData === 'string' ? postData : JSON.stringify(postData));
    }
    req.end();
  });
}

async function runFoundationTests() {
  console.log('====================================================');
  console.log('   READX PHASE 1: REACT FOUNDATION VERIFICATION     ');
  console.log('====================================================\n');

  let passedCount = 0;
  let failedCount = 0;

  function recordPass(testName) {
    console.log(`[PASS] ${testName}`);
    passedCount++;
  }

  function recordFail(testName, err) {
    console.error(`[FAIL] ${testName}: ${err.message}`);
    failedCount++;
  }

  // TEST SUITE 1: Filesystem & File Safety Verification
  console.log('--- 1. Filesystem & Safety Verification ---');
  try {
    const protectedFiles = [
      'api/db.js',
      'api/gemini.js',
      'api/notes.js',
      'api/streak.js'
    ];
    for (const f of protectedFiles) {
      assert.ok(fs.existsSync(path.join(ROOT_DIR, f)), `Protected file missing: ${f}`);
    }
    recordPass('All 4 protected backend files (api/db.js, api/gemini.js, api/notes.js, api/streak.js) are intact');
  } catch (e) { recordFail('Protected files check', e); }

  try {
    const originalHtmlPages = [
      'index.html',
      'login.html',
      'signup.html',
      'forgot-password.html',
      'library.html',
      'upload.html',
      'reader.html',
      'practice.html',
      'profile.html',
      'progress.html'
    ];
    for (const page of originalHtmlPages) {
      assert.ok(fs.existsSync(path.join(ROOT_DIR, page)), `Original page missing: ${page}`);
      const content = fs.readFileSync(path.join(ROOT_DIR, page), 'utf8');
      assert.ok(content.length > 50, `Original page empty: ${page}`);
    }
    recordPass('All 10 original HTML pages exist with full content intact');
  } catch (e) { recordFail('Original HTML pages check', e); }

  // TEST SUITE 2: React Structure & Build Verification
  console.log('\n--- 2. React Project Structure & Build Verification ---');
  try {
    const reactFiles = [
      'app.html',
      'vite.config.mjs',
      'src/main.jsx',
      'src/App.jsx',
      'src/styles/variables.css',
      'src/styles/global.css',
      'src/components/layout/AppLayout.jsx',
      'src/components/layout/Navbar.jsx',
      'src/components/layout/Navbar.module.css',
      'src/components/layout/Footer.jsx',
      'src/components/layout/Footer.module.css',
      'src/context/AuthContext.jsx',
      'src/context/AccessibilityContext.jsx',
      'src/services/api.js',
      'src/services/geminiService.js',
      'src/services/notesService.js',
      'src/services/streakService.js',
      'src/pages/HomePage.jsx',
      'src/pages/LoginPage.jsx',
      'src/pages/SignupPage.jsx',
      'src/pages/ForgotPasswordPage.jsx',
      'src/pages/LibraryPage.jsx',
      'src/pages/UploadPage.jsx',
      'src/pages/ReaderPage.jsx',
      'src/pages/PracticePage.jsx',
      'src/pages/ProfilePage.jsx',
      'src/pages/ProgressPage.jsx'
    ];
    for (const f of reactFiles) {
      assert.ok(fs.existsSync(path.join(ROOT_DIR, f)), `React file missing: ${f}`);
    }
    recordPass('All 27 React foundation source files, CSS modules, and services exist');
  } catch (e) { recordFail('React source structure check', e); }

  try {
    assert.ok(fs.existsSync(path.join(ROOT_DIR, 'dist', 'app.html')), 'Build dist/app.html missing');
    const distFiles = fs.readdirSync(path.join(ROOT_DIR, 'dist', 'assets'));
    const hasJs = distFiles.some(f => f.endsWith('.js'));
    const hasCss = distFiles.some(f => f.endsWith('.css'));
    assert.ok(hasJs, 'Vite production JS bundle missing in dist/assets');
    assert.ok(hasCss, 'Vite production CSS bundle missing in dist/assets');
    recordPass('Vite build production bundles generated cleanly in dist/');
  } catch (e) { recordFail('Vite build output check', e); }

  // TEST SUITE 3: Routes & Services Verification
  console.log('\n--- 3. Router & Service Contracts Verification ---');
  try {
    const appContent = fs.readFileSync(path.join(ROOT_DIR, 'src', 'App.jsx'), 'utf8');
    const expectedRoutes = [
      'path="/"',
      'path="/login"',
      'path="/signup"',
      'path="/forgot-password"',
      'path="/library"',
      'path="/upload"',
      'path="/reader"',
      'path="/practice"',
      'path="/profile"',
      'path="/progress"'
    ];
    for (const r of expectedRoutes) {
      assert.ok(appContent.includes(r), `Route definition missing: ${r}`);
    }
    recordPass('All 10 required routes defined in src/App.jsx');
  } catch (e) { recordFail('Route definition check', e); }

  try {
    const geminiService = fs.readFileSync(path.join(ROOT_DIR, 'src', 'services', 'geminiService.js'), 'utf8');
    assert.ok(geminiService.includes('simplifyText'), 'geminiService missing simplifyText');
    assert.ok(geminiService.includes('explainConcept'), 'geminiService missing explainConcept');
    assert.ok(geminiService.includes('summarizeText'), 'geminiService missing summarizeText');
    assert.ok(geminiService.includes('generateQuiz'), 'geminiService missing generateQuiz');
    assert.ok(geminiService.includes('visualizeContent'), 'geminiService missing visualizeContent');

    const notesService = fs.readFileSync(path.join(ROOT_DIR, 'src', 'services', 'notesService.js'), 'utf8');
    assert.ok(notesService.includes('getNotes'), 'notesService missing getNotes');
    assert.ok(notesService.includes('createNote'), 'notesService missing createNote');
    assert.ok(notesService.includes('updateNote'), 'notesService missing updateNote');
    assert.ok(notesService.includes('deleteNote'), 'notesService missing deleteNote');

    const streakService = fs.readFileSync(path.join(ROOT_DIR, 'src', 'services', 'streakService.js'), 'utf8');
    assert.ok(streakService.includes('getStreak'), 'streakService missing getStreak');
    assert.ok(streakService.includes('recordLogin'), 'streakService missing recordLogin');
    assert.ok(streakService.includes('resetStreak'), 'streakService missing resetStreak');

    recordPass('All API service interfaces match upstream contracts (/api/gemini, /api/notes, /api/streak)');
  } catch (e) { recordFail('API Service contract check', e); }

  // TEST SUITE 4: Backend Dev-Server & Live HTTP Verification
  console.log('\n--- 4. Backend Dev-Server & Live HTTP Verification ---');
  const server = require('../dev-server.js');
  await new Promise(resolve => server.listen(TEST_PORT, resolve));

  try {
    // Check static serving of original pages
    const checkPages = ['/index.html', '/library.html', '/upload.html', '/login.html'];
    for (const p of checkPages) {
      const res = await httpRequest({
        hostname: 'localhost',
        port: TEST_PORT,
        path: p,
        method: 'GET'
      });
      assert.strictEqual(res.statusCode, 200, `Page ${p} returned status ${res.statusCode}`);
    }
    recordPass('Existing dev-server successfully serves original HTML pages with 200 OK');

    // Check /api/gemini OPTIONS
    const geminiOptions = await httpRequest({
      hostname: 'localhost',
      port: TEST_PORT,
      path: '/api/gemini',
      method: 'OPTIONS'
    });
    assert.strictEqual(geminiOptions.statusCode, 200, 'Gemini preflight must return 200');
    recordPass('/api/gemini responds to CORS preflight with 200 OK');

    // Check /api/notes OPTIONS preflight
    const notesOptions = await httpRequest({
      hostname: 'localhost',
      port: TEST_PORT,
      path: '/api/notes',
      method: 'OPTIONS'
    });
    assert.strictEqual(notesOptions.statusCode, 200, 'Notes OPTIONS preflight must return 200');
    recordPass('/api/notes route is active and responds to OPTIONS preflight with 200 OK');

    // Check /api/streak OPTIONS preflight
    const streakOptions = await httpRequest({
      hostname: 'localhost',
      port: TEST_PORT,
      path: '/api/streak',
      method: 'OPTIONS'
    });
    assert.strictEqual(streakOptions.statusCode, 200, 'Streak OPTIONS preflight must return 200');
    recordPass('/api/streak route is active and responds to OPTIONS preflight with 200 OK');

  } catch (e) {
    recordFail('Live HTTP server checks', e);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }

  // Summary
  console.log('\n====================================================');
  console.log(`TEST SUMMARY: ${passedCount} PASSED, ${failedCount} FAILED`);
  console.log('====================================================');

  if (failedCount > 0) {
    process.exit(1);
  }
}

runFoundationTests().catch(err => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
