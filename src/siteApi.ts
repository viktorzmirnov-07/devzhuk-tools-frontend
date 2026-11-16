export const apiOrigin = (import.meta.env.VITE_POKER_API_URL || '').replace(/\/$/, '');

export function apiRequest(path: string, options: RequestInit = {}) {
  return fetch(apiOrigin + path, {
    credentials: 'include',
    signal: AbortSignal.timeout(10000),
    ...options,
  });
}
