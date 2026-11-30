// src/components/layout/Navbar.jsx
// Main ReadX Application Header & Accessibility Controller

import React, { useState, useEffect } from 'react';
import { NavLink, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { useAccessibility } from '../../context/AccessibilityContext.jsx';
import styles from './Navbar.module.css';
import logoImg from '../../assets/readx-logo.png';

export function Navbar() {
  const { isLoggedIn, currentUser, getAvatarInitial } = useAuth();
  const {
    isReadXMode,
    toggleReadXMode,
    isSettingsOpen,
    toggleSettings,
    settings,
    updateSetting,
    resetSettings
  } = useAccessibility();

  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 15);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <nav className={`${styles.navbar} ${isScrolled ? styles.scrolled : ''}`}>
      <div className={`container ${styles.container}`}>
        {/* Brand Logo */}
        <Link to="/" className={styles.logo}>
          <img src={logoImg} alt="ReadX Logo" className={styles.logoImg} />
          <span>READX</span>
        </Link>

        {/* Desktop Navigation Links */}
        <div className={styles.navLinks}>
          <NavLink to="/" end className={({ isActive }) => `${styles.navLink} ${isActive ? styles.active : ''}`}>
            Home
          </NavLink>
          <NavLink to="/library" className={({ isActive }) => `${styles.navLink} ${isActive ? styles.active : ''}`}>
            Library
          </NavLink>
          <NavLink to="/upload" className={({ isActive }) => `${styles.navLink} ${isActive ? styles.active : ''}`}>
            My Content
          </NavLink>
          <NavLink to="/practice" className={({ isActive }) => `${styles.navLink} ${isActive ? styles.active : ''}`}>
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
            <span className={styles.toggleIconWrapper}>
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
              type="button"
              className={styles.settingsBtn}
              onClick={toggleSettings}
              aria-label="Reading accessibility settings"
              title="Personalize reading settings"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
              </svg>
            </button>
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
            type="button"
            className={styles.mobileToggle}
            onClick={() => setMobileMenuOpen(prev => !prev)}
            aria-label="Toggle navigation menu"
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
