// src/context/AccessibilityContext.jsx
// React Context for ReadX Mode and Dyslexia Personalization Settings
// Follows strict isolation rules: prevents reading fonts from leaking to navbar/buttons.

import React, { createContext, useContext, useState, useEffect } from 'react';

const AccessibilityContext = createContext(null);

const DEFAULT_SETTINGS = {
  textSize: 18,
  letterSpacing: 0.05,
  wordSpacing: 0.12,
  lineHeight: 1.8,
  fontFamily: "'OpenDyslexic', 'Lexend', sans-serif",
  theme: 'warm',
  readingFocus: false,
  rulerEnabled: false
};

export function AccessibilityProvider({ children }) {
  const [isReadXMode, setIsReadXMode] = useState(() => {
    try {
      return localStorage.getItem('readx-dyslexia-mode') === 'true';
    } catch (e) {
      return false;
    }
  });

  const [settings, setSettings] = useState(() => {
    try {
      const saved = localStorage.getItem('readx-accessibility-settings');
      return saved ? { ...DEFAULT_SETTINGS, ...JSON.parse(saved) } : DEFAULT_SETTINGS;
    } catch (e) {
      return DEFAULT_SETTINGS;
    }
  });

  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  // Apply or remove body class when ReadX mode changes
  useEffect(() => {
    try {
      localStorage.setItem('readx-dyslexia-mode', String(isReadXMode));
    } catch (e) {}

    if (isReadXMode) {
      document.body.classList.add('readx-dyslexia-active');
      document.body.classList.add('dyslexia-mode');
    } else {
      document.body.classList.remove('readx-dyslexia-active');
      document.body.classList.remove('dyslexia-mode');
      setIsSettingsOpen(false);
    }
  }, [isReadXMode]);

  // Persist settings changes and update reading CSS variables safely
  useEffect(() => {
    try {
      localStorage.setItem('readx-accessibility-settings', JSON.stringify(settings));
    } catch (e) {}

    // Apply reader variables strictly scoped without modifying root non-reader fonts
    const root = document.documentElement;
    root.style.setProperty('--readx-font', settings.fontFamily);
    root.style.setProperty('--readx-font-size', `${settings.textSize}px`);
    root.style.setProperty('--readx-letter-spacing', `${settings.letterSpacing}em`);
    root.style.setProperty('--readx-word-spacing', `${settings.wordSpacing}em`);
    root.style.setProperty('--readx-line-height', String(settings.lineHeight));
  }, [settings]);

  const toggleReadXMode = () => {
    setIsReadXMode(prev => !prev);
  };

  const updateSetting = (key, value) => {
    setSettings(prev => ({
      ...prev,
      [key]: value
    }));
  };

  const resetSettings = () => {
    setSettings(DEFAULT_SETTINGS);
  };

  const toggleSettings = () => {
    if (!isReadXMode) return;
    setIsSettingsOpen(prev => !prev);
  };

  return (
    <AccessibilityContext.Provider
      value={{
        isReadXMode,
        toggleReadXMode,
        settings,
        updateSetting,
        resetSettings,
        isSettingsOpen,
        toggleSettings,
        closeSettings: () => setIsSettingsOpen(false)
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
