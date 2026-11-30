// src/pages/HomePage.jsx
// Faithful React Migration of ReadX Landing Page
// Preserves 100% of original UI, typography, interactions, and structure

import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import styles from './HomePage.module.css';

const HERO_SENTENCES = [
  'Learning is not only about understanding information.',
  'The way information is presented can change how easily we process, follow, and remember it.',
  'Traditional layouts often force the reader\'s eyes to struggle with dense words.',
  'ReadX removes these barriers by introducing structural, clean pacing.',
  'With custom letter-spacing and lines, your focus is entirely preserved.',
  'This adaptation turns a standard page into a comfortable reading experience.'
];

const DIFF_SENTENCES = [
  'Learning is not only about understanding information.',
  'The way information is presented can change how easily we process, follow, and remember it.'
];

export function HomePage() {
  // ---------------------------------------------------------------------------
  // SECTION 1: HERO STATE & REFS
  // ---------------------------------------------------------------------------
  const [isReadXMode, setIsReadXMode] = useState(false);
  const [isFocusActive, setIsFocusActive] = useState(false);
  const [activeSentenceIndex, setActiveSentenceIndex] = useState(0);
  const [isHeroSpeaking, setIsHeroSpeaking] = useState(false);

  const heroIntervalRef = useRef(null);
  const heroSpeechTimeoutRef = useRef(null);
  const autoReadXTimerRef = useRef(null);
  const isHeroSpeakingRef = useRef(false);
  const isReadXModeRef = useRef(false);
  const activeSentenceIndexRef = useRef(0);

  // Keep refs in sync with state for use in callbacks/intervals
  isHeroSpeakingRef.current = isHeroSpeaking;
  isReadXModeRef.current = isReadXMode;
  activeSentenceIndexRef.current = activeSentenceIndex;

  const totalHeroSentences = HERO_SENTENCES.length;

  // Stop speech synthesis safely
  const stopSpeech = () => {
    setIsHeroSpeaking(false);
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
  };

  const stopHeroCycling = () => {
    if (heroIntervalRef.current) {
      clearInterval(heroIntervalRef.current);
      heroIntervalRef.current = null;
    }
  };

  const speakHeroSentence = (text) => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.0;

    utterance.onend = () => {
      if (isHeroSpeakingRef.current && isReadXModeRef.current) {
        heroSpeechTimeoutRef.current = setTimeout(() => {
          if (isHeroSpeakingRef.current && isReadXModeRef.current) {
            setActiveSentenceIndex(prev => {
              const next = (prev + 1) % totalHeroSentences;
              speakHeroSentence(HERO_SENTENCES[next]);
              return next;
            });
          }
        }, 400);
      }
    };

    utterance.onerror = () => {
      setIsHeroSpeaking(false);
    };

    window.speechSynthesis.speak(utterance);
  };

  const startHeroCycling = () => {
    stopHeroCycling();
    if (!isHeroSpeakingRef.current) {
      heroIntervalRef.current = setInterval(() => {
        setActiveSentenceIndex(prev => (prev + 1) % totalHeroSentences);
      }, 3000);
    }
  };

  const handleSetStandardMode = () => {
    setIsReadXMode(false);
    setIsFocusActive(false);
    stopHeroCycling();
    stopSpeech();
    setActiveSentenceIndex(0);
  };

  const handleSetReadXMode = () => {
    setIsReadXMode(true);
    // Focus Mode activates shortly after typography transition
    setTimeout(() => {
      setIsFocusActive(true);
      setActiveSentenceIndex(0);
      startHeroCycling();
    }, 1000);
  };

  const handleToggleReadAloud = () => {
    if (!isReadXMode) {
      handleSetReadXMode();
      setTimeout(() => {
        triggerSpeech();
      }, 1100);
    } else {
      triggerSpeech();
    }
  };

  const triggerSpeech = () => {
    if (isHeroSpeaking) {
      stopSpeech();
      startHeroCycling();
    } else {
      setIsHeroSpeaking(true);
      stopHeroCycling();
      speakHeroSentence(HERO_SENTENCES[activeSentenceIndex]);
    }
  };

  const handleSentenceClick = (idx) => {
    if (!isReadXMode) {
      handleSetReadXMode();
      setTimeout(() => {
        setActiveSentenceIndex(idx);
      }, 1100);
    } else {
      setActiveSentenceIndex(idx);
      if (isHeroSpeaking) {
        speakHeroSentence(HERO_SENTENCES[idx]);
      }
    }
  };

  // Auto-trigger ReadX adaptation shortly after load (matching original 2200ms delay)
  useEffect(() => {
    autoReadXTimerRef.current = setTimeout(() => {
      handleSetReadXMode();
    }, 2200);

    return () => {
      if (autoReadXTimerRef.current) clearTimeout(autoReadXTimerRef.current);
      stopHeroCycling();
      if (heroSpeechTimeoutRef.current) clearTimeout(heroSpeechTimeoutRef.current);
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  // ---------------------------------------------------------------------------
  // SECTION 2: THE DIFFERENCE STATE
  // ---------------------------------------------------------------------------
  const [layers, setLayers] = useState({
    typography: true,
    spacing: true,
    focus: true,
    listen: true
  });
  const [diffFocusIndex, setDiffFocusIndex] = useState(0);
  const diffIntervalRef = useRef(null);

  const toggleLayer = (layerName) => {
    setLayers(prev => {
      const nextVal = !prev[layerName];
      const updated = { ...prev, [layerName]: nextVal };

      if (layerName === 'focus') {
        if (!nextVal) {
          if (diffIntervalRef.current) {
            clearInterval(diffIntervalRef.current);
            diffIntervalRef.current = null;
          }
        }
      }
      return updated;
    });
  };

  useEffect(() => {
    if (layers.focus) {
      if (diffIntervalRef.current) clearInterval(diffIntervalRef.current);
      diffIntervalRef.current = setInterval(() => {
        setDiffFocusIndex(prev => (prev + 1) % DIFF_SENTENCES.length);
      }, 3500);
    } else {
      if (diffIntervalRef.current) {
        clearInterval(diffIntervalRef.current);
        diffIntervalRef.current = null;
      }
    }

    return () => {
      if (diffIntervalRef.current) {
        clearInterval(diffIntervalRef.current);
        diffIntervalRef.current = null;
      }
    };
  }, [layers.focus]);

  // ---------------------------------------------------------------------------
  // SECTION 3: CAPABILITIES STATE
  // ---------------------------------------------------------------------------
  const [typoSize, setTypoSize] = useState(18);
  const [isListenSpeaking, setIsListenSpeaking] = useState(false);
  const [previewTheme, setPreviewTheme] = useState('warm');

  const handleToggleListenPreview = () => {
    if (isListenSpeaking) {
      setIsListenSpeaking(false);
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    } else {
      setIsListenSpeaking(true);
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.cancel();
        const ut = new SpeechSynthesisUtterance('Assistive layout reduces reading fatigue.');
        ut.onend = () => {
          setIsListenSpeaking(false);
        };
        ut.onerror = () => {
          setIsListenSpeaking(false);
        };
        window.speechSynthesis.speak(ut);
      }
    }
  };

  // ---------------------------------------------------------------------------
  // SCROLL REVEALS (IntersectionObserver)
  // ---------------------------------------------------------------------------
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const prefersReducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const revealElements = document.querySelectorAll('[data-reveal]');

    if (prefersReducedMotion || !('IntersectionObserver' in window)) {
      revealElements.forEach(el => el.classList.add('in-view'));
      return;
    }

    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const el = entry.target;
          const delay = parseInt(el.getAttribute('data-reveal-delay') || '0', 10);
          if (delay) el.style.transitionDelay = `${delay}ms`;
          el.classList.add('in-view');
          observer.unobserve(el);
        }
      });
    }, { threshold: 0.14, rootMargin: '0px 0px -8% 0px' });

    revealElements.forEach(el => observer.observe(el));

    return () => observer.disconnect();
  }, []);

  return (
    <main>
      {/* ============================================================
          SECTION 1: HERO / FIRST VIEW
          ============================================================ */}
      <section className={styles.heroSection}>
        <div className={`${styles.heroGrid} container`}>
          <div className={`${styles.heroContent} hero-reveal`} style={{ '--d': '0.05s' }}>
            <span className="eyebrow">ASSISTIVE READING PLATFORM · READX</span>
            <h1 className={styles.heroTitle}>
              Reading should<br />
              <span className="text-accent">work for you.</span>
            </h1>
            <p className={styles.heroDesc}>
              READX adapts digital learning content to the way you read — with better typography, spacing, focus and
              reading assistance.
            </p>
            <div className={styles.heroActions}>
              <Link to="/library" className="btn btn-primary btn-lg">
                Start Reading <span className="btn-arrow">→</span>
              </Link>
              <Link to="/upload" className="btn btn-outline btn-lg">
                Explore Library
              </Link>
            </div>
          </div>

          <div className={`${styles.heroVisual} hero-reveal`} style={{ '--d': '0.2s' }}>
            {/* LIVE READX READING INTERFACE */}
            <div
              className={`${styles.liveReadingCard} ${isReadXMode ? styles.readxModeActive : ''} ${isFocusActive && isReadXMode ? styles.focusActive : ''}`}
              id="heroLiveCard"
            >
              <div className={styles.liveReadingHeader}>
                <div className={styles.modeTabs}>
                  <button
                    type="button"
                    className={`${styles.modeTabBtn} ${!isReadXMode ? styles.active : ''}`}
                    onClick={handleSetStandardMode}
                  >
                    STANDARD READING
                  </button>
                  <button
                    type="button"
                    className={`${styles.modeTabBtn} ${isReadXMode ? styles.active : ''}`}
                    onClick={handleSetReadXMode}
                  >
                    READX
                  </button>
                </div>
                <div className={styles.windowDecor} aria-hidden="true">
                  <span></span><span></span><span></span>
                </div>
              </div>

              <div className={styles.liveReadingSurface}>
                <div className={styles.liveReadingDoc}>
                  <span className={styles.liveKicker}>DSA · ADAPTATION</span>
                  <h4 className={styles.liveDocTitle}>The way we learn matters.</h4>
                  <div className={styles.liveTextContainer}>
                    {HERO_SENTENCES.map((text, idx) => (
                      <span
                        key={idx}
                        className={`${styles.liveSentence} ${
                          isReadXMode && isFocusActive && idx === activeSentenceIndex ? styles.focusedSentence : ''
                        }`}
                        onClick={() => handleSentenceClick(idx)}
                      >
                        {text}{' '}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className={styles.liveReadingFooter}>
                <button
                  className={`${styles.liveControlBtn} ${isHeroSpeaking ? styles.speakingActive : ''}`}
                  type="button"
                  onClick={handleToggleReadAloud}
                >
                  <span className={styles.controlIcon}>{isHeroSpeaking ? '■' : '▶'}</span>
                  <span className={styles.controlText}>{isHeroSpeaking ? 'Pause' : 'Read Aloud'}</span>
                </button>
                <div className={styles.liveFooterDivider} aria-hidden="true"></div>
                <div className={styles.liveControlBadge}>
                  <span className={styles.badgeIcon}>◎</span>
                  <span className={styles.badgeText}>Focus · Sentence</span>
                </div>
                <div className={styles.liveFooterDivider} aria-hidden="true"></div>
                <div className={styles.liveProgressInfo}>
                  Reading{' '}
                  <span className={styles.progressCount}>
                    {String(activeSentenceIndex + 1).padStart(2, '0')}
                  </span>{' '}
                  / <span className={styles.progressTotal}>06</span>
                </div>
              </div>

              <div className={styles.liveProgressBarTrack}>
                <div
                  className={styles.liveProgressBarFill}
                  style={{
                    width: isReadXMode ? `${((activeSentenceIndex + 1) / totalHeroSentences) * 100}%` : '0%'
                  }}
                ></div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ============================================================
          SECTION 2: THE DIFFERENCE
          ============================================================ */}
      <section className={`${styles.sectionDifference} surface-tint`}>
        <div className="container">
          <header className={styles.sectionHeader} data-reveal="fade">
            <span className="eyebrow">The Difference</span>
            <h2>SAME CONTENT.<br />A DIFFERENT EXPERIENCE.</h2>
            <p className={styles.sectionSubtitle}>
              Compare the exact same sample paragraph in two side-by-side environments.
            </p>
          </header>

          <div className={styles.differenceGrid}>
            {/* Standard Card */}
            <div className={`${styles.diffCard} ${styles.standardCard}`} data-reveal="left">
              <div className={styles.diffCardHeader}>
                <span className={styles.diffCardBadge}>Standard Reading Experience</span>
              </div>
              <div className={styles.diffCardBody}>
                <h4 className={styles.diffDocTitle}>The way we learn matters.</h4>
                <p className={styles.diffDocText}>
                  Learning is not only about understanding information. The way information is presented can change how
                  easily we process, follow, and remember it.
                </p>
              </div>
              <div className={styles.diffCardFooter}>
                <span className={styles.diffMetaLabel}>Standard typography &amp; default layout</span>
              </div>
            </div>

            {/* ReadX Adaptive Card */}
            <div
              className={`${styles.diffCard} ${styles.readxCard} ${
                layers.typography ? styles.hasTypography : ''
              } ${layers.spacing ? styles.hasSpacing : ''} ${
                layers.focus ? styles.hasFocus : ''
              } ${layers.listen ? styles.hasListen : ''}`}
              data-reveal="right"
            >
              <div className={styles.diffCardHeader}>
                <span className={`${styles.diffCardBadge} ${styles.readxBadge}`}>
                  READX Adaptive Experience
                </span>
                <div className={styles.diffInteractivePills}>
                  <button
                    type="button"
                    className={`${styles.diffPill} ${layers.typography ? styles.active : ''}`}
                    onClick={() => toggleLayer('typography')}
                  >
                    Typography
                  </button>
                  <button
                    type="button"
                    className={`${styles.diffPill} ${layers.spacing ? styles.active : ''}`}
                    onClick={() => toggleLayer('spacing')}
                  >
                    Spacing
                  </button>
                  <button
                    type="button"
                    className={`${styles.diffPill} ${layers.focus ? styles.active : ''}`}
                    onClick={() => toggleLayer('focus')}
                  >
                    Focus
                  </button>
                  <button
                    type="button"
                    className={`${styles.diffPill} ${layers.listen ? styles.active : ''}`}
                    onClick={() => toggleLayer('listen')}
                  >
                    Listen
                  </button>
                </div>
              </div>
              <div className={styles.diffCardBody}>
                <h4 className={styles.diffDocTitle}>The way we learn matters.</h4>
                <p className={styles.diffDocText}>
                  {DIFF_SENTENCES.map((text, idx) => (
                    <span
                      key={idx}
                      className={`${styles.diffSentence} ${
                        layers.focus && idx === diffFocusIndex ? styles.diffFocused : ''
                      }`}
                    >
                      {text}{' '}
                    </span>
                  ))}
                </p>

                <div className={styles.diffProgressWrap}>
                  <div className={styles.diffProgressTrack}>
                    <div
                      className={styles.diffProgressFill}
                      style={{ width: `${((diffFocusIndex + 1) / 2) * 100}%` }}
                    ></div>
                  </div>
                  <div className={styles.diffProgressLabels}>
                    <span>Reading progress</span>
                    <span>0{diffFocusIndex + 1} / 02</span>
                  </div>
                </div>
              </div>
              <div className={styles.diffCardFooter}>
                <span
                  className={`${styles.diffMetaLabel} ${layers.listen ? styles.copperText : ''}`}
                >
                  {layers.listen ? '▶ Read Aloud Active · 1.0x' : 'Read Aloud Inactive'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ============================================================
          SECTION 3: WHAT READX CHANGES
          ============================================================ */}
      <section className={styles.sectionChanges}>
        <div className="container">
          <header className={styles.sectionHeader} data-reveal="fade">
            <span className="eyebrow">Capabilities</span>
            <h2>What READX Changes</h2>
            <p className={styles.sectionSubtitle}>
              Four integrated improvements designed to reduce cognitive fatigue and improve readability.
            </p>
          </header>

          <div className={styles.changesGrid}>
            {/* Typography: 2/3 wide card */}
            <div
              className={`${styles.changeCard} ${styles.changeCardTypography}`}
              data-reveal="zoom"
            >
              <div className={styles.changeCardContent}>
                <span className={styles.changeNum}>01</span>
                <h3>Typography</h3>
                <p className={styles.changeDesc}>
                  Make digital text easier to scan. Avoid crowded lettering and visual tracking errors.
                </p>
                <div className={styles.interactivePreviewBox}>
                  <p
                    className={styles.typoPreviewText}
                    style={{
                      fontSize: `${typoSize}px`,
                      lineHeight: 1.2 + typoSize / 32
                    }}
                  >
                    Assistive layout reduces reading fatigue.
                  </p>
                  <div className={styles.typoControls}>
                    <div className={styles.controlRow}>
                      <label htmlFor="typoSizeSlider">Size</label>
                      <input
                        type="range"
                        id="typoSizeSlider"
                        min="15"
                        max="22"
                        value={typoSize}
                        onChange={(e) => setTypoSize(Number(e.target.value))}
                      />
                      <span>{typoSize}px</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Focus: 1/3 narrow card */}
            <div
              className={`${styles.changeCard} ${styles.changeCardFocus}`}
              data-reveal="zoom"
              data-reveal-delay="100"
            >
              <div className={styles.changeCardContent}>
                <span className={styles.changeNum}>02</span>
                <h3>Focus</h3>
                <p className={styles.changeDesc}>
                  Follow content sentence by sentence. Isolates text segments to preserve flow and concentration.
                </p>
                <div className={styles.focusBarPreview}>
                  <div className={`${styles.previewSentence} ${styles.focused}`}>
                    Active reading tracking.
                  </div>
                  <div className={`${styles.previewSentence} ${styles.dimmed}`}>
                    Subdued secondary text.
                  </div>
                </div>
              </div>
            </div>

            {/* Listen: 1/3 narrow card */}
            <div
              className={`${styles.changeCard} ${styles.changeCardListen}`}
              data-reveal="zoom"
            >
              <div className={styles.changeCardContent}>
                <span className={styles.changeNum}>03</span>
                <h3>Listen</h3>
                <p className={styles.changeDesc}>
                  Read along with Read Aloud. Synchronized text-to-speech provides multimodal learning reinforcement.
                </p>
                <div
                  className={`${styles.listenAudioPreview} ${
                    isListenSpeaking ? styles.playingActive : ''
                  }`}
                >
                  <button
                    className={styles.listenPlayBtn}
                    type="button"
                    onClick={handleToggleListenPreview}
                    aria-label={isListenSpeaking ? 'Pause reading aloud' : 'Play reading aloud'}
                  >
                    {isListenSpeaking ? '■' : '▶'}
                  </button>
                  <div className={styles.waveform}>
                    <span></span><span></span><span></span><span></span>
                    <span></span><span></span><span></span><span></span>
                  </div>
                </div>
              </div>
            </div>

            {/* Adapt: 2/3 wide card */}
            <div
              className={`${styles.changeCard} ${styles.changeCardAdapt}`}
              data-reveal="zoom"
              data-reveal-delay="100"
            >
              <div className={styles.changeCardContent}>
                <span className={styles.changeNum}>04</span>
                <h3>Adapt</h3>
                <p className={styles.changeDesc}>
                  Create a reading environment suited to the reader. Instantly customize colors to reduce visual strain.
                </p>
                <div className={styles.themePickerWidget}>
                  <div
                    className={styles.themeCardPreview}
                    data-theme-preview={previewTheme}
                  >
                    <span>Responsive Theme</span>
                  </div>
                  <div className={styles.themeSwatches}>
                    <button
                      type="button"
                      className={`${styles.swatchBtn} ${styles.swatchBtnWarm} ${
                        previewTheme === 'warm' ? styles.active : ''
                      }`}
                      onClick={() => setPreviewTheme('warm')}
                      title="Warm paper theme"
                    ></button>
                    <button
                      type="button"
                      className={`${styles.swatchBtn} ${styles.swatchBtnDark} ${
                        previewTheme === 'dark' ? styles.active : ''
                      }`}
                      onClick={() => setPreviewTheme('dark')}
                      title="Sober dark theme"
                    ></button>
                    <button
                      type="button"
                      className={`${styles.swatchBtn} ${styles.swatchBtnLight} ${
                        previewTheme === 'light' ? styles.active : ''
                      }`}
                      onClick={() => setPreviewTheme('light')}
                      title="Clean light theme"
                    ></button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ============================================================
          SECTION 4: FINAL CTA
          ============================================================ */}
      <section className={`surface-dark ${styles.sectionFinalCta}`}>
        <div className="container" data-reveal="fade">
          <span className="eyebrow eyebrow--light">READ WITHOUT LIMITS</span>
          <h2>Your content.<br />Your pace.<br />Your way.</h2>
          <p className={styles.finalCtaDesc}>
            Make digital learning easier to read, understand and follow.
          </p>
          <div className={styles.finalCtaActions}>
            <Link to="/reader" className="btn btn-primary btn-lg">
              Start Reading <span className="btn-arrow">→</span>
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
