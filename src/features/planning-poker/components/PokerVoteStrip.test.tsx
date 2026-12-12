import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import type { RoomState } from '../api/pokerApi';
import PokerVoteStrip from './PokerVoteStrip';
import { getDealerResults } from '../model/pokerRoundResults';
import { decks } from '../model/pokerDecks';

const onCommand = vi.fn();
const room: RoomState = {
  code: '1038467421', gameName: 'Session', round: 1, version: 1, revealed: false,
  deck: ['½', '3', '8', '?', '☕'], story: '', hostId: 1, playerId: 1, yourVote: null,
  players: [{ id: 1, name: 'Host', hasVoted: false, vote: null }],
};

afterEach(() => {
  cleanup();
  onCommand.mockClear();
});

it.each(decks)('keeps every $id estimate and both host controls in the compact layout', ({ cards }) => {
  const state = { ...room, deck: [...cards] };
  const view = render(<PokerVoteStrip room={state} pending={false} onCommand={onCommand} results={null} />);
  const strip = view.getByRole('group', { name: '3D table controls' });
  expect(strip).toHaveClass('compact');
  expect(Number(strip.style.getPropertyValue('--deck-columns')) * 2).toBeGreaterThanOrEqual(cards.length + 3);
  expect(view.getByRole('group', { name: 'Choose your estimate' }).querySelectorAll('button')).toHaveLength(cards.length);
  expect(view.getByRole('button', { name: 'Reveal cards' })).toBeVisible();
  expect(view.getByRole('button', { name: 'Toss chip' })).toBeVisible();
});

it('preserves long custom card names in the scrollable deck', () => {
  const state = { ...room, deck: ['Small', 'Extra large'] };
  const view = render(<PokerVoteStrip room={state} pending={false} onCommand={onCommand} results={null} />);
  expect(view.getByRole('group', { name: '3D table controls' })).not.toHaveClass('compact');
  fireEvent.click(view.getByRole('button', { name: 'Extra large' }));
  expect(onCommand).toHaveBeenCalledWith('vote', 'Extra large');
});

it('keeps a keyboard-selected card focused while saving and restores the deck in the next round', () => {
  const strip = (state: RoomState, pending: boolean) =>
    <PokerVoteStrip room={state} pending={pending} onCommand={onCommand} results={getDealerResults(state)} />;
  const view = render(strip(room, false));
  const first = view.getByRole('button', { name: '0.5 points' });
  const last = view.getByRole('button', { name: 'Coffee break' });
  first.focus();
  first.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
  expect(last).toHaveFocus();
  fireEvent.click(last);
  expect(onCommand).toHaveBeenLastCalledWith('vote', '☕');
  const voted = { ...room, yourVote: '☕', players: [{ ...room.players[0], hasVoted: true }] };
  view.rerender(strip(voted, true));
  expect(last).toHaveFocus();
  expect(last).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(last);
  expect(onCommand).toHaveBeenCalledTimes(1);
  view.rerender(strip({ ...voted, revealed: true }, false));
  expect(view.queryByRole('group', { name: 'Choose your estimate' })).toBeNull();
  fireEvent.click(view.getByRole('button', { name: 'Start next round' }));
  expect(onCommand).toHaveBeenLastCalledWith('next');
  view.rerender(strip({ ...room, round: 2, hostId: 2 }, false));
  expect(last).toBeVisible();
  expect(last).toHaveAttribute('aria-pressed', 'false');
  expect(view.queryByRole('button', { name: 'Reveal cards' })).toBeNull();
});
