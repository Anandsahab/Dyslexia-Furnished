// src/services/sessionStorageHelper.js
// Dependency-free session & user lookup helpers.
// Extracted to prevent circular ES module imports between authService, streakService, and storageService.

export const AUTH_STORAGE_KEYS = {
  USERS: 'readx-users',
  SESSION: 'readx-session',
  REMEMBER: 'readx-remember-me',
  CAPTCHA: 'readx-captcha-challenge',
  RESET: 'readx-reset-session',
  CURRENT_USER: 'readx-current-user',
  ACTIVE_USER: 'readx_active_user'
};

function safeReadStorage(storageObj, key) {
  try {
    if (!storageObj || typeof storageObj.getItem !== 'function') return null;
    return storageObj.getItem(key);
  } catch (e) {
    return null;
  }
}

function safeParseUser(raw) {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && parsed.id) {
      return parsed;
    }
    // Handle legacy plain userId string if stored in readx_active_user
    if (typeof parsed === 'string' && parsed.trim()) {
      return { id: parsed.trim() };
    }
  } catch (e) {
    if (raw.trim() && !raw.trim().startsWith('{') && !raw.trim().startsWith('[')) {
      return { id: raw.trim() };
    }
  }
  return null;
}

/**
 * Safely read the currently authenticated user object from Web Storage
 * without importing authService.
 * @returns {object|null}
 */
export function getStoredSessionUser() {
  const ls = typeof localStorage !== 'undefined' ? localStorage : null;
  const ss = typeof sessionStorage !== 'undefined' ? sessionStorage : null;

  const candidates = [
    safeReadStorage(ls, AUTH_STORAGE_KEYS.SESSION),
    safeReadStorage(ss, AUTH_STORAGE_KEYS.SESSION),
    safeReadStorage(ls, AUTH_STORAGE_KEYS.CURRENT_USER),
    safeReadStorage(ls, AUTH_STORAGE_KEYS.ACTIVE_USER)
  ];

  for (const raw of candidates) {
    const user = safeParseUser(raw);
    if (user) return user;
  }

  return null;
}

/**
 * Resolve explicit userId, or currently signed-in user's ID, or 'usr_guest'.
 * @param {string} [explicitUserId]
 * @returns {string}
 */
export function getCurrentUserId(explicitUserId) {
  if (explicitUserId) return String(explicitUserId);
  const user = getStoredSessionUser();
  if (user && user.id) return String(user.id);
  return 'usr_guest';
}
