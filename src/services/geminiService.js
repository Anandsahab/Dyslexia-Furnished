// src/services/geminiService.js
// Client service for assistive Gemini AI capabilities via backend /api/gemini
// NOTE: No API keys stored here. All requests proxy through /api/gemini.

import { apiRequest } from './api.js';

export const geminiService = {
  /**
   * Core request dispatcher to /api/gemini
   */
  async request(payload) {
    const { timeoutMs, ...bodyPayload } = payload || {};
    const data = await apiRequest('/gemini', {
      method: 'POST',
      body: JSON.stringify(bodyPayload),
      ...(typeof timeoutMs === 'number' ? { timeoutMs } : {})
    });

    if (!data) {
      throw new Error('Empty response received from server.');
    }

    if (data.success === false) {
      throw new Error(data.error || 'Gemini API request failed.');
    }

    // Extract text from standard or candidate structure
    let extractedText = '';
    if (typeof data.text === 'string') {
      extractedText = data.text;
    } else if (data.candidates && data.candidates[0]?.content?.parts) {
      extractedText = data.candidates[0].content.parts.map(p => p.text || '').join('');
    } else if (typeof data === 'string') {
      extractedText = data;
    }

    return {
      success: true,
      text: extractedText,
      action: payload.action,
      model: data.model || payload.model,
      visualData: data.visualData,
      visualType: data.visualType
    };
  },

  /**
   * General text generation
   */
  async generate({ prompt, text, action = 'generate', model = 'gemini-3.6-flash', temperature = 0.7, systemInstruction }) {
    const payload = {
      prompt: prompt || text || '',
      action,
      model,
      temperature,
      systemInstruction
    };
    const res = await this.request(payload);
    return res.text;
  },

  /**
   * Simplifies text for dyslexia accessibility
   */
  async simplifyText(text, options = {}) {
    if (!text || !text.trim()) throw new Error('Text to simplify cannot be empty.');
    const res = await this.request({
      action: 'simplify',
      prompt: text,
      ...options
    });
    return res.text;
  },

  /**
   * Explains a complex concept or technical term
   */
  async explainConcept(concept, options = {}) {
    if (!concept || !concept.trim()) throw new Error('Concept to explain cannot be empty.');
    const res = await this.request({
      action: 'explain',
      prompt: concept,
      ...options
    });
    return res.text;
  },

  /**
   * Generates a concise summary
   */
  async summarizeText(text, options = {}) {
    if (!text || !text.trim()) throw new Error('Text to summarize cannot be empty.');
    const res = await this.request({
      action: 'summarize',
      prompt: text,
      ...options
    });
    return res.text;
  },

  /**
   * Generates multiple-choice quiz questions
   */
  async generateQuiz(text, options = {}) {
    if (!text || !text.trim()) throw new Error('Content for quiz generation cannot be empty.');
    const res = await this.request({
      action: 'quiz',
      prompt: text,
      ...options
    });

    try {
      const cleaned = res.text.replace(/```(?:json)?/gi, '').replace(/```/g, '').trim();
      return JSON.parse(cleaned);
    } catch (e) {
      return res.text;
    }
  },

  /**
   * Generates structured visual learning concept cards
   */
  async visualizeContent(text, options = {}) {
    if (!text || !text.trim()) throw new Error('Content for visual learning cannot be empty.');
    const res = await this.request({
      action: 'visualize',
      prompt: text,
      ...options
    });

    if (res.visualData) {
      return res.visualData;
    }

    try {
      const cleaned = res.text.replace(/```(?:json)?/gi, '').replace(/```/g, '').trim();
      return JSON.parse(cleaned);
    } catch (e) {
      throw new Error('Unable to parse visual learning structured data.');
    }
  }
};
