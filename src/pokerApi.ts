import { apiOrigin, apiRequest } from './siteApi';

export interface RoomSession {
  code: string;
  token: string;
}

export interface RoomState {
  code: string;
  gameName: string;
  deck: string[];
  version: number;
  round: number;
  story: string;
  revealed: boolean;
  hostId: number;
  playerId: number;
  yourVote: string | null;
  players: { id: number; name: string; hasVoted: boolean; vote: string | null }[];
  chipTossCount?: number;
  chipTosses?: { id: number; playerId: number }[];
}

export interface JoinedRoom extends RoomSession {
  room: RoomState;
}

export interface GameSettings {
  gameName: string;
  deck: string;
  customCards?: string[];
  autoReveal: boolean;
}

export type TableAction = 'vote' | 'story' | 'reveal' | 'next' | 'host' | 'toss';

const base = '/api/poker/rooms';

export class PokerError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function request<T>(
  path: string,
  method: string,
  body?: object,
  token?: string,
  signal?: AbortSignal,
): Promise<T> {
  const headers = new Headers();
  if (token) headers.set('Authorization', 'Bearer ' + token);
  if (body) headers.set('Content-Type', 'application/json');
  const response = await apiRequest(base + path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(10000)])
      : AbortSignal.timeout(10000),
  });
  if (!response.ok) {
    const detail = await response.json().catch(() => null);
    throw new PokerError(response.status, detail?.message || 'Could not reach the poker server. Try again.');
  }
  if (response.status === 204) return undefined as T;
  return response.json();
}

export function createRoom(name: string, settings: GameSettings) {
  return enterOnce(() => request<JoinedRoom>('', 'POST', { name, ...settings }));
}

export function enterRoom(name: string, code: string) {
  return enterOnce(() => request<JoinedRoom>('/' + encodeURIComponent(code) + '/join', 'POST', { name }));
}

function enterOnce(load: () => Promise<JoinedRoom>) {
  // Serialize first-time entries across tabs so the first response establishes the browser cookie.
  return navigator.locks ? navigator.locks.request('planning-poker-entry', load) : load();
}

export function getRoom(session: RoomSession, signal: AbortSignal) {
  return request<RoomState>('/' + session.code, 'GET', undefined, session.token, signal);
}

export function updateRoom(
  session: RoomSession,
  action: 'name' | TableAction,
  body: object,
) {
  const method = action === 'reveal' || action === 'next' || action === 'toss' ? 'POST' : 'PUT';
  return request<RoomState>('/' + session.code + '/' + action, method, body, session.token);
}

export function leaveRoom(session: RoomSession) {
  return request<void>('/' + session.code + '/players/me', 'DELETE', undefined, session.token);
}
export function disconnectRoom(session: RoomSession) {
  const url = apiOrigin + base + '/' + session.code + '/players/me/disconnect';
  const body = new URLSearchParams({ token: session.token });
  if (navigator.sendBeacon?.(url, body)) return;

  void fetch(url, { method: 'POST', body, credentials: 'include', keepalive: true }).catch(() => {});
}
