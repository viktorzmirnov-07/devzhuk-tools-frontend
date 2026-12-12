import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { ArcadeBoard, ArcadeRecord } from '../api/arcadeApi';
import type { ArcadeGame } from '../model/pokerArcade';
import ArcadeStandings from './ArcadeStandings';

afterEach(cleanup);

const record = (stats: Partial<ArcadeRecord>): ArcadeRecord => ({
  rank: null, alias: null, score: 0, wins: 0, draws: 0, losses: 0, isMe: false, ...stats,
});
const board = (mine: ArcadeRecord, leaders: ArcadeRecord[] = []): ArcadeBoard => ({
  mine, alias: mine.alias, leaders, hasCode: false,
});
const setup = (game: ArcadeGame, data?: ArcadeBoard) => {
  const actions = { onGame: vi.fn(), onRefresh: vi.fn(), onProfile: vi.fn() };
  const view = (loading: boolean, error = '') =>
    <ArcadeStandings game={game} data={data} loading={loading} error={error} {...actions} />;
  const { rerender } = render(view(!data));
  return { ...actions, update: (loading: boolean, error?: string) => rerender(view(loading, error)) };
};
const mine = () => within(screen.getByRole('region', { name: 'Your record' }));
const button = (name: string) => screen.getByRole('button', { name });

it('keeps the personal best private and makes the code available even with no public results', () => {
  const { onProfile, onGame, onRefresh } = setup('snake', board(record({ score: 1250, isMe: true })));
  expect(screen.getByRole('tab', { name: 'Snake', selected: true })).toBeVisible();
  expect(mine().getByText('Private')).toBeVisible();
  expect(mine().getByText('1,250')).toBeVisible();
  expect(screen.getByRole('status')).toHaveTextContent('Choose a public alias');
  expect(screen.queryByRole('table')).not.toBeInTheDocument();
  expect(onProfile).not.toHaveBeenCalled();
  fireEvent.click(button('Profile & code'));
  fireEvent.click(button('Go public'));
  expect(onProfile).toHaveBeenCalledTimes(2);
  fireEvent.click(button('Refresh leaderboard'));
  expect(onRefresh).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole('tab', { name: 'Tic-tac-toe' }));
  expect(onGame).toHaveBeenCalledExactlyOnceWith('tic-tac-toe');
});

it('preserves tied ranks and a personal rank outside the displayed top 25', () => {
  const leaders = Array.from({ length: 25 }, (_, i) =>
    record({ alias: 'Ace' + i, rank: i < 2 ? 1 : i + 1, score: i < 2 ? 230 : 230 - i }));
  setup('blocks', board(record({ rank: 39, alias: 'Jo', score: 82, isMe: true }), leaders));
  const table = within(screen.getByRole('table', { name: /Brass Blocks/ }));
  expect(table.getAllByRole('rowheader')).toHaveLength(25);
  expect(table.getAllByRole('cell', { name: '1' })).toHaveLength(2);
  expect(table.queryByText('Jo')).not.toBeInTheDocument();
  expect(mine().getByText('#39')).toBeVisible();
  expect(mine().getByText('82')).toBeVisible();
  expect(button('Profile & code')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Go public' })).not.toBeInTheDocument();
});

it('keeps the compact W/D/L headers accessible and identifies the current player', () => {
  const me = record({ rank: 1, alias: 'Silver stars', wins: 17, draws: 5, losses: 6, isMe: true });
  setup('tic-tac-toe', board(me, [me]));
  const table = within(screen.getByRole('table', { name: /Tic-tac-toe/ }));
  expect(table.getByRole('rowheader')).toHaveTextContent('Silver stars');
  expect(table.getByText('You')).toBeVisible();
  expect(table.getAllByRole('cell').map(cell => cell.textContent)).toEqual(['1', '17', '5', '6']);
  for (const name of ['wins', 'draws', 'losses']) {
    const header = table.getByRole('columnheader', { name });
    expect(header.firstChild?.textContent).toBe(name[0]);
    expect(mine().getByText(name)).toBeVisible();
  }
});

it('announces a pending load and lets the player retry when it fails', () => {
  const { update, onRefresh } = setup('blocks');
  expect(screen.getByRole('progressbar', { name: 'Loading leaderboard' })).toBeVisible();
  expect(screen.getByRole('tabpanel')).toHaveAttribute('aria-busy', 'true');
  update(false, 'Connection lost');
  expect(screen.getByRole('alert')).toHaveTextContent('Connection lost');
  expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  fireEvent.click(button('Retry'));
  expect(onRefresh).toHaveBeenCalledOnce();
});
