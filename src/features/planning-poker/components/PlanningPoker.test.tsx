import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import { renderWithStore as render } from '../../../test/renderWithStore';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import PlanningPoker from './PlanningPoker';
import PokerTable from './PokerTable';
import type { RoomState } from '../api/pokerApi';
import { defaultPreviewAppearance } from '../model/pokerPreviewAppearance';
import { apiOrigin } from '../api/siteApi';

const code = '012345ABCD';
const token = 'A'.repeat(64);

beforeEach(() => {
  history.replaceState(null, '', '/#poker');
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test('requires a name on first visit and remembers the trimmed name', async () => {
  const user = userEvent.setup();
  const view = render(<PlanningPoker />);
  const input = screen.getByLabelText('What should we call you?');
  await user.type(input, '   ');
  await user.click(screen.getByRole('button', { name: /Continue/ }));
  expect(screen.getByRole('alert')).toHaveTextContent('Please enter your name');
  await user.type(input, 'Alex  ');
  await user.click(screen.getByRole('button', { name: /Continue/ }));
  expect(localStorage.getItem('planning-poker.name')).toBe('Alex');
  expect(screen.getByRole('heading', { name: 'Planning poker rooms' })).toBeInTheDocument();
  view.unmount();
  render(<PlanningPoker />);
  expect(screen.queryByLabelText('What should we call you?')).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Viktor Zhuk' }))
    .toHaveAttribute('href', 'https://devzhuk.com/');
  expect(screen.getByText('No rights reserved')).toBeInTheDocument();
});

const guestRoom = (): RoomState => {
  return {
    code,
    gameName: 'Sprint planning',
    deck: ['0', '1', '2', '3', '5', '8', '?'],
    version: 2,
    round: 1,
    story: 'Sign-in page',
    revealed: false,
    hostId: 1,
    playerId: 2,
    yourVote: null,
    players: [
      { id: 1, name: 'Alex', hasVoted: true, vote: null },
      { id: 2, name: 'Sam', hasVoted: false, vote: null },
    ],
  };
};

test('an invite prompts for a name, joins the room, and lets a guest vote', async () => {
  history.replaceState(null, '', '/?room=' + code + '#poker');
  const room = guestRoom();
  localStorage.setItem('planning-poker.preview-appearance', JSON.stringify({ hat: 'cap', glasses: 'square' }));
  const fetchMock = vi.fn(async (url: string, request: RequestInit) => {
    if (url.endsWith('/join')) {
      expect(JSON.parse(request.body as string)).toEqual({
        name: 'Sam', appearance: { ...defaultPreviewAppearance, hat: 'cap', glasses: 'square' },
      });
      return Response.json({ code, token, room });
    }
    if (url.endsWith('/vote')) {
      expect(request.method).toBe('PUT');
      expect((request.headers as Headers).get('Authorization')).toBe('Bearer ' + token);
      expect(JSON.parse(request.body as string)).toEqual({ round: 1, vote: '0' });
      return Response.json({ ...room, version: 3, yourVote: '0' });
    }
    return Response.json(room);
  });
  vi.stubGlobal('fetch', fetchMock);

  const user = userEvent.setup();
  render(<PlanningPoker />);
  await user.type(screen.getByLabelText('What should we call you?'), 'Sam');
  await user.click(screen.getByRole('button', { name: /Continue/ }));
  expect(screen.getByLabelText('Room code')).toHaveValue(code);
  expect(fetchMock).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: 'Join room' }));

  const players = await screen.findByRole('list', { name: 'Players' });
  expect(within(players).getByText('Alex')).toBeInTheDocument();
  expect(within(players).getByText('Host · Voted')).toBeInTheDocument();
  expect(screen.getByText('Sign-in page')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Reveal cards/ })).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: '0 points' }));
  expect(screen.getByRole('button', { name: '0 points' })).toHaveAttribute('aria-pressed', 'true');
});

