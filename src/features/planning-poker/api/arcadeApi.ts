import { createContext } from 'react';
import { request, type RoomSession } from './pokerApi';
import type { ArcadeGame } from '../model/pokerArcade';

export interface ArcadeRecord {
  rank: number | null;
  alias: string | null;
  score: number;
  wins: number;
  draws: number;
  losses: number;
  isMe: boolean;
}

export interface ArcadeProfile {
  key: string;
  alias: string | null;
  hasCode: boolean;
  snake: number;
  blocks: number;
  wins: number;
  draws: number;
  losses: number;
}

export interface ArcadeBoard {
  alias: string | null;
  hasCode: boolean;
  mine: ArcadeRecord;
  leaders: ArcadeRecord[];
}

export type Replay = { game: 'snake' | 'blocks'; seed: number; moves: string; score: number };
export type ProfileAction = { alias: string | null } | { createCode: true } | { code: string };

export const ArcadeSession = createContext<RoomSession | null>(null);

export const arcadeApi = ({ code, token }: RoomSession) => {
  const base = '/' + code + '/arcade/';
  return {
    board: async (game: ArcadeGame, signal: AbortSignal) => {
      const result = await request<{ profile: ArcadeProfile; mine: ArcadeRecord; leaders: ArcadeRecord[] }>(
        base + game, 'GET', undefined, token, signal);
      return { ...result, alias: result.profile.alias, hasCode: result.profile.hasCode };
    },
    save: (key: string, replay: Replay) =>
      request<void>(base + 'score', 'PUT', { key, ...replay }, token, undefined, true),
    update: (key: string, action: ProfileAction) => {
      if ('createCode' in action) return request<{ code: string }>(base + 'code', 'POST', { key }, token);
      const path = 'alias' in action ? 'visibility' : 'restore';
      return request<void>(base + path, 'PUT', { key, ...action }, token);
    },
  };
};
