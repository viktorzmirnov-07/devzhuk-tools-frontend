import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { RoomState } from '../api/pokerApi';

type RoomView = {
  visitId: string;
  code: string;
  snapshot: RoomState | null;
};
type SnapshotUpdate = { visitId: string; room: RoomState; source: 'poll' | 'command' };

export const roomSlice = createSlice({
  name: 'pokerRoom',
  initialState: null as RoomView | null,
  reducers: {
    roomOpened: (state, { payload }: PayloadAction<RoomView>) =>
      state?.visitId === payload.visitId ? state : payload,
    roomClosed: (state, { payload }: PayloadAction<string>) =>
      state?.visitId === payload ? null : state,
    snapshotReceived: (state, { payload }: PayloadAction<SnapshotUpdate>) => {
      if (!state || state.visitId !== payload.visitId || state.code !== payload.room.code) return state;
      const current = state.snapshot;
      const next = payload.room;
      // A delayed poll or a response from a previous seat must never replace a newer vote.
      if (current && (current.playerId !== next.playerId || current.version > next.version ||
          (payload.source === 'poll' && current.version === next.version))) return state;
      state.snapshot = next;
      return state;
    },
  },
});

export const { roomOpened, roomClosed, snapshotReceived } = roomSlice.actions;