test('a returning player edits the server look and rapid changes share the latest complete look', async () => {
  history.replaceState(null, '', '/?room=' + code + '#poker');
  localStorage.setItem('planning-poker.name', 'Sam');
  sessionStorage.setItem('planning-poker.session', JSON.stringify({ code, token }));
  localStorage.setItem('planning-poker.preview-appearance', JSON.stringify({ hat: 'cap' }));
  const original = { ...defaultPreviewAppearance, hat: 'bucket' as const };
  const first = { ...original, glasses: 'square' as const };
  const second = { ...first, glasses: 'aviator' as const };
  const last = { ...second, beard: 'full' as const, model: 'guest' as const, garment: 'hoodie' as const, hair: 'crop' as const };
  let room = guestRoom();
  const withLook = (appearance: typeof defaultPreviewAppearance): RoomState => ({
    ...room, version: room.version + 1,
    players: room.players.map(player => player.id === room.playerId ? { ...player, appearance } : player),
  });
  room = withLook(original);
  let finish!: () => void;
  const bodies: unknown[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, req: RequestInit) => {
    if (url.endsWith('/appearance')) {
      expect(req.method).toBe('PUT');
      expect((req.headers as Headers).get('Authorization')).toBe('Bearer ' + token);
      const body = JSON.parse(req.body as string);
      bodies.push(body);
      if (bodies.length === 1) await new Promise<void>(resolve => { finish = resolve; });
      room = withLook(body.appearance);
    }
    return Response.json(room);
  }));
  const user = userEvent.setup();
  render(<PlanningPoker />);
  await user.click(await screen.findByRole('button', { name: 'Your character' }));
  await user.click(screen.getByRole('button', { name: 'Accessories' }));
  expect(screen.getByRole('radio', { name: 'Bucket hat' })).toBeChecked();
  await user.click(screen.getByRole('radio', { name: 'Square' }));
  await user.click(screen.getByRole('radio', { name: 'Aviators' }));
  await user.click(screen.getByRole('radio', { name: 'Man' }));
  await user.click(screen.getByRole('button', { name: 'Hair & face' }));
  await user.click(screen.getByRole('radio', { name: 'Full beard' }));
  expect(bodies).toEqual([{ appearance: first }]);
  expect(screen.getByRole('button', { name: '5 points' })).toBeEnabled();
  await act(async () => finish());
  await waitFor(() => expect(bodies).toEqual([{ appearance: first }, { appearance: last }]));
  await waitFor(() => expect(JSON.parse(localStorage.getItem('planning-poker.preview-appearance')!)).toEqual(last));
  expect(JSON.parse(localStorage.getItem('planning-poker.preview-appearance.regular')!)).toEqual(second);
  expect(screen.getByRole('radio', { name: 'Man' })).toBeChecked();
  await user.keyboard('{Escape}');
  expect(screen.getByRole('button', { name: 'Your character' })).toHaveFocus();
});

test('keeps the 3D wardrobe dialog in the workspace and returns keyboard focus when closed', async () => {
  const user = userEvent.setup();
  localStorage.setItem('planning-poker.table-view', '3d');
  render(<PokerTable room={guestRoom()} pending={false} reconnecting={false} error=""
    onLeave={vi.fn()} onAction={vi.fn()} onChangeAppearance={vi.fn()} />);
  const button = screen.getByRole('button', { name: 'Your character' });
  const workspace = screen.getByRole('main');
  await user.click(button);
  const dialog = await within(workspace).findByRole('dialog', { name: 'Your character' });
  expect(within(dialog).getByRole('button', { name: 'Save look' })).toBeVisible();
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(button).toHaveFocus();
});

