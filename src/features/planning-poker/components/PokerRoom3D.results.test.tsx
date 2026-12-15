import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { RoomState } from '../api/pokerApi';
import PokerRoom3D from './PokerRoom3D';
import { getDealerResults } from '../model/pokerRoundResults';
import { loadPokerQuality, savePokerQuality } from '../model/pokerQuality';
import { loadPokerLighting, savePokerLighting } from '../model/pokerLighting';
import { loadFridgeAccess } from '../model/pokerCabinet';
import { defaultPreviewAppearance } from '../model/pokerPreviewAppearance';

vi.mock('../scene/avatars/pokerPreviewAvatar', () => ({
  loadPreviewAvatarModels: async () => {}, releasePreviewAvatarModels: () => {},
}));
const { viewSet, setFirstPerson, setQuality, setLighting, createScene } = vi.hoisted(() => {
  const viewSet = vi.fn(), setFirstPerson = vi.fn(), setQuality = vi.fn(), setLighting = vi.fn();
  const createScene = vi.fn(() => ({ prepare: async () => {}, update() {}, dispose() {}, focusArcade: vi.fn(), focusClub: vi.fn(),
    tapPillow: vi.fn(), viewSet, setFirstPerson, setQuality, setLighting }));
  return { viewSet, setFirstPerson, setQuality, setLighting, createScene };
});
vi.mock('../scene/pokerRoomScene', () => ({
  createPokerRoom3D: createScene,
}));
afterEach(cleanup);
afterEach(() => localStorage.removeItem('planning-poker.keepsake.v1'));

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

it('allows leaving the table during shader preparation without a late fallback to 2D', async () => {
  const onUnavailable = vi.fn();
  const dispose = vi.fn();
  let fail!: (error: Error) => void;
  const prepare = vi.fn(() => new Promise<void>((_, reject) => { fail = reject; }));
  const scene = createScene.getMockImplementation()!();
  createScene.mockReturnValueOnce({ ...scene, prepare, dispose });
  const view = render(<PokerRoom3D workspace={{ current: null }} room={makeRoom([null])}
    pending={false} onCommand={vi.fn()} onUnavailable={onUnavailable} />);
  await act(async () => {});
  expect(prepare).toHaveBeenCalledOnce();
  expect(screen.getByRole('button', { name: 'First-person view' })).toBeDisabled();
  view.unmount();
  expect(dispose).toHaveBeenCalledOnce();
  await act(async () => { fail(new Error('WebGL context disposed')); });
  expect(onUnavailable).not.toHaveBeenCalled();
});

it('lets keyboard players use a present and only announces their own new hat', async () => {
  const props = { workspace: { current: null }, onUnavailable: vi.fn(), pending: false, onCommand: vi.fn() };
  const room = makeRoom([null, null]);
  const hat = { ...defaultPreviewAppearance, santaHat: true };
  room.players[1].appearance = hat;
  const view = render(<PokerRoom3D {...props} room={room} christmas />);
  const present = await screen.findByRole('button', { name: 'Wrapped present' });
  expect(screen.queryByText(/Santa hat/)).toBeNull();
  fireEvent.click(present);
  expect(props.onCommand).toHaveBeenCalledWith('santa-hat');
  const players = [{ ...room.players[0], appearance: hat }, room.players[1]];
  view.rerender(<PokerRoom3D {...props} room={{ ...room, players }} christmas />);
  expect(screen.getByText('Santa hat equipped')).toHaveAttribute('role', 'status');
  view.rerender(<PokerRoom3D {...props} room={room} christmas={false} />);
  expect(screen.queryByRole('button', { name: 'Wrapped present' })).toBeNull();
  expect(screen.queryByText(/Santa hat/)).toBeNull();
});

