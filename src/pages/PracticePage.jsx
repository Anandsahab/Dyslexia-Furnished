// Owner: Vanshika
// src/pages/PracticePage.jsx
// ReadX Practice Hub, Interactive 12-Topic Quiz Player, & Sequential 8-Week Evaluation Roadmap.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { storageService } from '../services/storageService.js';
import {
  getAllQuizzes,
  getQuizById,
  resolveQuizIdForTopic
} from '../data/quizzesData.js';
import {
  getAllWeeklyTests,
  getWeeklyTest
} from '../data/weeklyTestsData.js';
import { filterQuizzesList, getQuizCategories } from '../utils/practiceEngine.js';
import { TopicQuizPlayer } from '../components/practice/TopicQuizPlayer.jsx';
import { WeeklyRoadmapSection } from '../components/practice/WeeklyRoadmapSection.jsx';
import { WeeklyTestPlayer } from '../components/practice/WeeklyTestPlayer.jsx';
import styles from './PracticePage.module.css';

function summarizeQuizProgress(attempts = []) {
  if (!Array.isArray(attempts) || attempts.length === 0) {
    return null;
  }
  const bestPct = Math.max(...attempts.map((a) => Number(a.percentage) || 0));
  const latest = attempts[attempts.length - 1];
  return {
    attemptCount: attempts.length,
    bestPct,
    lastPct: Number(latest?.percentage) || 0,
    completed: bestPct >= 80
  };
}

