import { afterEach, expect, it, vi } from 'vitest';
import { within } from '@testing-library/react';
import type { RoomState } from './pokerApi';
import { createPokerConsole } from './pokerSceneControls';

const viewport = document.createElement('div');
const onCommand = vi.fn();
let controls: ReturnType<typeof createPokerConsole>;
const room: RoomState = {
  code: '1038467421', gameName: 'Session', round: 1, version: 1, revealed: false,
  deck: ['½', '3', '8', '?', '☕'], story: '', hostId: 1, playerId: 1, yourVote: null,
  players: [{ id: 1, name: 'Host', hasVoted: false, vote: null }],
};

afterEach(() => {
  controls.dispose();
  viewport.remove();
  onCommand.mockClear();
});

it('keeps a keyboard-selected card focused while saving and restores the deck in the next round', () => {
  document.body.append(viewport);
  controls = createPokerConsole(viewport, onCommand);
  controls.update(room, false);
  const view = within(viewport);
  const first = view.getByRole('button', { name: '0.5 points' });
  const last = view.getByRole('button', { name: 'Coffee break' });
  first.focus();
  first.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
  expect(last).toHaveFocus();
  last.click();
  expect(onCommand).toHaveBeenLastCalledWith('vote', '☕');
  const voted = { ...room, yourVote: '☕', players: [{ ...room.players[0], hasVoted: true }] };
  controls.update(voted, true);
  expect(last).toHaveFocus();
  expect(last).toHaveAttribute('aria-pressed', 'true');
  last.click();
  expect(onCommand).toHaveBeenCalledTimes(1);
  controls.update({ ...voted, revealed: true }, false);
  expect(view.queryByRole('group', { name: 'Choose your estimate' })).toBeNull();
  view.getByRole('button', { name: 'Start next round' }).click();
  expect(onCommand).toHaveBeenLastCalledWith('next');
  controls.update({ ...room, round: 2, hostId: 2 }, false);
  expect(last).toBeVisible();
  expect(last).toHaveAttribute('aria-pressed', 'false');
  expect(view.queryByRole('button', { name: 'Reveal cards' })).toBeNull();
});
