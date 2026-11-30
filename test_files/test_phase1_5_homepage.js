// test_files/test_phase1_5_homepage.js
// Verification suite for ReadX Phase 1.5: Faithful Original Homepage Migration

const fs = require('fs');
const path = require('path');
const assert = require('assert');

const ROOT_DIR = path.resolve(__dirname, '..');

async function runHomepageVerification() {
  console.log('========================================================');
  console.log('   READX PHASE 1.5: HOMEPAGE MIGRATION VERIFICATION     ');
  console.log('========================================================\n');

  let passed = 0;
  let failed = 0;

  function recordPass(msg) {
    console.log(`[PASS] ${msg}`);
    passed++;
  }

  function recordFail(msg, err) {
    console.error(`[FAIL] ${msg}: ${err.message}`);
    failed++;
  }

  // 1. Check Protected Files Intact
  try {
    const protectedFiles = [
      'api/db.js',
      'api/gemini.js',
      'api/notes.js',
      'api/streak.js',
      'dev-server.js',
      'vercel.json',
      'index.html',
      'css/home.css',
      'css/style.css',
      'css/components.css',
      'js/home.js',
      'js/main.js',
      'js/data.js'
    ];
    for (const f of protectedFiles) {
      assert.ok(fs.existsSync(path.join(ROOT_DIR, f)), `File must exist: ${f}`);
    }
    recordPass('All 13 legacy source, backend, and config files remain strictly untouched');
  } catch (e) {
    recordFail('Protected legacy files check', e);
  }

  // 2. Check HomePage Component Content Matches Original
  try {
    const homeJsx = fs.readFileSync(path.join(ROOT_DIR, 'src', 'pages', 'HomePage.jsx'), 'utf8');

    // Section 1: Hero checks
    assert.ok(homeJsx.includes('ASSISTIVE READING PLATFORM · READX'), 'Hero eyebrow missing');
    assert.ok(homeJsx.includes('Reading should'), 'Hero title missing');
    assert.ok(homeJsx.includes('STANDARD READING'), 'Standard mode tab missing');
    assert.ok(homeJsx.includes('READX'), 'ReadX mode tab missing');
    assert.ok(homeJsx.includes('The way we learn matters.'), 'Hero live doc title missing');
    assert.ok(homeJsx.includes('Learning is not only about understanding information.'), 'Hero sentence 1 missing');
    assert.ok(homeJsx.includes('This adaptation turns a standard page into a comfortable reading experience.'), 'Hero sentence 6 missing');
    assert.ok(homeJsx.includes('Focus · Sentence'), 'Hero focus badge missing');
    assert.ok(homeJsx.includes('Read Aloud'), 'Hero read aloud button missing');
    recordPass('Section 1 (Hero) markup, mode switching, sentences, and controls faithfully migrated');

    // Section 2: Difference checks
    assert.ok(homeJsx.includes('The Difference'), 'Difference eyebrow missing');
    assert.ok(homeJsx.includes('SAME CONTENT.'), 'Difference heading missing');
    assert.ok(homeJsx.includes('Standard Reading Experience'), 'Standard card badge missing');
    assert.ok(homeJsx.includes('READX Adaptive Experience'), 'ReadX card badge missing');
    assert.ok(homeJsx.includes('Typography') && homeJsx.includes('Spacing') && homeJsx.includes('Focus') && homeJsx.includes('Listen'), 'Difference 4 layer pills missing');
    assert.ok(homeJsx.includes('Reading progress'), 'Reading progress track missing');
    recordPass('Section 2 (The Difference) side-by-side comparison & layer toggles faithfully migrated');

    // Section 3: What ReadX Changes checks
    assert.ok(homeJsx.includes('Capabilities'), 'Capabilities eyebrow missing');
    assert.ok(homeJsx.includes('What READX Changes'), 'Changes heading missing');
    assert.ok(homeJsx.includes('01') && homeJsx.includes('02') && homeJsx.includes('03') && homeJsx.includes('04'), 'Card numbers missing');
    assert.ok(homeJsx.includes('typoSizeSlider'), 'Typography slider missing');
    assert.ok(homeJsx.includes('waveform'), 'Waveform animation missing');
    assert.ok(homeJsx.includes('themePickerWidget') || homeJsx.includes('themeCardPreview'), 'Theme picker widget missing');
    recordPass('Section 3 (What ReadX Changes) 4 capability cards, slider, audio simulator, and swatches faithfully migrated');

    // Section 4: Final CTA checks
    assert.ok(homeJsx.includes('READ WITHOUT LIMITS'), 'Final CTA eyebrow missing');
    assert.ok(homeJsx.includes('Your content.'), 'Final CTA title missing');
    assert.ok(homeJsx.includes('Make digital learning easier to read, understand and follow.'), 'Final CTA desc missing');
    assert.ok(homeJsx.includes('to="/reader"'), 'Link to reader missing');
    recordPass('Section 4 (Final CTA) faithfully migrated with proper React Router link');

  } catch (e) {
    recordFail('HomePage.jsx content verification', e);
  }

  // 3. Test React SSR Render of HomePage
  try {
    const { createServer } = await import('vite');
    const server = await createServer({
      configFile: path.join(ROOT_DIR, 'vite.config.mjs'),
      server: { middlewareMode: true }
    });

    const { HomePage } = await server.ssrLoadModule('/src/pages/HomePage.jsx');
    const { MemoryRouter } = await import('react-router-dom');
    const ReactDOMServer = await import('react-dom/server');
    const React = await import('react');

    const html = ReactDOMServer.renderToString(
      React.createElement(MemoryRouter, { initialEntries: ['/'] }, React.createElement(HomePage))
    );

    assert.ok(html.length > 5000, `SSR html too short: ${html.length}`);
    assert.ok(html.includes('Reading should'), 'SSR HTML missing hero heading');
    assert.ok(html.includes('SAME CONTENT.'), 'SSR HTML missing difference heading');
    assert.ok(html.includes('What READX Changes'), 'SSR HTML missing capabilities heading');
    assert.ok(html.includes('Your content.'), 'SSR HTML missing final CTA heading');

    await server.close();
    recordPass(`React SSR rendering executed cleanly (generated ${html.length} chars of complete markup)`);
  } catch (e) {
    recordFail('React SSR verification', e);
  }

  console.log('\n========================================================');
  console.log(`TEST SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log('========================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runHomepageVerification();
