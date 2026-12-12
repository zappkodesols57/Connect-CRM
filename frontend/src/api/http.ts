// Shared fetch helper: sends the Django session cookie and the CSRF token on every call.
import { reportDevError } from './devLogger';

const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const readCookie = (name: string): string | null => {
  const match = document.cookie.split('; ').find((row) => row.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.split('=')[1]) : null;
};

// Called when the server says the session is gone (401/403 without a session)
let onUnauthorized: (() => void) | null = null;
export const setUnauthorizedHandler = (handler: (() => void) | null) => {
  onUnauthorized = handler;
};

/** Makes sure the csrftoken cookie exists (Django sets it on GET /api/auth/csrf/). */
export const ensureCsrfCookie = async () => {
  if (!readCookie('csrftoken')) {
    await fetch('/api/auth/csrf/', { credentials: 'same-origin' });
  }
};

// Turns a DRF error body ({ detail } or { field: ["msg"] }) into one readable line
const readError = async (res: Response, fallback: string): Promise<string> => {
  try {
    const body = await res.json();
    if (body && typeof body === 'object') {
      if (typeof body.detail === 'string') return body.detail;
      return Object.entries(body)
        .map(([field, msgs]) => `${field}: ${Array.isArray(msgs) ? msgs.join(' ') : String(msgs)}`)
        .join(' | ');
    }
  } catch {
    // not JSON
  }
  return fallback;
};

export const apiFetch = async (url: string, init: RequestInit = {}, fallbackError = 'Request failed') => {
  const method = (init.method || 'GET').toUpperCase();
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (UNSAFE_METHODS.has(method)) {
    await ensureCsrfCookie();
    const token = readCookie('csrftoken');
    if (token) headers.set('X-CSRFToken', token);
  }

  let res: Response;
  try {
    res = await fetch(url, { ...init, method, headers, credentials: 'same-origin' });
  } catch (err) {
    // Server down / network error
    reportDevError('network', `${method} ${url} failed: ${err instanceof Error ? err.message : String(err)}`);
    throw new ApiError(0, 'Cannot reach the server. Please try again.');
  }
  if (!res.ok) {
    const message = await readError(res, fallbackError);
    if (res.status >= 500) reportDevError('api-5xx', `${method} ${url} -> ${res.status}: ${message}`);
    // DRF answers 403 "Authentication credentials were not provided." when logged out
    if (res.status === 401 || (res.status === 403 && /credentials|not authenticated/i.test(message))) {
      onUnauthorized?.();
    }
    throw new ApiError(res.status, message);
  }
  return res;
};

export const apiJson = async <T,>(url: string, init: RequestInit = {}, fallbackError?: string): Promise<T> => {
  const res = await apiFetch(url, init, fallbackError);
  return (res.status === 204 ? undefined : await res.json()) as T;
};
