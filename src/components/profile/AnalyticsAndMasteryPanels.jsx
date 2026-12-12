// src/components/profile/AnalyticsAndMasteryPanels.jsx
import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { formatRemainingCooldown } from '../../services/storageService.js';
import {
  buildTopicMasterySummary,
  computeCategoryProgress,
  formatCompactWords,
  formatMinutesDuration
} from '../../utils/profileHelpers.js';
import styles from '../../pages/ProfilePage.module.css';

export function ProfileMetricsStrip({ stats }) {
  const sessions = stats?.readingSessions || 0;
  const words = stats?.wordsRead || 0;
  const accuracy = stats?.practiceAccuracy || 0;
  const timeMin = stats?.readingTimeMinutes || 0;

  return (
    <section aria-label="Key performance metrics">
      <div className={styles.metricsGrid} data-testid="profile-metrics-grid">
        <div className={styles.metricCard}>
          <div className={styles.metricLabel}>READING SESSIONS</div>
          <div className={styles.metricVal} data-testid="metric-sessions">{sessions}</div>
          <div className={styles.metricDesc}>Total completed sessions</div>
        </div>

        <div className={styles.metricCard}>
          <div className={styles.metricLabel}>WORDS READ</div>
          <div className={styles.metricVal} data-testid="metric-words">{formatCompactWords(words)}</div>
          <div className={styles.metricDesc}>Total words processed</div>
        </div>

        <div className={styles.metricCard}>
          <div className={styles.metricLabel}>PRACTICE ACCURACY</div>
          <div className={styles.metricVal} data-testid="metric-accuracy">{accuracy}%</div>
          <div className={styles.metricDesc}>Overall quiz accuracy</div>
        </div>

        <div className={styles.metricCard}>
          <div className={styles.metricLabel}>READING TIME</div>
          <div className={styles.metricVal} data-testid="metric-read-time">{formatMinutesDuration(timeMin)}</div>
          <div className={styles.metricDesc}>Total time spent reading</div>
        </div>
      </div>
    </section>
  );
}