it('updates graphics on the active scene, remembers the setting locally and restores focus on Escape', async () => {
  savePokerQuality('balanced');
  createScene.mockClear();
  const onCommand = vi.fn();
  render(<PokerRoom3D workspace={{ current: null }} onUnavailable={vi.fn()} pending={false}
    onCommand={onCommand} room={makeRoom([null])} />);
  await screen.findByText(/Drag to rotate/);
  expect(createScene.mock.calls[0].at(-2)).toBe('balanced');
  const tools = screen.getByRole('button', { name: 'Table controls' });
  fireEvent.click(tools);
  const quality = screen.getByRole('combobox', { name: 'Graphics quality' });
  expect(quality).toHaveValue('balanced');
  expect(within(quality).getAllByRole('option').map(option => option.textContent))
    .toEqual(['Automatic', 'Performance', 'Balanced', 'High']);
  fireEvent.change(quality, { target: { value: 'performance' } });
  expect(setQuality).toHaveBeenCalledWith('performance');
  expect(loadPokerQuality()).toBe('performance');
  fireEvent.change(quality, { target: { value: 'auto' } });
  expect(setQuality).toHaveBeenLastCalledWith('auto');
  expect(createScene).toHaveBeenCalledTimes(1);
  expect(onCommand).not.toHaveBeenCalled();
  fireEvent.keyDown(quality, { key: 'Escape' });
  expect(tools).toHaveFocus();
  expect(tools).toHaveAttribute('aria-expanded', 'false');
});

it('lets the clock choose all five skies without broadcasting or rebuilding the room', async () => {
  savePokerLighting('local');
  createScene.mockClear();
  setLighting.mockClear();
  const onCommand = vi.fn();
  render(<PokerRoom3D workspace={{ current: null }} onUnavailable={vi.fn()} pending={false}
    onCommand={onCommand} room={makeRoom([null])} />);
  await screen.findByText(/Drag to rotate/);
  expect(createScene.mock.calls[0].at(-1)).toBe('local');
  const clock = screen.getByRole('button', { name: 'Room lighting' });
  fireEvent.click(clock);
  const picker = screen.getByRole('dialog', { name: 'Room lighting' });
  expect(clock.closest('header')).toContainElement(picker);
  const local = within(picker).getByRole('switch', { name: 'Local time' });
  const slider = within(picker).getByRole('slider', { name: 'Time of day' });
  expect(local).toBeChecked();
  expect(slider).toHaveFocus();
  fireEvent.click(local);
  fireEvent.keyDown(slider, { key: 'Home' });
  for (const [index, label] of ['Morning', 'Noon', 'Afternoon', 'Sunset', 'Night'].entries()) {
    if (index) fireEvent.keyDown(slider, { key: 'ArrowRight' });
    expect(slider).toHaveAttribute('aria-valuetext', label);
    expect(setLighting).toHaveBeenLastCalledWith(label.toLowerCase());
    expect(loadPokerLighting()).toBe(label.toLowerCase());
  }
  expect(local).not.toBeChecked();
  fireEvent.click(local);
  expect(setLighting).toHaveBeenLastCalledWith('local');
  expect(loadPokerLighting()).toBe('local');
  expect(createScene).toHaveBeenCalledTimes(1);
  expect(onCommand).not.toHaveBeenCalled();
  fireEvent.keyDown(slider, { key: 'Escape' });
  expect(clock).toHaveFocus();
  expect(clock).toHaveAttribute('aria-expanded', 'false');
});

it('restores a preset in this tab, and opens lighting and table controls one at a time', async () => {
  savePokerLighting('sunset');
  createScene.mockClear();
  render(<PokerRoom3D workspace={{ current: null }} onUnavailable={vi.fn()} pending={false}
    onCommand={vi.fn()} room={makeRoom([null])} />);
  await screen.findByText(/Drag to rotate/);
  expect(createScene.mock.calls[0].at(-1)).toBe('sunset');
  const tools = screen.getByRole('button', { name: 'Table controls' });
  const clock = screen.getByRole('button', { name: 'Room lighting' });
  fireEvent.click(tools);
  fireEvent.click(clock);
  expect(tools).toHaveAttribute('aria-expanded', 'false');
  expect(screen.getByRole('slider')).toHaveAttribute('aria-valuetext', 'Sunset');
  fireEvent.click(tools);
  expect(clock).toHaveAttribute('aria-expanded', 'false');
  expect(screen.getByRole('combobox', { name: 'Graphics quality' })).toBeVisible();
  fireEvent.click(clock);
  fireEvent.pointerDown(document.body);
  expect(clock).toHaveAttribute('aria-expanded', 'false');
  savePokerLighting('local');
});

