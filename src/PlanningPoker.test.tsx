import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import PlanningPoker from './PlanningPoker';
import PokerTable from './PokerTable';
import type { RoomState } from './pokerApi';
import { apiOrigin } from './siteApi';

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
    .toHaveAttribute('href', 'https://www.linkedin.com/in/viktorzhuk07/');
  expect(screen.getByText('No rights reserved')).toBeInTheDocument();
});

function guestRoom(): RoomState {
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
}

test('an invite prompts for a name, joins the room, and lets a guest vote', async () => {
  history.replaceState(null, '', '/?room=' + code + '#poker');
  const room = guestRoom();
  const fetchMock = vi.fn(async (url: string, request: RequestInit) => {
    if (url.endsWith('/join')) {
      expect(JSON.parse(request.body as string)).toEqual({ name: 'Sam' });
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

test('the host can hand off control and the average uses only revealed numeric votes', async () => {
  const room = { ...guestRoom(), playerId: 1 };
  const onAction = vi.fn();
  const controls = { pending: false, reconnecting: false, error: '', onAction, onLeave: vi.fn() };
  const view = render(<PokerTable room={room} {...controls} />);
  expect(screen.queryByText('Average estimate')).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Make Sam host' }));
  expect(onAction).toHaveBeenCalledWith('host', { playerId: 2 });

  view.rerender(<PokerTable room={{
    ...room, hostId: 2, revealed: true, players: [
      { id: 1, name: 'Alex', hasVoted: true, vote: '0' },
      { id: 2, name: 'Sam', hasVoted: true, vote: '½' },
      { id: 3, name: 'Taylor', hasVoted: true, vote: '?' },
    ],
  }} {...controls} />);
  expect(screen.getByText('Average estimate')).toBeInTheDocument();
  expect(screen.getByText('0.25')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Make .* host/ })).not.toBeInTheDocument();
});

test('creating a game sends its name, custom deck and automatic reveal setting', async () => {
  localStorage.setItem('planning-poker.name', 'Alex');
  const room = { ...guestRoom(), hostId: 2, gameName: 'Sizing tasks', deck: ['1.5', 'Huge'] };
  const fetchMock = vi.fn(async (_url: string, request: RequestInit) => {
    if (request.method === 'POST') {
      expect(JSON.parse(request.body as string)).toEqual({
        name: 'Alex', gameName: 'Sizing tasks', deck: 'custom', customCards: ['1.5', 'Huge'], autoReveal: true,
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
