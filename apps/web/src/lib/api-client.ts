import type { AuthResponse } from '@freitty/contracts';

export const API_BASE_URL = import.meta.env.VITE_API_URL ?? '';

let accessToken: string | null = null;

export function getAccessToken(): string | null {
  return accessToken;
}

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export class ApiError extends Error {
  readonly status: number;
  readonly body: unknown;

  constructor(status: number, body: unknown, message?: string) {
    super(message ?? `API request failed with status ${status}`);
    this.name = 'ApiError';
    this.status = status;
    this.body = body;
  }
}

function isAuthResponse(value: unknown): value is AuthResponse {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Partial<AuthResponse>;
  return typeof candidate.accessToken === 'string' && typeof candidate.user === 'object' && candidate.user !== null;
}

function extractMessage(body: unknown): string | undefined {
  if (typeof body === 'object' && body !== null && 'message' in body) {
    const message = (body as { message: unknown }).message;
    if (typeof message === 'string') return message;
    if (Array.isArray(message)) return message.join(', ');
  }
  return undefined;
}

async function parseBody(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

let refreshPromise: Promise<AuthResponse | null> | null = null;

/**
 * Exchanges the httpOnly refresh cookie for a new access token, and returns the session
 * it belongs to. Every caller goes through here — the mount-time bootstrap in AuthProvider
 * and the 401 retry below — because the server rotates the refresh token and revokes the
 * old one on use. Two requests racing means the second one replays a token that no longer
 * exists and gets a 401, which the app cannot tell apart from a genuinely dead session, so
 * it signs the user out. React's StrictMode double-mount makes that race the *normal* path
 * on a dev reload, not an edge case.
 */
export async function refreshSession(): Promise<AuthResponse | null> {
  refreshPromise ??= (async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
      });
      if (!res.ok) {
        setAccessToken(null);
        return null;
      }
      const body = await parseBody(res);
      if (!isAuthResponse(body)) {
        setAccessToken(null);
        return null;
      }
      setAccessToken(body.accessToken);
      return body;
    } catch {
      setAccessToken(null);
      return null;
    } finally {
      refreshPromise = null;
    }
  })();
  return refreshPromise;
}

function buildHeaders(init: RequestInit, token: string | null): Headers {
  const headers = new Headers(init.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (init.body && typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return headers;
}

async function rawFetch(path: string, init: RequestInit, token: string | null): Promise<Response> {
  return fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: buildHeaders(init, token),
    credentials: 'include',
  });
}

// Shared by apiFetch and downloadFile: attaches the in-memory access token, and on a
// 401 (outside `/auth/*`) transparently refreshes it once via the httpOnly cookie and
// retries the original request before giving up.
async function fetchWithRefresh(path: string, init: RequestInit = {}): Promise<Response> {
  let res = await rawFetch(path, init, getAccessToken());

  if (res.status === 401 && !path.startsWith('/auth/')) {
    const session = await refreshSession();
    if (session) {
      res = await rawFetch(path, init, session.accessToken);
    }
  }

  return res;
}

/**
 * Fetch wrapper for `/api/v1/*`. See `fetchWithRefresh` for the auth/retry behaviour.
 */
export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetchWithRefresh(path, init);

  if (!res.ok) {
    const body = await parseBody(res);
    throw new ApiError(res.status, body, extractMessage(body));
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return (await parseBody(res)) as T;
}

/**
 * Saves an authenticated endpoint's response as a file. Separate from apiFetch, which only
 * knows how to parse JSON bodies; a plain `<a href>` would reach the route with no bearer
 * token at all.
 */
export async function downloadFile(path: string, filename: string): Promise<void> {
  const res = await fetchWithRefresh(path);
  if (!res.ok) throw new ApiError(res.status, null);

  const url = URL.createObjectURL(await res.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
