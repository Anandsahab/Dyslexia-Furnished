// src/utils/practiceEngine.js
// Pure, framework-agnostic state and evaluation helpers for ReadX Practice Hub & Weekly Evaluations.

import { DEFAULT_WEEKLY_DURATION_MINUTES } from '../data/weeklyTestsData.js';

/**
 * Extract unique ordered quiz categories for filter chips.
 * @param {Array<object>} quizzes
 * @returns {Array<string>}
 */
export function getQuizCategories(quizzes) {
  if (!Array.isArray(quizzes)) return ['All'];
  const unique = Array.from(
    new Set(quizzes.map((q) => q?.category).filter((cat) => typeof cat === 'string' && cat.trim()))
  );
  return ['All', ...unique];
}

/**
 * Filter topic quizzes by search query and category filter.
 * @param {Array<object>} quizzes
 * @param {string} searchQuery
 * @param {string} categoryFilter
 * @returns {Array<object>}
 */
export function filterQuizzesList(quizzes, searchQuery = '', categoryFilter = 'All') {
  if (!Array.isArray(quizzes)) return [];
  const q = String(searchQuery || '').trim().toLowerCase();
  const cat = String(categoryFilter || 'All').trim();

  return quizzes.filter((item) => {
    if (!item) return false;
    if (cat !== 'All' && item.category !== cat) return false;
    if (!q) return true;
    const haystack = `${item.title || ''} ${item.category || ''} ${item.desc || ''}`.toLowerCase();
    return haystack.includes(q);
  });
}

/**
 * Initialize a 20-minute (or custom durationMinutes) countdown timer state.
 * @param {number} [durationMinutes=20]
 */
export function createWeeklyTimerState(durationMinutes = DEFAULT_WEEKLY_DURATION_MINUTES) {
  const safeMins = Number(durationMinutes) > 0 ? Number(durationMinutes) : DEFAULT_WEEKLY_DURATION_MINUTES;
  const totalSeconds = Math.round(safeMins * 60);
  return {
    totalSeconds,
    remainingSeconds: totalSeconds,
    isWarning: false,
    isCritical: false,
    expired: false
  };
}

/**
 * Advance weekly countdown timer by 1 second cleanly and detect expiry.
 * @param {number} currentRemainingSeconds
 */
export function tickWeeklyTimer(currentRemainingSeconds) {
  const next = Math.max(0, Math.floor(Number(currentRemainingSeconds) || 0) - 1);
  return {
    remainingSeconds: next,
    isWarning: next > 0 && next <= 300,
    isCritical: next > 0 && next <= 60,
    expired: next <= 0
  };
}

/**
 * Compute elapsed seconds for a weekly test submission.
 * @param {number} totalSeconds
 * @param {number} remainingSeconds
 * @returns {number}
 */
export function computeElapsedWeeklySeconds(totalSeconds, remainingSeconds) {
  const safeTotal = Math.max(1, Math.floor(Number(totalSeconds) || 1200));
  const safeRem = Math.max(0, Math.floor(Number(remainingSeconds) || 0));
  return Math.max(1, safeTotal - safeRem);
}

/**
 * Filter reviewed answer breakdown items ('all' | 'correct' | 'incorrect').
 * @param {Array<object>} items
 * @param {string} [filter='all']
 * @returns {Array<object>}
 */
export function filterReviewItems(items, filter = 'all') {
  if (!Array.isArray(items)) return [];
  if (filter === 'correct') return items.filter((item) => Boolean(item?.isCorrect));
  if (filter === 'incorrect') return items.filter((item) => !item?.isCorrect);
  return items;
}

/**
 * Synchronous single-flight submission guard to guarantee timer expiry
 * and user clicks can never trigger duplicate recordings.
 */
export function createSingleFlightGuard() {
  let submitted = false;
  return {
    tryAcquire() {
      if (submitted) return false;
      submitted = true;
      return true;
    },
    isSubmitted() {
      return submitted;
    },
    reset() {
      submitted = false;
    }
  };
}
