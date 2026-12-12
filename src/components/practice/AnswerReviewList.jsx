// src/components/practice/AnswerReviewList.jsx
import React, { useMemo, useState } from 'react';
import { filterReviewItems } from '../../utils/practiceEngine.js';
import styles from '../../pages/PracticePage.module.css';

export function AnswerReviewList({ items = [], heading = 'Answer Breakdown & Explanations' }) {
  const [filter, setFilter] = useState('all');

  const counts = useMemo(() => {
    const correct = items.filter((item) => Boolean(item.isCorrect)).length;
    return {
      all: items.length,
      correct,
      incorrect: items.length - correct
    };
  }, [items]);

  const filtered = useMemo(() => filterReviewItems(items, filter), [items, filter]);

  return (
    <section className={styles.reviewSection} aria-label={heading}>
      <div className={styles.reviewHeader}>
        <div>
          <span className="text-label">Answer Review</span>
          <h3 className={styles.playerTitle}>{heading}</h3>
        </div>
        <div className={styles.filterTabs} role="group" aria-label="Filter answer review">
          <button
            type="button"
            className={`${styles.filterChip} ${filter === 'all' ? styles.filterChipActive : ''}`}
            aria-pressed={filter === 'all'}
            onClick={() => setFilter('all')}
          >
            All ({counts.all})
          </button>
          <button
            type="button"
            className={`${styles.filterChip} ${filter === 'correct' ? styles.filterChipActive : ''}`}
            aria-pressed={filter === 'correct'}
            onClick={() => setFilter('correct')}
          >
            Correct ({counts.correct})
          </button>
          <button
            type="button"
            className={`${styles.filterChip} ${filter === 'incorrect' ? styles.filterChipActive : ''}`}
            aria-pressed={filter === 'incorrect'}
            onClick={() => setFilter('incorrect')}
          >
            Incorrect ({counts.incorrect})
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className={styles.emptyStateCard}>
          <p>No questions match the selected filter ({filter}).</p>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => setFilter('all')}>
            Show All Questions
          </button>
        </div>
      ) : (
        <div className={styles.reviewList}>
          {filtered.map((item) => {
            const selected = typeof item.selectedIndex === 'number' && item.selectedIndex >= 0
              ? item.selectedIndex
              : null;
            return (
              <article
                key={item.index}
                className={`${styles.reviewCard} ${item.isCorrect ? styles.reviewCardCorrect : styles.reviewCardIncorrect}`}
              >
                <div className={styles.questionMetaRow}>
                  <span className={styles.questionNumber}>
                    Question {item.index + 1} of {items.length}
                  </span>
                  <span className={item.isCorrect ? styles.reviewBadgeCorrect : styles.reviewBadgeIncorrect}>
                    {item.isCorrect ? 'Correct ✓' : (selected === null ? 'Unanswered ⊘' : 'Incorrect ✗')}
                  </span>
                </div>

                <h4 className={styles.questionText}>{item.question}</h4>

                <div className={styles.optionsList}>
                  {(item.options || []).map((optText, optIdx) => {
                    const isCorrectChoice = item.correctIndex === optIdx;
                    const isUserWrongChoice = selected === optIdx && !isCorrectChoice;

                    return (
                      <div
                        key={optIdx}
                        className={`${styles.reviewOption} ${
                          isCorrectChoice
                            ? styles.reviewOptionCorrect
                            : (isUserWrongChoice ? styles.reviewOptionWrong : '')
                        }`}
                      >
                        <div className={styles.controlsGroup}>
                          <span className={styles.optionKey}>{String.fromCharCode(65 + optIdx)}</span>
                          <span className={styles.optionText}>{optText}</span>
                        </div>
                        {isCorrectChoice && (
                          <span className={styles.reviewBadgeCorrect}>Correct Answer ✓</span>
                        )}
                        {isUserWrongChoice && (
                          <span className={styles.reviewBadgeIncorrect}>Your Answer ✗</span>
                        )}
                      </div>
                    );
                  })}
                </div>

                {item.explanation && (
                  <div className={styles.reviewExplanation}>
                    <strong>Explanation:</strong> {item.explanation}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
