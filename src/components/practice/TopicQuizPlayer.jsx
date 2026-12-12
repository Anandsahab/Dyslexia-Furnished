// src/components/practice/TopicQuizPlayer.jsx
import React, { useEffect, useRef, useState } from 'react';
import { storageService } from '../../services/storageService.js';
import { createSingleFlightGuard } from '../../utils/practiceEngine.js';
import { AnswerReviewList } from './AnswerReviewList.jsx';
import styles from '../../pages/PracticePage.module.css';

export function TopicQuizPlayer({
  quizId,
  quiz,
  sourceTopic,
  userId,
  onCompleted,
  onExit
}) {
  const questions = Array.isArray(quiz?.questions) ? quiz.questions : [];
  const total = questions.length;

  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState(() => Array(total).fill(null));
  const [evaluation, setEvaluation] = useState(null);
  const [unansweredWarning, setUnansweredWarning] = useState(false);

  const submitGuardRef = useRef(createSingleFlightGuard());

  // Reset player cleanly if quizId or user changes
  useEffect(() => {
    setCurrentIndex(0);
    setSelectedAnswers(Array(questions.length).fill(null));
    setEvaluation(null);
    setUnansweredWarning(false);
    submitGuardRef.current.reset();
  }, [quizId, userId, questions.length]);

  if (!quiz || total === 0) {
    return (
      <div className={styles.emptyStateCard}>
        <h3>Quiz Unavailable</h3>
        <p>This quiz currently has no questions available.</p>
        <button type="button" className="btn btn-primary" onClick={onExit}>
          ← Back to Practice Hub
        </button>
      </div>
    );
  }

  const answeredCount = selectedAnswers.filter((ans) => typeof ans === 'number').length;

  function handleSelectOption(optIdx) {
    if (submitGuardRef.current.isSubmitted()) return;
    setUnansweredWarning(false);
    setSelectedAnswers((prev) => {
      const next = [...prev];
      next[currentIndex] = optIdx;
      return next;
    });
  }

  function handleSubmit(force = false) {
    if (!force && answeredCount < total && !unansweredWarning) {
      setUnansweredWarning(true);
      return;
    }
    if (!submitGuardRef.current.tryAcquire()) return;

    const result = storageService.evaluateTopicQuizAttempt(quizId, selectedAnswers);
    if (!result) return;

    storageService.recordTopicPractice(
      sourceTopic || quizId,
      result.score,
      result.total,
      quiz.title,
      selectedAnswers,
      userId
    );

    setUnansweredWarning(false);
    setEvaluation(result);
    if (typeof onCompleted === 'function') {
      onCompleted(result);
    }
  }

  function handleRetry() {
    submitGuardRef.current.reset();
    setCurrentIndex(0);
    setSelectedAnswers(Array(total).fill(null));
    setEvaluation(null);
    setUnansweredWarning(false);
  }

  if (evaluation) {
    const incorrectCount = Math.max(0, evaluation.total - evaluation.score);
    const resultMsg = evaluation.percentage >= 80
      ? `Excellent work on ${quiz.title}!`
      : (evaluation.percentage >= 60
        ? `Good effort on ${quiz.title}. Review the explanations and try again.`
        : `Keep studying ${quiz.category} topics and retake the quiz.`);

    return (
      <div data-testid="topic-quiz-result">
        <div className={styles.resultCard}>
          <span className="text-label">Topic Quiz Complete · {quiz.category}</span>
          <h2 className={styles.playerTitle}>{quiz.title}</h2>

          <div className={styles.scoreHero}>
            <div className={styles.scoreNumberMain} data-testid="topic-result-score">
              {evaluation.score} / {evaluation.total}
            </div>
            <div className={styles.scorePctBadge}>{evaluation.percentage}%</div>
          </div>

          <p className={styles.weeklyDesc} aria-live="polite">{resultMsg}</p>

          <div className={styles.metricsGrid}>
            <div className={styles.metricBox}>
              <span className={styles.metricLabel}>Score</span>
              <span className={styles.metricVal}>{evaluation.score} / {evaluation.total}</span>
            </div>
            <div className={styles.metricBox}>
              <span className={styles.metricLabel}>Accuracy</span>
              <span className={styles.metricVal}>{evaluation.percentage}%</span>
            </div>
            <div className={styles.metricBox}>
              <span className={styles.metricLabel}>Correct</span>
              <span className={`${styles.metricVal} ${styles.valCorrect}`}>{evaluation.score}</span>
            </div>
            <div className={styles.metricBox}>
              <span className={styles.metricLabel}>Incorrect</span>
              <span className={`${styles.metricVal} ${styles.valIncorrect}`}>{incorrectCount}</span>
            </div>
          </div>

          <div className={styles.resultActions}>
            <button type="button" className="btn btn-primary" onClick={handleRetry}>
              Try Again
            </button>
            <button type="button" className="btn btn-outline" onClick={onExit}>
              All Quizzes
            </button>
          </div>
        </div>

        <AnswerReviewList
          items={evaluation.breakdown}
          heading={`Review Answers · ${quiz.title}`}
        />
      </div>
    );
  }

  const currentQuestion = questions[currentIndex];
  const currentSelected = selectedAnswers[currentIndex];
  const progressPct = total > 0 ? Math.round((answeredCount / total) * 100) : 0;

  return (
    <div className={styles.playerLayout} data-testid="topic-quiz-player">
      <div className={styles.playerTopBar}>
        <div>
          <span className="text-label">{quiz.category} · Topic Practice</span>
          <h2 className={styles.playerTitle}>{quiz.title}</h2>
        </div>
        <button type="button" className="btn btn-outline btn-sm" onClick={onExit}>
          ← Back to Practice Hub
        </button>
      </div>

      <div className={styles.navStrip}>
        <div className={styles.navMetaRow}>
          <span>Question {currentIndex + 1} of {total}</span>
          <span>{answeredCount} of {total} answered</span>
        </div>

        <div className={styles.navPills} role="navigation" aria-label="Quiz questions">
          {questions.map((_, idx) => {
            const isAnswered = typeof selectedAnswers[idx] === 'number';
            const isActive = idx === currentIndex;
            return (
              <button
                key={idx}
                type="button"
                aria-label={`Go to question ${idx + 1}${isAnswered ? ' (answered)' : ''}`}
                aria-current={isActive ? 'step' : undefined}
                className={`${styles.navPill} ${isAnswered ? styles.navPillAnswered : ''} ${
                  isActive ? styles.navPillActive : ''
                }`}
                onClick={() => {
                  setUnansweredWarning(false);
                  setCurrentIndex(idx);
                }}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>

        <div className={styles.progressTrack} aria-hidden="true">
          <div className={styles.progressFill} style={{ width: `${progressPct}%` }} />
        </div>
      </div>

      <div className={styles.questionCard}>
        <div className={styles.questionMetaRow}>
          <span className={styles.questionNumber}>
            Question {String(currentIndex + 1).padStart(2, '0')}
          </span>
          <span className={`${styles.answeredBadge} ${typeof currentSelected === 'number' ? styles.answeredBadgeDone : ''}`}>
            {typeof currentSelected === 'number' ? 'Answered ✓' : 'Select an option'}
          </span>
        </div>

        <h3 className={styles.questionText}>{currentQuestion.q}</h3>

        <div className={styles.optionsList} role="radiogroup" aria-label={`Question ${currentIndex + 1} options`}>
          {currentQuestion.options.map((optText, optIdx) => {
            const isSelected = currentSelected === optIdx;
            return (
              <button
                key={optIdx}
                type="button"
                role="radio"
                aria-checked={isSelected}
                className={`${styles.optionButton} ${isSelected ? styles.optionSelected : ''}`}
                onClick={() => handleSelectOption(optIdx)}
              >
                <span className={styles.optionKey}>{String.fromCharCode(65 + optIdx)}</span>
                <span className={styles.optionText}>{optText}</span>
              </button>
            );
          })}
        </div>

        <div className={styles.controlsRow}>
          <button
            type="button"
            className="btn btn-outline"
            disabled={currentIndex === 0}
            onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
          >
            ← Previous
          </button>

          <div className={styles.controlsGroup}>
            {currentIndex < total - 1 && (
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setCurrentIndex((prev) => Math.min(total - 1, prev + 1))}
              >
                Next Question →
              </button>
            )}
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => handleSubmit(false)}
            >
              Submit Quiz ✓
            </button>
          </div>
        </div>

        {unansweredWarning && (
          <div className={styles.confirmPromptBox} role="alert">
            <span>
              You have {total - answeredCount} unanswered question{total - answeredCount === 1 ? '' : 's'}. Submit anyway?
            </span>
            <div className={styles.controlsGroup}>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setUnansweredWarning(false)}>
                Keep Answering
              </button>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => handleSubmit(true)}>
                Confirm Submit
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
