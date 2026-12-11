// src/components/library/CodeLab.jsx
// Interactive Code Lab for Python, Java, and C++ topic implementations.
// Displays real workspace code, supports language switching, clipboard copy,
// and a clearly labelled static sample output preview (no fake live compiler claims).

import React, { useState, useEffect } from 'react';
import styles from './TopicWorkspace.module.css';

const LANGUAGES = [
  { key: 'python', label: 'Python' },
  { key: 'java', label: 'Java' },
  { key: 'cpp', label: 'C++' }
];

export function CodeLab({ code, topicTitle }) {
  const [activeLang, setActiveLang] = useState('python');
  const [copied, setCopied] = useState(false);
  const [showSampleOutput, setShowSampleOutput] = useState(false);

  // Reset preview/copy state when topic changes
  useEffect(() => {
    setCopied(false);
    setShowSampleOutput(false);
    if (code) {
      if (code.source) setActiveLang('python');
      else if (code.java) setActiveLang('java');
      else if (code.cpp) setActiveLang('cpp');
    }
  }, [code, topicTitle]);

  if (!code) {
    return null;
  }

  const getSourceForLang = (langKey) => {
    if (langKey === 'python') return code.source || '';
    if (langKey === 'java') return code.java || '';
    if (langKey === 'cpp') return code.cpp || '';
    return '';
  };

  const currentSource = getSourceForLang(activeLang);
  const lines = currentSource ? currentSource.split('\n') : ['// No implementation available for this language.'];

  const handleCopy = async () => {
    if (!currentSource) return;

    const markCopied = () => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    };

    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(currentSource);
        markCopied();
        return;
      }
    } catch (e) {
      // Fallback below
    }

    if (typeof document !== 'undefined') {
      try {
        const ta = document.createElement('textarea');
        ta.value = currentSource;
        ta.setAttribute('readonly', '');
        ta.style.cssText = 'position:fixed;top:-9999px;left:-9999px;opacity:0;';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        if (ok) markCopied();
      } catch (e) {}
    }
  };

  return (
    <section className={styles.codeLab} aria-label="Code Lab">
      <div className={styles.tabBar} role="tablist" aria-label="Programming language">
        {LANGUAGES.map((lang) => {
          const isSelected = activeLang === lang.key;
          const hasSource = Boolean(getSourceForLang(lang.key));
          return (
            <button
              key={lang.key}
              type="button"
              role="tab"
              aria-selected={isSelected}
              disabled={!hasSource}
              className={`${styles.tabBtn} ${isSelected ? styles.tabBtnActive : ''}`}
              onClick={() => {
                setActiveLang(lang.key);
                setCopied(false);
              }}
            >
              {lang.label}
            </button>
          );
        })}
      </div>

      <div className={styles.codeFrame}>
        <div className={styles.codeScroller} tabIndex={0} aria-label={`${activeLang} source code`}>
          <div className={styles.codeGutter} aria-hidden="true">
            {lines.map((_, idx) => (
              <span key={idx} className={styles.lineNum}>
                {idx + 1}
              </span>
            ))}
          </div>
          <pre className={styles.codePre}>
            <code>{currentSource || '// No code snippet available.'}</code>
          </pre>
        </div>

        <div className={styles.codeActions}>
          <button
            type="button"
            className={`${styles.copyBtn} ${copied ? styles.copyBtnCopied : ''}`}
            onClick={handleCopy}
            disabled={!currentSource}
            aria-label={`Copy ${activeLang} code to clipboard`}
          >
            {copied ? 'Copied!' : 'Copy Code'}
          </button>

          {code.output && (
            <button
              type="button"
              className={`btn btn-primary btn-sm ${styles.previewBtn}`}
              onClick={() => setShowSampleOutput(prev => !prev)}
              aria-expanded={showSampleOutput}
            >
              {showSampleOutput ? 'Hide Sample Output' : 'Preview Sample Output'}
            </button>
          )}
        </div>

        {(code.input || code.output) && (
          <div className={styles.ioGrid}>
            <div className={styles.ioBlock}>
              <span className={styles.ioLabel}>Sample Input</span>
              <pre className={styles.ioBox}>{code.input || 'Default parameters'}</pre>
            </div>
            <div className={styles.ioBlock}>
              <span className={styles.ioLabel}>Expected Output (Static Reference)</span>
              <pre className={`${styles.ioBox} ${showSampleOutput ? styles.ioOutputShown : styles.ioOutputMuted}`}>
                {showSampleOutput
                  ? (code.output || 'No sample output available.')
                  : 'Click "Preview Sample Output" to inspect expected reference output.'}
              </pre>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
