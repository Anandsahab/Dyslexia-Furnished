// src/components/practice/WeeklyTestPlayer.jsx
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { storageService } from '../../services/storageService.js';
import { DEFAULT_WEEKLY_DURATION_MINUTES, formatWeeklyTimer } from '../../data/weeklyTestsData.js';
import {
  computeElapsedWeeklySeconds,
  createSingleFlightGuard,
  createWeeklyTimerState,
  tickWeeklyTimer
} from '../../utils/practiceEngine.js';
import { AnswerReviewList } from './AnswerReviewList.jsx';
import styles from '../../pages/PracticePage.module.css';

export function WeeklyTestPlayer({
  weeklyTest,
  userId,
  initialRemainingSeconds,
  onCompleted,
  onExit
}) {
  const questions = Array.isArray(weeklyTest?.questions) ? weeklyTest.questions : [];
  const total = questions.length;
  const durationMinutes = weeklyTest?.durationMinutes || DEFAULT_WEEKLY_DURATION_MINUTES;

  const baseTimer = createWeeklyTimerState(durationMinutes);
  const startingRemaining = typeof initialRemainingSeconds === 'number' && initialRemainingSeconds > 0
    ? Math.min(baseTimer.totalSeconds, Math.floor(initialRemainingSeconds))
    : baseTimer.remainingSeconds;

  const [currentIndex, setCurrentIndex] = useState(0);
  const [userAnswers, setUserAnswers] = useState(() => Array(total).fill(null));
  const [remainingSeconds, setRemainingSeconds] = useState(startingRemaining);
  const [confirmUnanswered, setConfirmUnanswered] = useState(false);
  const [showReview, setShowReview] = useState(false);
  const [resultData, setResultData] = useState(null);
  const [autoSubmittedNotice, setAutoSubmittedNotice] = useState(false);
  const [duplicateAttemptAlert, setDuplicateAttemptAlert] = useState(false);

  const submitGuardRef = useRef(createSingleFlightGuard());
  const latestStateRef = useRef({
    answers: userAnswers,
    remaining: startingRemaining
  });

  useEffect(() => {
    latestStateRef.current = {
      answers: userAnswers,
      remaining: remainingSeconds
    };
  }, [userAnswers, remainingSeconds]);

  const finalizeSubmission = useCallback(({ autoSubmitted = false } = {}) => {
    if (!weeklyTest || !submitGuardRef.current.tryAcquire()) {
      return false;
    }

    const { answers, remaining } = latestStateRef.current;
    const evaluation = storageService.evaluateWeeklyTestAttempt(weeklyTest.id, answers);
    if (!evaluation) return false;

    const elapsedSeconds = autoSubmitted
      ? baseTimer.totalSeconds
      : computeElapsedWeeklySeconds(baseTimer.totalSeconds, remaining);

    const recorded = storageService.recordWeeklyTestResult(
      weeklyTest.id,
      evaluation.score,
      evaluation.total,
      elapsedSeconds,
      evaluation.reviewItems,
      userId
    );

    setConfirmUnanswered(false);
    setAutoSubmittedNotice(autoSubmitted);
    setResultData({
      ...evaluation,
      timeFormatted: recorded.timeFormatted,
      timeTakenSeconds: recorded.timeTakenSeconds
    });

    if (typeof onCompleted === 'function') {
      onCompleted(recorded);
    }
    return true;
  }, [weeklyTest, baseTimer.totalSeconds, userId, onCompleted]);

  // Reset cleanly when test ID or user changes
  useEffect(() => {
    submitGuardRef.current.reset();
    setCurrentIndex(0);
    setUserAnswers(Array(questions.length).fill(null));
    setRemainingSeconds(startingRemaining);
    setConfirmUnanswered(false);
    setShowReview(false);
    setResultData(null);
    setAutoSubmittedNotice(false);
    setDuplicateAttemptAlert(false);
  }, [weeklyTest?.id, userId, questions.length, startingRemaining]);

  // 20-minute countdown timer with automatic submission at 0 and zero interval leaks
  useEffect(() => {
    if (!weeklyTest || resultData) return undefined;

    const intervalId = setInterval(() => {
      setRemainingSeconds((prev) => {
        const nextState = tickWeeklyTimer(prev);
        latestStateRef.current.remaining = nextState.remainingSeconds;
        if (nextState.expired) {
          clearInterval(intervalId);
          finalizeSubmission({ autoSubmitted: true });
        }
        return nextState.remainingSeconds;
      });
    }, 1000);

    return () => clearInterval(intervalId);
  }, [weeklyTest, resultData, finalizeSubmission]);

  if (!weeklyTest || total === 0) {
    return (
      <div className={styles.emptyStateCard}>
        <h3>Weekly Evaluation Unavailable</h3>
        <p>No questions found for this weekly evaluation.</p>
        <button type="button" className="btn btn-primary" onClick={onExit}>
          ← Back to Practice
        </button>
      </div>
    );
  }

  if (resultData) {
    const summaryMessage = resultData.percentage >= 90
      ? `Mastery level achieved! Outstanding understanding of ${weeklyTest.category} concepts.`
      : (resultData.percentage >= 75
        ? 'Great job! You have a solid grasp of this week’s curriculum.'
        : (resultData.percentage >= 50
          ? 'Good effort. Review the explanations to reinforce key concepts.'
          : 'Completed. Review the answer explanations to prepare for upcoming material.'));

    return (
      <div data-testid="weekly-test-result">
        {autoSubmittedNotice && (
          <div className={`${styles.statusBanner} ${styles.statusBannerWarning}`} role="status">
            <span>20-minute timer expired — your weekly evaluation was submitted automatically.</span>
          </div>
        )}

        <div className={styles.resultCard}>
          <span className={styles.weeklyBadge}>WEEKLY TEST RESULT</span>
          <h2 className={styles.playerTitle}>{weeklyTest.weekLabel} · {weeklyTest.title}</h2>

          <div className={styles.scoreHero}>
            <div className={styles.scoreNumberMain} data-testid="weekly-result-score">
              {resultData.score} / {resultData.total}
            </div>
            <div className={styles.scorePctBadge}>{resultData.percentage}%</div>
          </div>

          <p className={styles.weeklyDesc} aria-live="polite">{summaryMessage}</p>

          <div className={styles.metricsGrid}>
            <div className={styles.metricBox}>
              <span className={styles.metricLabel}>Score</span>
              <span className={styles.metricVal}>{resultData.score} / {resultData.total}</span>
            </div>
            <div className={styles.metricBox}>
              <span className={styles.metricLabel}>Percentage</span>
              <span className={styles.metricVal}>{resultData.percentage}%</span>
            </div>
            <div className={styles.metricBox}>
              <span className={styles.metricLabel}>Correct</span>
              <span className={`${styles.metricVal} ${styles.valCorrect}`}>{resultData.correctCount}</span>
            </div>
            <div className={styles.metricBox}>
              <span className={styles.metricLabel}>Incorrect</span>
              <span className={`${styles.metricVal} ${styles.valIncorrect}`}>{resultData.incorrectCount}</span>
            </div>
            <div className={styles.metricBox}>
              <span className={styles.metricLabel}>Time Taken</span>
              <span className={styles.metricVal}>{resultData.timeFormatted}</span>
            </div>
          </div>

          <div className={`${styles.statusBanner} ${styles.statusBannerInfo}`}>
            <span>🔒 Next weekly test unlocks in <strong>7 days</strong>. You can review your answers below.</span>
          </div>

          {duplicateAttemptAlert && (
            <div className={`${styles.statusBanner} ${styles.statusBannerWarning}`} role="status">
              <span>This weekly evaluation is already completed. Next test unlocks after the 7-day cooldown.</span>
            </div>
          )}

          <div className={styles.resultActions}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setShowReview((prev) => !prev)}
            >
              {showReview ? 'Hide Answer Review' : 'Review Answers'}
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => {
                const check = storageService.canStartWeeklyTest(weeklyTest.id, userId);
                if (!check.allowed) {
                  setDuplicateAttemptAlert(true);
                }
              }}
            >
              Retake Status
            </button>
            <button type="button" className="btn btn-outline" onClick={onExit}>
              ← Back to Practice
            </button>
          </div>
        </div>

        {showReview && (
          <AnswerReviewList
            items={resultData.reviewItems}
            heading={`Review Answers · ${weeklyTest.weekLabel} ${weeklyTest.category}`}
          />
        )}
      </div>
    );
  }

  const answeredCount = userAnswers.filter((a) => typeof a === 'number').length;
  const currentQ = questions[currentIndex];
  const currentSelected = userAnswers[currentIndex];
  const progressPct = total > 0 ? Math.round(((currentIndex + 1) / total) * 100) : 0;

  const isWarning = remainingSeconds > 0 && remainingSeconds <= 300;
  const isCritical = remainingSeconds > 0 && remainingSeconds <= 60;
  const timerClass = `${styles.timerBadge} ${
    isCritical ? styles.timerCritical : (isWarning ? styles.timerWarning : '')
  }`;

  function handleSelectOption(optIdx) {
    if (submitGuardRef.current.isSubmitted()) return;
    setConfirmUnanswered(false);
    setUserAnswers((prev) => {
      const next = [...prev];
      next[currentIndex] = optIdx;
      latestStateRef.current.answers = next;
      return next;
    });
  }

  function handleManualSubmitClick() {
    if (submitGuardRef.current.isSubmitted()) return;
    const unanswered = total - answeredCount;
    if (unanswered > 0 && !confirmUnanswered) {
      setConfirmUnanswered(true);
      return;
    }
    finalizeSubmission({ autoSubmitted: false });
  }

  return (
    <div className={styles.playerLayout} data-testid="weekly-test-player">
      <div className={styles.playerTopBar}>
        <div>
          <span className="text-label">{weeklyTest.weekLabel.toUpperCase()} · {weeklyTest.category}</span>
          <h2 className={styles.playerTitle}>{weeklyTest.title}</h2>
        </div>

        <div
          className={timerClass}
          data-testid="weekly-timer-badge"
          aria-live={isCritical ? 'assertive' : 'off'}
          aria-label={`Time remaining ${formatWeeklyTimer(remainingSeconds)}`}
        >
          <span aria-hidden="true">⏱</span>
          <span data-testid="weekly-timer-display">{formatWeeklyTimer(remainingSeconds)}</span>
        </div>
      </div>

      <div className={styles.navStrip}>
        <div className={styles.navMetaRow}>
          <span>Question {currentIndex + 1} of {total}</span>
          <span>{answeredCount} of {total} answered</span>
        </div>

        <div className={styles.navPills} role="navigation" aria-label="Weekly test question navigator">
          {questions.map((_, idx) => {
            const isAnswered = typeof userAnswers[idx] === 'number';
            const isActive = idx === currentIndex;
            return (
              <button
                key={idx}
                type="button"
                aria-label={`Question ${idx + 1}${isAnswered ? ' answered' : ' unanswered'}`}
                aria-current={isActive ? 'step' : undefined}
                className={`${styles.navPill} ${isAnswered ? styles.navPillAnswered : ''} ${
                  isActive ? styles.navPillActive : ''
                }`}
                onClick={() => {
                  setConfirmUnanswered(false);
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
          <span className={styles.questionNumber}>Question {String(currentIndex + 1).padStart(2, '0')}</span>
          <span className={`${styles.answeredBadge} ${typeof currentSelected === 'number' ? styles.answeredBadgeDone : ''}`}>
            {typeof currentSelected === 'number' ? 'Answered ✓' : 'Not Answered'}
          </span>
        </div>

        <h3 className={styles.questionText}>{currentQ.q}</h3>

        <div className={styles.optionsList} role="radiogroup" aria-label={`Question ${currentIndex + 1} options`}>
          {currentQ.options.map((optText, optIdx) => {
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
              data-testid="weekly-submit-btn"
              onClick={handleManualSubmitClick}
            >
              Submit Test ✓
            </button>
          </div>
        </div>

        {confirmUnanswered && (
          <div className={styles.confirmPromptBox} role="alert" data-testid="weekly-confirm-box">
            <span>
              You have {total - answeredCount} unanswered question{total - answeredCount === 1 ? '' : 's'}. Submit weekly test now?
            </span>
            <div className={styles.controlsGroup}>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setConfirmUnanswered(false)}>
                Review Unanswered
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                data-testid="weekly-confirm-submit-btn"
                onClick={() => finalizeSubmission({ autoSubmitted: false })}
              >
                Confirm Submit
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
