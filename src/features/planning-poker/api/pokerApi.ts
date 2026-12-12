import { apiOrigin, apiRequest } from './siteApi';
import { loadPokerAppearance, normalizePokerAppearance, type PreviewAppearance } from '../model/pokerPreviewAppearance';
import type { PokerAvatarFlamesEvent } from '../model/pokerAvatarFlames';
import type { TicTacToeState } from '../model/pokerArcade';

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
  players: { id: number; name: string; hasVoted: boolean; vote: string | null; appearance?: PreviewAppearance; lastSipRound?: number; seatIndex?: number }[];
  chipTossCount?: number;
  backstageOpen?: boolean;
  cabinetOpen?: boolean;
  lightsOff?: boolean;
  windowCleaner?: { id: number; elapsedMs: number; receivedAt?: number } | null;
  avatarFlames?: PokerAvatarFlamesEvent | null;
  confetti?: { id: number; elapsedMs: number; receivedAt?: number } | null;
  ticTacToe?: TicTacToeState | null;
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

export type TableAction = 'vote' | 'story' | 'reveal' | 'next' | 'host' | 'toss' | 'backstage' | 'cabinet' | 'lights' | 'window-cleaner' | 'avatar-flames' | 'confetti';

const base = '/api/poker/rooms';

export class PokerError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export const request = async <T>(
  path: string,
  method: string,
  body?: object,
  token?: string,
  signal?: AbortSignal,
  keepalive = false,
): Promise<T> => {
  const headers = new Headers();
  if (token) headers.set('Authorization', 'Bearer ' + token);
  if (body) headers.set('Content-Type', 'application/json');
  const response = await apiRequest(base + path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    keepalive,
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
};

export const createRoom = (name: string, settings: GameSettings) => {
  return enterOnce(() => request<JoinedRoom>('', 'POST', { name, ...settings, appearance: loadPokerAppearance() }));
};

export const enterRoom = (name: string, code: string) => {
  return enterOnce(() => request<JoinedRoom>('/' + encodeURIComponent(code) + '/join', 'POST', { name, appearance: loadPokerAppearance() }));
};

const readRoom = (room: RoomState): RoomState => {
  const visit = room.windowCleaner;
  const flames = room.avatarFlames;
  const receivedAt = performance.now();
  return {
    ...room,
    windowCleaner: visit ? { ...visit, receivedAt } : null,
    avatarFlames: flames ? { ...flames, receivedAt } : room.avatarFlames,
    confetti: room.confetti ? { ...room.confetti, receivedAt } : null,
    players: room.players.map(player => player.appearance
      ? { ...player, appearance: normalizePokerAppearance(player.appearance) } : player),
  };
};

const enterOnce = async (load: () => Promise<JoinedRoom>) => {
  // Serialize first-time entries across tabs so the first response establishes the browser cookie.
  const joined = await (navigator.locks ? navigator.locks.request('planning-poker-entry', load) : load());
  return { ...joined, room: readRoom(joined.room) };
};

export const getRoom = (session: RoomSession, signal: AbortSignal) => {
  return request<RoomState>('/' + session.code, 'GET', undefined, session.token, signal).then(readRoom);
};

export const updateRoom = (
  session: RoomSession,
  action: 'name' | 'appearance' | 'tic-tac-toe' | TableAction,
  body: object,
) => {
  const method = action === 'reveal' || action === 'next' || action === 'toss' || action === 'window-cleaner'
    || action === 'avatar-flames' || action === 'confetti' || action === 'tic-tac-toe' ? 'POST' : 'PUT';
  return request<RoomState>('/' + session.code + '/' + action, method, action === 'avatar-flames' ? undefined : body,
    session.token).then(readRoom);
};

export const leaveRoom = (session: RoomSession) => {
  return request<void>('/' + session.code + '/players/me', 'DELETE', undefined, session.token);
};
export const disconnectRoom = (session: RoomSession) => {
  const url = apiOrigin + base + '/' + session.code + '/players/me/disconnect';
  const body = new URLSearchParams({ token: session.token });
  if (navigator.sendBeacon?.(url, body)) return;

  void fetch(url, { method: 'POST', body, credentials: 'include', keepalive: true }).catch(() => {});
};
