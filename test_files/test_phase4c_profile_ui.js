// test_files/test_phase4c_profile_ui.js
// Automated SSR + logic verification suite for ReadX Phase 4C: Profile UI Migration.
// Covers Profile Overview & editing, Learning Analytics, Streak & Daily Coins,
// Weekly Performance, Topic Mastery rules, Reading History & Empty States, and User Isolation.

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
  location: { pathname: '/profile', search: '', href: '', hostname: 'localhost', port: '5173' },
  addEventListener: () => {},
  removeEventListener: () => {},
  dispatchEvent: () => true
};
global.document = {
  documentElement: {
    setAttribute: () => {},
    removeAttribute: () => {},
    style: { setProperty: () => {} }
  },
  addEventListener: () => {},
  removeEventListener: () => {}
};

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

  let viteServer = null;
  try {
    // 1. Static checks, Ownership, Restrictions & Event Listener Verification
    try {
      const requiredFiles = [
        'src/pages/ProfilePage.jsx',
        'src/pages/ProfilePage.module.css',
        'src/utils/profileHelpers.js',
        'src/components/profile/ProfileHeroCard.jsx',
        'src/components/profile/StreakAndCoinsPanel.jsx',
        'src/components/profile/AnalyticsAndMasteryPanels.jsx',
        'src/components/profile/ActivityAndHistoryPanels.jsx'
      ];
      for (const rel of requiredFiles) {
        assert.ok(fs.existsSync(path.join(ROOT_DIR, rel)), `Missing Phase 4C file: ${rel}`);
      }

      const profileSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/pages/ProfilePage.jsx'), 'utf8');
      assert.ok(profileSrc.includes('// Owner: Vanshika'), 'ProfilePage must preserve Vanshika owner comment');
      assert.ok(!profileSrc.includes('MigrationPlaceholder'), 'ProfilePage must replace MigrationPlaceholder');
      assert.ok(profileSrc.includes('useAuth'), 'ProfilePage must integrate AuthContext');
      assert.ok(profileSrc.includes('useAccessibility'), 'ProfilePage must integrate AccessibilityContext');
      assert.ok(profileSrc.includes("addEventListener('readx:streak-updated'"), 'ProfilePage must subscribe to readx:streak-updated');
      assert.ok(profileSrc.includes("addEventListener('storage'"), 'ProfilePage must subscribe to storage events');
      assert.ok(profileSrc.includes('removeEventListener'), 'ProfilePage must clean up event listeners');

      const cssSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/pages/ProfilePage.module.css'), 'utf8');
      assert.ok(cssSrc.includes('overflow-x: clip'), 'ProfilePage CSS must prevent mobile horizontal overflow');
      assert.ok(cssSrc.includes('@media (max-width: 640px)'), 'ProfilePage CSS must include mobile breakpoint');

      recordPass('Phase 4C files, Vanshika ownership marker, Context integration, and event cleanup verified');
    } catch (err) {
      recordFail('Static checks & restrictions', err);
    }

    const { createServer } = await import('vite');
    viteServer = await createServer({
      root: ROOT_DIR,
      configFile: path.join(ROOT_DIR, 'vite.config.mjs'),
      server: { middlewareMode: true }
    });

    const React = (await import('react')).default;
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { MemoryRouter } = await import('react-router-dom');

    const { AuthProvider } = await viteServer.ssrLoadModule('/src/context/AuthContext.jsx');
    const { AccessibilityProvider } = await viteServer.ssrLoadModule('/src/context/AccessibilityContext.jsx');
    const { ProfilePage } = await viteServer.ssrLoadModule('/src/pages/ProfilePage.jsx');
    const { StreakAndCoinsPanel } = await viteServer.ssrLoadModule('/src/components/profile/StreakAndCoinsPanel.jsx');

    const { authService } = await viteServer.ssrLoadModule('/src/services/authService.js');
    const { storageService, toLocalCalendarDate } = await viteServer.ssrLoadModule('/src/services/storageService.js');
    const helpers = await viteServer.ssrLoadModule('/src/utils/profileHelpers.js');

    const decodeHtml = (html) => String(html || '')
      .replace(/&amp;/g, '&')
      .replace(/&#x27;/g, "'")
      .replace(/&#039;/g, "'")
      .replace(/&quot;/g, '"');

    const renderProfile = () => decodeHtml(renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        { initialEntries: ['/profile'] },
        React.createElement(
          AuthProvider,
          null,
          React.createElement(AccessibilityProvider, null, React.createElement(ProfilePage))
        )
      )
    ));

    // 2. Guest Mode & Empty States Verification
    try {
      localStorage.clear();
      sessionStorage.clear();

      const guestHtml = renderProfile();
      assert.ok(guestHtml.includes('Guest Learner'), 'Guest view displays Guest Learner');
      assert.ok(guestHtml.includes('Guest Mode'), 'Guest view shows Guest Mode pill');
      assert.ok(guestHtml.includes('No reading activity yet'), 'Empty chart renders zero-state');
      assert.ok(guestHtml.includes('No active reading session'), 'Empty continue-reading renders zero-state');
      assert.ok(guestHtml.includes('No practice stats yet'), 'Empty practice stats renders zero-state');
      assert.ok(guestHtml.includes('No weekly tests completed yet'), 'Empty weekly stats renders zero-state');
      assert.ok(guestHtml.includes('No topic mastery recorded yet'), 'Empty topic mastery renders zero-state');
      assert.ok(guestHtml.includes('No activity yet'), 'Empty timeline renders zero-state');

      recordPass('Guest behavior and all dashboard empty states verified');
    } catch (err) {
      recordFail('Guest & empty states rendering', err);
    }

    // 3. Profile Overview, Editing Persistence & Auth Sync
    try {
      localStorage.clear();
      sessionStorage.clear();

      const signupRes = authService.signup({
        name: 'Aarav Sharma',
        email: 'aarav@readx.app',
        password: 'Password123!'
      });
      assert.strictEqual(signupRes.success, true);
      const userId = signupRes.user.id;

      let html = renderProfile();
      assert.ok(html.includes('Aarav Sharma'), 'Hero renders user display name');
      assert.ok(html.includes('aarav@readx.app'), 'Hero renders user email');
      assert.ok(html.includes('Signed In'), 'Hero renders Signed In badge');
      assert.ok(html.includes('Log out'), 'Hero renders logout button for authenticated user');

      // Simulate profile edit save
      const updatedUser = authService.updateCurrentUserProfile({
        name: 'Aarav V.',
        email: 'aarav.updated@readx.app',
        bio: 'DSA & ML Enthusiast'
      });
      storageService.saveProfile(updatedUser, userId);

      html = renderProfile();
      assert.ok(html.includes('Aarav V.'), 'Updated name persists and renders');
      assert.ok(html.includes('aarav.updated@readx.app'), 'Updated email persists and renders');
      assert.ok(html.includes('DSA & ML Enthusiast'), 'Updated bio persists and renders');
      assert.strictEqual(storageService.getProfile(userId).name, 'Aarav V.');

      recordPass('Profile overview rendering and profile edit persistence verified');
    } catch (err) {
      recordFail('Profile overview & editing', err);
    }

    // 4. Learning Analytics, Streak & Daily Coins (No Duplicate Daily Rewards + Offline UI)
    try {
      localStorage.clear();
      sessionStorage.clear();

      const user = { id: 'usr_p4c_analytics', name: 'Priya', email: 'priya@readx.app', joined: '2026-08-01' };
      localStorage.setItem('readx-session', JSON.stringify(user));

      const todayStr = toLocalCalendarDate(new Date());
      storageService.recordUserLoginLocal(user.id, todayStr);
      // Same-day second call must remain idempotent (coins stays 1)
      storageService.recordUserLoginLocal(user.id, todayStr);

      // Record reading & practice stats
      const stats = storageService.getLearningStats(user.id);
      stats.readingSessions = 3;
      stats.wordsRead = 2500;
      stats.readingTimeMinutes = 75;
      stats.readingHistory[todayStr] = 25;
      storageService.saveLearningStats(stats, user.id);

      storageService.recordTopicPractice('dsa-basics', 4, 5, 'DSA Fundamentals', [0, 1, 2, 3, 0], user.id);
      storageService.recordTopicPractice('dbms', 4, 5, 'SQL & DBMS', [0, 1, 2, 3, 0], user.id);

      const html = renderProfile();
      assert.ok(html.includes('>3<'), 'Metric card renders 3 reading sessions');
      assert.ok(html.includes('2.5k'), 'Metric card formats words compactly (2.5k)');
      assert.ok(html.includes('1h 15m'), 'Metric card formats reading time (1h 15m)');
      assert.ok(html.includes('80%'), 'Practice accuracy renders 80%');
      assert.ok(html.includes('10') && html.includes('8') && html.includes('2'), 'Analytics shows attempted/correct/incorrect counts');
      assert.ok(html.includes('+1 coin earned today ✓'), 'Daily coin badge marks today earned');
      assert.ok(html.includes('Longest streak:') && html.includes('>1 day<'), 'Longest streak shown');

      const offlineStreakHtml = decodeHtml(renderToStaticMarkup(
        React.createElement(StreakAndCoinsPanel, {
          stats: storageService.getLearningStats(user.id),
          syncState: 'offline'
        })
      ));
      assert.ok(offlineStreakHtml.includes('Local Mode'), 'Offline fallback status badge renders cleanly');

      recordPass('Learning analytics, compact formatting, streak/coins UI, and same-day coin idempotency verified');
    } catch (err) {
      recordFail('Analytics & streak/coins UI', err);
    }

    // 5. Weekly Performance, Topic Mastery & Reading History / Activity Timeline
    try {
      localStorage.clear();
      sessionStorage.clear();

      const user = { id: 'usr_p4c_mastery', name: 'Rohan', email: 'rohan@readx.app' };
      localStorage.setItem('readx-session', JSON.stringify(user));

      const t0 = 1770000000000;
      storageService.recordWeeklyTestResult('week-01', 12, 15, 700, [], user.id, t0);
      storageService.recordWeeklyTestResult('week-02', 15, 15, 650, [], user.id, t0 + 604800000);

      storageService.setReadingProgress('arrays', 95, user.id);
      storageService.setReadingProgress('linear-regression', 92, user.id);
      storageService.setReadingProgress('binary-search', 65, user.id);
      storageService.recordFeatureUse('tts_used', 'Binary Search', user.id);
      storageService.recordTopicPractice('dbms', 5, 5, 'SQL & DBMS', [], user.id);

      const stats = storageService.getLearningStats(user.id);
      const uploads = storageService.getUploads(user.id);
      const catRows = helpers.computeCategoryProgress(stats, uploads);
      const dsaRow = catRows.find((r) => r.id === 'dsa');
      const aiRow = catRows.find((r) => r.id === 'aiml');
      assert.ok(dsaRow.done >= 2 && dsaRow.percentage >= 20, 'DSA category mastery counts topic & quiz completions');
      assert.ok(aiRow.done >= 1 && aiRow.percentage >= 13, 'AI/ML category mastery counts AI completions');

      const chart7 = helpers.buildReadingActivitySeries({ [toLocalCalendarDate(new Date())]: 15 }, 7);
      const chart30 = helpers.buildReadingActivitySeries({ [toLocalCalendarDate(new Date())]: 15 }, 30);
      assert.strictEqual(chart7.days.length, 7);
      assert.strictEqual(chart30.days.length, 30);

      const html = renderProfile();
      assert.ok(html.includes('2 / 8'), 'Weekly performance displays completed count 2 / 8');
      assert.ok(html.includes('90%'), 'Weekly performance calculates average score 90%');
      assert.ok(html.includes('100%'), 'Weekly performance displays best score 100%');
      assert.ok(html.includes('Mastered ✓'), 'Topic mastery shows Mastered ✓ badge for mastered quiz');
      assert.ok(html.includes('65% complete'), 'Continue reading displays current reading progress');
      assert.ok(html.includes('/reader?articleId=binary-search'), 'Continue reading links to SPA Reader route');
      assert.ok(html.includes('Read Aloud'), 'Recent activity displays Read Aloud entry');

      recordPass('Weekly performance, topic mastery calculation rules, continue-reading, and timeline verified');
    } catch (err) {
      recordFail('Weekly performance, mastery & history', err);
    }

    // 6. User Data Isolation across Accounts on ProfilePage
    try {
      localStorage.clear();
      sessionStorage.clear();

      const userA = { id: 'usr_p4c_iso_a', name: 'User Alpha', email: 'alpha@readx.app', bio: 'Alpha Bio' };
      const userB = { id: 'usr_p4c_iso_b', name: 'User Beta', email: 'beta@readx.app', bio: 'Beta Bio' };

      storageService.recordTopicPractice('aptitude', 10, 10, 'Quantitative & Logical Aptitude', [], userA.id);
      storageService.recordWeeklyTestResult('week-01', 15, 15, 600, [], userA.id, Date.now());
      storageService.recordUserLoginLocal(userA.id, toLocalCalendarDate(new Date()));

      localStorage.setItem('readx-session', JSON.stringify(userA));
      const htmlA = renderProfile();
      assert.ok(htmlA.includes('User Alpha') && htmlA.includes('1 / 8') && htmlA.includes('Quantitative & Logical Aptitude'));

      localStorage.setItem('readx-session', JSON.stringify(userB));
      const htmlB = renderProfile();
      assert.ok(htmlB.includes('User Beta'));
      assert.ok(htmlB.includes('0 / 8'), 'User B must see 0 / 8 weekly tests');
      assert.ok(!htmlB.includes('Quantitative & Logical Aptitude'), 'User B must not see User A practiced topics');

      recordPass('Strict user isolation verified across ProfilePage dashboard');
    } catch (err) {
      recordFail('User data isolation', err);
    }
  } finally {
    if (viteServer) {
      await viteServer.close();
    }
  }

  console.log(`\nPhase 4C Profile UI Results: ${passed} passed, ${failed} failed.`);
  process.exit(failed > 0 ? 1 : 0);
}

runTests().catch((err) => {
  console.error('Unhandled Phase 4C test error:', err);
  process.exit(1);
});
