// src/components/layout/AppLayout.jsx
// Core Layout Shell wrapping all ReadX routes with Navbar, Footer, and Outlet

import React, { useState, useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Navbar } from './Navbar.jsx';
import { Footer } from './Footer.jsx';
import { ReadingRuler } from '../common/ReadingRuler.jsx';
import styles from './AppLayout.module.css';

export function AppLayout() {
  const location = useLocation();
  const [initialLoading, setInitialLoading] = useState(true);

  // Initial loader simulation matching ReadX UX
  useEffect(() => {
    const timer = setTimeout(() => {
      setInitialLoading(false);
    }, 450);
    return () => clearTimeout(timer);
  }, []);

  // Scroll to top upon route change
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  return (
    <div className={styles.layout}>
      {/* Global Brand Lettermark Loader */}
      <div className={`rx-loader ${!initialLoading ? 'loaded' : ''}`} aria-hidden={!initialLoading}>
        <div className="rx-loader-inner">
          <span className="rx-lettermark">R<span className="rx-accent">x</span></span>
          <div className="rx-glow-bar" />
        </div>
      </div>

      <Navbar />

      <main className={styles.main}>
        <Outlet />
      </main>

      <Footer />

      {/* Single Global Reading Ruler Overlay */}
      <ReadingRuler />
    </div>
  );
}
