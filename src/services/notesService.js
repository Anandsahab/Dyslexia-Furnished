// src/services/notesService.js
// Client service for ReadX Notes persistence via backend /api/notes

import { apiRequest } from './api.js';

export const notesService = {
  /**
   * Fetch notes by category type ('topic' | 'document') and targetId
   */
  async getNotes(type, targetId) {
    if (!type || !targetId) {
      return { success: false, notes: [] };
    }

    const query = new URLSearchParams({
      type: String(type).trim(),
      id: String(targetId).trim()
    });

    const data = await apiRequest(`/notes?${query.toString()}`, {
      method: 'GET'
    });

    return data && data.success && Array.isArray(data.notes) ? data.notes : [];
  },

  /**
   * Create or upsert a note
   */
  async createNote(type, targetId, text, noteId) {
    const payload = {
      type: String(type).trim(),
      id: String(targetId).trim(),
      text: typeof text === 'string' ? text.trim() : '',
      ...(noteId ? { noteId } : {})
    };

    return await apiRequest('/notes', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  /**
   * Update an existing note by ID
   */
  async updateNote(type, targetId, noteId, text) {
    const payload = {
      type: String(type).trim(),
      id: String(targetId).trim(),
      noteId: String(noteId).trim(),
      text: typeof text === 'string' ? text.trim() : ''
    };

    return await apiRequest('/notes', {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
  },

  /**
   * Delete a note by ID
   */
  async deleteNote(type, targetId, noteId) {
    const query = new URLSearchParams({
      type: String(type).trim(),
      id: String(targetId).trim(),
      noteId: String(noteId).trim()
    });

    return await apiRequest(`/notes?${query.toString()}`, {
      method: 'DELETE'
    });
  }
};
