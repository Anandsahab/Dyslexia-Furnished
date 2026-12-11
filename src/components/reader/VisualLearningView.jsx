// src/components/reader/VisualLearningView.jsx
// Visual Learning Concept Breakdown view reusing geminiService.visualizeContent schema & validation.

import { useCallback, useEffect, useRef, useState } from 'react';
import { geminiService } from '../../services/geminiService.js';
import styles from './ReaderComponents.module.css';

const sessionVisualCache = new Map();
const inFlightVisualRequests = new Map();

export function clearVisualLearningCache() {
  sessionVisualCache.clear();
  inFlightVisualRequests.clear();
}

export function validateVisualSchema(data) {
  if (!data || typeof data !== 'object') {
    return { valid: false, error: 'Visual breakdown returned an invalid response structure.' };
  }
  if (data.visualType && data.visualType !== 'concept_cards') {
    return { valid: false, error: `Unsupported visual learning type: ${data.visualType}` };
  }
  const cards = Array.isArray(data.conceptCards) ? data.conceptCards : [];
  if (cards.length === 0) {
    return { valid: false, error: 'Visual breakdown returned no concept cards for this content.' };
  }
  const hasValidCard = cards.some(
    (card) => card && typeof card.term === 'string' && card.term.trim().length > 0
  );
  if (!hasValidCard) {
    return { valid: false, error: 'Visual breakdown concept cards are missing valid terms.' };
  }
  return { valid: true, cards };
}

