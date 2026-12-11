import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { RoomState } from '../api/pokerApi';
import PokerRoom3D from './PokerRoom3D';
import { getDealerResults } from '../model/pokerRoundResults';

vi.mock('../scene/avatars/pokerPreviewAvatar', () => ({
  loadPreviewAvatarModels: async () => {}, releasePreviewAvatarModels: () => {},
}));
const { viewSet, setFirstPerson } = vi.hoisted(() => ({ viewSet: vi.fn(), setFirstPerson: vi.fn() }));
vi.mock('../scene/pokerRoomScene', () => ({
  createPokerRoom3D: () => ({ update() {}, dispose() {}, viewSet, setFirstPerson }),
}));
afterEach(cleanup);

const makeRoom = (cards: (string | null)[]): RoomState => {
  return {
    code: '1234567890', gameName: 'Test room', version: 1, round: 1, story: '', revealed: true,
    deck: ['½', '3', '5', '13', 'S', 'M', 'L', '?', '☕'], playerId: 1, hostId: 1, yourVote: cards[0],
    players: cards.map((vote, index) => ({ id: index + 1, name: 'Player ' + index, hasVoted: vote !== null, vote })),
  };
};

it('keeps first person, character and exit accessible with the Controls menu closed', async () => {
  const props = { workspace: { current: null }, onUnavailable: vi.fn(), pending: false, onCommand: vi.fn() };
  render(<PokerRoom3D {...props} room={makeRoom([null])}
    viewActions={<><button>Your character</button><button>Exit 3D</button></>} />);
  await screen.findByText(/Drag to rotate/);
  const actions = within(screen.getByRole('group', { name: 'Room actions' }));
  expect(actions.getByRole('button', { name: 'Table controls' })).toHaveAttribute('aria-expanded', 'false');
  expect(actions.getByRole('button', { name: 'Your character' })).toBeVisible();
  expect(actions.getByRole('button', { name: 'Exit 3D' })).toBeVisible();
  fireEvent.click(actions.getByRole('button', { name: 'First-person view' }));
  expect(setFirstPerson).toHaveBeenCalledWith(true);
});

it('lets the only player in a 3D room enter the Konami Code', async () => {
  const onCommand = vi.fn();
  render(<PokerRoom3D workspace={{ current: null }} onUnavailable={vi.fn()} pending={false}
    onCommand={onCommand} room={makeRoom([null])} />);
  await screen.findByText(/Drag to rotate/);

  for (const key of ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft',
    'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a']) {
    fireEvent.keyDown(document.body, { key });
  }

  expect(onCommand).toHaveBeenCalledExactlyOnceWith('avatar-flames');
});

it('shows the dealer’s grouped estimates only between reveal and the next round', async () => {
  const room = makeRoom([...Array(2).fill('13'), ...Array(8).fill('5'), ...Array(5).fill('3'), null]);
  const props = { workspace: { current: null }, onUnavailable: vi.fn(), pending: false, onCommand: vi.fn() };
  const view = render(<PokerRoom3D {...props} room={{ ...room, revealed: false }} />);
  await screen.findByText(/Drag to rotate/);
  expect(screen.queryByRole('region', { name: 'Dealer results' })).toBeNull();
  view.rerender(<PokerRoom3D {...props} room={room} />);
  const tally = within(screen.getByRole('region', { name: 'Dealer results' }));
  expect(tally.getByLabelText('Estimate: 5 points')).toBeVisible();
  const rows = within(tally.getByRole('list', { name: 'Vote breakdown' })).getAllByRole('listitem');
  expect(rows.map(row => [row.querySelector('strong')?.textContent, row.querySelector('span')?.textContent]))
    .toEqual([['3', '×5'], ['5', '×8'], ['13', '×2']]);
  const outlier = tally.getByRole('button', { name: '13 points, 2 people' });
  fireEvent.pointerEnter(outlier, { pointerType: 'mouse' });
  expect(within(tally.getByRole('tooltip')).getAllByRole('listitem').map(li => li.textContent)).toEqual(['Player 0', 'Player 1']);
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(tally.queryByRole('tooltip')).toBeNull();
  fireEvent.click(outlier);
  expect(tally.getByRole('tooltip')).toHaveTextContent('Player 0');
  view.rerender(<PokerRoom3D {...props} room={{ ...room, round: 2, revealed: false }} />);
  expect(screen.queryByRole('region', { name: 'Dealer results' })).toBeNull();
});