it('opens the roster from the voting count and keeps the story available', async () => {
  const room = { ...makeRoom(['3', null]), revealed: false, story: 'Finish mobile layout' };
  const onCommand = vi.fn();
  render(<PokerRoom3D workspace={{ current: null }} onUnavailable={vi.fn()} pending={false}
    onCommand={onCommand} room={room} />);
  await screen.findByText(/Drag to rotate/);
  fireEvent.click(screen.getByRole('button', { name: 'Players, 1 of 2 voted' }));
  expect(onCommand).toHaveBeenCalledWith('players');
  const story = screen.getByRole('button', { name: 'Current story' });
  expect(story).toHaveTextContent(room.story);
  fireEvent.click(story);
  expect(onCommand).toHaveBeenLastCalledWith('story');
});

it('unlocks privately inside the invitation and remembers it without listening in other dialogs or fields', async () => {
  const type = (target: HTMLElement) => {
    for (const key of '1337') fireEvent.keyDown(target, { key });
  };
  const command = vi.fn();
  const props = { room: makeRoom([null]), workspace: { current: null }, pending: false, onUnavailable: vi.fn(),
    onCommand: command };
  const initial = render(<><input aria-label="Story" /><div role="dialog" aria-label="Other dialog" /><PokerRoom3D {...props} /></>);
  await screen.findByText(/Drag to rotate/);
  expect(screen.queryByText('Note')).toBeNull();
  expect(screen.queryByText('Refrigerator')).toBeNull();
  type(screen.getByLabelText('Story'));
  type(screen.getByRole('dialog', { name: 'Other dialog' }));
  expect(loadFridgeAccess()).toBe(false);
  initial.rerender(<><input aria-label="Story" /><div role="dialog" aria-label="Other dialog" />
    <PokerRoom3D {...props} room={{ ...props.room, cabinetOpen: true }} /></>);
  expect(screen.getByText('Left pillow')).toBeInTheDocument();
  expect(screen.getByText('Right pillow')).toBeInTheDocument();
  fireEvent.click(screen.getByText('Note'));
  const note = screen.getByRole('dialog', { name: 'Personal invitation' });
  expect(loadFridgeAccess()).toBe(false);
  expect(within(note).getByRole('status')).toHaveTextContent('Members only');
  const target = within(note).getByRole('button', { name: 'Back to table' });
  for (const [key, code] of [['&', 'Digit1'], ['"', 'Digit3'], ['"', 'Digit3'], ['è', 'Digit7']]) {
    fireEvent.keyDown(target, { key, code });
  }
  expect(loadFridgeAccess()).toBe(true);
  expect(within(note).getByRole('status')).toHaveTextContent('Fridge unlocked');
  fireEvent.click(target);
  initial.unmount();
  render(<PokerRoom3D {...props} room={{ ...props.room, cabinetOpen: true }} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Note' }));
  expect(within(screen.getByRole('dialog')).getByText('Fridge unlocked')).toBeVisible();
  fireEvent.click(screen.getByLabelText('Back to table'));
  fireEvent.click(await screen.findByRole('button', { name: 'Refrigerator' }));
  expect(screen.getByRole('dialog', { name: 'Refrigerator' })).toBeVisible();
  expect(command).not.toHaveBeenCalled();
});

it('accepts typed digits at the table, confirms access briefly and reconfirms using a keypad', async () => {
  const onCommand = vi.fn();
  render(<PokerRoom3D workspace={{ current: null }} onUnavailable={vi.fn()} pending={false}
    onCommand={onCommand} room={makeRoom([null])} />);
  await screen.findByText(/Drag to rotate/);
  vi.useFakeTimers();
  try {
    for (const key of '1337') fireEvent.keyDown(document.body, { key });
    expect(loadFridgeAccess()).toBe(true);
    expect(screen.getByText('Fridge unlocked')).toBeVisible();
    act(() => { vi.advanceTimersByTime(3600); });
    expect(screen.queryByText('Fridge unlocked')).toBeNull();
    for (const digit of '1337') fireEvent.keyDown(document.body, { key: 'Unidentified', code: 'Numpad' + digit });
    expect(screen.getByText('Fridge unlocked')).toBeVisible();
    expect(onCommand).not.toHaveBeenCalled();
  } finally { vi.useRealTimers(); }
});

it('ignores shortcuts, composition and held keys but allows changing Shift while entering digits', async () => {
  render(<PokerRoom3D workspace={{ current: null }} onUnavailable={vi.fn()} pending={false}
    onCommand={vi.fn()} room={makeRoom([null])} />);
  await screen.findByText(/Drag to rotate/);
  const press = (digit: string, extra: KeyboardEventInit = {}) =>
    fireEvent.keyDown(document.body, { key: digit, code: 'Digit' + digit, ...extra });
  for (const extra of [{ metaKey: true }, { altKey: true }, { ctrlKey: true }, { isComposing: true }, { repeat: true }]) {
    press('1'); press('3'); press('3', extra); press('7');
    expect(loadFridgeAccess()).toBe(false);
  }
  press('1');
  fireEvent.keyDown(document.body, { key: 'Shift', code: 'ShiftLeft', shiftKey: true });
  press('3', { shiftKey: true }); press('3', { shiftKey: true }); press('7');
  expect(loadFridgeAccess()).toBe(true);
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

it('keeps the deck separate from arcade input and restores a paused board after zooming out', async () => {
  const onCommand = vi.fn();
  const props = { workspace: { current: null }, pending: false, onUnavailable: vi.fn(), onCommand };
  const room = { ...makeRoom([null, null]), revealed: false };
  const view = render(<PokerRoom3D {...props} room={room} />);
  await screen.findByText(/Drag to rotate/);
  const { focusArcade } = createScene.mock.results.at(-1)!.value;
  const deck = screen.getByRole('group', { name: '3D table controls' });
  const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
  click('Table controls');
  click('Brass Blocks');
  expect(focusArcade).toHaveBeenLastCalledWith('blocks');
  expect(deck).not.toBeVisible();
  fireEvent.click(await screen.findByRole('button', { name: 'Start game' }));
  click('Drop');
  click('Zoom out to table');
  expect(focusArcade).toHaveBeenLastCalledWith(null);
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(deck).toBeVisible();
  const game = { id: 2, revision: 3, xId: 1, oId: 2, board: 'X...O....', turn: 'X' as const, result: null, rematchIds: [] };
  view.rerender(<PokerRoom3D {...props} room={{ ...room, version: 2, ticTacToe: { revision: 3, games: [game] } }} />);
  click('Return to tic-tac-toe');
  expect(screen.getByRole('button', { name: 'Center, O' })).toBeDisabled();
  click('Zoom out to table');
  click('Table controls');
  click('Brass Blocks');
  expect(screen.getByRole('button', { name: 'Resume' })).toBeVisible();
  expect(onCommand).not.toHaveBeenCalled();
});

it('preserves keyboard access without spelling out gestures or their effects', async () => {
  const onCommand = vi.fn();
  render(<PokerRoom3D workspace={{ current: null }} onUnavailable={vi.fn()} pending={false}
    onCommand={onCommand} room={makeRoom([null])} />);
  const objects = within(await screen.findByRole('group', { name: 'Room objects' }));
  expect(objects.queryByText(/knock|celebrate|touch|lever|secret/i)).toBeNull();
  fireEvent.click(objects.getByRole('button', { name: 'Scoreboard' }));
  expect(onCommand).toHaveBeenCalledExactlyOnceWith('confetti');
  fireEvent.click(objects.getByRole('button', { name: 'Window' }));
  expect(onCommand).toHaveBeenLastCalledWith('window-cleaner');
  fireEvent.click(objects.getByRole('button', { name: 'Card Games book' }));
  expect(onCommand).toHaveBeenLastCalledWith('backstage');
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
