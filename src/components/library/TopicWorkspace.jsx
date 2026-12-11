// src/components/library/TopicWorkspace.jsx
// Interactive Topic Workspace combining CodeLab, TopicVisualizer,
// ReadX-adapted explanation sections, Read Aloud TTS, and Reader/Practice navigation.

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useAccessibility } from '../../context/AccessibilityContext.jsx';
import { resolveArticleId, getArticleById } from '../../data/articlesData.js';
import { storageService } from '../../services/storageService.js';
import { CodeLab } from './CodeLab.jsx';
import { TopicVisualizer } from './TopicVisualizer.jsx';
import styles from './TopicWorkspace.module.css';

function splitIntoSentences(text) {
  const clean = String(text || '').trim();
  if (!clean) return [];
  const matches = clean.match(/[^.!?]+[.!?]+(?:\s|$)|[^.!?]+$/g);
  return matches ? matches.map(s => s.trim()).filter(Boolean) : [clean];
}

function getPracticeRoute(practiceLink, topicId) {
  if (!practiceLink) return `/practice?topic=${encodeURIComponent(topicId)}`;
  const queryPart = practiceLink.includes('?') ? practiceLink.split('?')[1] : `topic=${encodeURIComponent(topicId)}`;
  return `/practice?${queryPart}`;
}

