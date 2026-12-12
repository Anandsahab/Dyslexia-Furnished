// src/components/profile/ActivityAndHistoryPanels.jsx
import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  buildReadingActivitySeries,
  formatRelativeTime,
  getContinueReadingPath
} from '../../utils/profileHelpers.js';
import styles from '../../pages/ProfilePage.module.css';

function getActivityLabel(type) {
  switch (type) {
    case 'practice':
      return 'Practice';
    case 'readAloud':
      return 'Read Aloud';
    case 'uploaded':
      return 'Uploaded';
    case 'readx':
      return 'READX Mode';
    case 'notes_created':
      return 'Study Notes';
    case 'visualize':
      return 'Visual Learning';
    default:
      return 'Opened';
  }
}

export function ReadingActivityChartPanel({ stats }) {
  const [rangeDays, setRangeDays] = useState(7);

  const series = useMemo(
    () => buildReadingActivitySeries(stats?.readingHistory || {}, rangeDays),
    [stats?.readingHistory, rangeDays]
  );

  return (
    <section className={styles.dashPanel} data-testid="reading-chart-panel" aria-labelledby="reading-chart-title">
      <div className={styles.panelHeader}>
        <h2 className={styles.panelTitle} id="reading-chart-title">READING ACTIVITY</h2>
        <div className={styles.toggleGroup} role="group" aria-label="Reading chart date range">
          <button
            type="button"
            className={`${styles.toggleBtn} ${rangeDays === 7 ? styles.toggleBtnActive : ''}`}
            aria-pressed={rangeDays === 7}
            onClick={() => setRangeDays(7)}
          >
            7 DAYS
          </button>
          <button
            type="button"
            className={`${styles.toggleBtn} ${rangeDays === 30 ? styles.toggleBtnActive : ''}`}
            aria-pressed={rangeDays === 30}
            onClick={() => setRangeDays(30)}
          >
            30 DAYS
          </button>
        </div>
      </div>

      {series.totalMinutes === 0 ? (
        <div className={styles.emptyState} data-testid="reading-chart-empty">
          <div className={styles.emptyTitle}>No reading activity yet</div>
          <p style={{ marginBottom: '0.85rem' }}>
            Complete a reading session in Library or Reader to populate your activity chart.
          </p>
          <Link to="/library" className="btn btn-outline btn-sm">Start Reading →</Link>
        </div>
      ) : (
        <div>
          <div
            className={`${styles.chartBars} ${rangeDays === 30 ? styles.chartBars30 : ''}`}
            aria-label={`Reading minutes over last ${rangeDays} days`}
          >
            {series.days.map((day) => (
              <div key={day.iso} className={styles.chartCol} title={`${day.iso}: ${day.minutes} mins`}>
                {rangeDays === 7 && day.minutes > 0 && (
                  <span className={styles.chartValLabel}>{day.minutes}m</span>
                )}
                <div className={styles.chartBar} style={{ height: `${day.heightPercent}%` }} />
              </div>
            ))}
          </div>
          <div className={`${styles.chartLabelsRow} ${rangeDays === 30 ? styles.chartLabelsRow30 : ''}`}>
            {rangeDays === 7
              ? series.days.map((d) => <span key={d.iso}>{d.label}</span>)
              : series.days.filter((_, idx) => idx % 5 === 0).map((d) => <span key={d.iso}>{d.label}</span>)}
          </div>
        </div>
      )}
    </section>
  );
}

export function ContinueReadingPanel({ stats }) {
  const item = stats?.continueReading;

  return (
    <section className={styles.dashPanel} data-testid="continue-reading-panel" aria-labelledby="continue-title">
      <div className={styles.panelHeader}>
        <h2 className={styles.panelTitle} id="continue-title">CONTINUE READING</h2>
      </div>

      {item && item.docId ? (
        <div className={styles.continueCard}>
          <div className={styles.timelineTop}>
            <span className={styles.timelineBadge}>Active Session</span>
            <span>Last opened {formatRelativeTime(item.timestamp)}</span>
          </div>
          <h3 className={styles.timelineTitle}>{item.title}</h3>
          <div>
            <div className={styles.catHead}>
              <span>Progress</span>
              <strong>{Math.min(100, Math.max(1, item.progress || 10))}% complete</strong>
            </div>
            <div className={styles.progressBarTrack}>
              <div
                className={styles.progressBarFill}
                style={{ width: `${Math.min(100, Math.max(1, item.progress || 10))}%` }}
              />
            </div>
          </div>
          <div>
            <Link to={getContinueReadingPath(item.docId)} className="btn btn-primary btn-sm">
              Continue Reading →
            </Link>
          </div>
        </div>
      ) : (
        <div className={styles.emptyState} data-testid="continue-reading-empty">
          <div className={styles.emptyTitle}>No active reading session</div>
          <p style={{ marginBottom: '0.85rem' }}>
            Explore our DSA &amp; AI/ML Library or upload a document to start reading.
          </p>
          <Link to="/library" className="btn btn-outline btn-sm">Explore Library →</Link>
        </div>
      )}
    </section>
  );
}

