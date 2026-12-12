// src/components/practice/WeeklyRoadmapSection.jsx
import React, { useEffect, useState } from 'react';
import { formatRemainingCooldown } from '../../services/storageService.js';
import { DEFAULT_WEEKLY_DURATION_MINUTES } from '../../data/weeklyTestsData.js';
import styles from '../../pages/PracticePage.module.css';

export function WeeklyRoadmapSection({
  progression,
  weeklyStats,
  allWeeklyTests = [],
  userId,
  canStartFn,
  onStartWeeklyTest,
  onRefreshProgression,
  errorNotice
}) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  const isLockedCooldown = Boolean(
    progression && progression.isLocked && !progression.allCompleted && progression.nextUnlockTimestamp > 0
  );

  useEffect(() => {
    setNowMs(Date.now());
    if (!isLockedCooldown) return undefined;

    const timer = setInterval(() => {
      const currentNow = Date.now();
      setNowMs(currentNow);
      if (currentNow >= progression.nextUnlockTimestamp) {
        clearInterval(timer);
        if (typeof onRefreshProgression === 'function') {
          onRefreshProgression();
        }
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [isLockedCooldown, progression?.nextUnlockTimestamp, onRefreshProgression]);

  if (!progression || allWeeklyTests.length === 0) {
    return null;
  }

  const activeTest = allWeeklyTests.find((t) => t.id === progression.currentWeekId) || allWeeklyTests[0];
  const remainingCooldownMs = isLockedCooldown
    ? Math.max(0, progression.nextUnlockTimestamp - nowMs)
    : 0;
  const countdownText = formatRemainingCooldown(remainingCooldownMs);

  const prevCompleted = progression.lastCompletedInfo
    ? allWeeklyTests.find((t) => t.id === progression.lastCompletedInfo.weekId)
    : null;

  const canStartResult = typeof canStartFn === 'function'
    ? canStartFn(activeTest.id, userId, nowMs)
    : { allowed: !progression.isLocked && !progression.allCompleted };

  const statusBadgeText = progression.allCompleted
    ? 'ALL COMPLETED ✓'
    : (isLockedCooldown && remainingCooldownMs > 0 ? '🔒 LOCKED' : 'AVAILABLE');

  const statusBadgeClass = progression.allCompleted
    ? styles.statusCompleted
    : (isLockedCooldown && remainingCooldownMs > 0 ? styles.statusLocked : styles.statusAvailable);

  return (
    <section className={styles.weeklySection} id="weeklyPracticeSection" aria-labelledby="weekly-eval-heading">
      <div>
        <span className="text-label">Weekly Evaluation</span>
        <h2 className={styles.weeklySectionTitle} id="weekly-eval-heading">
          WEEKLY PRACTICE TEST
        </h2>
        <p className={styles.weeklySectionSubtitle}>
          Complete all 8 weekly evaluations in sequential order. Each evaluation features 15 questions and a 20-minute timer, with a 7-day unlock cadence between consecutive weeks.
        </p>
      </div>

      {errorNotice && (
        <div className={`${styles.statusBanner} ${styles.statusBannerWarning}`} role="alert">
          <span>{errorNotice}</span>
        </div>
      )}

      <div className={styles.weeklyFeaturedCard} data-testid="weekly-featured-card">
        <div className={styles.weeklyCardKicker}>
          <span className={styles.weeklyPulseDot} aria-hidden="true" />
          <span className="text-label">
            {progression.allCompleted ? 'CURRICULUM COMPLETE' : 'CURRENT EVALUATION'}
          </span>
          <span className={`${styles.weeklyStatusBadge} ${statusBadgeClass}`} data-testid="weekly-status-badge">
            {statusBadgeText}
          </span>
        </div>

        <div className={styles.weeklyIdentity}>
          <span className={styles.weeklyBadge}>
            {activeTest.weekLabel.toUpperCase()} · {activeTest.category}
          </span>
          <h3 className={styles.weeklyTitle}>{activeTest.title}</h3>
        </div>

        <p className={styles.weeklyDesc}>{activeTest.desc}</p>

        {isLockedCooldown && remainingCooldownMs > 0 && (
          <div className={styles.cooldownBox} data-testid="weekly-cooldown-box" role="status" aria-live="polite">
            <div className={styles.cooldownHeader}>
              <span aria-hidden="true">🔒</span>
              <span>7-DAY COOLDOWN · AVAILABLE IN</span>
            </div>
            <div className={styles.cooldownTimerHero} data-testid="weekly-cooldown-timer">
              {countdownText}
            </div>
            <p className={styles.cooldownSubtext}>
              Your next weekly evaluation unlocks sequentially 7 days after completing the previous test.
            </p>
          </div>
        )}

        {(progression.allCompleted || (isLockedCooldown && progression.lastCompletedInfo)) && (
          <div className={styles.completedNotice} data-testid="weekly-completed-notice">
            <span className={styles.compCheckIcon} aria-hidden="true">✓</span>
            <div>
              <div className={styles.compNoticeTitle}>
                {progression.allCompleted
                  ? 'All 8 Weekly Evaluations Completed!'
                  : `${prevCompleted ? prevCompleted.weekLabel : 'Previous Week'} Completed ✓`}
              </div>
              <div className={styles.compNoticeScore}>
                {progression.allCompleted
                  ? `Average Score: ${weeklyStats?.averageScore ?? 0}% · Best Score: ${weeklyStats?.bestScore ?? 0}%`
                  : `Score: ${progression.lastCompletedInfo.percentage}% (${progression.lastCompletedInfo.score}/${progression.lastCompletedInfo.total})`}
              </div>
            </div>
          </div>
        )}

        <div className={styles.weeklyMetaRow}>
          <div className={styles.weeklyMetaItem}>
            <span><strong>{activeTest.questions?.length || 15}</strong> Questions</span>
          </div>
          <div className={styles.weeklyMetaItem}>
            <span><strong>{activeTest.durationMinutes || DEFAULT_WEEKLY_DURATION_MINUTES}</strong> Minutes</span>
          </div>
          {weeklyStats && weeklyStats.completedCount > 0 && (
            <div className={styles.weeklyMetaItem}>
              <span>Best Score: <strong>{weeklyStats.bestScore}%</strong></span>
            </div>
          )}
        </div>

        <div className={styles.weeklyActionWrap}>
          {progression.allCompleted ? (
            <button type="button" className="btn btn-outline btn-lg" disabled>
              CURRICULUM COMPLETED ✓
            </button>
          ) : canStartResult.allowed ? (
            <button
              type="button"
              className="btn btn-primary btn-lg"
              data-testid="start-weekly-test-btn"
              onClick={() => onStartWeeklyTest(activeTest.id)}
            >
              START TEST →
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-outline btn-lg"
              disabled
              data-testid="start-weekly-test-btn"
            >
              🔒 LOCKED · AVAILABLE IN {countdownText}
            </button>
          )}
        </div>

        <div className={styles.roadmapContainer}>
          <div className={styles.roadmapLabel}>
            Weekly Curriculum Progression (Weeks 01–08) · {progression.completedCount} / {allWeeklyTests.length} Completed
          </div>

          <div className={styles.roadmapTrack} data-testid="weekly-roadmap-track">
            {allWeeklyTests.map((weekTest) => {
              const completedInfo = progression.completedWeeks?.[weekTest.id] || null;
              const isCompleted = Boolean(completedInfo);
              const isCurrent = weekTest.id === progression.currentWeekId && !progression.allCompleted;
              const isCooldownLocked = isCurrent && isLockedCooldown && remainingCooldownMs > 0;
              const isStepLocked = !isCompleted && (!isCurrent || isCooldownLocked);

              const icon = isCompleted ? '✓' : (isStepLocked ? '🔒' : '●');
              const statusLabel = isCompleted
                ? `Completed · ${completedInfo.percentage}%`
                : (isCooldownLocked
                  ? `Cooldown · ${countdownText}`
                  : (isCurrent ? 'Ready to Start' : 'Locked'));

              return (
                <div
                  key={weekTest.id}
                  data-week-id={weekTest.id}
                  data-week-state={isCompleted ? 'completed' : (isStepLocked ? 'locked' : 'available')}
                  className={`${styles.roadmapStep} ${
                    isCompleted ? styles.stepCompleted : ''
                  } ${isCurrent ? styles.stepCurrent : ''} ${
                    isStepLocked ? styles.stepLocked : ''
                  }`}
                >
                  <span className={styles.roadmapStepIcon} aria-hidden="true">{icon}</span>
                  <div className={styles.roadmapStepInfo}>
                    <span className={styles.roadmapStepWeek}>{weekTest.weekLabel}</span>
                    <span className={styles.roadmapStepName} title={weekTest.title}>{weekTest.title}</span>
                    <span className={styles.roadmapStepStatus}>{statusLabel}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
