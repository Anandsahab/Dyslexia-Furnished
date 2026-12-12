// src/services/storageService.js
// React-compatible user-scoped localStorage persistence service.
// 100% interoperable with legacy ReadXData (js/data.js), upload.js, and notes.js key formats.

import { getStoredSessionUser, getCurrentUserId as getSessionUserId } from './sessionStorageHelper.js';
import { TOPICS_LIST, getTopicById } from '../data/topicsData.js';
import { getArticleById } from '../data/articlesData.js';
import { QUIZZES, TOPIC_QUIZ_MAP, getQuizById, getAllQuizzes, resolveQuizIdForTopic } from '../data/quizzesData.js';
import { WEEKLY_TESTS, WEEKLY_SEQUENCE, WEEKLY_COOLDOWN_MS, getWeeklyTest, getAllWeeklyTests } from '../data/weeklyTestsData.js';

export const STORAGE_BASE_KEYS = {
  profile: 'profile',
  uploads: 'uploads',
  progress: 'progress',
  learningStats: 'learning-stats',
  readingProgress: 'reading-progress',
  topicVisits: 'topic-visits',
  weeklyTests: 'weekly-tests',
  weeklyProgression: 'weekly_progression',
  loginStreak: 'login-streak',
  dailyCoins: 'daily-coins'
};

const MAX_RECENT_ACTIVITY = 10;

function hasLocalStorage() {
  return typeof localStorage !== 'undefined' && localStorage !== null;
}

function hasSessionStorage() {
  return typeof sessionStorage !== 'undefined' && sessionStorage !== null;
}

function isQuotaError(err) {
  if (!err) return false;
  return (
    err.name === 'QuotaExceededError' ||
    err.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    err.code === 22 ||
    err.code === 1014 ||
    /quota/i.test(String(err.message || ''))
  );
}

function safeParseJson(raw, fallback) {
  if (raw === null || raw === undefined || raw === '') return fallback;
  try {
    const parsed = JSON.parse(raw);
    return parsed === null || parsed === undefined ? fallback : parsed;
  } catch (err) {
    console.warn('storageService: Invalid JSON encountered in storage, returning safe fallback.', err);
    return fallback;
  }
}

function safeReadItem(key, fallback) {
  if (!hasLocalStorage()) return fallback;
  try {
    const raw = localStorage.getItem(key);
    return safeParseJson(raw, fallback);
  } catch (err) {
    console.warn(`storageService: Unable to read key "${key}"`, err);
    return fallback;
  }
}

function safeWriteItem(key, value) {
  if (!hasLocalStorage()) {
    return { ok: false, quotaExceeded: false, error: 'localStorage is not available.' };
  }
  try {
    const serialized = typeof value === 'string' ? value : JSON.stringify(value);
    localStorage.setItem(key, serialized);
    return { ok: true, quotaExceeded: false };
  } catch (err) {
    const quota = isQuotaError(err);
    return {
      ok: false,
      quotaExceeded: quota,
      error: quota
        ? 'Browser storage quota exceeded. Existing documents were preserved.'
        : (err && err.message) || 'Failed to save data to localStorage.'
    };
  }
}

export function toLocalCalendarDate(d = new Date()) {
  if (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.trim())) {
    return d.trim();
  }
  let dateObj;
  if (d instanceof Date) {
    dateObj = d;
  } else if (typeof d === 'string' || typeof d === 'number') {
    dateObj = new Date(d);
  } else {
    dateObj = new Date();
  }
  if (Number.isNaN(dateObj.getTime())) {
    dateObj = new Date();
  }
  const year = dateObj.getFullYear();
  const month = String(dateObj.getMonth() + 1).padStart(2, '0');
  const day = String(dateObj.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getDaysDifference(dateStr1, dateStr2) {
  if (!dateStr1 || !dateStr2) return null;
  const s1 = String(dateStr1).split('T')[0].trim();
  const s2 = String(dateStr2).split('T')[0].trim();
  const p1 = s1.split('-').map(Number);
  const p2 = s2.split('-').map(Number);
  if (p1.length !== 3 || p2.length !== 3) return null;
  if (p1.some(Number.isNaN) || p2.some(Number.isNaN)) return null;
  const utc1 = Date.UTC(p1[0], p1[1] - 1, p1[2]);
  const utc2 = Date.UTC(p2[0], p2[1] - 1, p2[2]);
  return Math.round((utc2 - utc1) / (24 * 60 * 60 * 1000));
}

export function formatRemainingCooldown(ms) {
  if (!ms || ms <= 0) return '0s';
  const totalSecs = Math.floor(ms / 1000);
  const days = Math.floor(totalSecs / 86400);
  const hours = Math.floor((totalSecs % 86400) / 3600);
  const mins = Math.floor((totalSecs % 3600) / 60);
  const secs = totalSecs % 60;

  const parts = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0 || days > 0) parts.push(`${hours}h`);
  if (mins > 0 || hours > 0 || days > 0) parts.push(`${mins}m`);
  parts.push(`${secs}s`);

  return parts.join(' ');
}

export function calculateStreakOnLogin(existingStreak, todayDateStr) {
  const current = (existingStreak && (typeof existingStreak.current === 'number'
    ? existingStreak.current
    : (typeof existingStreak.currentStreak === 'number' ? existingStreak.currentStreak : 0))) || 0;
  const longest = (existingStreak && (typeof existingStreak.longest === 'number'
    ? existingStreak.longest
    : (typeof existingStreak.longestStreak === 'number' ? existingStreak.longestStreak : 0))) || 0;
  const lastLogin = (existingStreak && existingStreak.lastLoginDate) || null;
  const dates = Array.isArray(existingStreak && (existingStreak.loginDates || existingStreak.historyDates))
    ? [...(existingStreak.loginDates || existingStreak.historyDates)]
    : [];

  const existingCoins = (existingStreak && (typeof existingStreak.coins === 'number'
    ? existingStreak.coins
    : (typeof existingStreak.coinsBalance === 'number' ? existingStreak.coinsBalance : 0))) || 0;
  const lastCoinDate = (existingStreak && (existingStreak.lastCoinDate || existingStreak.lastCoinAwardDate)) || null;

  let newCoins = existingCoins;
  let coinAwardedToday = false;
  let newLastCoinDate = lastCoinDate;

  if (lastCoinDate !== todayDateStr) {
    newCoins = existingCoins + 1;
    newLastCoinDate = todayDateStr;
    coinAwardedToday = true;
  }

  const buildResult = (curr, long, lastLog, updatedDates) => ({
    current: curr,
    currentStreak: curr,
    longest: long,
    longestStreak: long,
    lastLoginDate: lastLog,
    loginDates: updatedDates,
    historyDates: updatedDates,
    coins: newCoins,
    coinsBalance: newCoins,
    lastCoinDate: newLastCoinDate,
    lastCoinAwardDate: newLastCoinDate,
    coinAwardedToday
  });

  if (!lastLogin || dates.length === 0 || current === 0) {
    const updatedDates = Array.from(new Set(dates.concat(todayDateStr))).sort();
    return buildResult(1, Math.max(longest, 1), todayDateStr, updatedDates);
  }

  const diff = getDaysDifference(lastLogin, todayDateStr);

  if (diff === 0) {
    const updatedDates = Array.from(new Set(dates.concat(todayDateStr))).sort();
    return buildResult(current, longest, todayDateStr, updatedDates);
  }

  if (diff === 1) {
    const newCurrent = current + 1;
    const newLongest = Math.max(longest, newCurrent);
    const updatedDates = Array.from(new Set(dates.concat(todayDateStr))).sort();
    return buildResult(newCurrent, newLongest, todayDateStr, updatedDates);
  }

  if (diff > 1) {
    const newCurrent = 1;
    const newLongest = Math.max(longest, 1);
    const updatedDates = Array.from(new Set(dates.concat(todayDateStr))).sort();
    return buildResult(newCurrent, newLongest, todayDateStr, updatedDates);
  }

  // diff < 0 or invalid date diff (backdated login): preserve current streak without regression
  const updatedDates = Array.from(new Set(dates.concat(todayDateStr))).sort();
  return buildResult(current, longest, lastLogin, updatedDates);
}

