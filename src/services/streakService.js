// src/services/streakService.js
// Client service for ReadX Login Streak and Daily Coin awards via /api/streak.
// Local-first: updates user-scoped localStorage immediately and reconciles with MongoDB when available.

import { apiRequest } from './api.js';
import { storageService, toLocalCalendarDate } from './storageService.js';

function dispatchStreakUpdated(detail) {
  if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') return;
  try {
    if (typeof CustomEvent === 'function') {
      window.dispatchEvent(new CustomEvent('readx:streak-updated', { detail }));
    }
  } catch (e) {}
}

export const streakService = {
  /**
   * Retrieve streak and coin stats for a user (passes local calendar date; falls back locally on network/DB failure)
   * @param {string} userId
   * @param {string} [dateStr]
   */
  async getStreak(userId, dateStr) {
    if (!userId) return null;
    const uid = String(userId).trim();
    const localDate = dateStr ? toLocalCalendarDate(dateStr) : toLocalCalendarDate(new Date());

    try {
      const query = new URLSearchParams({
        userId: uid,
        date: localDate
      });
      const data = await apiRequest(`/streak?${query.toString()}`, {
        method: 'GET'
      });

      if (data && data.success && data.streak) {
        if (data.streak.lastLoginDate) {
          storageService.applyRemoteStreak(uid, data.streak, localDate);
          dispatchStreakUpdated({
            userId: uid,
            streak: data.streak,
            coins: data.coins,
            source: 'remote'
          });
        }
        return data;
      }
    } catch (err) {
      console.warn('streakService.getStreak: using local fallback', err?.message || err);
    }

    const localStreak = storageService.getStreak(uid);
    const localCoins = storageService.getCoins(uid);
    return {
      success: true,
      offline: true,
      streak: localStreak,
      coins: localCoins
    };
  },

  /**
   * Record login activity locally first, then synchronize streak and daily coin award with /api/streak.
   * Gracefully degrades when offline or MongoDB is unreachable.
   * @param {string} userId
   * @param {string} [loginDate]
   */
  async recordLogin(userId, loginDate) {
    if (!userId) return null;
    const uid = String(userId).trim();
    const localDate = loginDate ? toLocalCalendarDate(loginDate) : toLocalCalendarDate(new Date());

    // Local-first synchronous update so auth redirects and local stats are immediately consistent
    const localResult = storageService.recordUserLoginLocal(uid, localDate);
    dispatchStreakUpdated({
      userId: uid,
      streak: localResult?.streak,
      coins: localResult?.coins,
      source: 'local'
    });

    try {
      const data = await apiRequest('/streak', {
        method: 'POST',
        body: JSON.stringify({
          userId: uid,
          loginDate: localDate
        })
      });

      if (data && data.success && data.streak) {
        const reconciled = storageService.applyRemoteStreak(uid, data.streak, localDate);
        dispatchStreakUpdated({
          userId: uid,
          streak: reconciled?.streak || data.streak,
          coins: reconciled?.coins || data.coins,
          source: 'remote'
        });
        return data;
      }
    } catch (err) {
      console.warn('streakService.recordLogin: offline fallback active', err?.message || err);
    }

    return {
      success: true,
      offline: true,
      streak: localResult?.streak || storageService.getStreak(uid),
      coins: localResult?.coins || storageService.getCoins(uid),
      todayRewardEarned: Boolean(localResult?.todayRewardEarned)
    };
  },

  /**
   * Synchronize remote MongoDB streak into local storage and notify an optional callback.
   * @param {string} [userId]
   * @param {Function} [callback]
   */
  async syncStreakFromBackend(userId, callback) {
    const uid = storageService.getCurrentUserId(userId);
    if (!uid) return null;

    const result = await this.getStreak(uid);
    const stats = storageService.getLearningStats(uid);
    if (typeof callback === 'function') {
      try {
        callback(stats, result);
      } catch (e) {}
    }
    return stats;
  },

  /**
   * Reset streak (test/debugging endpoint)
   */
  async resetStreak(userId) {
    if (!userId) return null;
    const uid = String(userId).trim();
    try {
      const query = new URLSearchParams({ userId: uid });
      return await apiRequest(`/streak?${query.toString()}`, {
        method: 'DELETE'
      });
    } catch (err) {
      console.warn('streakService.resetStreak: backend unreachable', err?.message || err);
      return { success: false, offline: true, error: err?.message || 'Unable to reset remote streak' };
    }
  }
};
