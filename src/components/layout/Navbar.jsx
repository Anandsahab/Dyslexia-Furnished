// src/components/layout/Navbar.jsx
// Main ReadX Application Header & Accessibility Controller

import React, { useState, useEffect, useRef } from 'react';
import { NavLink, Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { useAccessibility } from '../../context/AccessibilityContext.jsx';
import styles from './Navbar.module.css';
import logoImg from '../../assets/readx-logo.png';

const FONT_OPTIONS = [
  { label: 'OpenDyslexic', value: "'OpenDyslexic', 'Lexend', sans-serif" },
  { label: 'Lexend', value: "'Lexend', sans-serif" },
  { label: 'Inter', value: "'Inter', sans-serif" }
];

const WIDTH_OPTIONS = [
  { label: 'Narrow', value: 'narrow', hint: '55ch' },
  { label: 'Comfortable', value: 'comfortable', hint: '70ch' },
  { label: 'Wide', value: 'wide', hint: '100ch' }
];

const THEME_OPTIONS = [
  { label: 'Dark', value: 'dark', swatch: '#141612' },
  { label: 'Cream', value: 'cream', swatch: '#F5F1E6' },
  { label: 'Light', value: 'light', swatch: '#FAFAF8' }
];

export function Navbar() {
  const location = useLocation();
  const { isLoggedIn, currentUser, getAvatarInitial } = useAuth();
  const {
    isReadXMode,
    toggleReadXMode,
    isSettingsOpen,
    toggleSettings,
    closeSettings,
    settings,
    updateSetting,
    resetSettings
  } = useAccessibility();

  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const popoverRef = useRef(null);
  const settingsBtnRef = useRef(null);
  const mobileMenuRef = useRef(null);
  const mobileToggleRef = useRef(null);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 15);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Close mobile navigation menu on route change
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  // Close settings popover or mobile menu on outside click & Escape key
  useEffect(() => {
    const handleDocumentMouseDown = (e) => {
      if (
        isSettingsOpen &&
        popoverRef.current &&
        !popoverRef.current.contains(e.target) &&
        settingsBtnRef.current &&
        !settingsBtnRef.current.contains(e.target)
      ) {
        closeSettings();
      }

      if (
        mobileMenuOpen &&
        mobileMenuRef.current &&
        !mobileMenuRef.current.contains(e.target) &&
        mobileToggleRef.current &&
        !mobileToggleRef.current.contains(e.target)
      ) {
        setMobileMenuOpen(false);
      }
    };

    const handleKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      if (isSettingsOpen) {
        closeSettings();
        settingsBtnRef.current?.focus();
      } else if (mobileMenuOpen) {
        setMobileMenuOpen(false);
        mobileToggleRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handleDocumentMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleDocumentMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isSettingsOpen, mobileMenuOpen, closeSettings]);

  const handleNavLinkClick = () => {
    setMobileMenuOpen(false);
  };

  const adjustFontSize = (delta) => {
    const nextSize = Math.min(28, Math.max(14, Number(settings.textSize) + delta));
    updateSetting('textSize', nextSize);
  };

  return (
    <nav className={`${styles.navbar} ${isScrolled ? styles.scrolled : ''}`} aria-label="Main navigation">
      <div className={`container ${styles.container}`}>
        {/* Brand Logo */}
        <Link to="/" className={styles.logo} onClick={handleNavLinkClick}>
          <img src={logoImg} alt="ReadX Logo" className={styles.logoImg} />
          <span>READX</span>
        </Link>

        {/* Desktop & Responsive Mobile Navigation Links */}
        <div
          id="primary-navigation-menu"
          ref={mobileMenuRef}
          className={`${styles.navLinks} ${mobileMenuOpen ? styles.mobileOpen : ''}`}
        >
          <NavLink
            to="/"
            end
            onClick={handleNavLinkClick}
            className={({ isActive }) => `${styles.navLink} ${isActive ? styles.active : ''}`}
          >
            Home
          </NavLink>
          <NavLink
            to="/library"
            onClick={handleNavLinkClick}
            className={({ isActive }) => `${styles.navLink} ${isActive ? styles.active : ''}`}
          >
            Library
          </NavLink>
          <NavLink
            to="/upload"
            onClick={handleNavLinkClick}
            className={({ isActive }) => `${styles.navLink} ${isActive ? styles.active : ''}`}
          >
            My Content
          </NavLink>
          <NavLink
            to="/practice"
            onClick={handleNavLinkClick}
            className={({ isActive }) => `${styles.navLink} ${isActive ? styles.active : ''}`}
          >
            Practice
          </NavLink>
        </div>

        {/* Actions & Accessibility */}
        <div className={styles.navActions}>
          {/* ReadX Assistive Mode Toggle Button */}
          <button
            type="button"
            className={`${styles.readxToggleBtn} ${isReadXMode ? styles.active : ''}`}
            onClick={toggleReadXMode}
            aria-pressed={isReadXMode}
            title="Toggle ReadX Assistive Reading Mode"
          >
            <span className={styles.toggleIconWrapper} aria-hidden="true">
              {isReadXMode ? (
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              ) : (
                <span style={{ fontSize: '10px', lineHeight: 1 }}>Aa</span>
              )}
            </span>
            <span>ReadX Mode</span>
          </button>

          {/* Quick Accessibility Settings Button (visible when ReadX Mode is on) */}
          {isReadXMode && (
            <button
              ref={settingsBtnRef}
              type="button"
              className={`${styles.settingsBtn} ${isSettingsOpen ? styles.settingsBtnActive : ''}`}
              onClick={toggleSettings}
              aria-label="Reading accessibility settings"
              aria-expanded={isSettingsOpen}
              aria-haspopup="dialog"
              aria-controls="accessibility-settings-popover"
              title="Personalize reading settings"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
              </svg>
            </button>
          )}

          {/* Accessibility Settings Popover */}
          {isReadXMode && isSettingsOpen && (
            <div
              id="accessibility-settings-popover"
              ref={popoverRef}
              className={styles.settingsPopover}
              role="dialog"
              aria-label="Personalize your reading"
            >
              <div className={styles.popoverHeader}>
                <div>
                  <h3 className={styles.popoverTitle}>Personalize your reading</h3>
                  <p className={styles.popoverSubtitle}>
                    Adjust the experience to what feels comfortable for you.
                  </p>
                </div>
                <button
                  type="button"
                  className={styles.popoverCloseBtn}
                  onClick={() => {
                    closeSettings();
                    settingsBtnRef.current?.focus();
                  }}
                  aria-label="Close accessibility settings"
                >
                  &times;
                </button>
              </div>

              <div className={styles.popoverSectionLabel}>TYPOGRAPHY</div>

              {/* Font Size Controls */}
              <div className={styles.controlGroup}>
                <div className={styles.controlLabelRow}>
                  <label htmlFor="readx-font-size">Font Size</label>
                  <span className={styles.controlValue}>{settings.textSize}px</span>
                </div>
                <div className={styles.stepperSliderRow}>
                  <button
                    type="button"
                    className={styles.stepBtn}
                    onClick={() => adjustFontSize(-1)}
                    disabled={settings.textSize <= 14}
                    aria-label="Decrease font size"
                  >
                    &minus;
                  </button>
                  <input
                    id="readx-font-size"
                    type="range"
                    className={styles.rangeInput}
                    min={14}
                    max={28}
                    step={1}
                    value={settings.textSize}
                    onChange={(e) => updateSetting('textSize', parseInt(e.target.value, 10))}
                  />
                  <button
                    type="button"
                    className={styles.stepBtn}
                    onClick={() => adjustFontSize(1)}
                    disabled={settings.textSize >= 28}
                    aria-label="Increase font size"
                  >
                    +
                  </button>
                </div>
              </div>

              {/* Letter Spacing */}
              <div className={styles.controlGroup}>
                <div className={styles.controlLabelRow}>
                  <label htmlFor="readx-letter-spacing">Letter Spacing</label>
                  <span className={styles.controlValue}>
                    {Number(settings.letterSpacing).toFixed(2)}em
                  </span>
                </div>
                <input
                  id="readx-letter-spacing"
                  type="range"
                  className={styles.rangeInput}
                  min={0}
                  max={0.2}
                  step={0.01}
                  value={settings.letterSpacing}
                  onChange={(e) => updateSetting('letterSpacing', parseFloat(e.target.value))}
                />
              </div>

              {/* Word Spacing */}
              <div className={styles.controlGroup}>
                <div className={styles.controlLabelRow}>
                  <label htmlFor="readx-word-spacing">Word Spacing</label>
                  <span className={styles.controlValue}>
                    {Number(settings.wordSpacing).toFixed(2)}em
                  </span>
                </div>
                <input
                  id="readx-word-spacing"
                  type="range"
                  className={styles.rangeInput}
                  min={0}
                  max={0.3}
                  step={0.02}
                  value={settings.wordSpacing}
                  onChange={(e) => updateSetting('wordSpacing', parseFloat(e.target.value))}
                />
              </div>

              {/* Line Height */}
              <div className={styles.controlGroup}>
                <div className={styles.controlLabelRow}>
                  <label htmlFor="readx-line-height">Line Height</label>
                  <span className={styles.controlValue}>
                    {Number(settings.lineHeight).toFixed(1)}
                  </span>
                </div>
                <input
                  id="readx-line-height"
                  type="range"
                  className={styles.rangeInput}
                  min={1.2}
                  max={2.5}
                  step={0.1}
                  value={settings.lineHeight}
                  onChange={(e) => updateSetting('lineHeight', parseFloat(e.target.value))}
                />
              </div>

              {/* Font Family */}
              <div className={styles.controlGroup}>
                <span className={styles.controlTitle}>Font Family</span>
                <div className={styles.segmentedControl} role="group" aria-label="Font Family">
                  {FONT_OPTIONS.map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      className={`${styles.segBtn} ${settings.fontFamily === opt.value ? styles.segBtnActive : ''}`}
                      onClick={() => updateSetting('fontFamily', opt.value)}
                      aria-pressed={settings.fontFamily === opt.value}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className={styles.popoverDivider} />

              <div className={styles.popoverSectionLabel}>LAYOUT &amp; APPEARANCE</div>

              {/* Reading Width */}
              <div className={styles.controlGroup}>
                <span className={styles.controlTitle}>Reading Width</span>
                <div className={styles.segmentedControl} role="group" aria-label="Reading Width">
                  {WIDTH_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      className={`${styles.segBtn} ${settings.readingWidth === opt.value ? styles.segBtnActive : ''}`}
                      onClick={() => updateSetting('readingWidth', opt.value)}
                      aria-pressed={settings.readingWidth === opt.value}
                      title={`${opt.label} (${opt.hint})`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Theme Selection */}
              <div className={styles.controlGroup}>
                <span className={styles.controlTitle}>Theme / Contrast</span>
                <div className={styles.segmentedControl} role="group" aria-label="Theme">
                  {THEME_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      className={`${styles.segBtn} ${styles.themeSegBtn} ${settings.theme === opt.value ? styles.segBtnActive : ''}`}
                      onClick={() => updateSetting('theme', opt.value)}
                      aria-pressed={settings.theme === opt.value}
                    >
                      <span
                        className={styles.themeSwatchDot}
                        style={{ backgroundColor: opt.swatch }}
                        aria-hidden="true"
                      />
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className={styles.popoverDivider} />

              <div className={styles.popoverSectionLabel}>FOCUS &amp; GUIDES</div>

              {/* Focus Mode Toggle */}
              <div className={styles.switchRow}>
                <label htmlFor="readx-focus-mode" className={styles.switchLabel}>
                  Sentence Focus Mode
                </label>
                <label className={styles.toggleSwitch}>
                  <input
                    id="readx-focus-mode"
                    type="checkbox"
                    role="switch"
                    aria-checked={Boolean(settings.readingFocus)}
                    checked={Boolean(settings.readingFocus)}
                    onChange={(e) => updateSetting('readingFocus', e.target.checked)}
                  />
                  <span className={styles.toggleSlider} />
                </label>
              </div>

              {/* Reading Ruler Toggle */}
              <div className={styles.switchRow}>
                <label htmlFor="readx-ruler-mode" className={styles.switchLabel}>
                  Reading Guide Ruler
                </label>
                <label className={styles.toggleSwitch}>
                  <input
                    id="readx-ruler-mode"
                    type="checkbox"
                    role="switch"
                    aria-checked={Boolean(settings.rulerEnabled)}
                    checked={Boolean(settings.rulerEnabled)}
                    onChange={(e) => updateSetting('rulerEnabled', e.target.checked)}
                  />
                  <span className={styles.toggleSlider} />
                </label>
              </div>

              {/* Reset Settings */}
              <button
                type="button"
                className={styles.resetBtn}
                onClick={resetSettings}
              >
                Reset to recommended
              </button>
            </div>
          )}

          {/* User Auth Portal / Avatar */}
          {isLoggedIn ? (
            <Link
              to="/profile"
              className={styles.avatarPill}
              title={`Profile (${currentUser?.name || currentUser?.email || 'User'})`}
              aria-label="Profile"
            >
              {getAvatarInitial()}
            </Link>
          ) : (
            <Link to="/login" className={styles.loginBtn}>
              Login
            </Link>
          )}

          {/* Mobile hamburger */}
          <button
            ref={mobileToggleRef}
            type="button"
            className={`${styles.mobileToggle} ${mobileMenuOpen ? styles.open : ''}`}
            onClick={() => setMobileMenuOpen(prev => !prev)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            aria-controls="primary-navigation-menu"
          >
            <span />
            <span />
            <span />
          </button>
        </div>
      </div>
    </nav>
  );
}