export function TopicWorkspace({
  topic,
  allTopics = [],
  onBack,
  onSelectTopic
}) {
  const {
    isReadXMode,
    setReadXMode,
    toggleReadXMode,
    settings,
    updateSetting
  } = useAccessibility();

  const [focusedSentenceIdx, setFocusedSentenceIdx] = useState(0);
  const [ttsSentenceIdx, setTtsSentenceIdx] = useState(-1);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const isSpeakingRef = useRef(false);
  isSpeakingRef.current = isSpeaking;

  const workspace = topic?.workspace || null;
  const sections = workspace?.sections || [];

  // Flatten all sentences across sections with deterministic global indices
  const sectionedSentences = useMemo(() => {
    let globalIdx = 0;
    return sections.map((sec) => {
      const parts = splitIntoSentences(sec.body).map((text) => ({
        text,
        globalIdx: globalIdx++
      }));
      return {
        heading: sec.heading,
        sentences: parts
      };
    });
  }, [sections]);

  const flatSentences = useMemo(
    () => sectionedSentences.flatMap(sec => sec.sentences),
    [sectionedSentences]
  );

  // Resolve Reader route contract with both articleId and topicId
  const resolvedArticleId = resolveArticleId(topic?.id);
  const resolvedArticle = getArticleById(topic?.id);
  const readerUrl = `/reader?articleId=${encodeURIComponent(resolvedArticleId || topic?.id || '')}&topicId=${encodeURIComponent(topic?.id || '')}`;
  const practiceUrl = getPracticeRoute(workspace?.practiceLink, topic?.id);

  const currentIndex = allTopics.findIndex(t => t.id === topic?.id);
  const prevTopic = currentIndex > 0 ? allTopics[currentIndex - 1] : null;
  const nextTopic = currentIndex >= 0 && currentIndex < allTopics.length - 1 ? allTopics[currentIndex + 1] : null;

  const stopSpeech = () => {
    isSpeakingRef.current = false;
    setIsSpeaking(false);
    setTtsSentenceIdx(-1);
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      try {
        window.speechSynthesis.cancel();
      } catch (e) {}
    }
  };

  // Stop speech and reset active sentence index when topic changes or component unmounts
  useEffect(() => {
    setFocusedSentenceIdx(0);
    stopSpeech();
    return () => {
      stopSpeech();
    };
  }, [topic?.id]);

  // Turn off TTS if ReadX Mode is disabled while speaking? No, keep independent unless user stops,
  // but clean up on unmount.
  const speakFromIndex = (startIdx) => {
    if (typeof window === 'undefined' || !window.speechSynthesis || flatSentences.length === 0) {
      return;
    }

    try {
      window.speechSynthesis.cancel();
    } catch (e) {}

    isSpeakingRef.current = true;
    setIsSpeaking(true);

    const playNext = (idx) => {
      if (!isSpeakingRef.current || idx >= flatSentences.length) {
        isSpeakingRef.current = false;
        setIsSpeaking(false);
        setTtsSentenceIdx(-1);
        return;
      }

      setTtsSentenceIdx(idx);
      setFocusedSentenceIdx(idx);

      const utterance = new SpeechSynthesisUtterance(flatSentences[idx].text);
      utterance.rate = 0.95;
      utterance.onend = () => {
        if (isSpeakingRef.current) {
          playNext(idx + 1);
        }
      };
      utterance.onerror = () => {
        if (isSpeakingRef.current) {
          isSpeakingRef.current = false;
          setIsSpeaking(false);
          setTtsSentenceIdx(-1);
        }
      };
      window.speechSynthesis.speak(utterance);
    };

    playNext(Math.max(0, Math.min(startIdx, flatSentences.length - 1)));
  };

  const handleToggleTts = () => {
    if (isSpeaking) {
      stopSpeech();
      return;
    }
    storageService.recordFeatureUse('readAloud', topic?.title);
    speakFromIndex(focusedSentenceIdx >= 0 ? focusedSentenceIdx : 0);
  };

  const handleToggleReadX = () => {
    toggleReadXMode();
    storageService.recordFeatureUse('readx', topic?.title);
  };

  const handleToggleFocus = () => {
    const nextFocus = !settings.readingFocus;
    if (nextFocus && !isReadXMode) {
      setReadXMode(true);
    }
    updateSetting('readingFocus', nextFocus);
    storageService.recordFeatureUse('lineFocus', topic?.title);
  };

  const handleSentenceActivate = (idx) => {
    setFocusedSentenceIdx(idx);
    if (isSpeaking) {
      speakFromIndex(idx);
    }
  };

  if (!topic || !workspace) {
    return (
      <div className={styles.emptyWorkspace}>
        <p>Topic workspace content is unavailable.</p>
        <button type="button" className="btn btn-outline" onClick={onBack}>
          ← Back to Library
        </button>
      </div>
    );
  }

  const speechSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  return (
    <article className={styles.workspace} aria-label={`${topic.title} workspace`}>
      {/* Workspace Header */}
      <header className={styles.header}>
        <div className={styles.headerTop}>
          <button
            type="button"
            className={`btn-ghost ${styles.backBtn}`}
            onClick={onBack}
            aria-label="Back to Library topics"
          >
            &larr; Back to Library
          </button>

          <div className={styles.breadcrumb} aria-label="Topic category">
            <span className={styles.breadcrumbCat}>{topic.category}</span>
            <span className={styles.breadcrumbSep} aria-hidden="true">/</span>
            <span className={styles.breadcrumbSub}>{topic.subcategory || topic.tag}</span>
          </div>

          <div className={styles.topicNav}>
            {resolvedArticle && (
              <Link
                to={readerUrl}
                className={`btn btn-outline btn-sm ${styles.readerHeaderBtn}`}
              >
                Open in Reader &rarr;
              </Link>
            )}
            <button
              type="button"
              className={`btn-ghost ${styles.navArrowBtn}`}
              disabled={!prevTopic}
              onClick={() => prevTopic && onSelectTopic(prevTopic.id)}
              aria-label={prevTopic ? `Previous topic: ${prevTopic.title}` : 'No previous topic'}
            >
              &lsaquo; Prev
            </button>
            <button
              type="button"
              className={`btn-ghost ${styles.navArrowBtn}`}
              disabled={!nextTopic}
              onClick={() => nextTopic && onSelectTopic(nextTopic.id)}
              aria-label={nextTopic ? `Next topic: ${nextTopic.title}` : 'No next topic'}
            >
              Next &rsaquo;
            </button>
          </div>
        </div>

        <h1 className={styles.title}>{topic.title}</h1>
        <p className={styles.summary}>{topic.desc}</p>
      </header>

      {/* Interactive Code Lab & Topic Visualizer */}
      <div className={styles.interactiveGrid}>
        <CodeLab code={workspace.code} topicTitle={topic.title} />
        <TopicVisualizer topic={topic} />
      </div>

      {/* Explanation Sections (ReadX Reading Scope) */}
      <div
        className={`${styles.explanation} readx-reading-scope reading-content`}
        data-topic-id={topic.id}
      >
        {sectionedSentences.map((sec) => (
          <section key={sec.heading} className={styles.wsSection}>
            <h2>{sec.heading}</h2>
            <p>
              {sec.sentences.map((sent) => {
                const isFocused = settings.readingFocus && isReadXMode && sent.globalIdx === focusedSentenceIdx;
                const isTtsActive = sent.globalIdx === ttsSentenceIdx;
                return (
                  <React.Fragment key={sent.globalIdx}>
                    <span
                      role="button"
                      tabIndex={0}
                      className={`sentence ${isFocused ? 'focused' : ''} ${isTtsActive ? styles.ttsActive : ''}`}
                      onClick={() => handleSentenceActivate(sent.globalIdx)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleSentenceActivate(sent.globalIdx);
                        }
                      }}
                    >
                      {sent.text}
                    </span>{' '}
                  </React.Fragment>
                );
              })}
            </p>
          </section>
        ))}
      </div>

      {/* Complexity Banner */}
      {workspace.complexity && (
        <div className={styles.complexityStrip}>
          <strong>Complexity:</strong> {workspace.complexity}
        </div>
      )}

      {/* ReadX Tools Row */}
      <div className={styles.toolsBlock}>
        <span className="text-label">ReadX Tools</span>
        <div className={styles.toolsRow}>
          <button
            type="button"
            className={`${styles.toolBtn} ${isReadXMode ? styles.toolBtnActive : ''}`}
            onClick={handleToggleReadX}
            aria-pressed={isReadXMode}
          >
            ReadX Mode {isReadXMode ? 'On' : 'Off'}
          </button>

          <button
            type="button"
            className={`${styles.toolBtn} ${isReadXMode && settings.readingFocus ? styles.toolBtnActive : ''}`}
            onClick={handleToggleFocus}
            aria-pressed={Boolean(isReadXMode && settings.readingFocus)}
          >
            Linear Focus {isReadXMode && settings.readingFocus ? 'On' : 'Off'}
          </button>

          <button
            type="button"
            className={`${styles.toolBtn} ${isSpeaking ? styles.toolBtnActive : ''}`}
            onClick={handleToggleTts}
            disabled={!speechSupported}
            aria-pressed={isSpeaking}
            title={speechSupported ? 'Read workspace explanation aloud' : 'Speech synthesis is not supported in this browser'}
          >
            {isSpeaking ? 'Stop Read Aloud' : 'Read Aloud'}
          </button>
        </div>
      </div>

      {/* Footer Navigation Actions (Reader & Practice) */}
      <div className={styles.footerCtas}>
        {resolvedArticle && (
          <Link to={readerUrl} className="btn btn-primary">
            Read in Studio ({resolvedArticle.title}) &rarr;
          </Link>
        )}
        <Link to={practiceUrl} className="btn btn-outline">
          Practice this topic &rarr;
        </Link>
      </div>
    </article>
  );
}
