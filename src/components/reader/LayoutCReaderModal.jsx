// src/components/reader/LayoutCReaderModal.jsx
// Full-screen Layout C Reader Modal supporting Standard, ReadX, and Visual Learning modes,
// zoom, AccessibilityContext theme/typography/ruler/focus controls, TTS, SelectionToolbar, and NotesDrawer.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAccessibility } from '../../context/AccessibilityContext.jsx';
import { storageService } from '../../services/storageService.js';
import {
  extractSentencesForSpeech,
  parseContentToReaderModel,
  splitIntoSentences,
  stripHtmlToText
} from '../../utils/readerUtils.js';
import { NotesDrawer } from './NotesDrawer.jsx';
import { SelectionToolbar } from './SelectionToolbar.jsx';
import { VisualLearningView } from './VisualLearningView.jsx';
import styles from './ReaderComponents.module.css';

const FONT_OPTIONS = [
  { label: 'Lexend (Dyslexia Friendly)', value: "'Lexend', sans-serif" },
  { label: 'Atkinson Hyperlegible', value: "'Atkinson Hyperlegible', sans-serif" },
  { label: 'OpenDyslexic / System', value: "'OpenDyslexic', 'Lexend', sans-serif" },
  { label: 'Inter / Default', value: "'Inter', system-ui, sans-serif" }
];

const THEME_OPTIONS = [
  { id: 'dark', label: 'Dark Olive' },
  { id: 'cream', label: 'Warm Cream' },
  { id: 'light', label: 'Soft Light' }
];

