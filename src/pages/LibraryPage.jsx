// src/pages/LibraryPage.jsx
// Interactive Content Library & Topic Workspace
// Owner: Tanishka · Member 3 (Phase 3C Migration)
// Uses shared topicsData, articlesData, and user-scoped storageService.

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { getAllTopics, getTopicById, searchTopics } from '../data/topicsData.js';
import { resolveArticleId, getArticleById } from '../data/articlesData.js';
import { storageService } from '../services/storageService.js';
import { useAuth } from '../context/AuthContext.jsx';
import { TopicWorkspace } from '../components/library/TopicWorkspace.jsx';
import styles from './LibraryPage.module.css';

const FILTER_OPTIONS = [
  { key: 'all', label: 'All' },
  { key: 'DSA', label: 'DSA' },
  { key: 'AI/ML', label: 'AI/ML' }
];

export function LibraryPage() {
  const { currentUser } = useAuth();
  const userId = currentUser?.id || 'usr_guest';
  const [searchParams, setSearchParams] = useSearchParams();

  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('all');
  const [progressMap, setProgressMap] = useState(() => storageService.getAllReadingProgress(userId));

  const allTopics = useMemo(() => getAllTopics(), []);
  const activeTopicId = searchParams.get('topic') || '';
  const activeTopic = useMemo(
    () => (activeTopicId ? getTopicById(activeTopicId) : null),
    [activeTopicId]
  );

  const activeSessionTopicRef = useRef(null);

  // Sync user-scoped reading progress for topic cards
  const refreshProgressMap = () => {
    const allProg = storageService.getAllReadingProgress(userId);
    setProgressMap(allProg);
  };

  useEffect(() => {
    refreshProgressMap();
  }, [userId, activeTopicId]);

  // Track topic visits & reading session when entering/leaving a workspace
  useEffect(() => {
    if (activeTopic && activeTopic.workspace) {
      if (activeSessionTopicRef.current && activeSessionTopicRef.current !== activeTopic.id) {
        storageService.endReadingSession(activeSessionTopicRef.current, 400, userId);
      }

      storageService.markTopicVisited(activeTopic.id, userId);
      // Mark opened workspace as started (15%) without prematurely marking 100% Completed;
      // storageService.setReadingProgress preserves higher existing completion monotonically.
      storageService.setReadingProgress(activeTopic.id, 15, userId);
      storageService.startReadingSession(activeTopic.id, activeTopic.title, 400, 'topic', userId);
      activeSessionTopicRef.current = activeTopic.id;
      refreshProgressMap();

      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } else if (activeSessionTopicRef.current) {
      storageService.endReadingSession(activeSessionTopicRef.current, 400, userId);
      activeSessionTopicRef.current = null;
    }

    return () => {
      if (activeSessionTopicRef.current) {
        storageService.endReadingSession(activeSessionTopicRef.current, 400, userId);
        activeSessionTopicRef.current = null;
      }
    };
  }, [activeTopic?.id, userId]);

  const filteredTopics = useMemo(
    () => searchTopics(searchQuery, activeCategory),
    [searchQuery, activeCategory]
  );

  const dsaCount = useMemo(
    () => allTopics.filter(t => t.category === 'DSA').length,
    [allTopics]
  );
  const mlCount = useMemo(
    () => allTopics.filter(t => t.category === 'AI/ML').length,
    [allTopics]
  );

  const hasActiveFilters = searchQuery.trim().length > 0 || activeCategory !== 'all';

  const handleClearFilters = () => {
    setSearchQuery('');
    setActiveCategory('all');
  };

  const handleOpenTopic = (topicId) => {
    setSearchParams({ topic: topicId });
  };

  const handleBackToList = () => {
    setSearchParams({});
  };

  const getCategoryCount = (key) => {
    if (key === 'all') return allTopics.length;
    if (key === 'DSA') return dsaCount;
    if (key === 'AI/ML') return mlCount;
    return 0;
  };

  return (
    <div className={`container ${styles.pageMain}`}>
      {activeTopic ? (
        <TopicWorkspace
          topic={activeTopic}
          allTopics={allTopics}
          onBack={handleBackToList}
          onSelectTopic={handleOpenTopic}
        />
      ) : (
        <div className={styles.browseView}>
          {/* Page Header */}
          <header className={styles.pageHeader}>
            <span className="eyebrow">Content Library</span>
            <h1 className={styles.pageTitle}>Learn DSA &amp; AI/ML.</h1>
            <p className={styles.pageDesc}>
              Select a topic to enter the interactive workspace — read with ReadX adaptations,
              explore Python, Java, and C++ code, and step through visual models.
            </p>
          </header>

          {/* Search & Category Filter Toolbar */}
          <div className={styles.toolbar} role="search" aria-label="Filter library topics">
            <div className={styles.searchWrap}>
              <span className={styles.searchIcon} aria-hidden="true">&#8981;</span>
              <input
                type="search"
                className={styles.searchInput}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search topics, algorithms, or concepts…"
                aria-label="Search library topics"
              />
            </div>

            <div className={styles.filterTabs} role="tablist" aria-label="Topic categories">
              {FILTER_OPTIONS.map((opt) => {
                const isActive = activeCategory === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    className={`${styles.filterTab} ${isActive ? styles.filterTabActive : ''}`}
                    onClick={() => setActiveCategory(opt.key)}
                  >
                    <span>{opt.label}</span>
                    <span className={styles.filterCount}>{getCategoryCount(opt.key)}</span>
                  </button>
                );
              })}
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                className={`btn btn-outline btn-sm ${styles.clearBtn}`}
                onClick={handleClearFilters}
              >
                Clear filters
              </button>
            )}
          </div>

          {/* Results Summary */}
          <div className={styles.resultsMeta} aria-live="polite">
            Showing <strong>{filteredTopics.length}</strong> of {allTopics.length} topics
            {activeCategory !== 'all' ? ` in ${activeCategory}` : ''}
            {searchQuery.trim() ? ` matching "${searchQuery.trim()}"` : ''}
          </div>

          {/* Topics Grid or Empty State */}
          {filteredTopics.length > 0 ? (
            <div className={styles.cardGrid}>
              {filteredTopics.map((item) => {
                const articleId = resolveArticleId(item.id);
                const topicProgress = Number(progressMap[item.id]) || 0;
                const legacyArticleProgress =
                  articleId && articleId !== item.id ? Number(progressMap[articleId]) || 0 : 0;
                const progress = Math.max(topicProgress, legacyArticleProgress);
                const statusLabel = progress >= 100
                  ? 'Completed'
                  : progress > 0
                    ? 'In Progress'
                    : 'Not Started';
                const statusClass = progress >= 100
                  ? styles.statusDone
                  : progress > 0
                    ? styles.statusActive
                    : styles.statusNew;

                const hasArticle = Boolean(getArticleById(item.id));
                const readerUrl = `/reader?articleId=${encodeURIComponent(articleId || item.id)}&topicId=${encodeURIComponent(item.id)}`;

                return (
                  <article key={item.id} className={styles.contentCard} data-topic-id={item.id}>
                    <button
                      type="button"
                      className={styles.cardMainBtn}
                      onClick={() => handleOpenTopic(item.id)}
                      aria-label={`Open ${item.title} workspace`}
                    >
                      <div className={styles.cardMeta}>
                        <span className={styles.cardTag}>
                          {item.category} &middot; {item.tag || item.subcategory}
                        </span>
                        <span className={styles.cardTime}>{item.readTime}</span>
                      </div>

                      <h2 className={styles.cardTitle}>{item.title}</h2>
                      <p className={styles.cardDesc}>{item.desc}</p>
                    </button>

                    <div className={styles.cardFooter}>
                      <span className={`${styles.cardStatus} ${statusClass}`}>
                        {statusLabel}
                      </span>

                      <div className={styles.cardLinks}>
                        <button
                          type="button"
                          className={styles.cardActionLink}
                          onClick={() => handleOpenTopic(item.id)}
                        >
                          Workspace
                        </button>
                        {hasArticle && (
                          <Link
                            to={readerUrl}
                            className={styles.cardReaderLink}
                            aria-label={`Open ${item.title} in Reader`}
                          >
                            Reader &rarr;
                          </Link>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className={styles.emptyState} role="status">
              <span className="text-label">No matching topics</span>
              <p>
                No topics matched{searchQuery.trim() ? ` "${searchQuery.trim()}"` : ''}
                {activeCategory !== 'all' ? ` in ${activeCategory}` : ''}. Try clearing your filters or searching for another concept.
              </p>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={handleClearFilters}
              >
                Reset search &amp; filters
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