export function VisualLearningView({
  documentId,
  title = 'Document',
  plainText = '',
  onFallbackToReadX
}) {
  const trimmedInput = typeof plainText === 'string' ? plainText.trim() : '';
  const [status, setStatus] = useState(() =>
    trimmedInput.length < 30 ? 'empty' : 'idle'
  ); // 'idle' | 'loading' | 'ready' | 'empty' | 'error'
  const [visualData, setVisualData] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [speakingCardId, setSpeakingCardId] = useState(null);
  const mountedRef = useRef(true);
  const activeRequestRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const loadVisualBreakdown = useCallback(
    async (forceRefresh = false) => {
      const cleanedText = typeof plainText === 'string' ? plainText.trim() : '';
      if (cleanedText.length < 30) {
        setStatus('empty');
        setVisualData(null);
        setErrorMessage('');
        return;
      }

      const snippet = cleanedText.slice(0, 6000);
      const cacheKey = `${String(documentId || title)}::${snippet.length}`;
      if (!forceRefresh && sessionVisualCache.has(cacheKey)) {
        setVisualData(sessionVisualCache.get(cacheKey));
        setStatus('ready');
        setErrorMessage('');
        return;
      }

      if (forceRefresh) {
        sessionVisualCache.delete(cacheKey);
      }

      const requestToken = ++activeRequestRef.current;
      setStatus('loading');
      setErrorMessage('');

      try {
        let pendingPromise = !forceRefresh ? inFlightVisualRequests.get(cacheKey) : null;
        if (!pendingPromise) {
          pendingPromise = geminiService
            .visualizeContent(snippet, { timeoutMs: 25000 })
            .finally(() => {
              if (inFlightVisualRequests.get(cacheKey) === pendingPromise) {
                inFlightVisualRequests.delete(cacheKey);
              }
            });
          inFlightVisualRequests.set(cacheKey, pendingPromise);
        }

        const data = await pendingPromise;

        if (!mountedRef.current || activeRequestRef.current !== requestToken) return;

        const validation = validateVisualSchema(data);
        if (!validation.valid) {
          sessionVisualCache.delete(cacheKey);
          setStatus('error');
          setVisualData(null);
          setErrorMessage(validation.error);
          return;
        }

        const normalized = {
          title: data.title || title,
          visualType: data.visualType || 'concept_cards',
          summary: data.summary || '',
          conceptCards: validation.cards.map((card, index) => ({
            id: card.id || `card-${index + 1}`,
            term: card.term || `Concept ${index + 1}`,
            definition: card.definition || '',
            plainExplanation: card.plainExplanation || '',
            keyTakeaway: card.keyTakeaway || '',
            sourceQuote: card.sourceQuote || ''
          }))
        };

        sessionVisualCache.set(cacheKey, normalized);
        setVisualData(normalized);
        setStatus('ready');
      } catch (err) {
        if (!mountedRef.current || activeRequestRef.current !== requestToken) return;
        setStatus('error');
        setVisualData(null);
        setErrorMessage(
          err?.message ||
            'Visual Learning is temporarily unavailable. Standard and ReadX reading modes remain fully available.'
        );
      }
    },
    [documentId, plainText, title]
  );

  useEffect(() => {
    loadVisualBreakdown(false);
  }, [loadVisualBreakdown]);

  function handleSpeakCard(card) {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;

    if (speakingCardId === card.id) {
      window.speechSynthesis.cancel();
      setSpeakingCardId(null);
      return;
    }

    window.speechSynthesis.cancel();
    const parts = [card.term, card.definition, card.plainExplanation, card.keyTakeaway].filter(Boolean);
    const utterance = new SpeechSynthesisUtterance(parts.join('. '));
    utterance.rate = 0.95;
    utterance.onend = () => setSpeakingCardId(null);
    utterance.onerror = () => setSpeakingCardId(null);
    setSpeakingCardId(card.id);
    window.speechSynthesis.speak(utterance);
  }

  if (status === 'empty') {
    return (
      <div className={styles.statusCard} role="status">
        <span className={styles.visualBadge}>Visual Learning</span>
        <h3>Insufficient Text for Visual Breakdown</h3>
        <p className="text-secondary">
          Visual Learning requires at least 30 characters of readable text. Try reading the document
          in Standard or ReadX mode.
        </p>
        {onFallbackToReadX && (
          <button type="button" className="btn btn-primary btn-sm" onClick={onFallbackToReadX}>
            Switch to ReadX Mode
          </button>
        )}
      </div>
    );
  }

  if (status === 'loading' || status === 'idle') {
    return (
      <div className={styles.statusCard} role="status" aria-live="polite">
        <span className={styles.visualBadge}>Visual Learning</span>
        <h3>Generating Concept Breakdown...</h3>
        <p className="text-secondary">
          Organizing key definitions and takeaways from <strong>{title}</strong>.
        </p>
        {onFallbackToReadX && (
          <button type="button" className="btn btn-outline btn-sm" onClick={onFallbackToReadX}>
            Continue in ReadX Mode
          </button>
        )}
      </div>
    );
  }

  if (status === 'error' || !visualData) {
    return (
      <div className={styles.statusCard} role="alert">
        <span className={styles.visualBadge}>Visual Learning Unavailable</span>
        <h3>Could Not Generate Visual Cards</h3>
        <p className="text-secondary">{errorMessage}</p>
        <div className={styles.visualActions}>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => loadVisualBreakdown(true)}
          >
            ↻ Retry Visual Learning
          </button>
          {onFallbackToReadX && (
            <button type="button" className="btn btn-outline btn-sm" onClick={onFallbackToReadX}>
              Read in ReadX Mode
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <section className={styles.visualWrap} aria-label="Visual Learning Concept Breakdown">
      <header className={styles.visualHeader}>
        <div>
          <span className={styles.visualBadge}>Visual Learning · Gemini Schema</span>
          <h2 className={styles.visualTitle}>{visualData.title}</h2>
          {visualData.summary && <p className={styles.visualSummary}>{visualData.summary}</p>}
        </div>
        <div className={styles.visualActions}>
          <span className={styles.conceptIndex}>
            {visualData.conceptCards.length} Concepts
          </span>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => loadVisualBreakdown(true)}
          >
            ↻ Refresh
          </button>
        </div>
      </header>

      <div className={styles.conceptGrid}>
        {visualData.conceptCards.map((card, idx) => (
          <article key={card.id} className={styles.conceptCard}>
            <div className={styles.conceptHeader}>
              <h3 className={styles.conceptTerm}>{card.term}</h3>
              <span className={styles.conceptIndex}>#{idx + 1}</span>
            </div>

            {card.definition && <p className={styles.conceptDef}>{card.definition}</p>}

            {card.plainExplanation && (
              <p className={styles.conceptExplain}>
                <strong>Plain explanation: </strong>
                {card.plainExplanation}
              </p>
            )}

            {card.keyTakeaway && (
              <div className={styles.conceptTakeaway}>
                💡 Key Takeaway: {card.keyTakeaway}
              </div>
            )}

            {card.sourceQuote && (
              <blockquote className={styles.conceptQuote}>"{card.sourceQuote}"</blockquote>
            )}

            {typeof window !== 'undefined' && 'speechSynthesis' in window && (
              <div>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => handleSpeakCard(card)}
                >
                  {speakingCardId === card.id ? '⏹ Stop Audio' : '🔊 Read Card'}
                </button>
              </div>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}

export default VisualLearningView;
