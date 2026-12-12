// src/components/profile/StreakAndCoinsPanel.jsx
import React, { useMemo } from 'react';
import { buildWeekLoginDots, extractStreakAndCoins } from '../../utils/profileHelpers.js';
import styles from '../../pages/ProfilePage.module.css';

export function StreakAndCoinsPanel({ stats, syncState = 'idle' }) {
  const {
    currentStreak,
    longestStreak,
    coinsBalance,
    earnedToday,
    loginDates
  } = useMemo(() => extractStreakAndCoins(stats), [stats]);

  const weekDots = useMemo(() => buildWeekLoginDots(loginDates), [loginDates]);

  return (
    <section className={styles.dashPanel} data-testid="streak-coins-panel" aria-labelledby="streak-panel-title">
      <div className={styles.panelHeader}>
        <h2 className={styles.panelTitle} id="streak-panel-title">
          LIVE LOGIN STREAK &amp; DAILY COINS
        </h2>
        {syncState === 'offline' && (
          <span className={styles.topicTag} title="Using local browser persistence">
            Local Mode
          </span>
        )}
      </div>

      <div className={styles.streakHeroRow}>
        <div className={styles.streakStatBlock}>
          <span className={styles.streakEmoji} aria-hidden="true">🔥</span>
          <div>
            <div className={styles.streakNum} data-testid="streak-current-count">{currentStreak}</div>
            <div className={styles.streakUnit}>DAY STREAK</div>
          </div>
        </div>

        <div className={styles.streakStatBlock}>
          <span className={styles.streakEmoji} aria-hidden="true">🪙</span>
          <div>
            <div className={styles.streakNum} data-testid="coins-balance-count">{coinsBalance}</div>
            <div className={styles.streakUnit}>COINS BALANCE</div>
          </div>
        </div>
      </div>

      <div
        className={`${styles.coinBadge} ${earnedToday ? styles.coinBadgeEarned : styles.coinBadgePending}`}
        data-testid="daily-coin-reward-badge"
        role="status"
      >
        <span aria-hidden="true">🪙</span>
        <span>
          +1 coin {earnedToday ? 'earned today ✓' : 'available on next daily login'}
        </span>
      </div>

      <div>
        <div className={styles.metricLabel}>THIS WEEK&apos;S LOGIN ACTIVITY</div>
        <div className={styles.weekDotsRow} data-testid="streak-week-dots">
          {weekDots.map((dot) => (
            <div
              key={dot.iso}
              className={styles.weekDot}
              data-date={dot.iso}
              aria-label={dot.ariaLabel}
              title={dot.ariaLabel}
            >
              <span
                className={`${styles.dotCircle} ${dot.hasLoggedIn ? styles.dotCircleActive : ''} ${
                  dot.isToday ? styles.dotCircleToday : ''
                }`}
              >
                {dot.hasLoggedIn ? '✓' : ''}
              </span>
              <span className={styles.dotLabel}>{dot.shortLabel}</span>
            </div>
          ))}
        </div>
      </div>

      <div className={styles.streakFooter}>
        <span>
          Longest streak: <strong data-testid="streak-longest-count">{longestStreak} {longestStreak === 1 ? 'day' : 'days'}</strong>
        </span>
        <span aria-hidden="true">•</span>
        <span>
          Total coins: <strong>{coinsBalance} {coinsBalance === 1 ? 'coin' : 'coins'}</strong>
        </span>
      </div>
    </section>
  );
}
