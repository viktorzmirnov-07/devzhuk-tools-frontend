import { describe, expect, it } from 'vitest';
import { createToolsStore } from '../../../app/store';
import type { RoomState } from '../api/pokerApi';
import { roomClosed, roomOpened, snapshotReceived } from './roomSlice';

const room: RoomState = {
  code: 'ABCDEF1234', gameName: 'Sprint', playerId: 1, hostId: 1, players: [], version: 1,
  round: 1, story: '', revealed: false, yourVote: null, deck: ['3', '5'],
};

describe('shared poker room state', () => {
  it('keeps a confirmed vote when an older or unchanged poll arrives', () => {
    const store = createToolsStore();
    const visitId = 'first-visit';
    store.dispatch(roomOpened({ visitId, code: room.code, snapshot: room }));
    const voted = { ...room, yourVote: '5', version: 2 };
    store.dispatch(snapshotReceived({ visitId, room: voted, source: 'command' }));
    store.dispatch(snapshotReceived({ visitId, room, source: 'poll' }));
    store.dispatch(snapshotReceived({ visitId, room: { ...room, version: 2 }, source: 'poll' }));
    expect(store.getState().pokerRoom?.snapshot).toEqual(voted);
  });

  it('ignores commands and cleanup from a previous visit to the same room', () => {
    const store = createToolsStore();
    store.dispatch(roomOpened({ visitId: 'departed', code: room.code, snapshot: room }));
    store.dispatch(roomClosed('departed'));
    const rejoined = { ...room, playerId: 2 };
    store.dispatch(roomOpened({ visitId: 'rejoined', code: room.code, snapshot: rejoined }));
    store.dispatch(snapshotReceived({ visitId: 'departed', room: { ...room, version: 9 }, source: 'command' }));
    store.dispatch(roomClosed('departed'));
    expect(store.getState().pokerRoom?.snapshot).toEqual(rejoined);
    store.dispatch(roomClosed('rejoined'));
    expect(store.getState().pokerRoom).toBeNull();
  });
});