export function PracticePage() {
  const { currentUser } = useAuth();
  const userId = currentUser?.id || storageService.getCurrentUserId();
  const [searchParams, setSearchParams] = useSearchParams();

  const allQuizzes = useMemo(() => getAllQuizzes(), []);
  const allWeeklyTests = useMemo(() => getAllWeeklyTests(), []);
  const categories = useMemo(() => getQuizCategories(allQuizzes), [allQuizzes]);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');

  // View state: 'hub' | 'topic-quiz' | 'weekly-test'
  const initialParam = searchParams.get('topic') || searchParams.get('quiz');
  const initialResolvedId = initialParam ? resolveQuizIdForTopic(initialParam) : null;
  const initialValid = Boolean(initialResolvedId && getQuizById(initialResolvedId));

  const [viewMode, setViewMode] = useState(() => (initialValid ? 'topic-quiz' : 'hub'));
  const [activeQuizId, setActiveQuizId] = useState(() => (initialValid ? initialResolvedId : null));
  const [sourceTopic, setSourceTopic] = useState(() => (initialValid ? (searchParams.get('topic') || initialResolvedId) : null));
  const [activeWeekId, setActiveWeekId] = useState(null);

  const [hubNotice, setHubNotice] = useState(() => (
    initialParam && !initialValid
      ? `No practice quiz matched "${initialParam}". Choose any topic quiz below.`
      : ''
  ));
  const [weeklyError, setWeeklyError] = useState('');
  const [revision, setRevision] = useState(0);

  const refreshStats = useCallback(() => {
    setRevision((r) => r + 1);
  }, []);

  // Re-sync progress cleanly when authenticated user changes
  useEffect(() => {
    const requested = searchParams.get('topic') || searchParams.get('quiz');
    const resolvedId = requested ? resolveQuizIdForTopic(requested) : null;
    if (resolvedId && getQuizById(resolvedId)) {
      setSourceTopic(searchParams.get('topic') || resolvedId);
      setActiveQuizId(resolvedId);
      setViewMode('topic-quiz');
    } else {
      setViewMode('hub');
      setActiveQuizId(null);
      setSourceTopic(null);
    }
    setActiveWeekId(null);
    setWeeklyError('');
    setRevision((r) => r + 1);
  }, [userId]);

  // Handle ?topic= or ?quiz= deep links cleanly
  const topicParam = searchParams.get('topic');
  const quizParam = searchParams.get('quiz');
  useEffect(() => {
    const requested = topicParam || quizParam;
    if (!requested) return;

    const resolvedId = resolveQuizIdForTopic(requested);
    if (resolvedId && getQuizById(resolvedId)) {
      setSourceTopic(topicParam || resolvedId);
      setActiveQuizId(resolvedId);
      setActiveWeekId(null);
      setViewMode('topic-quiz');
      setHubNotice('');
    } else {
      setHubNotice(`No practice quiz matched "${requested}". Choose any topic quiz below.`);
      setViewMode('hub');
    }
  }, [topicParam, quizParam]);

  const filteredQuizzes = useMemo(
    () => filterQuizzesList(allQuizzes, searchQuery, selectedCategory),
    [allQuizzes, searchQuery, selectedCategory]
  );

  // Build user-scoped quiz attempt summaries & weekly progression
  const quizProgressMap = useMemo(() => {
    const map = {};
    const attempts = storageService.getTopicQuizAttempts(userId);
    allQuizzes.forEach((q) => {
      const matching = attempts.filter((a) => a.quizId === q.id || a.topicId === q.id);
      const summary = summarizeQuizProgress(matching);
      if (summary) map[q.id] = summary;
    });
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allQuizzes, userId, revision]);

  const weeklyProgression = useMemo(
    () => storageService.getWeeklyProgression(userId),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [userId, revision]
  );

  const weeklyStats = useMemo(
    () => storageService.getWeeklyTestStats(userId),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [userId, revision]
  );

  const scrollToTop = () => {
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      try {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } catch (e) {}
    }
  };

  function handleStartQuiz(quizId) {
    const targetQuiz = getQuizById(quizId);
    if (!targetQuiz) {
      setHubNotice('Selected quiz could not be loaded.');
      return;
    }
    setHubNotice('');
    setWeeklyError('');
    setSourceTopic(quizId);
    setActiveQuizId(quizId);
    setActiveWeekId(null);
    setViewMode('topic-quiz');
    scrollToTop();
  }

  function handleStartWeeklyTest(weekId) {
    const check = storageService.canStartWeeklyTest(weekId, userId);
    if (!check.allowed) {
      setWeeklyError(check.reason || 'This weekly evaluation is currently locked.');
      refreshStats();
      return;
    }
    const targetTest = getWeeklyTest(weekId);
    if (!targetTest) {
      setWeeklyError('Selected weekly evaluation could not be loaded.');
      return;
    }
    setWeeklyError('');
    setHubNotice('');
    setActiveWeekId(weekId);
    setActiveQuizId(null);
    setViewMode('weekly-test');
    scrollToTop();
  }

  function handleReturnToHub() {
    setViewMode('hub');
    setActiveQuizId(null);
    setSourceTopic(null);
    setActiveWeekId(null);
    setWeeklyError('');
    if (topicParam || quizParam) {
      setSearchParams({}, { replace: true });
    }
    refreshStats();
    scrollToTop();
  }

  if (viewMode === 'topic-quiz' && activeQuizId) {
    const activeQuiz = getQuizById(activeQuizId);
    return (
      <main className={`container ${styles.pageMain}`}>
        <TopicQuizPlayer
          quizId={activeQuizId}
          quiz={activeQuiz}
          sourceTopic={sourceTopic}
          userId={userId}
          onCompleted={refreshStats}
          onExit={handleReturnToHub}
        />
      </main>
    );
  }

  if (viewMode === 'weekly-test' && activeWeekId) {
    const activeWeeklyTest = getWeeklyTest(activeWeekId);
    return (
      <main className={`container ${styles.pageMain}`}>
        <WeeklyTestPlayer
          weeklyTest={activeWeeklyTest}
          userId={userId}
          onCompleted={refreshStats}
          onExit={handleReturnToHub}
        />
      </main>
    );
  }

  return (
    <main className={`container ${styles.pageMain}`} data-testid="practice-hub">
      <header className={styles.pageHeader}>
        <span className="text-label">Practice Zone</span>
        <h1 className={styles.pageTitle}>Test your understanding.</h1>
        <p className={styles.pageDesc}>
          Reinforce core Computer Science, DSA, and AI/ML concepts with 12 targeted topic quizzes and our sequential 8-week curriculum evaluations.
        </p>
      </header>

      {hubNotice && (
        <div className={`${styles.statusBanner} ${styles.statusBannerWarning}`} role="status">
          <span>{hubNotice}</span>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => setHubNotice('')}>
            Dismiss
          </button>
        </div>
      )}

      <section aria-labelledby="topic-quizzes-heading">
        <div className={styles.sectionHeadingRow}>
          <div>
            <span className="text-label">Topic Practice</span>
            <h2 className={styles.playerTitle} id="topic-quizzes-heading">
              Interactive Topic Quizzes
            </h2>
          </div>
          <span className={styles.sectionCount}>
            Showing {filteredQuizzes.length} of {allQuizzes.length} quizzes
          </span>
        </div>

        <div className={styles.toolbar}>
          <div className={styles.searchWrap}>
            <span className={styles.searchIcon} aria-hidden="true">⌕</span>
            <label htmlFor="practice-quiz-search" className={styles.srOnly}>
              Search topic quizzes
            </label>
            <input
              id="practice-quiz-search"
              type="search"
              className={styles.searchInput}
              placeholder="Search quizzes by topic, skill, or description..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div className={styles.filterTabs} role="group" aria-label="Filter quizzes by category">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                className={`${styles.filterChip} ${selectedCategory === cat ? styles.filterChipActive : ''}`}
                aria-pressed={selectedCategory === cat}
                onClick={() => setSelectedCategory(cat)}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {filteredQuizzes.length === 0 ? (
          <div className={styles.emptyStateCard} data-testid="quiz-empty-state">
            <h3>No quizzes match your filter</h3>
            <p>Try clearing your search term or switching back to all categories.</p>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('All');
              }}
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className={styles.quizGrid} data-testid="quiz-hub-grid">
            {filteredQuizzes.map((quiz) => {
              const progress = quizProgressMap[quiz.id];
              return (
                <button
                  key={quiz.id}
                  type="button"
                  data-quiz-id={quiz.id}
                  className={styles.quizCard}
                  onClick={() => handleStartQuiz(quiz.id)}
                >
                  <div>
                    <div className={styles.quizCardTop}>
                      <span className={styles.quizCategoryBadge}>{quiz.category}</span>
                      {progress && (
                        <span
                          className={`${styles.quizProgressPill} ${
                            progress.completed ? styles.quizProgressCompleted : ''
                          }`}
                        >
                          {progress.completed ? `Best ${progress.bestPct}% ✓` : `Best ${progress.bestPct}%`}
                        </span>
                      )}
                    </div>
                    <h3 className={styles.quizCardTitle}>{quiz.title}</h3>
                    <p className={styles.quizCardDesc}>{quiz.desc}</p>
                  </div>

                  <div className={styles.quizCardFooter}>
                    <span>
                      {quiz.questions.length} questions
                      {progress ? ` · ${progress.attemptCount} attempt${progress.attemptCount === 1 ? '' : 's'}` : ''}
                    </span>
                    <span className={styles.quizStartLink}>Start Quiz →</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      <WeeklyRoadmapSection
        progression={weeklyProgression}
        weeklyStats={weeklyStats}
        allWeeklyTests={allWeeklyTests}
        userId={userId}
        canStartFn={(weekId, uid, nowMs) => storageService.canStartWeeklyTest(weekId, uid, nowMs)}
        onStartWeeklyTest={handleStartWeeklyTest}
        onRefreshProgression={refreshStats}
        errorNotice={weeklyError}
      />
    </main>
  );
}