test('restores an interrupted wardrobe edit only for the seat that made it', async () => {
  const user = userEvent.setup();
  let finish!: () => void;
  const interrupted = vi.fn(() => new Promise<void>(resolve => { finish = resolve; }));
  const resumed = vi.fn(async () => {});
  const controls = { pending: false, reconnecting: false, error: '', onLeave: vi.fn(), onAction: vi.fn() };
  const room = guestRoom();
  const first = render(<PokerTable {...controls} room={room} onChangeAppearance={interrupted} />);
  await user.click(screen.getByRole('button', { name: 'Your character' }));
  await user.click(screen.getByRole('button', { name: 'Accessories' }));
  await user.click(screen.getByRole('radio', { name: 'Cap' }));
  await user.click(screen.getByRole('radio', { name: 'Fedora' }));
  expect(interrupted).toHaveBeenCalledTimes(1);
  first.unmount();
  const other = render(<PokerTable {...controls} room={{ ...room, playerId: 1 }} onChangeAppearance={resumed} />);
  expect(resumed).not.toHaveBeenCalled();
  other.unmount();
  await act(async () => finish());
  const returned = render(<PokerTable {...controls} room={room} onChangeAppearance={resumed} />);
  const expected = { ...defaultPreviewAppearance, hat: 'fedora' };
  await waitFor(() => expect(resumed).toHaveBeenCalledWith(expected));
  await waitFor(() => expect(JSON.parse(localStorage.getItem('planning-poker.preview-appearance')!)).toEqual(expected));
  returned.unmount();
  render(<PokerTable {...controls} room={room} onChangeAppearance={resumed} />);
  expect(resumed).toHaveBeenCalledTimes(1);
});

test('returning to an interrupted seat keeps a newer wardrobe confirmed elsewhere', async () => {
  const room = guestRoom();
  const key = 'planning-poker.wardrobe-edit.' + room.code + '.' + room.playerId;
  localStorage.setItem(key, JSON.stringify({ look: { ...defaultPreviewAppearance, hat: 'cap' },
    previousPreference: defaultPreviewAppearance }));
  const newer = { ...defaultPreviewAppearance, hat: 'bucket' };
  localStorage.setItem('planning-poker.preview-appearance', JSON.stringify(newer));
  const share = vi.fn(async () => {});
  render(<PokerTable room={room} pending={false} reconnecting={false} error=""
    onLeave={vi.fn()} onAction={vi.fn()} onChangeAppearance={share} />);
  expect(share).not.toHaveBeenCalled();
  expect(localStorage.getItem(key)).toBeNull();
  expect(JSON.parse(localStorage.getItem('planning-poker.preview-appearance')!)).toEqual(newer);
});

test('a stale room session returns the player to the room picker', async () => {
  history.replaceState(null, '', '/?room=' + code + '#poker');
  localStorage.setItem('planning-poker.name', 'Sam');
  sessionStorage.setItem('planning-poker.session', JSON.stringify({ code, token }));
  vi.stubGlobal('fetch', vi.fn(async () => Response.json(
    { message: 'Room not found. Check the room code.' },
    { status: 404 },
  )));
  render(<PlanningPoker />);
  expect(await screen.findByRole('heading', { name: 'Planning poker rooms' })).toBeInTheDocument();
  expect(screen.getByRole('alert')).toHaveTextContent('Room not found');
  expect(sessionStorage.getItem('planning-poker.session')).toBeNull();
});

