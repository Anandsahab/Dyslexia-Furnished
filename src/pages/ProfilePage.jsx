// Owner: Vanshika
// src/pages/ProfilePage.jsx
// ReadX Personal Reading Intelligence Dashboard (Profile Overview, Analytics, Streak & Coins,
// Weekly Performance, Topic Mastery, and Activity / Reading History).

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useAccessibility } from '../context/AccessibilityContext.jsx';
import { storageService } from '../services/storageService.js';
import { streakService } from '../services/streakService.js';
import { getAllWeeklyTests } from '../data/weeklyTestsData.js';
import { extractStreakAndCoins } from '../utils/profileHelpers.js';
import { ProfileHeroCard } from '../components/profile/ProfileHeroCard.jsx';
import { StreakAndCoinsPanel } from '../components/profile/StreakAndCoinsPanel.jsx';
import {
  LearningAnalyticsPanel,
  ProfileMetricsStrip,
  TopicMasteryPanel,
  WeeklyPerformancePanel
} from '../components/profile/AnalyticsAndMasteryPanels.jsx';
import {
  ContinueReadingPanel,
  ReadingActivityChartPanel,
  ReadingPatternAndPrefsPanels,
  RecentActivityPanel
} from '../components/profile/ActivityAndHistoryPanels.jsx';
import styles from './ProfilePage.module.css';

export function ProfilePage() {
  const { currentUser, logout, updateProfile } = useAuth();
  const { isReadXMode, settings, toggleSettings, setReadXMode, openSettings } = useAccessibility();
  const navigate = useNavigate();

  const userId = currentUser?.id || storageService.getCurrentUserId();
  const isGuest = !currentUser || Boolean(currentUser.isGuest) || userId === 'usr_guest';

  const [revision, setRevision] = useState(0);
  const [syncState, setSyncState] = useState('idle');

  const refreshDashboard = useCallback(() => {
    setRevision((r) => r + 1);
  }, []);

  // Re-sync cleanly on storage events, streak updates, tab focus, or user switch
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    const handleVisibility = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        refreshDashboard();
      }
    };

    window.addEventListener('storage', refreshDashboard);
    window.addEventListener('readx:streak-updated', refreshDashboard);
    window.addEventListener('focus', refreshDashboard);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibility);
    }

    return () => {
      window.removeEventListener('storage', refreshDashboard);
      window.removeEventListener('readx:streak-updated', refreshDashboard);
      window.removeEventListener('focus', refreshDashboard);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibility);
      }
    };
  }, [refreshDashboard]);

  // Read-only MongoDB streak sync on mount / userId change (never awards duplicate daily coins)
  useEffect(() => {
    if (!userId || isGuest) {
      setSyncState('idle');
      return undefined;
    }

    let cancelled = false;
    streakService
      .syncStreakFromBackend(userId, (_, result) => {
        if (cancelled) return;
        setSyncState(result?.offline ? 'offline' : 'synced');
        setRevision((r) => r + 1);
      })
      .catch(() => {
        if (!cancelled) setSyncState('offline');
      });

    return () => {
      cancelled = true;
    };
  }, [userId, isGuest]);

  const dashboardData = useMemo(() => {
    const storedProfile = storageService.getProfile(userId);
    const hasCustomSavedProfile = Boolean(
      storedProfile &&
      !(storedProfile.name === 'ReadX Learner' && storedProfile.email === 'user@readx.app')
    );
    const mergedProfile = {
      ...storedProfile,
      id: userId,
      name: (hasCustomSavedProfile ? storedProfile.name : currentUser?.name) || (isGuest ? 'Guest Learner' : 'ReadX Learner'),
      email: (hasCustomSavedProfile ? storedProfile.email : currentUser?.email) || (isGuest ? 'guest@readx.org' : 'user@readx.app'),
      bio: (hasCustomSavedProfile ? storedProfile.bio : currentUser?.bio) || (isGuest ? 'Guest Explorer · Progress saved locally' : 'ReadX Learner'),
      joined: storedProfile?.joined || currentUser?.joined || new Date().toISOString().split('T')[0]
    };

    const stats = storageService.getLearningStats(userId);
    const streakInfo = extractStreakAndCoins(stats);
    const weeklyStats = storageService.getWeeklyTestStats(userId);
    const progression = storageService.getWeeklyProgression(userId);
    const allWeeklyTests = getAllWeeklyTests();
    const uploads = storageService.getUploads(userId);
    const quizAttempts = storageService.getTopicQuizAttempts(userId);
    const readingProgress = storageService.getAllReadingProgress(userId);

    return {
      profile: mergedProfile,
      stats,
      streakInfo,
      weeklyStats,
      progression,
      allWeeklyTests,
      uploads,
      quizAttempts,
      readingProgress
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, isGuest, currentUser, revision]);

  function handleSaveProfile({ name, email, bio }) {
    const updatedProfile = {
      ...dashboardData.profile,
      id: userId,
      name,
      email,
      bio
    };

    const saveResult = storageService.saveProfile(updatedProfile, userId);
    if (!saveResult?.ok) {
      return false;
    }

    if (typeof updateProfile === 'function' && currentUser) {
      updateProfile({ name, email, bio });
    }

    refreshDashboard();
    return true;
  }

  function handleLogout() {
    logout();
    navigate('/', { replace: true });
  }

  function handleTogglePreferences() {
    if (!isReadXMode) {
      setReadXMode(true);
    } else if (typeof toggleSettings === 'function') {
      toggleSettings();
    } else if (typeof openSettings === 'function') {
      openSettings();
    }
  }

  return (
    <main className={`container ${styles.pageMain}`} data-testid="profile-dashboard">
      <ProfileHeroCard
        profile={dashboardData.profile}
        isGuest={isGuest}
        coinsBalance={dashboardData.streakInfo.coinsBalance}
        onSaveProfile={handleSaveProfile}
        onLogout={handleLogout}
      />

      <ProfileMetricsStrip stats={dashboardData.stats} />

      <div className={styles.twoColGrid}>
        <ReadingActivityChartPanel stats={dashboardData.stats} />
        <StreakAndCoinsPanel stats={dashboardData.stats} syncState={syncState} />
      </div>

      <div className={styles.twoColGrid}>
        <LearningAnalyticsPanel stats={dashboardData.stats} />
        <WeeklyPerformancePanel
          weeklyStats={dashboardData.weeklyStats}
          progression={dashboardData.progression}
          allWeeklyTests={dashboardData.allWeeklyTests}
        />
      </div>

      <div className={styles.twoColGrid}>
        <ContinueReadingPanel stats={dashboardData.stats} />
        <TopicMasteryPanel
          stats={dashboardData.stats}
          uploads={dashboardData.uploads}
          quizAttempts={dashboardData.quizAttempts}
          readingProgress={dashboardData.readingProgress}
        />
      </div>

      <RecentActivityPanel stats={dashboardData.stats} />

      <ReadingPatternAndPrefsPanels
        stats={dashboardData.stats}
        settings={settings}
        isReadXMode={isReadXMode}
        onTogglePreferences={handleTogglePreferences}
      />
    </main>
  );
}
