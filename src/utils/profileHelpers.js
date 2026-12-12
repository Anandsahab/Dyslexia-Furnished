// src/utils/profileHelpers.js
// Pure analytics, formatting, mastery, and streak/chart derivation helpers for ReadX Profile Dashboard.

import { TOPICS_LIST, getTopicById } from '../data/topicsData.js';
import { getAllQuizzes, resolveQuizIdForTopic } from '../data/quizzesData.js';
import { toLocalCalendarDate } from '../services/storageService.js';

/**
 * Format word counts compactly (matching legacy profile.js: >= 1000 -> "1.2k").
 */
export function formatCompactWords(words) {
  const num = Number(words) || 0;
  if (num >= 1000) {
    return `${(num / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  }
  return String(num);
}

/**
 * Format duration in minutes into "Xh Ym" or "Ym".
 */
export function formatMinutesDuration(minutes) {
  const safe = Math.max(0, Math.round(Number(minutes) || 0));
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  return hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;
}

/**
 * Format timestamp into relative human string matching legacy profile.js.
 */
export function formatRelativeTime(timestamp, nowMs = Date.now()) {
  if (!timestamp) return 'recently';
  const timeMs = typeof timestamp === 'number' ? timestamp : new Date(timestamp).getTime();
  if (Number.isNaN(timeMs)) return 'recently';

  const diffSec = Math.max(0, Math.floor((nowMs - timeMs) / 1000));
  if (diffSec < 60) return 'just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} min ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} hr ago`;
  if (diffSec < 172800) return 'yesterday';

  return new Date(timeMs).toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
}

/**
 * Build 7-day or 30-day reading activity bar series using local calendar dates.
 */
export function buildReadingActivitySeries(readingHistory = {}, rangeDays = 7, referenceDate = new Date()) {
  const history = readingHistory && typeof readingHistory === 'object' ? readingHistory : {};
  const count = rangeDays === 30 ? 30 : 7;
  const days = [];

  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate() - i, 12, 0, 0);
    const iso = toLocalCalendarDate(d);
    const minutes = Number(history[iso]) || 0;
    const label = count === 7
      ? d.toLocaleDateString('en-US', { weekday: 'short' })
      : `${d.getDate()}/${d.getMonth() + 1}`;
    days.push({ iso, label, minutes });
  }

  const totalMinutes = days.reduce((sum, item) => sum + item.minutes, 0);
  const peakMinutes = Math.max(...days.map((item) => item.minutes), 1);

  return {
    rangeDays: count,
    totalMinutes,
    peakMinutes,
    days: days.map((item) => ({
      ...item,
      heightPercent: item.minutes > 0 ? Math.max(8, Math.round((item.minutes / peakMinutes) * 100)) : 4
    }))
  };
}

/**
 * Build Monday..Sunday week strip for Live Login Streak widget.
 */
export function buildWeekLoginDots(loginDates = [], referenceDate = new Date()) {
  const activeDates = Array.isArray(loginDates) ? loginDates : [];
  const currentDayOfWeek = (referenceDate.getDay() + 6) % 7; // Mon=0 .. Sun=6
  const monday = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate() - currentDayOfWeek,
    12, 0, 0
  );

  const dayLabels = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  const dayNames = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

  const dots = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i, 12, 0, 0);
    const iso = toLocalCalendarDate(d);
    const hasLoggedIn = activeDates.includes(iso);
    const isToday = i === currentDayOfWeek;
    dots.push({
      iso,
      shortLabel: dayLabels[i],
      dayName: dayNames[i],
      hasLoggedIn,
      isToday,
      ariaLabel: `${dayNames[i]}, ${iso}: ${hasLoggedIn ? 'Logged in' : 'No login'}${isToday ? ' (Today)' : ''}`
    });
  }

  return dots;
}

/**
 * Derive category mastery progress bars (preserving legacy js/profile.js calculation rules).
 * Handles both topic IDs (from reading completion >= 90%) and quiz titles (from quiz >= 80%).
 */
export function computeCategoryProgress(stats, uploads = []) {
  const completedList = Array.isArray(stats?.topicsCompleted) ? stats.topicsCompleted : [];
  const allQuizzes = getAllQuizzes();

  const dsaTotal = TOPICS_LIST.filter((t) => !t.category?.includes('AI') && !t.category?.includes('Machine')).length || 10;
  const aiTotal = TOPICS_LIST.filter((t) => t.category?.includes('AI') || t.category?.includes('Machine')).length || 8;
  const uploadTotal = Math.max(1, Array.isArray(uploads) ? uploads.length : 0);

  const dsaDone = new Set();
  const aiDone = new Set();
  const uploadDone = new Set();

  completedList.forEach((entry) => {
    const str = String(entry || '').trim();
    if (!str) return;

    const topic = getTopicById(str);
    if (topic) {
      if (topic.category?.includes('AI') || topic.category?.includes('Machine')) {
        aiDone.add(topic.id);
      } else {
        dsaDone.add(topic.id);
      }
      return;
    }

    if (str.startsWith('upload-')) {
      uploadDone.add(str);
      return;
    }

    // Also count completed quiz titles into matching domain without losing quiz completions
    const quizMatch = allQuizzes.find((q) => q.title.toLowerCase() === str.toLowerCase() || q.id === str);
    if (quizMatch) {
      if (['AI/ML', 'Deep Learning'].includes(quizMatch.category) || quizMatch.id === 'ai-ml-core' || quizMatch.id === 'machine-learning') {
        aiDone.add(`quiz:${quizMatch.id}`);
      } else {
        dsaDone.add(`quiz:${quizMatch.id}`);
      }
    }
  });

  const buildRow = (id, name, doneCount, totalCount) => ({
    id,
    name,
    done: doneCount,
    total: totalCount,
    percentage: Math.min(100, Math.round((doneCount / Math.max(1, totalCount)) * 100))
  });

  return [
    buildRow('dsa', 'Data Structures & Algorithms', dsaDone.size, dsaTotal),
    buildRow('aiml', 'AI & Machine Learning', aiDone.size, aiTotal),
    buildRow('uploads', 'My Content', uploadDone.size, uploadTotal)
  ];
}

