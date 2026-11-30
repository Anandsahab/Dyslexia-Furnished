// src/components/layout/Footer.jsx
// ReadX Shared Site Footer Component

import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import styles from './Footer.module.css';

export function Footer() {
  const { isLoggedIn, logout } = useAuth();

  return (
    <footer className={styles.footer}>
      <div className="container">
        <div className={styles.grid}>
          {/* Brand info */}
          <div className={styles.brand}>
            <div className={styles.logo}>READX</div>
            <p className={styles.tagline}>
              Assistive reading platform for personalized digital learning and neurodivergent accessibility.
            </p>
          </div>

          {/* Product links */}
          <div className={styles.col}>
            <span className={styles.colLabel}>Product</span>
            <Link to="/library" className={styles.link}>Library</Link>
            <Link to="/upload" className={styles.link}>My Content</Link>
            <Link to="/practice" className={styles.link}>Practice</Link>
          </div>

          {/* Account links */}
          <div className={styles.col}>
            <span className={styles.colLabel}>Account</span>
            {isLoggedIn ? (
              <>
                <Link to="/profile" className={styles.link}>Profile & Dashboard</Link>
                <button type="button" onClick={logout} className={styles.link} style={{ textAlign: 'left' }}>
                  Log Out
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className={styles.link}>Login</Link>
                <Link to="/signup" className={styles.link}>Sign Up</Link>
              </>
            )}
            <Link to="/" className={styles.link}>Home</Link>
          </div>
        </div>

        {/* Bottom bar */}
        <div className={styles.bottom}>
          <span>&copy; {new Date().getFullYear()} ReadX. All rights reserved.</span>
          <span>Designed for Accessibility & Focus</span>
        </div>
      </div>
    </footer>
  );
}
