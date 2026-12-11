// test_files/test_phase3a_accessibility.js
// Automated verification suite for ReadX Phase 3A: Accessibility Core & Global UI Parity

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
  addEventListener() {},
  removeEventListener() {},
  scrollTo() {}
};

async function runVerification() {
  console.log('========================================================');
  console.log('   READX PHASE 3A: ACCESSIBILITY CORE VERIFICATION      ');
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

  // 1. Strict Boundary & Isolation Check
  try {
    const protectedFiles = [
      'api/db.js',
      'api/gemini.js',
      'api/notes.js',
      'api/streak.js',
      'index.html',
      'library.html',
      'upload.html',
      'reader.html',
      'practice.html',
      'profile.html',
      'js/main.js',
      'js/auth.js'
    ];
    for (const f of protectedFiles) {
      assert.ok(fs.existsSync(path.join(ROOT_DIR, f)), `Protected file missing: ${f}`);
    }

    const member4Pages = [
      { file: 'src/pages/PracticePage.jsx', marker: 'Vanshika' },
      { file: 'src/pages/ProfilePage.jsx', marker: 'Vanshika' },
      { file: 'src/pages/ProgressPage.jsx', marker: 'Navigate to="/profile"' }
    ];
    for (const p of member4Pages) {
      const content = fs.readFileSync(path.join(ROOT_DIR, p.file), 'utf8');
      assert.ok(content.includes(p.marker), `${p.file} must remain untouched`);
    }
    recordPass('Protected backend, legacy files, and Member 4 pages are intact');
  } catch (e) {
    recordFail('Boundary & isolation check', e);
  }

  // 2. AccessibilityContext.jsx static contract
  try {
    const ctxSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/context/AccessibilityContext.jsx'), 'utf8');
    assert.ok(ctxSrc.includes('useAuth'), 'Must integrate useAuth for user-scoped persistence');
    assert.ok(ctxSrc.includes('readx_user_${userId}_accessibility_settings'), 'Must use user-scoped settings key');
    assert.ok(ctxSrc.includes('readx_user_${userId}_dyslexia_mode'), 'Must use user-scoped mode key');
    assert.ok(ctxSrc.includes("narrow: '55ch'") && ctxSrc.includes("comfortable: '70ch'") && ctxSrc.includes("wide: '100ch'"), 'Must define reading width presets');
    assert.ok(ctxSrc.includes("['dark', 'cream', 'light']"), 'Must support Dark, Cream, and Light themes');
    assert.ok(ctxSrc.includes('readingFocus') && ctxSrc.includes('rulerEnabled'), 'Must support focus mode and reading ruler');
    assert.ok(ctxSrc.includes("body.setAttribute('data-theme'") && ctxSrc.includes("body.setAttribute('data-focus'") && ctxSrc.includes("body.setAttribute('data-ruler'"), 'Must sync data-theme, data-focus, and data-ruler with document.body');
    assert.ok(ctxSrc.includes('--readx-font') && ctxSrc.includes('--readx-font-size') && ctxSrc.includes('--readx-letter-spacing') && ctxSrc.includes('--readx-word-spacing') && ctxSrc.includes('--readx-line-height') && ctxSrc.includes('--readx-max-width'), 'Must sync --readx-* CSS variables');
    recordPass('AccessibilityContext.jsx implements all settings, DOM sync, CSS vars, and user-scoped storage');
  } catch (e) {
    recordFail('AccessibilityContext.jsx check', e);
  }

  // 3. Navbar.jsx & Navbar.module.css contract
  try {
    const navSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/components/layout/Navbar.jsx'), 'utf8');
    const navCss = fs.readFileSync(path.join(ROOT_DIR, 'src/components/layout/Navbar.module.css'), 'utf8');
    assert.ok(navSrc.includes('id="accessibility-settings-popover"'), 'Must render accessibility settings popover');
    assert.ok(navSrc.includes('id="readx-font-size"') && navSrc.includes('adjustFontSize'), 'Must include font-size controls');
    assert.ok(navSrc.includes('id="readx-letter-spacing"'), 'Must include letter-spacing control');
    assert.ok(navSrc.includes('id="readx-word-spacing"'), 'Must include word-spacing control');
    assert.ok(navSrc.includes('id="readx-line-height"'), 'Must include line-height control');
    assert.ok(navSrc.includes('aria-label="Reading Width"'), 'Must include reading-width controls');
    assert.ok(navSrc.includes('aria-label="Theme"'), 'Must include theme selection controls');
    assert.ok(navSrc.includes('id="readx-focus-mode"') && navSrc.includes('id="readx-ruler-mode"'), 'Must include focus and ruler switches');
    assert.ok(navSrc.includes('onClick={resetSettings}'), 'Must include reset settings functionality');
    assert.ok(navSrc.includes('mobileMenuOpen') && navCss.includes('.navLinks.mobileOpen'), 'Must implement functional mobile navigation menu');
    assert.ok(navSrc.includes("e.key !== 'Escape'") && navSrc.includes('aria-expanded'), 'Must support keyboard accessibility and Escape dismissal');
    recordPass('Navbar.jsx & Navbar.module.css implement full popover controls, mobile nav, and keyboard accessibility');
  } catch (e) {
    recordFail('Navbar.jsx check', e);
  }

  // 4. ReadingRuler.jsx & AppLayout.jsx contract
  try {
    const rulerSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/components/common/ReadingRuler.jsx'), 'utf8');
    const layoutSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/components/layout/AppLayout.jsx'), 'utf8');
    assert.ok(rulerSrc.includes('mousemove') && rulerSrc.includes('touchstart') && rulerSrc.includes('touchmove'), 'ReadingRuler must follow mouse and touch movement');
    assert.ok(rulerSrc.includes('if (!isActive)') && rulerSrc.includes('return null'), 'ReadingRuler must display only when enabled');
    assert.ok(rulerSrc.includes("pointerEvents: 'none'") && rulerSrc.includes("userSelect: 'none'"), 'ReadingRuler must not block text selection or buttons');
    const rulerMountMatches = layoutSrc.match(/<ReadingRuler\s*\/>/g) || [];
    assert.strictEqual(rulerMountMatches.length, 1, 'AppLayout must mount exactly one global ReadingRuler');
    recordPass('ReadingRuler.jsx and AppLayout.jsx provide single non-blocking global ruler overlay');
  } catch (e) {
    recordFail('ReadingRuler & AppLayout check', e);
  }

  // 5. global.css contract
  try {
    const cssSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/styles/global.css'), 'utf8');
    assert.ok(cssSrc.includes('body[data-theme="dark"]'), 'Must style dark theme');
    assert.ok(cssSrc.includes('body[data-theme="cream"]'), 'Must style cream theme');
    assert.ok(cssSrc.includes('body[data-theme="light"]'), 'Must style light theme');
    assert.ok(cssSrc.includes('data-focus="on"') && cssSrc.includes('.sentence.focused'), 'Must implement sentence focus styling');
    assert.ok(cssSrc.includes('.reading-ruler') && cssSrc.includes('.ruler-band'), 'Must implement ruler styling');
    assert.ok(cssSrc.includes('body.readx-dyslexia-active .readx-reading-scope'), 'Must preserve scoped ReadX reading styles');
    assert.ok(cssSrc.includes('--readx-max-width'), 'Must apply reading width CSS variable');
    recordPass('global.css implements themes, sentence focus, ruler styling, and scoped ReadX typography');
  } catch (e) {
    recordFail('global.css check', e);
  }

  // 6. Vite SSR Rendering & User-Scoped Storage Runtime Checks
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
    const {
      AccessibilityProvider,
      DEFAULT_SETTINGS,
      READING_WIDTH_MAP,
      VALID_THEMES
    } = await viteServer.ssrLoadModule('/src/context/AccessibilityContext.jsx');
    const { AppLayout } = await viteServer.ssrLoadModule('/src/components/layout/AppLayout.jsx');
    const { HomePage } = await viteServer.ssrLoadModule('/src/pages/HomePage.jsx');
    const { LibraryPage } = await viteServer.ssrLoadModule('/src/pages/LibraryPage.jsx');

    assert.deepStrictEqual(READING_WIDTH_MAP, { narrow: '55ch', comfortable: '70ch', wide: '100ch' });
    assert.deepStrictEqual(VALID_THEMES, ['dark', 'cream', 'light']);
    assert.strictEqual(DEFAULT_SETTINGS.readingWidth, 'comfortable');

    // Case A: Default (ReadX Mode OFF) -> no settings gear, no ReadingRuler rendered
    localStorage.clear();
    const htmlOff = renderToString(
      React.createElement(
        AuthProvider,
        null,
        React.createElement(
          AccessibilityProvider,
          null,
          React.createElement(
            MemoryRouter,
            { initialEntries: ['/'] },
            React.createElement(
              Routes,
              null,
              React.createElement(
                Route,
                { element: React.createElement(AppLayout) },
                React.createElement(Route, { path: '/', element: React.createElement(HomePage) })
              )
            )
          )
        )
      )
    );
    assert.ok(htmlOff.includes('ReadX Mode'), 'Navbar ReadX Mode toggle must render');
    assert.ok(htmlOff.includes('id="primary-navigation-menu"'), 'Mobile/primary nav menu must render');
    assert.ok(!htmlOff.includes('Reading accessibility settings'), 'Gear button hidden when ReadX Mode is off');
    assert.ok(!htmlOff.includes('id="global-reading-ruler"'), 'ReadingRuler hidden when ReadX Mode is off');
    recordPass('SSR Case A: ReadX Mode OFF hides settings gear & ReadingRuler');

    // Case B: User-scoped ReadX Mode ON + Ruler ON for usr_demo_1 -> single ReadingRuler + gear rendered
    localStorage.clear();
    localStorage.setItem('readx-session', JSON.stringify({ id: 'usr_demo_1', name: 'Tanisha Awla', email: 'tanisha@readx.app' }));
    localStorage.setItem('readx_user_usr_demo_1_dyslexia_mode', 'true');
    localStorage.setItem(
      'readx_user_usr_demo_1_accessibility_settings',
      JSON.stringify({
        textSize: 22,
        letterSpacing: 0.1,
        wordSpacing: 0.2,
        lineHeight: 2.1,
        readingWidth: 'wide',
        theme: 'light',
        readingFocus: true,
        rulerEnabled: true
      })
    );

    const htmlOn = renderToString(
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
    assert.ok(htmlOn.includes('Reading accessibility settings'), 'Gear button must render when ReadX Mode is ON');
    const rulerCount = (htmlOn.match(/id="global-reading-ruler"/g) || []).length;
    assert.strictEqual(rulerCount, 1, 'Exactly one global ReadingRuler must render when enabled across pages');
    assert.ok(htmlOn.includes('pointer-events:none') && htmlOn.includes('user-select:none'), 'ReadingRuler must be non-blocking');
    recordPass('SSR Case B: User-scoped ReadX Mode ON + Ruler ON renders single non-blocking ReadingRuler across routes');
  } catch (e) {
    recordFail('Vite SSR & user-scoped storage verification', e);
  } finally {
    if (viteServer) {
      await viteServer.close();
    }
  }

  console.log('\n--------------------------------------------------------');
  console.log(`Verification Summary: ${passed} passed, ${failed} failed.`);
  console.log('--------------------------------------------------------');

  if (failed > 0) process.exit(1);
}

runVerification();