function sanitizeNotesKeySegment(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '-')
    .replace(/-{2,}/g, '-')
    .slice(0, 64);
}

function stripHtmlTags(html) {
  return String(html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function createDefaultLearningStats() {
  return {
    readingSessions: 0,
    wordsRead: 0,
    readingTimeMinutes: 0,
    documentsOpened: 0,
    documentsCompleted: 0,
    questionsAttempted: 0,
    questionsCorrect: 0,
    questionsIncorrect: 0,
    practiceAccuracy: 0,
    topicsPracticed: [],
    topicsCompleted: [],
    readxSessionsCount: 0,
    readAloudUsageCount: 0,
    lineFocusUsageCount: 0,
    readingGuideUsageCount: 0,
    recentActivity: [],
    readingHistory: {},
    continueReading: null,
    streak: {
      current: 0,
      currentStreak: 0,
      longest: 0,
      longestStreak: 0,
      lastLoginDate: null,
      loginDates: [],
      historyDates: [],
      coins: 0,
      coinsBalance: 0,
      lastCoinDate: null,
      lastCoinAwardDate: null
    },
    coins: {
      balance: 0,
      coinsBalance: 0,
      lastCoinDate: null,
      lastCoinAwardDate: null,
      awardedToday: false
    }
  };
}

function createDefaultProgress() {
  return {
    articlesRead: [],
    totalReadTime: 0,
    quizAttempts: [],
    lastActive: null
  };
}

/**
 * Normalize legacy and modern uploaded document records without altering existing IDs.
 */
export function normalizeDocumentRecord(record) {
  if (!record || typeof record !== 'object') return null;

  const filename = String(record.filename || record.fileName || record.name || record.title || 'Untitled Document');
  const inferredExt = filename.includes('.') ? filename.split('.').pop().toLowerCase() : '';
  const ext = String(record.ext || record.extension || inferredExt || 'file').toLowerCase();
  const title = String(record.title || filename.replace(/\.[^/.]+$/, '') || 'Untitled Document');
  const rawContent = typeof record.content === 'string'
    ? record.content
    : (typeof record.text === 'string' ? record.text : '');
  const plainText = typeof record.plainText === 'string'
    ? record.plainText
    : stripHtmlTags(rawContent);
  const wordCount = typeof record.wordCount === 'number'
    ? record.wordCount
    : (plainText ? plainText.split(/\s+/).filter(Boolean).length : 0);

  const hasExtractableText = record.hasExtractableText !== undefined
    ? Boolean(record.hasExtractableText)
    : Boolean(plainText.length > 0);
  const isReadable = record.isReadable !== undefined
    ? Boolean(record.isReadable)
    : hasExtractableText;

  const id = record.id ? String(record.id) : `upload-${Date.now()}`;

  return {
    ...record,
    id,
    title,
    filename,
    ext,
    mimeType: record.mimeType || record.originalFile?.type || 'application/octet-stream',
    size: typeof record.size === 'number'
      ? record.size
      : (typeof record.originalFile?.size === 'number' ? record.originalFile.size : null),
    originalDataUrl: typeof record.originalDataUrl === 'string' ? record.originalDataUrl : '',
    hasExtractableText,
    isReadable,
    content: rawContent,
    plainText,
    wordCount,
    desc: record.desc || (hasExtractableText ? `Uploaded document — ${wordCount} words.` : 'Original format preserved.'),
    excerpt: record.excerpt || (hasExtractableText && plainText ? `${plainText.substring(0, 120)}…` : 'Original view available.'),
    readTime: record.readTime || (hasExtractableText ? `${Math.max(1, Math.ceil(wordCount / 200))} min` : 'N/A'),
    date: record.date || new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
    originalFile: record.originalFile || {
      name: filename,
      size: typeof record.size === 'number' ? record.size : null,
      type: record.mimeType || 'application/octet-stream'
    },
    metadata: record.metadata || {
      wordCount,
      characterCount: plainText.length
    }
  };
}

function getDuplicateSignature(doc) {
  const name = String(doc?.filename || doc?.title || '').trim().toLowerCase();
  const ext = String(doc?.ext || '').trim().toLowerCase();
  const size = typeof doc?.size === 'number' ? doc.size : null;
  const wordCount = typeof doc?.wordCount === 'number' ? doc.wordCount : 0;
  const contentSample = String(doc?.plainText || stripHtmlTags(doc?.content || '')).slice(0, 160);
  return { name, ext, size, wordCount, contentSample };
}

function isDuplicateDocument(existingDoc, candidateDoc) {
  if (!existingDoc || !candidateDoc) return false;
  if (existingDoc.id && candidateDoc.id && existingDoc.id === candidateDoc.id) return true;

  const a = getDuplicateSignature(existingDoc);
  const b = getDuplicateSignature(candidateDoc);
  if (!a.name || a.name !== b.name || a.ext !== b.ext) return false;

  if (a.size !== null && b.size !== null) {
    return a.size === b.size && a.contentSample === b.contentSample;
  }
  return a.wordCount === b.wordCount && a.contentSample === b.contentSample;
}

/**
 * Resolve the zero-based correct option index across legacy/React question schemas.
 */
function getQuestionCorrectIndex(question) {
  if (!question || typeof question !== 'object') return -1;
  if (typeof question.answer === 'number') return question.answer;
  if (typeof question.correctAnswer === 'number') return question.correctAnswer;
  if (typeof question.ans === 'number') return question.ans;
  return -1;
}

export const storageService = {
  STORAGE_BASE_KEYS,

  getCurrentUserId(explicitUserId) {
    return getSessionUserId(explicitUserId);
  },

  getUserStorageKey(baseKey, userId) {
    const uid = this.getCurrentUserId(userId);
    return `readx_user_${uid}_${baseKey}`;
  },

  // ---------------------------------------------------------------------------
  // Profile
  // ---------------------------------------------------------------------------
  getProfile(userId) {
    const uid = this.getCurrentUserId(userId);
    const key = this.getUserStorageKey(STORAGE_BASE_KEYS.profile, uid);
    const saved = safeReadItem(key, null);
    if (saved && typeof saved === 'object') {
      return saved;
    }

    const current = getStoredSessionUser();
    if (current && current.id === uid) {
      return {
        id: current.id,
        name: current.name || 'ReadX Learner',
        email: current.email || 'user@readx.app',
        joined: current.joined || new Date().toISOString().split('T')[0],
        bio: current.bio || 'ReadX Learner'
      };
    }

    return {
      id: uid,
      name: 'ReadX Learner',
      email: 'user@readx.app',
      joined: new Date().toISOString().split('T')[0],
      bio: 'ReadX Learner'
    };
  },

  saveProfile(profile, userId) {
    const uid = this.getCurrentUserId(userId || profile?.id);
    const key = this.getUserStorageKey(STORAGE_BASE_KEYS.profile, uid);
    return safeWriteItem(key, profile);
  },

  // ---------------------------------------------------------------------------
  // Uploads (with legacy migration, deduplication, and quota protection)
  // ---------------------------------------------------------------------------
  getUploads(userId) {
    const uid = this.getCurrentUserId(userId);
    const key = this.getUserStorageKey(STORAGE_BASE_KEYS.uploads, uid);
    const parsed = safeReadItem(key, []);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normalizeDocumentRecord).filter(Boolean);
  },

  getUploadById(id, userId) {
    if (!id) return null;
    const uploads = this.getUploads(userId);
    return uploads.find(u => u.id === id) || null;
  },

  saveUploads(uploads, userId) {
    const uid = this.getCurrentUserId(userId);
    const key = this.getUserStorageKey(STORAGE_BASE_KEYS.uploads, uid);
    const list = Array.isArray(uploads) ? uploads : [];

    // Deduplicate by id while preserving order
    const seenIds = new Set();
    const cleanList = [];
    for (const item of list) {
      const normalized = normalizeDocumentRecord(item);
      if (!normalized || seenIds.has(normalized.id)) continue;
      seenIds.add(normalized.id);
      cleanList.push(normalized);
    }

    const writeResult = safeWriteItem(key, cleanList);
    if (!writeResult.ok) {
      return {
        success: false,
        quotaExceeded: writeResult.quotaExceeded,
        error: writeResult.error,
        uploads: this.getUploads(uid)
      };
    }

    return {
      success: true,
      quotaExceeded: false,
      uploads: cleanList
    };
  },

  addUpload(docRecord, userId, options = {}) {
    const uid = this.getCurrentUserId(userId);
    const normalized = normalizeDocumentRecord(docRecord);
    if (!normalized) {
      return { success: false, error: 'Invalid document record.' };
    }

    const existingUploads = this.getUploads(uid);

    // Check duplicate by id
    const existingByIdIndex = existingUploads.findIndex(u => u.id === normalized.id);
    if (existingByIdIndex !== -1) {
      if (options.upsert) {
        const updated = [...existingUploads];
        updated[existingByIdIndex] = normalized;
        const saveRes = this.saveUploads(updated, uid);
        return {
          ...saveRes,
          document: normalized,
          updated: true
        };
      }
      return {
        success: false,
        duplicate: true,
        existing: existingUploads[existingByIdIndex],
        error: `Document "${normalized.title}" already exists.`,
        uploads: existingUploads
      };
    }

    // Check duplicate by file signature unless explicitly allowed
    if (!options.allowDuplicate) {
      const duplicateItem = existingUploads.find(u => isDuplicateDocument(u, normalized));
      if (duplicateItem) {
        return {
          success: false,
          duplicate: true,
          existing: duplicateItem,
          error: `Duplicate document: "${normalized.filename}" has already been uploaded.`,
          uploads: existingUploads
        };
      }
    }

    // Attempt full save first
    const nextUploads = [normalized, ...existingUploads];
    const firstAttempt = this.saveUploads(nextUploads, uid);
    if (firstAttempt.ok || firstAttempt.success) {
      this.recordDocumentUpload(normalized.title, normalized.ext, normalized.wordCount, uid);
      return {
        success: true,
        duplicate: false,
        quotaExceeded: false,
        document: normalized,
        uploads: firstAttempt.uploads
      };
    }

    // If quota exceeded and new item has a heavy originalDataUrl, strip ONLY the new item's dataUrl
    // so existing user documents are never discarded and extracted text is preserved.
    if (firstAttempt.quotaExceeded && normalized.originalDataUrl) {
      const lighterDoc = {
        ...normalized,
        originalDataUrl: '',
        metadata: {
          ...(normalized.metadata || {}),
          dataUrlStrippedForQuota: true
        }
      };
      const retryAttempt = this.saveUploads([lighterDoc, ...existingUploads], uid);
      if (retryAttempt.success) {
        this.recordDocumentUpload(lighterDoc.title, lighterDoc.ext, lighterDoc.wordCount, uid);
        return {
          success: true,
          duplicate: false,
          quotaExceeded: false,
          warning: 'Original binary preview was omitted to stay within browser storage quota; extracted text was saved.',
          document: lighterDoc,
          uploads: retryAttempt.uploads
        };
      }
    }

    return {
      success: false,
      duplicate: false,
      quotaExceeded: Boolean(firstAttempt.quotaExceeded),
      error: firstAttempt.error || 'Unable to save uploaded document. Existing documents were preserved.',
      uploads: existingUploads
    };
  },

  deleteUpload(id, userId) {
    const uid = this.getCurrentUserId(userId);
    const existing = this.getUploads(uid);
    const filtered = existing.filter(u => u.id !== id);
    if (filtered.length === existing.length) {
      return { success: false, removed: false, uploads: existing };
    }
    const res = this.saveUploads(filtered, uid);
    return { ...res, removed: res.success };
  },

  // ---------------------------------------------------------------------------
  // Topic Visits & Progress
  // ---------------------------------------------------------------------------
  getTopicVisits(userId) {
    const uid = this.getCurrentUserId(userId);
    const key = this.getUserStorageKey(STORAGE_BASE_KEYS.topicVisits, uid);
    const parsed = safeReadItem(key, []);
    return Array.isArray(parsed) ? parsed : [];
  },

  markTopicVisited(topicId, userId) {
    if (!topicId) return [];
    const uid = this.getCurrentUserId(userId);
    const key = this.getUserStorageKey(STORAGE_BASE_KEYS.topicVisits, uid);
    const visits = this.getTopicVisits(uid);
    if (!visits.includes(topicId)) {
      visits.push(topicId);
      safeWriteItem(key, visits);
    }
    this.markArticleRead(topicId, 8, uid);
    return visits;
  },

  getProgress(userId) {
    const uid = this.getCurrentUserId(userId);
    const key = this.getUserStorageKey(STORAGE_BASE_KEYS.progress, uid);
    const parsed = safeReadItem(key, null);
    const defaults = createDefaultProgress();
    if (!parsed || typeof parsed !== 'object') return defaults;
    return {
      ...defaults,
      ...parsed,
      articlesRead: Array.isArray(parsed.articlesRead) ? parsed.articlesRead : [],
      quizAttempts: Array.isArray(parsed.quizAttempts) ? parsed.quizAttempts : []
    };
  },

  saveProgress(progress, userId) {
    const uid = this.getCurrentUserId(userId);
    const key = this.getUserStorageKey(STORAGE_BASE_KEYS.progress, uid);
    return safeWriteItem(key, progress);
  },

  markArticleRead(articleId, readTimeMin = 5, userId) {
    if (!articleId) return null;
    const uid = this.getCurrentUserId(userId);
    const progress = this.getProgress(uid);
    if (!progress.articlesRead.includes(articleId)) {
      progress.articlesRead.push(articleId);
    }
    progress.totalReadTime = (progress.totalReadTime || 0) + (readTimeMin || 5);
    progress.lastActive = new Date().toISOString();
    this.saveProgress(progress, uid);
    return progress;
  },

  getAllReadingProgress(userId) {
    const uid = this.getCurrentUserId(userId);
    const key = this.getUserStorageKey(STORAGE_BASE_KEYS.readingProgress, uid);
    const parsed = safeReadItem(key, {});
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  },

  getReadingProgress(articleId, userId) {
    if (!articleId) return 0;
    const all = this.getAllReadingProgress(userId);
    const val = Number(all[articleId]);
    return Number.isFinite(val) ? val : 0;
  },

  setReadingProgress(articleId, percent, userId) {
    if (!articleId) return 0;
    const uid = this.getCurrentUserId(userId);
    const key = this.getUserStorageKey(STORAGE_BASE_KEYS.readingProgress, uid);
    const all = this.getAllReadingProgress(uid);
    const prev = Number(all[articleId]) || 0;
    const nextPct = Number(percent) || 0;
    const clamped = Math.min(100, Math.max(prev, nextPct));
    all[articleId] = clamped;
    safeWriteItem(key, all);

    const stats = this.getLearningStats(uid);
    const topic = getTopicById(articleId);
    const upload = this.getUploadById(articleId, uid);
    const item = topic || upload;
    if (item) {
      stats.continueReading = {
        docId: articleId,
        title: item.title || item.filename || 'Document',
        progress: clamped,
        timestamp: Date.now()
      };
      if (clamped >= 90 && !stats.topicsCompleted.includes(articleId)) {
        stats.topicsCompleted.push(articleId);
        stats.documentsCompleted = stats.topicsCompleted.length;
      }
      this.saveLearningStats(stats, uid);
    }
    return clamped;
  },

  // ---------------------------------------------------------------------------
  // Learning Statistics & Reading Sessions (compatible with Member 4 Profile/Practice)
  // ---------------------------------------------------------------------------
  getLearningStats(userId) {
    const uid = this.getCurrentUserId(userId);
    const key = this.getUserStorageKey(STORAGE_BASE_KEYS.learningStats, uid);
    const defaults = createDefaultLearningStats();
    const parsed = safeReadItem(key, null);

    const fallbackStreak = safeReadItem(this.getUserStorageKey(STORAGE_BASE_KEYS.loginStreak, uid), null);
    const fallbackCoins = safeReadItem(this.getUserStorageKey(STORAGE_BASE_KEYS.dailyCoins, uid), null);

    if (parsed && typeof parsed === 'object') {
      const existingStreakCoins = typeof parsed.streak?.coins === 'number'
        ? parsed.streak.coins
        : (typeof parsed.streak?.coinsBalance === 'number'
          ? parsed.streak.coinsBalance
          : (typeof parsed.coins?.balance === 'number'
            ? parsed.coins.balance
            : (typeof parsed.coins?.coinsBalance === 'number'
              ? parsed.coins.coinsBalance
              : (typeof fallbackStreak?.coins === 'number'
                ? fallbackStreak.coins
                : (typeof fallbackCoins?.balance === 'number' ? fallbackCoins.balance : 0)))));

      const existingLastCoinDate = parsed.coins?.lastCoinDate
        || parsed.coins?.lastCoinAwardDate
        || parsed.streak?.lastCoinDate
        || parsed.streak?.lastCoinAwardDate
        || fallbackCoins?.lastCoinDate
        || fallbackCoins?.lastCoinAwardDate
        || fallbackStreak?.lastCoinDate
        || fallbackStreak?.lastCoinAwardDate
        || null;

      const existingCurrent = typeof parsed.streak?.current === 'number'
        ? parsed.streak.current
        : (typeof parsed.streak?.currentStreak === 'number'
          ? parsed.streak.currentStreak
          : (typeof fallbackStreak?.current === 'number' ? fallbackStreak.current : 0));

      const existingLongest = typeof parsed.streak?.longest === 'number'
        ? parsed.streak.longest
        : (typeof parsed.streak?.longestStreak === 'number'
          ? parsed.streak.longestStreak
          : (typeof fallbackStreak?.longest === 'number' ? fallbackStreak.longest : 0));

      const existingLastLogin = parsed.streak?.lastLoginDate || fallbackStreak?.lastLoginDate || null;
      const existingLoginDates = Array.isArray(parsed.streak?.loginDates)
        ? parsed.streak.loginDates
        : (Array.isArray(parsed.streak?.historyDates)
          ? parsed.streak.historyDates
          : (Array.isArray(fallbackStreak?.loginDates) ? fallbackStreak.loginDates : []));

      return {
        ...defaults,
        ...parsed,
        topicsPracticed: Array.isArray(parsed.topicsPracticed) ? parsed.topicsPracticed : [],
        topicsCompleted: Array.isArray(parsed.topicsCompleted) ? parsed.topicsCompleted : [],
        readingHistory: parsed.readingHistory && typeof parsed.readingHistory === 'object' ? parsed.readingHistory : {},
        recentActivity: Array.isArray(parsed.recentActivity) ? parsed.recentActivity : [],
        streak: {
          ...defaults.streak,
          ...(parsed.streak || {}),
          current: existingCurrent,
          currentStreak: existingCurrent,
          longest: existingLongest,
          longestStreak: existingLongest,
          lastLoginDate: existingLastLogin,
          coins: existingStreakCoins,
          coinsBalance: existingStreakCoins,
          lastCoinDate: existingLastCoinDate,
          lastCoinAwardDate: existingLastCoinDate,
          loginDates: existingLoginDates,
          historyDates: existingLoginDates
        },
        coins: {
          ...defaults.coins,
          ...(parsed.coins || {}),
          balance: existingStreakCoins,
          coinsBalance: existingStreakCoins,
          lastCoinDate: existingLastCoinDate,
          lastCoinAwardDate: existingLastCoinDate,
          awardedToday: existingLastCoinDate === toLocalCalendarDate(new Date())
        }
      };
    }

    if (fallbackStreak || fallbackCoins) {
      const fbCoins = typeof fallbackStreak?.coins === 'number'
        ? fallbackStreak.coins
        : (typeof fallbackCoins?.balance === 'number' ? fallbackCoins.balance : 0);
      const fbLastCoin = fallbackCoins?.lastCoinDate || fallbackStreak?.lastCoinDate || null;
      const fbCurrent = typeof fallbackStreak?.current === 'number' ? fallbackStreak.current : 0;
      const fbLongest = typeof fallbackStreak?.longest === 'number' ? fallbackStreak.longest : 0;
      const fbDates = Array.isArray(fallbackStreak?.loginDates) ? fallbackStreak.loginDates : [];

      return {
        ...defaults,
        streak: {
          ...defaults.streak,
          current: fbCurrent,
          currentStreak: fbCurrent,
          longest: fbLongest,
          longestStreak: fbLongest,
          lastLoginDate: fallbackStreak?.lastLoginDate || null,
          loginDates: fbDates,
          historyDates: fbDates,
          coins: fbCoins,
          coinsBalance: fbCoins,
          lastCoinDate: fbLastCoin,
          lastCoinAwardDate: fbLastCoin
        },
        coins: {
          ...defaults.coins,
          balance: fbCoins,
          coinsBalance: fbCoins,
          lastCoinDate: fbLastCoin,
          lastCoinAwardDate: fbLastCoin,
          awardedToday: fbLastCoin === toLocalCalendarDate(new Date())
        }
      };
    }

    return defaults;
  },

  saveLearningStats(stats, userId) {
    const uid = this.getCurrentUserId(userId);
    const key = this.getUserStorageKey(STORAGE_BASE_KEYS.learningStats, uid);
    return safeWriteItem(key, stats);
  },

  startReadingSession(docId, docTitle, wordCount = 0, type = 'read', userId) {
    const uid = this.getCurrentUserId(userId);
    const stats = this.getLearningStats(uid);
    const now = Date.now();
    const sessionInfo = {
      sessionId: `sess_${now}`,
      docId: docId || 'general',
      title: docTitle || 'Document',
      startTime: now,
      wordCount: wordCount || 0,
      type
    };

    if (hasSessionStorage()) {
      try {
        sessionStorage.setItem(`readx_active_session_${uid}`, JSON.stringify(sessionInfo));
      } catch (e) {}
    }

    stats.documentsOpened = (stats.documentsOpened || 0) + 1;
    stats.continueReading = {
      docId: docId || 'general',
      title: docTitle || 'Document',
      progress: this.getReadingProgress(docId, uid) || 10,
      timestamp: now
    };
    stats.recentActivity = [
      {
        id: `act_${now}`,
        type: 'opened',
        title: docTitle || 'Document',
        detail: 'Opened reader session',
        timestamp: now,
        date: new Date(now).toISOString()
      },
      ...(stats.recentActivity || [])
    ].slice(0, MAX_RECENT_ACTIVITY);

    this.saveLearningStats(stats, uid);
    return sessionInfo;
  },

  endReadingSession(docId, wordCount = 0, userId) {
    const uid = this.getCurrentUserId(userId);
    if (!hasSessionStorage()) return null;

    const sessionKey = `readx_active_session_${uid}`;
    const sessionStr = sessionStorage.getItem(sessionKey);
    if (!sessionStr) return null;

    const session = safeParseJson(sessionStr, null);
    sessionStorage.removeItem(sessionKey);
    if (!session || typeof session !== 'object') return null;

    const now = Date.now();
    const elapsedMs = Math.max(0, now - (session.startTime || now));
    const elapsedMinutes = elapsedMs >= 5000 ? Math.max(1, Math.round(elapsedMs / 60000)) : 0;

    const stats = this.getLearningStats(uid);
    stats.readingSessions = (stats.readingSessions || 0) + 1;
    stats.readingTimeMinutes = (stats.readingTimeMinutes || 0) + elapsedMinutes;
    stats.wordsRead = (stats.wordsRead || 0) + (wordCount || session.wordCount || 0);

    const todayStr = toLocalCalendarDate(new Date());
    if (elapsedMinutes > 0) {
      stats.readingHistory[todayStr] = (stats.readingHistory[todayStr] || 0) + elapsedMinutes;
    }

    this.saveLearningStats(stats, uid);
    return stats;
  },

  recordDocumentUpload(title, ext, words = 0, userId) {
    const uid = this.getCurrentUserId(userId);
    const stats = this.getLearningStats(uid);
    const now = Date.now();
    stats.recentActivity = [
      {
        id: `act_${now}`,
        type: 'uploaded',
        title: title || 'Document',
        detail: `${(ext || 'DOCUMENT').toUpperCase()} file ${words > 0 ? `· ${words} words` : ''}`.trim(),
        timestamp: now,
        date: new Date(now).toISOString()
      },
      ...(stats.recentActivity || [])
    ].slice(0, MAX_RECENT_ACTIVITY);
    return this.saveLearningStats(stats, uid);
  },

  recordFeatureUse(featureName, docTitle, userId) {
    const uid = this.getCurrentUserId(userId);
    const stats = this.getLearningStats(uid);
    const now = Date.now();
    const recent = [...(stats.recentActivity || [])];

    if (featureName === 'readAloud' || featureName === 'tts_used') {
      stats.readAloudUsageCount = (stats.readAloudUsageCount || 0) + 1;
      recent.unshift({
        id: `act_${now}`,
        type: 'readAloud',
        title: docTitle || 'Read Aloud',
        detail: 'Text-to-speech audio active',
        timestamp: now,
        date: new Date(now).toISOString()
      });
    } else if (featureName === 'readx') {
      stats.readxSessionsCount = (stats.readxSessionsCount || 0) + 1;
      recent.unshift({
        id: `act_${now}`,
        type: 'readx',
        title: 'READX Mode',
        detail: 'Toggled adaptive accessibility layout',
        timestamp: now,
        date: new Date(now).toISOString()
      });
    } else if (featureName === 'lineFocus') {
      stats.lineFocusUsageCount = (stats.lineFocusUsageCount || 0) + 1;
    } else if (featureName === 'readingGuide') {
      stats.readingGuideUsageCount = (stats.readingGuideUsageCount || 0) + 1;
    } else if (featureName === 'notes_created') {
      stats.notesCreatedCount = (stats.notesCreatedCount || 0) + 1;
      recent.unshift({
        id: `act_${now}`,
        type: 'notes_created',
        title: docTitle || 'Study Notes',
        detail: 'Saved study notes',
        timestamp: now,
        date: new Date(now).toISOString()
      });
    } else if (featureName === 'visualize') {
      stats.visualLearningCount = (stats.visualLearningCount || 0) + 1;
      recent.unshift({
        id: `act_${now}`,
        type: 'visualize',
        title: docTitle || 'Visual Learning',
        detail: 'Explored interactive visual walkthrough',
        timestamp: now,
        date: new Date(now).toISOString()
      });
    }

    stats.recentActivity = recent.slice(0, MAX_RECENT_ACTIVITY);
    return this.saveLearningStats(stats, uid);
  },

  // ---------------------------------------------------------------------------
  // Topic Quizzes & Practice History (Phase 4A)
  // ---------------------------------------------------------------------------
  getQuiz(quizId) {
    return getQuizById(quizId) || getQuizById(resolveQuizIdForTopic(quizId));
  },

  getAllQuizzes() {
    return getAllQuizzes();
  },

  resolveQuizIdForTopic(topicOrQuizId) {
    return resolveQuizIdForTopic(topicOrQuizId);
  },

  evaluateTopicQuizAttempt(quizOrTopicId, selectedAnswers = []) {
    const resolvedId = resolveQuizIdForTopic(quizOrTopicId) || quizOrTopicId;
    const quiz = getQuizById(resolvedId);
    if (!quiz || !Array.isArray(quiz.questions)) return null;

    const answersArr = Array.isArray(selectedAnswers) ? selectedAnswers : [];
    const total = quiz.questions.length;
    let score = 0;

    const breakdown = quiz.questions.map((question, index) => {
      const selectedIndex = typeof answersArr[index] === 'number' ? answersArr[index] : -1;
      const correctIndex = getQuestionCorrectIndex(question);
      const isCorrect = selectedIndex === correctIndex;
      if (isCorrect) score += 1;
      return {
        index,
        question: question.q,
        options: question.options,
        selectedIndex,
        correctIndex,
        isCorrect,
        explanation: question.explanation || question.exp || ''
      };
    });

    const percentage = total > 0 ? Math.round((score / total) * 100) : 0;
    return {
      quizId: resolvedId,
      title: quiz.title,
      category: quiz.category,
      score,
      total,
      percentage,
      passed: percentage >= 80,
      breakdown
    };
  },

  getTopicQuizAttempts(userId, quizOrTopicId = null) {
    const uid = this.getCurrentUserId(userId);
    const progress = this.getProgress(uid);
    const attempts = Array.isArray(progress.quizAttempts) ? progress.quizAttempts : [];
    if (!quizOrTopicId) return attempts;
    const resolved = resolveQuizIdForTopic(quizOrTopicId) || quizOrTopicId;
    return attempts.filter((a) => a.quizId === resolved || a.topicId === quizOrTopicId);
  },

  recordTopicPractice(topicId, score, total, topicTitle, answersOrUserId = [], maybeUserId) {
    const answers = Array.isArray(answersOrUserId) ? answersOrUserId : [];
    const explicitUserId = typeof answersOrUserId === 'string' ? answersOrUserId : maybeUserId;
    const uid = this.getCurrentUserId(explicitUserId);

    const safeTotal = Math.max(0, Number(total) || 0);
    const safeScore = Math.max(0, Math.min(safeTotal, Number(score) || 0));
    const attemptPct = safeTotal > 0 ? Math.round((safeScore / safeTotal) * 100) : 0;

    const stats = this.getLearningStats(uid);
    const questionsTotal = (stats.questionsAttempted || 0) + safeTotal;
    const questionsCorrect = (stats.questionsCorrect || 0) + safeScore;
    const questionsIncorrect = Math.max(0, questionsTotal - questionsCorrect);
    const accuracy = questionsTotal > 0 ? Math.round((questionsCorrect / questionsTotal) * 100) : 0;

    stats.questionsAttempted = questionsTotal;
    stats.questionsCorrect = questionsCorrect;
    stats.questionsIncorrect = questionsIncorrect;
    stats.practiceAccuracy = accuracy;

    const resolvedQuizId = resolveQuizIdForTopic(topicId);
    const resolvedQuiz = resolvedQuizId ? getQuizById(resolvedQuizId) : null;
    const title = topicTitle
      || resolvedQuiz?.title
      || getTopicById(topicId)?.title
      || topicId
      || 'Topic Practice';

    if (!Array.isArray(stats.topicsPracticed)) stats.topicsPracticed = [];
    if (!Array.isArray(stats.topicsCompleted)) stats.topicsCompleted = [];

    if (!stats.topicsPracticed.includes(title)) {
      stats.topicsPracticed.push(title);
    }
    if ((attemptPct >= 80 || accuracy >= 80) && !stats.topicsCompleted.includes(title)) {
      stats.topicsCompleted.push(title);
    }

    const now = Date.now();
    const attemptRecord = {
      id: `quiz_${now}_${Math.floor(Math.random() * 1000)}`,
      topicId: topicId || resolvedQuizId || 'unknown',
      quizId: resolvedQuizId || topicId || 'unknown',
      title,
      score: safeScore,
      total: safeTotal,
      percentage: attemptPct,
      passed: attemptPct >= 80,
      answers,
      timestamp: now,
      date: new Date(now).toISOString()
    };

    const progress = this.getProgress(uid);
    if (!Array.isArray(progress.quizAttempts)) progress.quizAttempts = [];
    progress.quizAttempts.push(attemptRecord);
    progress.lastActive = new Date(now).toISOString();
    this.saveProgress(progress, uid);

    stats.recentActivity = [
      {
        id: `act_${now}`,
        type: 'practice',
        title,
        detail: `${attemptPct}% accuracy (${safeScore}/${safeTotal})`,
        timestamp: now,
        date: new Date(now).toISOString()
      },
      ...(stats.recentActivity || [])
    ].slice(0, MAX_RECENT_ACTIVITY);

    this.saveLearningStats(stats, uid);

    return {
      attempt: attemptRecord,
      stats,
      progress
    };
  },

  // ---------------------------------------------------------------------------
  // Sequential 8-Week Evaluations & Exact 7-Day Cooldown (Phase 4A)
  // ---------------------------------------------------------------------------
  getWeeklyTest(weekId) {
    return getWeeklyTest(weekId);
  },

  getAllWeeklyTests() {
    return getAllWeeklyTests();
  },

  formatRemainingCooldown(ms) {
    return formatRemainingCooldown(ms);
  },

  getWeeklyProgression(userId, nowMs = Date.now()) {
    const uid = this.getCurrentUserId(userId);
    const progressionKey = this.getUserStorageKey(STORAGE_BASE_KEYS.weeklyProgression, uid);
    const attemptsKey = this.getUserStorageKey(STORAGE_BASE_KEYS.weeklyTests, uid);

    const parsedProg = safeReadItem(progressionKey, null);
    const attemptsRaw = safeReadItem(attemptsKey, []);
    const attempts = Array.isArray(attemptsRaw) ? attemptsRaw : [];

    const weekSequence = [...WEEKLY_SEQUENCE];
    const completedWeeks = (parsedProg && parsedProg.completedWeeks && typeof parsedProg.completedWeeks === 'object')
      ? { ...parsedProg.completedWeeks }
      : {};

    attempts.forEach((att) => {
      if (att && att.weekId && !completedWeeks[att.weekId]) {
        completedWeeks[att.weekId] = {
          weekId: att.weekId,
          score: att.score,
          total: att.total,
          percentage: att.percentage,
          completedAt: att.timestamp || (att.date ? new Date(att.date).getTime() : nowMs),
          timeFormatted: att.timeFormatted
        };
      }
    });

    let lastCompletedWeekIndex = -1;
    for (let i = 0; i < weekSequence.length; i++) {
      if (completedWeeks[weekSequence[i]]) {
        lastCompletedWeekIndex = i;
      } else {
        break;
      }
    }

    const completedCount = lastCompletedWeekIndex + 1;
    const allCompleted = completedCount >= weekSequence.length;
    const currentWeekId = allCompleted ? weekSequence[weekSequence.length - 1] : weekSequence[completedCount];

    let isLocked = false;
    let nextUnlockTimestamp = 0;
    let remainingCooldownMs = 0;
    let lastCompletedInfo = null;

    if (completedCount > 0 && !allCompleted) {
      const lastCompletedId = weekSequence[lastCompletedWeekIndex];
      lastCompletedInfo = completedWeeks[lastCompletedId];
      const completedAt = lastCompletedInfo.completedAt || nowMs;
      nextUnlockTimestamp = completedAt + WEEKLY_COOLDOWN_MS;

      if (nowMs < nextUnlockTimestamp) {
        isLocked = true;
        remainingCooldownMs = nextUnlockTimestamp - nowMs;
      }
    } else if (allCompleted && weekSequence.length > 0) {
      lastCompletedInfo = completedWeeks[weekSequence[weekSequence.length - 1]];
    }

    return {
      weekSequence,
      completedWeeks,
      completedCount,
      allCompleted,
      currentWeekId,
      isLocked,
      lastCompletedInfo,
      nextUnlockTimestamp,
      remainingCooldownMs
    };
  },

  canStartWeeklyTest(weekId, userId, nowMs = Date.now()) {
    const prog = this.getWeeklyProgression(userId, nowMs);
    const test = getWeeklyTest(weekId);

    if (!test) {
      return { allowed: false, reason: 'Invalid weekly test ID.' };
    }

    if (prog.completedWeeks[weekId]) {
      return {
        allowed: false,
        reason: `${test.weekLabel} is already completed. Your next test unlocks sequentially.`,
        isCompleted: true
      };
    }

    if (prog.currentWeekId !== weekId) {
      return {
        allowed: false,
        reason: 'Please complete earlier weekly tests first. Weekly tests must be completed in order.'
      };
    }

    if (prog.isLocked) {
      return {
        allowed: false,
        reason: `${test.weekLabel} is locked. Available in ${formatRemainingCooldown(prog.remainingCooldownMs)}.`,
        isLocked: true,
        remainingCooldownMs: prog.remainingCooldownMs,
        nextUnlockTimestamp: prog.nextUnlockTimestamp
      };
    }

    return { allowed: true };
  },

  evaluateWeeklyTestAttempt(weekId, userAnswers = []) {
    const test = getWeeklyTest(weekId);
    if (!test || !Array.isArray(test.questions)) return null;

    const answersArr = Array.isArray(userAnswers) ? userAnswers : [];
    const total = test.questions.length;
    let correctCount = 0;
    let unansweredCount = 0;

    const reviewItems = test.questions.map((question, index) => {
      const rawAnswer = answersArr[index];
      const selectedIndex = typeof rawAnswer === 'number' && rawAnswer >= 0 ? rawAnswer : null;
      if (selectedIndex === null) unansweredCount += 1;
      const correctIndex = getQuestionCorrectIndex(question);
      const isCorrect = selectedIndex === correctIndex;
      if (isCorrect) correctCount += 1;
      return {
        index,
        question: question.q,
        options: question.options,
        selectedIndex,
        correctIndex,
        isCorrect,
        explanation: question.explanation || question.exp || ''
      };
    });

    const incorrectCount = total - correctCount;
    const percentage = total > 0 ? Math.round((correctCount / total) * 100) : 0;

    return {
      weekId: test.id,
      weekLabel: test.weekLabel,
      title: test.title,
      category: test.category,
      score: correctCount,
      correctCount,
      incorrectCount,
      unansweredCount,
      total,
      percentage,
      reviewItems
    };
  },

  getWeeklyTestStats(userId, nowMs = Date.now()) {
    const uid = this.getCurrentUserId(userId);
    const prog = this.getWeeklyProgression(uid, nowMs);
    const attemptsKey = this.getUserStorageKey(STORAGE_BASE_KEYS.weeklyTests, uid);
    const attemptsRaw = safeReadItem(attemptsKey, []);
    const attempts = Array.isArray(attemptsRaw) ? attemptsRaw : [];

    const completedCount = prog.completedCount;
    if (completedCount === 0) {
      return {
        completedCount: 0,
        averageScore: 0,
        bestScore: 0,
        attempts: []
      };
    }

    const completedValues = Object.values(prog.completedWeeks);
    const pcts = completedValues.map((a) => (
      typeof a.percentage === 'number'
        ? a.percentage
        : (a.total > 0 ? Math.round((a.score / a.total) * 100) : 0)
    ));
    const totalPct = pcts.reduce((acc, p) => acc + p, 0);
    const averageScore = Math.round(totalPct / completedValues.length);
    const bestScore = Math.max(...pcts);

    return {
      completedCount,
      averageScore,
      bestScore,
      attempts
    };
  },

  recordWeeklyTestResult(weekId, score, total, timeTakenSeconds = 0, answers = [], userId, nowMs = Date.now()) {
    const uid = this.getCurrentUserId(userId);
    const attemptsKey = this.getUserStorageKey(STORAGE_BASE_KEYS.weeklyTests, uid);
    const progressionKey = this.getUserStorageKey(STORAGE_BASE_KEYS.weeklyProgression, uid);

    const existingAttempts = safeReadItem(attemptsKey, []);
    const attempts = Array.isArray(existingAttempts) ? existingAttempts : [];

    const test = getWeeklyTest(weekId);
    const title = test ? `${test.weekLabel} · ${test.title}` : `Weekly Test (${weekId})`;
    const safeTotal = Math.max(0, Number(total) || (test ? test.questions.length : 0));
    const safeScore = Math.max(0, Math.min(safeTotal, Number(score) || 0));
    const pct = safeTotal > 0 ? Math.round((safeScore / safeTotal) * 100) : 0;
    const safeSeconds = Math.max(0, Math.floor(Number(timeTakenSeconds) || 0));
    const timeFormatted = `${String(Math.floor(safeSeconds / 60)).padStart(2, '0')}:${String(safeSeconds % 60).padStart(2, '0')}`;
    const now = Number.isFinite(Number(nowMs)) ? Number(nowMs) : Date.now();

    const newAttempt = {
      id: `wt_${now}`,
      weekId,
      title,
      score: safeScore,
      total: safeTotal,
      percentage: pct,
      timeTakenSeconds: safeSeconds,
      timeFormatted,
      answers: Array.isArray(answers) ? answers : [],
      timestamp: now,
      date: new Date(now).toISOString()
    };

    attempts.push(newAttempt);
    safeWriteItem(attemptsKey, attempts);

    const existingProg = safeReadItem(progressionKey, { completedWeeks: {} });
    const progression = existingProg && typeof existingProg === 'object' ? { ...existingProg } : {};
    progression.completedWeeks = (progression.completedWeeks && typeof progression.completedWeeks === 'object')
      ? { ...progression.completedWeeks }
      : {};

    progression.completedWeeks[weekId] = {
      weekId,
      score: safeScore,
      total: safeTotal,
      percentage: pct,
      timeFormatted,
      completedAt: now,
      nextUnlockTimestamp: now + WEEKLY_COOLDOWN_MS
    };
    safeWriteItem(progressionKey, progression);

    const stats = this.getLearningStats(uid);
    stats.questionsAttempted = (stats.questionsAttempted || 0) + safeTotal;
    stats.questionsCorrect = (stats.questionsCorrect || 0) + safeScore;
    stats.questionsIncorrect = Math.max(0, stats.questionsAttempted - stats.questionsCorrect);
    stats.practiceAccuracy = stats.questionsAttempted > 0
      ? Math.round((stats.questionsCorrect / stats.questionsAttempted) * 100)
      : 0;

    const weeklySummary = this.getWeeklyTestStats(uid, now);
    stats.weeklyTests = {
      completedCount: weeklySummary.completedCount,
      averageScore: weeklySummary.averageScore,
      bestScore: weeklySummary.bestScore
    };

    stats.recentActivity = [
      {
        id: `act_${now}`,
        type: 'practice',
        title: `Weekly Test: ${test ? `${test.weekLabel} · ${test.category}` : weekId}`,
        detail: `Score: ${safeScore}/${safeTotal} (${pct}%) · ${timeFormatted}`,
        timestamp: now,
        date: new Date(now).toISOString()
      },
      ...(stats.recentActivity || [])
    ].slice(0, MAX_RECENT_ACTIVITY);

    this.saveLearningStats(stats, uid);
    return newAttempt;
  },

  // ---------------------------------------------------------------------------
  // User-Scoped Local Login Streak & Daily Coins (Phase 4A)
  // ---------------------------------------------------------------------------
  toLocalCalendarDate,
  getDaysDifference,
  calculateStreakOnLogin,

  recordUserLoginLocal(userId, dateStr) {
    const uid = this.getCurrentUserId(userId);
    if (!uid) return null;

    const stats = this.getLearningStats(uid);
    const todayStr = dateStr ? toLocalCalendarDate(dateStr) : toLocalCalendarDate(new Date());
    const updatedStreak = calculateStreakOnLogin(stats.streak, todayStr);

    stats.streak = updatedStreak;
    stats.coins = {
      balance: updatedStreak.coins,
      coinsBalance: updatedStreak.coins,
      lastCoinDate: updatedStreak.lastCoinDate,
      lastCoinAwardDate: updatedStreak.lastCoinDate,
      awardedToday: updatedStreak.coinAwardedToday
    };

    this.saveLearningStats(stats, uid);
    safeWriteItem(this.getUserStorageKey(STORAGE_BASE_KEYS.loginStreak, uid), updatedStreak);
    safeWriteItem(this.getUserStorageKey(STORAGE_BASE_KEYS.dailyCoins, uid), stats.coins);

    return {
      streak: updatedStreak,
      coins: stats.coins,
      todayRewardEarned: updatedStreak.coinAwardedToday
    };
  },

  applyRemoteStreak(userId, remoteStreak, dateStr) {
    const uid = this.getCurrentUserId(userId);
    if (!uid || !remoteStreak || !remoteStreak.lastLoginDate) {
      return this.getLearningStats(uid);
    }

    const currentStats = this.getLearningStats(uid);
    const todayStr = dateStr ? toLocalCalendarDate(dateStr) : toLocalCalendarDate(new Date());

    const remoteCurrent = typeof remoteStreak.current === 'number'
      ? remoteStreak.current
      : (typeof remoteStreak.currentStreak === 'number' ? remoteStreak.currentStreak : currentStats.streak.current);
    const remoteLongest = typeof remoteStreak.longest === 'number'
      ? remoteStreak.longest
      : (typeof remoteStreak.longestStreak === 'number' ? remoteStreak.longestStreak : currentStats.streak.longest);
    const remoteCoins = typeof remoteStreak.coins === 'number'
      ? remoteStreak.coins
      : (typeof remoteStreak.coinsBalance === 'number' ? remoteStreak.coinsBalance : currentStats.streak.coins);
    const remoteLastCoin = remoteStreak.lastCoinDate
      || remoteStreak.lastCoinAwardDate
      || currentStats.streak.lastCoinDate;
    const remoteDates = Array.isArray(remoteStreak.loginDates)
      ? remoteStreak.loginDates
      : (Array.isArray(remoteStreak.historyDates) ? remoteStreak.historyDates : currentStats.streak.loginDates || []);
    const awardedToday = remoteStreak.todayRewardEarned !== undefined
      ? Boolean(remoteStreak.todayRewardEarned)
      : remoteLastCoin === todayStr;

    currentStats.streak = {
      current: remoteCurrent,
      currentStreak: remoteCurrent,
      longest: remoteLongest,
      longestStreak: remoteLongest,
      lastLoginDate: remoteStreak.lastLoginDate,
      loginDates: remoteDates,
      historyDates: remoteDates,
      coins: remoteCoins,
      coinsBalance: remoteCoins,
      lastCoinDate: remoteLastCoin,
      lastCoinAwardDate: remoteLastCoin,
      coinAwardedToday: awardedToday
    };

    currentStats.coins = {
      balance: remoteCoins,
      coinsBalance: remoteCoins,
      lastCoinDate: remoteLastCoin,
      lastCoinAwardDate: remoteLastCoin,
      awardedToday
    };

    this.saveLearningStats(currentStats, uid);
    safeWriteItem(this.getUserStorageKey(STORAGE_BASE_KEYS.loginStreak, uid), currentStats.streak);
    safeWriteItem(this.getUserStorageKey(STORAGE_BASE_KEYS.dailyCoins, uid), currentStats.coins);

    return currentStats;
  },

  getStreak(userId) {
    const uid = this.getCurrentUserId(userId);
    const stats = this.getLearningStats(uid);
    return stats.streak;
  },

  getLoginStreak(userId) {
    return this.getStreak(userId);
  },

  getCoins(userId) {
    const uid = this.getCurrentUserId(userId);
    const stats = this.getLearningStats(uid);
    const balance = this.getCoinBalance(uid);
    const lastCoinDate = stats.coins?.lastCoinDate || stats.streak?.lastCoinDate || null;
    return stats.coins || {
      balance,
      coinsBalance: balance,
      lastCoinDate,
      lastCoinAwardDate: lastCoinDate,
      awardedToday: this.isTodayCoinEarned(uid)
    };
  },

  getCoinBalance(userId) {
    const uid = this.getCurrentUserId(userId);
    const stats = this.getLearningStats(uid);
    if (stats.coins && typeof stats.coins.balance === 'number') return stats.coins.balance;
    if (stats.coins && typeof stats.coins.coinsBalance === 'number') return stats.coins.coinsBalance;
    if (stats.streak && typeof stats.streak.coins === 'number') return stats.streak.coins;
    if (stats.streak && typeof stats.streak.coinsBalance === 'number') return stats.streak.coinsBalance;
    return 0;
  },

  isTodayCoinEarned(userId, dateStr) {
    const uid = this.getCurrentUserId(userId);
    const stats = this.getLearningStats(uid);
    const todayStr = dateStr ? toLocalCalendarDate(dateStr) : toLocalCalendarDate(new Date());
    const lastDate = stats.coins?.lastCoinDate
      || stats.coins?.lastCoinAwardDate
      || stats.streak?.lastCoinDate
      || stats.streak?.lastCoinAwardDate;
    return lastDate === todayStr;
  },

  addRecentActivity(activityObj, userId) {
    const uid = this.getCurrentUserId(userId);
    const stats = this.getLearningStats(uid);
    const now = activityObj?.timestamp || Date.now();
    const entry = {
      id: `act_${now}`,
      type: activityObj?.type || 'opened',
      title: activityObj?.title || 'Action',
      detail: activityObj?.detail || '',
      timestamp: now,
      date: new Date(now).toISOString()
    };
    stats.recentActivity = [entry, ...(stats.recentActivity || [])].slice(0, MAX_RECENT_ACTIVITY);
    return this.saveLearningStats(stats, uid);
  },

  // ---------------------------------------------------------------------------
  // Unified Library + Article + Notes Compatibility Helpers
  // ---------------------------------------------------------------------------
  getTopic(id) {
    return getTopicById(id);
  },

  getAllLibraryItems(userId) {
    const uid = this.getCurrentUserId(userId);
    const uploads = this.getUploads(uid).map(u => ({
      id: u.id,
      title: u.title,
      category: 'My Content',
      tag: 'Uploaded',
      readTime: u.readTime || '5 min',
      desc: u.desc || 'Your uploaded document.',
      excerpt: u.excerpt || (u.plainText ? `${u.plainText.substring(0, 120)}...` : 'Original document preserved.'),
      isUpload: true
    }));
    return [...TOPICS_LIST, ...uploads];
  },

  getArticle(id, userId) {
    const curated = getArticleById(id);
    if (curated) return curated;

    const uid = this.getCurrentUserId(userId);
    const upload = this.getUploadById(id, uid);
    if (!upload) return null;

    if (upload.isReadable === false || !upload.content || !upload.content.trim()) {
      return {
        id: upload.id,
        title: upload.title,
        category: 'My Content',
        desc: 'Unable to extract readable content from this file.',
        sections: [{ id: 'content', title: 'Content' }],
        content: '<div class="empty-state"><p>This file type can be uploaded, but READX cannot extract readable content from it yet.</p></div>',
        isUpload: true
      };
    }

    const raw = upload.content.trim();
    const formattedContent = raw.startsWith('<')
      ? raw
      : `<p>${raw.replace(/\n\n+/g, '</p><p>').replace(/\n/g, '<br>')}</p>`;

    return {
      id: upload.id,
      title: upload.title,
      category: 'My Content',
      desc: upload.desc || 'Your uploaded document.',
      sections: [{ id: 'content', title: 'Content' }],
      content: formattedContent,
      isUpload: true
    };
  },

  getNotesStorageKey(type, id) {
    return `readx_notes_${type}_${sanitizeNotesKeySegment(id)}`;
  },

  getLocalNotes(type, id) {
    if (!type || !id) return [];
    const key = this.getNotesStorageKey(type, id);
    const parsed = safeReadItem(key, []);
    if (Array.isArray(parsed)) return parsed;
    if (parsed && typeof parsed === 'object' && parsed.text && parsed.text.trim()) {
      return [{
        id: `note_${parsed.savedAt || Date.now()}`,
        text: parsed.text,
        createdAt: parsed.savedAt || Date.now(),
        updatedAt: parsed.savedAt || Date.now()
      }];
    }
    return [];
  },

  saveLocalNotes(type, id, notes) {
    if (!type || !id) return { ok: false };
    const key = this.getNotesStorageKey(type, id);
    if (!Array.isArray(notes) || notes.length === 0) {
      if (hasLocalStorage()) {
        try { localStorage.removeItem(key); } catch (e) {}
      }
      return { ok: true };
    }
    return safeWriteItem(key, notes);
  }
};
