/**
 * Thin fetch wrapper: JSON in/out, JWT header, timeout, normalised errors and
 * "slow request" tracking (used to explain the Render free-plan cold start).
 */

export const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:8000').replace(
  /\/+$/,
  '',
);

const SLOW_REQUEST_MS = 3000;
const DEFAULT_TIMEOUT_MS = 70000; // a sleeping Render instance can take ~30-60 s to wake up

let authToken = null;
let unauthorizedHandler = null;

export function setAuthToken(token) {
  authToken = token;
}

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

export class ApiError extends Error {
  constructor(status, message, code = null, data = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

// ---------------------------------------------------------------- slow-request store
let slowCount = 0;
const listeners = new Set();

function setSlowCount(value) {
  slowCount = value;
  listeners.forEach((listener) => listener());
}

export const slowRequests = {
  subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  getSnapshot() {
    return slowCount;
  },
};

// ---------------------------------------------------------------- request
export async function apiRequest(
  path,
  {
    method = 'GET',
    body,
    formData,
    timeoutMs,
    skipUnauthorizedHandler = false,
    background = false, // repeated on its own: never announced as a slow request
  } = {},
) {
  const headers = {};
  if (authToken) headers.Authorization = `Bearer ${authToken}`;
  let payload;
  if (formData) {
    payload = formData; // the browser sets the multipart boundary itself
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs ?? DEFAULT_TIMEOUT_MS);
  let markedSlow = false;
  const slowTimer = setTimeout(() => {
    if (background) return;
    markedSlow = true;
    setSlowCount(slowCount + 1);
  }, SLOW_REQUEST_MS);

  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: payload,
      signal: controller.signal,
    });
  } catch (error) {
    if (error.name === 'AbortError') {
      throw new ApiError(0, 'Request timed out', 'timeout');
    }
    throw new ApiError(0, 'Network error', 'network_error');
  } finally {
    clearTimeout(timeout);
    clearTimeout(slowTimer);
    if (markedSlow) setSlowCount(Math.max(0, slowCount - 1));
  }

  if (response.status === 204) return null;

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    // The message shown to users is built later, in their language (i18n/translate.js).
    const message = typeof data?.detail === 'string' ? data.detail : `HTTP ${response.status}`;
    const error = new ApiError(response.status, message, data?.code ?? null, data);
    if (response.status === 401 && authToken && unauthorizedHandler && !skipUnauthorizedHandler)
      unauthorizedHandler(error);
    throw error;
  }
  return data;
}
