// src/context/AccessibilityContext.jsx
// React Context for ReadX Mode and Dyslexia Personalization Settings
// Follows strict isolation rules: prevents reading fonts from leaking to navbar/buttons.

import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from './AuthContext.jsx';

const AccessibilityContext = createContext(null);

export const READING_WIDTH_MAP = {
  narrow: '55ch',
  comfortable: '70ch',
  wide: '100ch'
};

export const VALID_THEMES = ['dark', 'cream', 'light'];

export const DEFAULT_SETTINGS = {
  textSize: 18,
  letterSpacing: 0.05,
  wordSpacing: 0.12,
  lineHeight: 1.8,
  readingWidth: 'comfortable',
  fontFamily: "'OpenDyslexic', 'Lexend', sans-serif",
  theme: 'cream',
  readingFocus: false,
  rulerEnabled: false
};

const LEGACY_KEYS = {
  mode: 'readx-dyslexia-mode',
  settings: 'readx-accessibility-settings',
  ruler: 'readxRulerEnabled',
  focus: 'readxFocusEnabled'
};

function getScopedModeKey(userId) {
  return `readx_user_${userId}_dyslexia_mode`;
}

function getScopedSettingsKey(userId) {
  return `readx_user_${userId}_accessibility_settings`;
}

function getLegacyUserSettingsKey(userId) {
  return `readx_user_${userId}_settings`;
}

function normalizeTheme(theme) {
  if (theme === 'warm' || theme === 'cream') return 'cream';
  if (theme === 'dark' || theme === 'light') return theme;
  return DEFAULT_SETTINGS.theme;
}

function normalizeReadingWidth(width) {
  if (width && Object.prototype.hasOwnProperty.call(READING_WIDTH_MAP, width)) {
    return width;
  }
  return DEFAULT_SETTINGS.readingWidth;
}