export function LayoutCReaderModal({
  isOpen,
  onClose,
  item,
  blobUrl = '',
  initialMode = 'readx'
}) {
  const {
    settings,
    readingWidthValue,
    updateSetting,
    isReadXMode,
    setReadXMode
  } = useAccessibility();

  const [activeMode, setActiveMode] = useState(initialMode);
  const [zoom, setZoom] = useState(100);
  const [currentPage, setCurrentPage] = useState(1);
  const [openPopover, setOpenPopover] = useState(null); // 'theme' | 'font' | 'spacing' | null
  const [lineGuideEnabled, setLineGuideEnabled] = useState(Boolean(settings.readingFocus));
  const [guideY, setGuideY] = useState(140);
  const [focusedSentenceKey, setFocusedSentenceKey] = useState(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speakingSentenceIdx, setSpeakingSentenceIdx] = useState(-1);
  const [focusLineText, setFocusLineText] = useState('');
  const [notesOpen, setNotesOpen] = useState(false);
  const [noteDraftQuote, setNoteDraftQuote] = useState('');
  const [modeNotice, setModeNotice] = useState('');

  const modalBodyRef = useRef(null);
  const readingContainerRef = useRef(null);
  const closeBtnRef = useRef(null);
  const speechQueueRef = useRef({ active: false });

  const itemExt = String(item?.ext || item?.extension || 'txt').toLowerCase();
  const rawContent = item?.content || '';
  const hasExtractableText =
    item?.hasExtractableText !== false && Boolean(rawContent && rawContent.trim());

  const plainText = useMemo(() => stripHtmlToText(rawContent), [rawContent]);
  const readerModel = useMemo(
    () => parseContentToReaderModel(rawContent, item?.title || item?.filename || 'Document'),
    [rawContent, item?.title, item?.filename]
  );
  const speechSentences = useMemo(() => extractSentencesForSpeech(rawContent), [rawContent]);
  const totalPages = Math.max(1, readerModel.pages.length);

  // Sync mode when modal opens
  useEffect(() => {
    if (!isOpen || !item) return;
    const preferred =
      initialMode === 'readx' && !hasExtractableText ? 'standard' : initialMode;
    setActiveMode(preferred);
    setZoom(100);
    setCurrentPage(1);
    setOpenPopover(null);
    setFocusedSentenceKey(null);
    setFocusLineText('');
    setModeNotice('');
    setTimeout(() => closeBtnRef.current?.focus(), 40);
  }, [isOpen, item, initialMode, hasExtractableText]);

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

  // Cleanup speech and lock page scroll while modal is open
  useEffect(() => {
    if (!isOpen) {
      stopSpeech();
      return;
    }
    if (typeof document !== 'undefined') {
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = prevOverflow;
        stopSpeech();
      };
    }
    return () => stopSpeech();
  }, [isOpen, stopSpeech]);

  // Escape & keyboard handling
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (notesOpen) return; // NotesDrawer handles its own Escape
        if (focusLineText) {
          setFocusLineText('');
          return;
        }
        if (openPopover) {
          setOpenPopover(null);
          return;
        }
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, notesOpen, focusLineText, openPopover, onClose]);

  const speakSingleText = useCallback(
    (text) => {
      if (!text || typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setModeNotice('Text-to-speech is not supported in this browser environment.');
        return;
      }
      stopSpeech();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 0.95;
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);
      setIsSpeaking(true);
      window.speechSynthesis.speak(utterance);
    },
    [stopSpeech]
  );

  const startDocumentSpeech = useCallback(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setModeNotice('Text-to-speech is not supported in this browser environment.');
      return;
    }
    if (speechSentences.length === 0) {
      setModeNotice('No readable sentences found for Read Aloud.');
      return;
    }

    stopSpeech();
    speechQueueRef.current.active = true;
    setIsSpeaking(true);
    storageService.recordFeatureUse('tts_used');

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
  }, [speechSentences, stopSpeech]);

  if (!isOpen || !item) return null;

  const activeMediaUrl = blobUrl || item.originalDataUrl || '';
  const isImage = ['png', 'jpg', 'jpeg', 'webp', 'svg', 'gif', 'bmp'].includes(itemExt);
  const isAudio = ['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac'].includes(itemExt);
  const isVideo = ['mp4', 'webm', 'mov', 'ogv', 'avi', 'mkv'].includes(itemExt);
  const isCodeType = ['json', 'xml', 'css', 'js'].includes(itemExt);

  function handleModeSwitch(mode) {
    setModeNotice('');
    if ((mode === 'readx' || mode === 'visual') && !hasExtractableText) {
      setModeNotice(
        `${mode === 'readx' ? 'ReadX' : 'Visual Learning'} adaptation requires extracted text. Showing Standard view.`
      );
      setActiveMode('standard');
      return;
    }
    if (mode === 'readx' && !isReadXMode) {
      setReadXMode(true);
    }
    setActiveMode(mode);
  }

  function handleGoToPage(pageNum) {
    const next = Math.min(totalPages, Math.max(1, pageNum));
    setCurrentPage(next);
    const target = modalBodyRef.current?.querySelector(`[data-page="${next}"]`);
    if (target && typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function handlePointerMove(clientY) {
    if (!modalBodyRef.current) return;
    const rect = modalBodyRef.current.getBoundingClientRect();
    const relY = clientY - rect.top + modalBodyRef.current.scrollTop;
    setGuideY(Math.max(12, relY));
  }

  const effectiveFontSize = Math.round((settings.textSize || 18) * (zoom / 100));

  let globalSentenceCounter = -1;

  function renderReadableBlocks(sentenceInteractive) {
    if (readerModel.pages.length === 0) {
      return (
        <div className={styles.statusCard}>
          <p>No readable text could be extracted for this document.</p>
          {activeMediaUrl && (
            <a
              href={activeMediaUrl}
              download={item.filename || item.title || 'document'}
              className="btn btn-outline btn-sm"
            >
              Download Original File
            </a>
          )}
        </div>
      );
    }

    return readerModel.pages.map((page) => (
      <div
        key={`page-${page.pageNumber}`}
        data-page={page.pageNumber}
        className={styles.pageBlock}
      >
        {totalPages > 1 && (
          <div className={styles.pageDivider}>Page {page.pageNumber}</div>
        )}
        {page.blocks.map((block) => {
          if (block.type === 'heading') {
            const Tag = `h${Math.min(4, Math.max(2, block.level || 2))}`;
            return (
              <Tag key={block.id} id={block.id} className={styles.docBlock}>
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
              <ListTag key={block.id} className={styles.docBlock}>
                {block.items.map((li, liIdx) => (
                  <li key={`${block.id}-${liIdx}`}>{li}</li>
                ))}
              </ListTag>
            );
          }

          const sentences = sentenceInteractive
            ? splitIntoSentences(block.text)
            : [block.text];

          return (
            <p key={block.id} className={styles.docBlock}>
              {sentences.map((sentence, sIdx) => {
                globalSentenceCounter += 1;
                const sentKey = `${block.id}-s-${sIdx}`;
                const flatIdx = globalSentenceCounter;
                if (!sentenceInteractive) {
                  return <span key={sentKey}>{sentence} </span>;
                }
                const isFocused = focusedSentenceKey === sentKey;
                const isActivelySpoken = isSpeaking && speakingSentenceIdx === flatIdx;
                const shouldDim = Boolean(focusedSentenceKey) && !isFocused;

                return (
                  <span
                    key={sentKey}
                    className={`${styles.sentenceSpan} ${isFocused ? styles.sentenceFocused : ''} ${
                      isActivelySpoken ? styles.sentenceSpeaking : ''
                    } ${shouldDim ? styles.sentenceDimmed : ''}`}
                    onClick={() =>
                      setFocusedSentenceKey((prev) => (prev === sentKey ? null : sentKey))
                    }
                    title="Click to focus sentence"
                  >
                    {sentence}{' '}
                  </span>
                );
              })}
            </p>
          );
        })}
      </div>
    ));
  }

  return (
    <div
      className={styles.modalBackdrop}
      role="dialog"
      aria-modal="true"
      aria-label={`Layout C Reader: ${item.title || item.filename}`}
    >
      <header className={styles.modalHeader}>
        <div className={styles.modalTitleGroup}>
          <span className={styles.extBadge}>{itemExt}</span>
          <h2 className={styles.modalTitle}>{item.title || item.filename}</h2>
        </div>

        <div className={styles.modeTabs} role="tablist" aria-label="Reading mode">
          <button
            type="button"
            role="tab"
            aria-selected={activeMode === 'standard'}
            className={`${styles.modeTab} ${activeMode === 'standard' ? styles.modeTabActive : ''}`}
            onClick={() => handleModeSwitch('standard')}
          >
            Standard
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeMode === 'readx'}
            className={`${styles.modeTab} ${activeMode === 'readx' ? styles.modeTabActive : ''}`}
            onClick={() => handleModeSwitch('readx')}
          >
            ReadX
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeMode === 'visual'}
            className={`${styles.modeTab} ${activeMode === 'visual' ? styles.modeTabActive : ''}`}
            onClick={() => handleModeSwitch('visual')}
          >
            Visual Learning
          </button>
        </div>

        <div className={styles.headerControls}>
          {activeMode !== 'visual' && (
            <>
              <div className={styles.pillGroup} aria-label="Page navigation">
                <button
                  type="button"
                  className={styles.iconCircleBtn}
                  onClick={() => handleGoToPage(currentPage - 1)}
                  disabled={currentPage <= 1}
                  aria-label="Previous page"
                >
                  ‹
                </button>
                <span>
                  {currentPage} / {totalPages}
                </span>
                <button
                  type="button"
                  className={styles.iconCircleBtn}
                  onClick={() => handleGoToPage(currentPage + 1)}
                  disabled={currentPage >= totalPages}
                  aria-label="Next page"
                >
                  ›
                </button>
              </div>

              <div className={styles.pillGroup} aria-label="Zoom controls">
                <button
                  type="button"
                  className={styles.iconCircleBtn}
                  onClick={() => setZoom((z) => Math.max(50, z - 10))}
                  disabled={zoom <= 50}
                  aria-label="Zoom out"
                >
                  −
                </button>
                <span>{zoom}%</span>
                <button
                  type="button"
                  className={styles.iconCircleBtn}
                  onClick={() => setZoom((z) => Math.min(200, z + 10))}
                  disabled={zoom >= 200}
                  aria-label="Zoom in"
                >
                  +
                </button>
              </div>
            </>
          )}

          <button
            type="button"
            className={styles.iconCircleBtn}
            onClick={() => {
              setNoteDraftQuote('');
              setNotesOpen(true);
            }}
            aria-label="Open document notes"
          >
            📝 Notes
          </button>

          <button
            ref={closeBtnRef}
            type="button"
            className={styles.iconCircleBtn}
            onClick={onClose}
            aria-label="Close reader modal"
          >
            ✕ Close
          </button>
        </div>
      </header>

      {modeNotice && (
        <div className={styles.barPopover} style={{ position: 'static', transform: 'none', margin: '0.5rem auto' }} role="status">
          {modeNotice}
        </div>
      )}

      <div
        ref={modalBodyRef}
        className={styles.modalBody}
        onMouseMove={(e) => handlePointerMove(e.clientY)}
        onTouchMove={(e) => {
          if (e.touches?.[0]) handlePointerMove(e.touches[0].clientY);
        }}
        onClick={() => setOpenPopover(null)}
      >
        {settings.rulerEnabled && activeMode === 'readx' && (
          <div
            className={styles.modalRuler}
            style={{ top: `${Math.max(0, guideY - 22)}px` }}
            aria-hidden="true"
          />
        )}

        {lineGuideEnabled && activeMode === 'readx' && (
          <div
            className={styles.modalFocusLine}
            style={{ top: `${Math.max(0, guideY - 12)}px` }}
            aria-hidden="true"
          />
        )}

        {activeMode === 'visual' ? (
          <VisualLearningView
            documentId={item.id}
            title={item.title || item.filename}
            plainText={plainText}
            onFallbackToReadX={() => setActiveMode('readx')}
          />
        ) : activeMode === 'standard' ? (
          <div
            ref={readingContainerRef}
            className={styles.standardView}
            style={{ fontSize: `${Math.round(16 * (zoom / 100))}px` }}
          >
            {isImage && activeMediaUrl ? (
              <div className={styles.statusCard}>
                <img
                  src={activeMediaUrl}
                  alt={item.title || item.filename}
                  style={{ maxWidth: '100%', borderRadius: 'var(--radius-md)' }}
                />
              </div>
            ) : isAudio && activeMediaUrl ? (
              <div className={styles.statusCard}>
                <h3>{item.filename || item.title}</h3>
                <audio controls src={activeMediaUrl} style={{ width: '100%' }} />
              </div>
            ) : isVideo && activeMediaUrl ? (
              <div className={styles.statusCard}>
                <h3>{item.filename || item.title}</h3>
                <video
                  controls
                  src={activeMediaUrl}
                  style={{ maxWidth: '100%', maxHeight: '65vh' }}
                />
              </div>
            ) : itemExt === 'pdf' && activeMediaUrl ? (
              <iframe
                src={activeMediaUrl}
                className={styles.pdfFrame}
                title={item.title || item.filename}
              />
            ) : isCodeType && rawContent ? (
              <pre className={styles.codeBlock}>
                <code>{rawContent}</code>
              </pre>
            ) : (
              renderReadableBlocks(false)
            )}
          </div>
        ) : (
          <article
            ref={readingContainerRef}
            className={styles.readingCanvas}
            style={{
              '--modal-reading-width': readingWidthValue || '72ch',
              fontSize: `${effectiveFontSize}px`,
              lineHeight: settings.lineHeight,
              letterSpacing: `${settings.letterSpacing}em`,
              wordSpacing: `${settings.wordSpacing}em`,
              fontFamily: settings.fontFamily
            }}
          >
            <h1 style={{ marginBottom: '1.25rem' }}>{item.title || item.filename}</h1>
            {renderReadableBlocks(true)}
          </article>
        )}
      </div>

      {/* Floating Bottom Control Bar */}
      {activeMode !== 'visual' && (
        <div
          className={styles.floatingBarWrap}
          onClick={(e) => e.stopPropagation()}
        >
          {openPopover === 'theme' && (
            <div className={styles.barPopover} role="dialog" aria-label="Theme selection">
              <strong style={{ fontSize: '0.85rem' }}>Reading Theme</strong>
              {THEME_OPTIONS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`${styles.optionBtn} ${
                    settings.theme === t.id ? styles.optionBtnActive : ''
                  }`}
                  onClick={() => {
                    updateSetting('theme', t.id);
                    setOpenPopover(null);
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>
          )}

          {openPopover === 'font' && (
            <div className={styles.barPopover} role="dialog" aria-label="Font family selection">
              <strong style={{ fontSize: '0.85rem' }}>Typography</strong>
              {FONT_OPTIONS.map((f) => (
                <button
                  key={f.value}
                  type="button"
                  className={`${styles.optionBtn} ${
                    settings.fontFamily === f.value ? styles.optionBtnActive : ''
                  }`}
                  onClick={() => {
                    updateSetting('fontFamily', f.value);
                    setOpenPopover(null);
                  }}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}

          {openPopover === 'spacing' && (
            <div className={styles.barPopover} role="dialog" aria-label="Spacing sliders">
              <div className={styles.popoverRow}>
                <label htmlFor="modalLineHeight">Line Height</label>
                <span>{Number(settings.lineHeight).toFixed(2)}</span>
              </div>
              <input
                id="modalLineHeight"
                type="range"
                min="1.4"
                max="2.5"
                step="0.05"
                value={settings.lineHeight}
                onChange={(e) => updateSetting('lineHeight', parseFloat(e.target.value))}
              />
              <div className={styles.popoverRow}>
                <label htmlFor="modalLetterSpacing">Letter Spacing</label>
                <span>{Number(settings.letterSpacing).toFixed(3)}em</span>
              </div>
              <input
                id="modalLetterSpacing"
                type="range"
                min="0"
                max="0.15"
                step="0.005"
                value={settings.letterSpacing}
                onChange={(e) => updateSetting('letterSpacing', parseFloat(e.target.value))}
              />
            </div>
          )}

          <div className={styles.floatingBar} role="toolbar" aria-label="Reading accessibility tools">
            <button
              type="button"
              className={styles.iconCircleBtn}
              onClick={() => updateSetting('textSize', Math.max(14, (settings.textSize || 18) - 1))}
              aria-label="Decrease font size"
            >
              A−
            </button>
            <button
              type="button"
              className={styles.iconCircleBtn}
              onClick={() => updateSetting('textSize', Math.min(28, (settings.textSize || 18) + 1))}
              aria-label="Increase font size"
            >
              A+
            </button>
            <button
              type="button"
              className={styles.iconCircleBtn}
              onClick={() => setOpenPopover((p) => (p === 'theme' ? null : 'theme'))}
              aria-expanded={openPopover === 'theme'}
            >
              🎨 Theme
            </button>
            <button
              type="button"
              className={styles.iconCircleBtn}
              onClick={() => setOpenPopover((p) => (p === 'font' ? null : 'font'))}
              aria-expanded={openPopover === 'font'}
            >
              Aa Font
            </button>
            <button
              type="button"
              className={styles.iconCircleBtn}
              onClick={() => setOpenPopover((p) => (p === 'spacing' ? null : 'spacing'))}
              aria-expanded={openPopover === 'spacing'}
            >
              ↔ Spacing
            </button>
            <button
              type="button"
              className={`${styles.iconCircleBtn} ${settings.rulerEnabled ? styles.selBtnActive : ''}`}
              onClick={() => updateSetting('rulerEnabled', !settings.rulerEnabled)}
              aria-pressed={Boolean(settings.rulerEnabled)}
            >
              📏 Ruler
            </button>
            <button
              type="button"
              className={`${styles.iconCircleBtn} ${lineGuideEnabled ? styles.selBtnActive : ''}`}
              onClick={() => {
                const next = !lineGuideEnabled;
                setLineGuideEnabled(next);
                updateSetting('readingFocus', next);
              }}
              aria-pressed={lineGuideEnabled}
            >
              🎯 Focus Line
            </button>
            <button
              type="button"
              className={`${styles.iconCircleBtn} ${isSpeaking ? styles.selBtnActive : ''}`}
              onClick={() => (isSpeaking ? stopSpeech() : startDocumentSpeech())}
              aria-pressed={isSpeaking}
            >
              {isSpeaking ? '⏹ Stop' : '🔊 Read Aloud'}
            </button>
          </div>
        </div>
      )}

      {/* Contextual Text Selection Toolbar */}
      <SelectionToolbar
        containerRef={readingContainerRef}
        enabled={activeMode !== 'visual' && !focusLineText && !notesOpen}
        onFocusLine={(txt) => setFocusLineText(txt)}
        onSpeakSelection={(txt) => speakSingleText(txt)}
        onAddToNotes={(txt) => {
          setNoteDraftQuote(txt);
          setNotesOpen(true);
        }}
      />

      {/* Focused Line Studio Card */}
      {focusLineText && (
        <div
          className={styles.focusCardBackdrop}
          onClick={() => {
            stopSpeech();
            setFocusLineText('');
          }}
        >
          <div
            className={styles.focusCard}
            role="dialog"
            aria-modal="true"
            aria-label="Focused Reading Studio"
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className={styles.extBadge}>Line Focus Studio</span>
              <button
                type="button"
                className={styles.iconCircleBtn}
                onClick={() => {
                  stopSpeech();
                  setFocusLineText('');
                }}
              >
                ✕ Done
              </button>
            </div>
            <p className={styles.focusCardText}>{focusLineText}</p>
            <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() =>
                  isSpeaking ? stopSpeech() : speakSingleText(focusLineText)
                }
              >
                {isSpeaking ? '⏹ Stop Reading' : '🔊 Read Focused Text'}
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => {
                  setNoteDraftQuote(focusLineText);
                  setFocusLineText('');
                  setNotesOpen(true);
                }}
              >
                📝 Save to Notes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Document/Topic Notes Drawer */}
      <NotesDrawer
        isOpen={notesOpen}
        onClose={() => {
          setNotesOpen(false);
          setNoteDraftQuote('');
        }}
        noteType={item.noteType === 'topic' ? 'topic' : 'doc'}
        targetId={item.id}
        title={item.title || item.filename}
        initialDraft={noteDraftQuote}
      />
    </div>
  );
}

export default LayoutCReaderModal;
