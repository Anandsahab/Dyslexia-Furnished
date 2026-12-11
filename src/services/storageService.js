// src/services/storageService.js
// React-compatible user-scoped localStorage persistence service.
// 100% interoperable with legacy ReadXData (js/data.js), upload.js, and notes.js key formats.

import { authService } from './authService.js';
import { TOPICS_LIST, getTopicById } from '../data/topicsData.js';
import { getArticleById } from '../data/articlesData.js';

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

function toLocalCalendarDate(d = new Date()) {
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

export const storageService = {
  STORAGE_BASE_KEYS,

  getCurrentUserId(explicitUserId) {
    if (explicitUserId) return String(explicitUserId);
    try {
      const user = authService.getCurrentUser();
      if (user && user.id) return String(user.id);
    } catch (e) {}
    return 'usr_guest';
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

    const current = authService.getCurrentUser();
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

    if (featureName === 'readAloud') {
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
    }

    stats.recentActivity = recent.slice(0, MAX_RECENT_ACTIVITY);
    return this.saveLearningStats(stats, uid);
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
