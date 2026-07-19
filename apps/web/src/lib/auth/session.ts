const ACCESS_KEY = 'psy.access';
const REFRESH_KEY = 'psy.refresh';

export interface SessionTokens {
  accessToken: string;
  refreshToken: string;
}

let memory: SessionTokens | null = null;

function isBrowser(): boolean {
  return typeof window !== 'undefined';
}

export function getTokens(): SessionTokens | null {
  if (memory) return memory;
  if (!isBrowser()) return null;
  const access = window.localStorage.getItem(ACCESS_KEY);
  const refresh = window.localStorage.getItem(REFRESH_KEY);
  if (!access || !refresh) return null;
  memory = { accessToken: access, refreshToken: refresh };
  return memory;
}

export function setTokens(tokens: SessionTokens): void {
  memory = tokens;
  if (!isBrowser()) return;
  window.localStorage.setItem(ACCESS_KEY, tokens.accessToken);
  window.localStorage.setItem(REFRESH_KEY, tokens.refreshToken);
  document.cookie = `psy_authed=1; Path=/; SameSite=Lax; Max-Age=2592000`;
}

export function clearTokens(): void {
  memory = null;
  if (!isBrowser()) return;
  window.localStorage.removeItem(ACCESS_KEY);
  window.localStorage.removeItem(REFRESH_KEY);
  document.cookie = `psy_authed=; Path=/; SameSite=Lax; Max-Age=0`;
}

export function isAuthenticated(): boolean {
  return getTokens() !== null;
}