test('a failed room appearance edit restores the confirmed look and can be retried', async () => {
  history.replaceState(null, '', '/?room=' + code + '#poker');
  localStorage.setItem('planning-poker.name', 'Sam');
  sessionStorage.setItem('planning-poker.session', JSON.stringify({ code, token }));
  const room = guestRoom();
  let fail = true;
  vi.stubGlobal('fetch', vi.fn(async (url: string, req: RequestInit) => {
    if (url.endsWith('/appearance')) {
      if (fail) { fail = false; return Response.json({}, { status: 503 }); }
      const { appearance } = JSON.parse(req.body as string);
      return Response.json({ ...room, version: room.version + 1, players: room.players.map(
        player => player.id === room.playerId ? { ...player, appearance } : player,
      ) });
    }
    return Response.json(room);
  }));
  const user = userEvent.setup();
  render(<PlanningPoker />);
  await user.click(await screen.findByRole('button', { name: 'Your character' }));
  await user.click(screen.getByRole('button', { name: 'Accessories' }));
  await user.click(screen.getByRole('radio', { name: 'Cap' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not share');
  expect(screen.getByRole('radio', { name: 'Beanie' })).toBeChecked();
  expect(localStorage.getItem('planning-poker.preview-appearance')).toBeNull();
  await user.click(screen.getByRole('radio', { name: 'Cap' }));
  await waitFor(() => expect(JSON.parse(localStorage.getItem('planning-poker.preview-appearance')!)).toMatchObject({ hat: 'cap' }));
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

test('pagehide sends the authenticated room token in a disconnect beacon', async () => {
  history.replaceState(null, '', '/?room=' + code + '#poker');
  localStorage.setItem('planning-poker.name', 'Sam');
  sessionStorage.setItem('planning-poker.session', JSON.stringify({ code, token }));
  vi.stubGlobal('fetch', vi.fn(async () => Response.json(guestRoom())));
  const beacon = vi.fn(() => true);
  Object.defineProperty(navigator, 'sendBeacon', { configurable: true, value: beacon });
  try {
    render(<PlanningPoker />);
    await screen.findByRole('list', { name: 'Players' });
    window.dispatchEvent(new Event('pagehide'));
    expect(beacon).toHaveBeenCalledWith(
      apiOrigin + '/api/poker/rooms/' + code + '/players/me/disconnect',
      new URLSearchParams({ token }),
    );
  } finally {
    Reflect.deleteProperty(navigator, 'sendBeacon');
  }
});

test('the host can hand off control and the estimate uses the nearest card in the deck', async () => {
  const room = { ...guestRoom(), playerId: 1 };
  const onAction = vi.fn();
  const controls = { pending: false, reconnecting: false, error: '', onAction, onLeave: vi.fn(), onChangeAppearance: vi.fn() };
  const view = render(<PokerTable room={room} {...controls} />);
  expect(screen.queryByText('Deck estimate')).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Make Sam host' }));
  expect(onAction).toHaveBeenCalledWith('host', { playerId: 2 });

  view.rerender(<PokerTable room={{
    ...room, deck: ['0', '½', '?'], hostId: 2, revealed: true, players: [
      { id: 1, name: 'Alex', hasVoted: true, vote: '0' },
      { id: 2, name: 'Sam', hasVoted: true, vote: '½' },
      { id: 3, name: 'Taylor', hasVoted: true, vote: '?' },
    ],
  }} {...controls} />);
  expect(screen.getByText('Deck estimate').nextElementSibling).toHaveTextContent('½');
  expect(screen.queryByRole('button', { name: /Make .* host/ })).not.toBeInTheDocument();
});

test('3D preference persists and table cards stay hidden until reveal', async () => {
  const room = {
    ...guestRoom(), playerId: 1,
    players: guestRoom().players.map(player => ({ ...player, hasVoted: true, vote: '5' })),
  };
  const controls = { pending: false, reconnecting: false, error: '', onAction: vi.fn(), onLeave: vi.fn(), onChangeAppearance: vi.fn() };
  const view = render(<PokerTable room={room} {...controls} />);
  await userEvent.click(screen.getByRole('button', { name: 'Enter 3D' }));
  expect(screen.getByRole('button', { name: 'Exit 3D' })).toBeVisible();
  expect(view.container.querySelectorAll('.poker-scene .face-down')).toHaveLength(2);
  expect(view.container.querySelector('.poker-scene .face-up')).toBeNull();
  expect(screen.queryByText('Deck estimate')).not.toBeInTheDocument();
  view.unmount();

  const revealed = render(<PokerTable room={{ ...room, revealed: true }} {...controls} />);
  expect(screen.getByRole('button', { name: 'Exit 3D' })).toBeVisible();
  expect(revealed.container.querySelectorAll('.poker-scene .face-up')).toHaveLength(2);
  expect(screen.getByText('Deck estimate').nextElementSibling).toHaveTextContent('5');
  await userEvent.click(screen.getByRole('button', { name: 'Start next round' }));
  expect(controls.onAction).toHaveBeenCalledWith('next');
});

test('a chip toss uses the shared room endpoint and stays counted in the next round', async () => {
  history.replaceState(null, '', '/?room=' + code + '#poker');
  localStorage.setItem('planning-poker.name', 'Sam');
  sessionStorage.setItem('planning-poker.session', JSON.stringify({ code, token }));
  const room = { ...guestRoom(), chipTossCount: 3, chipTosses: [{ id: 3, playerId: 1 }] };
  vi.stubGlobal('fetch', vi.fn(async (url: string, request: RequestInit) => {
    if (url.endsWith('/toss')) {
      expect(request.method).toBe('POST');
      expect((request.headers as Headers).get('Authorization')).toBe('Bearer ' + token);
      return Response.json({ ...room, round: 2, version: 5, chipTossCount: 4,
        chipTosses: [...room.chipTosses, { id: 4, playerId: 2 }] });
    }
    return Response.json(room);
  }));
  render(<PlanningPoker />);
  expect(await screen.findByText('3 chips on the table')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Toss chip' }));
  expect(await screen.findByText('4 chips on the table')).toBeInTheDocument();
  expect(screen.getByText('ROUND 02')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: '0 points' })).toHaveAttribute('aria-pressed', 'false');
});

test('waiting for a chip toss does not lock the estimate cards', async () => {
  history.replaceState(null, '', '/?room=' + code + '#poker');
  localStorage.setItem('planning-poker.name', 'Sam');
  sessionStorage.setItem('planning-poker.session', JSON.stringify({ code, token }));
  let finishToss!: (response: Response) => void;
  vi.stubGlobal('fetch', vi.fn((url: string) => url.endsWith('/toss')
    ? new Promise<Response>(resolve => { finishToss = resolve; })
    : Promise.resolve(Response.json(guestRoom()))));
  render(<PlanningPoker />);
  await screen.findByRole('button', { name: 'Toss chip' });
  await userEvent.click(screen.getByRole('button', { name: 'Toss chip' }));
  expect(screen.getByRole('button', { name: '5 points' })).toBeEnabled();
  finishToss(Response.json({ ...guestRoom(), version: 3, chipTossCount: 1 }));
  expect(await screen.findByText('1 chip on the table')).toBeInTheDocument();
});

test('creating a game sends its name, custom deck and automatic reveal setting', async () => {
  localStorage.setItem('planning-poker.name', 'Alex');
  const room = { ...guestRoom(), hostId: 2, gameName: 'Sizing tasks', deck: ['1.5', 'Huge'] };
  const fetchMock = vi.fn(async (_url: string, request: RequestInit) => {
    if (request.method === 'POST') {
      expect(JSON.parse(request.body as string)).toEqual({
        name: 'Alex', gameName: 'Sizing tasks', deck: 'custom', customCards: ['1.5', 'Huge'], autoReveal: true,
        appearance: defaultPreviewAppearance,
      });
      return Response.json({ code, token, room });
    }
    return Response.json(room);
  });
  vi.stubGlobal('fetch', fetchMock);
  const user = userEvent.setup();
  render(<PlanningPoker />);
  await user.click(screen.getByRole('button', { name: 'Create room' }));
  await user.type(screen.getByLabelText('Game name'), 'Sizing tasks');
  await user.selectOptions(screen.getByLabelText('Deck'), 'custom');
  await user.type(screen.getByLabelText('Custom cards'), '1.5, Huge');
  await user.click(screen.getByText('Advanced settings'));
  await user.click(screen.getByRole('checkbox'));
  await user.click(screen.getByRole('button', { name: 'Create game' }));
  expect(await screen.findByRole('heading', { name: 'Sizing tasks' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Huge' })).toBeInTheDocument();
});