/**
 * Derive per-quiz & per-topic mastery items from attempts, topicsCompleted, and reading progress.
 */
export function buildTopicMasterySummary(stats, quizAttempts = [], readingProgressMap = {}) {
  const allQuizzes = getAllQuizzes();
  const completedSet = new Set(Array.isArray(stats?.topicsCompleted) ? stats.topicsCompleted : []);
  const practicedSet = new Set(Array.isArray(stats?.topicsPracticed) ? stats.topicsPracticed : []);

  const quizMastery = allQuizzes.map((quiz) => {
    const matching = quizAttempts.filter((a) => a.quizId === quiz.id || a.topicId === quiz.id);
    const attemptsCount = matching.length;
    const bestScore = attemptsCount > 0
      ? Math.max(...matching.map((a) => Number(a.percentage) || 0))
      : 0;
    const latest = attemptsCount > 0 ? matching[matching.length - 1] : null;
    const mastered = bestScore >= 80 || completedSet.has(quiz.title) || completedSet.has(quiz.id);
    const status = mastered ? 'mastered' : (attemptsCount > 0 || practicedSet.has(quiz.title) ? 'in_progress' : 'not_started');

    return {
      id: quiz.id,
      title: quiz.title,
      category: quiz.category,
      attemptsCount,
      bestScore,
      latestScore: latest ? (Number(latest.percentage) || 0) : 0,
      mastered,
      status
    };
  });

  const topicReadingMastery = TOPICS_LIST.map((topic) => {
    const pct = Number(readingProgressMap[topic.id]) || 0;
    const mappedQuizId = resolveQuizIdForTopic(topic.id);
    const relatedQuizAttempts = mappedQuizId
      ? quizAttempts.filter((a) => a.quizId === mappedQuizId || a.topicId === topic.id)
      : [];
    const quizBest = relatedQuizAttempts.length > 0
      ? Math.max(...relatedQuizAttempts.map((a) => Number(a.percentage) || 0))
      : 0;
    const completed = pct >= 90 || completedSet.has(topic.id) || completedSet.has(topic.title) || quizBest >= 80;
    return {
      id: topic.id,
      title: topic.title,
      category: topic.category,
      readingProgress: pct,
      quizBest,
      completed
    };
  });

  return {
    quizMastery,
    topicReadingMastery,
    masteredQuizCount: quizMastery.filter((q) => q.mastered).length,
    completedTopicsCount: topicReadingMastery.filter((t) => t.completed).length
  };
}

/**
 * Resolve SPA reader path for a continue-reading docId (handles both uploads and curated topics/articles).
 */
export function getContinueReadingPath(docId) {
  if (!docId) return '/library';
  if (String(docId).startsWith('upload-')) {
    return `/reader?docId=${encodeURIComponent(docId)}`;
  }
  return `/reader?articleId=${encodeURIComponent(docId)}`;
}

/**
 * Normalize streak + coin display fields cleanly from stats object.
 */
export function extractStreakAndCoins(stats, todayStr = toLocalCalendarDate(new Date())) {
  const streak = stats?.streak || {};
  const coinsObj = stats?.coins || {};

  const currentStreak = typeof streak.current === 'number'
    ? streak.current
    : (typeof streak.currentStreak === 'number' ? streak.currentStreak : 0);
  const longestStreak = typeof streak.longest === 'number'
    ? streak.longest
    : (typeof streak.longestStreak === 'number' ? streak.longestStreak : 0);
  const coinsBalance = typeof coinsObj.balance === 'number'
    ? coinsObj.balance
    : (typeof coinsObj.coinsBalance === 'number'
      ? coinsObj.coinsBalance
      : (typeof streak.coins === 'number'
        ? streak.coins
        : (typeof streak.coinsBalance === 'number' ? streak.coinsBalance : 0)));

  const lastCoinDate = coinsObj.lastCoinDate
    || coinsObj.lastCoinAwardDate
    || streak.lastCoinDate
    || streak.lastCoinAwardDate
    || null;

  const loginDates = Array.isArray(streak.loginDates)
    ? streak.loginDates
    : (Array.isArray(streak.historyDates) ? streak.historyDates : []);

  return {
    currentStreak,
    longestStreak,
    coinsBalance,
    lastCoinDate,
    earnedToday: lastCoinDate === todayStr,
    loginDates
  };
}
