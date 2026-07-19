import { clearTokens, getTokens, setTokens } from '@/lib/auth/session';
import type { AuthResponse } from './types';

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

type ApiInit = Omit<RequestInit, 'body'> & {
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined>;
  auth?: boolean;
};

let refreshInFlight: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  if (refreshInFlight) return refreshInFlight;
  const tokens = getTokens();
  if (!tokens?.refreshToken) return null;

  refreshInFlight = (async () => {
    try {
      const res = await fetch(`${BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: tokens.refreshToken }),
      });
      if (!res.ok) {
        clearTokens();
        return null;
      }
      const data = (await res.json()) as AuthResponse;
      setTokens({
        accessToken: data.tokens.accessToken,
        refreshToken: data.tokens.refreshToken,
      });
      return data.tokens.accessToken;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

function buildUrl(path: string, query?: Record<string, string | number | boolean | undefined>): string {
  const url = new URL(`${BASE_URL}${path}`);
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
    }
  }
  return url.toString();
}

export async function apiFetch<T>(path: string, init: ApiInit = {}): Promise<T> {
  const { body, query, auth = true, headers, ...rest } = init;
  const url = buildUrl(path, query);
  const finalHeaders = new Headers(headers);
  finalHeaders.set('Content-Type', 'application/json');
  finalHeaders.set('Accept', 'application/json');

  if (auth) {
    const tokens = getTokens();
    if (tokens?.accessToken) {
      finalHeaders.set('Authorization', `Bearer ${tokens.accessToken}`);
    }
  }

  let res = await fetch(url, {
    ...rest,
    headers: finalHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (res.status === 401 && auth) {
    const newAccess = await refreshAccessToken();
    if (newAccess) {
      finalHeaders.set('Authorization', `Bearer ${newAccess}`);
      res = await fetch(url, {
        ...rest,
        headers: finalHeaders,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    } else if (typeof window !== 'undefined') {
      window.location.href = '/login';
      throw new ApiError('session expired', 401);
    }
  }

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    const msg = (errBody as { message?: string }).message ?? `request failed (${res.status})`;
    throw new ApiError(msg, res.status, (errBody as { code?: string }).code);
  }

  if (res.status === 204) return undefined as T;
  const contentType = res.headers.get('content-type') ?? '';
  if (!contentType.includes('json')) return undefined as T;
  return (await res.json()) as T;
}

export const api = {
  get: <T>(path: string, init?: Omit<ApiInit, 'body'>) =>
    apiFetch<T>(path, { ...init, method: 'GET' }),
  post: <T>(path: string, body?: unknown, init?: ApiInit) =>
    apiFetch<T>(path, { ...init, method: 'POST', body }),
  patch: <T>(path: string, body?: unknown, init?: ApiInit) =>
    apiFetch<T>(path, { ...init, method: 'PATCH', body }),
  put: <T>(path: string, body?: unknown, init?: ApiInit) =>
    apiFetch<T>(path, { ...init, method: 'PUT', body }),
  delete: <T>(path: string, init?: Omit<ApiInit, 'body'>) =>
    apiFetch<T>(path, { ...init, method: 'DELETE' }),
};
