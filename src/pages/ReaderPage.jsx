// src/pages/ReaderPage.jsx
// Owner: Tanishka · Member 3 (Phase 3D Migration)
// Document Reading Studio supporting Library topic articles, user uploaded documents,
// reading progress, sentence-level focus, TTS, NotesDrawer, SelectionToolbar, and Layout C Modal.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAccessibility } from '../context/AccessibilityContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import {
  getAllArticles,
  getArticleById,
  resolveArticleId
} from '../data/articlesData.js';
import { storageService } from '../services/storageService.js';
import {
  countWords,
  estimateReadMinutes,
  extractSentencesForSpeech,
  parseContentToReaderModel,
  splitIntoSentences,
  stripHtmlToText
} from '../utils/readerUtils.js';
import { NotesDrawer } from '../components/reader/NotesDrawer.jsx';
import { SelectionToolbar } from '../components/reader/SelectionToolbar.jsx';
import { LayoutCReaderModal } from '../components/reader/LayoutCReaderModal.jsx';
import { VisualLearningView } from '../components/reader/VisualLearningView.jsx';
import styles from './ReaderPage.module.css';

export function resolveReaderTarget({ articleId, topicId, docId, articleParam, userId }) {
  const allUploads = storageService.getUploads(userId);

  const requestedDocId = (docId || '').trim();
  const requestedArticleId = (articleId || articleParam || '').trim();
  const requestedTopicId = (topicId || '').trim();
  const hasQueryParam = Boolean(requestedDocId || requestedArticleId || requestedTopicId);

  if (!hasQueryParam) {
    return { status: 'missing', item: null, uploads: allUploads };
  }

  // 1. Explicit uploaded document lookup when docId is specified
  if (requestedDocId) {
    const matchedDoc = allUploads.find((u) => u.id === requestedDocId);
    if (matchedDoc) {
      return {
        status: 'found',
        kind: 'document',
        item: {
          ...matchedDoc,
          noteType: 'doc',
          category: matchedDoc.category || `${(matchedDoc.ext || 'FILE').toUpperCase()} Upload`,
          desc: matchedDoc.desc || `Uploaded ${matchedDoc.filename || matchedDoc.title} document.`
        },
        uploads: allUploads
      };
    }
    return { status: 'not_found', item: null, uploads: allUploads };
  }

  // 2. Legacy uploaded document match via articleId / article fallback
  if (requestedArticleId) {
    const matchedUpload = allUploads.find((u) => u.id === requestedArticleId);
    if (matchedUpload) {
      return {
        status: 'found',
        kind: 'document',
        item: {
          ...matchedUpload,
          noteType: 'doc',
          category: matchedUpload.category || `${(matchedUpload.ext || 'FILE').toUpperCase()} Upload`,
          desc: matchedUpload.desc || `Uploaded ${matchedUpload.filename || matchedUpload.title} document.`
        },
        uploads: allUploads
      };
    }
  }

  // 2. Curated article or Library topic resolution
  const directArticle = requestedArticleId ? getArticleById(requestedArticleId) : null;
  const resolvedViaTopic = !directArticle && requestedTopicId
    ? getArticleById(resolveArticleId(requestedTopicId) || requestedTopicId)
    : null;
  const resolvedFallback = !directArticle && !resolvedViaTopic && requestedArticleId
    ? getArticleById(resolveArticleId(requestedArticleId))
    : null;

  const article = directArticle || resolvedViaTopic || resolvedFallback;
  if (article) {
    return {
      status: 'found',
      kind: 'article',
      item: {
        ...article,
        noteType: 'topic',
        ext: 'article'
      },
      uploads: allUploads
    };
  }

  return { status: 'not_found', item: null, uploads: allUploads };
}

export function getCanonicalProgressKey(item) {
  if (!item) return '';
  if (item.noteType === 'doc' || item.noteType === 'document') {
    return item.id || '';
  }
  return item.topicId || item.id || '';
}

export function getReconciledReadingProgress(item, userId) {
  if (!item) return 0;
  const primaryKey = getCanonicalProgressKey(item);
  if (!primaryKey) return 0;
  const primarySaved = storageService.getReadingProgress(primaryKey, userId) || 0;
  const legacyArticleKey = item.canonicalArticleId;
  const legacySaved =
    legacyArticleKey && legacyArticleKey !== primaryKey
      ? storageService.getReadingProgress(legacyArticleKey, userId) || 0
      : 0;
  return Math.max(primarySaved, legacySaved);
}

