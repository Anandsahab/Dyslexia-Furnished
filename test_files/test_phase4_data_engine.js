// test_files/test_phase4_data_engine.js
// Automated verification suite for ReadX Phase 4A: React Data Engine
// Tests 12 quizzes, 8x15=120 weekly tests, progression/7-day cooldown, streak & daily coins,
// MongoDB sync/offline fallback, user/guest isolation, circular dependency safety, and ReaderPage fixes.

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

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

const dispatchedEvents = [];

global.localStorage = new StorageMock();
global.sessionStorage = new StorageMock();
global.CustomEvent = class CustomEvent {
  constructor(type, init = {}) {
    this.type = type;
    this.detail = init.detail;
  }
};
global.window = {
  location: { pathname: '/', search: '', href: '', hostname: 'localhost', port: '5173' },
  dispatchEvent(evt) {
    dispatchedEvents.push(evt);
    return true;
  }
};

function loadLegacyReadXData() {
  const code = fs.readFileSync(path.join(ROOT_DIR, 'js', 'data.js'), 'utf8');
  const ctx = {
    window: {},
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    sessionStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    document: { addEventListener: () => {} },
    console
  };
  vm.createContext(ctx);
  vm.runInContext(code, ctx);
  const raw = ctx.window.ReadXData || vm.runInContext('ReadXData', ctx);
  return JSON.parse(JSON.stringify({ quizzes: raw.quizzes, weeklyTests: raw.weeklyTests }));
}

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

  const originalFetch = global.fetch;

  let viteServer = null;
  try {
    // 1. Static checks & Circular Dependency Guard
    try {
      const requiredFiles = [
        'src/data/quizzesData.js',
        'src/data/weeklyTestsData.js',
        'src/services/sessionStorageHelper.js',
        'src/services/storageService.js',
        'src/services/streakService.js'
      ];
      for (const rel of requiredFiles) {
        assert.ok(fs.existsSync(path.join(ROOT_DIR, rel)), `Missing file: ${rel}`);
      }

      const helperSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/services/sessionStorageHelper.js'), 'utf8');
      assert.ok(!/^\s*import\b[^;]*\bauthService\b/m.test(helperSrc), 'sessionStorageHelper must not import authService');
      assert.ok(!/^\s*import\b[^;]*\bstorageService\b/m.test(helperSrc), 'sessionStorageHelper must not import storageService');
      assert.ok(!/^\s*import\b[^;]*\bstreakService\b/m.test(helperSrc), 'sessionStorageHelper must not import streakService');

      const storageSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/services/storageService.js'), 'utf8');
      assert.ok(!/^\s*import\b[^;]*\bauthService\b/m.test(storageSrc), 'storageService must not import authService');
      assert.ok(!/^\s*import\b[^;]*\bstreakService\b/m.test(storageSrc), 'storageService must not import streakService');

      recordPass('Dependency DAG and circular import prevention verified statically');
    } catch (err) {
      recordFail('Static circular dependency guard', err);
    }

    // Boot Vite SSR module loader cleanly without binding network ports
    const { createServer } = await import('vite');
    viteServer = await createServer({
      root: ROOT_DIR,
      configFile: path.join(ROOT_DIR, 'vite.config.mjs'),
      server: { middlewareMode: true }
    });

    // Load in multiple orders to prove zero TDZ/circular runtime errors
    const authMod = await viteServer.ssrLoadModule('/src/services/authService.js');
    const streakMod = await viteServer.ssrLoadModule('/src/services/streakService.js');
    const storageMod = await viteServer.ssrLoadModule('/src/services/storageService.js');
    const helperMod = await viteServer.ssrLoadModule('/src/services/sessionStorageHelper.js');
    const quizzesMod = await viteServer.ssrLoadModule('/src/data/quizzesData.js');
    const weeklyMod = await viteServer.ssrLoadModule('/src/data/weeklyTestsData.js');

    assert.ok(authMod.authService && streakMod.streakService && storageMod.storageService && helperMod.getStoredSessionUser);
    recordPass('ESM module graph loads cleanly across authService, streakService, storageService, and data modules');

    const legacy = loadLegacyReadXData();

    // 2. Quizzes Dataset Verbatim Parity & Topic Mapping
    try {
      const quizKeys = Object.keys(quizzesMod.QUIZZES);
      assert.strictEqual(quizKeys.length, 12, 'Expected exactly 12 quizzes');
      assert.strictEqual(quizzesMod.getAllQuizzes().length, 12, 'getAllQuizzes() should return 12 items');
      assert.deepStrictEqual(quizzesMod.QUIZZES, legacy.quizzes, 'QUIZZES must match legacy js/data.js verbatim');

      assert.strictEqual(quizzesMod.resolveQuizIdForTopic('binary-search'), 'dsa-basics');
      assert.strictEqual(quizzesMod.resolveQuizIdForTopic('arrays'), 'dsa-basics');
      assert.strictEqual(quizzesMod.resolveQuizIdForTopic('linear-regression'), 'ai-ml-core');
      assert.strictEqual(quizzesMod.resolveQuizIdForTopic('clustering'), 'ai-ml-core');
      assert.strictEqual(quizzesMod.resolveQuizIdForTopic('dbms'), 'dbms');
      assert.strictEqual(quizzesMod.resolveQuizIdForTopic('unknown-topic-xyz'), null);

      assert.ok(quizzesMod.getQuizById('aptitude')?.questions.length >= 1, 'getQuizById(aptitude) should work');
      assert.strictEqual(quizzesMod.getQuizById('non-existent'), null);

      recordPass('All 12 legacy quizzes and TOPIC_QUIZ_MAP migrated verbatim with resolver helpers');
    } catch (err) {
      recordFail('Quizzes dataset & mapping parity', err);
    }

    // 3. Weekly Tests Verbatim Parity (8 weeks x 15 questions = 120 questions)
    try {
      assert.strictEqual(weeklyMod.WEEKLY_COOLDOWN_MS, 604800000, 'WEEKLY_COOLDOWN_MS must be 604800000 ms');
      assert.strictEqual(weeklyMod.WEEKLY_SEQUENCE.length, 8, 'Must have 8 sequential weekly tests');

      const allWeekly = weeklyMod.getAllWeeklyTests();
      assert.strictEqual(allWeekly.length, 8);
      const totalWeeklyQuestions = allWeekly.reduce((sum, w) => sum + w.questions.length, 0);
      assert.strictEqual(totalWeeklyQuestions, 120, 'Expected 8 x 15 = 120 weekly questions');
      for (const weekTest of allWeekly) {
        assert.strictEqual(weekTest.questions.length, 15, `${weekTest.id} must have 15 questions`);
        assert.strictEqual(weekTest.durationMinutes, 20, `${weekTest.id} must default to 20 minutes`);
      }

      assert.deepStrictEqual(weeklyMod.WEEKLY_TESTS, legacy.weeklyTests, 'WEEKLY_TESTS must match legacy js/data.js verbatim');
      assert.strictEqual(weeklyMod.formatWeeklyTimer(1200), '20:00');
      assert.strictEqual(weeklyMod.formatWeeklyTimer(65), '01:05');
      assert.strictEqual(weeklyMod.getWeeklyTest('week-01')?.weekNumber, 1);
      assert.strictEqual(weeklyMod.getWeeklyTest('week-99'), null);

      recordPass('All 8 weekly tests (120 questions total), 20m timer formatting, and 604800000ms cooldown verified');
    } catch (err) {
      recordFail('Weekly tests dataset parity', err);
    }

    const { storageService } = storageMod;
    const { streakService } = streakMod;
    const { authService } = authMod;

    // 4. Topic Quiz Scoring, Retries, Attempt History & Cumulative Accuracy
    try {
      localStorage.clear();
      sessionStorage.clear();
      const uid = 'usr_quiz_1';
      const dsaQuiz = quizzesMod.getQuizById('dsa-basics');
      const totalQ = dsaQuiz.questions.length;

      // Build partial-score answer set: first 2 correct, rest wrong
      const getCorrectAns = (q) => (typeof q.answer === 'number' ? q.answer : q.correctAnswer);
      const lowAnswers = dsaQuiz.questions.map((q, idx) => {
        const ans = getCorrectAns(q);
        return idx < 2 ? ans : (ans + 1) % q.options.length;
      });
      const evalLow = storageService.evaluateTopicQuizAttempt('binary-search', lowAnswers);
      assert.strictEqual(evalLow.quizId, 'dsa-basics');
      assert.strictEqual(evalLow.score, 2);
      assert.strictEqual(evalLow.total, totalQ);
      assert.strictEqual(evalLow.passed, false);

      storageService.recordTopicPractice('binary-search', evalLow.score, evalLow.total, dsaQuiz.title, lowAnswers, uid);
      let stats = storageService.getLearningStats(uid);
      assert.strictEqual(stats.questionsAttempted, totalQ);
      assert.strictEqual(stats.questionsCorrect, 2);
      assert.strictEqual(stats.questionsIncorrect, totalQ - 2);
      assert.strictEqual(stats.practiceAccuracy, Math.round((2 / totalQ) * 100));
      assert.ok(stats.topicsPracticed.includes(dsaQuiz.title));
      assert.ok(!stats.topicsCompleted.includes(dsaQuiz.title), 'Low score should not mark topic completed');

      // Retry with 100% score
      const perfectAnswers = dsaQuiz.questions.map((q) => getCorrectAns(q));
      const evalHigh = storageService.evaluateTopicQuizAttempt('dsa-basics', perfectAnswers);
      assert.strictEqual(evalHigh.score, totalQ);
      assert.strictEqual(evalHigh.percentage, 100);
      assert.strictEqual(evalHigh.passed, true);

      storageService.recordTopicPractice('dsa-basics', evalHigh.score, evalHigh.total, dsaQuiz.title, perfectAnswers, uid);
      stats = storageService.getLearningStats(uid);
      assert.strictEqual(stats.questionsAttempted, totalQ * 2);
      assert.strictEqual(stats.questionsCorrect, 2 + totalQ);
      assert.strictEqual(stats.practiceAccuracy, Math.round(((2 + totalQ) / (totalQ * 2)) * 100));
      assert.ok(stats.topicsCompleted.includes(dsaQuiz.title), 'Retry pass >= 80% should mark topic completed');

      const attempts = storageService.getTopicQuizAttempts(uid, 'dsa-basics');
      assert.strictEqual(attempts.length, 2, 'Should retain full quiz attempt history across retries');
      assert.strictEqual(attempts[0].passed, false);
      assert.strictEqual(attempts[1].passed, true);

      recordPass('Topic quiz scoring, attempt history, retry flow, and cumulative accuracy verified');
    } catch (err) {
      recordFail('Topic quiz scoring & retries', err);
    }

    // 5. Sequential Weekly Progression & Exact 7-Day Cooldown Boundaries
    try {
      localStorage.clear();
      const uid = 'usr_weekly_1';
      const t0 = 1770000000000;

      let prog = storageService.getWeeklyProgression(uid, t0);
      assert.strictEqual(prog.completedCount, 0);
      assert.strictEqual(prog.currentWeekId, 'week-01');
      assert.strictEqual(prog.isLocked, false);
      assert.strictEqual(storageService.canStartWeeklyTest('week-01', uid, t0).allowed, true);
      assert.strictEqual(storageService.canStartWeeklyTest('week-02', uid, t0).allowed, false);

      // Evaluate week-01 attempt (12/15 correct = 80%)
      const w1 = weeklyMod.getWeeklyTest('week-01');
      const w1Answers = w1.questions.map((q, idx) => (idx < 12 ? q.answer : null));
      const w1Eval = storageService.evaluateWeeklyTestAttempt('week-01', w1Answers);
      assert.strictEqual(w1Eval.score, 12);
      assert.strictEqual(w1Eval.correctCount, 12);
      assert.strictEqual(w1Eval.incorrectCount, 3);
      assert.strictEqual(w1Eval.unansweredCount, 3);
      assert.strictEqual(w1Eval.percentage, 80);

      const recorded = storageService.recordWeeklyTestResult('week-01', 12, 15, 725, w1Answers, uid, t0);
      assert.strictEqual(recorded.timeFormatted, '12:05');
      assert.strictEqual(recorded.percentage, 80);

      // Immediately after completion: week-01 blocked as completed, week-02 locked, week-03 out-of-order
      assert.strictEqual(storageService.canStartWeeklyTest('week-01', uid, t0).isCompleted, true);
      assert.strictEqual(storageService.canStartWeeklyTest('week-03', uid, t0).allowed, false);

      // Boundary 1: 604800000 - 1 ms -> MUST stay locked
      const justBeforeUnlock = t0 + weeklyMod.WEEKLY_COOLDOWN_MS - 1;
      const beforeCheck = storageService.canStartWeeklyTest('week-02', uid, justBeforeUnlock);
      assert.strictEqual(beforeCheck.allowed, false, 'week-02 must stay locked at 7d - 1ms');
      assert.strictEqual(beforeCheck.isLocked, true);
      assert.strictEqual(beforeCheck.remainingCooldownMs, 1);

      // Boundary 2: exact 604800000 ms -> MUST unlock
      const exactUnlock = t0 + weeklyMod.WEEKLY_COOLDOWN_MS;
      const afterCheck = storageService.canStartWeeklyTest('week-02', uid, exactUnlock);
      assert.strictEqual(afterCheck.allowed, true, 'week-02 must unlock at exact 604800000ms');

      // Complete remaining weeks sequentially and verify allCompleted state
      let cursor = exactUnlock;
      for (let i = 1; i < weeklyMod.WEEKLY_SEQUENCE.length; i++) {
        const wid = weeklyMod.WEEKLY_SEQUENCE[i];
        storageService.recordWeeklyTestResult(wid, 15, 15, 600, [], uid, cursor);
        cursor += weeklyMod.WEEKLY_COOLDOWN_MS;
      }
      prog = storageService.getWeeklyProgression(uid, cursor);
      assert.strictEqual(prog.completedCount, 8);
      assert.strictEqual(prog.allCompleted, true);
      assert.strictEqual(prog.isLocked, false);
      const wStats = storageService.getWeeklyTestStats(uid, cursor);
      assert.strictEqual(wStats.completedCount, 8);
      assert.strictEqual(wStats.bestScore, 100);
      assert.strictEqual(wStats.averageScore, 98); // (80 + 7*100) / 8 = 97.5 -> 98

      recordPass('Sequential 8-week progression and exact 604800000ms cooldown boundaries verified');
    } catch (err) {
      recordFail('Sequential weekly progression & cooldown', err);
    }

    // 6. Login Streak, Same-Day Idempotency, Missed Day Reset & Daily Coins
    try {
      localStorage.clear();
      const uid = 'usr_streak_1';

      // Day 1: First login
      let res = storageService.recordUserLoginLocal(uid, '2026-04-01');
      assert.strictEqual(res.streak.current, 1);
      assert.strictEqual(res.streak.longest, 1);
      assert.strictEqual(res.coins.balance, 1);
      assert.strictEqual(res.todayRewardEarned, true);

      // Day 1 repeat login: Idempotent (no extra streak, no extra coin)
      res = storageService.recordUserLoginLocal(uid, '2026-04-01');
      assert.strictEqual(res.streak.current, 1);
      assert.strictEqual(res.streak.longest, 1);
      assert.strictEqual(res.coins.balance, 1);
      assert.strictEqual(res.todayRewardEarned, false);

      // Day 2 & Day 3 consecutive logins
      storageService.recordUserLoginLocal(uid, '2026-04-02');
      res = storageService.recordUserLoginLocal(uid, '2026-04-03');
      assert.strictEqual(res.streak.current, 3);
      assert.strictEqual(res.streak.longest, 3);
      assert.strictEqual(res.coins.balance, 3);
      assert.strictEqual(storageService.getCoinBalance(uid), 3);

      // Missed 2026-04-04 -> log in 2026-04-05 -> active resets to 1, longest preserved at 3, coins cumulative 4
      res = storageService.recordUserLoginLocal(uid, '2026-04-05');
      assert.strictEqual(res.streak.current, 1);
      assert.strictEqual(res.streak.longest, 3);
      assert.strictEqual(res.coins.balance, 4);
      assert.strictEqual(storageService.isTodayCoinEarned(uid, '2026-04-05'), true);

      recordPass('First login, same-day idempotency, consecutive increments, missed-day reset, and daily coin rewards verified');
    } catch (err) {
      recordFail('Login streak & daily coin engine', err);
    }

    // 7. Offline Fallback, MongoDB Sync, CustomEvent & authService Integration
    try {
      localStorage.clear();
      dispatchedEvents.length = 0;
      const uid = 'usr_sync_1';

      // 7a. Offline / network error fallback
      global.fetch = async () => {
        throw new Error('ECONNREFUSED offline simulation');
      };
      const offlineRes = await streakService.recordLogin(uid, '2026-04-10');
      assert.strictEqual(offlineRes.success, true);
      assert.strictEqual(offlineRes.offline, true);
      assert.strictEqual(storageService.getStreak(uid).current, 1);
      assert.strictEqual(storageService.getCoinBalance(uid), 1);

      // 7b. Remote MongoDB sync passes local date & reconciles + dispatches event
      let postedBody = null;
      global.fetch = async (url, opts = {}) => {
        if (opts.method === 'POST') {
          postedBody = JSON.parse(opts.body);
          const payload = {
            success: true,
            streak: {
              userId: uid,
              current: 9,
              longest: 12,
              lastLoginDate: '2026-04-10',
              loginDates: ['2026-04-10'],
              coins: 25,
              lastCoinDate: '2026-04-10',
              todayRewardEarned: true
            },
            coins: { balance: 25, lastCoinDate: '2026-04-10', awardedToday: true }
          };
          return {
            ok: true,
            status: 200,
            headers: { get: () => 'application/json' },
            async text() {
              return JSON.stringify(payload);
            },
            async json() {
              return payload;
            }
          };
        }
        const payload = {
          success: true,
          streak: {
            userId: uid,
            current: 10,
            longest: 12,
            lastLoginDate: '2026-04-11',
            loginDates: ['2026-04-10', '2026-04-11'],
            coins: 26,
            lastCoinDate: '2026-04-11',
            todayRewardEarned: true
          }
        };
        return {
          ok: true,
          status: 200,
          headers: { get: () => 'application/json' },
          async text() {
            return JSON.stringify(payload);
          },
          async json() {
            return payload;
          }
        };
      };

      const onlineRes = await streakService.recordLogin(uid, '2026-04-10');
      assert.strictEqual(postedBody.userId, uid);
      assert.strictEqual(postedBody.loginDate, '2026-04-10');
      assert.strictEqual(onlineRes.streak.current, 9);
      assert.strictEqual(storageService.getStreak(uid).longest, 12);
      assert.strictEqual(storageService.getCoinBalance(uid), 25);
      assert.ok(dispatchedEvents.some((e) => e.type === 'readx:streak-updated'), 'readx:streak-updated event must fire');

      let callbackStats = null;
      await streakService.syncStreakFromBackend(uid, (st) => {
        callbackStats = st;
      });
      assert.strictEqual(callbackStats.streak.current, 10);
      assert.strictEqual(callbackStats.coins.balance, 26);

      // 7c. authService.signup & authService.login automatically trigger local-first streak recording
      global.fetch = async () => { throw new Error('Offline mode'); };
      const signupRes = authService.signup({
        name: 'Member Four',
        email: 'member4@readx.test',
        password: 'Password123!'
      });
      assert.strictEqual(signupRes.success, true);
      const signedId = signupRes.user.id;
      assert.strictEqual(storageService.getStreak(signedId).current, 1);
      assert.strictEqual(storageService.getCoinBalance(signedId), 1);

      recordPass('Offline fallback, MongoDB POST/GET reconciliation, CustomEvent dispatch, and authService integration verified');
    } catch (err) {
      recordFail('Offline fallback & MongoDB sync', err);
    } finally {
      global.fetch = originalFetch;
    }

    // 8. Separate Users & Guest Isolation + Feature Aliases + ReaderPage Fix
    try {
      localStorage.clear();
      sessionStorage.clear();

      // Default unauthenticated user falls back to usr_guest
      assert.strictEqual(storageService.getCurrentUserId(), 'usr_guest');
      storageService.recordTopicPractice('dsa-basics', 3, 5, 'DSA Basics');
      storageService.recordUserLoginLocal(null, '2026-04-01');

      // Explicit user usr_alpha and usr_beta stay isolated
      storageService.recordTopicPractice('dbms', 5, 5, 'DBMS', 'usr_alpha');
      storageService.recordWeeklyTestResult('week-01', 14, 15, 500, [], 'usr_beta', 1770000000000);

      assert.strictEqual(storageService.getLearningStats('usr_guest').questionsAttempted, 5);
      assert.strictEqual(storageService.getCoinBalance('usr_guest'), 1);

      assert.strictEqual(storageService.getLearningStats('usr_alpha').questionsAttempted, 5);
      assert.strictEqual(storageService.getCoinBalance('usr_alpha'), 0);
      assert.strictEqual(storageService.getWeeklyTestStats('usr_alpha').completedCount, 0);

      assert.strictEqual(storageService.getWeeklyTestStats('usr_beta').completedCount, 1);
      assert.strictEqual(storageService.getTopicQuizAttempts('usr_beta').length, 0);

      // Feature tracking aliases ('tts_used', 'notes_created', 'visualize')
      storageService.recordFeatureUse('tts_used', 'Binary Search', 'usr_alpha');
      storageService.recordFeatureUse('notes_created', 'Binary Search', 'usr_alpha');
      storageService.recordFeatureUse('visualize', 'Binary Search', 'usr_alpha');
      const alphaStats = storageService.getLearningStats('usr_alpha');
      assert.strictEqual(alphaStats.readAloudUsageCount, 1);
      assert.strictEqual(alphaStats.notesCreatedCount, 1);
      assert.strictEqual(alphaStats.visualLearningCount, 1);

      // ReaderPage.jsx markArticleRead argument order fix + Tanishka owner preservation
      const readerSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/pages/ReaderPage.jsx'), 'utf8');
      assert.ok(readerSrc.includes('// Owner: Tanishka'), 'ReaderPage must keep Owner: Tanishka comment');
      const fixedCalls = readerSrc.match(/storageService\.markArticleRead\(progressKey,\s*readMinutes,\s*userId\)/g) || [];
      assert.strictEqual(fixedCalls.length, 2, 'Both markArticleRead calls in ReaderPage must pass readMinutes before userId');
      assert.ok(!/markArticleRead\(progressKey,\s*userId\)/.test(readerSrc), 'Buggy markArticleRead(progressKey, userId) call must not remain');

      const progAfterRead = storageService.markArticleRead('binary-search', 7, 'usr_beta');
      assert.strictEqual(progAfterRead.totalReadTime, 7, 'markArticleRead must add numeric readTimeMin');

      recordPass('User/guest isolation, feature aliases, and ReaderPage markArticleRead fix verified');
    } catch (err) {
      recordFail('User isolation, feature aliases, and ReaderPage fix', err);
    }
  } finally {
    if (viteServer) {
      await viteServer.close();
    }
  }

  console.log(`\nPhase 4A Data Engine Results: ${passed} passed, ${failed} failed.`);
  process.exit(failed > 0 ? 1 : 0);
}

runTests().catch((err) => {
  console.error('Unhandled test runner error:', err);
  process.exit(1);
});
