export const cards = ['0', '1', '2', '3', '5', '8', '13', '21', '?', '☕'];

export interface RoomSession {
  code: string;
  token: string;
}

export interface RoomState {
  code: string;
  version: number;
  round: number;
  story: string;
  revealed: boolean;
  hostId: number;
  playerId: number;
  yourVote: string | null;
  players: { id: number; name: string; hasVoted: boolean; vote: string | null }[];
}

interface JoinedRoom extends RoomSession {
  room: RoomState;
}

const base = (import.meta.env.VITE_POKER_API_URL || '').replace(/\/$/, '') + '/api/poker/rooms';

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
  const response = await fetch(base + path, {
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

export function enterRoom(name: string, code?: string) {
  return request<JoinedRoom>(code ? '/' + encodeURIComponent(code) + '/join' : '', 'POST', { name });
}

export function getRoom(session: RoomSession, signal: AbortSignal) {
  return request<RoomState>('/' + session.code, 'GET', undefined, session.token, signal);
}

export function updateRoom(
  session: RoomSession,
  action: 'name' | 'vote' | 'story' | 'reveal' | 'next',
  body: object,
) {
  const method = action === 'reveal' || action === 'next' ? 'POST' : 'PUT';
  return request<RoomState>('/' + session.code + '/' + action, method, body, session.token);
}

export function leaveRoom(session: RoomSession) {
  return request<void>('/' + session.code + '/players/me', 'DELETE', undefined, session.token);
}