export function ReaderPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const {
    settings,
    readingWidthValue,
    updateSetting,
    isReadXMode,
    setReadXMode
  } = useAccessibility();

  const userId = currentUser?.id || storageService.getCurrentUserId();

  const articleIdParam = searchParams.get('articleId') || '';
  const topicIdParam = searchParams.get('topicId') || '';
  const docIdParam = searchParams.get('docId') || '';
  const legacyArticleParam = searchParams.get('article') || '';

  const [uploadsVersion, setUploadsVersion] = useState(0);
  const allArticles = useMemo(() => getAllArticles(), []);

  const resolution = useMemo(
    () =>
      resolveReaderTarget({
        articleId: articleIdParam,
        topicId: topicIdParam,
        docId: docIdParam,
        articleParam: legacyArticleParam,
        userId
      }),
    [articleIdParam, topicIdParam, docIdParam, legacyArticleParam, userId, uploadsVersion]
  );

  const activeItem = resolution.item;
  const isUpload = resolution.kind === 'document';
  const progressKey = getCanonicalProgressKey(activeItem);
  const noteTargetId = activeItem
    ? isUpload
      ? activeItem.id
      : activeItem.topicId || activeItem.canonicalArticleId || activeItem.id
    : '';

  const [readingProgress, setReadingProgress] = useState(() => {
    if (!activeItem || !progressKey) return 0;
    return Math.max(getReconciledReadingProgress(activeItem, userId), 10);
  });
  const [sentenceFocusActive, setSentenceFocusActive] = useState(Boolean(settings.readingFocus));
  const [focusedSentenceKey, setFocusedSentenceKey] = useState(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speakingSentenceIdx, setSpeakingSentenceIdx] = useState(-1);
  const [ttsNotice, setTtsNotice] = useState('');
  const [notesOpen, setNotesOpen] = useState(false);
  const [noteQuoteDraft, setNoteQuoteDraft] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [showVisualInline, setShowVisualInline] = useState(false);

  const articleContentRef = useRef(null);
  const speechQueueRef = useRef({ active: false });

  const readerModel = useMemo(
    () =>
      activeItem
        ? parseContentToReaderModel(activeItem.content || '', activeItem.title || 'Document')
        : { pages: [], toc: [] },
    [activeItem]
  );

  const tocItems = useMemo(() => {
    if (readerModel.toc.length > 0) return readerModel.toc;
    if (Array.isArray(activeItem?.sections)) {
      return activeItem.sections.map((s) => ({ id: s.id, title: s.title, level: 2 }));
    }
    return [];
  }, [readerModel.toc, activeItem]);

  const wordCount = useMemo(
    () => (activeItem ? countWords(activeItem.content || '') : 0),
    [activeItem]
  );
  const readMinutes = useMemo(
    () => (activeItem ? estimateReadMinutes(activeItem.content || '') : 1),
    [activeItem]
  );
  const speechSentences = useMemo(
    () => (activeItem ? extractSentencesForSpeech(activeItem.content || '') : []),
    [activeItem]
  );
  const plainText = useMemo(
    () => (activeItem ? stripHtmlToText(activeItem.content || '') : ''),
    [activeItem]
  );

  const { prevArticle, nextArticle } = useMemo(() => {
    if (!activeItem || isUpload) return { prevArticle: null, nextArticle: null };
    const idx = allArticles.findIndex(
      (a) =>
        a.id === activeItem.id ||
        a.canonicalArticleId === activeItem.canonicalArticleId ||
        a.topicId === activeItem.topicId
    );
    if (idx === -1) return { prevArticle: null, nextArticle: null };
    return {
      prevArticle: idx > 0 ? allArticles[idx - 1] : null,
      nextArticle: idx < allArticles.length - 1 ? allArticles[idx + 1] : null
    };
  }, [activeItem, isUpload, allArticles]);

  const stopSpeech = useCallback(() => {
    speechQueueRef.current.active = false;
    setIsSpeaking(false);
    setSpeakingSentenceIdx(-1);
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }, []);

  useEffect(() => {
    setFocusedSentenceKey(null);
    setShowVisualInline(false);
    setTtsNotice('');
    stopSpeech();

    if (!activeItem || !progressKey) {
      setReadingProgress(0);
      return;
    }

    const saved = getReconciledReadingProgress(activeItem, userId);
    const initialPct = Math.max(saved, 10);
    setReadingProgress(initialPct);
    storageService.setReadingProgress(progressKey, initialPct, userId);

    const sessionId = activeItem.id;
    storageService.startReadingSession(
      sessionId,
      activeItem.title || activeItem.filename || 'Document',
      wordCount,
      isUpload ? 'document' : 'read',
      userId
    );

    if (activeItem.topicId) {
      storageService.markTopicVisited(activeItem.topicId, userId);
    }

    return () => {
      stopSpeech();
      storageService.endReadingSession(sessionId, wordCount, userId);
    };
  }, [activeItem, progressKey, isUpload, wordCount, userId, stopSpeech]);

  useEffect(() => {
    if (!activeItem || !progressKey || typeof window === 'undefined') return;

    const handleScroll = () => {
      const el = articleContentRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const totalScrollable = Math.max(1, el.offsetHeight - window.innerHeight * 0.4);
      const passed = Math.max(0, window.innerHeight * 0.4 - rect.top);
      const computedPct = Math.min(100, Math.max(10, Math.round((passed / totalScrollable) * 100)));

      setReadingProgress((prev) => {
        const nextPct = Math.max(prev, computedPct);
        if (nextPct > prev) {
          storageService.setReadingProgress(progressKey, nextPct, userId);
          if (nextPct >= 90) {
            storageService.markArticleRead(progressKey, readMinutes, userId);
          }
        }
        return nextPct;
      });
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [activeItem, progressKey, userId]);

  function startSpeech(customText = '') {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setTtsNotice('Text-to-speech is not supported in this browser environment.');
      return;
    }

    if (customText) {
      stopSpeech();
      const utterance = new SpeechSynthesisUtterance(customText);
      utterance.rate = 0.95;
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);
      setIsSpeaking(true);
      window.speechSynthesis.speak(utterance);
      return;
    }

    if (speechSentences.length === 0) {
      setTtsNotice('No readable sentences available for audio playback.');
      return;
    }

    stopSpeech();
    speechQueueRef.current.active = true;
    setIsSpeaking(true);
    storageService.recordFeatureUse('tts_used', userId);

    const playAt = (index) => {
      if (!speechQueueRef.current.active || index >= speechSentences.length) {
        speechQueueRef.current.active = false;
        setIsSpeaking(false);
        setSpeakingSentenceIdx(-1);
        return;
      }
      setSpeakingSentenceIdx(index);
      const utterance = new SpeechSynthesisUtterance(speechSentences[index]);
      utterance.rate = 0.95;
      utterance.onend = () => playAt(index + 1);
      utterance.onerror = () => {
        speechQueueRef.current.active = false;
        setIsSpeaking(false);
        setSpeakingSentenceIdx(-1);
      };
      window.speechSynthesis.speak(utterance);
    };

    playAt(0);
  }

  function handleMarkCompleted() {
    if (!progressKey) return;
    setReadingProgress(100);
    storageService.setReadingProgress(progressKey, 100, userId);
    storageService.markArticleRead(progressKey, readMinutes, userId);
  }

  function handleDocSwitch(nextId) {
    if (!nextId) return;
    const uploadItem = resolution.uploads.find((u) => u.id === nextId);
    if (uploadItem) {
      navigate(`/reader?docId=${encodeURIComponent(uploadItem.id)}`);
      return;
    }
    const art = getArticleById(nextId);
    if (art) {
      const targetArticleId = art.canonicalArticleId || art.id;
      const targetTopicId = art.topicId || art.id;
      navigate(
        `/reader?articleId=${encodeURIComponent(targetArticleId)}&topicId=${encodeURIComponent(targetTopicId)}`
      );
    }
  }

  function scrollToSection(sectionId) {
    if (typeof document === 'undefined') return;
    const el = document.getElementById(sectionId);
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  if (resolution.status === 'missing' || resolution.status === 'not_found' || !activeItem) {
    const isNotFound = resolution.status === 'not_found';
    const requestedLabel = articleIdParam || topicIdParam || docIdParam || legacyArticleParam;

    return (
      <main className={styles.pageMain}>
        <div className="container">
          <section className={styles.emptyCard} role="status">
            <span className={styles.categoryBadge}>
              {isNotFound ? 'Article Not Found' : 'Document Reading Studio'}
            </span>
            <h1 style={{ margin: 0 }}>
              {isNotFound
                ? `We could not find "${requestedLabel}"`
                : 'Select an Article or Uploaded Document'}
            </h1>
            <p className="text-secondary" style={{ maxWidth: '58ch', margin: 0 }}>
              {isNotFound
                ? 'This article ID or document link does not match any Library topic or saved upload. Choose a topic from the Library or upload a document to start reading.'
                : 'Open any DSA or AI/ML topic from the Learning Library, or open one of your uploaded documents to read with full ReadX dyslexia support.'}
            </p>

            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', justifyContent: 'center' }}>
              <Link to="/library" className="btn btn-primary">
                ← Back to Library
              </Link>
              <Link to="/upload" className="btn btn-outline">
                Upload a Document
              </Link>
            </div>

            <div className={styles.quickPickGrid}>
              {allArticles.slice(0, 4).map((art) => (
                <Link
                  key={art.id}
                  to={`/reader?articleId=${encodeURIComponent(art.canonicalArticleId || art.id)}&topicId=${encodeURIComponent(art.topicId || art.id)}`}
                  className={styles.quickPickCard}
                >
                  <span style={{ fontSize: '0.75rem', color: 'var(--accent)', fontWeight: 700 }}>
                    {art.category}
                  </span>
                  <strong>{art.title}</strong>
                  <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                    Open in Studio →
                  </span>
                </Link>
              ))}
            </div>
          </section>
        </div>
      </main>
    );
  }

  let flatSentenceIdx = -1;

  return (
    <main className={styles.pageMain}>
      <div className="container">
        <div className={styles.studioLayout}>
          <aside className={styles.sidebar} aria-label="Reading Studio Navigation">
            <div className={styles.backLinks}>
              <Link to="/library" className={styles.backLink}>
                ← Library
              </Link>
              <Link to="/upload" className={styles.backLink}>
                📁 Uploads
              </Link>
            </div>

            <div>
              <label htmlFor="studioDocSelect" className={styles.fieldLabel}>
                Switch Reading Material
              </label>
              <select
                id="studioDocSelect"
                className={styles.docSelect}
                value={isUpload ? activeItem.id : activeItem.topicId || activeItem.canonicalArticleId || activeItem.id}
                onChange={(e) => handleDocSwitch(e.target.value)}
              >
                <optgroup label="Curated Library Topics">
                  {allArticles.map((art) => (
                    <option key={art.id} value={art.topicId || art.id}>
                      {art.title}
                    </option>
                  ))}
                </optgroup>
                {resolution.uploads.length > 0 && (
                  <optgroup label="Uploaded Documents">
                    {resolution.uploads.map((doc) => (
                      <option key={doc.id} value={doc.id}>
                        {(doc.ext || 'FILE').toUpperCase()} · {doc.title || doc.filename}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </div>

            <div className={styles.progressWrap}>
              <div className={styles.progressHeader}>
                <span>Reading Progress</span>
                <span>{readingProgress}%</span>
              </div>
              <div
                className={styles.progressTrack}
                role="progressbar"
                aria-valuenow={readingProgress}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div className={styles.progressFill} style={{ width: `${readingProgress}%` }} />
              </div>
              {readingProgress < 100 && (
                <button
                  type="button"
                  className={styles.ctrlBtn}
                  style={{ width: '100%', justifyContent: 'center', marginTop: '0.25rem' }}
                  onClick={handleMarkCompleted}
                >
                  ✓ Mark as Completed
                </button>
              )}
            </div>

            <div className={styles.metaGrid}>
              <div className={styles.metaItem}>
                <span className={styles.metaVal}>{wordCount}</span>
                <span className={styles.metaKey}>Words</span>
              </div>
              <div className={styles.metaItem}>
                <span className={styles.metaVal}>~{readMinutes} min</span>
                <span className={styles.metaKey}>Read Time</span>
              </div>
            </div>

            {tocItems.length > 0 && (
              <div>
                <span className={styles.fieldLabel}>Table of Contents</span>
                <ul className={styles.tocList}>
                  {tocItems.map((sec) => (
                    <li key={sec.id}>
                      <button
                        type="button"
                        className={styles.tocBtn}
                        onClick={() => scrollToSection(sec.id)}
                      >
                        {sec.title}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </aside>

          <section className={styles.stage} aria-label="Document Reading Studio">
            <div className={styles.controlStrip} role="toolbar" aria-label="Reading studio controls">
              <div className={styles.controlGroup}>
                <button
                  type="button"
                  className={`${styles.ctrlBtn} ${isReadXMode ? styles.ctrlBtnActive : ''}`}
                  onClick={() => setReadXMode(!isReadXMode)}
                  aria-pressed={isReadXMode}
                >
                  {isReadXMode ? '✦ ReadX Active' : 'Enable ReadX'}
                </button>

                <button
                  type="button"
                  className={`${styles.ctrlBtn} ${sentenceFocusActive ? styles.ctrlBtnActive : ''}`}
                  onClick={() => {
                    const next = !sentenceFocusActive;
                    setSentenceFocusActive(next);
                    updateSetting('readingFocus', next);
                    if (!next) setFocusedSentenceKey(null);
                  }}
                  aria-pressed={sentenceFocusActive}
                >
                  🎯 Sentence Focus
                </button>

                <button
                  type="button"
                  className={`${styles.ctrlBtn} ${settings.rulerEnabled ? styles.ctrlBtnActive : ''}`}
                  onClick={() => {
                    if (!isReadXMode) setReadXMode(true);
                    updateSetting('rulerEnabled', !settings.rulerEnabled);
                  }}
                  aria-pressed={Boolean(settings.rulerEnabled)}
                >
                  📏 Ruler
                </button>

                <button
                  type="button"
                  className={styles.ctrlBtn}
                  onClick={() => updateSetting('textSize', Math.max(14, (settings.textSize || 18) - 1))}
                  aria-label="Decrease reading font size"
                >
                  A−
                </button>
                <button
                  type="button"
                  className={styles.ctrlBtn}
                  onClick={() => updateSetting('textSize', Math.min(28, (settings.textSize || 18) + 1))}
                  aria-label="Increase reading font size"
                >
                  A+
                </button>
              </div>

              <div className={styles.controlGroup}>
                <button
                  type="button"
                  className={`${styles.ctrlBtn} ${isSpeaking ? styles.ctrlBtnActive : ''}`}
                  onClick={() => (isSpeaking ? stopSpeech() : startSpeech())}
                  aria-pressed={isSpeaking}
                >
                  {isSpeaking ? '⏹ Stop Audio' : '🔊 Read Aloud'}
                </button>

                <button
                  type="button"
                  className={`${styles.ctrlBtn} ${showVisualInline ? styles.ctrlBtnActive : ''}`}
                  onClick={() => setShowVisualInline((v) => !v)}
                  aria-pressed={showVisualInline}
                >
                  ✨ Visual Breakdown
                </button>

                <button
                  type="button"
                  className={styles.ctrlBtn}
                  onClick={() => {
                    setNoteQuoteDraft('');
                    setNotesOpen(true);
                  }}
                >
                  📝 Notes
                </button>

                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => setModalOpen(true)}
                >
                  ⊞ Layout C Modal
                </button>
              </div>
            </div>

            {ttsNotice && (
              <div className="status-banner" role="status">
                {ttsNotice}
              </div>
            )}

            {showVisualInline && (
              <VisualLearningView
                documentId={noteTargetId || activeItem.id}
                title={activeItem.title || activeItem.filename}
                plainText={plainText}
                onFallbackToReadX={() => setShowVisualInline(false)}
              />
            )}

            <article
              ref={articleContentRef}
              className={styles.articleShell}
              style={{
                '--studio-reading-width': readingWidthValue || '100%',
                fontSize: `${settings.textSize || 18}px`,
                lineHeight: settings.lineHeight || 1.85,
                letterSpacing: `${settings.letterSpacing || 0.03}em`,
                wordSpacing: `${settings.wordSpacing || 0.08}em`,
                fontFamily: settings.fontFamily
              }}
            >
              <header className={styles.articleHeader}>
                <span className={styles.categoryBadge}>
                  {activeItem.category || 'Study Material'}
                </span>
                <h1 className={styles.articleTitle}>{activeItem.title || activeItem.filename}</h1>
                {activeItem.desc && <p className={styles.articleDesc}>{activeItem.desc}</p>}
              </header>

              {readerModel.pages.length === 0 ? (
                <div className={styles.emptyCard} style={{ margin: '1rem 0' }}>
                  <p>
                    No extracted plain text is stored for this file. Open Layout C Modal in
                    Standard view to inspect available previews.
                  </p>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => setModalOpen(true)}
                  >
                    Open Layout C Standard View
                  </button>
                </div>
              ) : (
                readerModel.pages.map((page) => (
                  <div key={`p-${page.pageNumber}`} data-page={page.pageNumber}>
                    {readerModel.pages.length > 1 && (
                      <p style={{ fontSize: '0.78rem', textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                        Page {page.pageNumber}
                      </p>
                    )}
                    {page.blocks.map((block) => {
                      if (block.type === 'heading') {
                        const Tag = `h${Math.min(4, Math.max(2, block.level || 2))}`;
                        return (
                          <Tag key={block.id} id={block.id} className={styles.bodyBlock}>
                            {block.text}
                          </Tag>
                        );
                      }

                      if (block.type === 'code') {
                        return (
                          <pre key={block.id} className={styles.codeBlock}>
                            <code>{block.text}</code>
                          </pre>
                        );
                      }

                      if (block.type === 'table') {
                        return (
                          <div key={block.id} style={{ overflowX: 'auto' }}>
                            <table className={styles.dataTable}>
                              <tbody>
                                {block.rows.map((row, rIdx) => (
                                  <tr key={`r-${rIdx}`}>
                                    {row.map((cell, cIdx) =>
                                      cell.isHeader ? (
                                        <th key={`c-${cIdx}`}>{cell.text}</th>
                                      ) : (
                                        <td key={`c-${cIdx}`}>{cell.text}</td>
                                      )
                                    )}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        );
                      }

                      if (block.type === 'list') {
                        const ListTag = block.ordered ? 'ol' : 'ul';
                        return (
                          <ListTag key={block.id} className={styles.bodyBlock}>
                            {block.items.map((itemText, idx) => (
                              <li key={`${block.id}-li-${idx}`}>{itemText}</li>
                            ))}
                          </ListTag>
                        );
                      }

                      const sentences = splitIntoSentences(block.text);
                      return (
                        <p key={block.id} className={styles.bodyBlock}>
                          {sentences.map((sentence, sIdx) => {
                            flatSentenceIdx += 1;
                            const sKey = `${block.id}-s-${sIdx}`;
                            const spokenHere = isSpeaking && speakingSentenceIdx === flatSentenceIdx;
                            const focusedHere = focusedSentenceKey === sKey;
                            const dimmed =
                              sentenceFocusActive &&
                              Boolean(focusedSentenceKey) &&
                              !focusedHere;

                            return (
                              <span
                                key={sKey}
                                className={`${styles.sentenceSpan} ${
                                  focusedHere ? styles.sentenceFocused : ''
                                } ${spokenHere ? styles.sentenceSpeaking : ''} ${
                                  dimmed ? styles.sentenceDimmed : ''
                                }`}
                                onClick={() => {
                                  if (!sentenceFocusActive) setSentenceFocusActive(true);
                                  setFocusedSentenceKey((prev) => (prev === sKey ? null : sKey));
                                }}
                                title="Click to highlight sentence"
                              >
                                {sentence}{' '}
                              </span>
                            );
                          })}
                        </p>
                      );
                    })}
                  </div>
                ))
              )}
            </article>

            {(prevArticle || nextArticle) && (
              <nav className={styles.paginationFooter} aria-label="Article navigation">
                {prevArticle ? (
                  <Link
                    to={`/reader?articleId=${encodeURIComponent(
                      prevArticle.canonicalArticleId || prevArticle.id
                    )}&topicId=${encodeURIComponent(prevArticle.topicId || prevArticle.id)}`}
                    className="btn btn-outline btn-sm"
                  >
                    ← {prevArticle.title}
                  </Link>
                ) : (
                  <span />
                )}

                {nextArticle && (
                  <Link
                    to={`/reader?articleId=${encodeURIComponent(
                      nextArticle.canonicalArticleId || nextArticle.id
                    )}&topicId=${encodeURIComponent(nextArticle.topicId || nextArticle.id)}`}
                    className="btn btn-outline btn-sm"
                  >
                    {nextArticle.title} →
                  </Link>
                )}
              </nav>
            )}
          </section>
        </div>
      </div>

      <SelectionToolbar
        containerRef={articleContentRef}
        enabled={!modalOpen && !notesOpen}
        onSpeakSelection={(text) => startSpeech(text)}
        onAddToNotes={(text) => {
          setNoteQuoteDraft(text);
          setNotesOpen(true);
        }}
      />

      <NotesDrawer
        isOpen={notesOpen}
        onClose={() => {
          setNotesOpen(false);
          setNoteQuoteDraft('');
        }}
        noteType={isUpload ? 'doc' : 'topic'}
        targetId={noteTargetId}
        title={activeItem.title || activeItem.filename}
        initialDraft={noteQuoteDraft}
      />

      <LayoutCReaderModal
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setUploadsVersion((v) => v + 1);
        }}
        item={{ ...activeItem, noteType: isUpload ? 'doc' : 'topic', id: noteTargetId || activeItem.id }}
        initialMode="readx"
      />
    </main>
  );
}

export default ReaderPage;
