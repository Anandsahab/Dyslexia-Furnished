// test_files/test_phase4b_practice_ui.js
// Automated verification suite for ReadX Phase 4B: Practice UI Migration
// Covers 12-topic Quiz Hub, Quiz Player/scoring/retries, Sequential 8-Week Roadmap,
// Exact 7-day cooldown, 20-minute timer & auto-submit, duplicate prevention, and user isolation.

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
  location: { pathname: '/practice', search: '', href: '', hostname: 'localhost', port: '5173' },
  scrollTo: () => {},
  dispatchEvent: () => true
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
    // 1. Static checks, Ownership, Restriction Compliance & Timer Leak Guards
    try {
      const requiredFiles = [
        'src/pages/PracticePage.jsx',
        'src/pages/PracticePage.module.css',
        'src/utils/practiceEngine.js',
        'src/components/practice/AnswerReviewList.jsx',
        'src/components/practice/TopicQuizPlayer.jsx',
        'src/components/practice/WeeklyRoadmapSection.jsx',
        'src/components/practice/WeeklyTestPlayer.jsx'
      ];
      for (const rel of requiredFiles) {
        assert.ok(fs.existsSync(path.join(ROOT_DIR, rel)), `Missing Phase 4B file: ${rel}`);
      }

      const practiceSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/pages/PracticePage.jsx'), 'utf8');
      assert.ok(practiceSrc.includes('// Owner: Vanshika'), 'PracticePage must preserve Vanshika owner comment');
      assert.ok(!practiceSrc.includes('MigrationPlaceholder'), 'PracticePage must replace MigrationPlaceholder');
      assert.ok(!/24-hour|86400000/.test(practiceSrc), 'PracticePage must not use 24-hour cooldown');

      const roadmapSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/components/practice/WeeklyRoadmapSection.jsx'), 'utf8');
      assert.ok(roadmapSrc.includes('clearInterval'), 'WeeklyRoadmapSection must clean up cooldown interval');
      assert.ok(!/24-hour|86400000/.test(roadmapSrc), 'WeeklyRoadmapSection must enforce 7-day cooldown, not 24-hour');

      const weeklyPlayerSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/components/practice/WeeklyTestPlayer.jsx'), 'utf8');
      assert.ok(weeklyPlayerSrc.includes('clearInterval'), 'WeeklyTestPlayer must clean up timer interval');
      assert.ok(weeklyPlayerSrc.includes('createSingleFlightGuard'), 'WeeklyTestPlayer must guard against duplicate submissions');

      const cssSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/pages/PracticePage.module.css'), 'utf8');
      assert.ok(cssSrc.includes('overflow-x: clip'), 'CSS module should prevent horizontal overflow on mobile');
      assert.ok(cssSrc.includes('@media (max-width: 640px)'), 'CSS module must define mobile responsive rules');

      recordPass('Phase 4B files, ownership marker, 7-day cooldown enforcement, and leak/overflow guards verified');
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
    const { PracticePage } = await viteServer.ssrLoadModule('/src/pages/PracticePage.jsx');
    const { TopicQuizPlayer } = await viteServer.ssrLoadModule('/src/components/practice/TopicQuizPlayer.jsx');
    const { WeeklyRoadmapSection } = await viteServer.ssrLoadModule('/src/components/practice/WeeklyRoadmapSection.jsx');
    const { WeeklyTestPlayer } = await viteServer.ssrLoadModule('/src/components/practice/WeeklyTestPlayer.jsx');
    const { AnswerReviewList } = await viteServer.ssrLoadModule('/src/components/practice/AnswerReviewList.jsx');

    const { storageService } = await viteServer.ssrLoadModule('/src/services/storageService.js');
    const quizzesMod = await viteServer.ssrLoadModule('/src/data/quizzesData.js');
    const weeklyMod = await viteServer.ssrLoadModule('/src/data/weeklyTestsData.js');
    const engineMod = await viteServer.ssrLoadModule('/src/utils/practiceEngine.js');

    const decodeHtml = (html) => String(html || '')
      .replace(/&amp;/g, '&')
      .replace(/&#x27;/g, "'")
      .replace(/&#039;/g, "'")
      .replace(/&quot;/g, '"');

    const renderPracticeAt = (route = '/practice') => decodeHtml(renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        { initialEntries: [route] },
        React.createElement(AuthProvider, null, React.createElement(PracticePage))
      )
    ));

    // 2. Quiz Hub Coverage + Search/Filter Helpers
    try {
      localStorage.clear();
      sessionStorage.clear();

      const allQuizzes = quizzesMod.getAllQuizzes();
      const html = renderPracticeAt('/practice');
      assert.strictEqual(allQuizzes.length, 12);
      assert.ok(html.includes('Showing 12 of 12 quizzes'), 'Hub must report 12 of 12 quizzes');

      for (const q of allQuizzes) {
        assert.ok(html.includes(q.title), `Hub must render quiz title: ${q.title}`);
        assert.ok(html.includes(`${q.questions.length} questions`), `Hub must show question count for ${q.id}`);
      }

      const categories = engineMod.getQuizCategories(allQuizzes);
      assert.ok(categories.includes('All') && categories.includes('DSA') && categories.includes('AI/ML'));

      const filteredCat = engineMod.filterQuizzesList(allQuizzes, '', 'AI/ML');
      assert.ok(filteredCat.length >= 1 && filteredCat.every((item) => item.category === 'AI/ML'));

      const filteredSearch = engineMod.filterQuizzesList(allQuizzes, 'aptitude', 'All');
      assert.strictEqual(filteredSearch.length, 1);
      assert.strictEqual(filteredSearch[0].id, 'aptitude');

      assert.strictEqual(engineMod.filterQuizzesList(allQuizzes, 'zzznomatch999', 'All').length, 0);

      const deepLinkHtml = renderPracticeAt('/practice?topic=binary-search');
      assert.ok(deepLinkHtml.includes('data-testid="topic-quiz-player"'), 'Deep link ?topic=binary-search launches topic quiz');
      assert.ok(deepLinkHtml.includes('DSA Fundamentals'), 'Deep link resolves binary-search -> dsa-basics');

      const invalidLinkHtml = renderPracticeAt('/practice?topic=unknown-topic-abc');
      assert.ok(invalidLinkHtml.includes('No practice quiz matched'), 'Invalid topic param shows accessible banner');

      recordPass('Quiz Hub renders all 12 quizzes, search/filtering, and deep links');
    } catch (err) {
      recordFail('Quiz Hub coverage & filtering', err);
    }

    // 3. Quiz Selection, Answer Evaluation, Scoring, Persistence, Review & Retry
    try {
      localStorage.clear();
      sessionStorage.clear();
      const userObj = { id: 'usr_p4b_quiz', name: 'Vanshika', email: 'vanshika@readx.app' };
      localStorage.setItem('readx-session', JSON.stringify(userObj));

      const quizId = 'dsa-basics';
      const quiz = quizzesMod.getQuizById(quizId);

      // Render TopicQuizPlayer SSR UI
      const playerHtml = renderToStaticMarkup(
        React.createElement(TopicQuizPlayer, {
          quizId,
          quiz,
          sourceTopic: 'binary-search',
          userId: userObj.id
        })
      );
      assert.ok(playerHtml.includes(quiz.title), 'Player must show quiz title');
      assert.ok(playerHtml.includes(quiz.questions[0].q), 'Player must render Question 1');
      assert.ok(playerHtml.includes(`Question 1 of ${quiz.questions.length}`), 'Player must show progress indicator');
      assert.ok(playerHtml.includes('Submit Quiz'), 'Player must provide submit button');

      // First attempt: 2 correct
      const firstAnswers = quiz.questions.map((q, idx) => (idx < 2 ? q.answer : (q.answer + 1) % q.options.length));
      const eval1 = storageService.evaluateTopicQuizAttempt(quizId, firstAnswers);
      storageService.recordTopicPractice('binary-search', eval1.score, eval1.total, quiz.title, firstAnswers, userObj.id);

      // Review filtering verification
      assert.strictEqual(engineMod.filterReviewItems(eval1.breakdown, 'all').length, quiz.questions.length);
      assert.strictEqual(engineMod.filterReviewItems(eval1.breakdown, 'correct').length, 2);
      assert.strictEqual(engineMod.filterReviewItems(eval1.breakdown, 'incorrect').length, quiz.questions.length - 2);

      const reviewHtml = renderToStaticMarkup(
        React.createElement(AnswerReviewList, { items: eval1.breakdown, heading: 'Test Review' })
      );
      assert.ok(reviewHtml.includes('Correct Answer ✓') && reviewHtml.includes('Your Answer ✗'));

      // Retry attempt: 100% score
      const retryAnswers = quiz.questions.map((q) => q.answer);
      const eval2 = storageService.evaluateTopicQuizAttempt(quizId, retryAnswers);
      assert.strictEqual(eval2.percentage, 100);
      storageService.recordTopicPractice('binary-search', eval2.score, eval2.total, quiz.title, retryAnswers, userObj.id);

      const attempts = storageService.getTopicQuizAttempts(userObj.id, quizId);
      assert.strictEqual(attempts.length, 2, 'Retry must append new attempt to history');

      const hubAfterHtml = renderPracticeAt('/practice');
      assert.ok(hubAfterHtml.includes('Best 100% ✓'), 'Quiz Hub must show Best 100% ✓ badge after passing retry');
      assert.ok(hubAfterHtml.includes('2 attempts'), 'Quiz Hub must show retry attempt count');

      recordPass('Topic quiz rendering, scoring, backward-compatible recordTopicPractice, review, and retry verified');
    } catch (err) {
      recordFail('Quiz player, persistence & retry', err);
    }

    // 4. Weekly Sequence, Locked States & Exact 7-Day Cooldown (604800000 ms)
    try {
      localStorage.clear();
      sessionStorage.clear();
      const userObj = { id: 'usr_p4b_weekly', name: 'Weekly Tester', email: 'weekly@readx.app' };
      localStorage.setItem('readx-session', JSON.stringify(userObj));

      const allWeekly = weeklyMod.getAllWeeklyTests();
      const freshHtml = renderPracticeAt('/practice');
      for (const w of allWeekly) {
        assert.ok(freshHtml.includes(w.title), `Roadmap must display ${w.id}: ${w.title}`);
      }
      assert.ok(freshHtml.includes('data-week-id="week-01" data-week-state="available"'), 'Week 01 starts available');
      assert.ok(freshHtml.includes('data-week-id="week-02" data-week-state="locked"'), 'Week 02 starts locked');
      assert.ok(freshHtml.includes('START TEST →'), 'Available start button rendered');

      // Record completion of week-01 now -> must enter 7-day cooldown
      const completedAt = Date.now();
      storageService.recordWeeklyTestResult('week-01', 12, 15, 900, [], userObj.id, completedAt);

      const lockedHtml = renderPracticeAt('/practice');
      assert.ok(lockedHtml.includes('data-week-id="week-01" data-week-state="completed"'), 'Week 01 shows completed');
      assert.ok(lockedHtml.includes('data-week-id="week-02" data-week-state="locked"'), 'Week 02 shows cooldown locked');
      assert.ok(lockedHtml.includes('7-DAY COOLDOWN'), 'Locked card must display 7-day cooldown banner');
      assert.ok(lockedHtml.includes('6d 23h'), 'Cooldown countdown must reflect ~7 days remaining');
      assert.ok(!lockedHtml.includes('START TEST →'), 'Start button must be locked during 7-day cooldown');

      // Render WeeklyRoadmapSection after 7-day cooldown elapses cleanly
      const unlockedProg = storageService.getWeeklyProgression(
        userObj.id,
        completedAt + weeklyMod.WEEKLY_COOLDOWN_MS
      );
      assert.strictEqual(unlockedProg.isLocked, false);
      assert.strictEqual(unlockedProg.currentWeekId, 'week-02');
      const unlockedSectionHtml = decodeHtml(renderToStaticMarkup(
        React.createElement(WeeklyRoadmapSection, {
          progression: unlockedProg,
          weeklyStats: storageService.getWeeklyTestStats(userObj.id, completedAt + weeklyMod.WEEKLY_COOLDOWN_MS),
          allWeeklyTests: allWeekly,
          userId: userObj.id,
          canStartFn: (wid, uid) => storageService.canStartWeeklyTest(wid, uid, completedAt + weeklyMod.WEEKLY_COOLDOWN_MS),
          onStartWeeklyTest: () => {},
          onRefreshProgression: () => {}
        })
      ));
      assert.ok(unlockedSectionHtml.includes('data-week-id="week-02" data-week-state="available"'));
      assert.ok(unlockedSectionHtml.includes('START TEST →'));

      recordPass('Sequential 8-week roadmap and exact 7-day cooldown UI states verified');
    } catch (err) {
      recordFail('Weekly roadmap & 7-day cooldown UI', err);
    }

    // 5. 20-Minute Timer, Auto-Submit Logic & Duplicate Submission Prevention
    try {
      const initTimer = engineMod.createWeeklyTimerState(20);
      assert.strictEqual(initTimer.totalSeconds, 1200);
      assert.strictEqual(initTimer.remainingSeconds, 1200);
      assert.strictEqual(weeklyMod.formatWeeklyTimer(initTimer.remainingSeconds), '20:00');

      const warnTick = engineMod.tickWeeklyTimer(301);
      assert.strictEqual(warnTick.remainingSeconds, 300);
      assert.strictEqual(warnTick.isWarning, true);
      assert.strictEqual(warnTick.isCritical, false);

      const critTick = engineMod.tickWeeklyTimer(61);
      assert.strictEqual(critTick.remainingSeconds, 60);
      assert.strictEqual(critTick.isCritical, true);
      assert.strictEqual(critTick.expired, false);

      const expireTick = engineMod.tickWeeklyTimer(1);
      assert.strictEqual(expireTick.remainingSeconds, 0);
      assert.strictEqual(expireTick.expired, true);

      // Single-flight duplicate guard test
      const guard = engineMod.createSingleFlightGuard();
      assert.strictEqual(guard.tryAcquire(), true, 'First submit acquires lock');
      assert.strictEqual(guard.tryAcquire(), false, 'Second concurrent submit / auto-submit is rejected');
      assert.strictEqual(guard.isSubmitted(), true);
      guard.reset();
      assert.strictEqual(guard.tryAcquire(), true, 'Reset allows fresh session submit');

      // Render WeeklyTestPlayer SSR markup
      const week1 = weeklyMod.getWeeklyTest('week-01');
      assert.strictEqual(week1.questions.length, 15);
      const wtHtml = renderToStaticMarkup(
        React.createElement(WeeklyTestPlayer, {
          weeklyTest: week1,
          userId: 'usr_p4b_timer'
        })
      );
      assert.ok(wtHtml.includes('20:00'), 'WeeklyTestPlayer must initialize 20:00 countdown');
      assert.ok(wtHtml.includes('Question 1 of 15'), 'WeeklyTestPlayer must render 15-question counter');
      assert.ok(wtHtml.includes('0 of 15 answered'), 'WeeklyTestPlayer must show answered status');
      assert.ok(wtHtml.includes('Submit Test ✓'), 'WeeklyTestPlayer must render Submit Test button');

      recordPass('20-minute countdown, auto-submit ticks, 15-question player, and duplicate-submit guard verified');
    } catch (err) {
      recordFail('Weekly timer, auto-submit & duplicate guard', err);
    }

    // 6. User Data Isolation across Accounts on PracticePage SSR
    try {
      localStorage.clear();
      sessionStorage.clear();

      const userA = { id: 'usr_iso_a', name: 'Alice', email: 'alice@readx.app' };
      const userB = { id: 'usr_iso_b', name: 'Bob', email: 'bob@readx.app' };

      storageService.recordTopicPractice('aptitude', 9, 10, 'Quantitative & Logical Aptitude', [], userA.id);
      storageService.recordWeeklyTestResult('week-01', 15, 15, 700, [], userA.id, Date.now());

      localStorage.setItem('readx-session', JSON.stringify(userA));
      const htmlA = renderPracticeAt('/practice');
      assert.ok(htmlA.includes('Best 90% ✓'), 'User A sees own topic quiz score badge');
      assert.ok(htmlA.includes('data-week-id="week-01" data-week-state="completed"'), 'User A sees own Week 01 completion');

      localStorage.setItem('readx-session', JSON.stringify(userB));
      const htmlB = renderPracticeAt('/practice');
      assert.ok(!htmlB.includes('Best 90% ✓'), 'User B must not see User A quiz progress');
      assert.ok(htmlB.includes('data-week-id="week-01" data-week-state="available"'), 'User B starts cleanly at Week 01 available');

      recordPass('Strict user isolation verified across PracticePage Hub & Weekly Roadmap');
    } catch (err) {
      recordFail('User data isolation', err);
    }
  } finally {
    if (viteServer) {
      await viteServer.close();
    }
  }

  console.log(`\nPhase 4B Practice UI Results: ${passed} passed, ${failed} failed.`);
  process.exit(failed > 0 ? 1 : 0);
}

runTests().catch((err) => {
  console.error('Unhandled Phase 4B test error:', err);
  process.exit(1);
});