export function LearningAnalyticsPanel({ stats }) {
  const attempted = stats?.questionsAttempted || 0;
  const correct = stats?.questionsCorrect || 0;
  const incorrect = typeof stats?.questionsIncorrect === 'number'
    ? stats.questionsIncorrect
    : Math.max(0, attempted - correct);
  const accuracy = stats?.practiceAccuracy || 0;
  const topicsPracticed = Array.isArray(stats?.topicsPracticed) ? stats.topicsPracticed : [];
  const topicsCompleted = Array.isArray(stats?.topicsCompleted) ? stats.topicsCompleted : [];

  return (
    <section className={styles.dashPanel} data-testid="learning-analytics-panel" aria-labelledby="analytics-title">
      <div className={styles.panelHeader}>
        <h2 className={styles.panelTitle} id="analytics-title">LEARNING ANALYTICS</h2>
        <Link to="/practice" className="btn btn-outline btn-sm">Practice Zone →</Link>
      </div>

      <div className={styles.analyticsSummaryRow}>
        <div className={styles.subStatBox}>
          <div className={styles.subStatVal} data-testid="analytics-attempted">{attempted}</div>
          <div className={styles.subStatLbl}>Questions Attempted</div>
        </div>
        <div className={styles.subStatBox}>
          <div className={styles.subStatVal} data-testid="analytics-correct">{correct}</div>
          <div className={styles.subStatLbl}>Correct Answers</div>
        </div>
        <div className={styles.subStatBox}>
          <div className={styles.subStatVal} data-testid="analytics-incorrect">{incorrect}</div>
          <div className={styles.subStatLbl}>Incorrect Answers</div>
        </div>
      </div>

      <div>
        <div className={styles.catHead}>
          <span>Overall Quiz Accuracy</span>
          <strong>{accuracy}%</strong>
        </div>
        <div className={styles.progressBarTrack} role="progressbar" aria-valuenow={accuracy} aria-valuemin={0} aria-valuemax={100}>
          <div className={styles.progressBarFill} style={{ width: `${Math.min(100, accuracy)}%` }} />
        </div>
      </div>

      <div style={{ marginTop: '1rem' }}>
        <div className={styles.metricLabel}>
          TOPICS PRACTICED ({topicsPracticed.length}) · MASTERED ({topicsCompleted.length})
        </div>
        {topicsPracticed.length === 0 && topicsCompleted.length === 0 ? (
          <div className={styles.emptyState} style={{ marginTop: '0.5rem' }}>
            <div className={styles.emptyTitle}>No practice stats yet</div>
            <p>Attempt any topic quiz or weekly test to track accuracy and mastery.</p>
          </div>
        ) : (
          <div className={styles.tagWrap}>
            {topicsPracticed.map((topicName) => {
              const isMastered = topicsCompleted.includes(topicName);
              return (
                <span
                  key={topicName}
                  className={`${styles.topicTag} ${isMastered ? styles.topicTagMastered : ''}`}
                >
                  {topicName}{isMastered ? ' ✓' : ''}
                </span>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

export function WeeklyPerformancePanel({ weeklyStats, progression, allWeeklyTests = [] }) {
  const completedCount = weeklyStats?.completedCount || 0;
  const averageScore = weeklyStats?.averageScore || 0;
  const bestScore = weeklyStats?.bestScore || 0;
  const totalWeeks = allWeeklyTests.length || 8;
  const progressPct = Math.min(100, Math.round((completedCount / totalWeeks) * 100));

  const completedEntries = Object.values(progression?.completedWeeks || {});

  const statusText = progression?.allCompleted
    ? 'All 8 weekly evaluations completed ✓'
    : (progression?.isLocked
      ? `Next evaluation locked (${formatRemainingCooldown(progression.remainingCooldownMs)})`
      : `${progression?.currentWeekId?.toUpperCase() || 'WEEK-01'} available now`);

  return (
    <section className={styles.dashPanel} data-testid="weekly-performance-panel" aria-labelledby="weekly-perf-title">
      <div className={styles.panelHeader}>
        <h2 className={styles.panelTitle} id="weekly-perf-title">WEEKLY EVALUATION PERFORMANCE</h2>
        <Link to="/practice" className="btn btn-outline btn-sm">Open Roadmap →</Link>
      </div>

      <div className={styles.analyticsSummaryRow}>
        <div className={styles.subStatBox}>
          <div className={styles.subStatVal} data-testid="weekly-completed-count">{completedCount} / {totalWeeks}</div>
          <div className={styles.subStatLbl}>Completed Weeks</div>
        </div>
        <div className={styles.subStatBox}>
          <div className={styles.subStatVal} data-testid="weekly-average-score">{averageScore}%</div>
          <div className={styles.subStatLbl}>Average Score</div>
        </div>
        <div className={styles.subStatBox}>
          <div className={styles.subStatVal} data-testid="weekly-best-score">{bestScore}%</div>
          <div className={styles.subStatLbl}>Best Score</div>
        </div>
      </div>

      <div style={{ marginBottom: '0.85rem' }}>
        <div className={styles.catHead}>
          <span>Curriculum Progress</span>
          <strong>{progressPct}%</strong>
        </div>
        <div className={styles.progressBarTrack} role="progressbar" aria-valuenow={progressPct} aria-valuemin={0} aria-valuemax={100}>
          <div className={styles.progressBarFill} style={{ width: `${progressPct}%` }} />
        </div>
        <div className={styles.metricDesc}>{statusText}</div>
      </div>

      {completedEntries.length === 0 ? (
        <div className={styles.emptyState}>
          <div className={styles.emptyTitle}>No weekly tests completed yet</div>
          <p>Start Week 01 in Practice Zone to unlock weekly evaluation analytics.</p>
        </div>
      ) : (
        <div className={styles.masteryList}>
          {completedEntries.map((entry) => {
            const testMeta = allWeeklyTests.find((w) => w.id === entry.weekId);
            return (
              <div key={entry.weekId} className={styles.masteryRow}>
                <div className={styles.masteryTitleWrap}>
                  <div className={styles.masteryTitle}>
                    {testMeta ? `${testMeta.weekLabel}: ${testMeta.title}` : entry.weekId}
                  </div>
                  <div className={styles.masterySub}>
                    {entry.score}/{entry.total} · {entry.timeFormatted || 'Completed'}
                  </div>
                </div>
                <span className={`${styles.topicTag} ${styles.topicTagMastered}`}>
                  {entry.percentage}% ✓
                </span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

export function TopicMasteryPanel({ stats, uploads = [], quizAttempts = [], readingProgress = {} }) {
  const categories = useMemo(
    () => computeCategoryProgress(stats, uploads),
    [stats, uploads]
  );

  const mastery = useMemo(
    () => buildTopicMasterySummary(stats, quizAttempts, readingProgress),
    [stats, quizAttempts, readingProgress]
  );

  const highlightedQuizzes = mastery.quizMastery.filter((q) => q.attemptsCount > 0 || q.mastered);

  return (
    <section className={styles.dashPanel} data-testid="topic-mastery-panel" aria-labelledby="mastery-title">
      <div className={styles.panelHeader}>
        <h2 className={styles.panelTitle} id="mastery-title">LEARNING PROGRESS &amp; TOPIC MASTERY</h2>
        <span className={styles.topicTag}>
          {mastery.completedTopicsCount}/18 Topics · {mastery.masteredQuizCount}/12 Quizzes Mastered
        </span>
      </div>

      <div className={styles.progressList}>
        {categories.map((cat) => (
          <div key={cat.id}>
            <div className={styles.catHead}>
              <span>{cat.name}</span>
              <strong>{cat.percentage}% ({cat.done}/{cat.total})</strong>
            </div>
            <div
              className={styles.progressBarTrack}
              role="progressbar"
              aria-label={cat.name}
              aria-valuenow={cat.percentage}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div className={styles.progressBarFill} style={{ width: `${cat.percentage}%` }} />
            </div>
          </div>
        ))}
      </div>

      <div style={{ marginTop: '1.25rem' }}>
        <div className={styles.metricLabel}>QUIZ &amp; TOPIC MASTERY BREAKDOWN</div>
        {highlightedQuizzes.length === 0 && mastery.completedTopicsCount === 0 ? (
          <div className={styles.emptyState} style={{ marginTop: '0.5rem' }}>
            <div className={styles.emptyTitle}>No topic mastery recorded yet</div>
            <p>Score 80%+ on a topic quiz or complete 90%+ reading on a Library topic to master it.</p>
          </div>
        ) : (
          <div className={styles.masteryList}>
            {highlightedQuizzes.map((item) => (
              <div key={item.id} className={styles.masteryRow}>
                <div className={styles.masteryTitleWrap}>
                  <div className={styles.masteryTitle}>{item.title}</div>
                  <div className={styles.masterySub}>
                    {item.attemptsCount} attempt{item.attemptsCount === 1 ? '' : 's'} · Best {item.bestScore}%
                  </div>
                </div>
                <span className={`${styles.topicTag} ${item.mastered ? styles.topicTagMastered : ''}`}>
                  {item.mastered ? 'Mastered ✓' : 'In Progress'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
