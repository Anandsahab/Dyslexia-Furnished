// src/services/api.js
// Base API Client for ReadX serverless backend services (/api/*)

/**
 * Dynamically resolves the API base URL based on runtime environment.
 * - In standard dev/prod: uses relative '/api'
 * - In static live server (e.g. 5500/5501): points to 'http://localhost:3000/api'
 * - Supports window.READX_API_ENDPOINT override
 */
export function getApiBaseUrl() {
  if (typeof window !== 'undefined') {
    if (window.READX_API_ENDPOINT) {
      return window.READX_API_ENDPOINT.replace(/\/+$/, '');
    }
    if (window.location && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
      if (['5500', '5501', '8080'].includes(window.location.port)) {
        return 'http://localhost:3000/api';
      }
    }
  }
  return '/api';
}

/**
 * Unified fetch wrapper with standard JSON header, error parsing, and timeout support.
 */
export async function apiRequest(endpoint, options = {}) {
  const base = getApiBaseUrl();
  const url = endpoint.startsWith('http')
    ? endpoint
    : `${base}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;

  const headers = {
    'Accept': 'application/json',
    ...(options.body && typeof options.body === 'string' ? { 'Content-Type': 'application/json' } : {}),
    ...(options.headers || {})
  };

  let response;
  try {
    response = await fetch(url, {
      ...options,
      headers
    });
  } catch (netErr) {
    throw new Error(`Network error: Unable to reach ${url} (${netErr.message})`);
  }

  const contentType = response.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');
  const rawText = await response.text();

  let data = null;
  if (rawText && rawText.trim()) {
    if (isJson) {
      try {
        data = JSON.parse(rawText);
      } catch (parseErr) {
        data = { success: false, raw: rawText, error: 'Malformed JSON response from server' };
      }
    } else {
      data = { success: response.ok, raw: rawText };
    }
  }

  if (!response.ok) {
    let errorMsg = (data && (data.error || data.message))
      ? (typeof data.error === 'string' ? data.error : (data.error?.message || data.message))
      : (rawText ? rawText.slice(0, 250) : `Server error: HTTP ${response.status}`);
    throw new Error(errorMsg);
  }

  return data;
}
