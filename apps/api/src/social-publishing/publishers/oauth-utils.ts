import { randomBytes } from 'node:crypto';

export function generateState(): string {
  return randomBytes(24).toString('base64url');
}

export function buildAuthorizeUrl(base: string, params: Record<string, string>): string {
  const url = new URL(base);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return url.toString();
}

export async function postForm(url: string, body: Record<string, string>): Promise<Record<string, unknown>> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: new URLSearchParams(body).toString(),
  });
  const text = await res.text();
  let json: Record<string, unknown>;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`oauth exchange failed: ${res.status} ${text.slice(0, 200)}`);
  }
  if (!res.ok) {
    throw new Error(`oauth exchange failed: ${res.status} ${JSON.stringify(json).slice(0, 200)}`);
  }
  return json;
}

export async function apiJson<T>(
  url: string,
  init: { method: string; token: string; body?: unknown; headers?: Record<string, string> },
): Promise<T> {
  const res = await fetch(url, {
    method: init.method,
    headers: {
      Authorization: `Bearer ${init.token}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...init.headers,
    },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  const text = await res.text();
  let json: unknown;
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    throw Object.assign(new Error(`bad json from ${url}: ${text.slice(0, 200)}`), {
      status: res.status,
    });
  }
  if (!res.ok) {
    throw Object.assign(new Error(`${url} → ${res.status} ${JSON.stringify(json).slice(0, 200)}`), {
      status: res.status,
      body: json,
    });
  }
  return json as T;
}

export function isRetryableStatus(status: number | undefined): boolean {
  if (!status) return true;
  if (status === 429) return true;
  if (status >= 500) return true;
  return false;
}