function clampNumber(val, min, max, fallback) {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function normalizeSettings(raw) {
  const merged = { ...DEFAULT_SETTINGS, ...(raw || {}) };
  return {
    textSize: clampNumber(merged.textSize, 14, 28, DEFAULT_SETTINGS.textSize),
    letterSpacing: clampNumber(merged.letterSpacing, 0, 0.25, DEFAULT_SETTINGS.letterSpacing),
    wordSpacing: clampNumber(merged.wordSpacing, 0, 0.4, DEFAULT_SETTINGS.wordSpacing),
    lineHeight: clampNumber(merged.lineHeight, 1.2, 2.5, DEFAULT_SETTINGS.lineHeight),
    readingWidth: normalizeReadingWidth(merged.readingWidth),
    fontFamily: typeof merged.fontFamily === 'string' && merged.fontFamily.trim()
      ? merged.fontFamily
      : DEFAULT_SETTINGS.fontFamily,
    theme: normalizeTheme(merged.theme),
    readingFocus: Boolean(merged.readingFocus),
    rulerEnabled: Boolean(merged.rulerEnabled)
  };
}

function loadUserMode(userId) {
  try {
    const scoped = localStorage.getItem(getScopedModeKey(userId));
    if (scoped !== null) return scoped === 'true';
    if (userId === 'usr_guest') {
      return localStorage.getItem(LEGACY_KEYS.mode) === 'true';
    }
  } catch (e) {}
  return false;
}

function loadUserSettings(userId) {
  try {
    const scopedRaw = localStorage.getItem(getScopedSettingsKey(userId));
    if (scopedRaw) {
      return normalizeSettings(JSON.parse(scopedRaw));
    }
    const legacyUserRaw = localStorage.getItem(getLegacyUserSettingsKey(userId));
    if (legacyUserRaw) {
      return normalizeSettings(JSON.parse(legacyUserRaw));
    }
    if (userId === 'usr_guest') {
      const legacyGlobalRaw = localStorage.getItem(LEGACY_KEYS.settings);
      if (legacyGlobalRaw) {
        return normalizeSettings(JSON.parse(legacyGlobalRaw));
      }
    }
  } catch (e) {}
  return { ...DEFAULT_SETTINGS };
}

export function AccessibilityProvider({ children }) {
  const { currentUser } = useAuth();
  const userId = currentUser?.id || 'usr_guest';

  const [isReadXMode, setIsReadXModeState] = useState(() => loadUserMode(userId));
  const [settings, setSettings] = useState(() => loadUserSettings(userId));
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  // Track which userId's state is currently loaded to avoid overwriting on user switch
  const loadedUserIdRef = useRef(userId);

  // Reload user-scoped settings whenever the active user changes
  useEffect(() => {
    if (loadedUserIdRef.current !== userId) {
      loadedUserIdRef.current = userId;
      setIsReadXModeState(loadUserMode(userId));
      setSettings(loadUserSettings(userId));
      setIsSettingsOpen(false);
    }
  }, [userId]);

  // Persist ReadX mode and sync document.body classes & attributes
  useEffect(() => {
    if (loadedUserIdRef.current === userId) {
      try {
        localStorage.setItem(getScopedModeKey(userId), String(isReadXMode));
        localStorage.setItem(LEGACY_KEYS.mode, String(isReadXMode));
      } catch (e) {}
    }

    const body = document.body;
    if (!body) return;

    if (isReadXMode) {
      body.classList.add('readx-dyslexia-active', 'dyslexia-mode');
      body.setAttribute('data-theme', normalizeTheme(settings.theme));
      body.setAttribute('data-focus', settings.readingFocus ? 'on' : 'off');
      body.setAttribute('data-ruler', settings.rulerEnabled ? 'on' : 'off');
      body.classList.toggle('ruler-active', Boolean(settings.rulerEnabled));
      body.classList.toggle('sentence-focus-active', Boolean(settings.readingFocus));
    } else {
      body.classList.remove('readx-dyslexia-active', 'dyslexia-mode', 'ruler-active', 'sentence-focus-active');
      body.removeAttribute('data-theme');
      body.removeAttribute('data-focus');
      body.removeAttribute('data-ruler');
      setIsSettingsOpen(false);
    }
  }, [isReadXMode, settings.theme, settings.readingFocus, settings.rulerEnabled, userId]);

  // Persist user-scoped settings and sync --readx-* CSS variables
  useEffect(() => {
    const normalized = normalizeSettings(settings);

    if (loadedUserIdRef.current === userId) {
      try {
        const serialized = JSON.stringify(normalized);
        localStorage.setItem(getScopedSettingsKey(userId), serialized);
        localStorage.setItem(getLegacyUserSettingsKey(userId), serialized);
        localStorage.setItem(LEGACY_KEYS.settings, serialized);
        localStorage.setItem(LEGACY_KEYS.ruler, String(normalized.rulerEnabled));
        localStorage.setItem(LEGACY_KEYS.focus, String(normalized.readingFocus));
      } catch (e) {}
    }

    const widthValue = READING_WIDTH_MAP[normalized.readingWidth] || READING_WIDTH_MAP.comfortable;
    const root = document.documentElement;
    if (root) {
      // Standard --readx-* CSS variables
      root.style.setProperty('--readx-font', normalized.fontFamily);
      root.style.setProperty('--readx-font-size', `${normalized.textSize}px`);
      root.style.setProperty('--readx-letter-spacing', `${normalized.letterSpacing}em`);
      root.style.setProperty('--readx-word-spacing', `${normalized.wordSpacing}em`);
      root.style.setProperty('--readx-line-height', String(normalized.lineHeight));
      root.style.setProperty('--readx-max-width', widthValue);
      root.style.setProperty('--readx-reading-width', widthValue);

      // Compatibility aliases for legacy ReadX stylesheets
      root.style.setProperty('--user-font-family', normalized.fontFamily);
      root.style.setProperty('--user-font-size', `${normalized.textSize}px`);
      root.style.setProperty('--user-letter-spacing', `${normalized.letterSpacing}em`);
      root.style.setProperty('--user-word-spacing', `${normalized.wordSpacing}em`);
      root.style.setProperty('--user-line-height', String(normalized.lineHeight));
      root.style.setProperty('--user-reading-width', widthValue);
    }
  }, [settings, userId]);

  const setReadXMode = useCallback((nextValue) => {
    setIsReadXModeState(Boolean(nextValue));
  }, []);

  const toggleReadXMode = useCallback(() => {
    setIsReadXModeState(prev => !prev);
  }, []);

  const updateSetting = useCallback((key, value) => {
    setSettings(prev => normalizeSettings({
      ...prev,
      [key]: value
    }));
  }, []);

  const resetSettings = useCallback(() => {
    setSettings({ ...DEFAULT_SETTINGS });
  }, []);

  const openSettings = useCallback(() => {
    if (!isReadXMode) return;
    setIsSettingsOpen(true);
  }, [isReadXMode]);

  const closeSettings = useCallback(() => {
    setIsSettingsOpen(false);
  }, []);

  const toggleSettings = useCallback(() => {
    if (!isReadXMode) return;
    setIsSettingsOpen(prev => !prev);
  }, [isReadXMode]);

  return (
    <AccessibilityContext.Provider
      value={{
        userId,
        isReadXMode,
        setReadXMode,
        toggleReadXMode,
        settings,
        defaultSettings: DEFAULT_SETTINGS,
        readingWidthValue: READING_WIDTH_MAP[settings.readingWidth] || READING_WIDTH_MAP.comfortable,
        updateSetting,
        resetSettings,
        isSettingsOpen,
        openSettings,
        closeSettings,
        toggleSettings
      }}
    >
      {children}
    </AccessibilityContext.Provider>
  );
}

export function useAccessibility() {
  const context = useContext(AccessibilityContext);
  if (!context) {
    throw new Error('useAccessibility must be used within an AccessibilityProvider');
  }
  return context;
}
