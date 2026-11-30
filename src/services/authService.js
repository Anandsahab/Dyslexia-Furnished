// src/services/authService.js
// ReadX Authentication Service
// 100% interoperable with js/auth.js, localStorage/sessionStorage conventions, and window.ReadXAuth

import { streakService } from './streakService.js';

export const STORAGE_KEYS = {
  USERS: 'readx-users',
  SESSION: 'readx-session',
  REMEMBER: 'readx-remember-me',
  CAPTCHA: 'readx-captcha-challenge',
  RESET: 'readx-reset-session',
  CURRENT_USER: 'readx-current-user',
  ACTIVE_USER: 'readx_active_user'
};

const DEFAULT_USERS = [
  {
    id: 'usr_demo_1',
    name: 'Chaitanya Anand',
    email: 'chaitanya@readx.app',
    password: 'password123',
    joined: '2026-01-15',
    bio: 'Computer Science student · ReadX learner'
  },
  {
    id: 'usr_demo_2',
    name: 'Tanisha Awla',
    email: 'tanisha@readx.app',
    password: 'password123',
    joined: '2026-02-10',
    bio: 'Cognitive Science researcher · Assistive typography advocate'
  }
];

export const authService = {
  STORAGE_KEYS,

  /**
   * Seed default demo accounts into localStorage if not present, and sync profile
   */
  init() {
    if (typeof window === 'undefined') return;
    try {
      const existing = this.getUsers();
      if (!existing || existing.length === 0) {
        localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(DEFAULT_USERS));
      }
    } catch (e) {
      console.warn('authService: Unable to seed default users into localStorage', e);
    }

    const currentUser = this.getCurrentUser();
    const dataStore = typeof window !== 'undefined' ? window.ReadXData : null;
    if (currentUser && dataStore && typeof dataStore.saveProfile === 'function') {
      try {
        dataStore.saveProfile({
          name: currentUser.name,
          email: currentUser.email,
          joined: currentUser.joined || new Date().toISOString().split('T')[0],
          bio: currentUser.bio || 'ReadX Learner'
        }, currentUser.id);
      } catch (err) {}
    }
  },

  /**
   * Retrieve all registered users
   */
  getUsers() {
    if (typeof window === 'undefined') return DEFAULT_USERS;
    try {
      const data = localStorage.getItem(STORAGE_KEYS.USERS);
      return data ? JSON.parse(data) : [];
    } catch (e) {
      console.error('authService: Error parsing users from localStorage', e);
      return [];
    }
  },

  /**
   * Find a user by email (case-insensitive)
   */
  getUserByEmail(email) {
    if (!email) return null;
    const users = this.getUsers();
    const cleanEmail = String(email).trim().toLowerCase();
    return users.find(u => (u.email || '').toLowerCase() === cleanEmail) || null;
  },

  /**
   * Retrieve active session user from localStorage or sessionStorage
   */
  getCurrentUser() {
    if (typeof window === 'undefined') return null;
    try {
      const sessionLocal = localStorage.getItem(STORAGE_KEYS.SESSION);
      if (sessionLocal) return JSON.parse(sessionLocal);

      if (typeof sessionStorage !== 'undefined') {
        const sessionStore = sessionStorage.getItem(STORAGE_KEYS.SESSION);
        if (sessionStore) return JSON.parse(sessionStore);
      }

      const currentUser = localStorage.getItem(STORAGE_KEYS.CURRENT_USER);
      if (currentUser) return JSON.parse(currentUser);

      const activeUser = localStorage.getItem(STORAGE_KEYS.ACTIVE_USER);
      if (activeUser) return JSON.parse(activeUser);

      return null;
    } catch (e) {
      console.error('authService: Error retrieving current session', e);
      return null;
    }
  },

  /**
   * Check if current user is authenticated
   */
  isLoggedIn() {
    return !!this.getCurrentUser();
  },

  /**
   * Get user avatar initial
   */
  getAvatarInitial() {
    const user = this.getCurrentUser();
    if (!user) return 'R';
    const nameStr = String(user.name || user.email || '').trim();
    if (!nameStr) return 'R';
    return nameStr.charAt(0).toUpperCase();
  },

  /**
   * Internal helper to record login without duplicate streak/coin API calls
   */
  _recordLoginSafely(userId) {
    if (!userId) return;
    try {
      if (typeof window !== 'undefined' && window.ReadXData && typeof window.ReadXData.recordUserLogin === 'function') {
        // ReadXData.recordUserLogin already calculates local streak and makes POST /api/streak
        window.ReadXData.recordUserLogin(userId);
      } else {
        // Pure React environment: call streakService directly
        streakService.recordLogin(userId).catch(() => {});
      }
    } catch (e) {
      console.warn('authService: streak recording deferred', e);
    }
  },

  /**
   * Establish user session in localStorage or sessionStorage
   */
  createSession(user, rememberMe = true) {
    if (!user) return;
    const sessionData = {
      id: user.id,
      name: user.name,
      email: user.email,
      joined: user.joined,
      bio: user.bio || 'ReadX learner'
    };

    if (typeof window === 'undefined') return sessionData;

    try {
      if (rememberMe) {
        localStorage.setItem(STORAGE_KEYS.SESSION, JSON.stringify(sessionData));
        localStorage.setItem(STORAGE_KEYS.REMEMBER, 'true');
        localStorage.setItem(STORAGE_KEYS.CURRENT_USER, JSON.stringify(sessionData));
        localStorage.setItem(STORAGE_KEYS.ACTIVE_USER, JSON.stringify(sessionData));
        if (typeof sessionStorage !== 'undefined') {
          sessionStorage.removeItem(STORAGE_KEYS.SESSION);
        }
      } else {
        if (typeof sessionStorage !== 'undefined') {
          sessionStorage.setItem(STORAGE_KEYS.SESSION, JSON.stringify(sessionData));
        }
        localStorage.removeItem(STORAGE_KEYS.SESSION);
        localStorage.removeItem(STORAGE_KEYS.REMEMBER);
        localStorage.setItem(STORAGE_KEYS.CURRENT_USER, JSON.stringify(sessionData));
        localStorage.setItem(STORAGE_KEYS.ACTIVE_USER, JSON.stringify(sessionData));
      }

      if (typeof window !== 'undefined' && window.ReadXData && typeof window.ReadXData.saveProfile === 'function') {
        window.ReadXData.saveProfile(sessionData);
      }
    } catch (e) {
      console.error('authService: Error setting session', e);
    }

    return sessionData;
  },

  /**
   * Log in with credentials
   */
  login({ email, password, rememberMe = true }) {
    const cleanEmail = (email || '').trim().toLowerCase();
    const cleanPass = password || '';

    if (!cleanEmail || !cleanPass) {
      return { success: false, error: 'Please enter both your email and password.' };
    }

    const user = this.getUserByEmail(cleanEmail);
    if (!user || user.password !== cleanPass) {
      return { success: false, error: 'Incorrect email or password. Please check your credentials.' };
    }

    this.createSession(user, rememberMe);
    this._recordLoginSafely(user.id);

    return { success: true, user };
  },

  /**
   * Register a new user
   */
  signup({ name, email, password }) {
    const cleanName = (name || '').trim();
    const cleanEmail = (email || '').trim().toLowerCase();
    const cleanPass = password || '';

    if (!cleanName || cleanName.length < 2) {
      return { success: false, error: 'Please enter your full name (minimum 2 characters).' };
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!cleanEmail || !emailRegex.test(cleanEmail)) {
      return { success: false, error: 'Please enter a valid email address.' };
    }

    if (!cleanPass || cleanPass.length < 6) {
      return { success: false, error: 'Password must be at least 6 characters long.' };
    }

    const users = this.getUsers();
    if (users.some(u => (u.email || '').toLowerCase() === cleanEmail)) {
      return { success: false, error: 'An account with this email address already exists.' };
    }

    const newUser = {
      id: 'usr_' + Date.now(),
      name: cleanName,
      email: cleanEmail,
      password: cleanPass,
      joined: new Date().toISOString().split('T')[0],
      bio: 'ReadX learner'
    };

    users.push(newUser);
    try {
      localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(users));
    } catch (err) {
      return { success: false, error: 'Storage quota exceeded. Could not save user account.' };
    }

    this.createSession(newUser, true);
    this._recordLoginSafely(newUser.id);

    return { success: true, user: newUser };
  },

  /**
   * Update profile for current active user
   */
  updateCurrentUserProfile({ name, email, bio }) {
    const currentUser = this.getCurrentUser();
    if (!currentUser) return false;

    const users = this.getUsers();
    const idx = users.findIndex(u => u.id === currentUser.id || (u.email || '').toLowerCase() === (currentUser.email || '').toLowerCase());

    const updatedUser = {
      ...currentUser,
      name: (name || currentUser.name || '').trim(),
      email: (email || currentUser.email || '').trim().toLowerCase(),
      bio: bio !== undefined ? bio : currentUser.bio
    };

    if (idx !== -1) {
      users[idx] = {
        ...users[idx],
        name: updatedUser.name,
        email: updatedUser.email,
        bio: updatedUser.bio
      };
      try {
        localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(users));
      } catch (e) {}
    }

    const isRemembered = typeof localStorage !== 'undefined' && localStorage.getItem(STORAGE_KEYS.REMEMBER) === 'true';
    this.createSession(updatedUser, isRemembered);

    return updatedUser;
  },

  /**
   * Log out current session
   */
  logout({ redirectUrl = '/' } = {}) {
    try {
      localStorage.removeItem(STORAGE_KEYS.SESSION);
      localStorage.removeItem(STORAGE_KEYS.REMEMBER);
      localStorage.removeItem(STORAGE_KEYS.CURRENT_USER);
      localStorage.removeItem(STORAGE_KEYS.ACTIVE_USER);
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.removeItem(STORAGE_KEYS.SESSION);
      }
    } catch (e) {
      console.error('authService: Error logging out', e);
    }

    if (redirectUrl && typeof window !== 'undefined') {
      window.location.href = redirectUrl;
    }
  },

  /**
   * Guard protected pages
   */
  protectPage({ redirectUrl = '/login' } = {}) {
    if (!this.isLoggedIn()) {
      if (typeof window !== 'undefined') {
        const page = window.location.pathname.replace(/^\//, '') || '/';
        const search = window.location.search || '';
        const currentPath = page + search;
        const target = `${redirectUrl}?redirect=${encodeURIComponent(currentPath)}`;
        window.location.replace(target);
      }
      return false;
    }
    return true;
  },

  /**
   * Redirect authenticated user if visiting login / signup
   */
  redirectIfLoggedIn({ defaultUrl = '/' } = {}) {
    if (this.isLoggedIn() && typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const redirectTarget = params.get('redirect') || defaultUrl;
      const safeTarget = redirectTarget.startsWith('/') || !redirectTarget.includes('://')
        ? redirectTarget
        : defaultUrl;
      window.location.href = safeTarget;
      return true;
    }
    return false;
  },

  // ==========================================
  // CAPTCHA-BASED PASSWORD RESET FLOW
  // ==========================================

  /**
   * Step 1: Validate Email Address for password reset
   */
  verifyResetEmail(email) {
    const cleanEmail = (email || '').trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!cleanEmail || !emailRegex.test(cleanEmail)) {
      return { success: false, error: 'Please enter a valid email address.' };
    }

    const user = this.getUserByEmail(cleanEmail);
    if (!user) {
      return { success: false, error: 'No account found with this email address.' };
    }

    return {
      success: true,
      email: cleanEmail,
      name: user.name
    };
  },

  /**
   * Step 2: Generate dynamic CAPTCHA challenge
   */
  generateCaptchaChallenge() {
    const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }

    const captchaData = {
      code,
      expiresAt: Date.now() + 5 * 60 * 1000 // 5 minutes
    };

    if (typeof sessionStorage !== 'undefined') {
      try {
        sessionStorage.setItem(STORAGE_KEYS.CAPTCHA, JSON.stringify(captchaData));
      } catch (e) {}
    }

    return {
      captchaCode: code
    };
  },

  /**
   * Step 2b: Verify CAPTCHA Code
   */
  verifyCaptchaChallenge(inputCode, email) {
    const cleanEmail = (email || '').trim().toLowerCase();
    const cleanInput = String(inputCode || '').trim().toUpperCase();

    if (!cleanInput) {
      return { success: false, error: 'Please enter the verification code.' };
    }

    let captchaData = null;
    if (typeof sessionStorage !== 'undefined') {
      try {
        const raw = sessionStorage.getItem(STORAGE_KEYS.CAPTCHA);
        if (raw) captchaData = JSON.parse(raw);
      } catch (e) {}
    }

    if (!captchaData) {
      return { success: false, error: 'Verification code expired. Please refresh the code.' };
    }

    if (Date.now() > captchaData.expiresAt) {
      return { success: false, error: 'Verification code expired. Please refresh the code.' };
    }

    if (cleanInput !== captchaData.code.toUpperCase()) {
      return { success: false, error: 'Incorrect verification code. Please try again.' };
    }

    // Invalidate CAPTCHA immediately after successful verification
    if (typeof sessionStorage !== 'undefined') {
      try {
        sessionStorage.removeItem(STORAGE_KEYS.CAPTCHA);
      } catch (e) {}
    }

    // Create verified reset session
    const resetToken = 'rst_' + Date.now() + '_' + Math.random().toString(36).substring(2, 10);
    const resetSession = {
      email: cleanEmail,
      resetToken,
      expiresAt: Date.now() + 10 * 60 * 1000 // 10 minutes
    };

    if (typeof sessionStorage !== 'undefined') {
      try {
        sessionStorage.setItem(STORAGE_KEYS.RESET, JSON.stringify(resetSession));
      } catch (e) {}
    }

    return { success: true, resetToken, email: cleanEmail };
  },

  /**
   * Step 3: Update Password with verified session token
   */
  resetPasswordWithVerifiedSession({ email, newPassword, confirmPassword, resetToken }) {
    const cleanEmail = (email || '').trim().toLowerCase();
    const cleanPass = newPassword || '';
    const cleanConfirm = confirmPassword || '';

    if (!cleanPass || cleanPass.length < 6) {
      return { success: false, error: 'Password must be at least 6 characters long.' };
    }

    if (cleanPass !== cleanConfirm) {
      return { success: false, error: 'Passwords do not match. Please re-enter.' };
    }

    let session = null;
    if (typeof sessionStorage !== 'undefined') {
      try {
        const raw = sessionStorage.getItem(STORAGE_KEYS.RESET);
        if (raw) session = JSON.parse(raw);
      } catch (e) {}
    }

    if (!session || session.email !== cleanEmail) {
      return { success: false, error: 'Reset session is invalid or has expired. Please restart.' };
    }

    if (resetToken && session.resetToken !== resetToken) {
      return { success: false, error: 'Invalid reset authorization token.' };
    }

    if (Date.now() > session.expiresAt) {
      return { success: false, error: 'Reset session timed out. Please restart the reset process.' };
    }

    const users = this.getUsers();
    const userIndex = users.findIndex(u => (u.email || '').toLowerCase() === cleanEmail);

    if (userIndex === -1) {
      return { success: false, error: 'Account could not be found to update password.' };
    }

    users[userIndex].password = cleanPass;

    try {
      localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(users));
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.removeItem(STORAGE_KEYS.RESET);
      }
    } catch (e) {
      return { success: false, error: 'Storage error while saving updated password.' };
    }

    return { success: true, email: cleanEmail };
  }
};

// Seed demo accounts and sync on execution
authService.init();

// Maintain 100% interoperability with window.ReadXAuth
if (typeof window !== 'undefined') {
  window.ReadXAuth = authService;
}
