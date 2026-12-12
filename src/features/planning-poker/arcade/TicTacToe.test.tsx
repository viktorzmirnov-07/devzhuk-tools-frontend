import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { RoomState } from '../api/pokerApi';
import type { Match, PlayTicTacToe } from '../model/pokerArcade';
import TicTacToe from './TicTacToe';

afterEach(cleanup);

const game = (props: Partial<Match> = {}): Match => ({
  id: 17, revision: 6, xId: 1, oId: 2, turn: 'X', board: 'X...O....', result: null, rematchIds: [], ...props,
});
const table = (playerId: number, games: Match[]): RoomState => ({
  code: '1234567890', gameName: 'Lounge', version: 400, round: 5, story: '', deck: ['1', '3'],
  revealed: false, hostId: 1, playerId, yourVote: null, ticTacToe: { revision: 28, games },
  players: ['Nora', 'Jo', 'Alex', 'Sam', 'Em'].map((name, i) => ({ id: i + 1, name, vote: null, hasVoted: false })),
});
const button = (name: string) => screen.getByRole('button', { name });
const click = async (name: string) => act(async () => { fireEvent.click(button(name)); });
const assertReadOnly = () => {
  const cells = within(screen.getByRole('group', { name: 'Tic-tac-toe board' })).getAllByRole('button');
  expect(cells).toHaveLength(9);
  cells.forEach(cell => expect(cell).toBeDisabled());
};
const setup = (playerId: number, ...games: Match[]) => {
  const onPlay = vi.fn<PlayTicTacToe>().mockResolvedValue(undefined);
  const view = (matches: Match[]) => <TicTacToe room={table(playerId, matches)} onPlay={onPlay} />;
  const { rerender } = render(view(games));
  return { onPlay, update: (...matches: Match[]) => rerender(view(matches)) };
};

it('requests automatic pairing and lets the waiting player cancel only their own search', async () => {
  const { onPlay, update } = setup(3);
  assertReadOnly();
  await click('Find a match');
  expect(onPlay).toHaveBeenCalledExactlyOnceWith({ action: 'join' });
  update(game(), game({ id: 20, revision: 1, board: '.........', xId: 3, oId: null, turn: null }));
  expect(screen.getByRole('status')).toHaveTextContent('Waiting for an opponent');
  assertReadOnly();
  await click('Cancel search');
  expect(onPlay).toHaveBeenLastCalledWith({ action: 'leave', gameId: 20, revision: 1 });
});

it('pairs with a waiting player and enables O only after the opening move', async () => {
  const waiting = game({ id: 31, xId: 3, oId: null, turn: null, board: '.........' });
  const { onPlay, update } = setup(4, game(), waiting);
  expect(screen.getByRole('status')).toHaveTextContent('Alex is waiting');
  await click('Join as O');
  expect(onPlay).toHaveBeenCalledExactlyOnceWith({ action: 'join' });
  const paired = { ...waiting, oId: 4, revision: 7 };
  update(game(), game({ ...paired, turn: 'X' }));
  expect(screen.getByRole('status')).toHaveTextContent('Alex’s turn');
  assertReadOnly();
  update(game(), game({ ...paired, revision: 8, turn: 'O', board: '....X....' }));
  expect(screen.getByRole('status')).toHaveTextContent('Your turn');
  expect(button('Center, X')).toBeDisabled();
  await click('Bottom right, empty');
  expect(onPlay).toHaveBeenLastCalledWith({ action: 'move', gameId: 31, revision: 8, cell: 8 });
});

it('lets spectators change matches while keeping every square read-only', async () => {
  const first = game();
  const second = game({ id: 47, xId: 3, oId: 4, board: '....X....', turn: 'O' });
  const { onPlay, update } = setup(5, first, second);
  const selector = screen.getByRole('combobox', { name: 'Watch a match' });
  expect(selector).toHaveValue('17');
  fireEvent.change(selector, { target: { value: '47' } });
  expect(screen.getByRole('status')).toHaveTextContent('Sam’s turn');
  assertReadOnly();
  await click('Top left, empty');
  expect(onPlay).not.toHaveBeenCalled();
  update(first, { ...second, revision: 7, turn: 'X', board: 'O...X....' });
  expect(screen.getByRole('status')).toHaveTextContent('Alex’s turn');
  expect(button('Top left, O')).toBeDisabled();
  update(first);
  expect(screen.getByRole('status')).toHaveTextContent('Nora’s turn');
  assertReadOnly();
});

it('highlights a winning diagonal, locks a sent rematch offer and follows the swapped seats', async () => {
  const won = game({ turn: null, board: 'XOO.X...X', result: 'X' });
  const { onPlay, update } = setup(1, won);
  expect(screen.getByRole('status')).toHaveTextContent('You win!');
  assertReadOnly();
  for (const cell of ['Top left', 'Center', 'Bottom right']) {
    expect(button(cell + ', X')).toHaveAttribute('data-winner', 'true');
  }
  expect(button('Top middle, O')).toHaveAttribute('data-winner', 'false');
  await click('Rematch');
  expect(onPlay).toHaveBeenCalledExactlyOnceWith({ action: 'rematch', gameId: 17, revision: 6 });
  update({ ...won, rematchIds: [1], revision: 7 });
  expect(button('Rematch sent')).toBeDisabled();
  update(game({ xId: 2, oId: 1, board: '.........', revision: 8 }));
  expect(screen.getByRole('status')).toHaveTextContent('Jo’s turn');
  assertReadOnly();
  await click('Leave match');
  expect(onPlay).toHaveBeenLastCalledWith({ action: 'leave', gameId: 17, revision: 8 });
});

it('enables accepting an opponent’s rematch after a draw', async () => {
  const { onPlay } = setup(2, game({ turn: null, board: 'XOXOOXXXO', result: 'draw', rematchIds: [1] }));
  expect(screen.getByRole('status')).toHaveTextContent('Draw');
  assertReadOnly();
  await click('Accept rematch');
  expect(onPlay).toHaveBeenCalledExactlyOnceWith({ action: 'rematch', gameId: 17, revision: 6 });
});

it('prevents duplicate submissions and recovers from a rejected move using the refreshed revision', async () => {
  const { onPlay, update } = setup(1, game());
  let reject!: (reason: Error) => void;
  onPlay.mockReturnValueOnce(new Promise<void>((_, fail) => { reject = fail; }));
  fireEvent.click(button('Top right, empty'));
  assertReadOnly();
  expect(button('Leave match')).toBeDisabled();
  await click('Middle right, empty');
  expect(onPlay).toHaveBeenCalledExactlyOnceWith({ action: 'move', gameId: 17, revision: 6, cell: 2 });
  await act(async () => { reject(new Error('Match changed.')); });
  expect(screen.getByRole('alert')).toHaveTextContent('Match changed.');
  update(game({ revision: 11, board: 'X.O.O...X' }));
  expect(button('Top right, O')).toBeDisabled();
  await click('Bottom left, empty');
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(onPlay).toHaveBeenLastCalledWith({ action: 'move', gameId: 17, revision: 11, cell: 6 });
});