it('separates special and custom cards, keeps numeric-equivalent labels distinct, and excludes abstentions', () => {
  const room = makeRoom(['☕', 'M', 'L', 'S', '?', '½', '0', '0.5', '½', '1', null]);
  room.players.at(-1)!.vote = '9';
  const tally = getDealerResults(room)!;
  expect(tally.estimateCard).toBe('½');
  expect(tally.totalVotes).toBe(10);
  expect(tally.groups.map(group => [group.label, group.count])).toEqual([
    ['0 points', 1], ['½ points', 2], ['0.5 points', 1], ['1 point', 1],
    ['S', 1], ['M', 1], ['L', 1], ['Not sure', 1], ['Coffee break', 1],
  ]);
  expect(getDealerResults(makeRoom(['?', '☕']))?.estimateCard).toBeNull();
  expect(getDealerResults(makeRoom([null]))?.groups).toEqual([]);
});

it('rounds the numeric mean to the active deck, choosing the higher card at an exact midpoint', () => {
  const room = makeRoom(['5', '5', '13', '?', '☕', null]);
  expect(getDealerResults({ ...room, deck: ['13', '3', '8', '5', '?', '☕'] })?.estimateCard).toBe('8');
  expect(getDealerResults(room)?.estimateCard).toBe('5');
  expect(getDealerResults({ ...makeRoom(['5', '8']), deck: ['8', '5'] })?.estimateCard).toBe('8');
  expect(getDealerResults(makeRoom(['M', 'M', null]))?.estimateCard).toBe('M');
  expect(getDealerResults(makeRoom(['M', 'S']))?.estimateCard).toBeNull();
});

it('distinguishes votes outside a strict majority only after reveal', () => {
  const room = makeRoom(['5', '5', '5', '3', '8', null, null]);
  expect(getDealerResults({ ...room, revealed: false })).toBeNull();
  expect(getDealerResults(room)?.outlierCards).toEqual(new Set(['3', '8']));
  const rounded = getDealerResults({ ...makeRoom(['5', '5', '13']), deck: ['3', '5', '8', '13'] });
  expect(rounded?.estimateCard).toBe('8');
  expect(rounded?.outlierCards).toEqual(new Set(['13']));
});

it.each([
  { votes: ['5', '5', '8', '8'], outliers: [] },
  { votes: ['5', '5', '3', '8'], outliers: [] },
  { votes: ['5', '5', '3', '8', '13'], outliers: [] },
  { votes: ['5', '5', '5', null], outliers: [] },
  { votes: [null, null], outliers: [] },
  { votes: ['M', 'M', '?', null], outliers: ['?'] },
  { votes: ['?', '?', '☕'], outliers: ['☕'] },
  { votes: ['½', '½', '0.5'], outliers: ['0.5'] },
])('identifies outlier cards $outliers among $votes', ({ votes, outliers }) => {
  expect(getDealerResults(makeRoom(votes))?.outlierCards).toEqual(new Set(outliers));
});

it('lets the other players look at an open set without sending a room command', async () => {
  const command = vi.fn();
  const room = makeRoom([null]);
  const props = { workspace: { current: null }, onUnavailable: vi.fn(), pending: false, onCommand: command };
  const view = render(<PokerRoom3D {...props} room={room} />);
  await screen.findByText(/Drag to rotate/);
  expect(screen.queryByRole('button', { name: 'View film crew' })).toBeNull();
  view.rerender(<PokerRoom3D {...props} room={{ ...room, backstageOpen: true }} />);
  fireEvent.click(screen.getByRole('button', { name: 'View film crew' }));
  expect(viewSet).toHaveBeenCalledWith(true);
  expect(command).not.toHaveBeenCalled();
});
