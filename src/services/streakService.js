// src/services/streakService.js
// Client service for ReadX Login Streak and Daily Coin awards via /api/streak

import { apiRequest } from './api.js';

export const streakService = {
  /**
   * Retrieve streak and coin stats for a user
   */
  async getStreak(userId) {
    if (!userId) return null;
    const query = new URLSearchParams({ userId: String(userId).trim() });
    return await apiRequest(`/streak?${query.toString()}`, {
      method: 'GET'
    });
  },

  /**
   * Record login activity, calculate daily streak increment, and award daily login coin
   */
  async recordLogin(userId) {
    if (!userId) return null;
    return await apiRequest('/streak', {
      method: 'POST',
      body: JSON.stringify({ userId: String(userId).trim() })
    });
  },

  /**
   * Reset streak (test/debugging endpoint)
   */
  async resetStreak(userId) {
    if (!userId) return null;
    const query = new URLSearchParams({ userId: String(userId).trim() });
    return await apiRequest(`/streak?${query.toString()}`, {
      method: 'DELETE'
    });
  }
};