export function RecentActivityPanel({ stats }) {
  const activities = Array.isArray(stats?.recentActivity) ? stats.recentActivity : [];

  return (
    <section
      className={`${styles.dashPanel} ${styles.fullPanel}`}
      data-testid="recent-activity-panel"
      aria-labelledby="recent-activity-title"
    >
      <div className={styles.panelHeader}>
        <h2 className={styles.panelTitle} id="recent-activity-title">RECENT ACTIVITY</h2>
      </div>

      {activities.length === 0 ? (
        <div className={styles.emptyState} data-testid="recent-activity-empty">
          <div className={styles.emptyTitle}>No activity yet</div>
          <p>Your reading, notes, uploads, and practice activity will appear here automatically.</p>
        </div>
      ) : (
        <div className={styles.timelineList}>
          {activities.map((item, idx) => (
            <div key={item.id || idx} className={styles.timelineItem}>
              <span className={styles.timelineDot} aria-hidden="true" />
              <div className={styles.timelineContent}>
                <div className={styles.timelineTop}>
                  <span className={styles.timelineBadge}>{getActivityLabel(item.type)}</span>
                  <span>{formatRelativeTime(item.timestamp || item.date)}</span>
                </div>
                <h4 className={styles.timelineTitle}>{item.title}</h4>
                {item.detail && <div className={styles.timelineDetail}>{item.detail}</div>}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export function ReadingPatternAndPrefsPanels({ stats, settings, isReadXMode, onTogglePreferences }) {
  const sessions = stats?.readingSessions || 0;
  const totalMin = stats?.readingTimeMinutes || 0;
  const totalWords = stats?.wordsRead || 0;
  const avgDuration = sessions > 0 ? Math.round(totalMin / sessions) : 0;
  const avgWords = sessions > 0 ? Math.round(totalWords / sessions) : 0;

  return (
    <div className={styles.twoColGrid}>
      <section className={styles.dashPanel} data-testid="reading-pattern-panel" aria-labelledby="pattern-title">
        <div className={styles.panelHeader}>
          <h2 className={styles.panelTitle} id="pattern-title">YOUR READING PATTERN</h2>
        </div>

        <div className={styles.patternGrid}>
          <div className={styles.patternRow}>
            <span className={styles.patternLbl}>Average Session</span>
            <span className={styles.patternVal}>{avgDuration > 0 ? `${avgDuration} mins` : '—'}</span>
          </div>
          <div className={styles.patternRow}>
            <span className={styles.patternLbl}>Words / Session</span>
            <span className={styles.patternVal}>{avgWords > 0 ? `${avgWords} words` : '—'}</span>
          </div>
          <div className={styles.patternRow}>
            <span className={styles.patternLbl}>READX Sessions</span>
            <span className={styles.patternVal}>{stats?.readxSessionsCount || 0}</span>
          </div>
          <div className={styles.patternRow}>
            <span className={styles.patternLbl}>Read Aloud Sessions</span>
            <span className={styles.patternVal}>{stats?.readAloudUsageCount || 0}</span>
          </div>
        </div>
      </section>

      <section className={styles.dashPanel} data-testid="readx-prefs-panel" aria-labelledby="prefs-title">
        <div className={styles.panelHeader}>
          <h2 className={styles.panelTitle} id="prefs-title">READX PREFERENCES</h2>
          <button type="button" className="btn btn-outline btn-sm" onClick={onTogglePreferences}>
            {isReadXMode ? 'Adjust Settings →' : 'Enable READX Mode'}
          </button>
        </div>

        <div className={styles.patternGrid}>
          <div className={styles.patternRow}>
            <span className={styles.patternLbl}>READX Mode</span>
            <span className={styles.patternVal}>{isReadXMode ? 'Active' : 'Standard'}</span>
          </div>
          <div className={styles.patternRow}>
            <span className={styles.patternLbl}>Font Size</span>
            <span className={styles.patternVal}>{settings?.textSize || 18}px</span>
          </div>
          <div className={styles.patternRow}>
            <span className={styles.patternLbl}>Line Spacing</span>
            <span className={styles.patternVal}>{settings?.lineHeight || 1.8}×</span>
          </div>
          <div className={styles.patternRow}>
            <span className={styles.patternLbl}>Theme</span>
            <span className={styles.patternVal}>
              {String(settings?.theme || 'cream').charAt(0).toUpperCase() + String(settings?.theme || 'cream').slice(1)}
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
